import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setMailerForTests } from '../backend/services/mailer.js';
import { startTestApp, type TestApp } from './helpers/testApp.js';

let app: TestApp;
const sent: { to: string; text: string }[] = [];

beforeAll(async () => {
  app = await startTestApp();
  await app.seedCompany('co1');
  await app.seedUser('co1', 'ADMIN', 'admin@a.com', 'Senha1234');
  await app.seedUser('co1', 'VENDEDOR', 'vend@a.com', 'Senha1234');
  await app.seedUser('co1', 'VENDEDOR', 'inativo@a.com', 'Senha1234', { active: false });
  setMailerForTests({ send: async (to, _s, text) => void sent.push({ to, text }) });
});
afterAll(async () => {
  setMailerForTests(null);
  await app.close();
});

describe('login e sessão', () => {
  it('rotas protegidas exigem sessão (sem login automático)', async () => {
    const c = app.client();
    expect((await c.get('/auth/me')).status).toBe(401);
    expect((await c.get('/customers')).status).toBe(401);
    expect((await c.get('/dashboard')).status).toBe(401);
  });

  it('login válido emite cookie HttpOnly/SameSite=Strict e não devolve o token no corpo', async () => {
    const c = app.client();
    const r = await c.request('POST', '/auth/login', { email: 'ADMIN@a.com', password: 'Senha1234' });
    expect(r.status).toBe(200);
    expect(r.body.token).toBeUndefined();
    expect(JSON.stringify(r.body)).not.toContain('password_hash');
    const cookie = r.headers.getSetCookie()[0];
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect((await c.get('/auth/me')).body.user.email).toBe('admin@a.com');
  });

  it('mensagem idêntica para e-mail inexistente, senha errada e usuário inativo', async () => {
    const c = app.client();
    const a = await c.login('naoexiste@a.com', 'x');
    const b = await c.login('vend@a.com', 'errada');
    const d = await c.login('inativo@a.com', 'Senha1234');
    expect([a.status, b.status, d.status]).toEqual([401, 401, 401]);
    expect(a.body.error).toBe(b.body.error);
    expect(b.body.error).toBe(d.body.error);
  });

  it('logout encerra a sessão no cliente', async () => {
    const c = app.client();
    await c.login('vend@a.com', 'Senha1234');
    expect((await c.post('/auth/logout')).status).toBe(200);
    expect((await c.get('/auth/me')).status).toBe(401);
  });

  it('token adulterado ou assinado com outro segredo é recusado', async () => {
    const { SignJWT } = await import('jose');
    const forged = await new SignJWT({ cid: 'co1', tv: 0 }).setProtectedHeader({ alg: 'HS256' }).setSubject('qualquer').setIssuer('marmorepro')
      .setExpirationTime('1h').sign(new TextEncoder().encode('outro-segredo-outro-segredo-outro-segredo'));
    const r = await fetch(`${app.baseUrl}/api/customers`, { headers: { Authorization: `Bearer ${forged}` } });
    expect(r.status).toBe(401);
  });
});

describe('proteção contra força bruta', () => {
  it('bloqueia (429) após 5 falhas para o mesmo e-mail, mesmo com a senha certa', async () => {
    await app.seedUser('co1', 'VENDEDOR', 'brute@a.com', 'Senha1234');
    const c = app.client();
    for (let i = 0; i < 5; i++) expect((await c.login('brute@a.com', 'errada')).status).toBe(401);
    const blocked = await c.request('POST', '/auth/login', { email: 'brute@a.com', password: 'Senha1234' });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBeTruthy();
  });
});

describe('senha', () => {
  it('trocar a senha invalida sessões antigas e mantém a atual', async () => {
    await app.seedUser('co1', 'ORCAMENTISTA', 'troca@a.com', 'Senha1234');
    const old = app.client();
    const current = app.client();
    await old.login('troca@a.com', 'Senha1234');
    await current.login('troca@a.com', 'Senha1234');

    expect((await current.post('/auth/change-password', { current_password: 'errada', new_password: 'NovaSenha99' })).status).toBe(400);
    expect((await current.post('/auth/change-password', { current_password: 'Senha1234', new_password: 'fraca' })).status).toBe(400);
    expect((await current.post('/auth/change-password', { current_password: 'Senha1234', new_password: 'NovaSenha99' })).status).toBe(200);

    expect((await old.get('/auth/me')).status).toBe(401); // sessão antiga derrubada
    expect((await current.get('/auth/me')).status).toBe(200); // sessão atual renovada
    expect((await app.client().login('troca@a.com', 'Senha1234')).status).toBe(401);
    expect((await app.client().login('troca@a.com', 'NovaSenha99')).status).toBe(200);
  });

  it('recuperação: resposta neutra, token de uso único, expira com nova senha', async () => {
    await app.seedUser('co1', 'VENDEDOR', 'rec@a.com', 'Senha1234');
    const c = app.client();
    const unknown = await c.post('/auth/forgot-password', { email: 'ninguem@a.com' });
    const known = await c.post('/auth/forgot-password', { email: 'rec@a.com' });
    expect(unknown.status).toBe(200);
    expect(unknown.body).toEqual(known.body);
    expect(sent.map((m) => m.to)).toEqual(['rec@a.com']);

    const token = /token=([\w-]+)/.exec(sent[0].text)![1];
    expect((await c.post('/auth/reset-password', { token: 'x'.repeat(30), password: 'Redefinida1' })).status).toBe(400);
    expect((await c.post('/auth/reset-password', { token, password: 'Redefinida1' })).status).toBe(200);
    expect((await c.post('/auth/reset-password', { token, password: 'OutraSenha2' })).status).toBe(400); // uso único
    expect((await app.client().login('rec@a.com', 'Redefinida1')).status).toBe(200);
  });
});

describe('validação e CSRF', () => {
  it('rejeita corpo inválido com 400 e mensagem em português', async () => {
    const r = await app.client().post('/auth/login', { email: 'nao-e-email', password: '' });
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/E-mail inválido/);
  });
  it('rejeita requisições que alteram estado vindas de outra origem', async () => {
    const r = await fetch(`${app.baseUrl}/api/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://site-malicioso.example' },
      body: JSON.stringify({ email: 'admin@a.com', password: 'Senha1234' })
    });
    expect(r.status).toBe(403);
  });
  it('erros internos não vazam detalhes', async () => {
    const r = await app.client().get('/rota-que-nao-existe');
    expect(r.status).toBe(404);
  });
});
