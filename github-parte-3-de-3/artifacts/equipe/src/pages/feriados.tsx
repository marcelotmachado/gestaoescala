import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useDeleteConfig } from '@workspace/api-client-react';
import { CalendarDays, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader, Panel, Field, Pill, LoadingBlock, ErrorBlock, NoAccess } from '@/components/common';
import { useProfile, can } from '@/components/shell';
import { useConfigList, useSaveConfig } from '@/hooks/use-config';
import { useToast } from '@/hooks/use-toast';
import { nationalHolidays } from '@/lib/special-days';
import { errMsg, refresh, weekdayOf } from '@/lib/format';

const short = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}`;
const SCOPE: Record<string, string> = { estadual: 'Estadual', municipal: 'Municipal' };

export default function Feriados() {
  const profile = useProfile();
  const allowed = can.holidays(profile.role);
  const editor = can.config(profile.role);
  const decides = can.holidays(profile.role);
  const list = useConfigList('holiday', allowed);
  const { save, pending } = useSaveConfig();
  const del = useDeleteConfig();
  const qc = useQueryClient();
  const { toast } = useToast();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [form, setForm] = useState({ date: '', name: '', scope: 'municipal' });
  const [err, setErr] = useState('');

  const rows = useMemo(() => {
    const records = (list.data ?? []).filter((r) => String(r.data.date).startsWith(String(year)));
    const mark = new Map(records.filter((r) => r.data.scope === 'nacional').map((r) => [String(r.data.date), r]));
    const national = Object.entries(nationalHolidays(year)).map(([date, name]) => ({ date, name, scope: 'nacional', id: null as number | null, record: mark.get(date) ?? null }));
    const registered = records
      .filter((r) => r.data.scope !== 'nacional')
      .map((r) => ({ date: String(r.data.date), name: r.name, scope: String(r.data.scope), id: r.id as number | null, record: r }));
    return [...national, ...registered].sort((a, b) => a.date.localeCompare(b.date));
  }, [list.data, year]);

  if (!allowed) return <NoAccess />;

  const add = async () => {
    setErr('');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) return setErr('Informe a data.');
    if (!form.name.trim()) return setErr('Informe o nome do feriado.');
    if (nationalHolidays(Number(form.date.slice(0, 4)))[form.date]) return setErr('Esta data já é feriado nacional.');
    if (await save('holiday', form.name.trim(), { date: form.date, scope: form.scope, open: true })) setForm({ date: '', name: '', scope: form.scope });
  };

  const [busy, setBusy] = useState('');
  const setOpen = async (r: (typeof rows)[number], open: boolean) => {
    setBusy(r.date);
    if (r.record) await save('holiday', r.record.name, { ...r.record.data, open }, r.record);
    else await save('holiday', r.name, { date: r.date, scope: 'nacional', open });
    setBusy('');
  };

  const remove = async (id: number, name: string) => {
    try {
      await del.mutateAsync({ id });
      await refresh(qc, '/api/config', '/api/schedules');
      toast({ title: 'Feriado excluído', description: name });
    } catch (e) {
      toast({ title: 'Não foi possível excluir', description: errMsg(e), variant: 'destructive' });
    }
  };

  return (
    <>
      <PageHeader
        kicker="Calendário"
        title="Feriados"
        description="Feriados nacionais aparecem sozinhos; RH e administradores cadastram os estaduais e municipais. Defina em cada feriado se haverá expediente. Com expediente: trabalha só o mínimo de domingo, em turno único 06:30–11:30. Loja fechada: ninguém trabalha e o dia já conta como uma das folgas da semana."
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <Panel
          title={
            <span className="flex items-center gap-3">
              <CalendarDays className="h-4 w-4" /> {year}
              <span className="ml-auto flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setYear(year - 1)} data-testid="button-year-prev">‹ {year - 1}</Button>
                <Button size="sm" variant="ghost" onClick={() => setYear(year + 1)} data-testid="button-year-next">{year + 1} ›</Button>
              </span>
            </span>
          }
        >
          {list.isLoading ? (
            <LoadingBlock rows={6} />
          ) : list.isError ? (
            <ErrorBlock error={list.error} onRetry={() => list.refetch()} />
          ) : (
            <ul className="divide-y divide-border">
              {rows.map((r) => (
                <li key={`${r.date}-${r.id ?? 'n'}`} className="flex items-center gap-3 py-2 text-sm" data-testid={`row-holiday-${r.date}`}>
                  <span className="w-20 font-mono">{short(r.date)}</span>
                  <span className="w-20 text-xs text-muted-foreground">{weekdayOf(r.date)}</span>
                  <span className="flex-1">{r.name}</span>
                  <Pill tone={r.scope === 'nacional' ? 'info' : 'mute'}>{r.scope === 'nacional' ? 'Nacional' : SCOPE[r.scope] ?? r.scope}</Pill>
                  {(() => {
                    const open = r.record?.data.open !== false;
                    return decides ? (
                      <select
                        aria-label={`Expediente em ${r.name}`}
                        className={`rounded border p-1 text-xs font-semibold ${open ? 'bg-background' : 'border-destructive/50 bg-destructive/10 text-destructive'}`}
                        value={open ? 'aberto' : 'fechado'}
                        disabled={pending && busy === r.date}
                        onChange={(e) => setOpen(r, e.target.value === 'aberto')}
                        data-testid={`select-holiday-open-${r.date}`}
                      >
                        <option value="aberto">Com expediente</option>
                        <option value="fechado">Loja fechada</option>
                      </select>
                    ) : (
                      <Pill tone={open ? 'mute' : 'bad'}>{open ? 'Com expediente' : 'Loja fechada'}</Pill>
                    );
                  })()}
                  {editor && r.id !== null ? (
                    <button onClick={() => remove(r.id!, r.name)} aria-label={`Excluir ${r.name}`} className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" data-testid={`button-delete-holiday-${r.id}`}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <span className="w-6" />
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        {editor && (
          <Panel title={<span className="flex items-center gap-2"><Plus className="h-4 w-4" /> Cadastrar feriado</span>}>
            <div className="space-y-3">
              <Field label="Data" htmlFor="hol-date">
                <Input id="hol-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} data-testid="input-holiday-date" />
              </Field>
              <Field label="Nome" htmlFor="hol-name">
                <Input id="hol-name" value={form.name} maxLength={150} placeholder="Ex.: Aniversário da cidade" onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="input-holiday-name" />
              </Field>
              <Field label="Tipo">
                <select className="w-full rounded border bg-background p-2 text-sm" value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })} data-testid="select-holiday-scope">
                  <option value="municipal">Municipal</option>
                  <option value="estadual">Estadual</option>
                </select>
              </Field>
              {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
              <Button className="w-full" disabled={pending} onClick={add} data-testid="button-add-holiday">
                {pending ? 'Salvando…' : 'Cadastrar feriado'}
              </Button>
              <p className="text-xs text-muted-foreground">Feriados móveis (como Corpus Christi, se adotado pelo município) devem ser cadastrados a cada ano.</p>
            </div>
          </Panel>
        )}
      </div>
    </>
  );
}
