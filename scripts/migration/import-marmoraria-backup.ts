/**
 * Importa para o DynamoDB o backup que o app "marmoraria" (dados só no navegador) baixa em
 * Configurações → "Baixar backup" (arquivo marmorepro-backup-AAAA-MM-DD.json).
 *
 * O backup é a própria tabela, com as mesmas chaves do MarmorePro; a única diferença é o
 * identificador da empresa (no navegador era "comp-local"). O script troca esse identificador
 * pelo da empresa de destino e grava os itens.
 *
 * Escopos (--escopo):
 *   corte (padrão)  só sobras (OFF#) e planos de corte (CUT#PLAN). Um plano só entra se o orçamento
 *                   dele JÁ existir na empresa de destino com o mesmo id; os demais saem no relatório.
 *   tudo            também clientes, materiais, acabamentos, serviços e orçamentos (com pagamentos,
 *                   instalações e histórico). Use em empresa nova/vazia: se o cliente ou material já
 *                   existir com outro id, haverá duplicatas.
 *
 * Nunca importa: perfil/configurações da empresa, usuários, auditoria, contadores.
 * IDEMPOTENTE: gravação condicional (attribute_not_exists). Reexecutar não duplica nem sobrescreve.
 * Não altera o arquivo de backup.
 *
 * Uso:
 *   npm run db:import-backup -- --file backup.json --empresa ID_DA_EMPRESA --dry-run
 *   npm run db:import-backup -- --file backup.json --empresa ID_DA_EMPRESA
 *   npm run db:import-backup -- --file backup.json --empresa ID_DA_EMPRESA --escopo tudo --report relatorio.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { getItem, isConditionFailure, putItem, queryAll, type Item } from '../../backend/database/ops.js';

export type Escopo = 'corte' | 'tudo';
export type Grupo = 'sobras' | 'planos' | 'clientes' | 'materiais' | 'acabamentos' | 'servicos' | 'orcamentos' | 'pagamentos' | 'instalacoes' | 'historico';

export interface ImportReport {
  iniciado_em: string;
  modo: 'dry-run' | 'gravacao';
  escopo: Escopo;
  empresa_origem: string;
  empresa_destino: string;
  resumo: Record<Grupo, { lidos: number; importados: number; ja_existentes: number; ignorados: number }>;
  ignorados_fora_do_escopo: number;
  erros: { grupo: Grupo; chave: string; mensagem: string }[];
  avisos: string[];
}

const GRUPOS: Grupo[] = ['sobras', 'planos', 'clientes', 'materiais', 'acabamentos', 'servicos', 'orcamentos', 'pagamentos', 'instalacoes', 'historico'];
const CATALOGO: Record<string, Grupo> = { 'CUST#': 'clientes', 'MAT#': 'materiais', 'FIN#': 'acabamentos', 'SRV#': 'servicos', 'OFF#': 'sobras' };
const ORCAMENTO: Record<string, Grupo> = { 'PAY#': 'pagamentos', 'INST#': 'instalacoes', 'HIST#': 'historico' };
const GSI_PKS = ['GSI1PK', 'GSI2PK', 'GSI3PK'];

/** Descobre a que grupo o item pertence (ou undefined se nunca deve ser importado). */
function classificar(item: Item, origem: string): Grupo | undefined {
  const pk = String(item.PK), sk = String(item.SK);
  if (pk === `C#${origem}`) {
    for (const [prefixo, grupo] of Object.entries(CATALOGO)) if (sk.startsWith(prefixo)) return grupo;
    return undefined; // PROFILE, SETTINGS, USER#, COUNTER#…
  }
  if (pk.startsWith(`C#${origem}#Q#`)) {
    if (sk === 'META') return 'orcamentos';
    if (sk === 'CUT#PLAN') return 'planos';
    for (const [prefixo, grupo] of Object.entries(ORCAMENTO)) if (sk.startsWith(prefixo)) return grupo;
  }
  return undefined;
}

/** Troca o identificador da empresa nas chaves e no atributo company_id. */
export function reescrever(item: Item, origem: string, destino: string): Item {
  const out: Item = { ...item };
  for (const campo of ['PK', ...GSI_PKS]) {
    const v = out[campo];
    if (typeof v === 'string' && (v === `C#${origem}` || v.startsWith(`C#${origem}#`))) out[campo] = `C#${destino}${v.slice(`C#${origem}`.length)}`;
  }
  if ('company_id' in out) out.company_id = destino;
  return out;
}

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

function invalido(grupo: Grupo, item: Item): string | undefined {
  if (grupo === 'sobras') {
    if (typeof item.label !== 'string' || !item.label || !num(item.width_mm) || !num(item.height_mm) || !num(item.qty)) return 'sobra sem nome, medidas ou quantidade';
  }
  if (grupo === 'planos') {
    if (typeof item.quote_id !== 'string' || !Array.isArray(item.pieces) || typeof item.config !== 'object') return 'plano sem orçamento, peças ou configuração';
  }
  if (grupo === 'orcamentos' && typeof item.quote_number !== 'string') return 'orçamento sem número';
  return undefined;
}

export async function importMarmorariaBackup(
  raw: unknown,
  opts: { empresa: string; escopo?: Escopo; dryRun?: boolean; origem?: string }
): Promise<ImportReport> {
  const escopo = opts.escopo ?? 'corte';
  const dry = Boolean(opts.dryRun);
  const data = raw as { format?: string; table?: Record<string, Item> };
  const itens = data?.table && typeof data.table === 'object' ? Object.values(data.table) : [];
  if (data?.format !== 'marmorepro-backup' || itens.length === 0 || !itens.every((i) => typeof i?.PK === 'string' && typeof i?.SK === 'string')) {
    throw new Error('Arquivo de backup inválido (esperado "marmorepro-backup" gerado pelo app).');
  }
  const empresa_origem = (itens.map((i) => /^C#([^#]+)/.exec(String(i.PK))?.[1]).find(Boolean)) as string | undefined;
  if (!empresa_origem) throw new Error('Não encontrei o identificador da empresa no backup.');

  const report: ImportReport = {
    iniciado_em: new Date().toISOString(),
    modo: dry ? 'dry-run' : 'gravacao',
    escopo,
    empresa_origem,
    empresa_destino: opts.empresa,
    resumo: Object.fromEntries(GRUPOS.map((g) => [g, { lidos: 0, importados: 0, ja_existentes: 0, ignorados: 0 }])) as ImportReport['resumo'],
    ignorados_fora_do_escopo: 0,
    erros: [],
    avisos: []
  };

  if (!(await getItem({ PK: `C#${opts.empresa}`, SK: 'PROFILE' }, true))) {
    throw new Error(`A empresa de destino "${opts.empresa}" não existe no DynamoDB. Confira o identificador.`);
  }

  const dentroDoEscopo: Grupo[] = escopo === 'corte' ? ['sobras', 'planos'] : GRUPOS;
  const quotesNoBackup = new Set<string>();
  for (const it of itens) if (classificar(it, empresa_origem) === 'orcamentos') quotesNoBackup.add(String(it.PK).split('#Q#')[1]);

  // Números de orçamento que já existem no destino (para avisar de repetição).
  const numerosExistentes = new Map<string, string>();
  if (escopo === 'tudo') {
    for (const q of await queryAll<Item>({ index: 'GSI1', pk: `C#${opts.empresa}#QUOTES` })) numerosExistentes.set(String(q.quote_number), String(q.id));
  }

  for (const original of itens) {
    const grupo = classificar(original, empresa_origem);
    if (!grupo || !dentroDoEscopo.includes(grupo)) { report.ignorados_fora_do_escopo++; continue; }
    const r = report.resumo[grupo];
    r.lidos++;
    const chave = `${original.PK} | ${original.SK}`;

    const problema = invalido(grupo, original);
    if (problema) { r.ignorados++; report.erros.push({ grupo, chave, mensagem: problema }); continue; }

    const item = reescrever(original, empresa_origem, opts.empresa);

    if (grupo === 'planos' && escopo === 'corte') {
      const qid = String(original.PK).split('#Q#')[1];
      if (!(await getItem({ PK: item.PK, SK: 'META' }))) {
        r.ignorados++;
        report.erros.push({ grupo, chave, mensagem: `o orçamento ${original.quote_number ?? qid} não existe na empresa de destino com o mesmo id; plano não importado` });
        continue;
      }
    }
    if (grupo === 'orcamentos') {
      const existente = numerosExistentes.get(String(original.quote_number));
      if (existente && existente !== original.id) report.avisos.push(`Número ${original.quote_number} já existe na empresa de destino em outro orçamento; os dois ficarão com o mesmo número.`);
    }

    if (dry) {
      const ja = await getItem({ PK: item.PK, SK: item.SK });
      if (ja) r.ja_existentes++; else r.importados++;
      continue;
    }
    try {
      await putItem(item, { ifNotExists: true });
      r.importados++;
    } catch (err) {
      if (isConditionFailure(err)) r.ja_existentes++;
      else { r.ignorados++; report.erros.push({ grupo, chave, mensagem: (err as Error).message }); }
    }
  }

  if (escopo === 'corte') {
    const faltando = [...new Set(itens.filter((i) => classificar(i, empresa_origem) === 'planos').map((i) => String(i.PK).split('#Q#')[1]))].filter((q) => !quotesNoBackup.has(q));
    if (faltando.length) report.avisos.push(`${faltando.length} plano(s) apontam para orçamentos que nem estão no backup.`);
  }
  return report;
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const file = arg('file');
  const empresa = arg('empresa');
  const escopo = (arg('escopo') ?? 'corte') as Escopo;
  if (!file || !empresa || !['corte', 'tudo'].includes(escopo)) {
    console.error('Uso: npm run db:import-backup -- --file backup.json --empresa ID_DA_EMPRESA [--escopo corte|tudo] [--dry-run] [--report relatorio.json]');
    process.exit(1);
  }
  const report = await importMarmorariaBackup(JSON.parse(readFileSync(file, 'utf8')), { empresa, escopo, dryRun: process.argv.includes('--dry-run'), origem: file });
  report.avisos.unshift(`Origem: ${file}`);
  const saida = arg('report');
  if (saida) writeFileSync(saida, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error('Falha na importação:', e);
    process.exit(1);
  });
}
