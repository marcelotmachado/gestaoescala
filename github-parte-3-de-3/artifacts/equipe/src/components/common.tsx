import type { ReactNode } from 'react';
import { AlertTriangle, RotateCw, Inbox } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { errMsg } from '@/lib/format';

export function PageHeader({
  kicker,
  title,
  description,
  actions,
}: {
  kicker: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="rise mb-6 flex flex-col gap-4 border-b border-dashed border-border pb-5 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <p className="mb-1 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-primary">{kicker}</p>
        <h1 className="text-3xl font-extrabold leading-tight md:text-[2.2rem]" data-testid="text-page-title">
          {title}
        </h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function LoadingBlock({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-12 w-full rounded-md" style={{ opacity: 1 - i * 0.12 }} />
      ))}
    </div>
  );
}

export function ErrorBlock({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-5">
      <div className="flex items-center gap-2 font-semibold text-destructive">
        <AlertTriangle className="h-4 w-4" /> Não foi possível carregar
      </div>
      <p className="text-sm text-muted-foreground">{errMsg(error)}</p>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry} data-testid="button-retry">
          <RotateCw className="mr-1.5 h-3.5 w-3.5" /> Tentar novamente
        </Button>
      )}
    </div>
  );
}

export function EmptyBlock({
  title,
  text,
  action,
  icon,
}: {
  title: string;
  text?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="stripes flex flex-col items-center justify-center rounded-lg border border-dashed border-border px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-card text-primary shadow-sm">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <p className="font-display text-lg font-bold">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Panel({
  title,
  children,
  className,
  actions,
}: {
  title?: ReactNode;
  children: ReactNode;
  className?: string;
  actions?: ReactNode;
}) {
  return (
    <section className={cn('rise rounded-xl border border-card-border bg-card p-4 shadow-sm md:p-5', className)}>
      {(title || actions) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-base font-bold">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={htmlFor} className="text-xs font-semibold text-foreground/80">
        {label}
      </Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

const TONES: Record<string, string> = {
  ok: 'bg-[hsl(150_38%_36%/0.12)] text-[hsl(150_45%_26%)] border-[hsl(150_38%_36%/0.3)]',
  warn: 'bg-accent/30 text-[hsl(36_80%_28%)] border-accent/60',
  bad: 'bg-destructive/10 text-destructive border-destructive/30',
  info: 'bg-primary/10 text-primary border-primary/25',
  mute: 'bg-muted text-muted-foreground border-border',
};

export function Pill({ tone = 'mute', children }: { tone?: keyof typeof TONES | string; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-medium uppercase tracking-wide',
        TONES[tone] ?? TONES.mute,
      )}
    >
      {children}
    </span>
  );
}

export function statusTone(s: string): string {
  if (['aprovada', 'publicada', 'published', 'ativo', 'active'].includes(s)) return 'ok';
  if (['recusada', 'revogado', 'revoked'].includes(s)) return 'bad';
  if (['em_analise', 'informacao_adicional', 'revisada', 'reviewed', 'pendente', 'pending', 'convidado', 'invited'].includes(s)) return 'warn';
  return 'info';
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'accent' }) {
  return (
    <div
      className={cn(
        'tag-edge rise rounded-lg border border-card-border bg-card py-3 pl-5 pr-4 shadow-sm',
        tone === 'accent' && 'bg-accent/20',
      )}
    >
      <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function NoAccess() {
  return (
    <EmptyBlock
      title="Área restrita"
      text="Seu perfil não tem permissão para esta seção. Se precisar de acesso, fale com o administrador da loja."
      icon={<AlertTriangle className="h-5 w-5" />}
    />
  );
}
