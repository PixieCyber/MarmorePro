# Segurança

- **Sessão:** JWT HS256 assinado com `JWT_SECRET` (sem valor padrão), em cookie HttpOnly/SameSite=Strict (`__Host-` em produção). Usuário, perfil, status e `token_version` são relidos do banco a cada requisição: desativar usuário ou trocar senha derruba sessões imediatamente.
- **Senhas:** bcrypt (custo 10); mínimo 8 caracteres com letras e números; a senha padrão é recusada.
- **Força bruta:** 5 falhas/e-mail e 30/IP em 15 min; limites também na recuperação de senha. Respostas genéricas e comparação de hash fictícia (sem enumerar e-mails).
- **Recuperação:** token aleatório, só o hash SHA-256 é guardado, uso único, expira por TTL.
- **Entrada:** Zod em todas as rotas; texto sanitizado (tags HTML e caracteres de controle removidos); corpo limitado a 1,5 MB.
- **CSRF:** verificação de `Origin` + cookie SameSite=Strict. **Cabeçalhos:** CSP, X-Frame-Options, nosniff, etc. (`vercel.json` e API).
- **Multiempresa:** `company_id` vem do token, nunca do corpo; todas as chaves levam o prefixo da empresa (testado em `permissions-isolation.test.ts`).
- **Permissões:** matriz em `backend/middleware/permissions.ts`, aplicada no servidor; a interface apenas esconde botões.
- **Auditoria:** criações, edições, exclusões e logins; segredos são removidos dos registros.
- **Segredos:** nada em `VITE_*`; `.env` no `.gitignore`.
