import { Router } from "express";
import * as V from "@workspace/api-zod";
import { roles } from "../middlewares/auth";
import { all, one, view, insert, update, tx, log, id, fail, type Sql } from "../lib/store";
import { z } from "zod";
const router = Router();
async function checkFixedShift(shiftId:number|null|undefined,c:Sql) {
  if(shiftId==null)return;
  const shift=await one(shiftId,"config",c);
  if(shift.data.kind!=="shift")fail(400,"Selecione um turno cadastrado.");
}
const employee = V.CreateEmployeeBody.refine(e => [e.weeklyHours,e.dailyHours,e.breakMinutes].every(v=>v===null||(Number.isFinite(v)&&v>=0)), "Valores de jornada inválidos")
  .refine(e => (e.weeklyHours??0)<=168&&(e.dailyHours??0)<=24&&(e.breakMinutes??0)<=1440,"Jornada fora dos limites")
  .refine(e => !e.eligible || (e.contractConfirmed && e.weeklyHours!==null && e.dailyHours!==null && e.availableDays.length>0),"Confirme contrato, jornada e disponibilidade antes de incluir na escala.");
router.get("/employees", roles("rh","admin","gestor"), async (_req,res) => { res.json(V.ListEmployeesResponse.parse((await all("employee")).map(view))); });
router.post("/employees", roles("rh","admin"), async (req,res) => {
  const data=employee.parse(req.body);
  const row=await tx(async c=>{await checkFixedShift(data.fixedShiftId,c);const r=await insert("employee",data,req.principal.id,c);await log(req.principal.id,"criar","employee",r.id,c);return r;});
  res.status(201).json(V.CreateEmployeeResponse.parse(view(row)));
});
router.put("/employees/:id",roles("rh","admin"),async(req,res)=>{
  const data=employee.parse(req.body), key=id(req.params.id);
  const row=await tx(async c=>{
    const existing=await one(key,"employee",c);
    const next={...data,fixedShiftId:data.fixedShiftId===undefined?existing.data.fixedShiftId??null:data.fixedShiftId};
    await checkFixedShift(next.fixedShiftId,c);
    return update(existing,next,req.principal.id,c);
  });
  res.json(V.UpdateEmployeeResponse.parse(view(row)));
});
router.post("/employees/export",roles("rh","admin"),async(req,res)=>{
  const rows=(await all("employee")).map(view);
  // CSV formula neutralization, minimal non-sensitive administrative fields.
  const csvCell=(value:unknown)=>`"${String(value??"").replace(/^[=+@\-\t\r]/,"'$&").replace(/"/g,'""')}"`;
  const csv=["ID;Nome;Função;Setor;Ativo",...rows.map((r:any)=>[r.id,r.name,r.jobTitle,r.sector,r.active?"Sim":"Não"].map(csvCell).join(";"))].join("\r\n");
  await log(req.principal.id,"exportar_campos_basicos","employee","todos");
  res.status(201).json({filename:"colaboradores.csv",csv});
});
router.get("/profile",roles("colaborador","rh","gestor","admin"),async(req,res)=>{
  if(!req.principal.employeeId) fail(404,"Conta sem colaborador vinculado.");
  const r=await one(req.principal.employeeId,"employee");
  res.json({id:r.id,name:r.data.name,jobTitle:r.data.jobTitle,sector:r.data.sector});
});
export default router;
