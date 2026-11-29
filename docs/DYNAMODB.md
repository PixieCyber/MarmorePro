# Modelagem DynamoDB (tabela única)

Toda chave começa pela empresa (`C#{empresa}`) → isolamento entre clientes do SaaS por construção.

| Entidade | PK | SK |
|---|---|---|
| Empresa / configurações | `C#co` | `PROFILE` / `SETTINGS` |
| Usuário, cliente, material, acabamento, serviço | `C#co` | `USER#id`, `CUST#id`, `MAT#id`, `FIN#id`, `SRV#id` |
| Contador de orçamentos | `C#co` | `COUNTER#QUOTE#ano` |
| Orçamento (agregado) | `C#co#Q#qid` | `META` (cabeçalho + peças), `PAY#id`, `INST#id`, `HIST#ts#id` |
| Auditoria | `C#co#AUDIT#AAAA-MM` | `ts#id` |
| Unicidade de e-mail | `EMAIL#email` | `LOCK` |
| Rate limit / reset de senha | `RL#chave` / `RESET#sha256` | `COUNTER` / `TOKEN` (com `ttl`) |

Atributo interno `_type` identifica a entidade; `search` guarda texto normalizado para busca.

## Padrões de acesso
| Necessidade | Como |
|---|---|
| Listar clientes/materiais/… | Query `PK=C#co`, `SK begins_with CUST#` (paginado por cursor assinado) |
| Abrir orçamento com pagamentos/instalação/histórico | Query `PK=C#co#Q#qid` (1 chamada) |
| Listar orçamentos por data / por status / por cliente | GSI1 / GSI2 / GSI3 |
| Parcelas por vencimento e situação | GSI1 / GSI2 |
| Achar pagamento ou instalação só pelo id | GSI3 |
| Auditoria recente | Query nas partições mensais, mais novas primeiro |
| Login | `EMAIL#email` → usuário |

Gravações multi-item (orçamento + parcelas + histórico + auditoria) usam `TransactWriteItems`;
conflitos de edição retornam 409 (campo `version`); numeração com `ADD` atômico.
Definição executável: `backend/database/tableDefinition.ts`; chaves: `backend/database/keys.ts`.
