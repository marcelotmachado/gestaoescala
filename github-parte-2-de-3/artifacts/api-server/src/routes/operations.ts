import { Router } from "express";
import * as V from "@workspace/api-zod";
import { roles } from "../middlewares/auth";
import { all, one, view, insert, update, tx, log, id, fail, sql } from "../lib/store";
import { seesOccurrence, manages } from "../lib/permissions";
import { date, dates, minutes } from "../lib/validation";
import { coverageCount, type Shift } from "../lib/schedule-validation";
const router=Router();
router.get("/me",(req,res)=>res.json(req.principal));
router.get("/occurrences",roles("colaborador","rh","admin","gestor"),async(req,res)=>{
  res.json(V.ListOccurrencesResponse.parse((await all("occurrence")).filter(r=>seesOccurrence(req.principal,r.employee_id!)).map(view)));
});
router.post("/occurrences",roles("colaborador","rh","admin","gestor"),async(req,res)=>{
  const input=V.CreateOccurrenceBody.parse(req.body);date.parse(input.date);
  if(!req.principal.employeeId)fail(403,"Vincule sua conta a um colaborador antes de informar uma ocorrência.");
  const e=await one(req.principal.employeeId,"employee");
  const r=await tx(async c=>{const r=await insert("occurrence",{...input,employeeId:e.id,employeeName:e.data.name,status:"enviada",response:"",history:[{status:"enviada",actor:req.principal.id,at:new Date().toISOString()}]},req.principal.id,c,null,e.id);await log(req.principal.id,"criar","occurrence",r.id,c);return r;});
  res.status(201).json(V.CreateOccurrenceResponse.parse(view(r)));
});
router.get("/occurrences/:id",roles("colaborador","rh","admin","gestor"),async(req,res)=>{
  const r=await one(id(req.params.id),"occurrence");if(!seesOccurrence(req.principal,r.employee_id!))fail(404,"Registro não encontrado.");
  res.json(V.GetOccurrenceResponse.parse(view(r)));
});
router.patch("/occurrences/:id",roles("rh","admin","gestor"),async(req,res)=>{
  const input=V.UpdateOccurrenceBody.parse(req.body);
  const r=await tx(async c=>{const r=await one(id(req.params.id),"occurrence",c);if(!seesOccurrence(req.principal,r.employee_id!))fail(404,"Registro não encontrado.");return update(r,{...r.data,...input,history:[...r.data.history,{status:input.status,actor:req.principal.id,at:new Date().toISOString()}]},req.principal.id,c);});
  res.json(V.UpdateOccurrenceResponse.parse(view(r)));
});
const accessView=(a:any)=>({id:a.id,email:a.email,role:a.role,employeeId:a.employee_id,sensitiveAccess:a.sensitive_access,active:a.active,userId:a.user_id,status:a.status});
router.get("/access",roles("admin"),async(_req,res)=>{res.json((await sql.query("SELECT * FROM equipe_access ORDER BY id")).rows.map(accessView));});
router.post("/access",roles("admin"),async(req,res)=>{
  const input=V.InviteAccessBody.parse(req.body);input.email=input.email.toLowerCase();
  if(input.role==="colaborador"&&!input.employeeId)fail(400,"Colaborador exige vínculo individual.");
  if(input.sensitiveAccess&&!["rh","admin"].includes(input.role))fail(400,"Documentos restritos a RH e administrador autorizados.");
  const r=await tx(async c=>{
    if(input.employeeId)await one(input.employeeId,"employee",c);
    const r=(await c.query("INSERT INTO equipe_access(email,employee_id,role,sensitive_access) VALUES($1,$2,$3,$4) RETURNING *",[input.email,input.employeeId,input.role,input.sensitiveAccess])).rows[0];
    await log(req.principal.id,"conceder_acesso","access",r.id,c);return r;
  });
  await sql.query("UPDATE equipe_access SET status='ativo' WHERE id=$1",[r.id]);r.status="ativo";
  res.status(201).json(accessView(r));
});
router.patch("/access/:id",roles("admin"),async(req,res)=>{
  const input=V.UpdateAccessBody.parse(req.body);
  if(input.sensitiveAccess&&!["rh","admin"].includes(input.role))fail(400,"Perfil não autorizado para documentos.");
  const r=await tx(async c=>{
    const old=(await c.query("SELECT * FROM equipe_access WHERE id=$1",[id(req.params.id)])).rows[0];if(!old)fail(404,"Conta não encontrada.");
    if(old.user_id===req.principal.id)fail(409,"Outro administrador deve alterar suas permissões.");
    const r=(await c.query("UPDATE equipe_access SET role=$1,active=$2,sensitive_access=$3 WHERE id=$4 RETURNING *",[input.role,input.active,input.sensitiveAccess,old.id])).rows[0];await log(req.principal.id,"alterar_permissoes","access",r.id,c);return r;
  });res.json(accessView(r));
});
router.get("/audit",roles("rh","admin"),async(_req,res)=>{res.json((await sql.query('SELECT id,actor,action,entity,record_id AS "recordId",created_at AS "createdAt" FROM equipe_audit ORDER BY id DESC LIMIT 500')).rows);});
router.get("/dashboard",roles("colaborador","rh","gestor","admin"),async(req,res)=>{
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Cuiaba"}).format(new Date());
  const from=date.parse(req.query.from??today),to=date.parse(req.query.to??from);if(from>to||dates(from,to).length>62)fail(400,"Período máximo de 62 dias.");
  const staff=(await all("employee")).map(view), schedules=await all("schedule"), configs=(await all("config")).map(r=>r.data);
  let shifts=schedules.flatMap(s=>(s.data.publishedAssignments??[]) as Shift[]).filter(a=>a.date>=from&&a.date<=to);
  let occurrences=(await all("occurrence")).filter(r=>r.data.date>=from&&r.data.date<=to);
  if(!manages(req.principal)){shifts=shifts.filter(a=>a.employeeId===req.principal.employeeId);occurrences=occurrences.filter(r=>r.employee_id===req.principal.employeeId);}
  const admin=["rh","admin"].includes(req.principal.role),month=from.slice(0,7);
  const revenues=configs.filter(c=>c.kind==="revenue"&&c.data.month===month&&c.data.isTotal);
  const costs=configs.filter(c=>c.kind==="cost"&&c.data.month===month);
  const revenue=admin&&revenues.length?revenues[0]!.data.amount:null;
  const personnelCost=admin&&costs.length?costs.reduce((v,c)=>v+c.data.salary+c.data.charges+c.data.benefits+c.data.extras,0):null;
  const counts:Record<string,number>={};for(const o of occurrences)counts[o.data.status]=(counts[o.data.status]??0)+1;
  const coverage=manages(req.principal)?dates(from,to).flatMap(day=>configs.filter(c=>c.kind==="coverage"&&c.data.weekday===new Date(day+"T12:00:00Z").getUTCDay()).map(c=>({date:day,...c.data,planned:coverageCount(shifts,day,c.data.sector,c.data.start,c.data.end,c.data.serviceOnly)}))):[];
  res.json({employeeCount:manages(req.principal)?staff.filter(e=>e.active).length:1,eligibleCount:manages(req.principal)?staff.filter(e=>e.eligible).length:0,ownerCount:manages(req.principal)?staff.filter(e=>e.owner).length:0,scheduleCount:manages(req.principal)?schedules.length:schedules.filter(s=>s.data.publishedAssignments?.some((a:Shift)=>a.employeeId===req.principal.employeeId)).length,scheduledToday:new Set(shifts.filter(a=>a.date===today&&!a.dayOff).map(a=>a.employeeId)).size,plannedHours:shifts.filter(a=>!a.dayOff).reduce((v,a)=>v+(minutes(a.end)-minutes(a.start)-a.breakMinutes)/60,0),pendingOccurrences:occurrences.filter(r=>["enviada","em_analise","informacao_adicional"].includes(r.data.status)).length,occurrenceCounts:counts,sectors:manages(req.principal)?[...new Set(staff.map(e=>e.sector))].map(name=>({name,count:staff.filter(e=>e.sector===name).length})):[],coverage,revenue,personnelCost,costRatio:revenue&&personnelCost!==null?personnelCost/revenue*100:null,costTarget:admin?configs.find(c=>c.kind==="company")?.data.costTarget??null:null,alerts:[],recentActivity:admin?(await sql.query('SELECT id,actor,action,entity,record_id AS "recordId",created_at AS "createdAt" FROM equipe_audit ORDER BY id DESC LIMIT 8')).rows:[]});
});
export default router;
