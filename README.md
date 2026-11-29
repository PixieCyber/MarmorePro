# MarmorePro — Orçamentos e gestão para marmorarias

Sistema web (SaaS multiempresa) para orçar, aprovar, cobrar e instalar serviços de marmoraria.
React + TypeScript + Vite + Tailwind no front; funções serverless na Vercel; banco **Amazon DynamoDB**.

> **Estado desta entrega:** código pronto e testado localmente contra um emulador de DynamoDB.
> **Nada foi criado na AWS nem na Vercel** — isso depende de você (passos nas seções 8 e 11).

## 1. Visão geral
Orçamentos com várias peças, cálculo automático (m², pedra, acabamentos, serviços, frete, margem/markup),
plano de pagamento, contas a receber, agenda de instalações, PDF/impressão, auditoria e controle de acesso por perfil.

## 2. Módulos
Painel · Orçamentos (duplicar, histórico, PDF/impressão, status) · Clientes · Materiais · Acabamentos · Serviços ·
Financeiro (sinal, parcelas, atrasos, previsto × recebido) · Instalações · Configurações (dados, logotipo, padrões) ·
Usuários (ADMIN) · Auditoria (ADMIN).

## 3. Arquitetura
```
Navegador (SPA React) ──/api/*──▶ Vercel Function api/[...path].ts
                                   routes → controllers → services → repositories ──▶ DynamoDB (tabela única)
```
- Uma única função catch-all (`api/[...path].ts`) → cabe no plano gratuito da Vercel e evita servidor persistente.
- Camadas em `backend/`: `routes`, `controllers`, `services` (regras e cálculo), `repositories` (acesso ao banco), `validators` (Zod), `middleware` (auth, permissões, rate limit).
- Nenhuma credencial AWS vai ao navegador. Nada é gravado em disco (sem JSON como banco).

## 4. Estrutura de pastas
`src/` front · `backend/` API · `api/` entrada serverless · `scripts/` criar tabela, admin e migração · `tests/` testes ·
`docs/` documentação · `legacy/` código original preservado (Express/MySQL, README e imagens originais) · `data/` e `database/` originais intactos.

## 5. Requisitos
Node 22+, npm. Opcional: Docker (DynamoDB Local) para desenvolver sem AWS.

## 6. Rodar localmente
```bash
npm install
cp .env.example .env        # preencha JWT_SECRET (openssl rand -base64 48)
docker compose up -d        # DynamoDB Local em :8000  (e descomente DDB_ENDPOINT no .env)
npm run db:create-table
ADMIN_EMAIL=voce@empresa.com COMPANY_NAME="Minha Marmoraria" npm run db:create-admin   # imprime a senha UMA vez
npm run dev                 # http://localhost:5173  (a API sobe junto, em /api)
```
Não existe login automático nem usuário de demonstração.

## 7. Variáveis de ambiente
Veja `.env.example` (sem segredos). Obrigatória: `JWT_SECRET` (≥ 32 caracteres; o sistema não inicia sem ela).
A Vercel reserva nomes `AWS_*`, por isso usamos `DDB_ACCESS_KEY_ID`, `DDB_SECRET_ACCESS_KEY`, `DDB_REGION`, `DDB_TABLE_NAME`.

## 8. AWS / DynamoDB
Tabela única, On-Demand, 3 GSIs, TTL em `ttl`. Política IAM de menor privilégio, custos e PITR: **[docs/AWS.md](docs/AWS.md)**.
Modelagem e padrões de acesso: **[docs/DYNAMODB.md](docs/DYNAMODB.md)**.

## 9. Migração dos dados existentes
```bash
npm run db:migrate -- --dry-run     # só valida e mostra o relatório
npm run db:migrate                  # grava (idempotente: pode rodar de novo, não sobrescreve)
```
Preserva IDs e relações, gera relatório (lidos/importados/já existentes/inválidos) e **não apaga** `data/marmoraria_db.json`.
Totais históricos dos orçamentos antigos são preservados; ao editar um deles o valor é recalculado.
Usuários com a senha de demonstração (`admin123`) são marcados para **trocar a senha no primeiro acesso**.

## 10. Autenticação e segurança
Login próprio (bcrypt + JWT em cookie `HttpOnly`, `SameSite=Strict`, `__Host-` em produção), expiração de sessão,
recuperação de senha por link de uso único, troca obrigatória de senha padrão, bloqueio por tentativas
(5 por e-mail e 30 por IP / 15 min), mensagens genéricas (sem enumerar usuários), validação Zod e sanitização de texto,
verificação de origem (CSRF), cabeçalhos de segurança/CSP, isolamento por empresa em toda consulta, permissões por perfil
(ADMIN / ORCAMENTISTA / VENDEDOR) aplicadas **no servidor**. Detalhes em [docs/SEGURANCA.md](docs/SEGURANCA.md).
Cognito foi avaliado e não adotado (ver [docs/AUDITORIA.md](docs/AUDITORIA.md)).

## 11. Deploy na Vercel (quando você autorizar)
1. Suba o repositório no GitHub e importe na Vercel (framework Vite; `vercel.json` já configura rotas e cabeçalhos).
2. Cadastre as variáveis do `.env.example` em *Settings → Environment Variables* (nunca com prefixo `VITE_`).
3. Crie a tabela (`npm run db:create-table` com as credenciais) e o admin; rode a migração se quiser os dados antigos.
4. Faça o deploy. Para recuperação de senha por e-mail, verifique um remetente no Amazon SES e defina `MAIL_FROM`.

## 12. Testes
```bash
npm run lint    # tipos (tsc) + oxlint (regras de hooks do React)
npm test        # 98 testes: cálculo, parcelas, auth, permissões, isolamento, orçamentos, financeiro, migração
npm run build
```
Testes de tela (Playwright): `npm run test:e2e`. Sobe sozinho um DynamoDB emulado e o app (nunca usa a AWS). Localmente, use `CHROME_PATH=/usr/bin/google-chrome` para aproveitar o Chrome instalado; na CI roda o job `e2e` com o Chromium do Playwright.

**Valor do material manual:** em cada peça do orçamento, marque "Digitar o valor do material manualmente" e informe o valor total do material daquela peça em R$ (substitui área × preço/m²; a margem/markup e os demais custos continuam sendo aplicados). Desmarcar volta ao cálculo automático. O valor é recalculado e gravado pelo servidor, e acompanha edição e duplicação do orçamento.

**Exportação:** botão "Exportar CSV" em Orçamentos e Financeiro (respeita os filtros; `;` como separador, vírgula decimal, UTF-8 com BOM para abrir direto no Excel; células iniciadas por `= + - @` são neutralizadas contra injeção de fórmula).

**Logotipo no S3 (opcional):** defina `S3_BUCKET` (bucket privado) — veja `docs/AWS.md`. Sem isso, o logotipo fica no próprio banco.

## 13. Limitações conhecidas
- Testado em emulador (dynalite) **sem transações reais**; com `DDB_NO_TRANSACTIONS=true` o emulador aplica as operações em sequência. Em produção usa `TransactWriteItems`. Valide em uma conta AWS de teste antes de produção.
- Logotipo é guardado no próprio item da empresa (≤ ~180 KB). Para muitos arquivos, migre para S3.
- Numeração de orçamentos pode ter saltos (contador atômico fora da transação).
- E-mail de recuperação só funciona com SES configurado; sem ele, em produção, nenhum e-mail é enviado (em desenvolvimento o link aparece no log).

## 14. Problemas comuns
- *"JWT_SECRET ausente"*: defina a variável (≥ 32 caracteres).
- *401 após login em HTTP*: em produção o cookie `__Host-` exige HTTPS.
- *ResourceNotFoundException*: rode `npm run db:create-table` e confira `DDB_TABLE_NAME`/`DDB_REGION`.
- *AccessDenied*: revise a política IAM em `docs/AWS.md`.

## Versão de demonstração
`npm run build:demo` gera `dist-demo/` com o site rodando sobre uma API simulada no navegador (dados fictícios, sem banco, nada é salvo). Usa o mesmo motor de cálculo do servidor. Não entra no build de produção.
