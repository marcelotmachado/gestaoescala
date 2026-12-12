import { dates, minutes } from "./validation";
import { isSingleShiftDay, coverageForDay, SINGLE_START, SINGLE_END } from "./special-days";
import {
  MIN_INTERSHIFT_MINUTES, MAX_CONSECUTIVE_DAYS, DAILY_NORMAL_HOURS, DAILY_MAX_HOURS, DEFAULT_WEEKLY_LIMIT,
  SHORT_BREAK_MINUTES, maxSundayStreak, requiredBreakMinutes, netHours, countsAsWeeklyRest, OFF_LABEL,
  addDays, weekdayOf, daysBetween,
} from "./labor-rules";
/** Shifts up to this length are part-time (meio período): the contractual break of a full shift does not apply. */
export const PART_TIME_MINUTES = 360;
export type Shift = { employeeId: number; date: string; start: string; end: string; breakStart: string; breakMinutes: number; dayOff: boolean; sector: string; reason?: string; [key: string]: any };
export type ScheduleAlert = { code: string; message: string; employeeId: number | null; date: string; blocking: boolean };
export function overlaps(a: Shift, b: Shift) {
  return a.employeeId === b.employeeId && a.date === b.date && (a.dayOff || b.dayOff || (a.start < b.end && b.start < a.end));
}
/** Minimum number of people present in [start,end). Short breaks (≤ 20 min) are covered by colleagues and do not count as absence. */
export function coverageCount(shifts: Shift[], day: string, sector: string, start: string, end: string, serviceOnly = false) {
  const subset = shifts.filter(a => !a.dayOff && a.date === day && a.sector === sector && (!serviceOnly || /atenden|atendimento|operador de caixa/i.test(a.jobTitle??"")));
  const away = (a: Shift) => a.breakMinutes > SHORT_BREAK_MINUTES;
  const from = minutes(start), to = minutes(end);
  const points = new Set([from, to]);
  for (const a of subset) for (const p of [minutes(a.start), minutes(a.end), ...(away(a) ? [minutes(a.breakStart), minutes(a.breakStart) + a.breakMinutes] : [])]) if (p > from && p < to) points.add(p);
  const ordered = [...points].sort((a,b) => a-b); let minimum = Infinity;
  for (let i=0; i<ordered.length-1; i++) {
    const t = (ordered[i]! + ordered[i+1]!) / 2;
    const ids = new Set(subset.filter(a => minutes(a.start) <= t && minutes(a.end) > t && !(away(a) && minutes(a.breakStart) <= t && minutes(a.breakStart)+a.breakMinutes > t)).map(a => a.employeeId));
    minimum = Math.min(minimum, ids.size);
  }
  return minimum === Infinity ? 0 : minimum;
}
export function validateSchedule(from: string, to: string, shifts: Shift[], employees: any[], configs: any[], holidays:string[]=[], closed:string[]=[]): ScheduleAlert[] {
  const alerts: ScheduleAlert[] = [];
  const add = (code: string, message: string, employeeId: number | null = null, day = from, blocking = false) => alerts.push({ code, message, employeeId, date: day, blocking });
  const days = dates(from,to);
  const rules = configs.filter(c => c.kind === "rule").map(c => c.data);
  const company = configs.find(c => c.kind === "company")?.data;
  const weeklyLimit = company?.weeklyHoursLimit ?? DEFAULT_WEEKLY_LIMIT;
  const byId = new Map(employees.map(e => [e.id, e]));
  if (!rules.some(r => r.startDate <= from && r.endDate >= to)) add("regras", "Regras confirmadas não cobrem todo o período. Revisão profissional obrigatória.");
  for (const a of shifts) {
    const e = byId.get(a.employeeId);
    if (!e || !e.active || !e.eligible) add("inelegivel", "Pessoa inativa ou não elegível para escala.", a.employeeId, a.date, true);
    if (a.dayOff) continue;
    if(closed.includes(a.date)){add("loja_fechada","Feriado sem expediente: a loja está fechada neste dia.",a.employeeId,a.date,true);continue;}
    const special = isSingleShiftDay(a.date,holidays);
    if(special&&(a.start!==SINGLE_START||a.end!==SINGLE_END))
      add("turno_unico","Domingo/feriado exige turno único das 06:30 às 11:30.",a.employeeId,a.date,true);
    if (!e?.contractConfirmed) add("contrato", "Contrato e jornada ainda não confirmados.", a.employeeId, a.date);
    if (!e?.availableDays?.includes(weekdayOf(a.date))) add("disponibilidade", "Dia não cadastrado na disponibilidade.", a.employeeId, a.date);
    const applicable = rules.filter(r => r.startDate <= a.date && r.endDate >= a.date);
    const hours = netHours(a);
    if (e?.dailyHours != null && hours > e.dailyHours) add("jornada_diaria","Jornada diária contratual excedida.",a.employeeId,a.date);
    if (hours > DAILY_MAX_HOURS) add("jornada_10h",`Jornada de ${hours.toFixed(1)}h: acima do máximo de 10h com horas extras (art. 59 CLT).`,a.employeeId,a.date,true);
    else if (hours > DAILY_NORMAL_HOURS) add("jornada_8h",`Jornada de ${hours.toFixed(1)}h: acima de 8h normais. Exige acordo de compensação ou pagamento de hora extra.`,a.employeeId,a.date);
    // Art. 71: >4h up to 6h → 15 min; >6h → 1h. Applies to Sunday/holiday single shift too.
    const needed = requiredBreakMinutes(a.start,a.end,a.breakMinutes);
    if (a.breakMinutes < needed) add("intervalo_legal",`Intervalo de ${a.breakMinutes} min; a jornada exige no mínimo ${needed} min (art. 71 CLT).`,a.employeeId,a.date);
    const fullShift = !special && minutes(a.end)-minutes(a.start) > PART_TIME_MINUTES;
    if (fullShift && e?.breakMinutes != null && a.breakMinutes < e.breakMinutes) add("intervalo_contrato","Intervalo menor que o contratual.",a.employeeId,a.date);
    for (const r of applicable) {
      if (r.dailyHours != null && hours > r.dailyHours) add("limite_diario","Limite diário da regra vigente excedido.",a.employeeId,a.date);
      if (fullShift && r.minBreakMinutes != null && a.breakMinutes < r.minBreakMinutes) add("intervalo_regra","Intervalo menor que a regra vigente.",a.employeeId,a.date);
    }
  }
  // Overlaps: only the same person on the same day can overlap.
  const sameDay = new Map<string, Shift[]>();
  for (const a of shifts) { const k = `${a.employeeId}|${a.date}`; sameDay.set(k, [...(sameDay.get(k) ?? []), a]); }
  for (const group of sameDay.values()) for (let i=0;i<group.length;i++) for (let j=i+1;j<group.length;j++)
    if (overlaps(group[i]!,group[j]!)) add("sobreposicao","Sobreposição de turnos ou folga e trabalho no mesmo dia.",group[i]!.employeeId,group[i]!.date,true);
  const weeks = new Map<string,string[]>();
  for (const day of days) { const key=addDays(day,-((weekdayOf(day)+6)%7)); weeks.set(key,[...(weeks.get(key)??[]),day]); }
  for (const e of employees.filter(e => e.eligible && e.active)) {
    const own = shifts.filter(a => a.employeeId === e.id);
    if (!own.length) continue;
    const work = new Map(own.filter(a => !a.dayOff).map(a => [a.date, a]));
    for (const [week, wd] of weeks) {
      const weekWork = wd.map(d => work.get(d)).filter((a): a is Shift => !!a);
      const offs = own.filter(a => wd.includes(a.date) && a.dayOff);
      const rest = new Set(offs.filter(a => countsAsWeeklyRest(a.reason)).map(a => a.date)).size;
      const hours = weekWork.reduce((sum,a)=>sum+netHours(a),0);
      if (wd.length === 7 && rest < 2) add("folgas_5x2",`${e.name}: menos de duas folgas semanais (feriado não substitui a folga).`,e.id,week);
      // Too many days without work in the week: shows the cause (e.g. availability or sector days).
      const extra = offs.filter(a => a.reason !== "feriado" && a.reason !== "feriado_fechado");
      if (wd.length === 7 && extra.length > 2) {
        const why = new Map<string,number>();
        for (const a of extra) { const label = OFF_LABEL[a.reason ?? "folga"] ?? "folga"; why.set(label,(why.get(label)??0)+1); }
        add("folgas_excedentes",`${e.name}: ${extra.length} dias sem trabalho na semana (${[...why].map(([k,v])=>`${v} ${k}`).join(", ")}). O 5x2 prevê 2. Confira a disponibilidade e os dias do setor no cadastro.`,e.id,week);
      }
      if (e.weeklyHours == null) add("jornada_ausente",`${e.name}: jornada semanal não cadastrada.`,e.id,week);
      else if (hours > e.weeklyHours) add("jornada_semanal",`${e.name}: horas acima da jornada semanal.`,e.id,week);
      if (wd.length === 7 && hours > weeklyLimit) add("limite_legal_semanal",`${e.name}: ${hours.toFixed(1)}h na semana, acima do limite legal vigente de ${weeklyLimit}h.`,e.id,week);
      for (const r of rules.filter(r => r.startDate <= wd[wd.length-1]! && r.endDate >= week)) {
        if (r.weeklyHours != null && hours > r.weeklyHours) add("limite_semanal","Limite semanal vigente excedido.",e.id,week);
        if (wd.length === 7 && r.restDays != null && rest < r.restDays) add("repouso","Repouso insuficiente conforme regra vigente.",e.id,week);
      }
    }
    // Sunday rotation: men at most 2 Sundays in a row (Lei 10.101/2000), women at most 1 (art. 386 CLT).
    const limit = maxSundayStreak(e.sex);
    let sundays = 0, warnedSex = false;
    for (const day of days.filter(d => weekdayOf(d) === 0)) {
      sundays = work.has(day) ? sundays+1 : 0;
      if (work.has(day) && e.sex !== "F" && e.sex !== "M" && !warnedSex) {
        warnedSex = true;
        add("sexo_nao_informado",`${e.name}: sexo não informado no cadastro. Aplicada a regra de folga a cada 2 domingos (art. 386 CLT) até o RH completar.`,e.id,day);
      }
      if (sundays > limit) add("folga_domingo", e.sex === "M"
        ? `${e.name}: 3º domingo seguido trabalhado; é preciso ao menos 1 folga no domingo a cada 3 semanas.`
        : `${e.name}: 2º domingo seguido trabalhado; mulheres precisam de folga em domingo alternado (art. 386 CLT).`, e.id, day);
    }
    // Consecutive days (art. 67 / OJ 410 TST) and 11h between shifts (art. 66), regardless of registered rules.
    let streak = 0;
    for (const day of days) {
      streak = work.has(day) ? streak+1 : 0;
      if (streak === MAX_CONSECUTIVE_DAYS+1) add("consecutivos_legal",`${e.name}: ${MAX_CONSECUTIVE_DAYS+1}º dia seguido sem folga. O descanso semanal deve ocorrer até o 6º dia.`,e.id,day,true);
      for (const r of rules.filter(r=>r.startDate<=day&&r.endDate>=day)) if (r.maxConsecutiveDays != null && streak>r.maxConsecutiveDays) add("consecutivos","Excesso de dias consecutivos conforme regra.",e.id,day);
      const prev = work.get(addDays(day,-1)), cur = work.get(day);
      if (prev && cur) {
        const gap = 24*60 - minutes(prev.end) + minutes(cur.start);
        if (gap < MIN_INTERSHIFT_MINUTES) add("interjornada",`${e.name}: só ${(gap/60).toFixed(1)}h de descanso entre ${prev.end} e ${cur.start} do dia seguinte; o mínimo é 11h (art. 66 CLT).`,e.id,day,true);
      }
    }
  }
  for (const day of days) for (const c of coverageForDay(configs,day,holidays,closed)) {
    const r=c.data, count=coverageCount(shifts,day,r.sector,r.start,r.end,r.serviceOnly);
    if (count<r.minimum) add("cobertura",`${r.sector}: cobertura mínima ${r.minimum}; planejada ${count} em ${r.start}–${r.end}.`,null,day);
  }
  return alerts;
}

/** Consecutive Sundays worked right before `before`, from assignments of other schedules.
 * Returns undefined when the previous Sunday has no record (unknown history). */
export function sundayStreak(employeeId:number, before:string, shifts:Shift[]) {
  const d=new Date(before+"T12:00:00Z"); d.setUTCDate(d.getUTCDate()-(d.getUTCDay()||7));
  let count=0;
  for (let i=0;i<3;i++) {
    const day=d.toISOString().slice(0,10), own=shifts.filter(a=>a.employeeId===employeeId&&a.date===day);
    if (!own.length) return i===0 ? undefined : count;
    if (own.every(a=>a.dayOff)) return count;
    count++; d.setUTCDate(d.getUTCDate()-7);
  }
  return count;
}

/** Consecutive days worked right before `before` (up to 7), from assignments of other schedules. */
export function workStreak(employeeId:number, before:string, shifts:Shift[]) {
  const own=new Map<string,Shift[]>();
  for (const a of shifts) if (a.employeeId===employeeId) own.set(a.date,[...(own.get(a.date)??[]),a]);
  let count=0;
  for (let i=1;i<=MAX_CONSECUTIVE_DAYS+1;i++) {
    const day=addDays(before,-i), list=own.get(day);
    if (!list || list.every(a=>a.dayOff)) return count;
    count++;
  }
  return count;
}

/** Days of the calendar week of `start` already covered by other schedules, and weekly rests given in them. */
export function priorWeek(employeeId:number, start:string, shifts:Shift[]) {
  const monday=addDays(start,-((weekdayOf(start)+6)%7));
  const span=daysBetween(monday,start);
  if (!span) return undefined;
  const own=shifts.filter(a=>a.employeeId===employeeId&&a.date>=monday&&a.date<start);
  const covered=new Set(own.map(a=>a.date)).size;
  if (covered!==span) return undefined;
  return { days: covered, rests: new Set(own.filter(a=>a.dayOff&&countsAsWeeklyRest(a.reason)).map(a=>a.date)).size };
}
