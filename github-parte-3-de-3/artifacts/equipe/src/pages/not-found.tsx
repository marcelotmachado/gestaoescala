import { Link } from 'wouter';
import { Logo } from '@/components/logo';

export default function NotFound() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-background px-4 text-center">
      <Logo className="mb-8" />
      <p className="font-mono text-sm tracking-[0.3em] text-primary">ERRO 404</p>
      <h1 className="mt-2 text-4xl font-extrabold">Corredor não encontrado</h1>
      <p className="mt-2 max-w-sm text-muted-foreground">Esta página não existe ou mudou de lugar.</p>
      <Link href="/" className="mt-6 rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground" data-testid="link-back-home">
        Voltar ao início
      </Link>
    </div>
  );
}
