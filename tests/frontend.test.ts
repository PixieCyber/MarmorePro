import { describe, expect, it } from 'vitest';
import { planSum } from '../src/components/PaymentPlan';
import { formatCurrency } from '../src/utils/formatters';

describe('frontend – utilitários', () => {
  it('planSum soma percentuais sem erro de ponto flutuante', () => {
    const rows = [33.33, 33.33, 33.34].map((percentage, i) => ({ description: `p${i}`, percentage, due_date: '2026-01-01' }));
    expect(planSum(rows)).toBe(100);
  });
  it('planSum detecta plano incompleto', () => {
    expect(planSum([{ description: 'x', percentage: 50, due_date: '2026-01-01' }])).toBe(50);
  });
  it('formatCurrency usa o padrão brasileiro', () => {
    expect(formatCurrency(1234.5).replace(/\s/g, ' ')).toContain('1.234,50');
  });
});
