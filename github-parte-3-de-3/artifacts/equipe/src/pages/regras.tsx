import { Scale } from 'lucide-react';
import { PageHeader, NoAccess } from '@/components/common';
import { ConfigCrud, type FieldSpec } from '@/components/config-editor';
import { useProfile, can } from '@/components/shell';
import { fmtDate } from '@/lib/format';

const FIELDS: FieldSpec[] = [
  { key: 'startDate', label: 'Vigência a partir de', type: 'date', required: true },
  { key: 'endDate', label: 'Vigência até', type: 'date', hint: 'Vazio = sem data final' },
  { key: 'source', label: 'Fonte', type: 'text', required: true, placeholder: 'Ex.: CCT 2024/2025, cláusula 12', wide: true },
  { key: 'responsible', label: 'Responsável pela conferência', type: 'text', required: true, wide: true },
  { key: 'dailyHours', label: 'Horas diárias', type: 'number' },
  { key: 'weeklyHours', label: 'Horas semanais', type: 'number' },
  { key: 'minBreakMinutes', label: 'Intervalo mínimo (min)', type: 'number' },
  { key: 'restDays', label: 'Folgas por semana', type: 'number' },
  { key: 'maxConsecutiveDays', label: 'Máx. dias consecutivos', type: 'number' },
  { key: 'agreement', label: 'Acordo / convenção', type: 'text' },
  { key: 'sundayPolicy', label: 'Política de domingos', type: 'textarea' },
  { key: 'holidayPolicy', label: 'Política de feriados', type: 'textarea' },
  { key: 'overtimePolicy', label: 'Política de horas extras', type: 'textarea' },
  { key: 'exceptions', label: 'Exceções', type: 'textarea' },
];

const show = (v: unknown, suf = '') => (v === null || v === undefined || v === '' ? 'não cadastrado' : `${String(v)}${suf}`);

export default function Regras() {
  const profile = useProfile();
  if (!can.config(profile.role)) return <NoAccess />;
  return (
    <>
      <PageHeader kicker="Pessoas" title="Regras de jornada" description="Regras versionadas usadas para gerar alertas nas escalas. Cada alteração cria uma nova versão." />
      <p className="mb-4 rounded-lg border bg-card p-4 text-sm">Os mínimos de pessoas por setor e horário ficam em <a className="font-semibold underline" href={`${import.meta.env.BASE_URL}cadastros?aba=cobertura`}>Cadastros → Cobertura</a>, separados das regras de jornada.</p>
      <div role="note" className="rise mb-6 flex gap-3 rounded-xl border border-accent bg-accent/20 p-4 text-sm">
        <Scale className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <p>
          <b>Sem garantia de conformidade.</b> O Equipe compara as escalas com os valores cadastrados aqui; ele não interpreta a legislação nem substitui a
          orientação do contador ou do jurídico. Preencha apenas o que estiver documentado na fonte indicada.
        </p>
      </div>
      <ConfigCrud
        kind="rule"
        title="Versões das regras"
        noun="regra"
        nameLabel="Nome da regra"
        fields={FIELDS}
        extraValidate={(v) => (v.endDate && v.startDate && String(v.endDate) < String(v.startDate) ? 'A vigência final deve ser depois da inicial.' : '')}
        sort={(a, b) => String(b.data.startDate ?? '').localeCompare(String(a.data.startDate ?? ''))}
        render={(r) => (
          <div className="space-y-1 text-xs">
            <p className="font-mono">
              {fmtDate(String(r.data.startDate ?? ''))} → {r.data.endDate ? fmtDate(String(r.data.endDate)) : 'em vigor'}
            </p>
            <p>
              {show(r.data.dailyHours, ' h/dia')} · {show(r.data.weeklyHours, ' h/sem')} · intervalo {show(r.data.minBreakMinutes, ' min')}
            </p>
            <p>
              {show(r.data.restDays)} folga(s)/sem · máx. {show(r.data.maxConsecutiveDays)} dias seguidos
            </p>
            <p className="text-muted-foreground">
              Fonte: {show(r.data.source)} · Resp.: {show(r.data.responsible)}
            </p>
          </div>
        )}
      />
    </>
  );
}
