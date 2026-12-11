import { nomeArquivo } from './planPdf';
import type { LabelData } from './labels';

const COLUNAS = 3;
const LINHAS = 8;
const MARGEM = 5;

/** Gera e baixa as etiquetas: 24 por página A4 (3 × 8), uma por peça cortada. */
export async function downloadLabelsPdf(labels: LabelData[], quoteNumber: string): Promise<void> {
  const { default: jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const larg = (210 - 2 * MARGEM) / COLUNAS;
  const alt = (297 - 2 * MARGEM) / LINHAS;
  const porPagina = COLUNAS * LINHAS;

  labels.forEach((l, i) => {
    if (i > 0 && i % porPagina === 0) doc.addPage();
    const pos = i % porPagina;
    const x = MARGEM + (pos % COLUNAS) * larg;
    const y = MARGEM + Math.floor(pos / COLUNAS) * alt;

    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.2);
    doc.setLineDashPattern([1, 1], 0);
    doc.rect(x, y, larg, alt);
    doc.setLineDashPattern([], 0);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(`Nº ${l.n} · Chapa ${l.sheet}/${l.sheetCount}${l.rotated ? ' · girada' : ''}`, x + 2, y + 5);

    doc.setFontSize(8);
    const nome = (doc.splitTextToSize(l.name, larg - 4) as string[]).slice(0, 2);
    doc.text(nome, x + 2, y + 10);

    doc.setFontSize(13);
    doc.text(l.size, x + 2, y + 19);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    const extras = [l.edges ? `Acab.: ${l.edges}` : '', l.cutouts ? `Recortes: ${l.cutouts}` : ''].filter(Boolean).join(' · ');
    if (extras) doc.text((doc.splitTextToSize(extras, larg - 4) as string[]).slice(0, 2), x + 2, y + 24);

    doc.setTextColor(71, 85, 105);
    doc.text(`${l.customer} · ${l.quote}`.slice(0, 46), x + 2, y + alt - 2.5);
  });

  doc.save(`Etiquetas_${nomeArquivo(quoteNumber)}.pdf`);
}
