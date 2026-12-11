import { describe, expect, it } from 'vitest';
import { formatCustomerAddress } from '../src/utils/formatters';

describe('formatCustomerAddress', () => {
  it('monta o endereço completo em uma linha', () => {
    expect(
      formatCustomerAddress({ address: 'Rua das Flores', number: '10', complement: 'apto 2', neighborhood: 'Centro', city: 'Brasília', state: 'DF', zip_code: '70000-000' })
    ).toBe('Rua das Flores, 10, apto 2 - Centro - Brasília/DF - CEP 70000-000');
  });

  it('ignora partes vazias e devolve vazio sem endereço', () => {
    expect(formatCustomerAddress({ address: 'Rua A', city: 'Gama' })).toBe('Rua A - Gama');
    expect(formatCustomerAddress({ address: '  ', number: '' })).toBe('');
    expect(formatCustomerAddress(undefined)).toBe('');
  });
});
