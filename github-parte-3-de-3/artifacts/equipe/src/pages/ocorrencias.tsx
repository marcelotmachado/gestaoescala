import { useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useListOccurrences,
  getListOccurrencesQueryKey,
  useCreateOccurrence,
  useUpdateOccurrence,
  useMarkOccurrenceRead,
  useGetNotifications,
  useListAttachments,
  getListAttachmentsQueryKey,
  useRequestAttachment,
  useConfirmAttachment,
  useDeleteAttachment,
  downloadAttachment,
  type Occurrence,
  type OccurrenceInputKind,
  type OccurrenceUpdateStatus,
} from '@workspace/api-client-react';
import { Plus, Info, Paperclip, Download, Trash2, Upload, Lock, MessageSquareText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { PageHeader, LoadingBlock, ErrorBlock, EmptyBlock, Field, Pill, NoAccess, statusTone } from '@/components/common';
import { useProfile, can } from '@/components/shell';
import { useConfigList } from '@/hooks/use-config';
import { useToast } from '@/hooks/use-toast';
import { fmtDate, fmtDateTime, errMsg, refresh, OCC_KIND, OCC_STATUS } from '@/lib/format';
import { cn } from '@/lib/utils';


function Attachments({ occ, uploadsEnabled }: { occ: Occurrence; uploadsEnabled: boolean }) {
  const profile = useProfile();
  const qc = useQueryClient();
  const { toast } = useToast();
  const list = useListAttachments(occ.id, { query: { queryKey: getListAttachmentsQueryKey(occ.id), refetchInterval: 30_000 } });
  const req = useRequestAttachment();
  const confirm = useConfirmAttachment();
  const del = useDeleteAttachment();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState<number | null>(null);
  const download = async (id: number, name: string) => {
    setDownloading(id);
    try {
      // Use the same authenticated request client as the other API calls.
      // A plain link cannot supply the session bearer token.
      const blob = await downloadAttachment(id, { responseType: 'blob' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = name; document.body.appendChild(link);
      link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      toast({ title: 'Não foi possível abrir o anexo', description: errMsg(e), variant: 'destructive' });
    } finally { setDownloading(null); }
  };

  const upload = async (file: File) => {
    if (file.size > 5242880) {
      toast({ title: 'Arquivo maior que 5 MB', variant: 'destructive' });
      return;
    }
    setBusy(true);
    try {
      const ticket = await req.mutateAsync({ id: occ.id, data: { name: file.name, contentType: file.type || 'application/octet-stream', size: file.size } });
      const put = await fetch(ticket.uploadURL, { method: 'PUT', body: file, headers: { 'Content-Type': file.type || 'application/octet-stream' } });
      if (!put.ok) throw new Error('Falha no envio do arquivo.');
      await confirm.mutateAsync({ id: ticket.id });
      await refresh(qc, `/api/occurrences`, '/api/audit');
      toast({ title: 'Documento anexado', description: file.name });
    } catch (e) {
      toast({ title: 'Não foi possível anexar', description: errMsg(e), variant: 'destructive' });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-2 text-sm font-bold">
          <Paperclip className="h-4 w-4" /> Documentos
        </p>
        {uploadsEnabled && (
          <>
            <input ref={fileRef} type="file" className="sr-only" id={`file-${occ.id}`} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} data-testid="input-attachment-file" />
            <Button size="sm" variant="outline" disabled={busy} onClick={() => fileRef.current?.click()} data-testid="button-upload">
              <Upload className="mr-1.5 h-3.5 w-3.5" /> {busy ? 'Enviando…' : 'Anexar'}
            </Button>
          </>
        )}
      </div>
      {!uploadsEnabled && occ.employeeId === profile.employeeId && (
        <p className="flex items-start gap-2 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Envio de documentos desativado até a loja definir a política de retenção. Não é necessário enviar diagnóstico.
        </p>
      )}
      {list.isLoading ? (
        <LoadingBlock rows={1} />
      ) : list.isError ? (
        <ErrorBlock error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data?.length ? (
        <p className="text-xs text-muted-foreground">Nenhum documento.</p>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border">
          {list.data.map((a) => (
            <li key={a.id} className="flex items-center gap-2 px-3 py-2 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{a.name}</span>
                <span className="font-mono text-[10.5px] text-muted-foreground">
                  {a.status} · expira {fmtDate(a.expiresAt)}
                </span>
              </span>
              <button
                onClick={() => download(a.id, a.name)}
                disabled={a.status !== 'disponivel' || downloading === a.id}
                className="rounded p-1.5 hover:bg-muted"
                aria-label={`Baixar ${a.name}`}
                data-testid={`link-download-${a.id}`}
              >
                <Download className="h-4 w-4" />
              </button>
              {(occ.employeeId === profile.employeeId || ['rh', 'admin'].includes(profile.role)) && <button
                className="rounded p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                aria-label={`Excluir ${a.name}`}
                data-testid={`button-delete-attachment-${a.id}`}
                onClick={() =>
                  del.mutate(
                    { id: a.id },
                    {
                      onSuccess: () => {
                        refresh(qc, '/api/occurrences', '/api/audit');
                        toast({ title: 'Documento excluído' });
                      },
                      onError: (e) => toast({ title: 'Falha ao excluir', description: errMsg(e), variant: 'destructive' }),
                    },
                  )
                }
              >
                <Trash2 className="h-4 w-4" />
              </button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function HistoryList({ items }: { items: Record<string, unknown>[] }) {
  if (!items.length) return <p className="text-xs text-muted-foreground">Sem movimentações.</p>;
  return (
    <ol className="space-y-2 border-l-2 border-primary/25 pl-3 text-xs">
      {items.map((h, i) => {
        const st = typeof h.status === 'string' ? (OCC_STATUS[h.status] ?? h.status) : null;
        const at = typeof h.at === 'string' ? h.at : typeof h.createdAt === 'string' ? h.createdAt : null;
        return (
          <li key={i}>
            {st && <b>{st}</b>} {typeof h.actor === 'string' && <span className="text-muted-foreground">por {h.actor}</span>}
            {at && <span className="block font-mono text-[10.5px] text-muted-foreground">{fmtDateTime(at)}</span>}
            {typeof h.response === 'string' && h.response && <span className="block">{h.response}</span>}
          </li>
        );
      })}
    </ol>
  );
}

export default function Ocorrencias() {
  const profile = useProfile();
  const allowed = can.occurrences(profile.role);
  const processor = can.processOccurrences(profile.role);
  const isOwnerView = profile.role === 'colaborador';
  const list = useListOccurrences({ query: { queryKey: getListOccurrencesQueryKey(), enabled: allowed, refetchInterval: 30_000 } });
  const company = useConfigList('company', allowed);
  const uploadsEnabled = company.data?.[0]?.data?.uploadsEnabled === true;
  const qc = useQueryClient();
  const { toast } = useToast();
  const create = useCreateOccurrence();
  const update = useUpdateOccurrence();
  const read = useMarkOccurrenceRead();
  const notifications = useGetNotifications({ query: {
    queryKey: ['/api/notifications', profile.id],
    enabled: processor, refetchInterval: 30_000, staleTime: 0,
  } });

  const [filter, setFilter] = useState<string>('abertas');
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({ date: '', shift: '', kind: 'ausencia' as OccurrenceInputKind, justification: '' });
  const [formErr, setFormErr] = useState('');
  const [selected, setSelected] = useState<Occurrence | null>(null);
  const [proc, setProc] = useState<{ status: OccurrenceUpdateStatus; response: string }>({ status: 'em_analise', response: '' });

  const rows = useMemo(() => {
    const all = list.data ?? [];
    if (filter === 'todas') return all;
    if (filter === 'abertas') return all.filter((o) => !['aprovada', 'recusada'].includes(o.status));
    return all.filter((o) => o.status === filter);
  }, [list.data, filter]);

  if (!allowed) return <NoAccess />;

  const current = selected ? (list.data?.find((o) => o.id === selected.id) ?? selected) : null;
  const canSeeDocs = current ? current.employeeId === profile.employeeId || processor : false;

  const submitNew = () => {
    if (!form.date) return setFormErr('Informe a data.');
    if (form.justification.trim().length < 3) return setFormErr('Descreva o pedido em poucas palavras.');
    create.mutate(
      { data: { ...form, justification: form.justification.trim() } },
      {
        onSuccess: async () => {
          await refresh(qc, '/api/occurrences', '/api/dashboard', '/api/audit');
          toast({ title: 'Pedido enviado', description: 'O RH vai analisar e responder por aqui.' });
          setNewOpen(false);
          setForm({ date: '', shift: '', kind: 'ausencia', justification: '' });
        },
        onError: (e) => setFormErr(errMsg(e)),
      },
    );
  };

  const submitProc = () => {
    if (!current) return;
    update.mutate(
      { id: current.id, data: proc },
      {
        onSuccess: async () => {
          await refresh(qc, '/api/occurrences', '/api/dashboard', '/api/audit');
          toast({ title: 'Pedido atualizado', description: OCC_STATUS[proc.status] });
        },
        onError: (e) => toast({ title: 'Não foi possível atualizar', description: errMsg(e), variant: 'destructive' }),
      },
    );
  };

  return (
    <>
      <PageHeader
        kicker="Operação"
        title={isOwnerView ? 'Meus pedidos' : 'Ocorrências'}
        description={isOwnerView ? 'Ausências e pedidos de alteração de escala.' : 'Pedidos de ausência e troca de escala da equipe.'}
        actions={
          profile.employeeId !== null && (
            <Button onClick={() => { setFormErr(''); setNewOpen(true); }} data-testid="button-new-occurrence">
              <Plus className="mr-2 h-4 w-4" /> Novo pedido
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por situação">
        {['abertas', 'todas', 'enviada', 'em_analise', 'informacao_adicional', 'aprovada', 'recusada'].map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={cn('rounded-full border px-3 py-1 text-xs font-semibold transition-colors', filter === f ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:bg-muted')}
            data-testid={`filter-${f}`}
          >
            {f === 'abertas' ? 'Abertas' : f === 'todas' ? 'Todas' : OCC_STATUS[f]}
          </button>
        ))}
      </div>

      {list.isLoading ? (
        <LoadingBlock />
      ) : list.isError ? (
        <ErrorBlock error={list.error} onRetry={() => list.refetch()} />
      ) : !rows.length ? (
        <EmptyBlock title="Nada por aqui" text={list.data?.length ? 'Nenhum pedido nesta situação.' : 'Nenhum pedido registrado ainda.'} icon={<MessageSquareText className="h-5 w-5" />} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-card-border bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="text-left font-mono text-[10.5px] uppercase tracking-wider text-muted-foreground">
                {!isOwnerView && <th className="px-4 py-2.5">Colaborador</th>}
                <th className={isOwnerView ? 'px-4 py-2.5' : ''}>Tipo</th>
                <th>Data · turno</th>
                <th>Enviado em</th>
                <th>Situação</th>
                <th className="px-4" />
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id} className="cursor-pointer border-t border-border hover:bg-muted/50" onClick={() => {
                  setSelected(o); setProc({ status: (o.status as OccurrenceUpdateStatus) ?? 'em_analise', response: o.response ?? '' });
                  if (processor) read.mutate({ id: o.id }, {
                    onSuccess: () => refresh(qc, '/api/notifications'),
                    onError: (e) => toast({ title: 'Não foi possível registrar a leitura', description: errMsg(e), variant: 'destructive' }),
                  });
                }} data-testid={`row-occurrence-${o.id}`}>
                  {!isOwnerView && <td className="px-4 py-2.5 font-semibold">{o.employeeName}</td>}
                  <td className={isOwnerView ? 'px-4 py-2.5' : ''}>{OCC_KIND[o.kind] ?? o.kind}</td>
                  <td className="font-mono text-xs">
                    {fmtDate(o.date)} · {o.shift || '—'}
                  </td>
                  <td className="font-mono text-xs text-muted-foreground">{fmtDateTime(o.createdAt)}</td>
                  <td>
                    <Pill tone={statusTone(o.status)}>{OCC_STATUS[o.status] ?? o.status}</Pill>
                  </td>
                  <td className="px-4 text-right text-xs font-semibold text-primary">
                    {notifications.data?.unreadOccurrenceIds?.includes(o.id) && <Pill tone="bad">Não lida</Pill>}
                    <span className="ml-2">Abrir</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Sheet open={!!current} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {current && (
            <>
              <SheetHeader>
                <SheetTitle className="font-display text-2xl">{OCC_KIND[current.kind] ?? current.kind}</SheetTitle>
                <SheetDescription>
                  {current.employeeName} · {fmtDate(current.date)} · {current.shift || 'sem turno'}
                </SheetDescription>
              </SheetHeader>
              <div className="mt-5 space-y-5">
                <Pill tone={statusTone(current.status)}>{OCC_STATUS[current.status] ?? current.status}</Pill>
                <div>
                  <p className="mb-1 text-xs font-semibold text-muted-foreground">Relato</p>
                  <p className="whitespace-pre-wrap rounded-md bg-muted/60 p-3 text-sm">{current.justification}</p>
                </div>
                {current.response && (
                  <div>
                    <p className="mb-1 text-xs font-semibold text-muted-foreground">Resposta do RH</p>
                    <p className="whitespace-pre-wrap rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">{current.response}</p>
                  </div>
                )}
                {processor && (
                  <div className="space-y-3 rounded-lg border border-border p-4">
                    <p className="text-sm font-bold">Processar pedido</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(['em_analise', 'informacao_adicional', 'aprovada', 'recusada'] as const).map((st) => (
                        <button
                          key={st}
                          onClick={() => setProc({ ...proc, status: st })}
                          aria-pressed={proc.status === st}
                          className={cn('rounded-md border px-2.5 py-1.5 text-xs font-semibold', proc.status === st ? 'border-primary bg-primary text-primary-foreground' : 'border-border')}
                          data-testid={`button-status-${st}`}
                        >
                          {OCC_STATUS[st]}
                        </button>
                      ))}
                    </div>
                    <Field label="Resposta ao colaborador" htmlFor="proc-resp">
                      <Textarea id="proc-resp" maxLength={2000} rows={3} value={proc.response} onChange={(e) => setProc({ ...proc, response: e.target.value })} data-testid="input-occurrence-response" />
                    </Field>
                    <Button onClick={submitProc} disabled={update.isPending} data-testid="button-save-occurrence">
                      {update.isPending ? 'Salvando…' : 'Salvar'}
                    </Button>
                  </div>
                )}
                {canSeeDocs ? <Attachments occ={current} uploadsEnabled={uploadsEnabled && current.employeeId === profile.employeeId} /> : (
                  <p className="rounded-md border bg-muted p-3 text-sm" role="status">
                    Os anexos desta ocorrência exigem autorização para documentos sensíveis. Solicite a liberação a um administrador.
                  </p>
                )}
                <div>
                  <p className="mb-2 text-sm font-bold">Histórico</p>
                  <HistoryList items={current.history} />
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Novo pedido</DialogTitle>
            <DialogDescription>O RH responde por aqui. Você acompanha o andamento no histórico.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 rounded-md border border-accent bg-accent/15 p-3 text-xs leading-relaxed">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>
              Não é necessário informar diagnóstico ou detalhes de saúde. Para ausências no mesmo dia, avise também pelos canais de comunicação da loja
              (liderança imediata).
            </span>
          </div>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              submitNew();
            }}
          >
            <Field label="Tipo" className="sm:col-span-2">
              <div className="grid grid-cols-2 gap-2">
                {(['ausencia', 'alteracao_escala'] as const).map((k) => (
                  <button type="button" key={k} onClick={() => setForm({ ...form, kind: k })} aria-pressed={form.kind === k} className={cn('rounded-md border px-3 py-2 text-sm font-semibold', form.kind === k ? 'border-primary bg-primary/10 text-primary' : 'border-border')} data-testid={`button-kind-${k}`}>
                    {OCC_KIND[k]}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Data" htmlFor="occ-date">
              <Input id="occ-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} data-testid="input-occurrence-date" />
            </Field>
            <Field label="Turno" htmlFor="occ-shift" hint="Opcional">
              <Input id="occ-shift" value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value })} placeholder="Ex.: manhã" data-testid="input-occurrence-shift" />
            </Field>
            <Field label="Descrição" htmlFor="occ-just" className="sm:col-span-2">
              <Textarea id="occ-just" rows={4} maxLength={2000} value={form.justification} onChange={(e) => setForm({ ...form, justification: e.target.value })} data-testid="input-occurrence-justification" />
            </Field>
            {formErr && <p role="alert" className="text-sm text-destructive sm:col-span-2">{formErr}</p>}
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="ghost" onClick={() => setNewOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={create.isPending} data-testid="button-submit-occurrence">
                {create.isPending ? 'Enviando…' : 'Enviar pedido'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
