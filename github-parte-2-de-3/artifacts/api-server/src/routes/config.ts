import { Router } from "express";
import * as V from "@workspace/api-zod";
import { roles } from "../middlewares/auth";
import { all, one, view, insert, update, tx, log, id, fail, type Sql } from "../lib/store";
import { configSchemas, minutes } from "../lib/validation";
import { nationalHolidays } from "../lib/special-days";
const router=Router();
export async function validateConfig(input:any, key:number|null, c:Sql) {
  const shape=configSchemas[input.kind]; if(!shape) fail(400,"Tipo de cadastro inválido.");
  input.data=shape.parse(input.data);
  if(!input.name.trim()||input.name.length>150) fail(400,"Informe um nome de até 150 caracteres.");
  const others=(await all("config",c)).filter(r=>r.id!==key&&r.data.kind===input.kind);
  if(input.kind==="company"&&others.length) fail(409,"Edite a empresa existente.");
  if(["sector","job","shift"].includes(input.kind)&&others.some(r=>r.data.name.toLowerCase()===input.name.toLowerCase())) fail(409,"Já existe um cadastro com este nome.");
  const d=input.data;
  if(input.kind==="shift" && d.breakMinutes>0 && (!d.breakStart || d.breakStart<d.start || minutes(d.breakStart)+d.breakMinutes>minutes(d.end))) fail(400,"Intervalo deve estar dentro do turno.");
  if(input.kind==="holiday"&&others.some(r=>r.data.data.date===d.date)) fail(409,"Já existe feriado cadastrado nesta data.");
  if(input.kind==="holiday"){
    const national=nationalHolidays(Number(d.date.slice(0,4)))[d.date];
    if(d.scope==="nacional"&&!national) fail(400,"Esta data não é feriado nacional.");
    if(d.scope!=="nacional"&&national) fail(409,"Esta data já é feriado nacional.");
  }
  if(input.kind==="cost") await one(d.employeeId,"employee",c);
  if(input.kind==="cost"&&others.some(r=>r.data.data.month===d.month&&r.data.data.employeeId===d.employeeId)) fail(409,"Custo já cadastrado para esta pessoa e mês. Edite o registro.");
  if(input.kind==="revenue"&&others.some(r=>r.data.data.month===d.month&&((d.isTotal&&r.data.data.isTotal)||(!d.isTotal&&!r.data.data.isTotal&&r.data.data.sector===d.sector)))) fail(409,"Faturamento já cadastrado. Edite o registro.");
  return input;
}
router.get("/config",roles("rh","admin","gestor","colaborador"),async(req,res)=>{
  const q=V.ListConfigQueryParams.parse(req.query);
  if(req.principal.role==="colaborador"){
    if(q.kind!=="company")fail(403,"Cadastro restrito.");
    const company=(await all("config")).filter(r=>r.data.kind==="company").map(r=>({...view(r),data:{uploadsEnabled:r.data.data.uploadsEnabled,retentionDays:r.data.data.retentionDays}}));
    res.json(V.ListConfigResponse.parse(company));return;
  }
  let rows=(await all("config")).filter(r=>!q.kind||r.data.kind===q.kind);
  if(req.principal.role==="gestor") rows=rows.filter(r=>!["cost","revenue"].includes(r.data.kind));
  res.json(V.ListConfigResponse.parse(rows.map(view)));
});
/** Managers only decide whether a holiday opens: they may create the open/closed
 * mark of a national holiday or change the `open` flag of an existing holiday. */
function gestorHoliday(req:any,input:any,old?:any) {
  if(req.principal.role!=="gestor")return;
  if(input.kind!=="holiday")fail(403,"Cadastro restrito.");
  if(!old){ if(input.data?.scope!=="nacional")fail(403,"Somente RH ou administrador cadastra feriados estaduais e municipais."); return; }
  const a=old.data.data,b=input.data??{};
  if(old.data.name!==input.name||a.date!==b.date||a.scope!==b.scope)fail(403,"Gestor pode alterar apenas se o feriado terá expediente.");
}
router.post("/config",roles("rh","admin","gestor"),async(req,res)=>{
  const input=V.CreateConfigBody.parse(req.body);
  gestorHoliday(req,input);
  if(input.kind==="company"&&req.principal.role!=="admin") fail(403,"Somente administrador altera parâmetros da empresa.");
  const r=await tx(async c=>{await validateConfig(input,null,c);const r=await insert("config",input,req.principal.id,c);await log(req.principal.id,"criar",input.kind,r.id,c);return r;});
  res.status(201).json(V.CreateConfigResponse.parse(view(r)));
});
router.put("/config/:id",roles("rh","admin","gestor"),async(req,res)=>{
  const input=V.UpdateConfigBody.parse(req.body),key=id(req.params.id);
  if(input.kind==="company"&&req.principal.role!=="admin") fail(403,"Somente administrador altera parâmetros da empresa.");
  const r=await tx(async c=>{const old=await one(key,"config",c);gestorHoliday(req,input,old);if(old.data.kind!==input.kind)fail(400,"Tipo de cadastro não pode ser alterado.");await validateConfig(input,key,c);return update(old,input,req.principal.id,c);});
  res.json(V.UpdateConfigResponse.parse(view(r)));
});
router.delete("/config/:id",roles("rh","admin"),async(req,res)=>{
  const key=id(req.params.id);
  await tx(async c=>{
    const old=await one(key,"config",c);
    if(old.data.kind!=="holiday")fail(400,"Somente feriados cadastrados podem ser excluídos.");
    await insert("history",{kind:old.kind,data:old.data},req.principal.id,c,old.id);
    await c.query("DELETE FROM equipe_records WHERE id=$1",[key]);
    await log(req.principal.id,"excluir","holiday",key,c);
  });
  res.json(V.DeleteConfigResponse.parse({message:"Feriado excluído."}));
});
router.get("/config/:id/history",roles("rh","admin"),async(req,res)=>{
  const key=id(req.params.id);await one(key,"config");res.json((await all("history")).filter(r=>r.parent_id===key).map(view));
});
export default router;
