import test from "node:test";
import assert from "node:assert/strict";
import { generateSchedule } from "./schedule-generator";
import { validateSchedule } from "./schedule-validation";

const input={startDate:"2030-01-07",endDate:"2030-01-20",model:"fixo",restDays:[0,6]};
const company={id:1,kind:"company",name:"Loja",data:{weekdayOpen:"06:00",weekdayClose:"22:00",sundayOpen:"06:00",sundayClose:"11:30"}};
const shift=(id:number,start:string,end:string)=>({id,kind:"shift",name:`Turno ${id}`,data:{start,end,breakStart:"",breakMinutes:0}});
const shifts=[shift(2,"06:00","12:00"),shift(3,"12:00","18:00"),shift(4,"16:00","22:00")];
const configs=[company,...shifts];
const person=(id:number,extra={})=>({id,name:`Pessoa ${id}`,sector:"Caixa",jobTitle:"Operador de caixa",active:true,eligible:true,availableDays:[0,1,2,3,4,5,6],dailyHours:8,...extra});

test("distribui os três turnos sem alternar os horários individuais",()=>{
  const people=Array.from({length:9},(_,i)=>person(i+1));
  const r=generateSchedule(input,people,configs);
  assert.equal(new Set(r.fixedShifts.map(x=>x.shiftId)).size,3);
  for(const e of people) {
    const work=r.assignments.filter(a=>a.employeeId===e.id&&!a.dayOff);
    assert.equal(work.length,10);
    assert.equal(new Set(work.map(a=>`${a.start}/${a.end}`)).size,1);
  }
  const again=generateSchedule({...input,startDate:"2030-01-21",endDate:"2030-02-03"},
    people.map(e=>({...e,fixedShiftId:r.fixedShifts.find(s=>s.employeeId===e.id)!.shiftId})),configs);
  assert.deepEqual(again.fixedShifts,r.fixedShifts);
});
test("modelo rotativo alterna folgas, nunca turnos fixos",()=>{
  const r=generateSchedule({...input,model:"rotativo"},[person(1,{fixedShiftId:4}),person(2,{fixedShiftId:3})],configs);
  assert(r.assignments.filter(a=>!a.dayOff&&a.employeeId===1&&new Date(a.date+"T12:00Z").getUTCDay()!==0).every(a=>a.start==="16:00"&&a.end==="22:00"));
  assert(r.assignments.filter(a=>!a.dayOff&&a.employeeId===2&&new Date(a.date+"T12:00Z").getUTCDay()!==0).every(a=>a.start==="12:00"&&a.end==="18:00"));
});
test("domingos e feriados usam turno único 06:30–11:30 com 15 min de intervalo",()=>{
  const people=Array.from({length:6},(_,i)=>person(i+1));
  const sundayMin={id:8,kind:"coverage",name:"Domingo",data:{sector:"Caixa",weekday:0,start:"06:30",end:"11:30",minimum:2}};
  const r=generateSchedule({...input,holidays:["2030-01-09"]},people,[...configs,sundayMin]);
  const special=r.assignments.filter(a=>!a.dayOff&&(a.date==="2030-01-13"||a.date==="2030-01-09"||a.date==="2030-01-20"));
  assert.equal(special.length,6); // only the minimum (2) works on each of the 3 special days
  assert(special.every(a=>a.start==="06:30"&&a.end==="11:30"&&a.breakMinutes===15&&a.breakStart>="08:30"&&a.breakStart<="09:45"));
  for(const e of people) {
    const normal=r.assignments.filter(a=>a.employeeId===e.id&&!a.dayOff&&!special.includes(a));
    assert.equal(new Set(normal.map(a=>a.start)).size,1);
  }
  const bad={...special[0]!,start:"12:00",end:"18:00"};
  assert(validateSchedule(input.startDate,input.endDate,[bad],people,configs,["2030-01-09"]).some(a=>a.code==="turno_unico"&&a.blocking));
});
test("pico prioriza atendimento e respeita intervalos",()=>{
  const peak={id:9,kind:"coverage",name:"Pico",data:{sector:"Caixa",weekday:1,start:"17:00",end:"19:00",minimum:2,serviceOnly:true}};
  const r=generateSchedule(input,[person(1),person(2),person(3,{jobTitle:"Produção"})],[...configs,peak]);
  assert(r.fixedShifts.filter(s=>s.employeeId<=2).every(s=>s.shiftId===4));
  const alerts=validateSchedule(input.startDate,input.endDate,r.assignments,
    [person(1),person(2),person(3)], [...configs,peak]);
  assert(!alerts.some(a=>a.code==="cobertura"));
  const breakShift={...shifts[2]!,data:{...shifts[2]!.data,breakStart:"17:00",breakMinutes:60}};
  const alternatives=[company,breakShift,shift(5,"13:00","21:00"),peak];
  assert.equal(generateSchedule(input,[person(1)],alternatives).fixedShifts[0]!.shiftId,5);
});
test("mantém preferência fixa mesmo quando a cobertura é insuficiente e emite alerta",()=>{
  const people=[person(1,{fixedShiftId:2})];
  const coverage={id:9,kind:"coverage",name:"Pico",data:{sector:"Caixa",weekday:1,start:"17:00",end:"19:00",minimum:4}};
  const r=generateSchedule(input,people,[...configs,coverage]);
  assert.equal(r.fixedShifts[0]!.shiftId,2);
  assert(validateSchedule(input.startDate,input.endDate,r.assignments,people,[...configs,coverage]).some(a=>a.code==="cobertura"));
});
test("não agenda inativos, inelegíveis nem dias indisponíveis",()=>{
  const r=generateSchedule(input,[person(1,{availableDays:[1,2,3]}),person(2,{active:false}),person(3,{eligible:false})],configs);
  assert.deepEqual(r.fixedShifts.map(x=>x.employeeId),[1]);
  assert(r.assignments.filter(a=>!a.dayOff).every(a=>[1,2,3].includes(new Date(a.date+"T12:00Z").getUTCDay())));
});
test("não excede jornada diária para escolher turno automaticamente",()=>{
  assert.equal(generateSchedule(input,[person(1,{dailyHours:4})],[...configs,shift(6,"17:00","21:00")]).fixedShifts[0]!.shiftId,6);
  assert.throws(()=>generateSchedule(input,[person(1,{dailyHours:4})],configs),/nenhum turno cabe/);
});
test("configurações inválidas não produzem propostas parciais",()=>{
  assert.throws(()=>generateSchedule(input,[person(1,{fixedShiftId:99})],configs),/turno fixo não existe/);
  assert.throws(()=>generateSchedule(input,[person(1)],[company]),/Cadastre os turnos/);
  assert.throws(()=>generateSchedule(input,[person(1)],shifts),/funcionamento/);
  assert.throws(()=>generateSchedule(input,[person(1)],[company,{...shifts[0]!,data:{...shifts[0]!.data,breakStart:"11:30",breakMinutes:60}}]),/intervalo/);
});
test("turno único de 5h exige 15 min de intervalo (art. 71), mas não o intervalo contratual",()=>{
  const e={...person(1),contractConfirmed:true,weeklyHours:44,breakMinutes:60};
  const a={employeeId:1,date:"2030-01-13",start:"06:30",end:"11:30",breakStart:"09:00",breakMinutes:15,dayOff:false,sector:"Caixa",jobTitle:"Operador de caixa"};
  const ok=validateSchedule("2030-01-07","2030-01-13",[a,{...a,date:"2030-01-09"}],[e],configs,["2030-01-09"]);
  assert(!ok.some(x=>x.code.startsWith("intervalo")));
  const none=validateSchedule("2030-01-07","2030-01-13",[{...a,breakStart:"",breakMinutes:0}],[e],configs);
  assert(none.some(x=>x.code==="intervalo_legal"));
});
test("homens: ninguém trabalha 3 domingos seguidos e folgas evitam sexta e sábado",()=>{
  const people=Array.from({length:6},(_,i)=>person(i+1,{fixedShiftId:2,sex:"M"}));
  const sundayMin={id:8,kind:"coverage",name:"Domingo",data:{sector:"Caixa",weekday:0,start:"06:30",end:"11:30",minimum:3}};
  const r=generateSchedule({...input,startDate:"2030-01-07",endDate:"2030-02-17",model:"rotativo"},people,[...configs,sundayMin]);
  for(const e of people) {
    let streak=0;
    for(const a of r.assignments.filter(a=>a.employeeId===e.id&&new Date(a.date+"T12:00Z").getUTCDay()===0)) {
      streak=a.dayOff?0:streak+1; assert(streak<3,`${e.name} ${a.date}`);
    }
  }
  assert(!r.assignments.some(a=>a.dayOff&&[5,6].includes(new Date(a.date+"T12:00Z").getUTCDay())));
  for(const sunday of ["2030-01-13","2030-01-20","2030-01-27","2030-02-03"])
    assert.equal(r.assignments.filter(a=>!a.dayOff&&a.date===sunday).length,3);
  // Rotating: each person's weekday rest changes between weeks; two rests per week.
  for(const e of people) {
    const rests=r.assignments.filter(a=>a.employeeId===e.id&&a.dayOff);
    assert.equal(rests.length,12);
    const weekdays=rests.filter(a=>new Date(a.date+"T12:00Z").getUTCDay()!==0).map(a=>new Date(a.date+"T12:00Z").getUTCDay());
    assert(new Set(weekdays).size>1,`${e.name} sempre folga no mesmo dia`);
  }
  const alerts=validateSchedule("2030-01-07","2030-02-17",r.assignments,people,configs);
  assert(!alerts.some(a=>a.code==="folga_domingo"));
});
test("feriado usa o mínimo de domingo e o restante da equipe folga",()=>{
  const people=Array.from({length:6},(_,i)=>person(i+1));
  const sundayMin={id:8,kind:"coverage",name:"Domingo",data:{sector:"Caixa",weekday:0,start:"06:30",end:"11:30",minimum:2}};
  const r=generateSchedule({...input,holidays:["2030-01-11"]},people,[...configs,sundayMin]);
  const friday=r.assignments.filter(a=>a.date==="2030-01-11"&&!a.dayOff);
  assert.equal(friday.length,2);
  assert(friday.every(a=>a.start==="06:30"&&a.end==="11:30"));
});
test("feriado fechado: ninguém trabalha e o dia conta como folga semanal",()=>{
  const people=Array.from({length:6},(_,i)=>person(i+1));
  const sundayMin={id:8,kind:"coverage",name:"Domingo",data:{sector:"Caixa",weekday:0,start:"06:30",end:"11:30",minimum:2}};
  const week={...input,startDate:"2030-01-07",endDate:"2030-01-13"};
  const one=generateSchedule({...week,holidays:["2030-01-09"],closed:["2030-01-09"]},people,[...configs,sundayMin]);
  assert(one.assignments.filter(a=>a.date==="2030-01-09").every(a=>a.dayOff));
  // The closed holiday does not replace the weekly rest (Lei 605/49): holiday + 2 rests.
  for(const e of people) {
    const offs=one.assignments.filter(a=>a.employeeId===e.id&&a.dayOff);
    assert.equal(offs.length,3,`${e.name}: feriado + 2 folgas`);
    assert.equal(offs.filter(a=>a.reason==="feriado_fechado").length,1);
  }
  const alerts=validateSchedule(week.startDate,week.endDate,one.assignments,people,[...configs,sundayMin],["2030-01-09"],["2030-01-09"]);
  assert(!alerts.some(a=>a.code==="cobertura"&&a.date==="2030-01-09"));
  // Two closed holidays: each person still gets exactly 2 weekly rests besides them.
  const two=generateSchedule({...week,holidays:["2030-01-08","2030-01-10"],closed:["2030-01-08","2030-01-10"]},people,[...configs,sundayMin]);
  for(const e of people) {
    const weekly=two.assignments.filter(a=>a.employeeId===e.id&&a.dayOff&&a.reason!=="feriado_fechado");
    assert.equal(weekly.length,2,`${e.name}: 2 folgas semanais além dos feriados`);
  }
  const worked=validateSchedule(week.startDate,week.endDate,[{...one.assignments.find(a=>a.date==="2030-01-09")!,dayOff:false,start:"06:30",end:"11:30"}],people,configs,["2030-01-09"],["2030-01-09"]);
  assert(worked.some(a=>a.code==="loja_fechada"&&a.blocking));
});
test("meio período (até 6 h) não gera alerta de intervalo",()=>{
  const p=[person(1,{breakMinutes:60})];
  const half={employeeId:1,date:"2030-01-08",start:"07:00",end:"11:00",breakStart:"",breakMinutes:0,dayOff:false,sector:"Caixa"};
  const full={...half,date:"2030-01-09",end:"15:00"};
  const alerts=validateSchedule("2030-01-08","2030-01-09",[half,full],p,configs);
  assert(!alerts.some(a=>a.code.startsWith("intervalo")&&a.date==="2030-01-08"));
  assert(alerts.some(a=>a.code==="intervalo_legal"&&a.date==="2030-01-09"));
});

// ---- Novas regras (dez/2026) ----
const month={startDate:"2030-01-07",endDate:"2030-02-03"};
const isPeak=(d:string)=>[5,6].includes(new Date(d+"T12:00Z").getUTCDay());
const sunday=(d:string)=>new Date(d+"T12:00Z").getUTCDay()===0;
test("mulheres folgam 1 domingo a cada 2 (art. 386); homens podem trabalhar 2 seguidos",()=>{
  const women=Array.from({length:4},(_,i)=>person(i+1,{fixedShiftId:2,sex:"F"}));
  const men=Array.from({length:4},(_,i)=>person(i+11,{fixedShiftId:2,sex:"M",sector:"Açougue",jobTitle:"Atendente açougue"}));
  const cov=(id:number,sector:string)=>({id,kind:"coverage",name:"Dom",data:{sector,weekday:0,start:"06:30",end:"11:30",minimum:2}});
  const r=generateSchedule({...month,model:"rotativo"},[...women,...men],[...configs,cov(8,"Caixa"),cov(9,"Açougue")]);
  const streakMax=(id:number)=>{let s=0,m=0;for(const a of r.assignments.filter(a=>a.employeeId===id&&sunday(a.date))){s=a.dayOff?0:s+1;m=Math.max(m,s);}return m;};
  for(const e of women) assert(streakMax(e.id)<=1,`${e.name} trabalhou 2 domingos seguidos`);
  for(const e of men) assert(streakMax(e.id)<=2);
  const alerts=validateSchedule(month.startDate,month.endDate,r.assignments,[...women,...men],configs);
  assert(!alerts.some(a=>a.code==="folga_domingo"));
  // A woman working 2 Sundays in a row is flagged.
  const a={employeeId:1,start:"06:30",end:"11:30",breakStart:"09:00",breakMinutes:15,dayOff:false,sector:"Caixa",jobTitle:"Operador de caixa"};
  const bad=validateSchedule("2030-01-07","2030-01-20",[{...a,date:"2030-01-13"},{...a,date:"2030-01-20"}],[women[0]],configs);
  assert(bad.some(x=>x.code==="folga_domingo"));
});
test("setor sem escala no fim de semana folga sábado e domingo e não ganha folga extra",()=>{
  const adm=Array.from({length:3},(_,i)=>person(i+1,{sector:"Administração",jobTitle:"Escritório",sex:"F"}));
  const sector={id:20,kind:"sector",name:"Administração",data:{operatingDays:[1,2,3,4,5]}};
  const r=generateSchedule(month,adm,[...configs,sector]);
  for(const e of adm) {
    const own=r.assignments.filter(a=>a.employeeId===e.id);
    assert(own.filter(a=>[0,6].includes(new Date(a.date+"T12:00Z").getUTCDay())).every(a=>a.dayOff&&a.reason==="setor_fechado"));
    assert(own.filter(a=>![0,6].includes(new Date(a.date+"T12:00Z").getUTCDay())).every(a=>!a.dayOff),`${e.name} recebeu folga em dia útil`);
  }
});
test("sem folga de sexta/sábado, máximo 6 dias seguidos e 11h entre jornadas (fechamento × domingo)",()=>{
  const company2={...company,data:{...company.data,weekdayOpen:"06:30",weekdayClose:"20:00"}};
  const sh=[{id:2,kind:"shift",name:"Manhã",data:{start:"06:30",end:"15:18",breakStart:"11:00",breakMinutes:60}},
    {id:3,kind:"shift",name:"Tarde",data:{start:"11:12",end:"20:00",breakStart:"15:00",breakMinutes:60}}];
  const sundayMin={id:8,kind:"coverage",name:"Domingo",data:{sector:"Caixa",weekday:0,start:"06:30",end:"11:30",minimum:5}};
  const people=Array.from({length:12},(_,i)=>person(i+1,{sex:i%2?"M":"F"}));
  for(const model of ["rotativo","fixo"]) {
    const r=generateSchedule({...month,model},people,[company2,...sh,sundayMin]);
    const alerts=validateSchedule(month.startDate,month.endDate,r.assignments,people,[company2,...sh,sundayMin]);
    assert(!alerts.some(a=>a.code==="interjornada"),`${model}: interjornada`);
    assert(!alerts.some(a=>a.code==="consecutivos_legal"),`${model}: 7 dias seguidos`);
    assert(!alerts.some(a=>a.code==="folga_domingo"),`${model}: domingos`);
    assert(!alerts.some(a=>a.code==="folgas_5x2"||a.code==="folgas_excedentes"),`${model}: 2 folgas por semana`);
    // Closers (ends 20:00) who open Sunday 06:30 keep working Saturday, leaving at 19:30 (same length).
    const peakRests=r.assignments.filter(a=>a.dayOff&&a.reason==="folga"&&isPeak(a.date)).length;
    assert.equal(peakRests,0,`${model}: ${peakRests} folgas em sexta/sábado`);
    const early=r.assignments.filter(a=>!a.dayOff&&/saída antecipada/.test(a.shift));
    assert(early.length>0&&early.every(a=>a.start==="10:42"&&a.end==="19:30"&&a.breakStart==="14:30"));
  }
  // If the closing shift cannot move earlier (would start before opening), the Saturday becomes a rest.
  {
    const c3={...company,data:{...company.data,weekdayOpen:"13:00",weekdayClose:"22:00"}};
    const closers=[{id:4,kind:"shift",name:"Fecha",data:{start:"13:00",end:"22:00",breakStart:"17:00",breakMinutes:60}}];
    const cov={id:8,kind:"coverage",name:"Domingo",data:{sector:"Caixa",weekday:0,start:"06:30",end:"11:30",minimum:1}};
    const r=generateSchedule({...input,endDate:"2030-01-13"},[person(1,{sex:"M"})],[c3,...closers,cov]);
    assert(r.assignments.find(a=>a.date==="2030-01-12")!.dayOff,"sábado deveria ser folga (11h)");
  }
});
test("turno fixo fora do horário de funcionamento para a geração em vez de dar folga todo dia",()=>{
  const c2={...company,data:{...company.data,weekdayOpen:"07:00",weekdayClose:"22:00"}};
  assert.throws(()=>generateSchedule(input,[person(1,{fixedShiftId:2,name:"ANDERSON LOPES GENEROSO"})],[c2,...shifts]),/ANDERSON LOPES GENEROSO: o turno fixo/);
});
test("folgas acima de 2 na semana geram alerta com o motivo",()=>{
  const p=person(1,{availableDays:[1,2,3,4],sex:"M"});
  const r=generateSchedule({...input,endDate:"2030-01-13"},[p],configs);
  const alerts=validateSchedule("2030-01-07","2030-01-13",r.assignments,[p],configs);
  const a=alerts.find(x=>x.code==="folgas_excedentes");
  assert(a&&/indisponível/.test(a.message),"alerta deveria apontar dias indisponíveis");
});
test("6 dias seguidos também vale na virada de escala",()=>{
  const p=person(1,{sex:"M",fixedShiftId:2});
  // Already worked 5 days in a row before Monday: the rest must come by Tuesday.
  const r=generateSchedule({...input,endDate:"2030-01-13",workStreaks:{1:5}},[p],configs);
  const firstOff=r.assignments.filter(a=>a.dayOff).map(a=>a.date).sort()[0];
  assert(firstOff<="2030-01-08",`primeira folga ${firstOff}`);
});
