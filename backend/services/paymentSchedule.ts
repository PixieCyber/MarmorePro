import type { PaymentStatus } from '../types/index.js';
import { badRequest } from '../core/errors.js';
import { fromCents, mulDivRound, toCents, toScaled } from './money.js';

export interface PaymentInput {
  id?: string;
  description: string;
  percentage?: number;
  amount?: number;
  due_date: string;
}

export interface ScheduledPayment {
  id?: string;
  description: string;
  percentage: number;
  amount: number;
  due_date: string;
  status: PaymentStatus;
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * "Hoje" no fuso da empresa (APP_TIMEZONE, padrão America/Sao_Paulo), não em UTC:
 * em UTC, uma parcela que vence hoje apareceria como atrasada a partir das 21h no Brasil.
 */
export const todayIso = (): string => {
  const tz = process.env.APP_TIMEZONE || 'America/Sao_Paulo';
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

/** Plano padrão do sistema original: 50% de sinal + 50% no saldo (entrega, +10 dias). */
export function defaultSchedule(finalTotal: number, issueDate: string): ScheduledPayment[] {
  return buildSchedule(finalTotal, [
    { description: 'Sinal (50%)', percentage: 50, due_date: issueDate },
    { description: 'Saldo na Entrega (50%)', percentage: 50, due_date: addDays(issueDate, 10) }
  ]);
}

/**
 * Monta o cronograma de recebimento garantindo que a soma das parcelas seja
 * EXATAMENTE igual ao total (a última parcela absorve a diferença de centavos).
 */
export function buildSchedule(finalTotal: number, inputs: PaymentInput[]): ScheduledPayment[] {
  const totalCents = toCents(finalTotal);
  if (inputs.length === 0) return [];

  const cents = inputs.map((p) => {
    if (p.amount !== undefined) return toCents(p.amount);
    if (p.percentage !== undefined) return mulDivRound(totalCents, toScaled(p.percentage, 4), 1_000_000);
    throw badRequest(`Informe o percentual ou o valor da parcela "${p.description}".`);
  });

  const sum = cents.reduce((a, b) => a + b, 0);
  const lastPercentIdx = inputs.reduce((acc, p, i) => (p.amount === undefined ? i : acc), -1);
  if (lastPercentIdx === -1) {
    // Todas por valor: a soma tem de bater exatamente.
    if (sum !== totalCents) {
      throw badRequest(`A soma das parcelas (R$ ${fromCents(sum).toFixed(2)}) deve ser igual ao total do orçamento (R$ ${fromCents(totalCents).toFixed(2)}).`);
    }
  } else {
    // Parcelas por valor (ex.: já pagas) ficam intactas; a última por percentual absorve os centavos de arredondamento.
    if (Math.abs(totalCents - sum) > 100) throw badRequest('A soma das parcelas deve fechar em 100% do total do orçamento.');
    cents[lastPercentIdx] += totalCents - sum;
    if (cents[lastPercentIdx] < 0) throw badRequest('A soma das parcelas excede o total do orçamento.');
  }

  return inputs.map((p, i) => ({
    id: p.id,
    description: p.description,
    amount: fromCents(cents[i]),
    percentage: totalCents > 0 ? Math.round((cents[i] / totalCents) * 10000) / 100 : 0,
    due_date: p.due_date,
    status: 'PENDENTE' as PaymentStatus
  }));
}

export interface ExistingPayment {
  id: string;
  description: string;
  amount: number;
  percentage: number;
  due_date: string;
  status: PaymentStatus;
}

/**
 * Reajusta parcelas NÃO pagas quando o total do orçamento muda após a emissão do cronograma.
 * Parcelas já pagas nunca são alteradas. O restante é redistribuído proporcionalmente.
 */
export function reconcileSchedule(
  existing: ExistingPayment[],
  newTotal: number,
  fallbackDue: string
): { keep: ExistingPayment[]; changed: ExistingPayment[]; added: ScheduledPayment[] } {
  const totalCents = toCents(newTotal);
  const paid = existing.filter((p) => p.status === 'PAGO');
  const open = existing.filter((p) => p.status !== 'PAGO');
  const paidCents = paid.reduce((a, p) => a + toCents(p.amount), 0);
  const remaining = totalCents - paidCents;

  if (remaining < 0) {
    throw badRequest(`O novo total (R$ ${newTotal.toFixed(2)}) é menor do que o valor já recebido (R$ ${fromCents(paidCents).toFixed(2)}).`);
  }
  if (open.length === 0) {
    if (remaining === 0) return { keep: paid, changed: [], added: [] };
    return {
      keep: paid,
      changed: [],
      added: [{ description: 'Saldo restante', percentage: 0, amount: fromCents(remaining), due_date: fallbackDue, status: 'PENDENTE' }]
    };
  }

  const openSum = open.reduce((a, p) => a + toCents(p.amount), 0);
  let allocated = 0;
  const changed = open.map((p, i) => {
    const isLast = i === open.length - 1;
    const share = isLast ? remaining - allocated : openSum > 0 ? mulDivRound(remaining, toCents(p.amount), openSum) : Math.floor(remaining / open.length);
    allocated += share;
    return {
      ...p,
      amount: fromCents(share),
      percentage: totalCents > 0 ? Math.round((share / totalCents) * 10000) / 100 : 0
    };
  });
  return { keep: paid, changed, added: [] };
}
