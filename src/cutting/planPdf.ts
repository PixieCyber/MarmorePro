import type { Quote } from '../types';
import { formatCurrency, formatCustomerAddress, formatDate, localDateIso } from '../utils/formatters';
import { corDaPeca } from './colors';
import type { PlanCost } from './cost';
import { cutoutsText, edgesText, totalCutouts, totalEdgeMeters } from './finish';
import type { Grain, OptimizeResult, Piece } from './types';
import { cm, m2, pct } from './units';

export interface PlanPdfInput {
  quote: Quote;
  sheetWidth: number;
  sheetHeight: number;
  kerf: number;
  trim: number;
  grain: Grain;
  pieces: Piece[];
  result: OptimizeResult;
  pricePerM2: number;
  cost: PlanCost;
}

const VEIO: Record<Grain, string> = { horizontal: 'Horizontal', vertical: 'Vertical', none: 'Sem veio' };
const MARGEM = 10;
const LARGURA = 210 - 2 * MARGEM;

type Doc = import('jspdf').jsPDF;
const fimDaTabela = (doc: Doc): number => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

/** Nome de arquivo seguro: só letras, números, ponto, hífen e sublinhado. */
export const nomeArquivo = (texto: string): string => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_');

/** Gera e baixa o PDF completo do plano: capa com resumo, lista de peças e uma página por chapa. */
export async function downloadPlanPdf(input: PlanPdfInput): Promise<void> {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const { quote, pieces, result, cost } = input;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const validas = pieces.filter((p) => p.width > 0 && p.height > 0 && p.qty > 0);
  const metros = totalEdgeMeters(pieces);
  const recortes = totalCutouts(pieces);
  const totalRecortes = recortes.cuba + recortes.cooktop + recortes.outro;
  const porId = new Map(pieces.map((p) => [p.id, p]));

  // ---------- página 1: cabeçalho e resumo
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(`Plano de corte · Orçamento ${quote.quote_number}`, MARGEM, 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const endereco = formatCustomerAddress(quote.customer) || 'Não informado';
  const linhasEndereco = doc.splitTextToSize(`Endereço da obra: ${endereco}`, LARGURA) as string[];
  doc.text(`Cliente: ${quote.customer?.name ?? '-'}`, MARGEM, 26);
  doc.text(`Data: ${formatDate(localDateIso())}`, 140, 26);
  doc.text(linhasEndereco.slice(0, 2), MARGEM, 32);

  let y = 32 + Math.min(linhasEndereco.length, 2) * 5 + 3;
  autoTable(doc, {
    startY: y,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 1.8 },
    headStyles: { fillColor: [30, 27, 75] },
    head: [['Resumo do plano', '']],
    body: [
      ['Chapa inteira', `${cm(input.sheetWidth)} × ${cm(input.sheetHeight)} cm · veio ${VEIO[input.grain].toLowerCase()}`],
      ['Disco / refilo', `${input.kerf} mm / ${input.trim} mm`],
      ['Chapas necessárias', `${result.sheetCount} (${cost.wholeSheets} inteira(s), ${result.sheetCount - cost.wholeSheets} de sobra/estoque)`],
      ['Aproveitamento', `${pct(result.utilization)} · ${m2(result.pieceArea)} m2 de peças`],
      ['Acabamento', `${metros.toFixed(2).replace('.', ',')} m lineares`],
      ['Recortes', `${totalRecortes} (cuba ${recortes.cuba}, cooktop ${recortes.cooktop}, outros ${recortes.outro})`],
      ['Custo das chapas inteiras', input.pricePerM2 > 0 ? `${formatCurrency(cost.total)} (${m2(cost.wholeAreaM2 * 1e6)} m2 × ${formatCurrency(input.pricePerM2)}/m2)` : 'Preço do m² não informado']
    ],
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 55 } }
  });

  y = fimDaTabela(doc) + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Lista de peças', MARGEM, y);
  autoTable(doc, {
    startY: y + 2,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 1.6 },
    headStyles: { fillColor: [30, 27, 75] },
    head: [['Peça', 'Medidas (cm)', 'Qtd.', 'Gira?', 'Acabamento', 'Recortes']],
    body: validas.map((p) => [p.label || 'Peça', `${cm(p.width)} × ${cm(p.height)}`, String(p.qty), p.rotate ? 'Sim' : 'Não (veio)', edgesText(p) || '-', cutoutsText(p) || '-']),
    columnStyles: { 2: { halign: 'center' }, 3: { halign: 'center' } }
  });

  if (result.unplaced.length > 0) {
    const aviso = `Atenção, não cabem na chapa: ${result.unplaced.map((u) => `${u.label} (${cm(u.w)} × ${cm(u.h)})`).join(', ')}.`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(doc.splitTextToSize(aviso, LARGURA) as string[], MARGEM, fimDaTabela(doc) + 7);
  }

  // ---------- uma página por chapa
  for (const sh of result.sheets) {
    doc.addPage();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`Chapa ${sh.index} de ${result.sheetCount} · ${sh.fromStock ? sh.label : 'inteira'} ${cm(sh.width)} × ${cm(sh.height)} cm`, MARGEM, 16);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`${sh.placed.length} peça(s) · aproveitamento ${pct(sh.utilization)} · veio ${VEIO[sh.grain].toLowerCase()}`, MARGEM, 21);

    // escala: a chapa inteira cabe na largura útil e em no máximo 120 mm de altura
    const escala = Math.min(LARGURA / sh.width, 120 / sh.height);
    const ox = MARGEM;
    const oy = 25;
    doc.setDrawColor(51, 65, 85);
    doc.setLineWidth(0.3);
    doc.setFillColor('#f8fafc');
    doc.rect(ox, oy, sh.width * escala, sh.height * escala, 'FD');

    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.2);
    doc.setLineDashPattern([1.5, 1.5], 0);
    for (const o of sh.offcuts) doc.rect(ox + o.x * escala, oy + o.y * escala, o.w * escala, o.h * escala);
    doc.setLineDashPattern([], 0);

    doc.setDrawColor(51, 65, 85);
    doc.setLineWidth(0.25);
    sh.placed.forEach((p, i) => {
      const x = ox + p.x * escala;
      const py = oy + p.y * escala;
      const w = p.w * escala;
      const h = p.h * escala;
      doc.setFillColor(corDaPeca(p.pid));
      doc.rect(x, py, w, h, 'FD');
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      if (w > 6 && h > 5) {
        doc.setFontSize(Math.min(10, Math.max(6, Math.min(w, h) / 2.2)));
        doc.text(String(i + 1), x + w / 2, py + h / 2 + 1, { align: 'center' });
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(71, 85, 105);
      if (w > 14 && h > 12) doc.text(cm(p.w), x + w / 2, py + 2.6, { align: 'center' });
      if (h > 14) doc.text(cm(p.h), x + 2.6, py + h / 2 + doc.getTextWidth(cm(p.h)) / 2, { angle: 90 });
    });
    doc.setTextColor(0, 0, 0);

    autoTable(doc, {
      startY: oy + sh.height * escala + 6,
      theme: 'grid',
      styles: { fontSize: 8.5, cellPadding: 1.5 },
      headStyles: { fillColor: [30, 27, 75] },
      head: [['Nº', 'Peça', 'Medidas (cm)', 'Girada', 'Acabamento', 'Recortes', 'Cortada']],
      body: sh.placed.map((p, i) => {
        const peca = porId.get(p.pid);
        return [String(i + 1), p.of > 1 ? `${p.label} (${p.n}/${p.of})` : p.label, `${cm(p.w)} × ${cm(p.h)}`, p.rotated ? 'Sim' : '-', peca ? edgesText(peca) || '-' : '-', peca ? cutoutsText(peca) || '-' : '-', ''];
      }),
      columnStyles: { 0: { halign: 'center', fontStyle: 'bold', cellWidth: 10 }, 3: { halign: 'center' }, 6: { cellWidth: 16 } },
      // desenha a caixinha de marcar na coluna "Cortada"
      didDrawCell: (d) => {
        if (d.section === 'body' && d.column.index === 6) doc.rect(d.cell.x + d.cell.width / 2 - 2, d.cell.y + d.cell.height / 2 - 2, 4, 4);
      }
    });
  }

  doc.save(`Plano-de-corte_${nomeArquivo(quote.quote_number)}.pdf`);
}
