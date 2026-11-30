<div align="center">

<img src="public/icon-192.png" alt="Logo do MarmorePro" width="96" height="96" />

# MarmorePro

**Orçamentos e gestão para marmorarias.**
Orce, aprove, cobre e instale: do orçamento com várias peças ao financeiro, em um só sistema multiempresa.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white)
![DynamoDB](https://img.shields.io/badge/Amazon-DynamoDB-4053D6?logo=amazondynamodb&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-serverless-000000?logo=vercel&logoColor=white)
![Testes](https://img.shields.io/badge/testes-98%20unit%C3%A1rios%20%7C%206%20e2e-2ea44f)

</div>

---

## Sobre

O **MarmorePro** é um sistema web (SaaS multiempresa) para marmorarias orçarem, aprovarem, cobrarem e instalarem serviços. O cálculo do orçamento considera área (m²), pedra, acabamentos, serviços, frete e margem ou markup, e o resultado alimenta o plano de pagamento, as contas a receber e a agenda de instalações.

**Princípios do projeto**

- **Precisão financeira:** todo o cálculo é feito em centavos (inteiros), sem erros de ponto flutuante.
- **Regras no servidor:** valores, permissões e isolamento entre empresas são aplicados na API, nunca só na interface.
- **Isolamento por construção:** toda chave do banco carrega o prefixo da empresa; o `company_id` vem do token, nunca do corpo da requisição.
- **Serverless e barato:** uma única função catch-all na Vercel e DynamoDB On-Demand, sem servidor persistente.
- **Sem atalhos de segurança:** não há login automático nem usuário de demonstração.

## Funcionalidades

| Módulo | O que faz |
|---|---|
| **Painel** | Indicadores por período, margem calculada e gráfico de evolução mensal (orçado, aprovado e lucro estimado). |
| **Orçamentos** | Várias peças por orçamento, cálculo ao vivo, duplicar, histórico de alterações, status, PDF/impressão e exportação CSV. |
| **Valor manual do material** | Por peça, substitui área × preço/m²; margem e demais custos continuam aplicados. |
| **Plano de pagamento** | Sinal e parcelas editáveis, soma exata e proteção de parcelas já pagas. |
| **Financeiro** | Contas a receber, atrasos, previsto × recebido, baixa de parcelas e exportação CSV. |
| **Instalações** | Agenda de instalações com status (agendada, em andamento, concluída, cancelada). |
| **Clientes** | Cadastro de clientes com busca. |
| **Materiais, acabamentos e serviços** | Catálogos com precificação fixa, por unidade, por metro ou por m². |
| **Configurações** | Dados da empresa, logotipo (no banco ou em S3) e padrões de cálculo. |
| **Usuários** *(ADMIN)* | Gestão de usuários e perfis. |
| **Auditoria** *(ADMIN)* | Registro de criações, edições, exclusões e logins. |

### Perfis de acesso

| Perfil | Pode |
|---|---|
| **ADMIN** | Tudo, incluindo configurações, auditoria e usuários. |
| **ORCAMENTISTA** | Clientes, catálogos (sem excluir), orçamentos, financeiro e instalações. |
| **VENDEDOR** | Criar clientes e orçamentos e agendar instalações; sem exclusões e sem alterar catálogos, pagamentos, configurações ou auditoria. |

A matriz completa está em [`backend/middleware/permissions.ts`](backend/middleware/permissions.ts).

## Arquitetura

```
Navegador (SPA React) ──/api/*──▶ Vercel Function  api/[...path].ts
                                   routes → controllers → services → repositories ──▶ DynamoDB (tabela única)
```

```
.
├── src/            # Front-end (React, Router, contexts, páginas, componentes)
├── backend/        # API: routes, controllers, services, repositories, validators, middleware
├── api/            # Entrada serverless (função catch-all)
├── scripts/        # Criar tabela, criar admin e migração de dados legados
├── tests/          # Testes de integração/unidade e e2e (Playwright)
├── docs/           # AWS, DynamoDB, segurança, auditoria e publicação
└── legacy/         # Código do sistema original (Express/MySQL), preservado
```

**Modelagem DynamoDB (tabela única, On-Demand, 3 GSIs, TTL):** o orçamento é um agregado numa única partição (cabeçalho, peças, pagamentos, instalação e histórico), então abrir um orçamento custa uma consulta. Gravações multi-item usam `TransactWriteItems` e conflitos de edição retornam `409` (controle por `version`). Detalhes em [`docs/DYNAMODB.md`](docs/DYNAMODB.md).

## Stack

**Front-end:** React 19 · TypeScript · Vite · Tailwind CSS 4 · React Router 7 · jsPDF (carregado sob demanda) · lucide-react

**Back-end:** funções serverless na Vercel · Amazon DynamoDB · Zod · bcryptjs · jose (JWT) · Amazon SES (e-mail, opcional) · Amazon S3 (logotipo, opcional)

**Qualidade:** Vitest · dynalite (DynamoDB emulado) · Playwright · oxlint · GitHub Actions

## Como começar

**Pré-requisitos:** Node.js 22+ e npm. Docker é opcional (DynamoDB Local para desenvolver sem AWS).

```bash
git clone https://github.com/<seu-usuario>/marmorepro.git
cd marmorepro
npm install
cp .env.example .env          # preencha JWT_SECRET (openssl rand -base64 48)
docker compose up -d          # DynamoDB Local em :8000 (descomente DDB_ENDPOINT no .env)
npm run db:create-table
ADMIN_EMAIL=voce@empresa.com COMPANY_NAME="Minha Marmoraria" npm run db:create-admin   # imprime a senha UMA vez
npm run dev                   # http://localhost:5173 (a API sobe junto, em /api)
```

### Scripts

| Comando | Descrição |
|---|---|
| `npm run dev` | Front-end e API em desenvolvimento |
| `npm run build` | Lint (tipos + oxlint) e build de produção |
| `npm run lint` | `tsc --noEmit` e oxlint com regras de hooks do React |
| `npm test` | Testes unitários e de integração |
| `npm run test:e2e` | Testes de tela com Playwright |
| `npm run db:create-table` | Cria a tabela DynamoDB (idempotente) |
| `npm run db:create-admin` | Cria a empresa e o primeiro administrador |
| `npm run db:migrate` | Migra dados do sistema original (`-- --dry-run` só simula) |

### Variáveis de ambiente

Veja [`.env.example`](.env.example). A única obrigatória é `JWT_SECRET` (mínimo de 32 caracteres; o sistema não inicia sem ela).

> A Vercel reserva nomes `AWS_*`, por isso as credenciais usam o prefixo `DDB_` (`DDB_ACCESS_KEY_ID`, `DDB_SECRET_ACCESS_KEY`, `DDB_REGION`, `DDB_TABLE_NAME`). **Nunca** use o prefixo `VITE_` para segredos: essas variáveis vão para o navegador.

## Segurança

- **Sessão:** JWT em cookie `HttpOnly`, `SameSite=Strict` e prefixo `__Host-` em produção. Usuário, perfil, status e `token_version` são relidos do banco a cada requisição, então desativar um usuário ou trocar a senha derruba as sessões na hora.
- **Senhas:** bcrypt, com mínimo de 8 caracteres entre letras e números; senhas padrão são recusadas.
- **Força bruta:** bloqueio por tentativas (5 por e-mail e 30 por IP em 15 min), respostas genéricas e comparação de hash fictícia para não enumerar usuários.
- **Recuperação de senha:** link de uso único; só o hash SHA-256 do token é guardado e ele expira por TTL.
- **Entrada:** validação Zod em todas as rotas, sanitização de texto e corpo limitado a 1,5 MB.
- **CSRF e cabeçalhos:** verificação de `Origin`, CSP, `X-Frame-Options`, HSTS e `nosniff`.
- **Exportação CSV:** células iniciadas por `=`, `+`, `-` ou `@` são neutralizadas contra injeção de fórmula.
- **Auditoria:** registros sem segredos.

Detalhes em [`docs/SEGURANCA.md`](docs/SEGURANCA.md).

## Testes

| Camada | Quantidade |
|---|---|
| Unidade e integração (cálculo, parcelas, auth, permissões, isolamento, orçamentos, financeiro, migração, logotipo) | 98 testes |
| Tela, em navegador real (login e rotas protegidas, fluxo orçamento → plano → edição → exportação → baixa, 12 telas sem rolagem horizontal em 390 px) | 6 testes |

Os testes de integração rodam contra um DynamoDB emulado (dynalite) e **nunca usam a AWS**. A CI (`.github/workflows/ci.yml`) executa lint, testes, build e e2e a cada push na `main` e em pull requests.

```bash
npm run lint && npm test && npm run build
npm run test:e2e
```

## Deploy

1. Crie a tabela DynamoDB e um usuário IAM de menor privilégio ([`docs/AWS.md`](docs/AWS.md)).
2. Importe o repositório na Vercel (framework Vite; o `vercel.json` já configura rotas e cabeçalhos).
3. Cadastre as variáveis de ambiente em *Settings → Environment Variables*.
4. Crie o administrador e, se necessário, migre os dados antigos.

Passo a passo completo em [`docs/PUBLICACAO.md`](docs/PUBLICACAO.md).

## Migração de dados legados

O sistema substituiu uma versão anterior baseada em Express e MySQL. A migração é **idempotente** e **não apaga** os originais:

```bash
npm run db:migrate -- --dry-run   # valida e mostra o relatório
npm run db:migrate                # grava (pode rodar de novo, não sobrescreve)
```

Ela preserva IDs e relações e gera um relatório (lidos, importados, já existentes e inválidos). Usuários com a senha de demonstração antiga são marcados para trocar a senha no primeiro acesso.

## Limitações conhecidas

- Os testes usam emulador **sem transações reais**; em produção o sistema usa `TransactWriteItems`. Valide em uma conta AWS de teste antes de produção.
- A integração com S3 foi testada apenas com armazenamento simulado.
- Sem S3, o logotipo fica no item da empresa (≤ ~180 KB).
- A numeração de orçamentos pode ter saltos (contador atômico fora da transação).
- O e-mail de recuperação de senha só funciona com o Amazon SES configurado.

## Roadmap

- [x] Backend serverless com DynamoDB e migração dos dados legados
- [x] Autenticação própria, perfis de acesso, isolamento multiempresa e auditoria
- [x] Plano de pagamento, financeiro, instalações e exportação CSV
- [x] CI com lint, testes e e2e
- [ ] Validação em conta AWS real (transações e S3)
- [ ] Refinamento visual de Clientes, Catálogos e Instalações

## Contribuindo

Sugestões e issues são bem-vindas. Antes de abrir um pull request, rode `npm run lint`, `npm test` e `npm run test:e2e`.

---

<div align="center">
Feito para tirar a marmoraria do papel e da planilha.
</div>
