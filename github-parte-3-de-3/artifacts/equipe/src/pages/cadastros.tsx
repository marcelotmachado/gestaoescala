import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader, NoAccess } from '@/components/common';
import { ConfigCrud, type FieldSpec } from '@/components/config-editor';
import { useProfile, can } from '@/components/shell';
import { useConfigList } from '@/hooks/use-config';
import { WEEKDAYS, WEEKDAYS_SHORT, minutes, isTime } from '@/lib/format';

const SECTOR_FIELDS: FieldSpec[] = [
  {
    key: 'operatingDays',
    label: 'Dias com escala',
    type: 'days',
    placeholder: '0,1,2,3,4,5,6',
    wide: true,
    hint: 'Desmarque os dias em que o setor não precisa de equipe (ex.: Administração e Faturamento sem sábado e domingo). Nesses dias todos do setor folgam e isso conta como folga semanal.',
  },
];

const SHIFT_FIELDS: FieldSpec[] = [
  { key: 'start', label: 'Entrada', type: 'time', required: true },
  { key: 'end', label: 'Saída', type: 'time', required: true },
  { key: 'breakStart', label: 'Início do intervalo', type: 'time' },
  { key: 'breakMinutes', label: 'Intervalo (min)', type: 'number' },
];

export default function Cadastros() {
  const profile = useProfile();
  const allowed = can.config(profile.role);
  const sectors = useConfigList('sector', allowed);
  if (!allowed) return <NoAccess />;

  const sectorOpts = (sectors.data ?? []).map((s) => ({ value: s.name, label: s.name }));
  const COVERAGE_FIELDS: FieldSpec[] = [
    { key: 'sector', label: 'Setor', type: 'select', options: sectorOpts, required: true },
    { key: 'weekday', label: 'Dia da semana', type: 'weekday', required: true },
    { key: 'start', label: 'Início da faixa', type: 'time', required: true },
    { key: 'end', label: 'Fim da faixa', type: 'time', required: true },
    { key: 'minimum', label: 'Mínimo de pessoas', type: 'number', required: true, hint: 'Defina com a liderança do setor; o sistema não presume mínimos.' },
    { key: 'serviceOnly', label: 'Contar somente atendimento', type: 'bool', hint: 'Conta funções exercidas de atendente, atendimento ou operador de caixa. Produção e fiscalização isoladas não contam.' },
  ];

  return (
    <>
      <PageHeader kicker="Pessoas" title="Cadastros" description="Setores, funções, turnos e mínimos de cobertura usados para montar e conferir as escalas." />
      <Tabs defaultValue={new URLSearchParams(window.location.search).get('aba') === 'cobertura' ? 'coverage' : 'sector'}>
        <TabsList className="mb-5 flex h-auto w-full flex-wrap justify-start gap-1 bg-secondary p-1 md:w-auto">
          <TabsTrigger value="sector" data-testid="tab-sector">Setores</TabsTrigger>
          <TabsTrigger value="job" data-testid="tab-job">Funções</TabsTrigger>
          <TabsTrigger value="shift" data-testid="tab-shift">Turnos</TabsTrigger>
          <TabsTrigger value="coverage" data-testid="tab-coverage">Cobertura</TabsTrigger>
        </TabsList>
        <TabsContent value="sector">
          <ConfigCrud
            kind="sector"
            title="Setores"
            noun="setor"
            fields={SECTOR_FIELDS}
            extraValidate={(v) => (String(v.operatingDays ?? '').split(',').filter(Boolean).length ? '' : 'Marque ao menos um dia com escala.')}
            render={(r) => {
              const d = Array.isArray(r.data.operatingDays) ? (r.data.operatingDays as number[]) : null;
              return !d || d.length === 7 ? 'Escala todos os dias' : `Escala: ${d.map((i) => WEEKDAYS_SHORT[i]).join(', ')} · demais dias de folga`;
            }}
            emptyText="Ex.: frente de caixa, padaria, açougue, hortifrúti."
          />
        </TabsContent>
        <TabsContent value="job">
          <ConfigCrud kind="job" title="Funções" noun="função" fields={[]} render={() => 'Função'} emptyText="Ex.: operador(a) de caixa, repositor(a), padeiro(a)." />
        </TabsContent>
        <TabsContent value="shift">
          <ConfigCrud
            kind="shift"
            title="Turnos"
            noun="turno"
            fields={SHIFT_FIELDS}
            extraValidate={(v) => {
              const b = String(v.breakStart ?? '');
              if (b && isTime(b) && isTime(String(v.start)) && isTime(String(v.end)) && (minutes(b) <= minutes(String(v.start)) || minutes(b) >= minutes(String(v.end))))
                return 'O intervalo deve começar dentro do turno.';
              return '';
            }}
            render={(r) => (
              <span className="font-mono text-xs">
                {String(r.data.start ?? '—')}–{String(r.data.end ?? '—')}
                {r.data.breakStart ? ` · intervalo ${String(r.data.breakStart)}` : ''}
                {r.data.breakMinutes !== null && r.data.breakMinutes !== undefined ? ` (${String(r.data.breakMinutes)} min)` : ''}
              </span>
            )}
          />
        </TabsContent>
        <TabsContent value="coverage">
          <ConfigCrud
            kind="coverage"
            title="Cobertura mínima"
            noun="faixa"
            nameLabel="Identificação"
            fields={COVERAGE_FIELDS}
            sort={(a, b) => Number(a.data.weekday ?? 0) - Number(b.data.weekday ?? 0) || String(a.data.start).localeCompare(String(b.data.start))}
            render={(r) => (
              <span>
                {String(r.data.sector ?? '—')} · {WEEKDAYS[Number(r.data.weekday)] ?? '—'}{' '}
                <span className="font-mono text-xs">
                  {String(r.data.start ?? '')}–{String(r.data.end ?? '')}
                </span>
                <b className="ml-2 text-foreground">mín. {r.data.minimum === null || r.data.minimum === undefined ? 'não cadastrado' : String(r.data.minimum)}</b>
                {r.data.serviceOnly === true && <span className="ml-2">· somente atendimento</span>}
              </span>
            )}
          />
        </TabsContent>
      </Tabs>
    </>
  );
}
