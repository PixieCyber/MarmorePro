import React from 'react';
import { BookOpen, Database, Code2, Layers, CheckCircle2, ShieldCheck, Box } from 'lucide-react';

export const StockDocsPage: React.FC = () => {
  return (
    <div className="space-y-6 max-w-5xl">
      <div className="bg-white p-6 rounded-xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Documentação da Arquitetura & Módulo de Chapas / Retalhos
            </h2>
            <p className="text-xs text-slate-500">
              Especificações técnicas, fórmulas matemáticas da marmoraria e integridade do banco MySQL
            </p>
          </div>
        </div>
      </div>

      {/* Grid of Docs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Module 1: Relational Architecture */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Database className="w-4 h-4 text-emerald-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              1. Banco de Dados MySQL Normalizado
            </h3>
          </div>
          <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
            <p>
              O sistema conta com schema SQL completo em <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-[11px]">/database/migrations/001_initial_schema.sql</code> estruturado em 3ª Forma Normal (3NF):
            </p>
            <ul className="list-disc list-inside space-y-1 text-slate-700">
              <li><strong className="text-slate-900">users</strong>: Controle de credenciais criptografadas e papéis (ADMIN, ORCAMENTISTA, VENDEDOR).</li>
              <li><strong className="text-slate-900">customers</strong>: Dados cadastrais, documentos e histórico de obras.</li>
              <li><strong className="text-slate-900">quotes & quote_items</strong>: Peças discriminadas com dimensões em centímetros, área em m² e custos de insumo.</li>
              <li><strong className="text-slate-900">quote_item_services</strong>: Vínculo N:N de acabamentos, recortes e furos por peça.</li>
              <li><strong className="text-slate-900">payments & installations</strong>: Fluxo de recebimentos e logística de montagem.</li>
              <li><strong className="text-slate-900">audit_logs</strong>: Trilha de conformidade e auditoria de ações.</li>
            </ul>
          </div>
        </div>

        {/* Module 2: Precision Financial Calculation Engine */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Code2 className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              2. Motor de Cálculo Centralizado
            </h3>
          </div>
          <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
            <p>
              Toda a regra de negócio está encapsulada no serviço <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-[11px]">/backend/src/services/quoteCalculator.ts</code>, protegido por testes unitários:
            </p>
            <ul className="list-disc list-inside space-y-1 text-slate-700">
              <li><strong>Área da Peça</strong>: <code>area_m2 = (comprimento_cm × largura_cm) / 10000</code></li>
              <li><strong>Custo de Pedra</strong>: <code>area_total_m2 × preco_m2_material</code></li>
              <li><strong>Formação por Margem</strong>: <code>Preço = Custo / (1 - (Margem / 100))</code></li>
              <li><strong>Formação por Markup</strong>: <code>Preço = Custo × FatorMarkup</code></li>
              <li><strong>Arredondamento Decimal</strong>: Todas as parcelas usam <code>roundCurrency</code> para evitar dispersão de centavos.</li>
            </ul>
          </div>
        </div>

        {/* Module 3: Slabs & Offcut Management Module (Chapas e Retalhos) */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs space-y-3 md:col-span-2">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Box className="w-4 h-4 text-amber-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              3. Módulo de Estoque: Chapas Inteiras & Retalhos Aproveitáveis
            </h3>
          </div>
          <div className="text-xs text-slate-600 space-y-3 leading-relaxed">
            <p>
              Para o controle de perdas e aproveitamento máximo das rochas ornamentais na marmoraria, o sistema contempla o modelo de estoque bipartido:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg bg-amber-50/60 border border-amber-200">
                <h4 className="font-bold text-amber-900 text-xs mb-1">Chapas Inteiras (Slabs)</h4>
                <p className="text-[11px] text-amber-800">
                  Cadastradas por lote/bloco com medidas brutas (ex: 280 × 160 cm = 4,48 m²). Ao cortar peças maiores como bancadas de ilha ou tampos de cozinha, a chapa é consumida e as sobras são enviadas ao banco de retalhos.
                </p>
              </div>

              <div className="p-4 rounded-lg bg-emerald-50/60 border border-emerald-200">
                <h4 className="font-bold text-emerald-900 text-xs mb-1">Retalhos & Sobras (Offcuts)</h4>
                <p className="text-[11px] text-emerald-800">
                  Pedaços aproveitáveis (ex: 110 × 25 cm para soleiras e peitoris). Permitem orçar itens pequenos sem a necessidade de comprar ou consumir uma chapa nova, aumentando a margem líquida de lucro da marmoraria.
                </p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-[11px] font-mono text-slate-700">
              <strong>Fator de Perda (Waste Factor):</strong> Em cortes irregulares, o sistema aplica índice de perda configurável (10% a 25%), garantindo que a marmoraria nunca sofra prejuízo ao fatiar pedras de alta dureza ou veios diagonais.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
