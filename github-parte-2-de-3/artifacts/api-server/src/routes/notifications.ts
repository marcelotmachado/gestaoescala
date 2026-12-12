import { Router } from "express";
import * as V from "@workspace/api-zod";
import { roles } from "../middlewares/auth";
import { all, view, one, id, fail, tx, insert } from "../lib/store";
import { seesOccurrence } from "../lib/permissions";
import { futureScheduleAlerts, unreadOccurrenceIds } from "../lib/notifications";

const router = Router();
router.get("/notifications", roles("rh", "admin", "gestor"), async (req, res) => {
  const [occurrences, reads, schedules, employees] = await Promise.all([
    all("occurrence"), all("occurrence_read"), all("schedule"), all("employee"),
  ]);
  const visible = occurrences.filter(o => seesOccurrence(req.principal, o.employee_id!)).map(view);
  const unread = unreadOccurrenceIds(visible, reads.map(r => r.data), req.principal.id);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Cuiaba" }).format(new Date());
  res.json(V.GetNotificationsResponse.parse({
    unreadOccurrences: unread.length,
    unreadOccurrenceIds: unread,
    scheduleAlerts: futureScheduleAlerts(today, schedules.map(r => r.data), employees.map(view)),
  }));
});
router.post("/occurrences/:id/read", roles("rh", "admin", "gestor"), async (req, res) => {
  const occurrence = await one(id(req.params.id), "occurrence");
  if (!seesOccurrence(req.principal, occurrence.employee_id!)) fail(404, "Registro não encontrado.");
  // Atomic, idempotent update avoids snapshots or changes to the occurrence.
  await tx(async c => {
    const existing = (await all("occurrence_read", c)).find(r => r.data.actor === req.principal.id && r.data.occurrenceId === occurrence.id);
    const data = { actor: req.principal.id, occurrenceId: occurrence.id, seenAt: new Date().toISOString() };
    if (existing) await c.query("UPDATE equipe_records SET data=$1 WHERE id=$2", [data, existing.id]);
    else await insert("occurrence_read", data, req.principal.id, c, occurrence.id);
  });
  res.json(V.MarkOccurrenceReadResponse.parse({ message: "Leitura registrada." }));
});
export default router;
