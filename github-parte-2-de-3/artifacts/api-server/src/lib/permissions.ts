export type Role = "colaborador" | "rh" | "gestor" | "admin" | "pendente";
export type Principal = { id: string; name: string; role: Role; employeeId: number | null; sensitiveAccess: boolean; active: boolean };
export function manages(p: Principal) { return p.active && ["rh", "gestor", "admin"].includes(p.role); }
export function seesOccurrence(p: Principal, employeeId: number) {
  return p.active && (p.employeeId === employeeId || ["rh", "gestor", "admin"].includes(p.role));
}
export function seesDocument(p: Principal, employeeId: number) {
  // Owner explicitly authorized all three management roles to read occurrence attachments.
  return p.active && (p.employeeId === employeeId || ["rh", "gestor", "admin"].includes(p.role));
}
export function deletesDocument(p: Principal, employeeId: number) {
  // Granting managers visibility must not grant them deletion over other people's files.
  return p.active && (p.employeeId === employeeId || ["rh", "admin"].includes(p.role));
}
export function seesSchedule(p: Principal, status: string, employeeId: number) {
  return p.active && (manages(p) || (p.employeeId === employeeId && status === "publicada"));
}
