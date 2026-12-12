import { dates } from "./validation";
import type { Shift } from "./schedule-validation";

const addDays = (day: string, count: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + count);
  return d.toISOString().slice(0, 10);
};
const display = (day: string) => day.split("-").reverse().join("/");

/** Next two Monday–Sunday weeks, independent of dashboard filters.
 * Publication snapshots, not draft dates/statuses, determine employee coverage.
 * Explicit rest days count; merely creating a draft never counts as publication.
 */
export function futureScheduleAlerts(today: string, schedules: any[], employees: any[]) {
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const nextMonday = addDays(today, weekday === 0 ? 1 : 8 - weekday);
  const published: Shift[] = schedules.flatMap(s => s.publishedAssignments ?? []);
  const people = employees.filter(e => e.active && e.eligible);
  const covered = new Set(published.map(a => `${a.date}:${a.employeeId}`));
  return [0, 1].flatMap(index => {
    const startDate = addDays(nextMonday, index * 7), endDate = addDays(startDate, 6);
    const week = dates(startDate, endDate);
    const missing = people.length
      ? week.some(day => people.some(e => !covered.has(`${day}:${e.id}`)))
      : week.some(day => !published.some(a => a.date === day));
    if (!missing) return [];
    const severity = index === 0 ? "grave" as const : "medio" as const;
    return [{
      severity, startDate, endDate,
      message: `Semana de ${display(startDate)} a ${display(endDate)}: escala ainda não divulgada para todo o período e equipe. ${index === 0 ? "Prazo emergencial: publique com pelo menos 1 semana de antecedência." : "Prepare e publique com 2 semanas de antecedência."}`,
    }];
  });
}

/** Reads are personal. New uploads can make a previously read occurrence unread. */
export function unreadOccurrenceIds(occurrences: any[], reads: any[], actor: string) {
  const read = new Map(reads.filter(r => r.actor === actor).map(r => [r.occurrenceId, r.seenAt]));
  return occurrences.filter(o => {
    const seenAt = read.get(o.id);
    return !seenAt || seenAt < (o.activityAt ?? o.createdAt);
  }).map(o => o.id);
}
