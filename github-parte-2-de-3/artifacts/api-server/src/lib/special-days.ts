import { dates } from "./validation";

export const SINGLE_START="06:30";
export const SINGLE_END="11:30";
export const SINGLE_LABEL="Turno único — domingo/feriado";

export function isSingleShiftDay(day:string,holidays:string[] = []) {
  return new Date(day+"T12:00:00Z").getUTCDay()===0 || holidays.includes(day);
}

/** Sundays and holidays use the Sunday minimums (weekday 0), clipped to the single shift. */
export function coverageForDay(configs:any[],day:string,holidays:string[]=[],closed:string[]=[]) {
  if(closed.includes(day))return [];
  const special=isSingleShiftDay(day,holidays);
  const weekday=special?0:new Date(day+"T12:00:00Z").getUTCDay();
  return configs.filter(c=>c.kind==="coverage"&&c.data.weekday===weekday)
    .map(c=> {
      if(!special)return c;
      return {...c,data:{...c.data,start:c.data.start<SINGLE_START?SINGLE_START:c.data.start,
        end:c.data.end>SINGLE_END?SINGLE_END:c.data.end}};
    }).filter(c=>c.data.start<c.data.end);
}

function easter(year:number) {
  const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4;
  const f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30;
  const i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
  return new Date(Date.UTC(year,Math.floor((h+l-7*m+114)/31)-1,((h+l-7*m+114)%31)+1,12));
}
/** Brazilian national holidays (fixed dates + Good Friday). */
export function nationalHolidays(year:number):Record<string,string> {
  const good=easter(year);good.setUTCDate(good.getUTCDate()-2);
  const list:Record<string,string>={
    [`${year}-01-01`]:"Confraternização Universal",[good.toISOString().slice(0,10)]:"Sexta-feira Santa",
    [`${year}-04-21`]:"Tiradentes",[`${year}-05-01`]:"Dia do Trabalho",[`${year}-09-07`]:"Independência",
    [`${year}-10-12`]:"Nossa Senhora Aparecida",[`${year}-11-02`]:"Finados",[`${year}-11-15`]:"Proclamação da República",
    [`${year}-12-25`]:"Natal",
  };
  if(year>=2024)list[`${year}-11-20`]="Dia Nacional de Zumbi e da Consciência Negra";
  return list;
}

export type SpecialDay={date:string;name:string;source:"domingo"|"nacional"|"cadastrado"|"escala";closed:boolean};
/** Every single-shift day in the period: Sundays, national holidays, holidays
 * registered by RH/admin (state/municipal) and dates marked on the schedule. */
export function specialDays(from:string,to:string,configs:any[],scheduleHolidays:string[]=[]):SpecialDay[] {
  // National holidays may carry a record (scope "nacional") only to say whether the store opens.
  const registered=new Map(configs.filter(c=>c.kind==="holiday").map(c=>[c.data.date as string,c]));
  const isClosed=(day:string)=>registered.get(day)?.data.open===false;
  const out:SpecialDay[]=[];
  for(const day of dates(from,to)) {
    const national=nationalHolidays(Number(day.slice(0,4)))[day];
    if(national)out.push({date:day,name:national,source:"nacional",closed:isClosed(day)});
    else if(registered.has(day)&&registered.get(day)!.data.scope!=="nacional")out.push({date:day,name:registered.get(day)!.name,source:"cadastrado",closed:isClosed(day)});
    else if(scheduleHolidays.includes(day))out.push({date:day,name:"Feriado marcado na escala",source:"escala",closed:false});
    else if(new Date(day+"T12:00:00Z").getUTCDay()===0)out.push({date:day,name:"Domingo",source:"domingo",closed:false});
  }
  return out;
}
/** Holiday dates (excluding plain Sundays) used by validation and generation. */
export function holidayDates(from:string,to:string,configs:any[],scheduleHolidays:string[]=[]) {
  return specialDays(from,to,configs,scheduleHolidays).filter(d=>d.source!=="domingo").map(d=>d.date);
}
/** Holidays marked by the manager as closed (no shift). They count as weekly rest. */
export function closedDates(from:string,to:string,configs:any[],scheduleHolidays:string[]=[]) {
  return specialDays(from,to,configs,scheduleHolidays).filter(d=>d.closed).map(d=>d.date);
}
