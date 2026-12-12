import { z } from "zod";
export const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v, "Data inválida");
export const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const positive = z.number().finite().nonnegative();
export const configSchemas: Record<string, z.ZodTypeAny> = {
  // operatingDays: weekdays (0=Sunday … 6=Saturday) the sector is staffed. Missing = every day.
  // Ex.: Administração and Faturamento = [1,2,3,4,5] (no Saturday/Sunday scale).
  sector: z.object({ operatingDays: z.array(z.number().int().min(0).max(6)).max(7).optional() }).strict(),
  job: z.object({}).strict(),
  shift: z.object({ start: time, end: time, breakStart: z.union([time, z.literal("")]), breakMinutes: z.number().int().min(0).max(240) }).refine(v => v.start < v.end, "Use turno com início e fim no mesmo dia"),
  coverage: z.object({ sector: z.string().min(1), weekday: z.number().int().min(0).max(6), start: time, end: time, minimum: z.number().int().min(0).max(500), serviceOnly:z.boolean().optional() }).refine(v => v.start < v.end),
  rule: z.object({ startDate: date, endDate: date, source: z.string().min(1), responsible: z.string().min(1), dailyHours: positive.max(24).nullable(), weeklyHours: positive.max(168).nullable(), minBreakMinutes: positive.max(1440).nullable(), restDays: z.number().int().min(0).max(7).nullable(), maxConsecutiveDays: z.number().int().min(1).max(365).nullable(), sundayPolicy: z.string(), holidayPolicy: z.string(), overtimePolicy: z.string(), agreement: z.string(), exceptions: z.string() }).refine(v => v.startDate <= v.endDate),
  revenue: z.object({ month: z.string().regex(/^(\d{4}-(0[1-9]|1[0-2])|reference)$/), sector: z.string(), amount: positive, isTotal: z.boolean() }),
  cost: z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), employeeId: z.number().int().positive(), salary: positive, charges: positive, benefits: positive, extras: positive }),
  holiday: z.object({ date, scope: z.enum(["estadual","municipal","nacional"]), open: z.boolean().default(true) }).strict(),
  company: z.object({ storeName: z.string().min(1), weekdayOpen: time, weekdayClose: time, sundayOpen: time, sundayClose: time, uploadsEnabled: z.boolean(), retentionDays: z.number().int().min(1).max(3650).nullable(), costTarget: positive.max(100).nullable(),
    // Legal weekly limit in force (CLT 44h; PEC do fim da 6x1: 42h na transição, depois 40h).
    weeklyHoursLimit: positive.max(44).nullable().optional() }).refine(v => !v.uploadsEnabled || v.retentionDays !== null, "Defina retenção antes de habilitar documentos"),
};
export const minutes = (v: string) => { const [h = 0, m = 0] = v.split(":").map(Number); return h * 60 + m; };
export function dates(from: string, to: string) {
  const out: string[] = []; const a = new Date(from + "T12:00:00Z"), end = new Date(to + "T12:00:00Z");
  while (a <= end && out.length <= 366) { out.push(a.toISOString().slice(0,10)); a.setUTCDate(a.getUTCDate()+1); }
  return out;
}
