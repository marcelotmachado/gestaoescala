/**
 * Regras trabalhistas usadas pelo gerador e pelo validador da escala 5x2.
 * Referências: CLT arts. 59, 66, 67, 71, 386; Lei 605/49; Lei 10.101/2000 art. 6º;
 * PEC do fim da escala 6x1 (2026): 5x2, até 8h/dia e limite semanal em transição 44h → 42h → 40h.
 * Não substitui a revisão do contador/advogado nem a convenção coletiva.
 */
import { minutes } from "./validation";

/** Art. 66: mínimo de 11h entre o fim de uma jornada e o início da seguinte. */
export const MIN_INTERSHIFT_MINUTES = 11 * 60;
/** Art. 67 + OJ 410 TST: descanso semanal antes do 7º dia seguido de trabalho. */
export const MAX_CONSECUTIVE_DAYS = 6;
/** Jornada normal diária (art. 7º, XIII CF) e máximo com horas extras (art. 59). */
export const DAILY_NORMAL_HOURS = 8;
export const DAILY_MAX_HOURS = 10;
/** Limite semanal padrão quando a empresa não cadastrou o vigente. */
export const DEFAULT_WEEKLY_LIMIT = 44;
/** Dias de maior movimento: folga só em último caso. */
export const PEAK_WEEKDAYS = [5, 6];

export type Sex = "F" | "M" | null | undefined;

/** Why a person does not work on a day (stored as `reason` on day-off assignments). */
export type OffReason = "folga" | "domingo" | "feriado" | "feriado_fechado" | "setor_fechado" | "indisponivel";
/** Reasons that count toward the two weekly rests of the 5x2. Holidays are extra rest (Lei 605/49), not weekly rest.
 * Day-offs typed by hand have no reason and count as "folga". */
export const COUNTS_AS_WEEKLY_REST: string[] = ["folga", "domingo", "setor_fechado", "indisponivel"];
export const countsAsWeeklyRest = (reason?: string) => !reason || COUNTS_AS_WEEKLY_REST.includes(reason);
export const OFF_LABEL: Record<string, string> = {
  folga: "folga", domingo: "folga de domingo", feriado: "folga no feriado", feriado_fechado: "feriado com loja fechada",
  setor_fechado: "setor sem escala no dia", indisponivel: "dia indisponível no cadastro",
};

/**
 * Domingos seguidos que a pessoa pode trabalhar antes de uma folga dominical.
 * Homens: Lei 10.101/2000 art. 6º, 1 domingo de folga a cada 3 semanas (até 2 seguidos).
 * Mulheres: art. 386 CLT, revezamento quinzenal (até 1 seguido).
 * Sexo não informado: aplica a regra mais protetiva (quinzenal) até o RH completar o cadastro.
 */
export function maxSundayStreak(sex: Sex) {
  return sex === "M" ? 2 : 1;
}

/** Art. 71: até 4h sem intervalo; acima de 4h até 6h, 15 min; acima de 6h, 1h. */
export function requiredBreakMinutes(start: string, end: string, breakMinutes: number) {
  const worked = minutes(end) - minutes(start) - breakMinutes;
  if (worked > 360) return 60;
  if (worked > 240) return 15;
  return 0;
}

/** Horas efetivamente trabalhadas (sem o intervalo). */
export function netHours(a: { start: string; end: string; breakMinutes: number }) {
  return (minutes(a.end) - minutes(a.start) - (a.breakMinutes || 0)) / 60;
}

/** Dias da semana em que o setor tem escala (cadastro do setor). Sem cadastro = todos os dias. */
export function sectorDays(configs: any[]) {
  const map = new Map<string, number[]>();
  for (const c of configs) if (c.kind === "sector" && Array.isArray(c.data?.operatingDays)) map.set(c.name, c.data.operatingDays);
  return (sector: string, weekday: number) => { const d = map.get(sector); return !d || d.includes(weekday); };
}

/** Intervalo de 15 min no turno único de domingo/feriado, escalonado para não esvaziar o setor. */
export const SINGLE_BREAK_MINUTES = 15;
const SINGLE_BREAK_SLOTS = ["08:30", "08:45", "09:00", "09:15", "09:30", "09:45"];
export function singleBreakStart(index: number) {
  return SINGLE_BREAK_SLOTS[index % SINGLE_BREAK_SLOTS.length]!;
}
/** Pausas curtas (até 20 min) não esvaziam a cobertura: a equipe se reveza no posto. */
export const SHORT_BREAK_MINUTES = 20;

export const addDays = (day: string, n: number) => {
  const d = new Date(day + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
};
export const weekdayOf = (day: string) => new Date(day + "T12:00:00Z").getUTCDay();
export const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000);
