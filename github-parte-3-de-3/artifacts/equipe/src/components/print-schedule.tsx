import { createPortal } from 'react-dom';
import type { ScheduleDetail, Assignment } from '@workspace/api-client-react';
import { weekdayOf } from '@/lib/format';

const short = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}`;

function SectorPage({ schedule, sector, items }: { schedule: ScheduleDetail; sector: string; items: Assignment[] }) {
  const special = new Map((schedule.specialDays ?? []).map((d) => [d.date, d]));
  const days = [...new Set(items.map((a) => a.date))].sort();
  const sectors = [...new Set(items.map((a) => a.sector))].sort();
  return (
    <section className="print-page">
      <header className="mb-3 flex items-end justify-between border-b-2 border-black pb-1">
        <div>
          <h1 className="text-lg font-bold leading-tight">{schedule.title}</h1>
          <p className="text-xs">{sector || 'Todos os setores'} · {short(schedule.startDate)} a {short(schedule.endDate)}</p>
        </div>
        <p className="text-[10px]">Versão {schedule.version}</p>
      </header>
      <div className="print-days">
        {days.map((day) => {
          const sd = special.get(day);
          return (
            <div key={day} className="print-day">
              <p className="border-b border-black/40 text-[11px] font-bold">
                {short(day)} · {weekdayOf(day)}
                {sd && <span className="font-normal"> · {sd.closed ? `${sd.name} — LOJA FECHADA` : sd.source === 'domingo' ? 'turno único' : `${sd.name} (turno único)`}</span>}
              </p>
              {sectors.map((sec) => {
                const list = items.filter((a) => a.date === day && a.sector === sec);
                const work = list.filter((a) => !a.dayOff).sort((a, b) => a.start.localeCompare(b.start) || a.employeeName.localeCompare(b.employeeName));
                // Mural shows real rests only; people whose sector has no scale that day or who are unavailable are left out.
                const off = list.filter((a) => a.dayOff && !['setor_fechado', 'indisponivel'].includes(a.reason ?? '')).map((a) => a.employeeName).sort();
                if ((!work.length && !off.length) || sd?.closed) return null;
                return (
                  <div key={sec} className="mt-0.5">
                    {!sector && <p className="text-[9px] font-semibold uppercase">{sec}</p>}
                    <ul className="text-[10px] leading-tight">
                      {work.map((a) => (
                        <li key={a.id}>
                          {a.employeeName} <span className="text-black/60">{a.start}–{a.end}</span>
                        </li>
                      ))}
                    </ul>
                    {off.length > 0 && <p className="text-[9px] italic text-black/60">Folga: {off.join(', ')}</p>}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Printable mural version. `sector`: '' = all together, '__each' = one page per sector, else one sector. */
export function PrintSheet({ schedule, sector }: { schedule: ScheduleDetail; sector: string }) {
  const sectors = [...new Set(schedule.assignments.map((a) => a.sector))].sort();
  const pages =
    sector === '__each'
      ? sectors.map((s) => ({ sector: s, items: schedule.assignments.filter((a) => a.sector === s) }))
      : [{ sector, items: sector ? schedule.assignments.filter((a) => a.sector === sector) : schedule.assignments }];
  return createPortal(
    <div className="print-sheet bg-white text-black">
      {pages.map((p) => (
        <SectorPage key={p.sector || 'all'} schedule={schedule} sector={p.sector} items={p.items} />
      ))}
    </div>,
    document.body,
  );
}
