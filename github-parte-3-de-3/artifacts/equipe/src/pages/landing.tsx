import { useState } from 'react';
import { Link } from 'wouter';
import { ArrowRight, Eye, Lock, ShieldCheck, CalendarRange, MessageSquareText, Scale, Users } from 'lucide-react';
import { Logo } from '@/components/logo';
import { cn } from '@/lib/utils';
import { WEEKDAYS_SHORT } from '@/lib/format';

/* Demonstração fictícia: nenhum dado real, nenhum nome de colaborador. */
const DEMO_ROWS = [
  { who: 'Operador(a) de caixa · A', sector: 'Frente de caixa', cells: ['07:00–15:20', '07:00–15:20', 'Folga', '07:00–15:20', '07:00–15:20', '07:00–15:20', 'Folga'] },
  { who: 'Operador(a) de caixa · B', sector: 'Frente de caixa', cells: ['Folga', '13:40–22:00', '13:40–22:00', '13:40–22:00', 'Folga', '13:40–22:00', '13:40–22:00'] },
  { who: 'Padeiro(a) · A', sector: 'Padaria', cells: ['05:00–13:20', '05:00–13:20', '05:00–13:20', 'Folga', '05:00–13:20', 'Folga', '05:00–13:20'] },
  { who: 'Açougueiro(a) · A', sector: 'Açougue', cells: ['08:00–16:20', 'Folga', '08:00–16:20', '08:00–16:20', '08:00–16:20', '08:00–16:20', 'Folga'] },
  { who: 'Repositor(a) · A', sector: 'Hortifrúti', cells: ['06:00–14:20', '06:00–14:20', 'Folga', 'Folga', '06:00–14:20', '06:00–14:20', '06:00–14:20'] },
];

const DEMO_TABS = ['Escala', 'Cobertura', 'Ocorrência'] as const;

function Demo() {
  const [tab, setTab] = useState<(typeof DEMO_TABS)[number]>('Escala');
  return (
    <div className="overflow-hidden rounded-2xl border-2 border-dashed border-primary/40 bg-card shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-accent/25 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Eye className="h-4 w-4 text-primary" />
          Demonstração fictícia · somente leitura
        </div>
        <div role="tablist" aria-label="Visões da demonstração" className="flex gap-1 rounded-lg bg-card p-1">
          {DEMO_TABS.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              data-testid={`tab-demo-${t}`}
              className={cn(
                'rounded-md px-3 py-1 text-xs font-semibold transition-colors',
                tab === t ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted',
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="p-4">
        {tab === 'Escala' && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-xs">
              <caption className="sr-only">Escala semanal fictícia</caption>
              <thead>
                <tr className="text-left font-mono uppercase tracking-wider text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Função fictícia</th>
                  {WEEKDAYS_SHORT.map((d) => (
                    <th key={d} className="px-1 py-2 text-center font-medium">
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DEMO_ROWS.map((r) => (
                  <tr key={r.who} className="border-t border-border">
                    <td className="py-2 pr-3">
                      <p className="font-semibold">{r.who}</p>
                      <p className="text-[10px] text-muted-foreground">{r.sector}</p>
                    </td>
                    {r.cells.map((c, i) => (
                      <td key={i} className="px-1 py-1.5">
                        <div
                          className={cn(
                            'rounded px-1 py-1.5 text-center font-mono text-[10.5px]',
                            c === 'Folga' ? 'stripes border border-dashed border-border text-muted-foreground' : 'bg-primary/10 text-primary',
                          )}
                        >
                          {c}
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {tab === 'Cobertura' && (
          <div className="space-y-2">
            {[
              ['Frente de caixa', 'Sáb', '17:00–21:00', 4, 5],
              ['Padaria', 'Dom', '06:00–10:00', 2, 2],
              ['Açougue', 'Sex', '16:00–20:00', 3, 2],
            ].map(([s, d, h, planned, min]) => (
              <div key={String(s)} className="flex items-center gap-3 rounded-lg border border-border p-3 text-sm">
                <div className="w-36 font-semibold">{s}</div>
                <div className="w-24 font-mono text-xs text-muted-foreground">
                  {d} {h}
                </div>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn('h-full rounded-full', Number(planned) < Number(min) ? 'bg-destructive' : 'bg-primary')}
                    style={{ width: `${Math.min(100, (Number(planned) / Number(min)) * 70)}%` }}
                  />
                </div>
                <div className="w-28 text-right font-mono text-xs">
                  {planned} de {min} mín.
                </div>
              </div>
            ))}
            <p className="pt-1 text-xs text-muted-foreground">Mínimos ilustrativos. Na loja real, cada mínimo é cadastrado pelo RH.</p>
          </div>
        )}
        {tab === 'Ocorrência' && (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-border p-4 text-sm">
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Pedido fictício</p>
              <p className="mt-1 font-semibold">Alteração de escala · turno da tarde</p>
              <p className="mt-2 text-muted-foreground">Troca de turno solicitada com antecedência para compromisso pessoal.</p>
              <span className="mt-3 inline-block rounded-full bg-accent/40 px-2 py-0.5 font-mono text-[10px] uppercase">Em análise</span>
            </div>
            <div className="rounded-lg border border-border p-4 text-sm">
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Histórico</p>
              <ol className="mt-2 space-y-2 border-l-2 border-primary/30 pl-3 text-xs">
                <li>Enviada pelo colaborador</li>
                <li>RH marcou como em análise</li>
                <li className="text-muted-foreground">Aguardando resposta</li>
              </ol>
            </div>
          </div>
        )}
      </div>
      <div className="flex items-center gap-2 border-t border-border bg-muted/50 px-4 py-2.5 text-[11px] text-muted-foreground">
        <Lock className="h-3 w-3" /> Nada aqui é salvo. Dados reais só aparecem depois do login, conforme seu perfil.
      </div>
    </div>
  );
}

const ROLES = [
  { icon: Users, role: 'Colaborador', text: 'Vê o próprio perfil, as escalas publicadas e envia ausências ou pedidos de troca.' },
  { icon: MessageSquareText, role: 'RH', text: 'Mantém cadastros, monta escalas, processa ocorrências e acompanha custos.' },
  { icon: CalendarRange, role: 'Gestor', text: 'Publica escalas e acompanha a cobertura agregada, sem acesso a relatos pessoais.' },
  { icon: ShieldCheck, role: 'Administrador', text: 'Libera acessos, define a política de documentos e audita cada alteração.' },
];

export default function Landing() {
  return (
    <div className="min-h-[100dvh] bg-background">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 md:px-8">
          <Logo />
          <nav className="flex items-center gap-2">
            <a href="#demo" className="hidden rounded-md px-3 py-2 text-sm font-medium hover:bg-muted sm:block">
              Demonstração
            </a>
            <Link href="/sign-in" className="rounded-md px-3 py-2 text-sm font-semibold hover:bg-muted" data-testid="link-sign-in">
              Entrar
            </Link>
            <Link
              href="/sign-up"
              className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-transform hover:-translate-y-0.5"
              data-testid="link-sign-up"
            >
              Criar conta
            </Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-14 md:grid-cols-[1.15fr_1fr] md:px-8 md:pt-20">
        <div>
          <p className="rise font-mono text-xs uppercase tracking-[0.22em] text-primary">RH e escalas de supermercado</p>
          <h1 className="rise rise-1 mt-4 text-5xl font-extrabold leading-[0.95] md:text-7xl">
            Quem abre o caixa no domingo?
            <span className="mt-2 block w-fit bg-accent px-2 text-accent-foreground">Está na escala.</span>
          </h1>
          <p className="rise rise-2 mt-6 max-w-lg text-lg text-muted-foreground">
            O Equipe organiza escalas fixas e rotativas, cobertura por setor, ausências e regras da convenção da loja — com cada perfil
            vendo só o que precisa ver.
          </p>
          <div className="rise rise-3 mt-8 flex flex-wrap gap-3">
            <Link
              href="/sign-in"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground shadow-md transition-transform hover:-translate-y-0.5"
              data-testid="link-hero-sign-in"
            >
              Entrar na loja <ArrowRight className="h-4 w-4" />
            </Link>
            <a href="#demo" className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-5 py-3 font-semibold hover:bg-muted">
              Ver demonstração
            </a>
          </div>
        </div>
        <div className="rise rise-4 relative" aria-hidden="true">
          <div className="absolute -right-2 -top-3 rotate-3 rounded-md bg-accent px-3 py-1 font-mono text-xs font-bold text-accent-foreground shadow">
            SEMANA 32
          </div>
          <div className="rounded-2xl bg-sidebar p-5 text-sidebar-foreground shadow-2xl">
            <div className="mb-4 flex items-end justify-between">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-sidebar-foreground/60">Cobertura · Frente de caixa</p>
                <p className="font-display text-3xl font-extrabold">Sáb 17h–21h</p>
              </div>
              <p className="font-mono text-sm text-sidebar-primary">ilustrativo</p>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: 35 }).map((_, i) => (
                <div
                  key={i}
                  className={cn(
                    'h-9 rounded',
                    i % 7 === 6 || i % 11 === 0 ? 'bg-sidebar-primary' : i % 4 === 0 ? 'border border-dashed border-sidebar-foreground/25' : 'bg-sidebar-accent',
                  )}
                />
              ))}
            </div>
            <div className="perf mt-5 opacity-30" />
            <div className="mt-3 flex justify-between font-mono text-[11px] text-sidebar-foreground/70">
              <span>Dom</span>
              <span>Seg</span>
              <span>Ter</span>
              <span>Qua</span>
              <span>Qui</span>
              <span>Sex</span>
              <span>Sáb</span>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-border bg-card">
        <div className="mx-auto grid max-w-6xl gap-px bg-border md:grid-cols-4">
          {ROLES.map((r) => (
            <div key={r.role} className="bg-card p-6">
              <r.icon className="h-5 w-5 text-primary" />
              <p className="mt-3 font-display text-lg font-bold">{r.role}</p>
              <p className="mt-1 text-sm text-muted-foreground">{r.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 md:px-8">
        <div className="grid gap-10 md:grid-cols-[1fr_2fr]">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">Como funciona</p>
            <h2 className="mt-2 text-3xl font-extrabold">Da regra à escala publicada</h2>
          </div>
          <ol className="grid gap-4 sm:grid-cols-2">
            {[
              ['01', 'Cadastre a loja', 'Setores, funções, turnos e mínimos de cobertura. Nada é presumido: campo vazio fica como não cadastrado.'],
              ['02', 'Registre as regras', 'Jornada, intervalos e folgas da convenção, versionadas com fonte e responsável.'],
              ['03', 'Gere e revise', 'Modelo fixo ou rotativo com duas folgas semanais. O RH ajusta dia a dia.'],
              ['04', 'Publique com consciência', 'Alertas aparecem antes. Publicar com alerta exige confirmação e justificativa.'],
            ].map(([n, t, d]) => (
              <li key={n} className="tag-edge rounded-lg border border-border bg-card p-5 pl-6">
                <p className="font-mono text-xs text-muted-foreground">{n}</p>
                <p className="mt-1 font-display text-lg font-bold">{t}</p>
                <p className="mt-1 text-sm text-muted-foreground">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="demo" className="scroll-mt-20 bg-secondary/60 py-16">
        <div className="mx-auto max-w-6xl px-4 md:px-8">
          <div className="mb-6 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">Demonstração</p>
              <h2 className="mt-2 text-3xl font-extrabold">Uma semana de loja, sem dados reais</h2>
            </div>
            <p className="max-w-sm text-sm text-muted-foreground">
              Funções e horários representativos e fictícios. Nenhum colaborador real aparece fora da área autenticada.
            </p>
          </div>
          <Demo />
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-4 py-16 md:grid-cols-3 md:px-8">
        <div className="rounded-xl border border-border bg-card p-6">
          <Lock className="h-5 w-5 text-primary" />
          <p className="mt-3 font-bold">Documentos protegidos</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Anexos só para o próprio colaborador e pessoas autorizadas. Envio desativado até a loja definir a política de retenção.
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-6">
          <Scale className="h-5 w-5 text-primary" />
          <p className="mt-3 font-bold">Regras com responsável</p>
          <p className="mt-1 text-sm text-muted-foreground">
            O sistema aponta inconsistências com base nas regras cadastradas; não substitui orientação jurídica nem garante conformidade.
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-6">
          <ShieldCheck className="h-5 w-5 text-primary" />
          <p className="mt-3 font-bold">Tudo auditado</p>
          <p className="mt-1 text-sm text-muted-foreground">Cada publicação, convite e alteração fica registrada com autor e data.</p>
        </div>
      </section>

      <section className="bg-sidebar py-14 text-sidebar-foreground">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 md:flex-row md:items-center md:px-8">
          <p className="font-display text-3xl font-extrabold md:text-4xl">Faz parte da equipe? Entre com seu e-mail.</p>
          <Link
            href="/sign-in"
            className="inline-flex items-center gap-2 rounded-lg bg-sidebar-primary px-5 py-3 font-semibold text-sidebar-primary-foreground transition-transform hover:-translate-y-0.5"
            data-testid="link-footer-sign-in"
          >
            Entrar <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
      <footer className="px-4 py-6 text-center text-xs text-muted-foreground">Equipe · gestão de escalas e RH para supermercados</footer>
    </div>
  );
}
