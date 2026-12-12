import { useQueryClient } from '@tanstack/react-query';
import {
  useListConfig,
  useCreateConfig,
  useUpdateConfig,
  getListConfigQueryKey,
  type ConfigInputKind,
  type ConfigRecord,
} from '@workspace/api-client-react';
import { useToast } from '@/hooks/use-toast';
import { errMsg, refresh } from '@/lib/format';

export function useConfigList(kind: ConfigInputKind, enabled = true) {
  return useListConfig({ kind }, { query: { queryKey: getListConfigQueryKey({ kind }), enabled } });
}

export function useSaveConfig() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const create = useCreateConfig();
  const update = useUpdateConfig();

  const save = async (
    kind: ConfigInputKind,
    name: string,
    data: Record<string, unknown>,
    existing?: ConfigRecord | null,
  ): Promise<boolean> => {
    try {
      if (existing) await update.mutateAsync({ id: existing.id, data: { kind, name, data } });
      else await create.mutateAsync({ data: { kind, name, data } });
      await refresh(qc, '/api/config', '/api/dashboard', '/api/audit', '/api/schedules');
      toast({ title: existing ? 'Nova versão salva' : 'Cadastro criado', description: name });
      return true;
    } catch (e) {
      toast({ title: 'Não foi possível salvar', description: errMsg(e), variant: 'destructive' });
      return false;
    }
  };

  return { save, pending: create.isPending || update.isPending };
}
