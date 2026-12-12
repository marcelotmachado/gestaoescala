import { Router } from "express";
import { randomUUID } from "node:crypto";
import * as V from "@workspace/api-zod";
import { all, one, insert, update, tx, log, id, fail, type Row } from "../lib/store";
import { seesDocument, deletesDocument } from "../lib/permissions";
import { ObjectStorageService } from "../lib/objectStorage";
import type { Request } from "express";
const router=Router(),storage=new ObjectStorageService();
const safeView=(r:Row)=>({id:r.id,name:r.data.name,status:r.data.status,expiresAt:r.data.expiresAt});
async function permitted(req:Request,r:Row) { if(!seesDocument(req.principal,r.employee_id!))fail(404,"Documento não encontrado."); }
router.get("/occurrences/:id/attachments",async(req,res)=>{
  const o=await one(id(req.params.id),"occurrence");await permitted(req,o);
  res.json((await all("attachment")).filter(r=>r.parent_id===o.id&&r.data.status!=="excluido").map(safeView));
});
router.post("/occurrences/:id/attachments",async(req,res)=>{
  const input=V.RequestAttachmentBody.parse(req.body),o=await one(id(req.params.id),"occurrence");await permitted(req,o);
  if(req.principal.employeeId!==o.employee_id)fail(403,"Somente o titular pode anexar ao próprio registro.");
  const company=(await all("config")).find(r=>r.data.kind==="company")?.data.data;
  if(!company?.uploadsEnabled||!company.retentionDays)fail(409,"Envio desabilitado até aprovação da política de retenção.");
  if(!["application/pdf","image/png","image/jpeg"].includes(input.contentType)||input.name.length>150)fail(400,"Envie PDF, PNG ou JPEG de até 5 MB.");
  const uploadURL=await storage.getObjectEntityUploadURL(),path=storage.normalizeObjectEntityPath(uploadURL);
  const row=await insert("attachment",{...input,path,status:"pendente",expiresAt:new Date(Date.now()+company.retentionDays*86400000).toISOString()},req.principal.id,undefined,o.id,o.employee_id);
  await log(req.principal.id,"iniciar_envio","attachment",row.id);
  res.status(201).json({id:row.id,uploadURL});
});
router.post("/attachments/:id/confirm",async(req,res)=>{
  const r=await tx(async c=>{
    const r=await one(id(req.params.id),"attachment",c);await permitted(req,r);
    if(r.created_by!==req.principal.id||r.data.status!=="pendente")fail(409,"Envio não disponível.");
    const file=await storage.getObjectEntityFile(r.data.path),[meta]=await file.getMetadata();
    if(Number(meta.size)!==r.data.size||Number(meta.size)>5242880)fail(400,"Tamanho do arquivo inválido.");
    const [prefix]=await file.download({start:0,end:15});
    const valid=r.data.contentType==="application/pdf"?prefix.subarray(0,5).toString()==="%PDF-":r.data.contentType==="image/png"?prefix.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):prefix[0]===255&&prefix[1]===216&&prefix[2]===255;
    if(!valid)fail(400,"Conteúdo incompatível com o tipo informado.");
    // Freeze a generation into a new private object so a still-valid PUT URL
    // cannot replace a validated document after confirmation.
    const dest=file.bucket.file(file.name+"-sealed-"+randomUUID());
    await file.bucket.file(file.name,{generation:meta.generation}).copy(dest);
    await file.delete({ignoreNotFound:true});
    const sealedPath=storage.normalizeObjectEntityPath(`https://storage.googleapis.com/${file.bucket.name}/${dest.name}`);
    const result = await update(r,{...r.data,path:sealedPath,status:"disponivel"},req.principal.id,c);
    // A new attachment must notify each recipient again, even if they already
    // opened the occurrence before the upload finished.
    await c.query("UPDATE equipe_records SET data=jsonb_set(data,'{activityAt}',to_jsonb($1::text)) WHERE id=$2 AND kind='occurrence'",
      [new Date().toISOString(), r.parent_id]);
    return result;
  });res.status(201).json(safeView(r));
});
router.get("/attachments/:id/download",async(req,res)=>{
  const r=await one(id(req.params.id),"attachment");await permitted(req,r);
  if(r.data.status!=="disponivel"||Date.parse(r.data.expiresAt)<=Date.now())fail(404,"Documento indisponível ou expirado.");
  const f=await storage.getObjectEntityFile(r.data.path);
  await log(req.principal.id,"baixar_documento","attachment",r.id);
  res.setHeader("Content-Type","application/octet-stream");res.setHeader("Content-Disposition",`attachment; filename="documento-${r.id}"`);res.setHeader("Cache-Control","no-store");
  f.createReadStream().on("error",()=>res.destroy()).pipe(res);
});
router.delete("/attachments/:id",async(req,res)=>{
  await tx(async c=>{
    const r=await one(id(req.params.id),"attachment",c);await permitted(req,r);
    if(!deletesDocument(req.principal,r.employee_id!))fail(403,"Sem permissão para excluir este anexo.");
    if(r.data.status==="excluido")return;
    const f=await storage.getObjectEntityFile(r.data.path);await f.delete({ignoreNotFound:true});
    // Do not snapshot file names or paths when deleting sensitive metadata.
    await c.query("UPDATE equipe_records SET data=$1 WHERE id=$2",[{name:"Documento excluído",status:"excluido",expiresAt:r.data.expiresAt},r.id]);
    await log(req.principal.id,"excluir_documento","attachment",r.id,c);
  });res.json({message:"Documento excluído."});
});
export async function purgeExpiredDocuments(){
  for(const r of await all("attachment")){
    if(r.data.status==="excluido"||Date.parse(r.data.expiresAt)>Date.now())continue;
    try {const f=await storage.getObjectEntityFile(r.data.path);await f.delete({ignoreNotFound:true});}catch(e:any){if(e.name!=="ObjectNotFoundError"&&e.code!==404)throw e;}
    await tx(async c=>{await c.query("UPDATE equipe_records SET data=$1 WHERE id=$2",[{name:"Documento expirado",status:"excluido",expiresAt:r.data.expiresAt},r.id]);await log("sistema","excluir_por_retencao","attachment",r.id,c);});
  }
}
export default router;
