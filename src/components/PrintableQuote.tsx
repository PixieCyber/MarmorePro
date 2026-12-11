import React from 'react';
import { Printer, Download, ArrowLeft, Pencil, Scissors } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Quote, Company } from '../types';
import { formatCurrency, formatDate, formatArea, formatCustomerAddress } from '../utils/formatters';
import { logoUrl } from '../assets';

interface PrintableQuoteProps {
  quote: Quote;
  company?: Company | null;
  onBack: () => void;
}

export const PrintableQuote: React.FC<PrintableQuoteProps> = ({ quote, company, onBack }) => {
  const navigate = useNavigate();
  const { can } = useAuth();
  const editable = can('quotes:write') && quote.status !== 'CANCELADO' && quote.status !== 'CONCLUIDO';
  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    // Carregado sob demanda: jsPDF é pesado e só é usado ao baixar o PDF.
    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    const activeCompany = company || quote.company;

    // Header Company
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(20, 20, 20);
    doc.text(activeCompany?.trade_name || activeCompany?.name || '', 14, 20);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(80, 80, 80);
    const c = activeCompany;
    const line1 = [c?.document ? `CNPJ: ${c.document}` : '', c?.phone ? `Tel: ${c.phone}` : ''].filter(Boolean).join(' | ');
    const line2 = [[c?.address, c?.number].filter(Boolean).join(', '), c?.neighborhood, c?.city ? `${c.city}${c.state ? '/' + c.state : ''}` : ''].filter(Boolean).join(' - ');
    if (line1) doc.text(line1, 14, 26);
    if (line2) doc.text(line2, 14, 31);
    if (c?.email) doc.text(`E-mail: ${c.email}`, 14, 36);

    // Document Title Banner
    doc.setFillColor(30, 41, 59); // Slate 800
    doc.rect(14, 42, 182, 10, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    doc.text(`ORÇAMENTO DE FORNECIMENTO Nº ${quote.quote_number}`, 18, 48.5);

    // Customer Box
    doc.setDrawColor(220, 220, 220);
    doc.setFillColor(248, 250, 252);
    doc.rect(14, 55, 182, 32, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text('DADOS DO CLIENTE / OBRA:', 18, 61);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(60, 60, 60);
    doc.text(`Cliente: ${quote.customer?.name || 'Cliente'}`, 18, 67);
    doc.text(`CPF/CNPJ: ${quote.customer?.document || 'Não informado'}`, 18, 72);
    doc.text(`Telefone: ${quote.customer?.phone || quote.customer?.whatsapp || '-'}`, 18, 77);

    doc.text(`Data Emissão: ${formatDate(quote.issue_date)}`, 120, 67);
    doc.text(`Validade da Proposta: ${formatDate(quote.expiration_date)}`, 120, 72);
    doc.text(`Prazo de Entrega: ${quote.delivery_deadline || 'A combinar'}`, 120, 77);
    const enderecoObra = formatCustomerAddress(quote.customer) || 'A combinar no ato da medição';
    const linhasEndereco = doc.splitTextToSize(`Endereço da Obra: ${enderecoObra}`, 172) as string[];
    doc.text(linhasEndereco.slice(0, 2), 18, 82.5);

    // Items Table
    const tableBody = (quote.items || []).map((item, index) => [
      String(index + 1).padStart(2, '0'),
      item.description,
      item.material_name || 'Granito',
      String(item.quantity),
      formatCurrency(item.unit_price),
      formatCurrency(item.total_price)
    ]);

    autoTable(doc, {
      startY: 91,
      head: [['Item', 'Descrição da Peça', 'Material', 'Qtd', 'Vlr Unit', 'Total']],
      body: tableBody,
      theme: 'grid',
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontSize: 8,
        fontStyle: 'bold'
      },
      bodyStyles: {
        fontSize: 8,
        textColor: [40, 40, 40]
      },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 74 },
        2: { cellWidth: 46 },
        3: { cellWidth: 13, halign: 'center' },
        4: { cellWidth: 21, halign: 'right' },
        5: { cellWidth: 22, halign: 'right' }
      }
    });

    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 150;

    // Totals Box
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(220, 220, 220);
    doc.rect(120, finalY + 5, 76, 26, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(60, 60, 60);
    doc.text('Subtotal das Peças:', 124, finalY + 11);
    doc.text(formatCurrency(quote.final_total - (quote.freight_cost || 0)), 190, finalY + 11, { align: 'right' });

    doc.text(`Frete / Transporte (${quote.freight_mode}):`, 124, finalY + 17);
    doc.text(formatCurrency(quote.freight_cost || 0), 190, finalY + 17, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text('VALOR TOTAL:', 124, finalY + 25);
    doc.text(formatCurrency(quote.final_total), 190, finalY + 25, { align: 'right' });

    // Terms & Payment Box
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(220, 220, 220);
    doc.rect(14, finalY + 5, 102, 26, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text('CONDIÇÕES COMERCIAIS & PAGAMENTO:', 18, finalY + 11);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(70, 70, 70);
    doc.text(`Forma: ${quote.payment_terms || 'Sinal de 50% e restante na entrega'}`, 18, finalY + 17);
    doc.text(`Instalação: ${quote.installation_included ? 'Inclusa pela marmoraria' : 'Não inclusa (por conta do cliente)'}`, 18, finalY + 23);

    // Notes
    if (quote.notes) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text('Observações:', 14, finalY + 36);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(doc.splitTextToSize(quote.notes, 182), 14, finalY + 41);
    }

    // Signatures
    const sigY = Math.min(270, finalY + 55);
    doc.setDrawColor(180, 180, 180);
    doc.line(20, sigY, 90, sigY);
    doc.line(120, sigY, 190, sigY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(40, 40, 40);
    doc.text(activeCompany?.trade_name || activeCompany?.name || '', 55, sigY + 4, { align: 'center' });
    doc.text('Aceite do Cliente / Contratante', 155, sigY + 4, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 100, 100);
    doc.text('Responsável Técnico', 55, sigY + 8, { align: 'center' });
    doc.text('Data do Aceite: ____/____/2026', 155, sigY + 8, { align: 'center' });

    // Save
    doc.save(`${quote.quote_number}_${(quote.customer?.name || 'Cliente').replace(/\s+/g, '_')}.pdf`);
  };

  const activeCompany = company || quote.company;

  return (
    <div className="space-y-6">
      {/* Top Controls Bar (Hidden during print) */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs print:hidden">
        <button
          onClick={onBack}
          className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar para Lista</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {editable && (
            <button onClick={() => navigate(`/orcamentos/${quote.id}/editar`)} className="btn-secondary !px-3.5 !py-2 text-xs">
              <Pencil className="w-4 h-4" /> Editar
            </button>
          )}
          <button onClick={() => navigate(`/orcamentos/${quote.id}/plano-de-corte`)} className="btn-secondary !px-3.5 !py-2 text-xs">
            <Scissors className="w-4 h-4" /> Plano de corte
          </button>
          <button
            onClick={handleDownloadPdf}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-600" />
            <span>Baixar PDF Oficial</span>
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir Orçamento</span>
          </button>
        </div>
      </div>

      {/* Sheet Printable Document Container */}
      <div className="bg-white p-8 sm:p-12 rounded-xl border border-slate-200 shadow-sm max-w-4xl mx-auto print:p-0 print:border-none print:shadow-none text-slate-900">
        
        {/* Document Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start pb-6 border-b border-slate-200 gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
              <img 
                src={company?.logo || logoUrl} 
                alt="Logo Marmoraria" 
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-slate-950">
                {activeCompany?.trade_name || activeCompany?.name || ''}
              </h2>
              {activeCompany?.document && (
                <p className="text-xs text-slate-600">CNPJ: <span className="font-mono">{activeCompany.document}</span></p>
              )}
              {activeCompany?.address && (
                <p className="text-xs text-slate-600">
                  {[activeCompany.address, activeCompany.number].filter(Boolean).join(', ')}
                  {activeCompany.neighborhood ? ` - ${activeCompany.neighborhood}` : ''}
                  {activeCompany.city ? `, ${activeCompany.city}${activeCompany.state ? `/${activeCompany.state}` : ''}` : ''}
                </p>
              )}
              {(activeCompany?.phone || activeCompany?.email) && (
                <p className="text-xs text-slate-600">
                  {activeCompany?.phone && <>Tel: <span className="font-mono">{activeCompany.phone}</span></>}
                  {activeCompany?.phone && activeCompany?.email ? ' | ' : ''}
                  {activeCompany?.email}
                </p>
              )}
            </div>
          </div>

          <div className="text-left sm:text-right bg-slate-50 sm:bg-transparent p-3 sm:p-0 rounded-lg sm:rounded-none w-full sm:w-auto border sm:border-none border-slate-200">
            <div className="text-xs font-mono font-semibold text-slate-500 uppercase tracking-wider">
              Orçamento de Fornecimento
            </div>
            <div className="text-xl font-extrabold font-mono text-slate-900 mt-0.5">
              {quote.quote_number}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Emissão: <span className="font-mono font-medium text-slate-700">{formatDate(quote.issue_date)}</span>
            </div>
            <div className="text-xs text-slate-500">
              Validade: <span className="font-mono font-medium text-slate-700">{formatDate(quote.expiration_date)}</span>
            </div>
          </div>
        </div>

        {/* Customer Information Block */}
        <div className="mt-6 bg-slate-50/80 rounded-lg border border-slate-200 p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
            Dados do Cliente / Obra
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-y-2 gap-x-4 text-xs">
            <div>
              <span className="text-slate-500">Cliente: </span>
              <strong className="text-slate-900">{quote.customer?.name}</strong>
            </div>
            <div>
              <span className="text-slate-500">CPF/CNPJ: </span>
              <span className="font-mono text-slate-800">{quote.customer?.document || 'Não informado'}</span>
            </div>
            <div>
              <span className="text-slate-500">Telefone: </span>
              <span className="font-mono text-slate-800">{quote.customer?.phone || quote.customer?.whatsapp || '-'}</span>
            </div>
            <div className="sm:col-span-2">
              <span className="text-slate-500">Endereço da Obra: </span>
              <span className="text-slate-800">
                {formatCustomerAddress(quote.customer) || 'A combinar no ato da medição'}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Prazo de Entrega: </span>
              <strong className="text-slate-800">{quote.delivery_deadline || 'Até 10 dias úteis'}</strong>
            </div>
          </div>
        </div>

        {/* Pieces / Items Table */}
        <div className="mt-6">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Discriminação das Peças e Serviços
            </h3>
            <span className="text-[11px] text-slate-500">
              Total de itens: {quote.items?.length || 0}
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-900 text-white font-medium">
                  <th className="py-2.5 px-3 w-10 text-center font-mono">#</th>
                  <th className="py-2.5 px-3">Descrição da Peça</th>
                  <th className="py-2.5 px-3">Material</th>
                  <th className="py-2.5 px-3 text-center print:hidden">Medidas (cm)</th>
                  <th className="py-2.5 px-3 text-right print:hidden">Área Total</th>
                  <th className="py-2.5 px-3 text-center">Qtd</th>
                  <th className="py-2.5 px-3 text-right">Unitário</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-700">
                {quote.items?.map((item, idx) => (
                  <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                    <td className="py-2.5 px-3 text-center font-mono text-slate-500">{String(idx + 1).padStart(2, '0')}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{item.description}</div>
                      {item.notes && <div className="text-[11px] text-slate-500 italic mt-0.5">{item.notes}</div>}
                      {/* Detailed finishes & services pill list */}
                      {(item.finishes?.length > 0 || item.services?.length > 0) && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {item.finishes?.map((f, fi) => (
                            <span key={fi} className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded border border-slate-200">
                              + {f.name} ({f.applied_quantity ?? f.quantity} {f.unit})
                            </span>
                          ))}
                          {item.services?.map((s, si) => (
                            <span key={si} className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded border border-slate-200">
                              + {s.name} ({s.applied_quantity ?? s.quantity} {s.unit})
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-800">{item.material_name || 'Granito'}</td>
                    <td className="py-2.5 px-3 text-center font-mono text-slate-700 print:hidden">
                      {item.length_cm} × {item.width_cm} cm
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-700 print:hidden">
                      {formatArea(item.total_area_m2)}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono font-medium text-slate-900">
                      {item.quantity}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                      {formatCurrency(item.unit_price)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                      {formatCurrency(item.total_price)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Commercial Conditions and Totals */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          {/* Commercial Conditions */}
          <div className="bg-slate-50 rounded-lg border border-slate-200 p-4 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Condições de Fornecimento
            </h4>
            <div className="space-y-1.5 text-xs text-slate-700">
              <div>
                <span className="text-slate-500">Condições de Pagamento: </span>
                <strong className="text-slate-900">{quote.payment_terms || 'Sinal de 50% e restante na entrega'}</strong>
              </div>
              <div>
                <span className="text-slate-500">Instalação Técnica: </span>
                <strong className={quote.installation_included ? 'text-emerald-700' : 'text-slate-700'}>
                  {quote.installation_included ? 'Inclusa no valor total' : 'Não inclusa (retirada na marmoraria)'}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Frete / Entrega: </span>
                <span>{quote.freight_mode === 'FIXO' ? 'Frete fixo' : quote.freight_mode === 'POR_KM' ? 'Frete por quilometragem' : 'Frete especial'}</span>
              </div>
              {quote.payments && quote.payments.length > 0 && (
                <div className="pt-2 border-t border-slate-200">
                  <div className="text-[11px] font-semibold text-slate-600 mb-1">Previsão das Parcelas:</div>
                  <div className="space-y-1">
                    {quote.payments.map((p, pi) => (
                      <div key={pi} className="flex justify-between text-[11px] font-mono">
                        <span className="text-slate-600">{p.description} (Venc: {formatDate(p.due_date)})</span>
                        <span className="font-semibold text-slate-900">{formatCurrency(p.amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Financial Totals Box */}
          <div className="bg-slate-900 text-white rounded-lg p-5 space-y-3">
            <div className="flex justify-between text-xs text-slate-300">
              <span>Subtotal das Peças:</span>
              <span className="font-mono font-medium">{formatCurrency(quote.final_total - (quote.freight_cost || 0))}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-300">
              <span>Frete e Logística:</span>
              <span className="font-mono font-medium">{formatCurrency(quote.freight_cost || 0)}</span>
            </div>
            <div className="pt-3 border-t border-slate-700/80 flex justify-between items-baseline">
              <div>
                <div className="text-xs uppercase font-semibold text-slate-400">Total do Orçamento</div>
                <div className="text-[10px] text-slate-400">Com impostos e acabamentos inclusos</div>
              </div>
              <div className="text-2xl font-extrabold font-mono text-emerald-400">
                {formatCurrency(quote.final_total)}
              </div>
            </div>
          </div>
        </div>

        {/* Notes */}
        {quote.notes && (
          <div className="mt-6 p-4 rounded-lg bg-amber-50/60 border border-amber-200 text-xs text-amber-900">
            <span className="font-bold">Observações Importantes: </span>
            {quote.notes}
          </div>
        )}

        {/* Signatures */}
        <div className="mt-12 pt-8 border-t border-slate-200 grid grid-cols-2 gap-12 text-center text-xs">
          <div>
            <div className="border-b border-slate-400 pb-1 w-3/4 mx-auto font-medium text-slate-900">
              {activeCompany?.trade_name || activeCompany?.name || ''}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">Responsável Técnico</p>
          </div>
          <div>
            <div className="border-b border-slate-400 pb-1 w-3/4 mx-auto font-medium text-slate-900">
              {quote.customer?.name}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">Aceite do Cliente (Data: ____/____/________)</p>
          </div>
        </div>

      </div>

      {/* Pagamentos e histórico (não saem na impressão) */}
      {((quote.payments?.length ?? 0) > 0 || (quote.history?.length ?? 0) > 0) && (
        <div className="mx-auto grid max-w-4xl gap-4 print:hidden md:grid-cols-2">
          {(quote.payments?.length ?? 0) > 0 && (
            <section className="card p-4">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-700">Plano de pagamento</h3>
              <ul className="divide-y divide-slate-100 text-sm">
                {quote.payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                    <div><p className="font-medium text-slate-800">{p.description}</p><p className="text-xs text-slate-500">Vence em {formatDate(p.due_date)}</p></div>
                    <div className="text-right"><p className="font-mono font-semibold">{formatCurrency(p.amount)}</p><p className="text-[11px] text-slate-500">{p.status}</p></div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {(quote.history?.length ?? 0) > 0 && (
            <section className="card p-4">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-700">Histórico</h3>
              <ul className="space-y-2 text-sm">
                {quote.history!.map((h) => (
                  <li key={h.id} className="border-l-2 border-emerald-500 pl-3">
                    <p className="text-slate-800">{h.summary || h.action}</p>
                    <p className="text-[11px] text-slate-500">{formatDate(h.created_at)}{h.user_name ? ` · ${h.user_name}` : ''}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
