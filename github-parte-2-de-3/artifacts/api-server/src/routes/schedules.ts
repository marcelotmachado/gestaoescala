import { Router } from "express";
import * as V from "@workspace/api-zod";
import { roles } from "../middlewares/auth";
import { all, one, view, insert, update, tx, log, id, fail, sql, type Sql, type Row } from "../lib/store";
import { date, time, dates, minutes } from "../lib/validation";
import { manages, type Principal } from "../lib/permissions";
import { overlaps, validateSchedule, sundayStreak, workStreak, priorWeek, type Shift } from "../lib/schedule-validation";
import { generateSchedule } from "../lib/schedule-generator";
import { isSingleShiftDay, SINGLE_START, SINGLE_END, holidayDates, closedDates, specialDays } from "../lib/special-days";
const router=Router();
export async function assignments(scheduleId:number,c:Sql=sql) {
  return (await all("assignment",c)).filter(r=>r.parent_id===scheduleId).map(r=>({...r.data,id:r.id,scheduleId}) as unknown as Shift);
}
export async function detail(row:Row,p:Principal,c:Sql=sql) {
  if(!manages(p)) {
    if(!row.data.publishedAssignments)fail(404,"Escala não publicada.");
    const own=row.data.publishedAssignments.filter((a:Shift)=>a.employeeId===p.employeeId);
    if(!own.length)fail(404,"Escala não encontrada.");
    return {...view(row),status:"publicada",assignments:own,alerts:[],versions:[],
      specialDays:specialDays(row.data.startDate,row.data.endDate,(await all("config",c)).map(view),row.data.holidays??[])};
  }
  const as=await assignments(row.id,c),employees=(await all("employee",c)).map(view), configs=(await all("config",c)).map(view);
  // Only other schedules' days near this period matter (the whole history made this page slower every month).
  const windowFrom=new Date(row.data.startDate+"T12:00:00Z");windowFrom.setUTCDate(windowFrom.getUTCDate()-21);
  const windowTo=new Date(row.data.endDate+"T12:00:00Z");windowTo.setUTCDate(windowTo.getUTCDate()+7);
  const wFrom=windowFrom.toISOString().slice(0,10),wTo=windowTo.toISOString().slice(0,10);
  const surrounding=(await all("assignment",c)).filter(r=>r.parent_id!==row.id).map(r=>r.data as Shift).filter(a=>a.date>=wFrom&&a.date<=wTo);
  const byKey=new Map<string,Shift[]>();
  for(const b of surrounding){const k=`${b.employeeId}|${b.date}`;byKey.set(k,[...(byKey.get(k)??[]),b]);}
  const conflicts=as.filter(a=>(byKey.get(`${a.employeeId}|${a.date}`)??[]).some(b=>overlaps(a,b))).map(a=>({code:"sobreposicao_externa",message:"Conflito com outra escala.",employeeId:a.employeeId,date:a.date,blocking:true}));
  const holidays=holidayDates(row.data.startDate,row.data.endDate,configs,row.data.holidays??[]);
  const closed=closedDates(row.data.startDate,row.data.endDate,configs,row.data.holidays??[]);
  const alerts=[...validateSchedule(row.data.startDate,row.data.endDate,as,employees,configs,holidays,closed),...conflicts];
  // Check full adjoining weeks and consecutive days without letting another draft silently disappear.
  const start=new Date(row.data.startDate+"T12:00:00Z");start.setUTCDate(start.getUTCDate()-7);
  const end=new Date(row.data.endDate+"T12:00:00Z");end.setUTCDate(end.getUTCDate()+7);
  const adjacent=validateSchedule(start.toISOString().slice(0,10),end.toISOString().slice(0,10),[...as,...surrounding],employees,configs,
    holidayDates(start.toISOString().slice(0,10),end.toISOString().slice(0,10),configs,row.data.holidays??[]),
    closedDates(start.toISOString().slice(0,10),end.toISOString().slice(0,10),configs,row.data.holidays??[]))
    .filter(a=>["consecutivos","consecutivos_legal","interjornada","jornada_semanal","limite_semanal","limite_legal_semanal"].includes(a.code)&&a.date<=row.data.endDate&&a.date>=start.toISOString().slice(0,10)&&
      // Blocking problems of days before this period belong to the previous schedule.
      (!a.blocking||a.date>=row.data.startDate));
  // Sunday rest spans three weeks: include the two Sundays before this schedule.
  const sundayFrom=new Date(row.data.startDate+"T12:00:00Z");sundayFrom.setUTCDate(sundayFrom.getUTCDate()-14);
  const sundays=validateSchedule(sundayFrom.toISOString().slice(0,10),row.data.endDate,[...as,...surrounding],employees,configs,
    holidayDates(sundayFrom.toISOString().slice(0,10),row.data.endDate,configs,row.data.holidays??[]),
    closedDates(sundayFrom.toISOString().slice(0,10),row.data.endDate,configs,row.data.holidays??[]))
    .filter(a=>a.code==="folga_domingo"&&a.date>=row.data.startDate);
  const unique=[...new Map([...alerts,...adjacent,...sundays].map(a=>[`${a.code}:${a.employeeId}:${a.date}:${a.message}`,a])).values()];
  const versions=(await all("publication",c)).filter(v=>v.parent_id===row.id).map(view);
  return {...view(row),assignments:as,alerts:unique,versions,specialDays:specialDays(row.data.startDate,row.data.endDate,configs,row.data.holidays??[])};
}
async function changed(row:Row,actor:string,c:Sql) {
  await update(row,{...row.data,status:row.data.publishedAssignments?"alterada_apos_publicacao":"rascunho"},actor,c);
}
router.get("/schedules",roles("colaborador","rh","admin","gestor"),async(req,res)=>{
  let rows=await all("schedule");
  if(!manages(req.principal)) rows=rows.filter(r=>r.data.publishedAssignments?.some((a:Shift)=>a.employeeId===req.principal.employeeId)).map(r=>({...r,data:{...r.data,status:"publicada"}}));
  res.json(V.ListSchedulesResponse.parse(rows.map(view)));
});
router.post("/schedules",roles("rh","admin","gestor"),async(req,res)=>{
  const data=V.CreateScheduleBody.parse(req.body);date.parse(data.startDate);date.parse(data.endDate);
  if(data.holidays?.length && !["admin","gestor"].includes(req.principal.role))fail(403,"Somente gestor ou administrador pode marcar feriados.");
  for(const day of data.holidays??[]) {date.parse(day);if(day<data.startDate||day>data.endDate)fail(400,"Feriado fora do período da escala.");}
  if(!data.title.trim()||data.title.length>150||data.startDate>data.endDate||dates(data.startDate,data.endDate).length>62)fail(400,"Informe título e período válido de até 62 dias.");
  const r=await tx(async c=>{const r=await insert("schedule",{...data,status:"rascunho"},req.principal.id,c);await log(req.principal.id,"criar","schedule",r.id,c);return r;});
  res.status(201).json(V.CreateScheduleResponse.parse(view(r)));
});
router.get("/schedules/:id",roles("colaborador","rh","admin","gestor"),async(req,res)=>{res.json(V.GetScheduleResponse.parse(await detail(await one(id(req.params.id),"schedule"),req.principal)));});
router.delete("/schedules/:id",roles("rh","admin","gestor"),async(req,res)=>{
  const key=V.DeleteScheduleParams.parse(req.params).id;
  await tx(async c=>{
    const row=await one(key,"schedule",c);
    if(row.data.publishedAssignments && req.principal.role==="rh")fail(403,"Somente gestor ou administrador pode excluir uma escala já publicada.");
    await update(row,{...row.data,status:"excluida",deletedAt:new Date().toISOString(),deletedBy:req.principal.id},req.principal.id,c);
    // Archive atomically: remove from active calendars/conflict checks, keep
    // assignments and publication history for audit, including last published view.
    await c.query("UPDATE equipe_records SET kind='deleted_assignment' WHERE kind='assignment' AND parent_id=$1",[key]);
    await c.query("UPDATE equipe_records SET kind='deleted_schedule' WHERE id=$1",[key]);
    await log(req.principal.id,"excluir_escala_completa","schedule",key,c);
  });
  res.json(V.DeleteScheduleResponse.parse({message:"Escala inteira excluída. Histórico preservado."}));
});
function checkAssignment(a:Shift) {
  date.parse(a.date);if(a.dayOff)return;
  time.parse(a.start);time.parse(a.end);
  if(a.start>=a.end) fail(400,"Turnos devem iniciar e terminar no mesmo dia.");
  if(a.breakMinutes>0){time.parse(a.breakStart);if(a.breakStart<a.start||minutes(a.breakStart)+a.breakMinutes>minutes(a.end))fail(400,"Intervalo fora do turno.");}
  if(!a.sector.trim()||!a.jobTitle?.trim()||!a.shift?.trim())fail(400,"Informe setor, função e turno.");
}
async function addAssignment(a:Shift,row:Row,actor:string,c:Sql) {
  checkAssignment(a);if(a.date<row.data.startDate||a.date>row.data.endDate)fail(400,"Data fora do período.");
  const cfg=(await all("config",c)).map(view);
  const holidays=holidayDates(row.data.startDate,row.data.endDate,cfg,row.data.holidays??[]);
  if(!a.dayOff&&closedDates(row.data.startDate,row.data.endDate,cfg,row.data.holidays??[]).includes(a.date))
    fail(400,"Feriado sem expediente: a loja está fechada neste dia.");
  if(!a.dayOff&&isSingleShiftDay(a.date,holidays)&&(a.start!==SINGLE_START||a.end!==SINGLE_END))
    fail(400,"Domingo/feriado exige turno único das 06:30 às 11:30.");
  const e=await one(a.employeeId,"employee",c);
  if(!e.data.active||!e.data.eligible)fail(409,"Colaborador não elegível para escala.");
  const existing=(await c.query("SELECT data FROM equipe_records WHERE kind='assignment' AND employee_id=$1 AND data->>'date'=$2",[a.employeeId,a.date])).rows.map(r=>r.data as Shift);
  if(existing.some(b=>overlaps(a,b)))fail(409,"Sobreposição de turno ou folga para esta pessoa.");
  const r=await insert("assignment",{...a,employeeName:e.data.name,scheduleId:row.id},actor,c,row.id,a.employeeId);
  await log(actor,"adicionar_turno","assignment",r.id,c);
  return {...view(r),scheduleId:row.id};
}
router.post("/schedules/:id/assignments",roles("rh","admin","gestor"),async(req,res)=>{
  const input=V.CreateAssignmentBody.parse(req.body);
  const r=await tx(async c=>{const row=await one(id(req.params.id),"schedule",c);const added=await addAssignment(input,row,req.principal.id,c);await changed(row,req.principal.id,c);return added;});
  res.status(201).json(V.CreateAssignmentResponse.parse(r));
});
router.delete("/assignments/:id",roles("rh","admin","gestor"),async(req,res)=>{
  await tx(async c=>{
    const r=await one(id(req.params.id),"assignment",c),s=await one(r.parent_id!,"schedule",c);
    await insert("history",{kind:r.kind,data:r.data},req.principal.id,c,r.id);
    await c.query("DELETE FROM equipe_records WHERE id=$1",[r.id]);await changed(s,req.principal.id,c);await log(req.principal.id,"remover_turno","assignment",r.id,c);
  });res.json({message:"Turno removido. Histórico preservado."});
});
router.post("/schedules/:id/actions",roles("rh","admin","gestor"),async(req,res)=>{
  const input=V.ActOnScheduleBody.parse(req.body),actor=req.principal.id;
  const result=await tx(async c=>{
    let row=await one(id(req.params.id),"schedule",c);
    if(input.action==="generate"){
      if((await assignments(row.id,c)).length)fail(409,"Geração exige escala vazia para não sobrescrever turnos.");
      const employees=await all("employee",c);
      const previous=(await all("assignment",c)).map(r=>r.data as Shift);
      // History right before this period: Sundays worked, days worked in a row and rests of a split week.
      const sundayStreaks:Record<number,number>={},workStreaks:Record<number,number>={},prior:Record<number,{days:number;rests:number}>={};
      for(const e of employees){
        const n=sundayStreak(e.id,row.data.startDate,previous);if(n!==undefined)sundayStreaks[e.id]=n;
        workStreaks[e.id]=workStreak(e.id,row.data.startDate,previous);
        const w=priorWeek(e.id,row.data.startDate,previous);if(w)prior[e.id]=w;
      }
      let proposal:ReturnType<typeof generateSchedule>;
      const configs=(await all("config",c)).map(view);
      const holidays=holidayDates(row.data.startDate,row.data.endDate,configs,row.data.holidays??[]);
      const closed=closedDates(row.data.startDate,row.data.endDate,configs,row.data.holidays??[]);
      try {
        proposal=generateSchedule({startDate:row.data.startDate,endDate:row.data.endDate,model:row.data.model,
          holidays,closed,sundayStreaks,workStreaks,priorWeek:prior},employees.map(view),configs);
      } catch(error) { fail(400,error instanceof Error?error.message:"Não foi possível distribuir os turnos."); }
      // Bulk insert: configs and existing assignments are loaded once (it used to reload every table per row).
      const taken=new Set(previous.map(a=>`${a.employeeId}|${a.date}`));
      const names=new Map(employees.map(e=>[e.id,e.data.name as string]));
      for(const a of proposal.assignments) {
        checkAssignment(a);
        if(taken.has(`${a.employeeId}|${a.date}`))fail(409,`${names.get(a.employeeId)}: já existe alocação em outra escala no dia ${a.date.split("-").reverse().join("/")}.`);
      }
      for(let i=0;i<proposal.assignments.length;i+=400) {
        const chunk=proposal.assignments.slice(i,i+400),values:any[]=[];
        const rowsSql=chunk.map((a,j)=>{values.push("assignment",{...a,employeeName:names.get(a.employeeId),scheduleId:row.id},actor,row.id,a.employeeId);
          const k=j*5;return `($${k+1},$${k+2},$${k+3},$${k+4},$${k+5})`;});
        await c.query(`INSERT INTO equipe_records(kind,data,created_by,parent_id,employee_id) VALUES ${rowsSql.join(",")}`,values);
      }
      await log(actor,"adicionar_turnos_gerados","schedule",row.id,c);
      for(const choice of proposal.fixedShifts) {
        const e=employees.find(e=>e.id===choice.employeeId)!;
        if(e.data.fixedShiftId!==choice.shiftId) await update(e,{...e.data,fixedShiftId:choice.shiftId},actor,c);
      }
      await log(actor,"gerar_multiplos_turnos_fixos","schedule",row.id,c);
      await changed(row,actor,c);row=await one(row.id,"schedule",c);
    } else if(input.action==="set_holidays") {
      if(!["admin","gestor","rh"].includes(req.principal.role))fail(403,"Somente RH, gestor ou administrador pode marcar feriados.");
      if(!input.holidays)fail(400,"Informe as datas de feriados.");
      for(const day of input.holidays) {date.parse(day);if(day<row.data.startDate||day>row.data.endDate)fail(400,"Feriado fora do período da escala.");}
      row=await update(row,{...row.data,holidays:[...new Set(input.holidays)].sort(),
        status:row.data.publishedAssignments?"alterada_apos_publicacao":"rascunho"},actor,c);
      await log(actor,"definir_feriados","schedule",row.id,c);
    } else if(input.action==="review") {
      row=await update(row,{...row.data,status:"em_revisao"},actor,c);
    } else {
      if(!["gestor","admin"].includes(req.principal.role))fail(403,"Publicação exige gestor ou administrador.");
      if(!input.confirmed)fail(400,"Confirme a publicação.");
      if(row.data.status!=="em_revisao")fail(409,"Encaminhe a escala para revisão antes de publicar.");
      const d=await detail(row,req.principal,c);
      if(!d.assignments.length)fail(409,"Escala vazia não pode ser publicada.");
      if(d.alerts.some((a:any)=>a.blocking))fail(409,"Corrija os conflitos impeditivos antes da publicação.");
      if(d.alerts.length&&(!input.justification||input.justification.trim().length<10))fail(409,"Registre justificativa de ao menos 10 caracteres para os alertas.");
      const snapshot={assignments:d.assignments,alerts:d.alerts,justification:input.justification??"",publishedBy:actor,publishedAt:new Date().toISOString(),version:row.version+1};
      await insert("publication",snapshot,actor,c,row.id);
      row=await update(row,{...row.data,status:"publicada",publishedAssignments:d.assignments},actor,c);
      await log(actor,"publicar","schedule",row.id,c);
    }
    return detail(row,req.principal,c);
  });res.status(201).json(V.ActOnScheduleResponse.parse(result));
});
export default router;
