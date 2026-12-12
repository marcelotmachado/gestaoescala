import { useMemo, useState } from 'react';
import { useListAudit, getListAuditQueryKey } from '@workspace/api-client-react';
import { Search, ScrollText } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { PageHeader, NoAccess, LoadingBlock, ErrorBlock, EmptyBlock } from '@/components/common';
import { useProfile, can } from '@/components/shell';
import { fmtDateTime } from '@/lib/format';

export default function Auditoria() {
  const profile = useProfile();
  const allowed = can.audit(profile.role);
  const list = useListAudit({ query: { queryKey: getListAuditQueryKey(), enabled: allowed } });
  const [q, setQ] = useState('');
  const [entity, setEntity] = useState('');
  const entities = useMemo(() => Array.from(new Set((list.data ?? []).map((a) => a.entity))).sort(), [list.data]);
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (list.data ?? []).filter((a) => (!entity || a.entity === entity) && (!t || `${a.actor} ${a.action} ${a.entity} ${a.recordId}`.toLowerCase().includes(t)));
  }, [list.data, q, entity]);
  if (!allowed) return <NoAccess />;
  return (
    <>
      <PageHeader kicker="Gestão" title="Auditoria" description="Registro de quem alterou o quê e quando. Somente leitura." />
      <div className="mb-4 flex flex-col gap-2 md:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Buscar no registro" className="pl-9" placeholder="Buscar por autor, ação ou registro" value={q} onChange={(e) => setQ(e.target.value)} data-testid="input-audit-search" />
        </div>
        <select aria-label="Filtrar por entidade" value={entity} onChange={(e) => setEntity(e.target.value)} className="h-9 rounded-md border border-input bg-card px-3 text-sm" data-testid="select-audit-entity">
          <option value="">Todas as entidades</option>
          {entities.map((e) => (
            <option key={e}>{e}</option>
          ))}
        </select>
      </div>
      {list.isLoading ? (
        <LoadingBlock rows={8} />
      ) : list.isError ? (
        <ErrorBlock error={list.error} onRetry={() => list.refetch()} />
      ) : !rows.length ? (
        <EmptyBlock title="Nenhum registro" text={list.data?.length ? 'Nada corresponde ao filtro.' : 'As alterações aparecerão aqui.'} icon={<ScrollText className="h-5 w-5" />} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-card-border bg-card">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="text-left font-mono text-[10.5px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-2.5">Quando</th>
                <th>Autor</th>
                <th>Ação</th>
                <th>Entidade</th>
                <th className="px-4">Registro</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id} className="border-t border-border hover:bg-muted/40" data-testid={`row-audit-${a.id}`}>
                  <td className="px-4 py-2 font-mono text-xs">{fmtDateTime(a.createdAt)}</td>
                  <td className="font-semibold">{a.actor}</td>
                  <td>{a.action}</td>
                  <td className="text-muted-foreground">{a.entity}</td>
                  <td className="px-4 font-mono text-xs">#{a.recordId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
