import type { QueryClient } from '@tanstack/react-query';

export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export const ROLE_LABEL: Record<string, string> = {
  colaborador: 'Colaborador',
  rh: 'RH',
  gestor: 'Gestor',
  admin: 'Administrador',
  pendente: 'Pendente',
};

export const OCC_STATUS: Record<string, string> = {
  enviada: 'Enviada',
  em_analise: 'Em análise',
  aprovada: 'Aprovada',
  recusada: 'Recusada',
  informacao_adicional: 'Informação adicional',
};

export const OCC_KIND: Record<string, string> = {
  ausencia: 'Ausência',
  alteracao_escala: 'Alteração de escala',
};

export const SCHEDULE_STATUS: Record<string, string> = {
  rascunho: 'Rascunho',
  draft: 'Rascunho',
  gerada: 'Gerada',
  generated: 'Gerada',
  revisada: 'Revisada',
  reviewed: 'Revisada',
  em_revisao: 'Em revisão',
  alterada_apos_publicacao: 'Alterada após publicação',
  publicada: 'Publicada',
  published: 'Publicada',
};

function parseDate(v: string): Date | null {
  if (!v) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function fmtDate(v?: string | null): string {
  const d = v ? parseDate(v) : null;
  return d ? d.toLocaleDateString('pt-BR') : '—';
}

export function fmtDateTime(v?: string | null): string {
  const d = v ? parseDate(v) : null;
  return d ? d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
}

export function weekdayOf(v: string): string {
  const d = parseDate(v);
  return d ? WEEKDAYS_SHORT[d.getDay()] : '';
}

export function fmtMoney(v?: number | null): string {
  if (v === null || v === undefined) return 'Não cadastrado';
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function fmtNum(v?: number | null, digits = 0): string {
  if (v === null || v === undefined) return '—';
  return v.toLocaleString('pt-BR', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

export function fmtPct(v?: number | null): string {
  if (v === null || v === undefined) return 'Não cadastrado';
  const n = v <= 1 ? v * 100 : v;
  return `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}

export function fmtMonth(v?: string): string {
  if (!v) return '—';
  if (v === 'reference') return 'Referência';
  const m = /^(\d{4})-(\d{2})$/.exec(v);
  if (!m) return v;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, 1);
  return d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

/** Empty string -> null ("não cadastrado"). */
export function numOrNull(v: string): number | null {
  if (v.trim() === '') return null;
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function strOf(v: unknown): string {
  return v === null || v === undefined ? '' : String(v);
}

export function errMsg(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: string }).message);
  return 'Algo deu errado. Tente novamente.';
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

export function isTime(v: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
}

export function minutes(v: string) {
  const [h, m] = v.split(':').map(Number);
  return h * 60 + m;
}

/** Invalidate every query whose key starts with any of the given API paths. */
export function refresh(qc: QueryClient, ...paths: string[]) {
  if (paths.some(p => p.startsWith('/api/schedules') || p.startsWith('/api/occurrences'))) paths.push('/api/notifications');
  return Promise.all(
    paths.map((p) =>
      qc.invalidateQueries({
        predicate: (q) => typeof q.queryKey[0] === 'string' && (q.queryKey[0] as string).startsWith(p),
      }),
    ),
  );
}

export function downloadText(filename: string, content: string, type = 'text/csv;charset=utf-8') {
  const blob = new Blob(['\ufeff' + content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const apiBase = import.meta.env.BASE_URL.replace(/\/$/, '').replace(/\/[^/]*$/, '');
