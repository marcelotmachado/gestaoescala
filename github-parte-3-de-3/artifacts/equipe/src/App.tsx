import type { ComponentType, ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Route, Switch, useLocation, Redirect, Router as WouterRouter } from 'wouter';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { AppShell } from '@/components/shell';
import Painel from '@/pages/painel';
import Colaboradores from '@/pages/colaboradores';
import Escalas from '@/pages/escalas';
import EscalaDetalhe from '@/pages/escala-detalhe';
import Ocorrencias from '@/pages/ocorrencias';
import Cadastros from '@/pages/cadastros';
import Regras from '@/pages/regras';
import Financeiro from '@/pages/financeiro';
import Acessos from '@/pages/acessos';
import Auditoria from '@/pages/auditoria';
import Configuracoes from '@/pages/configuracoes';
import Feriados from '@/pages/feriados';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, refetchOnWindowFocus: true, retry: 1 },
  },
});

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

function HomeRedirect() {
  return <Redirect to="/painel" />;
}

function protect(Page: ComponentType) {
  return function Wrapped() {
    return (
      <AppShell>
        <Page />
      </AppShell>
    );
  };
}

const P = {
  painel: protect(Painel),
  colaboradores: protect(Colaboradores),
  escalas: protect(Escalas),
  escala: protect(EscalaDetalhe),
  ocorrencias: protect(Ocorrencias),
  cadastros: protect(Cadastros),
  regras: protect(Regras),
  financeiro: protect(Financeiro),
  acessos: protect(Acessos),
  auditoria: protect(Auditoria),
  configuracoes: protect(Configuracoes),
  feriados: protect(Feriados),
};

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={HomeRedirect} />
        <Route path="/sign-in/*?" component={HomeRedirect} />
        <Route path="/sign-up/*?" component={HomeRedirect} />
        <Route path="/painel" component={P.painel} />
        <Route path="/colaboradores" component={P.colaboradores} />
        <Route path="/escalas" component={P.escalas} />
        <Route path="/escalas/:id" component={P.escala} />
        <Route path="/ocorrencias" component={P.ocorrencias} />
        <Route path="/cadastros" component={P.cadastros} />
        <Route path="/regras" component={P.regras} />
        <Route path="/financeiro" component={P.financeiro} />
        <Route path="/acessos" component={P.acessos} />
        <Route path="/auditoria" component={P.auditoria} />
        <Route path="/feriados" component={P.feriados} />
        <Route path="/configuracoes" component={P.configuracoes} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Router />
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </WouterRouter>
  );
}

export default App;
