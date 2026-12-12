import { pool } from "@workspace/db";
export type Row = { id: number; kind: string; parent_id: number | null; employee_id: number | null; data: Record<string, any>; version: number; created_by: string; created_at: Date };
export type Sql = { query(text: string, values?: any[]): Promise<{ rows: any[]; rowCount: number | null }> };
export const sql: Sql = pool;
export function fail(status: number, message: string): never { throw Object.assign(new Error(message), { status }); }
export async function tx<T>(fn: (client: Sql) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try { await c.query("BEGIN"); await c.query("SELECT pg_advisory_xact_lock(84217001)"); const value = await fn(c); await c.query("COMMIT"); return value; }
  catch (e) { await c.query("ROLLBACK"); throw e; }
  finally { c.release(); }
}
export async function all(kind: string, c: Sql = sql): Promise<Row[]> {
  return (await c.query("SELECT * FROM equipe_records WHERE kind=$1 ORDER BY id", [kind])).rows;
}
export async function one(id: number, kind: string, c: Sql = sql): Promise<Row> {
  const row = (await c.query("SELECT * FROM equipe_records WHERE id=$1 AND kind=$2", [id, kind])).rows[0];
  if (!row) fail(404, "Registro não encontrado.");
  return row;
}
export async function insert(kind: string, data: Record<string, any>, actor: string, c: Sql = sql, parentId: number | null = null, employeeId: number | null = null): Promise<Row> {
  return (await c.query("INSERT INTO equipe_records(kind,data,created_by,parent_id,employee_id) VALUES($1,$2,$3,$4,$5) RETURNING *", [kind, data, actor, parentId, employeeId])).rows[0];
}
export async function log(actor: string, action: string, entity: string, id: number | string, c: Sql = sql) {
  await c.query("INSERT INTO equipe_audit(actor,action,entity,record_id) VALUES($1,$2,$3,$4)", [actor, action, entity, String(id)]);
}
export async function update(row: Row, data: Record<string, any>, actor: string, c: Sql = sql): Promise<Row> {
  // Append-only snapshots preserve previous names, rules and schedule versions.
  await insert("history", { kind: row.kind, version: row.version, data: row.data }, actor, c, row.id);
  const updated = (await c.query("UPDATE equipe_records SET data=$1,version=version+1,created_by=$2 WHERE id=$3 RETURNING *", [data, actor, row.id])).rows[0];
  await log(actor, "alterar", row.kind, row.id, c);
  return updated;
}
export function view(row: Row): any { return { ...row.data, id: row.id, version: row.version, createdAt: row.created_at.toISOString(), createdBy: row.created_by }; }
export function id(value: unknown): number {
  const n = Number(value); if (!Number.isSafeInteger(n) || n <= 0) fail(400, "Identificador inválido."); return n;
}
