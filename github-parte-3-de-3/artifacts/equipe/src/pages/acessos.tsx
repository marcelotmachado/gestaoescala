import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useListAccess,
  getListAccessQueryKey,
  useInviteAccess,
  useUpdateAccess,
  useListEmployees,
  getListEmployeesQueryKey,
  type AccessRecord,
  type AccessInputRole,
} from '@workspace/api-client-react';
import { UserPlus, KeyRound, Ban, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { PageHeader, NoAccess, LoadingBlock, ErrorBlock, EmptyBlock, Field, Pill, statusTone } from '@/components/common';
import { useProfile, can } from '@/components/shell';
import { useToast } from '@/hooks/use-toast';
import { ROLE_LABEL, errMsg, refresh } from '@/lib/format';

const ROLES: AccessInputRole[] = ['colaborador', 'rh', 'gestor', 'admin'];

export default function Acessos() {
  const profile = useProfile();
  const allowed = can.admin(profile.role);
  const list = useListAccess({ query: { queryKey: getListAccessQueryKey(), enabled: allowed } });
  const employees = useListEmployees({ query: { queryKey: getListEmployeesQueryKey(), enabled: allowed } });
  const invite = useInviteAccess();
  const update = useUpdateAccess();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ email: '', role: 'colaborador' as AccessInputRole, employeeId: '', sensitiveAccess: false });
  const [err, setErr] = useState('');
  const [revoke, setRevoke] = useState<AccessRecord | null>(null);

  if (!allowed) return <NoAccess />;

  const after = () => refresh(qc, '/api/access', '/api/audit', '/api/me');

  const submit = () => {
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return setErr('E-mail inválido.');
    if (form.role === 'colaborador' && !form.employeeId) return setErr('Vincule o colaborador ao cadastro correspondente.');
    invite.mutate(
      { data: { email: form.email.trim().toLowerCase(), role: form.role, employeeId: form.employeeId ? Number(form.employeeId) : null, sensitiveAccess: form.sensitiveAccess } },
      {
        onSuccess: async () => {
          await after();
          toast({ title: 'Convite registrado', description: 'A pessoa entra com este e-mail e recebe o perfil definido.' });
          setOpen(false);
        },
        onError: (e) => setErr(errMsg(e)),
      },
    );
  };

  const patch = (r: AccessRecord, data: Partial<{ role: AccessInputRole; active: boolean; sensitiveAccess: boolean }>, msg: string) =>
    update.mutate(
      { id: r.id, data: { role: r.role, active: r.active, sensitiveAccess: r.sensitiveAccess, ...data } },
      {
        onSuccess: async () => {
          await after();
          toast({ title: msg, description: r.email });
        },
        onError: (e) => toast({ title: 'Não foi possível atualizar', description: errMsg(e), variant: 'destructive' }),
      },
    );

  const empName = (id: number | null) => (id === null ? null : (employees.data?.find((e) => e.id === id)?.name ?? `#${id}`));

  return (
    <>
      <PageHeader
        kicker="Gestão"
        title="Acessos"
        description="Somente pessoas convidadas recebem perfil. Contas novas ficam pendentes até serem liberadas aqui."
        actions={
          <Button onClick={() => { setForm({ email: '', role: 'colaborador', employeeId: '', sensitiveAccess: false }); setErr(''); setOpen(true); }} data-testid="button-invite">
            <UserPlus className="mr-2 h-4 w-4" /> Convidar
          </Button>
        }
      />
      {list.isLoading ? (
        <LoadingBlock />
      ) : list.isError ? (
        <ErrorBlock error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data?.length ? (
        <EmptyBlock title="Nenhum acesso concedido" text="Convide RH, gestores e colaboradores pelo e-mail." icon={<KeyRound className="h-5 w-5" />} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-card-border bg-card">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="text-left font-mono text-[10.5px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-2.5">E-mail</th>
                <th>Perfil</th>
                <th>Colaborador vinculado</th>
                <th>Anexos de ocorrências</th>
                <th>Situação</th>
                <th className="px-4" />
              </tr>
            </thead>
            <tbody>
              {list.data.map((r) => (
                <tr key={r.id} className={r.active ? 'border-t border-border' : 'border-t border-border opacity-60'} data-testid={`row-access-${r.id}`}>
                  <td className="px-4 py-2.5 font-medium">{r.email}</td>
                  <td>
                    <select
                      aria-label={`Perfil de ${r.email}`}
                      value={r.role}
                      disabled={update.isPending}
                      onChange={(e) => patch(r, { role: e.target.value as AccessInputRole }, 'Perfil alterado')}
                      className="h-8 rounded-md border border-input bg-card px-2 text-sm"
                      data-testid={`select-role-${r.id}`}
                    >
                      {ROLES.map((x) => (
                        <option key={x} value={x}>
                          {ROLE_LABEL[x]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>{empName(r.employeeId) ?? <span className="text-muted-foreground">—</span>}</td>
                  <td>
                    <span className="text-xs text-muted-foreground">
                      {!r.active ? 'Acesso desativado' : ['gestor', 'rh', 'admin'].includes(r.role) ? 'Toda a equipe' : 'Somente os próprios'}
                    </span>
                  </td>
                  <td>
                    <Pill tone={r.active ? statusTone(r.status) : 'bad'}>{r.active ? r.status : 'revogado'}</Pill>
                  </td>
                  <td className="px-4 text-right">
                    {r.active ? (
                      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setRevoke(r)} data-testid={`button-revoke-${r.id}`}>
                        <Ban className="mr-1.5 h-3.5 w-3.5" /> Revogar
                      </Button>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => patch(r, { active: true }, 'Acesso reativado')} data-testid={`button-reactivate-${r.id}`}>
                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reativar
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Convidar pessoa</DialogTitle>
            <DialogDescription>Ao entrar com este e-mail, a pessoa recebe o perfil abaixo.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <Field label="E-mail" htmlFor="inv-email">
              <Input id="inv-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="input-invite-email" />
            </Field>
            <Field label="Perfil" htmlFor="inv-role">
              <select id="inv-role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as AccessInputRole })} className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm" data-testid="select-invite-role">
                {ROLES.map((x) => (
                  <option key={x} value={x}>
                    {ROLE_LABEL[x]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Colaborador vinculado" htmlFor="inv-emp" hint="Obrigatório para perfil colaborador">
              <select id="inv-emp" value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })} className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm" data-testid="select-invite-employee">
                <option value="">Nenhum</option>
                {(employees.data ?? []).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </Field>
            <p className="rounded-md border border-border px-3 py-2 text-xs text-muted-foreground">
              Gestores, RH e administradores podem abrir os anexos de ocorrências da equipe. Colaboradores acessam somente os próprios.
            </p>
            {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={invite.isPending} data-testid="button-send-invite">
                {invite.isPending ? 'Enviando…' : 'Convidar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!revoke} onOpenChange={(o) => !o && setRevoke(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revogar acesso?</AlertDialogTitle>
            <AlertDialogDescription>{revoke?.email} perde o acesso imediatamente. Você pode reativar depois.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (revoke) patch(revoke, { active: false }, 'Acesso revogado');
                setRevoke(null);
              }}
              data-testid="button-confirm-revoke"
            >
              Revogar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
