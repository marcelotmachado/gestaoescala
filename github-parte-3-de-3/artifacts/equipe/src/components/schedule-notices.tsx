import type { ScheduleNotice } from '@workspace/api-client-react';
import { Link } from 'wouter';
import { AlertTriangle } from 'lucide-react';

export function ScheduleNotices({ alerts }: { alerts: ScheduleNotice[] }) {
  if (!alerts.length) return null;
  return (
    <section aria-label="Prazos de divulgação das escalas" className="mb-5 space-y-2" data-testid="schedule-notices">
      {alerts.map(a => (
        <div key={a.startDate} role={a.severity === 'grave' ? 'alert' : 'status'}
          className={`flex items-start gap-3 rounded-lg border p-3 text-sm ${a.severity === 'grave' ? 'border-destructive/40 bg-destructive/10' : 'border-accent bg-accent/20'}`}>
          <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${a.severity === 'grave' ? 'text-destructive' : ''}`} />
          <div className="min-w-0 flex-1">
            <b>{a.severity === 'grave' ? 'GRAVE' : 'MÉDIO'} · Escala não divulgada</b>
            <p>{a.message}</p>
          </div>
          <Link href="/escalas" className="shrink-0 font-semibold underline">Ver escalas</Link>
        </div>
      ))}
    </section>
  );
}
