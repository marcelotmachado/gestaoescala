import { useState, type ReactNode } from 'react';
import type { ConfigInputKind, ConfigRecord } from '@workspace/api-client-react';
import { Plus, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { LoadingBlock, ErrorBlock, EmptyBlock, Field } from '@/components/common';
import { useConfigList, useSaveConfig } from '@/hooks/use-config';
import { WEEKDAYS, WEEKDAYS_SHORT, fmtDateTime, isTime, minutes, numOrNull, strOf } from '@/lib/format';

export type FieldSpec = {
  key: string;
  label: string;
  type: 'text' | 'time' | 'number' | 'weekday' | 'select' | 'bool' | 'textarea' | 'date' | 'days';
  options?: { value: string; label: string }[];
  hint?: string;
  required?: boolean;
  wide?: boolean;
  placeholder?: string;
};

type Values = Record<string, string | boolean>;

function initial(fields: FieldSpec[], rec?: ConfigRecord | null): { name: string; values: Values } {
  const values: Values = {};
  for (const f of fields) {
    const v = rec?.data?.[f.key];
    values[f.key] = f.type === 'bool' ? v === true : f.type === 'days' ? (Array.isArray(v) ? v.join(',') : f.placeholder ?? '') : strOf(v);
  }
  return { name: rec?.name ?? '', values };
}

export function buildData(fields: FieldSpec[], values: Values) {
  const data: Record<string, unknown> = {};
  for (const f of fields) {
    const v = values[f.key];
    if (f.type === 'bool') data[f.key] = v === true;
    else if (f.type === 'days') data[f.key] = String(v).split(',').filter(Boolean).map(Number).sort();
    else if (f.type === 'number' || f.type === 'weekday') data[f.key] = numOrNull(String(v));
    else data[f.key] = String(v).trim();
  }
  return data;
}

export function ConfigForm({
  fields,
  values,
  setValues,
  name,
  setName,
  nameLabel,
  idPrefix,
  hideName,
}: {
  fields: FieldSpec[];
  values: Values;
  setValues: (v: Values) => void;
  name: string;
  setName: (v: string) => void;
  nameLabel: string;
  idPrefix: string;
  hideName?: boolean;
}) {
  const set = (k: string, v: string | boolean) => setValues({ ...values, [k]: v });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {!hideName && (
        <Field label={nameLabel} htmlFor={`${idPrefix}-name`} className="sm:col-span-2">
          <Input id={`${idPrefix}-name`} value={name} onChange={(e) => setName(e.target.value)} data-testid={`input-${idPrefix}-name`} />
        </Field>
      )}
      {fields.map((f) => {
        const id = `${idPrefix}-${f.key}`;
        const v = values[f.key];
        const cls = f.wide || f.type === 'textarea' ? 'sm:col-span-2' : '';
        if (f.type === 'bool')
          return (
            <label key={f.key} htmlFor={id} className={`flex cursor-pointer items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-sm ${cls}`}>
              <span>
                {f.label}
                {f.hint && <span className="block text-[11px] text-muted-foreground">{f.hint}</span>}
              </span>
              <Switch id={id} checked={v === true} onCheckedChange={(c) => set(f.key, c)} data-testid={`switch-${id}`} />
            </label>
          );
        let control: ReactNode;
        if (f.type === 'days') {
          const on = String(v).split(',').filter(Boolean).map(Number);
          control = (
            <div className="flex flex-wrap gap-1.5" role="group" id={id}>
              {WEEKDAYS_SHORT.map((d, i) => (
                <button key={d} type="button" aria-pressed={on.includes(i)} data-testid={`${id}-${i}`}
                  onClick={() => set(f.key, (on.includes(i) ? on.filter((x) => x !== i) : [...on, i]).sort().join(','))}
                  className={`h-9 w-11 rounded-md border text-xs font-semibold ${on.includes(i) ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:bg-muted'}`}>
                  {d}
                </button>
              ))}
            </div>
          );
        } else if (f.type === 'textarea')
          control = <Textarea id={id} rows={3} value={String(v)} onChange={(e) => set(f.key, e.target.value)} data-testid={`input-${id}`} />;
        else if (f.type === 'select' || f.type === 'weekday') {
          const opts = f.type === 'weekday' ? WEEKDAYS.map((w, i) => ({ value: String(i), label: w })) : (f.options ?? []);
          control = (
            <select id={id} value={String(v)} onChange={(e) => set(f.key, e.target.value)} className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm" data-testid={`select-${id}`}>
              <option value="">{f.type === 'weekday' ? 'Escolha o dia' : 'Escolha'}</option>
              {opts.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          );
        } else
          control = (
            <Input
              id={id}
              type={f.type === 'time' ? 'time' : f.type === 'date' ? 'date' : 'text'}
              inputMode={f.type === 'number' ? 'decimal' : undefined}
              placeholder={f.placeholder ?? (f.type === 'number' ? 'Não cadastrado' : undefined)}
              value={String(v)}
              onChange={(e) => set(f.key, e.target.value)}
              data-testid={`input-${id}`}
            />
          );
        return (
          <Field key={f.key} label={f.label + (f.required ? ' *' : '')} htmlFor={id} hint={f.hint} className={cls}>
            {control}
          </Field>
        );
      })}
    </div>
  );
}

export function validate(fields: FieldSpec[], values: Values): string {
  for (const f of fields) {
    const v = values[f.key];
    if (f.required && f.type !== 'bool' && String(v).trim() === '') return `Preencha: ${f.label}.`;
    if (f.type === 'time' && v && !isTime(String(v))) return `${f.label}: use HH:mm.`;
    if (f.type === 'number' && String(v).trim() !== '' && numOrNull(String(v)) === null) return `${f.label}: número inválido.`;
  }
  const s = values.start, e = values.end;
  if (typeof s === 'string' && typeof e === 'string' && isTime(s) && isTime(e) && minutes(e) <= minutes(s))
    return 'O horário final deve ser depois do inicial (mesmo dia).';
  return '';
}

export function ConfigCrud({
  kind,
  fields,
  title,
  noun,
  nameLabel = 'Nome',
  enabled = true,
  render,
  extraValidate,
  emptyText,
  sort,
}: {
  kind: ConfigInputKind;
  fields: FieldSpec[];
  title: string;
  noun: string;
  nameLabel?: string;
  enabled?: boolean;
  render: (r: ConfigRecord) => ReactNode;
  extraValidate?: (v: Values, name: string) => string;
  emptyText?: string;
  sort?: (a: ConfigRecord, b: ConfigRecord) => number;
}) {
  const list = useConfigList(kind, enabled);
  const { save, pending } = useSaveConfig();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ConfigRecord | null>(null);
  const [name, setName] = useState('');
  const [values, setValues] = useState<Values>({});
  const [error, setError] = useState('');

  const start = (rec: ConfigRecord | null) => {
    const i = initial(fields, rec);
    setEditing(rec);
    setName(i.name);
    setValues(i.values);
    setError('');
    setOpen(true);
  };

  const submit = async () => {
    if (!name.trim()) return setError(`Preencha: ${nameLabel}.`);
    const err = validate(fields, values) || extraValidate?.(values, name) || '';
    if (err) return setError(err);
    if (await save(kind, name.trim(), buildData(fields, values), editing)) setOpen(false);
  };

  const rows = (list.data ?? []).slice().sort(sort ?? ((a, b) => a.name.localeCompare(b.name, 'pt-BR')));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">{title}</h2>
        <Button size="sm" onClick={() => start(null)} data-testid={`button-new-${kind}`}>
          <Plus className="mr-1.5 h-4 w-4" /> Adicionar {noun}
        </Button>
      </div>
      {list.isLoading ? (
        <LoadingBlock rows={4} />
      ) : list.isError ? (
        <ErrorBlock error={list.error} onRetry={() => list.refetch()} />
      ) : !rows.length ? (
        <EmptyBlock title={`Nenhum(a) ${noun} cadastrado(a)`} text={emptyText} action={<Button size="sm" onClick={() => start(null)}>Adicionar</Button>} />
      ) : (
        <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((r, i) => (
            <li key={r.id} className="tag-edge rise group rounded-lg border border-card-border bg-card p-3.5 pl-5 shadow-sm" style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }} data-testid={`card-${kind}-${r.id}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{r.name}</p>
                  <div className="mt-1 text-sm text-muted-foreground">{render(r)}</div>
                </div>
                <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={() => start(r)} aria-label={`Editar ${r.name}`} data-testid={`button-edit-${kind}-${r.id}`}>
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
              </div>
              <p className="mt-2 font-mono text-[10px] text-muted-foreground">
                v{r.version} · {r.createdBy} · {fmtDateTime(r.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{editing ? `Editar ${noun}` : `Adicionar ${noun}`}</DialogTitle>
            <DialogDescription>{editing ? `Salvar cria a versão ${editing.version + 1}. As versões anteriores ficam no histórico.` : 'Campos numéricos vazios ficam como não cadastrados.'}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <ConfigForm fields={fields} values={values} setValues={setValues} name={name} setName={setName} nameLabel={nameLabel} idPrefix={kind} />
            {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
            <DialogFooter className="mt-5">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={pending} data-testid={`button-save-${kind}`}>
                {pending ? 'Salvando…' : 'Salvar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
