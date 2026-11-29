# Relatório por fase

**Fases 1–2 (auditoria e arquitetura):** ver `AUDITORIA.md`. Nenhum arquivo original alterado nesta etapa.

**Fase 3 (backend serverless):** `backend/` (routes/controllers/services/repositories/validators/middleware), `api/[...path].ts`, `vercel.json`. Corrigido: erros de frete e custos globais; validação Zod. Testes: `quotes`, `calculator`.

**Fase 4 (DynamoDB):** `backend/database/*`, `docs/DYNAMODB.md`, `scripts/seed/create-table.ts`. Corrigido: colisão do atributo `entity` com o log de auditoria (virou `_type`). Pendente: validar transações em AWS real.

**Fase 5 (migração):** `scripts/migration/*`. Idempotente, preserva IDs/relações, relatório, não apaga originais. Dry-run nos dados reais: 0 erros, 5 avisos (senhas de demonstração e totais históricos divergentes).

**Fase 6 (auth e segurança):** `backend/middleware`, `authService`, telas `AuthPages.tsx`. Login, logout, recuperação, troca obrigatória, bloqueio, permissões, isolamento. Testes: `auth`, `permissions-isolation`.

**Fases 7–9 (módulos, interface, responsividade):** `src/` reescrito em torno de `AuthContext`, `UiContext` (toasts/confirmações), React Router, `PaymentPlan`, `UsersPage`, ajustes em Painel (período), Orçamentos (histórico, plano, editar/duplicar), Financeiro (atrasos, paginação, previsto × recebido), Configurações (logotipo), PDF carregado sob demanda. Verificado por navegador real (Chrome/Playwright) em 1280px e 390px: login, rotas protegidas, criação/edição de orçamento, baixa de parcela.
Pendente de polimento visual: páginas de Clientes, Catálogos e Instalações mantêm o layout original (funcionais e responsivas, sem o novo refinamento); gráficos do painel usam barras simples.

**Fase 10 (testes):** `npm run lint`, `npm run build` e `npm test` (85 testes) passam. E2E de tela com Playwright (`npm run test:e2e`).

**Fase 11 (documentação):** `README.md`, `docs/AWS.md`, `docs/DYNAMODB.md`, `docs/SEGURANCA.md`, `.env.example`.

**Revisão de bugs (28/11/2026):** corrigidos — data "hoje" em UTC (virava amanhã após 21h no Brasil; também afetava parcelas atrasadas no servidor, agora `APP_TIMEZONE`); salvar orçamento com parcela já paga podia falhar por arredondamento de percentual; contagem de itens "0" no painel/lista; margem do painel fixa em 35% (agora calculada); endereços com "undefined"; erros de carregamento engolidos em silêncio (agora aviso na tela); lista de orçamentos sem paginação; favicon ausente (404). Testes: 85 passando; sem estouro horizontal em 390px nas 12 telas.

**Aprimoramentos (28/11/2026):** (1) Financeiro não lê mais o histórico inteiro: parcelas em aberto + pagas só na janela de `months` meses (padrão 12, até 60), com teste; (2) CI no GitHub Actions (`.github/workflows/ci.yml`: lint, testes, build); (5) `any` removidos das telas (tipos `QuotePreview`, `EditingItem`, `errorMessage`); (6) oxlint com regras de hooks no `npm run lint` (typescript-eslint ainda não suporta TypeScript 7), efeitos corrigidos; (7) `useLatestRequest` ignora respostas obsoletas em busca/filtros e no cálculo ao vivo do orçamento. Mudança de comportamento: o editor de novo orçamento não pré-seleciona mais o primeiro cliente (evitava salvar no cliente errado). Bug de StrictMode encontrado e corrigido no próprio hook durante a verificação no navegador.

**Itens 9–12 (28/11/2026):** (9) E2E automatizado com Playwright (`tests/e2e/*.spec.ts`, 5 testes: login/rotas protegidas/recuperação de senha, fluxo orçamento→plano 3x→edição→exportação→baixa→painel, 12 telas sem rolagem horizontal em 390px) e job `e2e` na CI; substitui o script manual em Python; (10) gráfico de evolução mensal no painel (linhas Orçado/Aprovado/Lucro estimado, dica ao passar o mouse, alternativa em tabela, paleta validada; contraste de laranja/verde-água compensado por legenda, formas diferentes e tabela); (11) logotipo opcional no S3 — upload/leitura/remoção pela API (`PUT/GET/DELETE /api/settings/logo`), bucket privado sem CORS, chave interna não vaza, objeto antigo removido ao trocar, fallback inline sem S3; (12) exportação CSV de orçamentos e financeiro. Testes: 93 unitários/integração + 5 E2E. **Não testado:** S3 real (só armazenamento simulado) e transações em AWS real. Nada foi implantado.

**Valor manual do material (29/11/2026):** campo `manual_material_cost` por peça (null = calculado). Quando informado, substitui área × preço/m² no custo do material; margem/markup e demais custos seguem iguais, e o cálculo padrão não mudou (teste de regressão). Validado no servidor (≥ 0, centavos), persistido, mantido na edição/duplicação, com teste de tela. Testes: 98 + 6 E2E.
