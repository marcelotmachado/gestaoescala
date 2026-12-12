import { useState } from 'react';
import { Link } from 'wouter';
import {
  useGetDashboard,
  getGetDashboardQueryKey,
  useListSchedules,
  useListOccurrences,
  getListOccurrencesQueryKey,
} from '@workspace/api-client-react';
import { AlertTriangle, ArrowRight, CalendarRange } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { PageHeader, Panel, Stat, LoadingBlock, ErrorBlock, EmptyBlock, Pill, Field, statusTone } from '@/components/common';
import { useProfile, can } from '@/components/shell';
import { fmtDate, fmtDateTime, fmtMoney, fmtNum, fmtPct, weekdayOf, OCC_STATUS, OCC_KIND, SCHEDULE_STATUS } from '@/lib/format';

function EmployeeHome() {
  const profile = useProfile();
  const schedules = useListSchedules();
  const occ = useListOccurrences({ query: { queryKey: getListOccurrencesQueryKey() } });
  return (
    <>
      <PageHeader kicker="Meu painel" title={`Olá, ${profile.name.split(' ')[0]}`} description="Suas escalas publicadas e seus pedidos." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Escalas publicadas" actions={<Link href="/escalas" className="text-sm font-semibold text-primary">Ver todas</Link>}>
          {schedules.isLoading ? (
            <LoadingBlock rows={3} />
          ) : schedules.isError ? (
            <ErrorBlock error={schedules.error} onRetry={() => schedules.refetch()} />
          ) : !schedules.data?.length ? (
            <EmptyBlock title="Nenhuma escala publicada" text="Quando o gestor publicar sua escala, ela aparece aqui." icon={<CalendarRange className="h-5 w-5" />} />
          ) : (
            <ul className="divide-y divide-border">
              {schedules.data.slice(0, 6).map((s) => (
                <li key={s.id}>
                  <Link href={`/escalas/${s.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-primary" data-testid={`link-schedule-${s.id}`}>
                    <span>
                      <span className="block font-semibold">{s.title}</span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {fmtDate(s.startDate)} a {fmtDate(s.endDate)}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Meus pedidos" actions={<Link href="/ocorrencias" className="text-sm font-semibold text-primary">Novo pedido</Link>}>
          {occ.isLoading ? (
            <LoadingBlock rows={3} />
          ) : occ.isError ? (
            <ErrorBlock error={occ.error} onRetry={() => occ.refetch()} />
          ) : !occ.data?.length ? (
            <EmptyBlock title="Nenhum pedido enviado" text="Ausências e pedidos de troca de escala aparecem aqui." />
          ) : (
            <ul className="divide-y divide-border">
              {occ.data.slice(0, 6).map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 py-3">
                  <span>
                    <span className="block font-semibold">{OCC_KIND[o.kind] ?? o.kind}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {fmtDate(o.date)} · {o.shift || 'sem turno'}
                    </span>
                  </span>
                  <Pill tone={statusTone(o.status)}>{OCC_STATUS[o.status] ?? o.status}</Pill>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

export default function Painel() {
  const profile = useProfile();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const params = from || to ? { ...(from ? { from } : {}), ...(to ? { to } : {}) } : undefined;
  const isEmployee = profile.role === 'colaborador';
  const dash = useGetDashboard(params, { query: { queryKey: getGetDashboardQueryKey(params), enabled: !isEmployee } });

  if (isEmployee) return <EmployeeHome />;

  const showMoney = can.finance(profile.role);
  const d = dash.data;
  const maxSector = Math.max(1, ...(d?.sectors.map((s) => s.count) ?? [1]));

  return (
    <>
      <PageHeader
        kicker={profile.role === 'gestor' ? 'Painel do gestor' : 'Painel da loja'}
        title="Visão da operação"
        description={profile.role === 'gestor' ? 'Indicadores agregados de escala e cobertura.' : 'Equipe, cobertura, pedidos e custos do período.'}
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <Field label="De" htmlFor="dash-from">
              <Input id="dash-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 w-40" data-testid="input-dash-from" />
            </Field>
            <Field label="Até" htmlFor="dash-to">
              <Input id="dash-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 w-40" data-testid="input-dash-to" />
            </Field>
            {(from || to) && (
              <Button variant="ghost" size="sm" onClick={() => { setFrom(''); setTo(''); }}>
                Limpar
              </Button>
            )}
          </div>
        }
      />
      {dash.isLoading ? (
        <LoadingBlock rows={6} />
      ) : dash.isError || !d ? (
        <ErrorBlock error={dash.error} onRetry={() => dash.refetch()} />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Colaboradores" value={fmtNum(d.employeeCount)} sub={`${fmtNum(d.eligibleCount)} elegíveis à escala · ${fmtNum(d.ownerCount)} sócios`} />
            <Stat label="Escalados hoje" value={fmtNum(d.scheduledToday)} sub={`${fmtNum(d.scheduleCount)} escalas no total`} tone="accent" />
            <Stat label="Horas planejadas" value={`${fmtNum(d.plannedHours, 1)} h`} sub="no período" />
            <Stat label="Pedidos pendentes" value={fmtNum(d.pendingOccurrences)} sub="ausências e trocas" />
          </div>

          {showMoney && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Faturamento" value={<span className="text-xl">{fmtMoney(d.revenue)}</span>} />
              <Stat label="Custo de pessoal" value={<span className="text-xl">{fmtMoney(d.personnelCost)}</span>} />
              <Stat label="Custo / faturamento" value={<span className="text-xl">{fmtPct(d.costRatio)}</span>} />
              <Stat label="Meta de custo" value={<span className="text-xl">{fmtPct(d.costTarget)}</span>} sub={d.costTarget === null ? 'Defina em Configurações' : undefined} />
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <Panel title="Cobertura planejada × mínimo">
              {!d.coverage.length ? (
                <EmptyBlock title="Sem cobertura para comparar" text="Cadastre mínimos de cobertura e gere uma escala para ver a comparação." />
              ) : (
                <div className="max-h-[420px] overflow-auto">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-card">
                      <tr className="text-left font-mono text-[10.5px] uppercase tracking-wider text-muted-foreground">
                        <th className="py-2">Data</th>
                        <th>Setor</th>
                        <th>Faixa</th>
                        <th className="text-right">Planejado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.coverage.map((c, i) => {
                        const short = c.planned < c.minimum;
                        return (
                          <tr key={i} className="border-t border-border" data-testid={`row-coverage-${i}`}>
                            <td className="py-2 font-mono text-xs">
                              {weekdayOf(c.date)} {fmtDate(c.date)}
                            </td>
                            <td>{c.sector}</td>
                            <td className="font-mono text-xs">
                              {c.start}–{c.end}
                            </td>
                            <td className="text-right">
                              <span className={short ? 'font-bold text-destructive' : 'font-semibold'}>{c.planned}</span>
                              <span className="text-muted-foreground"> / {c.minimum}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
            <div className="space-y-5">
              <Panel title="Pessoas por setor">
                {!d.sectors.length ? (
                  <p className="text-sm text-muted-foreground">Nenhum setor com colaboradores.</p>
                ) : (
                  <ul className="space-y-2.5">
                    {d.sectors.map((s) => (
                      <li key={s.name}>
                        <div className="mb-1 flex justify-between text-sm">
                          <span>{s.name}</span>
                          <span className="font-mono text-xs">{s.count}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                          <div className="h-full origin-left rounded-full bg-primary transition-transform duration-700" style={{ transform: `scaleX(${s.count / maxSector})` }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
              {Object.keys(d.occurrenceCounts).length > 0 && (
                <Panel title="Pedidos por situação">
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(d.occurrenceCounts).map(([k, v]) => (
                      <span key={k} className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-sm">
                        <Pill tone={statusTone(k)}>{OCC_STATUS[k] ?? SCHEDULE_STATUS[k] ?? k}</Pill>
                        <b className="tabular-nums">{v}</b>
                      </span>
                    ))}
                  </div>
                </Panel>
              )}
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title={<span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-destructive" /> Alertas</span>}>
              {!d.alerts.length ? (
                <p className="text-sm text-muted-foreground">Nenhum alerta para o período.</p>
              ) : (
                <ul className="max-h-80 space-y-2 overflow-auto">
                  {d.alerts.map((a, i) => (
                    <li key={i} className="flex items-start gap-3 rounded-md border border-border p-2.5 text-sm">
                      <Pill tone={a.blocking ? 'bad' : 'warn'}>{a.blocking ? 'Bloqueia' : 'Aviso'}</Pill>
                      <span className="flex-1">
                        {a.message}
                        <span className="block font-mono text-[11px] text-muted-foreground">
                          {fmtDate(a.date)} · {a.code}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            {profile.role !== 'gestor' && (
              <Panel title="Atividade recente" actions={can.audit(profile.role) ? <Link href="/auditoria" className="text-sm font-semibold text-primary">Auditoria</Link> : undefined}>
                {!d.recentActivity.length ? (
                  <p className="text-sm text-muted-foreground">Sem atividade registrada.</p>
                ) : (
                  <ul className="max-h-80 space-y-1 overflow-auto">
                    {d.recentActivity.map((a) => (
                      <li key={a.id} className="flex justify-between gap-3 border-b border-dashed border-border py-2 text-sm last:border-0">
                        <span>
                          <b>{a.actor}</b> · {a.action} <span className="text-muted-foreground">{a.entity} #{a.recordId}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{fmtDateTime(a.createdAt)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            )}
          </div>
        </div>
      )}
    </>
  );
}
