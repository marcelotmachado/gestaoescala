import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useListEmployees,
  useCreateEmployee,
  useUpdateEmployee,
  useExportEmployees,
  type Employee,
  type EmployeeInput,
} from '@workspace/api-client-react';
import { Plus, Download, Search, Pencil, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { PageHeader, LoadingBlock, ErrorBlock, EmptyBlock, Field, Pill, NoAccess } from '@/components/common';
import { useProfile, can } from '@/components/shell';
import { useConfigList } from '@/hooks/use-config';
import { useToast } from '@/hooks/use-toast';
import { WEEKDAYS_SHORT, errMsg, numOrNull, strOf, refresh, downloadText, initials } from '@/lib/format';
import { cn } from '@/lib/utils';

type FormState = Omit<EmployeeInput, 'weeklyHours' | 'dailyHours' | 'breakMinutes' | 'skills'> & {
  weeklyHours: string;
  dailyHours: string;
  breakMinutes: string;
  skills: string;
};

const EMPTY: FormState = {
  name: '',
  jobTitle: '',
  sector: '',
  owner: false,
  eligible: true,
  active: true,
  contractType: '',
  contractConfirmed: false,
  weeklyHours: '',
  dailyHours: '',
  breakMinutes: '',
  availableDays: [],
  skills: '',
  fixedShiftId: null,
  sex: null,
};

function toForm(e: Employee): FormState {
  return {
    name: e.name,
    jobTitle: e.jobTitle,
    sector: e.sector,
    owner: e.owner,
    eligible: e.eligible,
    active: e.active,
    contractType: e.contractType,
    contractConfirmed: e.contractConfirmed,
    weeklyHours: strOf(e.weeklyHours),
    dailyHours: strOf(e.dailyHours),
    breakMinutes: strOf(e.breakMinutes),
    availableDays: [...e.availableDays],
    skills: e.skills.join(', '),
    fixedShiftId: e.fixedShiftId ?? null,
    sex: e.sex ?? null,
  };
}

export function DayPicker({ value, onChange, idPrefix }: { value: number[]; onChange: (v: number[]) => void; idPrefix: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group">
      {WEEKDAYS_SHORT.map((d, i) => {
        const on = value.includes(i);
        return (
          <button
            key={d}
            type="button"
            aria-pressed={on}
            data-testid={`${idPrefix}-${i}`}
            onClick={() => onChange(on ? value.filter((x) => x !== i) : [...value, i].sort())}
            className={cn(
              'h-9 w-11 rounded-md border text-xs font-semibold transition-all active:scale-95',
              on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:bg-muted',
            )}
          >
            {d}
          </button>
        );
      })}
    </div>
  );
}

function SwitchRow({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-sm">
      {label}
      <Switch id={id} checked={checked} onCheckedChange={onChange} data-testid={`switch-${id}`} />
    </label>
  );
}

export default function Colaboradores() {
  const profile = useProfile();
  const allowed = can.manageEmployees(profile.role);
  const list = useListEmployees({ query: { queryKey: ['/api/employees'], enabled: allowed } });
  const sectors = useConfigList('sector', allowed);
  const jobs = useConfigList('job', allowed);
  const shifts = useConfigList('shift', allowed);
  const qc = useQueryClient();
  const { toast } = useToast();
  const create = useCreateEmployee();
  const update = useUpdateEmployee();
  const exporter = useExportEmployees();

  const [q, setQ] = useState('');
  const [sectorFilter, setSectorFilter] = useState('');
  const [status, setStatus] = useState<'todos' | 'ativos' | 'inativos'>('ativos');
  const [editing, setEditing] = useState<Employee | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState('');

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (list.data ?? []).filter(
      (e) =>
        (!t || `${e.name} ${e.jobTitle} ${e.sector} ${e.skills.join(' ')}`.toLowerCase().includes(t)) &&
        (!sectorFilter || e.sector === sectorFilter) &&
        (status === 'todos' || (status === 'ativos' ? e.active : !e.active)),
    );
  }, [list.data, q, sectorFilter, status]);

  const sectorNames = useMemo(
    () => Array.from(new Set([...(sectors.data ?? []).map((s) => s.name), ...(list.data ?? []).map((e) => e.sector)].filter(Boolean))).sort(),
    [sectors.data, list.data],
  );

  if (!allowed) return <NoAccess />;

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  const openNew = () => {
    setEditing(null);
    setForm(EMPTY);
    setError('');
    setOpen(true);
  };
  const openEdit = (e: Employee) => {
    setEditing(e);
    setForm(toForm(e));
    setError('');
    setOpen(true);
  };

  const submit = async () => {
    if (!form.name.trim()) return setError('Informe o nome.');
    const data: EmployeeInput = {
      ...form,
      name: form.name.trim(),
      weeklyHours: numOrNull(form.weeklyHours),
      dailyHours: numOrNull(form.dailyHours),
      breakMinutes: numOrNull(form.breakMinutes),
      skills: form.skills.split(',').map((s) => s.trim()).filter(Boolean),
    };
    try {
      if (editing) await update.mutateAsync({ id: editing.id, data });
      else await create.mutateAsync({ data });
      await refresh(qc, '/api/employees', '/api/dashboard', '/api/audit', '/api/schedules');
      toast({ title: editing ? 'Cadastro atualizado' : 'Colaborador incluído', description: data.name });
      setOpen(false);
    } catch (e) {
      setError(errMsg(e));
    }
  };

  const doExport = () =>
    exporter.mutate(undefined, {
      onSuccess: (r) => {
        downloadText(r.filename, r.csv);
        toast({ title: 'Exportação pronta', description: r.filename });
        refresh(qc, '/api/audit');
      },
      onError: (e) => toast({ title: 'Falha na exportação', description: errMsg(e), variant: 'destructive' }),
    });

  const pending = create.isPending || update.isPending;

  return (
    <>
      <PageHeader
        kicker="Pessoas"
        title="Colaboradores"
        description="Cadastro completo da equipe. Campos numéricos vazios ficam como não cadastrados."
        actions={
          <>
            <Button variant="outline" onClick={doExport} disabled={exporter.isPending} data-testid="button-export">
              <Download className="mr-2 h-4 w-4" /> {exporter.isPending ? 'Exportando…' : 'Exportar CSV'}
            </Button>
            <Button onClick={openNew} data-testid="button-new-employee">
              <Plus className="mr-2 h-4 w-4" /> Novo colaborador
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Buscar colaborador"
            placeholder="Buscar por nome, função, setor ou habilidade"
            className="pl-9"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            data-testid="input-search"
          />
        </div>
        <select
          aria-label="Filtrar por setor"
          value={sectorFilter}
          onChange={(e) => setSectorFilter(e.target.value)}
          className="h-9 rounded-md border border-input bg-card px-3 text-sm"
          data-testid="select-sector-filter"
        >
          <option value="">Todos os setores</option>
          {sectorNames.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <div className="flex rounded-md border border-border bg-card p-0.5" role="group" aria-label="Situação">
          {(['ativos', 'inativos', 'todos'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setStatus(s)}
              aria-pressed={status === s}
              className={cn('rounded px-3 py-1.5 text-xs font-semibold capitalize', status === s ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {list.isLoading ? (
        <LoadingBlock rows={8} />
      ) : list.isError ? (
        <ErrorBlock error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data?.length ? (
        <EmptyBlock title="Nenhum colaborador cadastrado" text="Inclua o primeiro colaborador para começar a montar escalas." icon={<Users className="h-5 w-5" />} action={<Button onClick={openNew}>Incluir colaborador</Button>} />
      ) : !rows.length ? (
        <EmptyBlock title="Nenhum resultado" text="Ajuste a busca ou os filtros." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-card-border bg-card">
          <p className="border-b border-border px-4 py-2 font-mono text-[11px] text-muted-foreground" aria-live="polite">
            {rows.length} de {list.data.length} colaboradores
          </p>
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="text-left font-mono text-[10.5px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-2.5">Nome</th>
                <th>Setor · função</th>
                <th>Contrato</th>
                <th>Jornada</th>
                <th>Dias disponíveis</th>
                <th>Situação</th>
                <th className="px-4" />
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id} className="group border-t border-border transition-colors hover:bg-muted/50" data-testid={`row-employee-${e.id}`}>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary font-display text-xs font-bold">{initials(e.name)}</span>
                      <span>
                        <span className="block font-semibold">{e.name}</span>
                        {e.skills.length > 0 && <span className="text-[11px] text-muted-foreground">{e.skills.slice(0, 3).join(' · ')}</span>}
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className="block">{e.sector || '—'}</span>
                    <span className="text-xs text-muted-foreground">{e.jobTitle || '—'}</span>
                  </td>
                  <td>
                    <span className="block">{e.contractType || 'Não informado'}</span>
                    {!e.contractConfirmed && <span className="text-[11px] text-destructive">não confirmado</span>}
                  </td>
                  <td className="font-mono text-xs">
                    {e.weeklyHours ?? '—'} h/sem · {e.dailyHours ?? '—'} h/dia
                    <span className="block text-muted-foreground">intervalo {e.breakMinutes ?? '—'} min</span>
                    <span className="block text-muted-foreground">Turno: {e.fixedShiftId ? shifts.data?.find(s=>s.id===e.fixedShiftId)?.name ?? 'Cadastro do turno indisponível' : 'Distribuição automática'}</span>
                  </td>
                  <td>
                    <div className="flex gap-0.5">
                      {WEEKDAYS_SHORT.map((d, i) => (
                        <span key={d} title={d} className={cn('h-5 w-5 rounded-sm text-center text-[9px] leading-5', e.availableDays.includes(i) ? 'bg-primary/15 font-bold text-primary' : 'text-muted-foreground/50')}>
                          {d[0]}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      <Pill tone={e.active ? 'ok' : 'mute'}>{e.active ? 'Ativo' : 'Inativo'}</Pill>
                      {e.owner && <Pill tone="info">Sócio</Pill>}
                      {!e.eligible && <Pill tone="warn">Fora da escala</Pill>}
                      {e.eligible && !e.sex && <Pill tone="warn">Sexo não informado</Pill>}
                      {e.eligible && e.availableDays.length < 7 && <Pill tone="info">Indisponível {7 - e.availableDays.length} dia(s)</Pill>}
                    </div>
                  </td>
                  <td className="px-4 text-right">
                    <Button size="sm" variant="ghost" onClick={() => openEdit(e)} aria-label={`Editar ${e.name}`} data-testid={`button-edit-employee-${e.id}`}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{editing ? 'Editar colaborador' : 'Novo colaborador'}</DialogTitle>
            <DialogDescription>Todos os campos são editáveis. Deixe jornada em branco quando não estiver definida.</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <Field label="Nome completo" htmlFor="emp-name" className="sm:col-span-2">
              <Input id="emp-name" value={form.name} maxLength={150} onChange={(e) => set('name', e.target.value)} data-testid="input-employee-name" />
            </Field>
            <Field label="Setor" htmlFor="emp-sector">
              <Input id="emp-sector" list="sector-options" value={form.sector} onChange={(e) => set('sector', e.target.value)} data-testid="input-employee-sector" />
              <datalist id="sector-options">
                {sectorNames.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </Field>
            <Field label="Função" htmlFor="emp-job">
              <Input id="emp-job" list="job-options" value={form.jobTitle} onChange={(e) => set('jobTitle', e.target.value)} data-testid="input-employee-job" />
              <datalist id="job-options">
                {(jobs.data ?? []).map((j) => (
                  <option key={j.id} value={j.name} />
                ))}
              </datalist>
            </Field>
            <Field label="Sexo" htmlFor="emp-sex" hint="Define o revezamento de domingos: mulheres folgam 1 domingo a cada 2 (art. 386 CLT); homens, 1 a cada 3.">
              <select id="emp-sex" value={form.sex ?? ''} onChange={(e) => set('sex', e.target.value === 'F' || e.target.value === 'M' ? e.target.value : null)} className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm" data-testid="select-employee-sex">
                <option value="">Não informado (aplica a regra das mulheres)</option>
                <option value="F">Feminino</option>
                <option value="M">Masculino</option>
              </select>
            </Field>
            <Field label="Tipo de contrato" htmlFor="emp-contract" hint="Ex.: CLT, intermitente, aprendiz">
              <Input id="emp-contract" value={form.contractType} onChange={(e) => set('contractType', e.target.value)} data-testid="input-employee-contract" />
            </Field>
            <Field label="Habilidades" htmlFor="emp-skills" hint="Separe por vírgula">
              <Input id="emp-skills" value={form.skills} onChange={(e) => set('skills', e.target.value)} data-testid="input-employee-skills" />
            </Field>
            <Field label="Turno fixo" htmlFor="emp-shift" className="sm:col-span-2" hint="A geração mantém este turno. Sem definição, distribui automaticamente uma vez e salva o resultado. Alterações valem apenas para novas escalas.">
              <select id="emp-shift" value={form.fixedShiftId ?? ''} onChange={e=>set('fixedShiftId',e.target.value?Number(e.target.value):null)} className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm" data-testid="select-employee-fixed-shift">
                <option value="">Distribuir automaticamente na próxima geração</option>
                {form.fixedShiftId && !shifts.data?.some(s=>s.id===form.fixedShiftId) && <option value={form.fixedShiftId}>Turno não encontrado — escolha outro</option>}
                {(shifts.data??[]).map(s=><option key={s.id} value={s.id}>{s.name} ({String(s.data.start)}–{String(s.data.end)})</option>)}
              </select>
            </Field>
            <Field label="Horas semanais" htmlFor="emp-weekly">
              <Input id="emp-weekly" inputMode="decimal" value={form.weeklyHours} onChange={(e) => set('weeklyHours', e.target.value)} placeholder="Não cadastrado" data-testid="input-employee-weekly" />
            </Field>
            <Field label="Horas diárias" htmlFor="emp-daily">
              <Input id="emp-daily" inputMode="decimal" value={form.dailyHours} onChange={(e) => set('dailyHours', e.target.value)} placeholder="Não cadastrado" data-testid="input-employee-daily" />
            </Field>
            <Field label="Intervalo (minutos)" htmlFor="emp-break">
              <Input id="emp-break" inputMode="numeric" value={form.breakMinutes} onChange={(e) => set('breakMinutes', e.target.value)} placeholder="Não cadastrado" data-testid="input-employee-break" />
            </Field>
            <Field label="Dias disponíveis" className="sm:col-span-2">
              <DayPicker value={form.availableDays} onChange={(v) => set('availableDays', v)} idPrefix="toggle-day" />
            </Field>
            <div className="grid gap-2 sm:col-span-2 sm:grid-cols-2">
              <SwitchRow id="emp-active" label="Ativo" checked={form.active} onChange={(v) => set('active', v)} />
              <SwitchRow id="emp-eligible" label="Elegível para escala" checked={form.eligible} onChange={(v) => set('eligible', v)} />
              <SwitchRow id="emp-owner" label="Sócio / proprietário" checked={form.owner} onChange={(v) => set('owner', v)} />
              <SwitchRow id="emp-confirmed" label="Contrato confirmado" checked={form.contractConfirmed} onChange={(v) => set('contractConfirmed', v)} />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive sm:col-span-2">
                {error}
              </p>
            )}
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={pending} data-testid="button-save-employee">
                {pending ? 'Salvando…' : 'Salvar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
