import { tx, insert, log, all } from "./store";
export const requestedCoverage = Array.from({length:7},(_,weekday)=>[
  {sector:"Frente de caixa",weekday,start:weekday===0?"06:30":"17:00",end:weekday===0?"11:30":"19:00",minimum:weekday===0?5:4,serviceOnly:weekday!==0},
  {sector:"Açougue",weekday,start:weekday===0?"06:30":"17:00",end:weekday===0?"11:30":"19:00",minimum:weekday===0?4:3,serviceOnly:weekday!==0},
]).flat();
export async function seedRequestedCoverage(){
  await tx(async c=>{
    const marker=await c.query("INSERT INTO equipe_seeds(key) VALUES('coverage-owner-november-2026') ON CONFLICT DO NOTHING RETURNING key");
    if(!marker.rowCount)return;
    const existing=(await all("config",c)).filter(r=>r.data.kind==="coverage");
    for(const data of requestedCoverage){
      if(existing.some(r=>{
        const d=r.data.data;
        return d.sector===data.sector&&d.weekday===data.weekday&&d.start===data.start&&d.end===data.end&&d.minimum===data.minimum&&Boolean(d.serviceOnly)===data.serviceOnly;
      }))continue;
      const name=`${data.weekday===0?"Domingo":"Pico · dia "+data.weekday} · ${data.sector}`;
      const r=await insert("config",{kind:"coverage",name,data},"configuracao_autorizada",c);
      await log("configuracao_autorizada","cadastrar_cobertura_solicitada","coverage",r.id,c);
    }
  });
}
