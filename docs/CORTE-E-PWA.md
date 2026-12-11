# Plano de corte, sobras e aplicativo instalável

Trazido do MarmoCut/marmoraria (Sprints 4 a 7) para o MarmorePro. Tudo passa pelo login e pelas permissões do sistema.

## Plano de corte
- Tela `/orcamentos/:id/plano-de-corte`: monta o plano a partir das peças do orçamento (chapas inteiras e sobras, veio, recortes, acabamento de bordas, ajuste manual por arrastar).
- Lista em `/planos-de-corte`. PDF completo do plano, etiquetas das peças (24 por A4) e custo das chapas.
- Motor: `src/cutting/optimizer.ts` (guilhotina 2D, em milímetros inteiros).

## Estoque de sobras (`/estoque-de-sobras`)
- Sobras permanentes por empresa; o plano usa as sobras e dá baixa no estoque.

## API (todas exigem login)
| Rota | Permissão |
|---|---|
| `GET /api/offcuts`, `GET /api/cutting-plans`, `GET /api/quotes/:id/cutting-plan` | `quotes:read` |
| `POST /api/offcuts`, `POST /api/offcuts/consume`, `PUT/DELETE /api/offcuts/:id`, `PUT/DELETE /api/quotes/:id/cutting-plan` | `quotes:write` |

Dados no DynamoDB (mesma tabela): `PK C#{empresa}` com `SK OFF#{id}` para sobras; `PK C#{empresa}#Q#{orçamento}` com `SK CUT#PLAN` para o plano; `GSI1PK C#{empresa}#CUTPLANS` para a lista. Cada empresa só enxerga as suas (coberto em `tests/cutting-api.test.ts`).

## Aplicativo instalável (PWA)
- `public/sw.js` guarda a tela e os arquivos do sistema; o `vite build` gera `precache.json` com a lista.
- Offline a tela abre, **mas os dados vêm do servidor**: sem internet não carrega nem salva orçamentos. O aviso no topo informa isso.
- O service worker nunca guarda chamadas `/api`.

## Orçamento (também trazido do marmoraria)
Preço manual por peça, metragem manual (usada em acabamentos e serviços), lucro extra, numeração de orçamento que nunca repete, endereço da obra no PDF e coluna de cabeçalho corrigida na tabela do PDF.

## Não feito / pendências
- Nada foi criado na AWS por esta mudança. Nenhum recurso novo é necessário: usa a mesma tabela.
- Testado com DynamoDB simulado (`dynalite`) e no Node; não testado em navegador real nem em tabela AWS real.
- `tests/migration.test.ts` já falhava antes (precisa do arquivo `data/marmoraria_db.json`, que não está no repositório).

## Importar os dados do navegador (marmoraria) para o MarmorePro
1. No app antigo: Configurações → **Baixar backup** (gera `marmorepro-backup-AAAA-MM-DD.json`).
2. Copie o arquivo para o computador onde o `.env` do MarmorePro está configurado (nunca para o repositório).
3. Descubra o id da empresa de destino (mesmo valor usado nas chaves `C#{id}`).
4. Primeiro simule (não grava, só lê o DynamoDB):
   `npm run db:import-backup -- --file backup.json --empresa ID --dry-run`
5. Se o relatório estiver certo, rode sem `--dry-run`.

Escopos: `--escopo corte` (padrão) importa só sobras e planos, e o plano só entra se o orçamento já existir no destino com o mesmo id.
`--escopo tudo` traz também clientes, materiais, acabamentos, serviços e orçamentos (use em empresa nova, senão pode duplicar cadastros).
Nunca importa perfil, configurações, usuários, auditoria nem contadores. Reexecutar não duplica nem sobrescreve. O script grava no DynamoDB do `.env`, então só rode quando decidir usar a tabela real.
