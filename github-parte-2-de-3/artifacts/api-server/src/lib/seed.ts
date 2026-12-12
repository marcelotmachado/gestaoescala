import people from "./initial-people.json";
import { tx, insert, log } from "./store";
export async function seed() {
  await tx(async c => {
    const result = await c.query("INSERT INTO equipe_seeds(key) VALUES('initial-team') ON CONFLICT DO NOTHING RETURNING key");
    if (!result.rowCount) return;
    const sectorFor = (job: string) => /caixa/.test(job) ? "Frente de caixa" : /padaria/.test(job) ? "Padaria" : /açougue/.test(job) ? "Açougue" : /Hortifrutti|hortifrutti/.test(job) ? "Hortifrutti" : /Reposição/.test(job) ? "Reposição" : /Entregador/.test(job) ? "Entregas" : /Serviços gerais/.test(job) ? "Serviços gerais" : /Faturamento|crediário/.test(job) ? "Faturamento e crediário" : "Administração";
    for (const p of people) {
      await insert("employee", { ...p, sector: sectorFor(p.jobTitle), owner: p.jobTitle.includes("Proprietário"), eligible: false, active: true, contractType: "CLT", contractConfirmed: false, weeklyHours: null, dailyHours: null, breakMinutes: null, availableDays: [], skills: p.jobTitle.includes("Serviços gerais") ? ["Organização do depósito", "Apoio aos setores", "Separação para reposição", "Apoio a entregas"] : p.jobTitle.split(" / ") }, "sistema", c);
    }
    for (const name of [...new Set(people.map(p => sectorFor(p.jobTitle)))]) await insert("config", { kind: "sector", name, data: {} }, "sistema", c);
    for (const name of [...new Set(people.flatMap(p => p.jobTitle.split(" / ")))]) await insert("config", { kind: "job", name, data: {} }, "sistema", c);
    await insert("config", { kind: "company", name: "Unidade Marcelândia", data: { storeName: "Supermercado em Marcelândia/MT", weekdayOpen: "06:30", weekdayClose: "20:00", sundayOpen: "06:30", sundayClose: "11:30", uploadsEnabled: false, retentionDays: null, costTarget: null } }, "sistema", c);
    for (const [sector, amount, isTotal] of [["Total da loja", 2200000, true], ["Padaria", 100000, false], ["Hortifrutti", 215000, false], ["Açougue", 530000, false]]) {
      await insert("config", { kind: "revenue", name: String(sector), data: { month: "reference", sector, amount, isTotal } }, "sistema", c);
    }
    await log("sistema", "cadastro_inicial_51_pessoas", "employee", "inicial", c);
  });
}
