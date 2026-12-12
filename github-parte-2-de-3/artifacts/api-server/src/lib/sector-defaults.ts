import { tx, all, update, log } from "./store";

/** Sectors that have no scale on Saturday and Sunday (Monday–Friday only). Editable later in Cadastros › Setores. */
export const WEEKDAY_ONLY_SECTORS = ["Administração", "Faturamento e crediário"];
const MONDAY_TO_FRIDAY = [1, 2, 3, 4, 5];

/** Runs once (marker in equipe_seeds). Only sets sectors that still have no operating days defined. */
export async function seedSectorDays() {
  await tx(async c => {
    const marker = await c.query("INSERT INTO equipe_seeds(key) VALUES('sector-weekend-off-2026-12') ON CONFLICT DO NOTHING RETURNING key");
    if (!marker.rowCount) return;
    for (const r of await all("config", c)) {
      if (r.data.kind !== "sector" || !WEEKDAY_ONLY_SECTORS.includes(r.data.name) || Array.isArray(r.data.data?.operatingDays)) continue;
      await update(r, { ...r.data, data: { ...r.data.data, operatingDays: MONDAY_TO_FRIDAY } }, "configuracao_autorizada", c);
      await log("configuracao_autorizada", "setor_sem_fim_de_semana", "sector", r.id, c);
    }
  });
}
