import { useMemo } from 'react';
import { useListEmployees, getListEmployeesQueryKey } from '@workspace/api-client-react';
import { Info } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader, NoAccess, Pill } from '@/components/common';
import { ConfigCrud, type FieldSpec } from '@/components/config-editor';
import { useProfile, can } from '@/components/shell';
import { useConfigList } from '@/hooks/use-config';
import { fmtMoney, fmtMonth } from '@/lib/format';

const monthOk = (v: string) => v === 'reference' || /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const money = (v: unknown) => (typeof v === 'number' ? fmtMoney(v) : 'Não cadastrado');

export default function Financeiro() {
  const profile = useProfile();
  const allowed = can.finance(profile.role);
  const employees = useListEmployees({ query: { queryKey: getListEmployeesQueryKey(), enabled: allowed } });
  const sectors = useConfigList('sector', allowed);
  const empOpts = useMemo(() => (employees.data ?? []).map((e) => ({ value: String(e.id), label: e.name })), [employees.data]);
  if (!allowed) return <NoAccess />;

  const REVENUE: FieldSpec[] = [
    { key: 'month', label: 'Mês', type: 'text', required: true, placeholder: 'AAAA-MM ou reference', hint: 'Use "reference" para o valor de referência da loja.' },
    { key: 'sector', label: 'Setor', type: 'text', hint: sectors.data?.length ? `Ex.: ${sectors.data.slice(0, 3).map((s) => s.name).join(', ')}` : 'Vazio quando for o total' },
    { key: 'amount', label: 'Valor (R$)', type: 'number', required: true },
    { key: 'isTotal', label: 'É o faturamento total da loja', type: 'bool', hint: 'Setores informados são partes deste total — nunca somados a ele.', wide: true },
  ];
  const COST: FieldSpec[] = [
    { key: 'month', label: 'Mês', type: 'text', required: true, placeholder: 'AAAA-MM' },
    { key: 'employeeId', label: 'Colaborador', type: 'select', options: empOpts, required: true },
    { key: 'salary', label: 'Salário (R$)', type: 'number' },
    { key: 'charges', label: 'Encargos (R$)', type: 'number' },
    { key: 'benefits', label: 'Benefícios (R$)', type: 'number' },
    { key: 'extras', label: 'Extras (R$)', type: 'number' },
  ];
  const empName = (id: unknown) => employees.data?.find((e) => String(e.id) === String(id))?.name ?? `#${String(id)}`;

  return (
    <>
      <PageHeader kicker="Gestão" title="Financeiro" description="Faturamento e custo de pessoal por mês. Valores não informados ficam como não cadastrados." />
      <div role="note" className="mb-5 flex gap-3 rounded-xl border border-border bg-card p-4 text-sm">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <p>
          Faturamento de setor é <b>parte</b> do faturamento total — o sistema não soma setores ao total. Salários e encargos só aparecem quando cadastrados.
        </p>
      </div>
      <Tabs defaultValue="revenue">
        <TabsList className="mb-5 bg-secondary">
          <TabsTrigger value="revenue" data-testid="tab-revenue">Faturamento</TabsTrigger>
          <TabsTrigger value="cost" data-testid="tab-cost">Custos de pessoal</TabsTrigger>
        </TabsList>
        <TabsContent value="revenue">
          <ConfigCrud
            kind="revenue"
            title="Faturamento"
            noun="lançamento"
            nameLabel="Descrição"
            fields={REVENUE}
            extraValidate={(v) => (!monthOk(String(v.month)) ? 'Mês deve ser AAAA-MM ou "reference".' : '')}
            sort={(a, b) =>
              String(b.data.month ?? '').localeCompare(String(a.data.month ?? '')) || Number(b.data.isTotal === true) - Number(a.data.isTotal === true)
            }
            render={(r) => (
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="capitalize">{fmtMonth(String(r.data.month ?? ''))}</span>
                  {r.data.isTotal === true ? <Pill tone="info">Total da loja</Pill> : <Pill tone="mute">Parte do total</Pill>}
                </div>
                <p className={r.data.isTotal === true ? 'font-display text-xl font-extrabold text-foreground' : 'font-semibold text-foreground'}>{money(r.data.amount)}</p>
                {r.data.sector ? <p className="text-xs">Setor: {String(r.data.sector)}</p> : null}
              </div>
            )}
          />
        </TabsContent>
        <TabsContent value="cost">
          <ConfigCrud
            kind="cost"
            title="Custos de pessoal"
            noun="custo"
            nameLabel="Descrição"
            fields={COST}
            extraValidate={(v) => (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(v.month)) ? 'Mês deve ser AAAA-MM.' : '')}
            sort={(a, b) => String(b.data.month ?? '').localeCompare(String(a.data.month ?? ''))}
            render={(r) => (
              <div className="space-y-0.5 text-xs">
                <p className="text-sm font-semibold text-foreground">{empName(r.data.employeeId)}</p>
                <p className="capitalize">{fmtMonth(String(r.data.month ?? ''))}</p>
                <p>Salário {money(r.data.salary)} · Encargos {money(r.data.charges)}</p>
                <p>Benefícios {money(r.data.benefits)} · Extras {money(r.data.extras)}</p>
              </div>
            )}
          />
        </TabsContent>
      </Tabs>
    </>
  );
}
