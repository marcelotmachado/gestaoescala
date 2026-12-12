/** Turno único de domingo/feriado: 5h de trabalho exigem 15 min de intervalo (art. 71 §1º CLT). */
export const SINGLE_SHIFT = { start: '06:30', end: '11:30', label: 'Turno único — domingo/feriado', breakStart: '09:00', breakMinutes: 15 };

export function scheduleDates(from: string, to: string) {
  const out: string[] = [];
  const d = new Date(`${from}T12:00:00Z`), end = new Date(`${to}T12:00:00Z`);
  while (d <= end && out.length < 62) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}
export const isSunday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay() === 0;

function easter(year: number) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return new Date(Date.UTC(year, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1, 12));
}
/** National holidays only. State and municipal holidays must be confirmed by the manager. */
export function nationalHolidays(year: number): Record<string, string> {
  const good = easter(year); good.setUTCDate(good.getUTCDate() - 2);
  const list: Record<string, string> = {
    [`${year}-01-01`]: 'Confraternização Universal', [good.toISOString().slice(0, 10)]: 'Sexta-feira Santa',
    [`${year}-04-21`]: 'Tiradentes', [`${year}-05-01`]: 'Dia do Trabalho', [`${year}-09-07`]: 'Independência',
    [`${year}-10-12`]: 'Nossa Senhora Aparecida', [`${year}-11-02`]: 'Finados', [`${year}-11-15`]: 'Proclamação da República',
    [`${year}-12-25`]: 'Natal',
  };
  if (year >= 2024) list[`${year}-11-20`] = 'Dia Nacional de Zumbi e da Consciência Negra';
  return list;
}
