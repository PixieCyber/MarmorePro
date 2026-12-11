import type { Quote } from '../types';
import type { Piece } from './types';
import { mm, uid } from './units';

/** Transforma os itens de um orçamento em peças do plano de corte (cm do orçamento viram mm). */
export function piecesFromQuote(quote: Pick<Quote, 'items'>): Piece[] {
  return (quote.items ?? [])
    .filter((it) => it.length_cm > 0 && it.width_cm > 0 && it.quantity > 0)
    .map((it) => ({
      id: uid(),
      label: it.description || it.material_name || 'Peça',
      width: mm(it.length_cm),
      height: mm(it.width_cm),
      qty: Math.max(1, Math.round(it.quantity)),
      rotate: true
    }));
}
