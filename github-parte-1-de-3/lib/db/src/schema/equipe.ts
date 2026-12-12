import { pgTable, serial, text, integer, jsonb, timestamp, boolean, index } from "drizzle-orm/pg-core";

// JSON payloads are validated by domain schemas before persistence.
export const records = pgTable("equipe_records", {
  id: serial("id").primaryKey(),
  kind: text("kind").notNull(),
  parentId: integer("parent_id"),
  employeeId: integer("employee_id"),
  data: jsonb("data").notNull().$type<Record<string, unknown>>(),
  version: integer("version").notNull().default(1),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  // Every query filters by kind; schedules by parent and conflict checks by employee.
  index("equipe_records_kind_parent_idx").on(t.kind, t.parentId),
  index("equipe_records_kind_employee_idx").on(t.kind, t.employeeId),
]);
export const access = pgTable("equipe_access", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  userId: text("user_id").unique(),
  employeeId: integer("employee_id").unique(),
  role: text("role").notNull(),
  sensitiveAccess: boolean("sensitive_access").notNull().default(false),
  active: boolean("active").notNull().default(true),
  status: text("status").notNull().default("pendente"),
});
export const audit = pgTable("equipe_audit", {
  id: serial("id").primaryKey(),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  recordId: text("record_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const seeds = pgTable("equipe_seeds", {
  key: text("key").primaryKey(),
  completed: timestamp("completed", { withTimezone: true }).notNull().defaultNow(),
});
