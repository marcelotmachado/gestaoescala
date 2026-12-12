import { useEffect, useState } from 'react';
import { Lightbulb, X, ChevronRight } from 'lucide-react';

const KEY = 'equipe:dicas-escala';

/** Discreet floating hint: collapsed to a small bulb, opens one short tip at a time. */
export function ScheduleTips({ tips }: { tips: string[] }) {
  const [open, setOpen] = useState(() => localStorage.getItem(KEY) !== 'fechado');
  const [i, setI] = useState(0);
  useEffect(() => { if (i >= tips.length) setI(0); }, [tips.length, i]);
  if (!tips.length) return null;
  const toggle = (v: boolean) => { setOpen(v); localStorage.setItem(KEY, v ? 'aberto' : 'fechado'); };

  if (!open)
    return (
      <button
        onClick={() => toggle(true)}
        aria-label={`Mostrar dicas (${tips.length})`}
        className="fixed bottom-4 right-4 z-30 flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card/80 text-muted-foreground opacity-60 shadow-sm backdrop-blur transition hover:opacity-100 print:hidden"
        data-testid="button-tips-open"
      >
        <Lightbulb className="h-3.5 w-3.5" />
        <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-primary/70" />
      </button>
    );

  return (
    <div
      role="status"
      className="fixed bottom-4 right-4 z-30 flex max-w-[min(20rem,calc(100vw-2rem))] items-start gap-2 rounded-2xl rounded-br-sm border border-border bg-card/90 px-3 py-2 text-xs text-muted-foreground shadow-sm backdrop-blur print:hidden"
      data-testid="tips-bubble"
    >
      <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary/70" />
      <p className="leading-snug">{tips[i % tips.length]}</p>
      <div className="flex shrink-0 items-center">
        {tips.length > 1 && (
          <button onClick={() => setI((i + 1) % tips.length)} aria-label="Próxima dica" className="rounded p-0.5 hover:text-foreground" data-testid="button-tips-next">
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        )}
        <button onClick={() => toggle(false)} aria-label="Recolher dicas" className="rounded p-0.5 hover:text-foreground" data-testid="button-tips-close">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      {tips.length > 1 && <span className="absolute -top-2 right-3 rounded-full bg-card px-1.5 font-mono text-[10px]">{(i % tips.length) + 1}/{tips.length}</span>}
    </div>
  );
}
