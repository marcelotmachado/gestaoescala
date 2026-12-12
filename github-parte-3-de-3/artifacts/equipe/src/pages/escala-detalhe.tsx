import { useMemo, useState } from 'react';
import { Link, useParams, useLocation } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetSchedule,
  getGetScheduleQueryKey,
  useActOnSchedule,
  useCreateAssignment,
  useDeleteAssignment,
  useDeleteSchedule,
  useListEmployees,
  getListEmployeesQueryKey,
  type AssignmentInput,
  type ScheduleAction,
  type Assignment,
} from '@workspace/api-client-react';
import { ArrowLeft, Wand2, ClipboardCheck, Send, Plus, Trash2, AlertTriangle, History, Coffee, CalendarDays, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { PageHeader, LoadingBlock, ErrorBlock, EmptyBlock, Field, Pill, Panel, statusTone } from '@/components/common';
import { useProfile, can } from '@/components/shell';
import { useConfigList } from '@/hooks/use-config';
import { useToast } from '@/hooks/use-toast';
import { PrintSheet } from '@/components/print-schedule';
import { fmtDate, fmtDateTime, weekdayOf, errMsg, refresh, isTime, minutes, SCHEDULE_STATUS } from '@/lib/format';
import { ScheduleTips } from '@/components/schedule-tips';
import { SINGLE_SHIFT, scheduleDates, isSunday } from '@/lib/special-days';

/** Why the person is not working (set by the generator). Only "Folga"/"Folga de domingo" are weekly rests chosen by the scale. */
const OFF_LABEL: Record<string, string> = {
  folga: 'Folga',
  domingo: 'Folga de domingo',
  feriado: 'Folga no feriado',
  feriado_fechado: 'Feriado · loja fechada',
  setor_fechado: 'Setor sem escala',
  indisponivel: 'Indisponível (cadastro)',
};

const EMPTY_ASG = {
  employeeId: '',
  date: '',
  start: '',
  end: '',
  breakStart: '',
  breakMinutes: '',
  sector: '',
  jobTitle: '',
  shift: '',
  dayOff: false,
};

function shiftData(d: Record<string, unknown>) {
  return {
    start: String(d.start ?? ''),
    end: String(d.end ?? ''),
    breakStart: String(d.breakStart ?? ''),
    breakMinutes: d.breakMinutes === null || d.breakMinutes === undefined ? '' : String(d.breakMinutes),
  };
}

function VersionLine({ v }: { v: Record<string, unknown> }) {
  const entries = Object.entries(v).filter(([, x]) => x !== null && typeof x !== 'object');
  const label = (k: string) =>
    ({ version: 'Versão', status: 'Situação', action: 'Ação', actor: 'Por', createdAt: 'Em', justification: 'Justificativa' } as Record<string, string>)[k] ?? k;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {entries.map(([k, x]) => (
        <span key={k}>
          <span className="text-muted-foreground">{label(k)}:</span>{' '}
          <b>{k.toLowerCase().includes('at') && typeof x === 'string' && /\d{4}-\d{2}-\d{2}/.test(x) ? fmtDateTime(x) : String(x)}</b>
        </span>
      ))}
    </div>
  );
}

export default function EscalaDetalhe() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const profile = useProfile();
  const editable = can.editSchedules(profile.role);
  const publisher = can.publish(profile.role);
  const qc = useQueryClient();
  const { toast } = useToast();

  const sched = useGetSchedule(id, { query: { queryKey: getGetScheduleQueryKey(id), enabled: Number.isFinite(id) } });
  const employees = useListEmployees({ query: { queryKey: getListEmployeesQueryKey(), enabled: editable } });
  const shifts = useConfigList('shift', editable);
  const sectors = useConfigList('sector', editable);
  const jobs = useConfigList('job', editable);

  const act = useActOnSchedule();
  const addAsg = useCreateAssignment();
  const delAsg = useDeleteAssignment();
  const deleteSchedule = useDeleteSchedule();
  const [, navigate] = useLocation();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [sectorFilter, setSectorFilter] = useState('');

  const [genOpen, setGenOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [printSector, setPrintSector] = useState<string | null>(null);
  const [pubOpen, setPubOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [justification, setJustification] = useState('');
  const [asgOpen, setAsgOpen] = useState(false);
  const [asg, setAsg] = useState(EMPTY_ASG);
  const [customShift, setCustomShift] = useState('');
  const [asgError, setAsgError] = useState('');
  const [toDelete, setToDelete] = useState<Assignment | null>(null);
  const [actError, setActError] = useState('');
  const [holidayOpen, setHolidayOpen] = useState(false);
  const [holidayDraft, setHolidayDraft] = useState<string[]>([]);

  const s = sched.data;
  const specialMap = new Map((s?.specialDays ?? []).map((d) => [d.date, d]));
  const specialDate = (d: string) => !!d && (isSunday(d) || specialMap.has(d));
  const withDate = (date: string) => setAsg((a) => specialDate(date)
    ? { ...a, date, shift: '', start: SINGLE_SHIFT.start, end: SINGLE_SHIFT.end, breakStart: SINGLE_SHIFT.breakStart, breakMinutes: String(SINGLE_SHIFT.breakMinutes) }
    : { ...a, date });
  const byDate = useMemo(() => {
    const m = new Map<string, Assignment[]>();
    for (const a of s?.assignments ?? []) {
      if (sectorFilter && a.sector !== sectorFilter) continue;
      const arr = m.get(a.date) ?? [];
      arr.push(a);
      m.set(a.date, arr);
    }
    return Array.from(m.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [s?.assignments, sectorFilter]);

  const after = () => refresh(qc, `/api/schedules`, '/api/dashboard', '/api/audit', '/api/employees');

  const runAction = async (data: ScheduleAction, label: string) => {
    setActError('');
    try {
      await act.mutateAsync({ id, data });
      await after();
      toast({ title: label });
      return true;
    } catch (e) {
      setActError(errMsg(e));
      toast({ title: 'Ação não concluída', description: errMsg(e), variant: 'destructive' });
      return false;
    }
  };

  if (sched.isLoading) return <LoadingBlock rows={8} />;
  if (sched.isError || !s)
    return (
      <>
        <Link href="/escalas" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
          <ArrowLeft className="h-4 w-4" /> Escalas
        </Link>
        <ErrorBlock error={sched.error} onRetry={() => sched.refetch()} />
      </>
    );

  const blocking = s.alerts.filter((a) => a.blocking);
  const published = ['publicada', 'published'].includes(s.status);
  const empName = (eid: number | null) => employees.data?.find((e) => e.id === eid)?.name;

  const submitAssignment = async () => {
    const dayOff = asg.dayOff;
    if (!asg.employeeId) return setAsgError('Escolha o colaborador.');
    if (!asg.date) return setAsgError('Informe a data.');
    if (asg.date < s.startDate || asg.date > s.endDate) return setAsgError('A data precisa estar dentro do período da escala.');
    if (!dayOff) {
      if (!isTime(asg.start) || !isTime(asg.end)) return setAsgError('Use horários no formato HH:mm.');
      if (minutes(asg.end) <= minutes(asg.start)) return setAsgError('O turno deve começar e terminar no mesmo dia (fim depois do início).');
      if (specialDate(asg.date) && (asg.start !== SINGLE_SHIFT.start || asg.end !== SINGLE_SHIFT.end)) return setAsgError('Domingo/feriado aceita apenas o turno único das 06:30 às 11:30.');
      const duration = Number(asg.breakMinutes || 0);
      if (!Number.isInteger(duration) || duration < 0 || duration > 240) return setAsgError('O intervalo deve ter entre 0 e 240 minutos inteiros.');
      if (duration > 0 && (!isTime(asg.breakStart) || minutes(asg.breakStart) < minutes(asg.start) || minutes(asg.breakStart) + duration > minutes(asg.end)))
        return setAsgError('Informe o início do intervalo e mantenha toda a duração dentro do turno.');
    }
    const data: AssignmentInput = {
      employeeId: Number(asg.employeeId),
      date: asg.date,
      start: dayOff ? '' : asg.start,
      end: dayOff ? '' : asg.end,
      breakStart: dayOff || Number(asg.breakMinutes || 0) === 0 ? '' : asg.breakStart,
      breakMinutes: dayOff ? 0 : Number(asg.breakMinutes || 0),
      sector: asg.sector,
      jobTitle: asg.jobTitle,
      shift: dayOff ? '' : specialDate(asg.date) ? SINGLE_SHIFT.label : (asg.shift || customShift.trim() || 'Personalizado'),
      dayOff,
    };
    try {
      await addAsg.mutateAsync({ id, data });
      await after();
      toast({ title: dayOff ? 'Folga registrada' : 'Alocação adicionada' });
      setAsgOpen(false);
    } catch (e) {
      setAsgError(errMsg(e));
    }
  };

  const pickEmployee = (eid: string) => {
    const e = employees.data?.find((x) => String(x.id) === eid);
    setAsg((a) => ({ ...a, employeeId: eid, sector: e?.sector ?? a.sector, jobTitle: e?.jobTitle ?? a.jobTitle }));
  };

  const pickShift = (name: string) => {
    const sh = shifts.data?.find((x) => x.name === name);
    setAsg((a) => ({ ...a, shift: name, ...(sh ? shiftData(sh.data) : {}) }));
  };

  const needsJustification = s.alerts.length > 0;

  const tips: string[] = (() => {
    const out: string[] = [];
    const weekday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();
    const peakOff = s.assignments.filter((a) => a.dayOff && (a.reason ?? 'folga') === 'folga' && [5, 6].includes(weekday(a.date)) && !specialMap.has(a.date)).length;
    const excess = s.alerts.filter((a) => a.code === 'folgas_excedentes').length;
    const holidays = (s.specialDays ?? []).filter((d) => d.source !== 'domingo');
    const sundayAlerts = s.alerts.filter((a) => a.code === 'folga_domingo').length;
    const coverage = s.alerts.filter((a) => a.code === 'cobertura').length;
    if (!s.assignments.length) out.push('Cadastre os feriados estaduais e municipais na tela Feriados antes de gerar: o sistema já os lê automaticamente.');
    if (holidays.length) out.push(`${holidays.length} feriado(s) neste período: ${holidays.map((h) => `${fmtDate(h.date)}${h.closed ? ' (loja fechada)' : ''}`).join(', ')}. Defina na tela Feriados se cada um terá expediente antes de gerar.`);
    if (holidays.some((h) => h.closed)) out.push('Feriado com loja fechada não substitui a folga semanal: nessas semanas cada pessoa tem o feriado e mais 2 folgas.');
    if (peakOff) out.push(`${peakOff} folga(s) em sexta ou sábado: o gerador só usa esses dias quando não há outra opção legal (6 dias seguidos, 11h entre jornadas). Confira se dá para trocar com alguém de segunda a quinta.`);
    if (excess) out.push(`${excess} caso(s) de pessoa com mais de 2 dias sem trabalho na semana. O alerta mostra o motivo; geralmente são dias indisponíveis no cadastro do colaborador.`);
    if (sundayAlerts) out.push(`${sundayAlerts} caso(s) de domingos seguidos acima do permitido (homens: 2; mulheres: 1). Ajuste a folga dominical.`);
    if (coverage) out.push(`${coverage} faixa(s) abaixo da cobertura mínima. Veja os alertas antes de publicar.`);
    out.push('Domingo e feriado escalam só o mínimo cadastrado por setor. Ajuste os mínimos em Cadastros › Cobertura.');
    if (s.assignments.length) out.push('Use Imprimir para gerar a escala do mural, completa ou por setor.');
    return out;
  })();

  return (
    <>
      <Link href="/escalas" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-primary" data-testid="link-back-schedules">
        <ArrowLeft className="h-4 w-4" /> Escalas
      </Link>
      <PageHeader
        kicker={`Escala ${s.model === 'fixo' ? 'fixa' : 'rotativa'} · versão ${s.version}`}
        title={s.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">
              {fmtDate(s.startDate)} → {fmtDate(s.endDate)}
            </span>
            <Pill tone={statusTone(s.status)}>{SCHEDULE_STATUS[s.status] ?? s.status}</Pill>
          </span>
        }
        actions={
          <>
            {editable && (
              <>
                <Button variant="outline" disabled={s.assignments.length > 0 || act.isPending} title={s.assignments.length ? 'A geração automática exige uma escala vazia. Ajuste as alocações existentes manualmente.' : undefined} onClick={() => { setActError(''); setGenOpen(true); }} data-testid="button-generate">
                  <Wand2 className="mr-2 h-4 w-4" /> Gerar
                </Button>
                {(
                  <Button variant="outline" onClick={() => { setHolidayDraft(s.holidays ?? []); setActError(''); setHolidayOpen(true); }} data-testid="button-holidays">
                    <CalendarDays className="mr-2 h-4 w-4" /> Domingos e feriados
                  </Button>
                )}
                <Button variant="outline" disabled={act.isPending} onClick={() => runAction({ action: 'review' }, 'Escala marcada como revisada')} data-testid="button-review">
                  <ClipboardCheck className="mr-2 h-4 w-4" /> Enviar para revisão
                </Button>
                <Button variant="outline" onClick={() => { setAsg({ ...EMPTY_ASG, date: s.startDate }); setCustomShift(''); setAsgError(''); setAsgOpen(true); }} data-testid="button-add-assignment">
                  <Plus className="mr-2 h-4 w-4" /> Alocação
                </Button>
              </>
            )}
            {s.assignments.length > 0 && (
              <Button variant="outline" onClick={() => setPrintOpen(true)} data-testid="button-print">
                <Printer className="mr-2 h-4 w-4" /> Imprimir
              </Button>
            )}
            {publisher && (
              <Button onClick={() => { setConfirmed(false); setJustification(''); setActError(''); setPubOpen(true); }} disabled={blocking.length > 0 || s.status !== 'em_revisao'} data-testid="button-publish">
                <Send className="mr-2 h-4 w-4" /> {published ? 'Republicar' : 'Publicar'}
              </Button>
            )}
            {editable && (publisher || s.versions.length === 0) && (
              <Button variant="destructive" onClick={() => setDeleteOpen(true)} data-testid="button-delete-schedule">
                <Trash2 className="mr-2 h-4 w-4" /> Excluir escala inteira
              </Button>
            )}
          </>
        }
      />
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir a escala inteira?</AlertDialogTitle>
            <AlertDialogDescription>
              A escala “{s.title}” e todas as suas alocações sairão dos calendários, inclusive dos colaboradores se já publicada.
              O histórico será preservado para auditoria. Esta ação não pode ser desfeita pela interface.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteSchedule.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={deleteSchedule.isPending} onClick={async (event) => {
              event.preventDefault();
              try {
                await deleteSchedule.mutateAsync({ id });
                qc.removeQueries({queryKey:getGetScheduleQueryKey(id)});
                await after();
                setDeleteOpen(false);
                navigate('/escalas');
                toast({title:'Escala inteira excluída',description:'Histórico de auditoria preservado.'});
              } catch (e) { toast({title:'Não foi possível excluir',description:errMsg(e),variant:'destructive'}); }
            }}>{deleteSchedule.isPending ? 'Excluindo…' : 'Confirmar exclusão'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {editable && (
        <div className="mb-5 space-y-3 rounded-lg border border-border bg-card p-4">
          <p className="text-sm"><b>1. Montar alocações → 2. Conferir cobertura e alertas → 3. Enviar para revisão → 4. Publicar</b></p>
          <p className="text-xs text-muted-foreground">A geração distribui entre todos os turnos cadastrados, prioriza a cobertura e mantém o turno fixo de cada pessoa. Folgas podem alternar; horários não. Revise os alertas: equipe ou turnos insuficientes não são corrigidos com jornadas extras.</p>
          <Field label="Filtrar alocações por setor"><select className="w-full rounded border bg-background p-2" value={sectorFilter} onChange={e=>setSectorFilter(e.target.value)}>
            <option value="">Todos os setores</option>
            {[...new Set(s.assignments.map(a=>a.sector))].sort().map(sector=><option key={sector}>{sector}</option>)}
          </select></Field>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          {byDate.length === 0 ? (
            <EmptyBlock
              title="Sem alocações"
              text={editable ? 'Use Gerar para criar alocações automaticamente ou adicione dia a dia.' : 'Esta escala ainda não tem alocações visíveis para você.'}
            />
          ) : (
            byDate.map(([date, items]) => (
              <Panel
                key={date}
                title={
                  <span className="flex items-baseline gap-2">
                    <span className="font-mono text-xs uppercase text-primary">{weekdayOf(date)}</span>
                    {specialMap.get(date)?.closed ? (
                      <Pill tone="bad">Feriado: {specialMap.get(date)?.name} · loja fechada</Pill>
                    ) : specialDate(date) && <Pill tone="info">{isSunday(date) && specialMap.get(date)?.source === 'domingo' ? 'Domingo' : `Feriado: ${specialMap.get(date)?.name ?? ''}`} · turno único 06:30–11:30</Pill>}
                    {fmtDate(date)}
                    <span className="text-xs font-normal text-muted-foreground">
                      {items.filter((a) => !a.dayOff).length} trabalhando · {items.filter((a) => a.dayOff).length} de folga
                    </span>
                  </span>
                }
              >
                <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {items
                    .slice()
                    .sort((a, b) => (a.start || '99').localeCompare(b.start || '99'))
                    .map((a) => (
                      <li
                        key={a.id}
                        className={
                          a.dayOff
                            ? 'stripes group relative rounded-lg border border-dashed border-border p-3'
                            : 'group relative rounded-lg border border-border bg-background/60 p-3 transition-shadow hover:shadow-sm'
                        }
                        data-testid={`card-assignment-${a.id}`}
                      >
                        <p className="pr-7 font-semibold leading-tight">{a.employeeName}</p>
                        <p className="text-xs text-muted-foreground">
                          {a.sector || '—'} · {a.jobTitle || '—'}
                        </p>
                        {a.dayOff ? (
                          <p className="mt-2 font-mono text-xs font-bold uppercase tracking-wider text-muted-foreground">{OFF_LABEL[a.reason ?? ''] ?? 'Folga'}</p>
                        ) : (
                          <p className="mt-2 flex flex-wrap items-center gap-x-3 font-mono text-xs">
                            <span className="rounded bg-primary/10 px-1.5 py-0.5 font-bold text-primary">
                              {a.start}–{a.end}
                            </span>
                            {a.breakStart && (
                              <span className="inline-flex items-center gap-1 text-muted-foreground">
                                <Coffee className="h-3 w-3" /> {a.breakStart} · {a.breakMinutes} min
                              </span>
                            )}
                            {a.shift && <span className="text-muted-foreground">{a.shift}</span>}
                          </p>
                        )}
                        {editable && (
                          <button
                            onClick={() => setToDelete(a)}
                            aria-label={`Remover alocação de ${a.employeeName}`}
                            className="absolute right-2 top-2 rounded p-1 text-muted-foreground opacity-60 transition hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
                            data-testid={`button-delete-assignment-${a.id}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </li>
                    ))}
                </ul>
              </Panel>
            ))
          )}
        </div>

        <aside className="space-y-5">
          <Panel title={<span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-destructive" /> Alertas ({s.alerts.length})</span>}>
            {!s.alerts.length ? (
              <p className="text-sm text-muted-foreground">Nenhum alerta com base nas regras e mínimos cadastrados.</p>
            ) : (
              <ul className="max-h-96 space-y-2 overflow-auto">
                {s.alerts.map((a, i) => (
                  <li key={i} className="rounded-md border border-border p-2.5 text-sm">
                    <div className="mb-1 flex items-center gap-2">
                      <Pill tone={a.blocking ? 'bad' : 'warn'}>{a.blocking ? 'Bloqueia' : 'Aviso'}</Pill>
                      <span className="font-mono text-[11px] text-muted-foreground">{fmtDate(a.date)}</span>
                    </div>
                    {a.message}
                    {a.employeeId !== null && empName(a.employeeId) && <span className="block text-xs text-muted-foreground">{empName(a.employeeId)}</span>}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-[11px] text-muted-foreground">Os alertas seguem as regras cadastradas e não garantem conformidade legal.</p>
          </Panel>
          <Panel title={<span className="flex items-center gap-2"><History className="h-4 w-4" /> Histórico</span>}>
            {!s.versions.length ? (
              <p className="text-sm text-muted-foreground">Sem versões registradas.</p>
            ) : (
              <ol className="space-y-3 border-l-2 border-primary/25 pl-3">
                {s.versions.map((v, i) => (
                  <li key={i} className="relative">
                    <span className="absolute -left-[17px] top-1 h-2 w-2 rounded-full bg-primary" />
                    <VersionLine v={v} />
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </aside>
      </div>

      {editable && <ScheduleTips tips={tips} />}

      {/* Impressão */}
      <Dialog open={printOpen} onOpenChange={setPrintOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Imprimir escala</DialogTitle>
            <DialogDescription>Folha para o mural com cada dia (dd/mm/aa) e os nomes de quem trabalha.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Button onClick={() => { setPrintSector(''); setPrintOpen(false); setTimeout(() => window.print(), 150); }} data-testid="button-print-all">
              Todos os setores juntos
            </Button>
            <p className="pt-2 text-xs text-muted-foreground">Ou um setor por vez:</p>
            <div className="grid grid-cols-2 gap-2">
              {[...new Set(s.assignments.map((a) => a.sector))].sort().map((sector) => (
                <Button key={sector} variant="outline" onClick={() => { setPrintSector(sector); setPrintOpen(false); setTimeout(() => window.print(), 150); }} data-testid={`button-print-${sector}`}>
                  {sector}
                </Button>
              ))}
            </div>
            <Button variant="secondary" onClick={() => { setPrintSector('__each'); setPrintOpen(false); setTimeout(() => window.print(), 150); }} data-testid="button-print-each">
              Todos os setores, uma folha por setor
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {printSector !== null && <PrintSheet schedule={s} sector={printSector} />}

      {/* Domingos e feriados */}
      <Dialog open={holidayOpen} onOpenChange={setHolidayOpen}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Domingos e feriados</DialogTitle>
            <DialogDescription>
              Nessas datas a escala aceita somente turno único das 06:30 às 11:30, sem revezamento, e trabalha só o mínimo cadastrado.
            </DialogDescription>
          </DialogHeader>
          {(() => {
            const days = scheduleDates(s.startDate, s.endDate);
            const auto = new Map((s.specialDays ?? []).filter((d) => d.source !== 'escala').map((d) => [d.date, d]));
            return (
              <div className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  Domingos, feriados nacionais e feriados cadastrados na tela <Link href="/feriados" className="font-semibold text-primary">Feriados</Link> já entram sozinhos. Marque aqui apenas datas extras desta escala.
                </p>
                <ul className="grid gap-1.5 sm:grid-cols-2">
                  {days.map((d) => {
                    const fixed = auto.get(d), on = !!fixed || holidayDraft.includes(d);
                    return (
                      <li key={d}>
                        <label className={`flex items-center gap-3 rounded-md border px-3 py-2 text-sm ${on ? 'border-primary bg-primary/10' : 'border-border'}`}>
                          <Checkbox checked={on} disabled={!!fixed} onCheckedChange={(v) => setHolidayDraft(v === true ? [...holidayDraft, d].sort() : holidayDraft.filter((x) => x !== d))} data-testid={`checkbox-holiday-${d}`} />
                          <span className="flex-1">
                            <span className="font-mono">{fmtDate(d)}</span> · {weekdayOf(d)}
                            <span className="block text-xs text-muted-foreground">{fixed ? (fixed.source === 'domingo' ? 'Domingo — automático' : `${fixed.source === 'nacional' ? 'Feriado nacional' : 'Feriado cadastrado'}: ${fixed.name}${fixed.closed ? ' · loja fechada' : ''}`) : on ? 'Feriado marcado nesta escala' : 'Dia normal'}</span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
                {s.assignments.length > 0 && <p className="rounded-md border border-accent bg-accent/20 p-3 text-sm">Alocações já existentes fora do turno único nessas datas aparecerão como conflito e precisarão ser ajustadas antes da publicação.</p>}
                {actError && <p role="alert" className="text-sm text-destructive">{actError}</p>}
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setHolidayOpen(false)}>Cancelar</Button>
            <Button disabled={act.isPending} onClick={async () => { if (await runAction({ action: 'set_holidays', holidays: holidayDraft }, 'Domingos e feriados atualizados')) setHolidayOpen(false); }} data-testid="button-save-holidays">
              {act.isPending ? 'Salvando…' : 'Salvar datas'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Gerar */}
      <Dialog open={genOpen} onOpenChange={setGenOpen}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Gerar com múltiplos turnos</DialogTitle>
            <DialogDescription>
              Modelo {s.model}. Todos os turnos cadastrados serão considerados para distribuir a equipe. A geração só funciona em escalas vazias e não publica automaticamente.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-md border p-3 text-sm space-y-1.5" data-testid="generate-rest-rules">
              <p className="font-semibold">Folgas distribuídas automaticamente</p>
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                <li>Domingos e feriados: trabalha só o mínimo cadastrado por setor (ex.: 5 na frente de caixa), em turno único 06:30–11:30 com 15 min de intervalo escalonado. O restante folga.</li>
                <li>Setores sem escala no fim de semana (ex.: Administração e Faturamento, definido em Cadastros › Setores) folgam sábado e domingo, e essas são as 2 folgas da semana.</li>
                <li>Feriado com loja fechada: ninguém trabalha, mas o feriado não substitui a folga semanal (Lei 605/49).</li>
                <li>Revezamento de domingos: homens folgam ao menos 1 domingo a cada 3 semanas; mulheres, 1 domingo a cada 2 (art. 386 CLT). Sem sexo no cadastro, vale a regra das mulheres.</li>
                <li>Intervalo legal: acima de 4h até 6h, 15 min; acima de 6h, 1h.</li>
                <li>No máximo 6 dias seguidos sem folga, inclusive na virada entre escalas, e 11h de descanso entre jornadas. Quem fecha a loja no sábado não abre no domingo.</li>
                <li>Duas folgas por semana, de segunda a quinta, equilibradas por setor. Sexta e sábado só quando não houver outra opção legal.</li>
                <li>{s.model === 'rotativo' ? 'Escala rotativa: o dia da folga muda a cada semana.' : 'Escala fixa: cada pessoa mantém o mesmo dia de folga toda semana.'}</li>
              </ul>
            </div>
            <Field label="Turnos disponíveis">
              {shifts.data?.length ? (
                <div className="flex flex-wrap gap-2" data-testid="generate-all-shifts">
                  {shifts.data.map(sh=><span key={sh.id} className="rounded-md border bg-muted/40 px-3 py-2 text-sm">{sh.name} · {String(sh.data.start)}–{String(sh.data.end)}</span>)}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nenhum turno cadastrado. <Link href="/cadastros" className="font-semibold text-primary">Cadastre em Cadastros</Link>.
                </p>
              )}
            </Field>
            <div className="rounded-md border p-3 text-sm space-y-2">
              <p className="font-semibold">Horários fixos por colaborador</p>
              <p className="text-muted-foreground">Quem ainda não tem turno será distribuído conforme cobertura, jornada e disponibilidade. O turno escolhido será salvo no cadastro e mantido nas próximas escalas, inclusive no modelo rotativo.</p>
              <p className="text-muted-foreground">Nos demais dias, cada pessoa mantém seu turno fixo. Se o turno fixo de alguém estiver fora do horário de funcionamento, a geração para e indica o nome, em vez de deixar a pessoa de folga em todos os dias úteis.</p>
              <ul className="max-h-44 overflow-y-auto divide-y" data-testid="generate-fixed-shifts">
                {(employees.data??[]).filter(e=>e.active&&e.eligible).map(e=><li key={e.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{e.name} · {e.sector}</span><span className="text-muted-foreground">{e.fixedShiftId ? shifts.data?.find(sh=>sh.id===e.fixedShiftId)?.name ?? 'Turno removido: corrija o cadastro' : 'Distribuição automática'}</span></li>)}
              </ul>
              <Link href="/colaboradores" className="font-semibold text-primary">Definir ou alterar turnos no cadastro de colaboradores</Link>
            </div>
            {actError && <p role="alert" className="text-sm text-destructive">{actError}</p>}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setGenOpen(false)}>
              Cancelar
            </Button>
            <Button
              disabled={!shifts.data?.length || !employees.data?.some(e=>e.active&&e.eligible) || act.isPending}
              onClick={async () => {
                if (await runAction({ action: 'generate' }, 'Alocações geradas com folgas automáticas')) setGenOpen(false);
              }}
              data-testid="button-confirm-generate"
            >
              {act.isPending ? 'Gerando…' : 'Gerar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Publicar */}
      <Dialog open={pubOpen} onOpenChange={setPubOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Publicar escala</DialogTitle>
            <DialogDescription>Após publicar, os colaboradores alocados passam a ver a escala.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {needsJustification && (
              <div className="rounded-md border border-accent bg-accent/20 p-3 text-sm">
                Esta escala tem {s.alerts.length} alerta(s). Publicar exige justificativa registrada.
              </div>
            )}
            {needsJustification && (
              <Field label="Justificativa" htmlFor="pub-just">
                <Textarea id="pub-just" value={justification} onChange={(e) => setJustification(e.target.value)} rows={3} data-testid="input-publish-justification" />
              </Field>
            )}
            <label className="flex items-start gap-3 text-sm">
              <Checkbox checked={confirmed} onCheckedChange={(v) => setConfirmed(v === true)} data-testid="checkbox-publish-confirm" />
              Confirmo que revisei as alocações e os alertas desta escala.
            </label>
            {actError && <p role="alert" className="text-sm text-destructive">{actError}</p>}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPubOpen(false)}>
              Cancelar
            </Button>
            <Button
              disabled={!confirmed || (needsJustification && justification.trim().length < 10) || act.isPending}
              onClick={async () => {
                const data: ScheduleAction = { action: 'publish', confirmed: true, ...(needsJustification ? { justification: justification.trim() } : {}) };
                if (await runAction(data, 'Escala publicada')) setPubOpen(false);
              }}
              data-testid="button-confirm-publish"
            >
              {act.isPending ? 'Publicando…' : 'Publicar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Alocação */}
      <Dialog open={asgOpen} onOpenChange={setAsgOpen}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Nova alocação</DialogTitle>
            <DialogDescription>Turnos começam e terminam no mesmo dia. Em folga, os horários ficam em branco.</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              submitAssignment();
            }}
          >
            <Field label="Colaborador" htmlFor="asg-emp" className="sm:col-span-2">
              <select id="asg-emp" value={asg.employeeId} onChange={(e) => pickEmployee(e.target.value)} className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm" data-testid="select-assignment-employee">
                <option value="">Escolha</option>
                {(employees.data ?? [])
                  .filter((e) => e.active && e.eligible)
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} · {e.sector}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Data" htmlFor="asg-date">
              <Input id="asg-date" type="date" min={s.startDate} max={s.endDate} value={asg.date} onChange={(e) => withDate(e.target.value)} data-testid="input-assignment-date" />
            </Field>
            <label className="flex items-center gap-3 self-end rounded-md border border-border px-3 py-2 text-sm">
              <Checkbox checked={asg.dayOff} onCheckedChange={(v) => setAsg({ ...asg, dayOff: v === true })} data-testid="checkbox-day-off" />
              Dia de folga
            </label>
            {!asg.dayOff && specialDate(asg.date) && (
              <div className="rounded-md border border-primary/40 bg-primary/10 p-3 text-sm sm:col-span-2" data-testid="single-shift-notice">
                <b>{SINGLE_SHIFT.label}: 06:30–11:30.</b> Nesta data não há revezamento; o horário é fixo. São 5h de trabalho, então há intervalo obrigatório de 15 min (art. 71 CLT): escolha o início abaixo.
              </div>
            )}
            {!asg.dayOff && specialDate(asg.date) && (
              <Field label="Início do intervalo de 15 min" htmlFor="asg-bs-single">
                <Input id="asg-bs-single" type="time" min="07:00" max="11:00" value={asg.breakStart} onChange={(e) => setAsg({ ...asg, breakStart: e.target.value, breakMinutes: String(SINGLE_SHIFT.breakMinutes) })} />
              </Field>
            )}
            {!asg.dayOff && !specialDate(asg.date) && (
              <>
                <Field label="Turno" htmlFor="asg-shift" className="sm:col-span-2">
                  <select id="asg-shift" value={asg.shift} onChange={(e) => pickShift(e.target.value)} className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm" data-testid="select-assignment-shift">
                    <option value="">Personalizado</option>
                    {(shifts.data ?? []).map((sh) => (
                      <option key={sh.id} value={sh.name}>
                        {sh.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Entrada" htmlFor="asg-start">
                  <Input id="asg-start" type="time" value={asg.start} onChange={(e) => setAsg({ ...asg, start: e.target.value })} data-testid="input-assignment-start" />
                </Field>
                {!asg.shift && <Field label="Nome do turno personalizado" htmlFor="asg-custom">
                  <Input id="asg-custom" placeholder="Personalizado" value={customShift} onChange={e=>setCustomShift(e.target.value)} />
                </Field>}
                <Field label="Saída" htmlFor="asg-end">
                  <Input id="asg-end" type="time" value={asg.end} onChange={(e) => setAsg({ ...asg, end: e.target.value })} data-testid="input-assignment-end" />
                </Field>
                <Field label="Início do intervalo" htmlFor="asg-bs">
                  <Input id="asg-bs" type="time" disabled={Number(asg.breakMinutes || 0) === 0} value={Number(asg.breakMinutes || 0) === 0 ? '' : asg.breakStart} onChange={(e) => setAsg({ ...asg, breakStart: e.target.value })} data-testid="input-assignment-break-start" />
                </Field>
                <Field label="Intervalo (min)" htmlFor="asg-bm">
                  <Input id="asg-bm" type="number" min={0} max={240} value={asg.breakMinutes} onChange={(e) => setAsg({ ...asg, breakMinutes: e.target.value, breakStart: Number(e.target.value) === 0 ? '' : asg.breakStart })} data-testid="input-assignment-break-minutes" />
                </Field>
              </>
            )}
            <Field label="Setor" htmlFor="asg-sector">
              <Input id="asg-sector" list="asg-sectors" value={asg.sector} onChange={(e) => setAsg({ ...asg, sector: e.target.value })} data-testid="input-assignment-sector" />
              <datalist id="asg-sectors">
                {(sectors.data ?? []).map((x) => (
                  <option key={x.id} value={x.name} />
                ))}
              </datalist>
            </Field>
            <Field label="Função" htmlFor="asg-job">
              <Input id="asg-job" list="asg-jobs" value={asg.jobTitle} onChange={(e) => setAsg({ ...asg, jobTitle: e.target.value })} data-testid="input-assignment-job" />
              <datalist id="asg-jobs">
                {(jobs.data ?? []).map((x) => (
                  <option key={x.id} value={x.name} />
                ))}
              </datalist>
            </Field>
            {asgError && (
              <p role="alert" className="text-sm text-destructive sm:col-span-2">
                {asgError}
              </p>
            )}
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="ghost" onClick={() => setAsgOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={addAsg.isPending} data-testid="button-save-assignment">
                {addAsg.isPending ? 'Salvando…' : 'Adicionar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover alocação?</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete && `${toDelete.employeeName} em ${fmtDate(toDelete.date)}. A remoção fica registrada no histórico.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-confirm-delete-assignment"
              onClick={async () => {
                if (!toDelete) return;
                try {
                  await delAsg.mutateAsync({ id: toDelete.id });
                  await after();
                  toast({ title: 'Alocação removida' });
                } catch (e) {
                  toast({ title: 'Não foi possível remover', description: errMsg(e), variant: 'destructive' });
                }
                setToDelete(null);
              }}
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
