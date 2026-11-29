import { describe, expect, it } from 'vitest';
import { addDays, buildSchedule, defaultSchedule, reconcileSchedule } from '../backend/services/paymentSchedule.js';

const sum = (l: { amount: number }[]) => Math.round(l.reduce((a, p) => a + p.amount * 100, 0)) / 100;

describe('cronograma de pagamentos', () => {
  it('padrão 50/50 fecha exatamente no total (inclusive centavos ímpares)', () => {
    const s = defaultSchedule(100.01, '2026-01-10');
    expect(s.map((p) => p.amount)).toEqual([50.01, 50]); // sinal 50% arredonda para cima; saldo absorve a diferença
    expect(sum(s)).toBe(100.01);
    expect(s[1].due_date).toBe('2026-01-20');
  });
  it('parcelas por percentual: a última absorve a diferença de centavos', () => {
    const s = buildSchedule(1000, [33.33, 33.33, 33.34].map((percentage, i) => ({ description: `P${i}`, percentage, due_date: '2026-01-01' })));
    expect(sum(s)).toBe(1000);
  });
  it('parcelas por valor devem somar o total', () => {
    expect(() => buildSchedule(100, [{ description: 'a', amount: 60, due_date: '2026-01-01' }, { description: 'b', amount: 30, due_date: '2026-01-01' }])).toThrow(/soma das parcelas/);
    expect(sum(buildSchedule(100, [{ description: 'a', amount: 60, due_date: '2026-01-01' }, { description: 'b', amount: 40, due_date: '2026-02-01' }]))).toBe(100);
  });
  it('percentuais acima de 100% ou incompletos são rejeitados', () => {
    expect(() => buildSchedule(100, [{ description: 'a', percentage: 80, due_date: '2026-01-01' }, { description: 'b', percentage: 80, due_date: '2026-01-01' }])).toThrow();
    expect(() => buildSchedule(100, [{ description: 'a', percentage: 10, due_date: '2026-01-01' }])).toThrow();
  });
  it('datas', () => expect(addDays('2026-02-25', 10)).toBe('2026-03-07'));
});

describe('reajuste quando o total muda', () => {
  const pay = (id: string, amount: number, status: 'PAGO' | 'PENDENTE') => ({ id, description: id, amount, percentage: 50, due_date: '2026-01-01', status }) as never;
  it('mantém o pago e redistribui o restante proporcionalmente', () => {
    const r = reconcileSchedule([pay('sinal', 100, 'PAGO'), pay('a', 60, 'PENDENTE'), pay('b', 40, 'PENDENTE')], 300, '2026-02-01');
    expect(r.keep.map((p) => p.id)).toEqual(['sinal']);
    expect(r.changed.map((p) => p.amount)).toEqual([120, 80]);
  });
  it('rejeita total menor que o já recebido', () => {
    expect(() => reconcileSchedule([pay('sinal', 100, 'PAGO')], 90, '2026-02-01')).toThrow(/já recebido/);
  });
  it('cria parcela de saldo quando tudo estava pago e o total aumentou', () => {
    const r = reconcileSchedule([pay('x', 100, 'PAGO')], 130, '2026-02-01');
    expect(r.added[0].amount).toBe(30);
  });
});

describe('buildSchedule – parcelas mistas (pagas por valor + abertas por percentual)', () => {
  it('mantém o valor exato da parcela paga e fecha a soma no total', () => {
    const total = 5000.01;
    const r = buildSchedule(total, [
      { id: 'a', description: 'Sinal', amount: 1666.67, due_date: '2026-01-01' },
      { description: 'P2', percentage: 33.33, due_date: '2026-02-01' },
      { description: 'P3', percentage: 33.34, due_date: '2026-03-01' }
    ]);
    expect(r[0].amount).toBe(1666.67);
    expect(Math.round(r.reduce((a, p) => a + p.amount, 0) * 100)).toBe(500001);
  });
});
