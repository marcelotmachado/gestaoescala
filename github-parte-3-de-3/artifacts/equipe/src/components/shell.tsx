import { createContext, useContext, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { useGetMe, useGetNotifications, type Profile } from '@workspace/api-client-react';
import { ScheduleNotices } from '@/components/schedule-notices';
import {
  LayoutDashboard,
  Users,
  CalendarRange,
  MessageSquareText,
  Boxes,
  Scale,
  Wallet,
  KeyRound,
  ScrollText,
  Settings2,
  Menu,
  X,
  Hourglass,
  RotateCw,
  CalendarDays,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { ROLE_LABEL, errMsg, initials } from '@/lib/format';
import { Logo } from '@/components/logo';

type Role = Profile['role'];
const ProfileCtx = createContext<Profile | null>(null);

export function useProfile(): Profile {
  const p = useContext(ProfileCtx);
  if (!p) throw new Error('Perfil indisponível');
  return p;
}

export const can = {
  manageEmployees: (r: Role) => r === 'admin' || r === 'rh',
  editSchedules: (r: Role) => r === 'admin' || r === 'rh',
  publish: (r: Role) => r === 'admin' || r === 'gestor',
  processOccurrences: (r: Role) => r === 'admin' || r === 'rh' || r === 'gestor',
  occurrences: (r: Role) => r === 'admin' || r === 'rh' || r === 'gestor' || r === 'colaborador',
  config: (r: Role) => r === 'admin' || r === 'rh',
  finance: (r: Role) => r === 'admin' || r === 'rh',
  audit: (r: Role) => r === 'admin' || r === 'rh',
  admin: (r: Role) => r === 'admin',
  holidays: (r: Role) => r === 'admin' || r === 'rh' || r === 'gestor',
};

const NAV: { href: string; label: string; icon: typeof Users; show: (r: Role) => boolean; group: string }[] = [
  { href: '/painel', label: 'Painel', icon: LayoutDashboard, show: () => true, group: 'Operação' },
  { href: '/escalas', label: 'Escalas', icon: CalendarRange, show: () => true, group: 'Operação' },
  { href: '/feriados', label: 'Feriados', icon: CalendarDays, show: can.holidays, group: 'Operação' },
  { href: '/ocorrencias', label: 'Ocorrências', icon: MessageSquareText, show: can.occurrences, group: 'Operação' },
  { href: '/colaboradores', label: 'Colaboradores', icon: Users, show: can.manageEmployees, group: 'Pessoas' },
  { href: '/cadastros', label: 'Cadastros', icon: Boxes, show: can.config, group: 'Pessoas' },
  { href: '/regras', label: 'Regras', icon: Scale, show: can.config, group: 'Pessoas' },
  { href: '/financeiro', label: 'Financeiro', icon: Wallet, show: can.finance, group: 'Gestão' },
  { href: '/auditoria', label: 'Auditoria', icon: ScrollText, show: can.audit, group: 'Gestão' },
  { href: '/acessos', label: 'Acessos', icon: KeyRound, show: can.admin, group: 'Gestão' },
  { href: '/configuracoes', label: 'Configurações', icon: Settings2, show: can.admin, group: 'Gestão' },
];

function FullScreen({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <div className="rise w-full max-w-md rounded-2xl border border-card-border bg-card p-8 shadow-lg">{children}</div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const me = useGetMe({ query: { queryKey: ['/api/me'], staleTime: 30_000, retry: 1 } });
  const [location] = useLocation();
  const [open, setOpen] = useState(false);
  const manager = !!me.data && ['admin', 'rh', 'gestor'].includes(me.data.role);
  const notifications = useGetNotifications({ query: {
    queryKey: ['/api/notifications', me.data?.id],
    enabled: manager, refetchInterval: 30_000, staleTime: 0,
  } });

  if (me.isLoading) {
    return (
      <div className="flex min-h-[100dvh]">
        <div className="hidden w-64 bg-sidebar md:block" />
        <div className="flex-1 space-y-4 p-8">
          <Skeleton className="h-10 w-64" />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  if (me.isError || !me.data) {
    return (
      <FullScreen>
        <Logo className="mb-6" />
        <h1 className="text-2xl font-extrabold">Não conseguimos abrir seu perfil</h1>
        <p className="mt-2 text-sm text-muted-foreground">{errMsg(me.error)}</p>
        <div className="mt-6 flex gap-2">
          <Button onClick={() => me.refetch()} data-testid="button-retry-profile">
            <RotateCw className="mr-2 h-4 w-4" /> Tentar novamente
          </Button>
        </div>
      </FullScreen>
    );
  }

  const profile = me.data;

  if (profile.role === 'pendente' || !profile.active) {
    return (
      <FullScreen>
        <Logo className="mb-6" />
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-accent/40 text-accent-foreground">
          <Hourglass className="h-5 w-5" />
        </div>
        <h1 className="text-2xl font-extrabold" data-testid="text-pending">
          {profile.active ? 'Aguardando liberação' : 'Acesso desativado'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {profile.active
            ? 'Sua conta foi criada, mas o acesso ao Equipe é liberado apenas pelo administrador da loja. Nenhuma permissão é concedida automaticamente. Avise o administrador ou o RH com o e-mail usado no cadastro.'
            : 'Seu acesso foi revogado. Se acredita que isso é um engano, procure o administrador da loja.'}
        </p>
        <p className="mt-4 rounded-md bg-muted px-3 py-2 font-mono text-xs text-muted-foreground">
          {profile.name}
        </p>
        <div className="mt-6 flex gap-2">
          <Button variant="outline" onClick={() => me.refetch()} data-testid="button-check-again">
            <RotateCw className="mr-2 h-4 w-4" /> Verificar novamente
          </Button>
        </div>
      </FullScreen>
    );
  }

  const items = NAV.filter((n) => n.show(profile.role));
  const groups = Array.from(new Set(items.map((i) => i.group)));

  const nav = (
    <nav aria-label="Navegação principal" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {groups.map((g) => (
        <div key={g}>
          <p className="mb-1.5 px-3 font-mono text-[10px] uppercase tracking-[0.2em] text-sidebar-foreground/45">{g}</p>
          <ul className="space-y-0.5">
            {items
              .filter((i) => i.group === g)
              .map((i) => {
                const active = location === i.href || location.startsWith(i.href + '/');
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? 'page' : undefined}
                      data-testid={`link-nav-${i.href.slice(1)}`}
                      className={cn(
                        'group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-all',
                        active
                          ? 'bg-sidebar-primary text-sidebar-primary-foreground shadow-sm'
                          : 'text-sidebar-foreground/80 hover:translate-x-0.5 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                      )}
                    >
                      <i.icon className="h-4 w-4 shrink-0" />
                      {i.label}
                      {i.href === '/ocorrencias' && !!notifications.data?.unreadOccurrences && (
                        <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-extrabold text-white"
                          role="status" aria-label={`${notifications.data.unreadOccurrences} ocorrência(s) não lida(s)`}
                          title={`${notifications.data.unreadOccurrences} ocorrência(s) não lida(s)`} data-testid="badge-unread-occurrences">!</span>
                      )}
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const footer = (
    <div className="border-t border-sidebar-border p-3">
      <div className="flex items-center gap-3 rounded-md px-2 py-2">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sidebar-primary font-display text-sm font-bold text-sidebar-primary-foreground">
          {initials(profile.name || 'U')}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-sidebar-foreground" data-testid="text-user-name">
            {profile.name}
          </p>
          <p className="font-mono text-[10px] uppercase tracking-wider text-sidebar-foreground/55">
            {ROLE_LABEL[profile.role]}
            {['gestor', 'rh', 'admin'].includes(profile.role) ? ' · anexos da equipe' : ''}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <ProfileCtx.Provider value={profile}>
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-accent focus:px-3 focus:py-2">
        Pular para o conteúdo
      </a>
      <div className="flex min-h-[100dvh] bg-background">
        <aside className="sticky top-0 hidden h-[100dvh] w-64 shrink-0 flex-col bg-sidebar md:flex">
          <div className="px-5 pb-2 pt-5">
            <Logo inverted />
          </div>
          <div className="perf mx-3 opacity-20" />
          {nav}
          {footer}
        </aside>

        {open && (
          <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
            <div className="absolute inset-0 bg-foreground/40" onClick={() => setOpen(false)} />
            <aside className="animate-in slide-in-from-left absolute inset-y-0 left-0 flex w-72 flex-col bg-sidebar duration-200">
              <div className="flex items-center justify-between px-5 pt-5">
                <Logo inverted />
                <button onClick={() => setOpen(false)} aria-label="Fechar menu" className="text-sidebar-foreground">
                  <X className="h-5 w-5" />
                </button>
              </div>
              {nav}
              {footer}
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/90 px-4 py-3 backdrop-blur md:hidden">
            <Logo />
            <Button size="icon" variant="ghost" onClick={() => setOpen(true)} aria-label="Abrir menu" data-testid="button-menu">
              <Menu className="h-5 w-5" />
            </Button>
          </header>
          <main id="conteudo" className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 md:px-8 md:py-8">
            {manager && notifications.isError && <p role="alert" className="mb-3 text-sm text-destructive">Não foi possível atualizar os avisos. <button className="underline" onClick={() => notifications.refetch()}>Tentar novamente</button></p>}
            {manager && <ScheduleNotices alerts={notifications.data?.scheduleAlerts ?? []} />}
            {children}
          </main>
        </div>
      </div>
    </ProfileCtx.Provider>
  );
}
