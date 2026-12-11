/**
 * Construtores de chaves (PK/SK/GSI). Toda chave começa pelo identificador da empresa,
 * o que garante o isolamento entre tenants na própria modelagem.
 *
 * ┌────────────────────┬─────────────────────┬───────────────────────────┐
 * │ Entidade           │ PK                  │ SK                        │
 * ├────────────────────┼─────────────────────┼───────────────────────────┤
 * │ Empresa            │ C#{co}              │ PROFILE                   │
 * │ Configurações      │ C#{co}              │ SETTINGS                  │
 * │ Usuário            │ C#{co}              │ USER#{id}                 │
 * │ Cliente            │ C#{co}              │ CUST#{id}                 │
 * │ Material           │ C#{co}              │ MAT#{id}                  │
 * │ Acabamento         │ C#{co}              │ FIN#{id}                  │
 * │ Serviço            │ C#{co}              │ SRV#{id}                  │
 * │ Sobra (estoque)    │ C#{co}              │ OFF#{id}                  │
 * │ Contador orçamento │ C#{co}              │ COUNTER#QUOTE#{ano}       │
 * │ Orçamento (+itens) │ C#{co}#Q#{qid}      │ META                      │
 * │ Pagamento          │ C#{co}#Q#{qid}      │ PAY#{id}                  │
 * │ Instalação         │ C#{co}#Q#{qid}      │ INST#{id}                 │
 * │ Plano de corte     │ C#{co}#Q#{qid}      │ CUT#PLAN                  │
 * │ Histórico          │ C#{co}#Q#{qid}      │ HIST#{timestamp}#{id}     │
 * │ Auditoria          │ C#{co}#AUDIT#{AAAA-MM} │ {timestamp}#{id}       │
 * │ Unicidade e-mail   │ EMAIL#{email}       │ LOCK                      │
 * │ Rate limit login   │ RL#{chave}          │ LOGIN                     │
 * │ Reset de senha     │ RESET#{hash}        │ TOKEN                     │
 * └────────────────────┴─────────────────────┴───────────────────────────┘
 */

export const companyPK = (co: string) => `C#${co}`;
export const quotePK = (co: string, qid: string) => `C#${co}#Q#${qid}`;
export const auditPK = (co: string, yyyymm: string) => `C#${co}#AUDIT#${yyyymm}`;

export const SK = {
  profile: 'PROFILE',
  settings: 'SETTINGS',
  user: (id: string) => `USER#${id}`,
  customer: (id: string) => `CUST#${id}`,
  material: (id: string) => `MAT#${id}`,
  finish: (id: string) => `FIN#${id}`,
  service: (id: string) => `SRV#${id}`,
  counter: (year: number) => `COUNTER#QUOTE#${year}`,
  quoteMeta: 'META',
  payment: (id: string) => `PAY#${id}`,
  installation: (id: string) => `INST#${id}`,
  cuttingPlan: 'CUT#PLAN',
  offcut: (id: string) => `OFF#${id}`,
  history: (ts: string, id: string) => `HIST#${ts}#${id}`
};

export const SK_PREFIX = {
  user: 'USER#',
  customer: 'CUST#',
  material: 'MAT#',
  finish: 'FIN#',
  service: 'SRV#',
  payment: 'PAY#',
  installation: 'INST#',
  cuttingPlan: 'CUT#',
  offcut: 'OFF#',
  history: 'HIST#'
};

export const emailPK = (email: string) => `EMAIL#${email.trim().toLowerCase()}`;
export const rateLimitPK = (key: string) => `RL#${key}`;
export const resetPK = (hash: string) => `RESET#${hash}`;

/** Atributos de índices por tipo de item. */
export const gsiQuote = (co: string, status: string, issueDate: string, qid: string, customerId: string) => ({
  GSI1PK: `C#${co}#QUOTES`,
  GSI1SK: `${issueDate}#${qid}`,
  GSI2PK: `C#${co}#QSTATUS#${status}`,
  GSI2SK: `${issueDate}#${qid}`,
  GSI3PK: `C#${co}#CUST#${customerId}`,
  GSI3SK: `Q#${issueDate}#${qid}`
});

export const gsiPayment = (co: string, status: string, dueDate: string, id: string) => ({
  GSI1PK: `C#${co}#PAYMENTS`,
  GSI1SK: `${dueDate}#${id}`,
  GSI2PK: `C#${co}#PSTATUS#${status}`,
  GSI2SK: `${dueDate}#${id}`
});

export const gsiInstallation = (co: string, status: string, date: string, id: string) => ({
  GSI1PK: `C#${co}#INSTALLS`,
  GSI1SK: `${date}#${id}`,
  GSI2PK: `C#${co}#ISTATUS#${status}`,
  GSI2SK: `${date}#${id}`
});

export const gsiCuttingPlan = (co: string, updatedAt: string, qid: string) => ({
  GSI1PK: `C#${co}#CUTPLANS`,
  GSI1SK: `${updatedAt}#${qid}`
});

export const INTERNAL_ATTRS = [
  'PK', 'SK', 'GSI1PK', 'GSI1SK', 'GSI2PK', 'GSI2SK', 'GSI3PK', 'GSI3SK', '_type', 'search', 'ttl'
] as const;

/** Remove atributos internos de chave antes de devolver ao cliente. */
export function stripInternal<T extends Record<string, unknown>>(item: T): Omit<T, (typeof INTERNAL_ATTRS)[number]> {
  const copy: Record<string, unknown> = { ...item };
  for (const k of INTERNAL_ATTRS) delete copy[k];
  return copy as Omit<T, (typeof INTERNAL_ATTRS)[number]>;
}
