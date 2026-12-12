import { dates, minutes, configSchemas } from "./validation";
import { coverageCount, type Shift } from "./schedule-validation";
import { isSingleShiftDay, coverageForDay, SINGLE_START, SINGLE_END, SINGLE_LABEL } from "./special-days";
import {
  maxSundayStreak, PEAK_WEEKDAYS, MAX_CONSECUTIVE_DAYS, MIN_INTERSHIFT_MINUTES, sectorDays,
  SINGLE_BREAK_MINUTES, singleBreakStart, addDays, weekdayOf, daysBetween, COUNTS_AS_WEEKLY_REST,
  type Sex, type OffReason,
} from "./labor-rules";
export type { OffReason } from "./labor-rules";

type Employee = {
  id: number; name: string; sector: string; jobTitle: string;
  active: boolean; eligible: boolean; availableDays: number[];
  fixedShiftId?: number | null; dailyHours?: number | null; sex?: Sex;
};
type Config = { id: number; kind: string; name: string; data: Record<string, any> };
export type Input = { startDate: string; endDate: string; model: string; restDays?: number[]; holidays?: string[];
  /** Holidays without shift (store closed): everyone rests. It does NOT replace the weekly rest (Lei 605/49). */
  closed?: string[];
  /** Consecutive Sundays already worked right before startDate, per employee. */
  sundayStreaks?: Record<number, number>;
  /** Consecutive days already worked right before startDate, per employee (6-day rule across schedules). */
  workStreaks?: Record<number, number>;
  /** Calendar week of startDate already partly covered by a previous schedule: days covered and rests given. */
  priorWeek?: Record<number, { days: number; rests: number }>;
  /** People whose shift ends too late to start the 06:30 single shift next day (set internally). */
  lateWorkers?: Set<number>;
  /** Late workers whose shift can be moved earlier on the day before (same length, ends 19:30). Set internally. */
  canLeaveEarly?: Set<number> };

const SERVICE=/atenden|atendimento|operador de caixa/i;
const mondayOf=(day:string)=>addDays(day,-((weekdayOf(day)+6)%7));

/**
 * Decides who works and who rests each day, before choosing hours:
 * - Sectors without scale on a weekday (e.g. Administração/Faturamento on Saturday and Sunday) rest that day.
 * - Sundays/holidays: only the registered minimum per sector works (single shift), rotating so that
 *   men work at most 2 Sundays in a row and women (or sex not informed) at most 1 (art. 386 CLT).
 *   People who close the store the day before are avoided (11h between shifts, art. 66).
 * - Holidays marked closed: everyone rests; the day does not replace the weekly rest.
 * - Two rests per full week (proportional in partial weeks, completing a week started by the previous schedule).
 * - Never more than 6 days in a row without rest, also across weeks and schedules.
 * - Friday and Saturday rests only when there is no other legal option.
 * - Rotating model alternates the weekday each week; fixed model keeps the same weekday.
 */
export function restPattern(input:Input,people:Employee[],configs:Config[]) {
  const days=dates(input.startDate,input.endDate);
  const holidays=input.holidays??[],closed=input.closed??[];
  const operates=sectorDays(configs);
  const late=input.lateWorkers??new Set<number>();
  const off=new Map<number,Map<string,OffReason>>(people.map(e=>[e.id,new Map<string,OffReason>()]));
  const isOff=(e:Employee,d:string)=>off.get(e.id)!.has(d);
  const setOff=(e:Employee,d:string,r:OffReason)=>{if(!off.get(e.id)!.has(d))off.get(e.id)!.set(d,r);};
  const available=(e:Employee,day:string)=>e.availableDays.includes(weekdayOf(day));
  for(const e of people) for(const day of days) {
    if(closed.includes(day)) setOff(e,day,"feriado_fechado");
    else if(!operates(e.sector,weekdayOf(day))) setOff(e,day,"setor_fechado");
    else if(!available(e,day)) setOff(e,day,"indisponivel");
  }
  const streak=new Map(people.map(e=>[e.id,input.sundayStreaks?.[e.id]??0]));
  const specialWorked=new Map(people.map(e=>[e.id,0]));
  const workers=new Map<string,Set<number>>();
  /** `${employeeId}|${day}`: works that day with the shift moved earlier (11h before the 06:30 shift). */
  const early=new Set<string>();
  for(const day of days.filter(d=>isSingleShiftDay(d,holidays)&&!closed.includes(d))) {
    const chosen=new Set<number>();
    const sunday=weekdayOf(day)===0;
    const reqs=coverageForDay(configs,day,holidays,closed).sort((a,b)=>Number(!!b.data.serviceOnly)-Number(!!a.data.serviceOnly));
    for(const r of reqs) {
      const fits=(e:Employee)=>e.sector===r.data.sector&&(!r.data.serviceOnly||SERVICE.test(e.jobTitle??""));
      let have=people.filter(e=>chosen.has(e.id)&&fits(e)).length;
      const pool=people.filter(e=>fits(e)&&!chosen.has(e.id)&&!isOff(e,day)&&(!sunday||streak.get(e.id)!<maxSundayStreak(e.sex)))
        .sort((a,b)=>Number(late.has(a.id))-Number(late.has(b.id))||specialWorked.get(a.id)!-specialWorked.get(b.id)!||
          (sunday?streak.get(a.id)!-streak.get(b.id)!:0)||a.id-b.id);
      for(const e of pool){if(have>=r.data.minimum)break;chosen.add(e.id);have++;}
    }
    for(const e of people) {
      if(chosen.has(e.id)) {
        specialWorked.set(e.id,specialWorked.get(e.id)!+1);
        // 11h between shifts: whoever closes the store cannot close the day before the 06:30 shift.
        // Keep them working (Saturday is a peak day), leaving earlier; if impossible, give that day off.
        const before=addDays(day,-1);
        if(late.has(e.id)&&days.includes(before)&&!isSingleShiftDay(before,holidays)&&!isOff(e,before)) {
          if(input.canLeaveEarly?.has(e.id)) early.add(`${e.id}|${before}`);
          else setOff(e,before,"folga");
        }
      } else setOff(e,day,sunday?"domingo":"feriado");
      if(sunday) streak.set(e.id,chosen.has(e.id)?streak.get(e.id)!+1:0);
    }
    workers.set(day,chosen);
  }
  // Weekly rests.
  const weeks=new Map<string,string[]>();
  for(const day of days) weeks.set(mondayOf(day),[...(weeks.get(mondayOf(day))??[]),day]);
  const fixedRest=new Map<number,number[]>();
  const lastRest=new Map<number,number[]>();
  // Last day without work before the period (unknown history = assume the day before was a rest).
  const lastOff=new Map(people.map(e=>[e.id,addDays(input.startDate,-1-(input.workStreaks?.[e.id]??0))]));
  let weekIndex=0;
  for(const [,wd] of weeks) {
    const load=new Map<string,number>();
    const key=(e:Employee,day:string)=>`${day}|${e.sector}`,roleKey=(e:Employee,day:string)=>`${day}|${e.sector}|${e.jobTitle}`;
    const bump=(e:Employee,day:string)=>{for(const k of [key(e,day),roleKey(e,day)])load.set(k,(load.get(k)??0)+1);};
    for(const e of people) for(const day of wd) {const r=off.get(e.id)!.get(day);if(r&&COUNTS_AS_WEEKLY_REST.includes(r))bump(e,day);}
    const firstPartial=wd[0]===input.startDate&&wd.length<7;
    const options=(e:Employee)=>wd.filter(d=>!isSingleShiftDay(d,holidays)&&!isOff(e,d));
    const order=[...people].sort((a,b)=>options(a).length-options(b).length||((a.id+weekIndex)%7)-((b.id+weekIndex)%7)||a.id-b.id);
    for(const e of order) {
      const own=off.get(e.id)!;
      let target=Math.round(2*wd.length/7);
      const prior=input.priorWeek?.[e.id];
      if(firstPartial&&prior&&prior.days+wd.length===7) target=Math.max(0,2-prior.rests);
      const counted=wd.filter(d=>{const r=own.get(d);return !!r&&COUNTS_AS_WEEKLY_REST.includes(r);}).length;
      let need=target-counted;
      // 6-day rule: some day without work must happen up to 7 days after the last one.
      const deadline=addDays(lastOff.get(e.id)!,MAX_CONSECUTIVE_DAYS+1);
      let deadlineMet=deadline>wd[wd.length-1]!||wd.some(d=>own.has(d)&&d<=deadline);
      const picked:number[]=[];
      const pick=(day:string)=>{own.set(day,"folga");bump(e,day);picked.push(weekdayOf(day));need--;if(day<=deadline)deadlineMet=true;};
      if(input.model!=="rotativo"&&fixedRest.has(e.id))
        for(const w of fixedRest.get(e.id)!) {const d=options(e).find(d=>weekdayOf(d)===w&&!own.has(d));if(need>0&&d)pick(d);}
      while(need>0||!deadlineMet) {
        const free=options(e).filter(d=>!own.has(d));
        if(!free.length)break;
        // Legal first: days past the 6-day deadline are the last choice (earliest wins if all are late).
        const lateness=(d:string)=>deadlineMet?0:Math.max(0,daysBetween(deadline,d));
        const peak=(d:string)=>PEAK_WEEKDAYS.includes(weekdayOf(d))?1:0;
        // Resting must not drop the sector below a registered minimum that day.
        const short=(d:string)=>coverageForDay(configs,d,holidays,closed).some(r=>{
          const fits=(p:Employee)=>p.sector===r.data.sector&&(!r.data.serviceOnly||SERVICE.test(p.jobTitle??""));
          return fits(e)&&people.filter(p=>fits(p)&&!isOff(p,d)).length-1<r.data.minimum;
        })?1:0;
        const repeat=(d:string)=>input.model==="rotativo"&&lastRest.get(e.id)?.includes(weekdayOf(d))?1:0;
        // Order: legal limits > registered minimum coverage > avoid Friday/Saturday > balance.
        free.sort((a,b)=>lateness(a)-lateness(b)||short(a)-short(b)||peak(a)-peak(b)||
          (load.get(key(e,a))??0)-(load.get(key(e,b))??0)||(load.get(roleKey(e,a))??0)-(load.get(roleKey(e,b))??0)||
          repeat(a)-repeat(b)||((weekdayOf(a)+e.id+weekIndex)%7)-((weekdayOf(b)+e.id+weekIndex)%7));
        pick(free[0]!);
        deadlineMet=true; // best effort when every option was already late
      }
      if(picked.length){lastRest.set(e.id,picked);if(!fixedRest.has(e.id)&&wd.length===7)fixedRest.set(e.id,picked);}
      const offs=wd.filter(d=>own.has(d));
      if(offs.length)lastOff.set(e.id,offs[offs.length-1]!);
    }
    weekIndex++;
  }
  return {off,workers,early};
}

/** Deterministic allocation: optimize staffing between people, never rotate a
 * person's working hours. Existing fixed assignments are hard constraints. */
export function generateSchedule(input: Input, employees: Employee[], configs: Config[]) {
  const shifts = configs.filter(c => c.kind === "shift").sort((a,b) => a.id-b.id);
  if (!shifts.length) throw new Error("Cadastre os turnos antes de gerar.");
  for (const s of shifts) {
    const parsed = configSchemas.shift!.safeParse(s.data);
    if (!parsed.success || (s.data.breakMinutes > 0 &&
      (!s.data.breakStart || minutes(s.data.breakStart) < minutes(s.data.start) ||
        minutes(s.data.breakStart)+s.data.breakMinutes > minutes(s.data.end)))) {
      throw new Error(`Corrija os horários ou o intervalo do turno ${s.name}.`);
    }
  }
  const people = employees.filter(e=>e.active&&e.eligible).sort((a,b)=>a.id-b.id);
  if (!people.length) throw new Error("Confirme contratos e elegibilidade antes de gerar.");
  const days = dates(input.startDate,input.endDate);
  const company = configs.find(c=>c.kind==="company")?.data;
  if (!company) throw new Error("Cadastre os horários de funcionamento antes de gerar.");
  const operates = sectorDays(configs);
  const opening = (day:string) => isSingleShiftDay(day,input.holidays)
    ? [SINGLE_START,SINGLE_END] : [company.weekdayOpen,company.weekdayClose];
  // A shift outside the opening hours used to turn every weekday into a "folga" silently.
  const fitsHours = (s:Config) => s.data.start>=company.weekdayOpen && s.data.end<=company.weekdayClose;
  const sectorOf = new Map(people.map(e=>[e.id,e.sector]));
  const lateLimit = minutes(SINGLE_START)+24*60-MIN_INTERSHIFT_MINUTES; // 19:30
  const clock=(n:number)=>`${String(Math.floor(n/60)).padStart(2,"0")}:${String(n%60).padStart(2,"0")}`;

  const builder = (pattern:ReturnType<typeof restPattern>) => (e:Employee, shift:Config):Shift[] => days.map(day=>{
    const reason=pattern.off.get(e.id)!.get(day);
    const base={employeeId:e.id,date:day,sector:e.sector,jobTitle:e.jobTitle};
    if(reason) return {...base,dayOff:true,reason,shift:"",start:"",end:"",breakStart:"",breakMinutes:0};
    if(isSingleShiftDay(day,input.holidays)) {
      const mates=[...(pattern.workers.get(day)??[])].filter(id=>sectorOf.get(id)===e.sector).sort((a,b)=>a-b);
      return {...base,dayOff:false,shift:SINGLE_LABEL,start:SINGLE_START,end:SINGLE_END,
        breakStart:singleBreakStart(Math.max(0,mates.indexOf(e.id))),breakMinutes:SINGLE_BREAK_MINUTES};
    }
    if(pattern.early.has(`${e.id}|${day}`)) {
      // Same length, ending 11h before the 06:30 single shift of the next day.
      const delta=minutes(shift.data.end)-lateLimit;
      return {...base,dayOff:false,shift:`${shift.name} · saída antecipada (domingo 06:30)`,
        start:clock(minutes(shift.data.start)-delta),end:clock(lateLimit),
        breakStart:shift.data.breakMinutes?clock(minutes(shift.data.breakStart)-delta):"",breakMinutes:shift.data.breakMinutes};
    }
    return {...base,dayOff:false,shift:shift.name,start:shift.data.start,end:shift.data.end,
      breakStart:shift.data.breakMinutes?shift.data.breakStart:"",breakMinutes:shift.data.breakMinutes};
  });
  /** A closing shift can be moved earlier the day before the single shift if it still starts after opening
   * and keeps 11h after closing the previous day with the normal shift. */
  const leavesEarly=(s:Config)=>{
    const delta=minutes(s.data.end)-lateLimit, start=minutes(s.data.start)-delta;
    return start>=minutes(company.weekdayOpen)&&start>=minutes(s.data.end)+MIN_INTERSHIFT_MINUTES-24*60;
  };

  // Score each interval, rather than only the worst point of an entire peak.
  // This lets complementary shifts improve coverage without changing hours.
  const demands:{day:string;sector:string;start:string;end:string;minimum:number;serviceOnly:boolean;weight:number}[]=[];
  const segment=(day:string,sector:string,start:string,end:string,minimum:number,serviceOnly:boolean,weight:number)=>{
    const points=new Set([minutes(start),minutes(end)]);
    for(const s of shifts) for(const p of [minutes(s.data.start),minutes(s.data.end),
      ...(s.data.breakMinutes>0?[minutes(s.data.breakStart),minutes(s.data.breakStart)+s.data.breakMinutes]:[])])
      if(p>minutes(start)&&p<minutes(end))points.add(p);
    const sorted=[...points].sort((a,b)=>a-b);
    for(let i=0;i<sorted.length-1;i++) demands.push({day,sector,start:clock(sorted[i]!),end:clock(sorted[i+1]!),minimum,serviceOnly,weight});
  };
  for(const day of days.filter(d=>!(input.closed??[]).includes(d))) {
    for(const sector of new Set(people.map(e=>e.sector))) {
      if(!operates(sector,weekdayOf(day)))continue;
      const [open,close]=opening(day);
      segment(day,sector,open,close,1,false,1);
    }
    for(const c of coverageForDay(configs,day,input.holidays,input.closed))
      segment(day,c.data.sector,c.data.start,c.data.end,c.data.minimum,!!c.data.serviceOnly,100);
  }
  const score=(as:Shift[],sector:string)=>{
    const byDay=new Map<string,Shift[]>();
    for(const a of as) if(a.sector===sector&&!a.dayOff) {
      const group=byDay.get(a.date)??[];group.push(a);byDay.set(a.date,group);
    }
    return demands.filter(r=>r.sector===sector).reduce((total,r)=>total+
      Math.min(r.minimum,coverageCount(byDay.get(r.day)??[],r.day,r.sector,r.start,r.end,r.serviceOnly))*
      (minutes(r.end)-minutes(r.start))*r.weight,0);
  };

  const choose=(pattern:ReturnType<typeof restPattern>)=>{
    const build=builder(pattern);
    const choices=new Map<number,Config>();
    const assignments:Shift[]=[];
    for(const e of people.filter(e=>e.fixedShiftId)) {
      const shift=shifts.find(s=>s.id===e.fixedShiftId);
      if(!shift)throw new Error(`${e.name}: o turno fixo não existe mais. Atualize o cadastro.`);
      if(!fitsHours(shift))throw new Error(`${e.name}: o turno fixo ${shift.name} (${shift.data.start}–${shift.data.end}) está fora do horário de funcionamento (${company.weekdayOpen}–${company.weekdayClose}). Corrija o turno no cadastro do colaborador.`);
      choices.set(e.id,shift);assignments.push(...build(e,shift));
    }
    // More constrained people go first. Ties spread people across all shift
    // templates within their own sector; numerical coverage has priority.
    const candidates=(e:Employee)=>shifts.filter(s=>fitsHours(s)&&(e.dailyHours==null ||
      (minutes(s.data.end)-minutes(s.data.start)-s.data.breakMinutes)/60<=e.dailyHours));
    const remaining=people.filter(e=>!e.fixedShiftId).sort((a,b)=>candidates(a).length-candidates(b).length||a.id-b.id);
    for(const e of remaining) {
      let best:Config|undefined,bestScore=-Infinity,bestUse=Infinity;
      for(const shift of candidates(e)) {
        const value=score([...assignments,...build(e,shift)],e.sector);
        const use=people.filter(p=>p.sector===e.sector&&choices.get(p.id)?.id===shift.id).length;
        if(value>bestScore || (value===bestScore&&use<bestUse)) { best=shift;bestScore=value;bestUse=use; }
      }
      if(!best)throw new Error(`${e.name}: nenhum turno cabe na jornada diária e no horário de funcionamento. Ajuste o cadastro antes de gerar.`);
      choices.set(e.id,best);assignments.push(...build(e,best));
    }
    return {choices,assignments};
  };

  let pattern=restPattern(input,people,configs);
  let {choices,assignments}=choose(pattern);
  // Second pass: now that shifts are known, keep closers away from the 06:30 single shift
  // the next day; when they are needed, they leave earlier the day before (or rest if impossible).
  const late=new Set(people.filter(e=>minutes(choices.get(e.id)!.data.end)>lateLimit).map(e=>e.id));
  if(late.size) {
    const canLeaveEarly=new Set([...late].filter(id=>leavesEarly(choices.get(id)!)));
    pattern=restPattern({...input,lateWorkers:late,canLeaveEarly},people,configs);
    const build=builder(pattern);
    assignments=people.flatMap(e=>build(e,choices.get(e.id)!));
  }
  return {assignments,fixedShifts:people.map(e=>({employeeId:e.id,shiftId:choices.get(e.id)!.id}))};
}
