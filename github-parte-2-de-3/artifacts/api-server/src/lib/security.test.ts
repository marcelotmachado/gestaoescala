import { test } from "node:test";
import assert from "node:assert/strict";
import { seesDocument, deletesDocument, seesOccurrence, seesSchedule, type Principal } from "./permissions";
import { overlaps, validateSchedule, coverageCount, type Shift } from "./schedule-validation";
const employee:Principal={id:"test",name:"Fictício",role:"colaborador",employeeId:1,sensitiveAccess:false,active:true};
const a:Shift={employeeId:1,date:"2026-11-23",start:"06:30",end:"15:30",breakStart:"11:30",breakMinutes:60,dayOff:false,sector:"Teste"};
test("colaborador não acessa registros de outra pessoa",()=>{
  assert.equal(seesDocument(employee,2),false);assert.equal(seesOccurrence(employee,2),false);assert.equal(seesSchedule(employee,"publicada",2),false);
  assert.equal(seesSchedule(employee,"rascunho",1),false);assert.equal(seesOccurrence(employee,1),true);
});
test("gestores, RH e administradores abrem anexos; colaborador só os próprios",()=>{
  const manager={...employee,role:"gestor" as const,employeeId:null};
  for (const role of ["gestor","rh","admin"] as const) {
    assert.equal(seesOccurrence({...manager,role},1),true);
    assert.equal(seesDocument({...manager,role},1),true);
    assert.equal(seesDocument({...manager,role,active:false},1),false);
  }
  assert.equal(deletesDocument(manager,1),false);
  assert.equal(deletesDocument({...manager,role:"admin"},1),true);
  assert.equal(deletesDocument(employee,2),false);
  assert.equal(seesDocument({...employee,active:false},1),false);
});
test("sobreposição inclui folga/trabalho e não duplica cobertura",()=>{
  assert.equal(overlaps(a,{...a,start:"14:00",end:"18:00"}),true);
  assert.equal(overlaps(a,{...a,start:"15:30",end:"18:00"}),false);
  assert.equal(overlaps(a,{...a,dayOff:true}),true);
  assert.equal(coverageCount([a,a],a.date,"Teste","07:00","08:00"),1);
  assert.equal(coverageCount([a],a.date,"Teste","11:00","13:00"),0);
});
test("alertas de jornada, folgas e cobertura são calculados",()=>{
  const es=[{id:1,name:"Pessoa fictícia",active:true,eligible:true,contractConfirmed:true,dailyHours:6,weeklyHours:10,availableDays:[0,1,2,3,4,5,6]}];
  const shifts=Array.from({length:7},(_,i)=>({...a,date:`2026-11-${23+i}`}));
  const alerts=validateSchedule("2026-11-23","2026-11-29",shifts,es,[{kind:"coverage",data:{weekday:1,sector:"Teste",start:"06:30",end:"15:30",minimum:2}}]);
  for(const code of ["jornada_diaria","jornada_semanal","folgas_5x2","cobertura"])assert.ok(alerts.some(a=>a.code===code));
});
test("as duas coberturas de domingo são avaliadas, com limites exatos e intervalos",()=>{
  const rules=[{kind:"coverage",data:{weekday:0,sector:"Frente de caixa",start:"06:30",end:"11:30",minimum:5}},{kind:"coverage",data:{weekday:0,sector:"Açougue",start:"06:30",end:"11:30",minimum:4}}];
  const shifts=Array.from({length:9},(_,i)=>({...a,employeeId:i+1,date:"2026-11-29",sector:i<5?"Frente de caixa":"Açougue",end:"11:30",breakStart:"",breakMinutes:0}));
  assert.equal(validateSchedule("2026-11-29","2026-11-29",shifts,[],rules).filter(a=>a.code==="cobertura").length,0);
  assert.equal(validateSchedule("2026-11-29","2026-11-29",[],[],rules).filter(a=>a.code==="cobertura").length,2);
  // The mandatory 15-min break of the single shift is covered by colleagues (≤ 20 min does not count as absence)…
  shifts[0]!.breakStart="09:00";shifts[0]!.breakMinutes=15;
  assert.equal(validateSchedule("2026-11-29","2026-11-29",shifts,[],rules).filter(a=>a.code==="cobertura").length,0);
  // …but a longer break does empty the post.
  shifts[0]!.breakMinutes=30;
  assert.equal(validateSchedule("2026-11-29","2026-11-29",shifts,[],rules).filter(a=>a.code==="cobertura").length,1);
});
test("pico 17–19 cobre segunda a sábado, não domingo",()=>{
  for(let weekday=1;weekday<=6;weekday++){
    const day=`2026-11-${22+weekday}`;
    const rules=[{kind:"coverage",data:{weekday,sector:"Frente de caixa",start:"17:00",end:"19:00",minimum:4}},{kind:"coverage",data:{weekday,sector:"Açougue",start:"17:00",end:"19:00",minimum:3}}];
    const shifts=Array.from({length:7},(_,i)=>({...a,employeeId:i+1,date:day,sector:i<4?"Frente de caixa":"Açougue",start:"17:00",end:"19:00",breakStart:"",breakMinutes:0}));
    assert.equal(validateSchedule(day,day,shifts,[],rules).filter(a=>a.code==="cobertura").length,0);
    assert.equal(validateSchedule(day,day,shifts.filter(a=>a.employeeId!==1&&a.employeeId!==5),[],rules).filter(a=>a.code==="cobertura").length,2);
    assert.equal(validateSchedule("2026-11-29","2026-11-29",[],[],rules).filter(a=>a.code==="cobertura").length,0);
  }
});
test("cobertura de atendimento não inclui produção",()=>{
  const shifts=[{...a,jobTitle:"Produção açougue"},{...a,employeeId:2,jobTitle:"Atendente açougue"}];
  assert.equal(coverageCount(shifts,a.date,"Teste","07:00","08:00",true),1);
  assert.equal(coverageCount(shifts,a.date,"Teste","07:00","08:00",false),2);
});
