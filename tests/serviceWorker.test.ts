import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const ORIGEM = 'https://marmorepro.test';
const codigo = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');

const chave = (k: string | { url: string }) => new URL(typeof k === 'string' ? k : k.url, ORIGEM).href;

/** Cache API de brincadeira: guarda respostas por URL, na ordem em que entraram. */
function fakeCache() {
  const dados = new Map<string, Response>();
  return {
    dados,
    put: async (k: string | { url: string }, r: Response) => void dados.set(chave(k), r),
    match: async (k: string | { url: string }) => dados.get(chave(k))?.clone(),
    add: async (k: string) => void dados.set(chave(k), new Response('arquivo')),
    addAll: async (ks: string[]) => ks.forEach((k) => dados.set(chave(k), new Response('arquivo'))),
    keys: async () => [...dados.keys()].map((url) => ({ url })),
    delete: async (k: string | { url: string }) => dados.delete(chave(k))
  };
}

/** Roda o sw.js num ambiente falso e devolve como disparar os eventos dele. */
function carregarSw(opts: { rede?: (url: string) => Promise<Response>; cachesExistentes?: string[] } = {}) {
  const ouvintes: Record<string, (e: unknown) => void> = {};
  const caches = new Map<string, ReturnType<typeof fakeCache>>();
  for (const nome of opts.cachesExistentes ?? []) caches.set(nome, fakeCache());
  const pedidos: string[] = [];
  const fetchFalso = vi.fn(async (req: string | { url: string }) => {
    const url = chave(req);
    pedidos.push(url);
    if (opts.rede) return opts.rede(url);
    if (url.endsWith('/precache.json')) return new Response(JSON.stringify(['/assets/app-1.js', '/assets/pdf-2.js']));
    return new Response(`conteudo de ${url}`);
  });
  const sandbox = {
    self: {
      location: { origin: ORIGEM },
      addEventListener: (nome: string, fn: (e: unknown) => void) => void (ouvintes[nome] = fn),
      skipWaiting: vi.fn(async () => undefined),
      clients: { claim: vi.fn(async () => undefined) }
    },
    caches: {
      open: async (nome: string) => {
        if (!caches.has(nome)) caches.set(nome, fakeCache());
        return caches.get(nome)!;
      },
      keys: async () => [...caches.keys()],
      delete: async (nome: string) => caches.delete(nome)
    },
    fetch: fetchFalso,
    Response,
    URL,
    Promise,
    Error,
    setTimeout,
    clearTimeout
  };
  runInNewContext(codigo, sandbox);

  const esperar = async (nome: 'install' | 'activate') => {
    const trabalhos: Promise<unknown>[] = [];
    ouvintes[nome]({ waitUntil: (p: Promise<unknown>) => trabalhos.push(p) });
    await Promise.all(trabalhos);
  };
  const buscar = async (url: string, extra: { method?: string; mode?: string } = {}) => {
    let resposta: Promise<Response> | undefined;
    ouvintes.fetch({ request: { url, method: 'GET', mode: 'cors', ...extra }, respondWith: (p: Promise<Response>) => (resposta = p) });
    return resposta ? await resposta : undefined;
  };
  return { sandbox, caches, pedidos, esperar, buscar, fetchFalso };
}

describe('service worker (funcionar sem internet)', () => {
  it('na instalação guarda a página e todos os arquivos listados em precache.json', async () => {
    const sw = carregarSw();
    await sw.esperar('install');
    const shell = sw.caches.get('marmorepro-shell-v1')!;
    expect([...shell.dados.keys()]).toContain(`${ORIGEM}/`);
    const assets = sw.caches.get('marmorepro-assets-v1')!;
    expect([...assets.dados.keys()]).toEqual([`${ORIGEM}/assets/app-1.js`, `${ORIGEM}/assets/pdf-2.js`]);
    expect(sw.sandbox.self.skipWaiting).toHaveBeenCalled();
  });

  it('instala mesmo se o precache.json não existir', async () => {
    const sw = carregarSw({ rede: async () => new Response('nao achei', { status: 404 }) });
    await expect(sw.esperar('install')).resolves.toBeUndefined();
  });

  it('na ativação apaga caches de versões antigas e mantém os atuais e os de outros sistemas', async () => {
    const sw = carregarSw({ cachesExistentes: ['marmorepro-shell-v0', 'marmorepro-assets-v0', 'marmorepro-shell-v1', 'outro-sistema'] });
    await sw.esperar('activate');
    expect([...sw.caches.keys()].sort()).toEqual(['marmorepro-shell-v1', 'outro-sistema']);
    expect(sw.sandbox.self.clients.claim).toHaveBeenCalled();
  });

  it('arquivos de /assets: busca uma vez e depois serve do cache, sem rede', async () => {
    const sw = carregarSw();
    const um = await sw.buscar(`${ORIGEM}/assets/x-9.js`);
    expect(await um!.text()).toContain('x-9.js');
    sw.fetchFalso.mockClear();
    const dois = await sw.buscar(`${ORIGEM}/assets/x-9.js`);
    expect(await dois!.text()).toContain('x-9.js');
    expect(sw.fetchFalso).not.toHaveBeenCalled();
  });

  it('página: usa a rede quando há internet e guarda a cópia', async () => {
    const sw = carregarSw({ rede: async () => new Response('index novo') });
    const res = await sw.buscar(`${ORIGEM}/orcamentos`, { mode: 'navigate' });
    expect(await res!.text()).toBe('index novo');
    expect(await (await sw.caches.get('marmorepro-shell-v1')!.match('/'))!.text()).toBe('index novo');
  });

  it('página: sem internet abre a última cópia guardada, em qualquer rota', async () => {
    let online = true;
    const sw = carregarSw({
      rede: async () => {
        if (!online) throw new TypeError('Failed to fetch');
        return new Response('index guardado');
      }
    });
    await sw.buscar(`${ORIGEM}/`, { mode: 'navigate' });
    online = false;
    const res = await sw.buscar(`${ORIGEM}/planos-de-corte`, { mode: 'navigate' });
    expect(await res!.text()).toBe('index guardado');
  });

  it('não mexe em POST, nem em endereços de outros sites (exceto fontes do Google)', async () => {
    const sw = carregarSw();
    expect(await sw.buscar(`${ORIGEM}/assets/a.js`, { method: 'POST' })).toBeUndefined();
    expect(await sw.buscar('https://outro-site.com/x.js')).toBeUndefined();
    expect(await sw.buscar('https://fonts.gstatic.com/s/fonte.woff2')).toBeDefined();
  });

  it('limita o cache de arquivos, apagando os mais antigos', async () => {
    const sw = carregarSw();
    for (let i = 0; i < 125; i++) await sw.buscar(`${ORIGEM}/assets/arq-${i}.js`);
    const assets = sw.caches.get('marmorepro-assets-v1')!;
    expect(assets.dados.size).toBeLessThanOrEqual(121);
    expect(assets.dados.has(`${ORIGEM}/assets/arq-124.js`)).toBe(true);
    expect(assets.dados.has(`${ORIGEM}/assets/arq-0.js`)).toBe(false);
  });
});
