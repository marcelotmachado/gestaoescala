import test from "node:test";
import assert from "node:assert/strict";
import { futureScheduleAlerts, unreadOccurrenceIds } from "./notifications";
import { dates } from "./validation";

const people = [{ id: 1, active: true, eligible: true }, { id: 2, active: true, eligible: true }];
const publication = (from: string, to: string) => ({
  // Both work and rest assignments constitute a disclosed schedule.
  publishedAssignments: dates(from, to).flatMap(date => people.map(e => ({ date, employeeId: e.id, dayOff: true }))),
});
test("01/12/2026: semana 07–13 grave e 14–20 média", () => {
  const alerts = futureScheduleAlerts("2026-12-01", [], people);
  assert.deepEqual(alerts.map(a => [a.severity, a.startDate, a.endDate]), [
    ["grave", "2026-12-07", "2026-12-13"], ["medio", "2026-12-14", "2026-12-20"],
  ]);
});
test("rascunho ou publicação parcial não silencia o alerta", () => {
  assert.equal(futureScheduleAlerts("2026-12-01", [{ startDate: "2026-12-01", endDate: "2026-12-31", status: "rascunho" }], people).length, 2);
  const partial = publication("2026-12-07", "2026-12-13");
  partial.publishedAssignments.pop();
  assert.equal(futureScheduleAlerts("2026-12-01", [partial], people).length, 2);
});
test("publicações mensais, sobrepostas ou separadas cobrem as próximas semanas", () => {
  assert.equal(futureScheduleAlerts("2026-12-01", [publication("2026-12-01", "2026-12-31")], people).length, 0);
  assert.equal(futureScheduleAlerts("2026-12-01", [publication("2026-12-07", "2026-12-10"), publication("2026-12-11", "2026-12-20")], people).length, 0);
  const published = { ...publication("2026-12-07", "2026-12-13"), status: "alterada_apos_publicacao" };
  assert.deepEqual(futureScheduleAlerts("2026-12-01", [published], people).map(a => a.severity), ["medio"]);
});
test("virada de ano e limites de domingo/segunda", () => {
  assert.equal(futureScheduleAlerts("2026-12-27", [], people)[0]!.startDate, "2026-12-28");
  assert.equal(futureScheduleAlerts("2026-12-28", [], people)[0]!.startDate, "2027-01-04");
});
test("equipe inativa ou inelegível não exige novas alocações", () => {
  const staff = [...people, { id: 3, active: false, eligible: true }, { id: 4, active: true, eligible: false }];
  assert.equal(futureScheduleAlerts("2026-12-01", [publication("2026-12-01", "2026-12-31")], staff).length, 0);
});
test("leitura é individual e novo anexo notifica novamente", () => {
  const os = [{ id: 1, createdAt: "2026-12-01T12:00:00.000Z" }, { id: 2, createdAt: "2026-12-01T13:00:00.000Z" }];
  const reads = [{ actor: "gestor", occurrenceId: 1, seenAt: "2026-12-01T14:00:00.000Z" }];
  assert.deepEqual(unreadOccurrenceIds(os, reads, "gestor"), [2]);
  assert.deepEqual(unreadOccurrenceIds(os, reads, "admin"), [1, 2]);
  assert.deepEqual(unreadOccurrenceIds([{ ...os[0], activityAt: "2026-12-01T15:00:00.000Z" }, os[1]], reads, "gestor"), [1, 2]);
});
