import { companyPK, stripInternal } from '../database/keys.js';
import { deleteItem, getItem, Item, newId, nowIso, Page, putItem, queryPage } from '../database/ops.js';
import { notFound } from '../core/errors.js';

export interface ListOptions {
  active?: boolean;
  query?: string;
  limit?: number;
  cursor?: string | null;
  /** Filtros extras de igualdade (atributo → valor). */
  equals?: Record<string, string | number | boolean | undefined>;
}

interface EntityConfig {
  entity: string;
  idPrefix: string;
  skPrefix: string;
  sk: (id: string) => string;
  /** Campos concatenados para busca textual (contém, sem diferenciar maiúsculas). */
  searchFields?: string[];
  notFoundMessage: string;
}

export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

/**
 * Repositório genérico para entidades "simples" da empresa (clientes, materiais,
 * acabamentos, serviços): todas ficam na partição C#{empresa} com SK = PREFIXO#id.
 * Toda operação exige o companyId vindo da sessão autenticada – não há como ler
 * ou gravar fora da partição da empresa.
 */
export function createEntityRepository<T extends { id: string; company_id: string }>(cfg: EntityConfig) {
  const toApi = (item: Item): T => stripInternal(item) as unknown as T;

  const buildSearch = (data: Record<string, unknown>) =>
    normalizeSearch((cfg.searchFields || []).map((f) => String(data[f] ?? '')).join(' '));

  return {
    async get(companyId: string, id: string): Promise<T | undefined> {
      const item = await getItem({ PK: companyPK(companyId), SK: cfg.sk(id) });
      return item ? toApi(item) : undefined;
    },

    async require(companyId: string, id: string): Promise<T> {
      const found = await this.get(companyId, id);
      if (!found) throw notFound(cfg.notFoundMessage);
      return found;
    },

    async list(companyId: string, opts: ListOptions = {}): Promise<Page<T>> {
      const clauses: string[] = [];
      const names: Record<string, string> = {};
      const values: Item = {};

      if (opts.active !== undefined) {
        clauses.push('#active = :active');
        names['#active'] = 'active';
        values[':active'] = opts.active;
      }
      if (opts.query) {
        clauses.push('contains(#search, :q)');
        names['#search'] = 'search';
        values[':q'] = normalizeSearch(opts.query.trim());
      }
      let i = 0;
      for (const [attr, val] of Object.entries(opts.equals || {})) {
        if (val === undefined || val === '') continue;
        clauses.push(`#eq${i} = :eq${i}`);
        names[`#eq${i}`] = attr;
        values[`:eq${i}`] = val;
        i++;
      }

      const page = await queryPage<Item>({
        pk: companyPK(companyId),
        sk: { beginsWith: cfg.skPrefix },
        limit: opts.limit,
        cursor: opts.cursor,
        filter: clauses.length ? { expression: clauses.join(' AND '), names, values } : undefined
      });
      return { items: page.items.map(toApi), next_cursor: page.next_cursor };
    },

    /** `opts` permite preservar identificador e datas (usado pela migração de dados). */
    async create(
      companyId: string,
      data: Omit<T, 'id' | 'company_id' | 'created_at' | 'updated_at'>,
      opts: { id?: string; createdAt?: string; updatedAt?: string } = {}
    ): Promise<T> {
      const now = nowIso();
      const finalId = opts.id || newId(cfg.idPrefix);
      const record = { ...data, id: finalId, company_id: companyId, created_at: opts.createdAt || now, updated_at: opts.updatedAt || opts.createdAt || now };
      await putItem(
        {
          PK: companyPK(companyId),
          SK: cfg.sk(finalId),
          _type: cfg.entity,
          search: buildSearch(record),
          ...record
        },
        { ifNotExists: true }
      );
      return record as unknown as T;
    },

    async update(companyId: string, id: string, patch: Partial<T>): Promise<T> {
      const existing = await this.require(companyId, id);
      const merged = {
        ...existing,
        ...patch,
        id: existing.id,
        company_id: companyId,
        updated_at: nowIso()
      } as Record<string, unknown>;
      await putItem(
        {
          PK: companyPK(companyId),
          SK: cfg.sk(id),
          _type: cfg.entity,
          search: buildSearch(merged),
          ...merged
        },
        { condition: 'attribute_exists(PK)' }
      );
      return merged as unknown as T;
    },

    async remove(companyId: string, id: string): Promise<void> {
      await this.require(companyId, id);
      await deleteItem({ PK: companyPK(companyId), SK: cfg.sk(id) }, 'attribute_exists(PK)');
    }
  };
}
