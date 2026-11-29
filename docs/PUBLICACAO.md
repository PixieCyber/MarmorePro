# Publicação: GitHub e Vercel

## 1. Enviar ao GitHub
Pré-requisito: Git instalado e um repositório **privado** vazio criado em github.com/new (sem README/.gitignore). Use privado: o projeto tem a pasta `legacy/` e o histórico do sistema original.

```bash
cd marmore-src
git init -b main
git add .
git status            # confira: NÃO podem aparecer .env, node_modules, dist nem data/
git commit -m "MarmorePro v2: SaaS serverless com DynamoDB"
git remote add origin https://github.com/SEU-USUARIO/marmorepro.git
git push -u origin main
```
Autenticação: use o GitHub CLI (`gh auth login`) ou um token com permissão *Contents: write* só neste repositório. Nunca cole o token em arquivos do projeto.

A CI (`.github/workflows/ci.yml`) roda sozinha no primeiro push: lint, testes, build e testes de tela.

## 2. Antes de importar na Vercel (na AWS, por você)
1. Criar a tabela DynamoDB (`docs/AWS.md`, modo On-Demand) e um usuário IAM de privilégio mínimo só para esta tabela.
2. Gerar o segredo de sessão: `openssl rand -base64 48`.

## 3. Variáveis de ambiente na Vercel (Settings → Environment Variables, Production)
| Variável | Obrigatória | Observação |
|---|---|---|
| `JWT_SECRET` | sim | ≥ 32 caracteres. A API recusa iniciar sem ela em produção. |
| `DDB_TABLE_NAME` | sim | Nome da tabela. |
| `DDB_REGION` | sim | Ex.: `sa-east-1`. |
| `DDB_ACCESS_KEY_ID` / `DDB_SECRET_ACCESS_KEY` | sim | Chave do usuário IAM restrito. Não use o prefixo `AWS_*` (reservado pela Vercel). |
| `APP_URL` | sim | URL pública, ex.: `https://marmorepro.vercel.app` (links de e-mail e verificação de origem). |
| `ALLOWED_ORIGINS` | não | Domínios extras permitidos, separados por vírgula. |
| `SESSION_HOURS` | não | Padrão 8. |
| `APP_TIMEZONE` | não | Padrão `America/Sao_Paulo`. |
| `MAIL_FROM` | não | Remetente verificado no SES; sem ele a recuperação de senha não envia e-mail. |
| `S3_BUCKET`, `S3_REGION` | não | Logotipo no S3 (bucket privado). |

Nenhuma variável usa `VITE_`: nada de segredo chega ao navegador. Não defina `DDB_ENDPOINT` nem `DDB_NO_TRANSACTIONS` na Vercel (são só do emulador local).

## 4. Primeiro acesso
No seu computador, com um `.env` local apontando para a tabela real (nunca commitado):
```bash
npm run db:create-table
ADMIN_EMAIL=voce@empresa.com COMPANY_NAME="Minha Marmoraria" npm run db:create-admin   # imprime a senha UMA vez
npm run db:migrate -- --dry-run    # dados antigos: primeiro só simula
npm run db:migrate                 # grava (idempotente)
```

## 5. Importar na Vercel
Add New → Project → escolher o repositório. Framework Vite, build `npm run build`, saída `dist` (já em `vercel.json`). Só então clique em Deploy.
