# Equipe — configuração e operação

## Estado e implantação
Aplicação React/Vite + API Express + PostgreSQL. Dados pessoais nunca estão na demonstração pública. A interface de demonstração é fictícia e somente leitura.

1. Instalar com `pnpm install`.
2. No desenvolvimento, aplicar schema: `pnpm --filter @workspace/db run push`.
3. Iniciar os workflows existentes da API e do Equipe. O cadastro inicial idempotente cria 51 pessoas, mantendo nomes e funções.
4. Cada contrato/jornada/disponibilidade deve ser confirmado antes de marcar elegibilidade. Proprietários não entram automaticamente na escala.
5. Cadastrar turnos, regras confirmadas por profissional e cobertura mínima. Não há valores legais ou quantidades de cobertura presumidos.

## Primeiro administrador
Não existe senha padrão nem promoção do primeiro visitante. O proprietário precisa fornecer um e-mail confiável; uma autorização individual deve ser cadastrada na tabela `equipe_access` com papel admin. A pessoa cria sua própria conta e verifica o e-mail no provedor de autenticação. O servidor vincula somente e-mails verificados ao acesso autorizado.
Desenvolvimento e produção possuem identidades independentes. Não copie IDs de usuários entre ambientes. A produção precisa de autorização inicial própria. Nenhuma conta foi autorizada automaticamente.

## Variáveis
`DATABASE_URL`; `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`; App Storage `PRIVATE_OBJECT_DIR`, `DEFAULT_OBJECT_STORAGE_BUCKET_ID`, `PUBLIC_OBJECT_SEARCH_PATHS`. Não compartilhar valores nem versionar arquivos .env. PORT e BASE_PATH são injetados pelos workflows. Proxy Clerk de produção configurado pela plataforma.

## Segurança e privacidade antes do uso real
- Revisar perfis, vínculos individuais, convites, revogações e configuração do provedor (senha, verificação de e-mail, sessão, proteção a tentativas).
- RH não recebe automaticamente permissão para documentos; essa permissão é separada. Gestor não pode acessar justificativas médicas. Administrador precisa de autorização sensível explícita para ver ocorrências de terceiros.
- Upload desabilitado por padrão. Definir política de retenção antes de habilitar. PDF/PNG/JPEG até 5 MB, validação de assinatura, armazenamento privado e download autorizado sem link público.
- Validação de tipo NÃO é antivírus. Não há scanner de malware integrado. Downloads forçados como arquivo, nunca renderizados em HTML.
- Exclusão de expirados acontece ao iniciar a API e a cada hora enquanto ela estiver ativa. Downloads expirados são bloqueados imediatamente. Operação contínua e monitoramento da retenção precisam ser revisados antes de usar documentos reais.
- Auditoria não registra justificativas nem conteúdo de atestados. Histórico interno de ocorrências contém dados sensíveis e exige política administrativa de retenção própria.
- Turnos atravessando meia-noite não são aceitos nesta versão; dividir por data. Regras textuais de domingos, feriados, compensação e convenção coletiva exigem revisão humana; não são interpretação automática de legislação.
- Geração 5x2 distribui folgas; não é otimizador de cobertura. Revisar alertas antes de publicar. Sobreposições não podem ser ignoradas.
- Regras aplicadas pela geração (dez/2026, `api-server/src/lib/labor-rules.ts`): 2 folgas por semana; no máximo 6 dias seguidos (inclusive entre escalas); 11h entre jornadas (quem fecha no sábado e abre no domingo sai às 19:30 no sábado, com a mesma carga); intervalo de 15 min acima de 4h e 1h acima de 6h (turno único de domingo tem 15 min escalonados); domingo: homens no máximo 2 seguidos, mulheres 1 (art. 386); sem sexo cadastrado vale a regra das mulheres; feriado fechado não substitui folga semanal; setores com "Dias com escala" (Cadastros › Setores) folgam nos demais dias; folgas de sexta e sábado só quando necessárias para limites legais ou para a cobertura mínima cadastrada.
- Cada folga gerada guarda o motivo (folga, domingo, feriado, feriado fechado, setor sem escala, indisponível). Alerta "folgas_excedentes" aponta quem tem mais de 2 dias sem trabalho na semana e por quê.
- Limite semanal legal configurável em Configurações (44h CLT; 42h/40h conforme a PEC do fim da 6x1).
- Custos parciais cadastrados não representam folha completa: conferir todos os componentes e pessoas antes de usar a razão de custo.

## Verificações
`pnpm run typecheck`; testes unitários via `pnpm --filter @workspace/api-server run test` (gerador, validação, segurança e notificações).
Os testes unitários cobrem isolamento por titular/perfil, sobreposição, intervalos na cobertura e alertas. Testes HTTP autenticados com contas individuais e revisão de privacidade ainda devem ser executados antes do uso real.

## Backup e publicação
Usar o histórico/checkpoints do banco de desenvolvimento; para produção, configurar e verificar recuperação pontual e backups nas opções do banco da plataforma. Arquivos de App Storage têm ciclo de vida separado: revisar recuperação e retenção com o responsável.
Não criar cópias de dados reais como demonstração. A publicação aplica as alterações de schema do banco gerenciado. Não executar DDL na inicialização em produção.
Não publicar antes de configurar administrador, regras, privacidade e testar permissões em ambiente apropriado.
