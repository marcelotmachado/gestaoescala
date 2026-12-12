import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { useListSchedules, useCreateSchedule, type ScheduleInputModel } from '@workspace/api-client-react';
import { Plus, CalendarRange, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { PageHeader, LoadingBlock, ErrorBlock, EmptyBlock, Field, Pill, statusTone } from '@/components/common';
import { useProfile, can } from '@/components/shell';
import { useToast } from '@/hooks/use-toast';
import { fmtDate, fmtDateTime, errMsg, refresh, SCHEDULE_STATUS } from '@/lib/format';
import { cn } from '@/lib/utils';

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function preset(kind: 'semana' | 'mes') {
  const now = new Date();
  if (kind === 'semana') {
    const start = new Date(now);
    start.setDate(now.getDate() + ((8 - now.getDay()) % 7 || 7));
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return { startDate: iso(start), endDate: iso(end) };
  }
  const start = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 2, 0);
  return { startDate: iso(start), endDate: iso(end) };
}

export default function Escalas() {
  const profile = useProfile();
  const list = useListSchedules();
  const qc = useQueryClient();
  const create = useCreateSchedule();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState<'semana' | 'mes'>('semana');
  const [form, setForm] = useState({ title: '', ...preset('semana'), model: 'fixo' as ScheduleInputModel });
  const [error, setError] = useState('');
  const editable = can.editSchedules(profile.role);

  const pick = (p: 'semana' | 'mes') => {
    setPeriod(p);
    setForm((f) => ({ ...f, ...preset(p) }));
  };

  const submit = () => {
    if (!form.title.trim()) return setError('Dê um título à escala.');
    if (!form.startDate || !form.endDate || form.endDate < form.startDate) return setError('Período inválido.');
    setError('');
    create.mutate(
      { data: { ...form, title: form.title.trim() } },
      {
        onSuccess: async (s) => {
          await refresh(qc, '/api/schedules', '/api/dashboard', '/api/audit');
          toast({ title: 'Escala criada', description: s.title });
          setOpen(false);
          setLocation(`/escalas/${s.id}`);
        },
        onError: (e) => setError(errMsg(e)),
      },
    );
  };

  return (
    <>
      <PageHeader
        kicker="Operação"
        title="Escalas"
        description={
          profile.role === 'colaborador'
            ? 'Escalas publicadas em que você aparece.'
            : 'Semanais ou mensais, em modelo fixo ou rotativo. Gere, revise e publique.'
        }
        actions={
          editable && (
            <Button onClick={() => setOpen(true)} data-testid="button-new-schedule">
              <Plus className="mr-2 h-4 w-4" /> Nova escala
            </Button>
          )
        }
      />
      {list.isLoading ? (
        <LoadingBlock />
      ) : list.isError ? (
        <ErrorBlock error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data?.length ? (
        <EmptyBlock
          title={profile.role === 'colaborador' ? 'Nenhuma escala publicada' : 'Nenhuma escala ainda'}
          text={editable ? 'Crie a primeira escala da semana ou do mês.' : 'Assim que houver escala publicada, ela aparece aqui.'}
          icon={<CalendarRange className="h-5 w-5" />}
          action={editable ? <Button onClick={() => setOpen(true)}>Criar escala</Button> : undefined}
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.data.map((s, i) => (
            <li key={s.id} className="rise" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
              <Link
                href={`/escalas/${s.id}`}
                className="tag-edge group block rounded-xl border border-card-border bg-card p-4 pl-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
                data-testid={`card-schedule-${s.id}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-display text-lg font-bold leading-tight">{s.title}</p>
                  <Pill tone={statusTone(s.status)}>{SCHEDULE_STATUS[s.status] ?? s.status}</Pill>
                </div>
                <p className="mt-2 font-mono text-sm">
                  {fmtDate(s.startDate)} → {fmtDate(s.endDate)}
                </p>
                <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {s.model === 'fixo' ? 'Fixo' : 'Rotativo'} · v{s.version} · criada {fmtDateTime(s.createdAt)}
                  </span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Nova escala</DialogTitle>
            <DialogDescription>Depois de criar, gere as alocações ou adicione dia a dia.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <Field label="Título" htmlFor="sch-title">
              <Input id="sch-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ex.: Escala semana 32" data-testid="input-schedule-title" />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              {(['semana', 'mes'] as const).map((p) => (
                <button
                  type="button"
                  key={p}
                  onClick={() => pick(p)}
                  aria-pressed={period === p}
                  className={cn('rounded-md border px-3 py-2 text-sm font-semibold', period === p ? 'border-primary bg-primary/10 text-primary' : 'border-border')}
                  data-testid={`button-period-${p}`}
                >
                  {p === 'semana' ? 'Semanal' : 'Mensal'}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Início" htmlFor="sch-start">
                <Input id="sch-start" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} data-testid="input-schedule-start" />
              </Field>
              <Field label="Fim" htmlFor="sch-end">
                <Input id="sch-end" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} data-testid="input-schedule-end" />
              </Field>
            </div>
            <Field label="Modelo">
              <div className="grid grid-cols-2 gap-2">
                {(['fixo', 'rotativo'] as const).map((m) => (
                  <button
                    type="button"
                    key={m}
                    onClick={() => setForm({ ...form, model: m })}
                    aria-pressed={form.model === m}
                    className={cn('rounded-md border p-3 text-left text-sm', form.model === m ? 'border-primary bg-primary/10' : 'border-border')}
                    data-testid={`button-model-${m}`}
                  >
                    <b className="block">{m === 'fixo' ? 'Fixo' : 'Rotativo'}</b>
                    <span className="text-xs text-muted-foreground">{m === 'fixo' ? 'Mesmas folgas toda semana' : 'Folgas giram entre a equipe'}</span>
                  </button>
                ))}
              </div>
            </Field>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={create.isPending} data-testid="button-create-schedule">
                {create.isPending ? 'Criando…' : 'Criar escala'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
