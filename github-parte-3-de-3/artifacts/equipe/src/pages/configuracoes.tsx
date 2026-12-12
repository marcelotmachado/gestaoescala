import { useEffect, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader, NoAccess, LoadingBlock, ErrorBlock, Panel } from '@/components/common';
import { ConfigForm, buildData, validate, type FieldSpec } from '@/components/config-editor';
import { useProfile, can } from '@/components/shell';
import { useConfigList, useSaveConfig } from '@/hooks/use-config';
import { fmtDateTime, isTime, minutes, strOf } from '@/lib/format';

const FIELDS: FieldSpec[] = [
  { key: 'weekdayOpen', label: 'Abertura (seg a sáb)', type: 'time' },
  { key: 'weekdayClose', label: 'Fechamento (seg a sáb)', type: 'time' },
  { key: 'sundayOpen', label: 'Abertura (domingo)', type: 'time' },
  { key: 'sundayClose', label: 'Fechamento (domingo)', type: 'time' },
  { key: 'weeklyHoursLimit', label: 'Limite legal de horas semanais', type: 'number', hint: 'CLT: 44h. PEC do fim da 6x1: 42h na transição e depois 40h. Confirme a data de vigência com o contador.', placeholder: '44' },
  { key: 'costTarget', label: 'Meta de custo de pessoal (% do faturamento)', type: 'number', hint: 'Vazio = sem meta definida' },
  { key: 'retentionDays', label: 'Retenção de documentos (dias)', type: 'number', hint: 'Obrigatório para liberar envio de documentos' },
  { key: 'uploadsEnabled', label: 'Permitir envio de documentos', type: 'bool', hint: 'Desativado por padrão até a política de retenção ser definida', wide: true },
];

export default function Configuracoes() {
  const profile = useProfile();
  const allowed = can.admin(profile.role);
  const list = useConfigList('company', allowed);
  const { save, pending } = useSaveConfig();
  const rec = list.data?.[0] ?? null;
  const [name, setName] = useState('');
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [error, setError] = useState('');
  const initFor = useRef<number | null | undefined>(undefined);

  useEffect(() => {
    if (!list.data) return;
    const id = rec?.id ?? null;
    if (initFor.current === id) return;
    initFor.current = id;
    setName(strOf(rec?.data?.storeName) || rec?.name || '');
    const v: Record<string, string | boolean> = {};
    for (const f of FIELDS) v[f.key] = f.type === 'bool' ? rec?.data?.[f.key] === true : strOf(rec?.data?.[f.key]);
    setValues(v);
  }, [list.data, rec]);

  if (!allowed) return <NoAccess />;

  const submit = async () => {
    if (!name.trim()) return setError('Informe o nome da loja.');
    let err = validate(FIELDS, values);
    const pairs: [string, string][] = [['weekdayOpen', 'weekdayClose'], ['sundayOpen', 'sundayClose']];
    for (const [a, b] of pairs) {
      const x = String(values[a] ?? ''), y = String(values[b] ?? '');
      if (!err && isTime(x) && isTime(y) && minutes(y) <= minutes(x)) err = 'Fechamento deve ser depois da abertura.';
    }
    if (!err && values.uploadsEnabled === true && !String(values.retentionDays ?? '').trim()) err = 'Defina a retenção antes de liberar o envio de documentos.';
    if (err) return setError(err);
    setError('');
    const data = buildData(FIELDS, values);
    await save('company', name.trim(), { storeName: name.trim(), ...data }, rec);
  };

  return (
    <>
      <PageHeader kicker="Gestão" title="Configurações da loja" description="Horário de funcionamento, meta de custo e política de documentos." />
      {list.isLoading ? (
        <LoadingBlock rows={4} />
      ) : list.isError ? (
        <ErrorBlock error={list.error} onRetry={() => list.refetch()} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <Panel>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <ConfigForm fields={FIELDS} values={values} setValues={setValues} name={name} setName={setName} nameLabel="Nome da loja" idPrefix="company" />
              {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
              <div className="mt-5 flex justify-end">
                <Button type="submit" disabled={pending} data-testid="button-save-company">
                  {pending ? 'Salvando…' : rec ? 'Salvar nova versão' : 'Salvar configurações'}
                </Button>
              </div>
            </form>
          </Panel>
          <aside className="space-y-4">
            <Panel title="Versão atual">
              {rec ? (
                <p className="text-sm">
                  v{rec.version} por {rec.createdBy}
                  <span className="block font-mono text-xs text-muted-foreground">{fmtDateTime(rec.createdAt)}</span>
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">Ainda não configurado.</p>
              )}
            </Panel>
            <Panel title={<span className="flex items-center gap-2"><Lock className="h-4 w-4" /> Documentos</span>}>
              <p className="text-sm text-muted-foreground">
                Documentos ficam visíveis apenas ao próprio colaborador e a perfis de RH ou administrador com acesso a dados sensíveis. Expiram conforme a retenção definida.
              </p>
            </Panel>
          </aside>
        </div>
      )}
    </>
  );
}
