import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, FileDown, Hand, Plus, Printer, RefreshCw, RotateCw, Save, Tags, Trash2, Undo2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useUi } from '../context/UiContext';
import { api } from '../services/api';
import type { Offcut, Quote } from '../types';
import { CmField } from '../cutting/CmField';
import { PlanSvg } from '../cutting/PlanSvg';
import { ALGORITMOS, optimize } from '../cutting/optimizer';
import { applyManual, allConflicts, snapshotLayout, type ManualLayout } from '../cutting/manual';
import { LADOS, TIPOS_RECORTE, cutoutsText, edgeMeters, edgesText, totalCutouts, totalEdgeMeters } from '../cutting/finish';
import { piecesFromQuote } from '../cutting/pieces';
import type { AlgorithmId, CutoutKind, Edge, Grain, Piece, StockSheet } from '../cutting/types';
import { sheetRows, totalPieces } from '../cutting/printList';
import { cm, m2, pct, uid } from '../cutting/units';
import { defaultPricePerM2, planCost } from '../cutting/cost';
import { labelRows } from '../cutting/labels';
import { errorMessage, formatCurrency, formatCustomerAddress, formatDate, localDateIso } from '../utils/formatters';

interface Config {
  sheetWidth: number; // mm
  sheetHeight: number; // mm
  kerf: number; // mm
  trim: number; // mm
  algorithm: AlgorithmId;
  grain: Grain;
}

const CONFIG_PADRAO: Config = { sheetWidth: 3000, sheetHeight: 1800, kerf: 4, trim: 10, algorithm: 'auto', grain: 'horizontal' };

const VEIOS: { id: Grain; label: string }[] = [
  { id: 'horizontal', label: 'Horizontal (ao longo da largura)' },
  { id: 'vertical', label: 'Vertical (ao longo da altura)' },
  { id: 'none', label: 'Sem veio' }
];

export const CuttingPlanPage: React.FC<{ quote: Quote }> = ({ quote }) => {
  const navigate = useNavigate();
  const { toast, confirm } = useUi();
  const [config, setConfig] = useState<Config>(CONFIG_PADRAO);
  const [pieces, setPieces] = useState<Piece[]>(() => piecesFromQuote(quote));
  const [extras, setExtras] = useState<StockSheet[]>([]);
  const [estoque, setEstoque] = useState<Offcut[]>([]);
  const [baixado, setBaixado] = useState(false);
  const [cotas, setCotas] = useState(true);
  const [precoM2, setPrecoM2] = useState<number>(() => defaultPricePerM2(quote));
  const [manual, setManual] = useState<ManualLayout | null>(null);
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [aba, setAba] = useState(0);
  const [busy, setBusy] = useState(false);

  // Se já existe um plano salvo para este orçamento, ele substitui o estado inicial.
  useEffect(() => {
    let vivo = true;
    api
      .getCuttingPlan(quote.id)
      .then((plan) => {
        if (!vivo || !plan) return;
        setConfig({
          sheetWidth: Math.round(plan.config.sheet_width_cm * 10),
          sheetHeight: Math.round(plan.config.sheet_height_cm * 10),
          kerf: plan.config.kerf_mm,
          trim: plan.config.trim_mm,
          algorithm: plan.config.algorithm as AlgorithmId,
          grain: (plan.config.grain as Grain | undefined) ?? 'horizontal'
        });
        setExtras(
          (plan.config.extra_sheets ?? []).map((e) => ({ id: e.id, stockId: e.stock_id, label: e.label, width: e.width_mm, height: e.height_mm, qty: e.qty, grain: e.grain as Grain }))
        );
        setBaixado(plan.config.stock_deducted === true);
        setPrecoM2(plan.config.price_per_m2 ?? defaultPricePerM2(quote));
        setManual(plan.config.manual_layout ?? null);
        setPieces(plan.pieces as Piece[]);
        setSaved(true);
      })
      .catch((err) => toast('error', errorMessage(err)));
    return () => {
      vivo = false;
    };
  }, [quote, toast]);

  const carregarEstoque = useCallback(async () => {
    try {
      setEstoque(await api.getOffcuts());
    } catch (err) {
      toast('error', errorMessage(err));
    }
  }, [toast]);
  useEffect(() => {
    void carregarEstoque();
  }, [carregarEstoque]);

  const automatico = useMemo(
    () =>
      optimize({
        sheet: { width: config.sheetWidth, height: config.sheetHeight },
        grain: config.grain,
        extraSheets: extras,
        pieces,
        kerf: config.kerf,
        trim: config.trim,
        algorithm: config.algorithm
      }),
    [config, pieces, extras]
  );
  const result = useMemo(() => (manual ? applyManual(automatico, manual) : automatico), [automatico, manual]);
  const conflitos = useMemo(() => (manual ? allConflicts(result, config.kerf, config.trim) : new Set<string>()), [manual, result, config.kerf, config.trim]);
  const custo = useMemo(() => planCost(result, precoM2), [result, precoM2]);
  const metrosAcabamento = totalEdgeMeters(pieces);
  const recortes = totalCutouts(pieces);
  const totalRecortes = recortes.cuba + recortes.cooktop + recortes.outro;
  const sheetAtiva = result.sheets[Math.min(aba, Math.max(result.sheets.length - 1, 0))];

  /** Mudou algo que altera o cálculo: o ajuste manual deixa de valer e volta ao automático. */
  const voltarAoAutomatico = () => {
    setManual(null);
    setSelecionada(null);
  };
  const mudarConfig = (patch: Partial<Config>) => {
    voltarAoAutomatico();
    setConfig((c) => ({ ...c, ...patch }));
    setSaved(false);
  };
  const mudarExtra = (id: string, patch: Partial<StockSheet>) => {
    voltarAoAutomatico();
    setExtras((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    setSaved(false);
  };
  const mudarPeca = (id: string, patch: Partial<Piece>) => {
    const afetaCalculo = 'width' in patch || 'height' in patch || 'qty' in patch || 'rotate' in patch;
    if (afetaCalculo) voltarAoAutomatico();
    setPieces((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    setSaved(false);
  };

  const alternarLado = (p: Piece, lado: Edge) => {
    const atual = p.edges ?? [];
    const edges = atual.includes(lado) ? atual.filter((e) => e !== lado) : [...atual, lado];
    mudarPeca(p.id, { edges });
  };
  const qtdRecorte = (p: Piece, kind: CutoutKind): number => (p.cutouts ?? []).find((c) => c.kind === kind)?.qty ?? 0;
  const definirRecorte = (p: Piece, kind: CutoutKind, valor: number) => {
    const qty = Math.max(0, Math.min(50, Math.round(valor) || 0));
    const outros = (p.cutouts ?? []).filter((c) => c.kind !== kind);
    mudarPeca(p.id, { cutouts: qty > 0 ? [...outros, { kind, qty }] : outros });
  };

  /** Copia uma sobra do estoque para este plano (o plano guarda a medida e a ligação com o estoque). */
  const usarDoEstoque = (o: Offcut) => {
    voltarAoAutomatico();
    setExtras((l) => [...l, { id: uid(), stockId: o.id, label: o.label, width: o.width_mm, height: o.height_mm, qty: Math.min(o.qty, 1), grain: o.grain }]);
    setSaved(false);
  };

  /** Quantas sobras do estoque este plano realmente consome (conta as chapas de sobra usadas no desenho). */
  const consumo = useMemo(() => {
    const porId = new Map<string, number>();
    for (const sh of result.sheets) {
      if (!sh.fromStock) continue;
      const stockId = extras.find((e) => e.id === sh.sourceId)?.stockId;
      if (stockId) porId.set(stockId, (porId.get(stockId) ?? 0) + 1);
    }
    return [...porId.entries()].map(([id, qty]) => ({ id, qty }));
  }, [result, extras]);

  const darBaixa = async () => {
    if (!saved) {
      toast('error', 'Salve o plano antes de dar baixa no estoque.');
      return;
    }
    if (!(await confirm({ title: 'Dar baixa no estoque?', message: `${consumo.reduce((n, c) => n + c.qty, 0)} sobra(s) usada(s) neste plano serão descontadas do estoque.` }))) return;
    try {
      await api.consumeOffcuts(consumo);
      setBaixado(true);
      await salvar(true);
      await carregarEstoque();
    } catch (err) {
      toast('error', errorMessage(err));
    }
  };

  /** Guarda no estoque as sobras (retângulos tracejados) com pelo menos 30 × 30 cm. */
  const guardarSobras = async () => {
    const minimo = 300;
    const novas = result.sheets.flatMap((sh) =>
      sh.offcuts.filter((o) => o.w >= minimo && o.h >= minimo).map((o) => ({ sh, o }))
    );
    if (novas.length === 0) {
      toast('error', 'Nenhuma sobra com pelo menos 30 × 30 cm neste plano.');
      return;
    }
    if (!(await confirm({ title: 'Guardar sobras no estoque?', message: `${novas.length} sobra(s) de 30 × 30 cm ou mais serão cadastradas.` }))) return;
    try {
      for (const { sh, o } of novas) {
        await api.createOffcut({
          label: `Sobra ${quote.quote_number} · chapa ${sh.index}`,
          width_mm: Math.round(o.w),
          height_mm: Math.round(o.h),
          qty: 1,
          grain: sh.grain,
          notes: `Orçamento ${quote.quote_number}`
        });
      }
      toast('success', `${novas.length} sobra(s) guardada(s) no estoque.`);
      await carregarEstoque();
    } catch (err) {
      toast('error', errorMessage(err));
    }
  };

  const baixarPdf = async () => {
    if (conflitos.size > 0) {
      toast('error', 'Há peças em conflito (vermelho). Ajuste antes de gerar o PDF.');
      return;
    }
    try {
      const { downloadPlanPdf } = await import('../cutting/planPdf');
      await downloadPlanPdf({
        quote,
        sheetWidth: config.sheetWidth,
        sheetHeight: config.sheetHeight,
        kerf: config.kerf,
        trim: config.trim,
        grain: config.grain,
        pieces,
        result,
        pricePerM2: precoM2,
        cost: custo
      });
    } catch (err) {
      toast('error', errorMessage(err));
    }
  };

  const baixarEtiquetas = async () => {
    const etiquetas = labelRows(result, pieces, quote.customer?.name ?? '-', quote.quote_number);
    if (etiquetas.length === 0) {
      toast('error', 'Não há peças posicionadas para gerar etiquetas.');
      return;
    }
    try {
      const { downloadLabelsPdf } = await import('../cutting/labelsPdf');
      await downloadLabelsPdf(etiquetas, quote.quote_number);
    } catch (err) {
      toast('error', errorMessage(err));
    }
  };

  const ativarManual = () => {
    setManual(snapshotLayout(automatico));
    setSaved(false);
  };
  const moverPeca = (key: string, x: number, y: number) => {
    setManual((m) => (m && m[key] ? { ...m, [key]: { ...m[key], x, y } } : m));
    setSaved(false);
  };
  const girarSelecionada = () => {
    if (!manual || !selecionada || !manual[selecionada]) return;
    const pid = selecionada.split('#')[0];
    if (!pieces.find((p) => p.id === pid)?.rotate) {
      toast('error', 'Esta peça não pode girar (veio da pedra).');
      return;
    }
    setManual({ ...manual, [selecionada]: { ...manual[selecionada], rotated: !manual[selecionada].rotated } });
    setSaved(false);
  };
  const levarParaChapa = (n: number) => {
    if (!manual || !selecionada || !manual[selecionada]) return;
    setManual({ ...manual, [selecionada]: { ...manual[selecionada], sheet: n, x: config.trim, y: config.trim } });
    setAba(n - 1);
    setSaved(false);
  };

  const recarregar = async () => {
    if (!(await confirm({ title: 'Recarregar peças do orçamento?', message: 'As peças atuais serão substituídas pelas do orçamento.' }))) return;
    voltarAoAutomatico();
    setPieces(piecesFromQuote(quote));
    setSaved(false);
  };

  const salvar = async (baixaFeita: boolean = baixado) => {
    if (conflitos.size > 0) {
      toast('error', 'Há peças fora da chapa ou sobrepostas (em vermelho). Ajuste antes de salvar.');
      return;
    }
    setBusy(true);
    try {
      await api.saveCuttingPlan(quote.id, {
        config: {
          sheet_width_cm: config.sheetWidth / 10,
          sheet_height_cm: config.sheetHeight / 10,
          kerf_mm: config.kerf,
          trim_mm: config.trim,
          algorithm: config.algorithm,
          grain: config.grain,
          extra_sheets: extras.map((e) => ({ id: e.id, label: e.label, width_mm: e.width, height_mm: e.height, qty: e.qty, grain: e.grain, ...(e.stockId ? { stock_id: e.stockId } : {}) })),
          ...(baixaFeita ? { stock_deducted: true } : {}),
          price_per_m2: precoM2,
          ...(manual ? { manual_layout: manual } : {})
        },
        pieces,
        sheet_count: result.sheetCount,
        utilization: result.utilization
      });
      setSaved(true);
      toast('success', 'Plano de corte salvo neste orçamento.');
    } catch (err) {
      toast('error', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const excluir = async () => {
    if (!(await confirm({ title: 'Excluir plano salvo?', message: 'O plano deste orçamento será apagado. As peças do orçamento não mudam.' }))) return;
    try {
      await api.deleteCuttingPlan(quote.id);
      setSaved(false);
      toast('success', 'Plano excluído.');
    } catch (err) {
      toast('error', errorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4 print:hidden">
        <button className="btn-secondary !py-2 text-xs" onClick={() => navigate(`/orcamentos/${quote.id}`)}>
          <ArrowLeft className="h-4 w-4" /> Voltar ao orçamento
        </button>
        <div className="text-sm text-slate-600">
          <strong>{quote.quote_number}</strong> · {quote.customer?.name ?? 'Cliente'}
          <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold ${saved ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
            {saved ? 'Salvo' : 'Não salvo'}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary !py-2 text-xs" onClick={baixarPdf} disabled={result.sheetCount === 0}>
            <FileDown className="h-4 w-4" /> PDF completo
          </button>
          <button className="btn-secondary !py-2 text-xs" onClick={baixarEtiquetas} disabled={result.sheetCount === 0}>
            <Tags className="h-4 w-4" /> Etiquetas
          </button>
          <button className="btn-secondary !py-2 text-xs" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Imprimir
          </button>
          {saved && (
            <button className="btn-secondary !py-2 text-xs" onClick={excluir}>
              <Trash2 className="h-4 w-4" /> Excluir plano
            </button>
          )}
          <button className="btn-primary !py-2 text-xs" onClick={() => salvar()} disabled={busy || pieces.length === 0}>
            <Save className="h-4 w-4" /> Salvar plano
          </button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[22rem_1fr]">
        <div className="space-y-5 print:hidden">
          <section className="card space-y-3 p-4">
            <h2 className="text-sm font-bold">Chapa e corte</h2>
            <div className="grid grid-cols-2 gap-3">
              <CmField label="Largura da chapa (cm)" valueMm={config.sheetWidth} onChangeMm={(v) => mudarConfig({ sheetWidth: v })} />
              <CmField label="Altura da chapa (cm)" valueMm={config.sheetHeight} onChangeMm={(v) => mudarConfig({ sheetHeight: v })} />
              <label>
                <span className="label">Disco (mm)</span>
                <input className="field" type="number" min={0} value={config.kerf} onChange={(e) => mudarConfig({ kerf: Math.max(0, Number(e.target.value) || 0) })} />
              </label>
              <label>
                <span className="label">Refilo (mm)</span>
                <input className="field" type="number" min={0} value={config.trim} onChange={(e) => mudarConfig({ trim: Math.max(0, Number(e.target.value) || 0) })} />
              </label>
            </div>
            <label className="block">
              <span className="label">Algoritmo</span>
              <select className="field" value={config.algorithm} onChange={(e) => mudarConfig({ algorithm: e.target.value as AlgorithmId })}>
                {Object.entries(ALGORITMOS).map(([id, a]) => (
                  <option key={id} value={id}>{a.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="label">Preço do m² da chapa (R$)</span>
              <input
                className="field"
                type="number"
                min={0}
                step="0.01"
                value={precoM2}
                onChange={(e) => {
                  setPrecoM2(Math.max(0, Number(e.target.value) || 0));
                  setSaved(false);
                }}
              />
            </label>
            <label className="block">
              <span className="label">Veio da chapa inteira</span>
              <select className="field" value={config.grain} onChange={(e) => mudarConfig({ grain: e.target.value as Grain })}>
                {VEIOS.map((v) => (
                  <option key={v.id} value={v.id}>{v.label}</option>
                ))}
              </select>
            </label>
          </section>

          <section className="card space-y-3 p-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold">Sobras e chapas avulsas ({extras.length})</h2>
                <p className="text-xs text-slate-500">Usadas antes de abrir chapa inteira. Serve para sobras e chapas quebradas.</p>
              </div>
              <button
                className="btn-secondary !px-2.5 !py-1.5 text-xs"
                onClick={() => {
                  voltarAoAutomatico();
                  setExtras((l) => [...l, { id: uid(), label: 'Sobra', width: 1200, height: 800, qty: 1, grain: 'horizontal' }]);
                  setSaved(false);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Adicionar
              </button>
            </div>
            {extras.map((e) => (
              <div key={e.id} className="space-y-2 rounded-lg border border-slate-200 p-3">
                <div className="flex gap-2">
                  <input className="field" value={e.label} onChange={(ev) => mudarExtra(e.id, { label: ev.target.value })} aria-label="Nome da sobra" />
                  <button className="btn-secondary !px-2" onClick={() => { voltarAoAutomatico(); setExtras((l) => l.filter((x) => x.id !== e.id)); setSaved(false); }} aria-label="Remover sobra">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <CmField label="Larg. (cm)" valueMm={e.width} onChangeMm={(v) => mudarExtra(e.id, { width: v })} />
                  <CmField label="Alt. (cm)" valueMm={e.height} onChangeMm={(v) => mudarExtra(e.id, { height: v })} />
                  <label>
                    <span className="label">Qtd.</span>
                    <input className="field" type="number" min={1} value={e.qty} onChange={(ev) => mudarExtra(e.id, { qty: Math.max(1, Math.round(Number(ev.target.value) || 1)) })} />
                  </label>
                </div>
                <select className="field" value={e.grain} onChange={(ev) => mudarExtra(e.id, { grain: ev.target.value as Grain })} aria-label="Veio da sobra">
                  {VEIOS.map((v) => (
                    <option key={v.id} value={v.id}>Veio: {v.label}</option>
                  ))}
                </select>
              </div>
            ))}
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <span className="label">Estoque de sobras</span>
              {estoque.filter((o) => o.qty > 0 && !extras.some((e) => e.stockId === o.id)).length === 0 ? (
                <p className="text-xs text-slate-500">Nenhuma sobra disponível no estoque para adicionar.</p>
              ) : (
                <select
                  className="field"
                  value=""
                  onChange={(e) => {
                    const achada = estoque.find((o) => o.id === e.target.value);
                    if (achada) usarDoEstoque(achada);
                  }}
                  aria-label="Usar sobra do estoque"
                >
                  <option value="">Usar uma sobra do estoque...</option>
                  {estoque
                    .filter((o) => o.qty > 0 && !extras.some((x) => x.stockId === o.id))
                    .map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label} · {cm(o.width_mm)} × {cm(o.height_mm)} cm ({o.qty})
                      </option>
                    ))}
                </select>
              )}
              <div className="flex flex-wrap gap-2">
                <button className="btn-secondary !py-1.5 text-xs" onClick={darBaixa} disabled={baixado || consumo.length === 0}>
                  {baixado ? 'Baixa já feita' : 'Dar baixa no estoque'}
                </button>
                <button className="btn-secondary !py-1.5 text-xs" onClick={guardarSobras} disabled={manual !== null}>
                  Guardar sobras no estoque
                </button>
              </div>
              {manual !== null && <p className="text-xs text-slate-500">Para guardar sobras, volte ao plano automático (no ajuste manual as sobras não são calculadas).</p>}
            </div>
          </section>

          <section className="card space-y-3 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Peças ({pieces.length})</h2>
              <div className="flex gap-2">
                <button className="btn-secondary !px-2.5 !py-1.5 text-xs" onClick={recarregar} title="Recarregar do orçamento">
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
                <button
                  className="btn-secondary !px-2.5 !py-1.5 text-xs"
                  onClick={() => {
                    voltarAoAutomatico();
                    setPieces((l) => [...l, { id: uid(), label: 'Peça', width: 1000, height: 500, qty: 1, rotate: true }]);
                    setSaved(false);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Adicionar
                </button>
              </div>
            </div>
            {pieces.length === 0 && <p className="text-sm text-slate-500">Este orçamento não tem peças com medidas. Adicione manualmente.</p>}
            {pieces.map((p) => (
              <div key={p.id} className="space-y-2 rounded-lg border border-slate-200 p-3">
                <div className="flex gap-2">
                  <input className="field" value={p.label} onChange={(e) => mudarPeca(p.id, { label: e.target.value })} aria-label="Nome da peça" />
                  <button className="btn-secondary !px-2" onClick={() => { voltarAoAutomatico(); setPieces((l) => l.filter((x) => x.id !== p.id)); setSaved(false); }} aria-label="Remover peça">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <CmField label="Larg. (cm)" valueMm={p.width} onChangeMm={(v) => mudarPeca(p.id, { width: v })} />
                  <CmField label="Alt. (cm)" valueMm={p.height} onChangeMm={(v) => mudarPeca(p.id, { height: v })} />
                  <label>
                    <span className="label">Qtd.</span>
                    <input className="field" type="number" min={1} value={p.qty} onChange={(e) => mudarPeca(p.id, { qty: Math.max(1, Math.round(Number(e.target.value) || 1)) })} />
                  </label>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input type="checkbox" checked={p.rotate} onChange={(e) => mudarPeca(p.id, { rotate: e.target.checked })} /> Pode girar (desmarque se o veio importa)
                </label>
                <div className="space-y-1.5 border-t border-slate-100 pt-2">
                  <span className="label">Acabamento nos lados ({edgeMeters(p).toFixed(2).replace('.', ',')} m por peça)</span>
                  <div className="flex flex-wrap gap-3 text-xs text-slate-600">
                    {LADOS.map((l) => (
                      <label key={l.id} className="flex items-center gap-1">
                        <input type="checkbox" checked={(p.edges ?? []).includes(l.id)} onChange={() => alternarLado(p, l.id)} /> {l.label}
                      </label>
                    ))}
                  </div>
                  <span className="label">Recortes</span>
                  <div className="flex flex-wrap gap-2">
                    {TIPOS_RECORTE.map((t) => (
                      <label key={t.id} className="flex items-center gap-1 text-xs text-slate-600">
                        {t.label}
                        <input
                          className="field !w-14 !px-1.5 !py-1 text-xs"
                          type="number"
                          min={0}
                          max={50}
                          value={qtdRecorte(p, t.id)}
                          onChange={(e) => definirRecorte(p, t.id, Number(e.target.value))}
                          aria-label={`Recortes de ${t.label}`}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </section>
        </div>

        <section className="card space-y-4 p-4 print:hidden">
          {result.error && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{result.error}</p>}
          {result.unplaced.length > 0 && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
              Não cabem na chapa: {result.unplaced.map((u) => `${u.label} (${cm(u.w)} × ${cm(u.h)})`).join(', ')}.
            </p>
          )}
          {result.sheetCount === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma peça posicionada ainda.</p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-500">Chapas</div><div className="text-xl font-bold">{result.sheetCount}</div></div>
                <div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-500">Aproveitamento</div><div className="text-xl font-bold">{pct(result.utilization)}</div></div>
                <div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-500">Peças (m²)</div><div className="text-xl font-bold">{m2(result.pieceArea)}</div></div>
              </div>
              <p className="text-xs text-slate-600">
                Custo das chapas inteiras: <strong>{precoM2 > 0 ? formatCurrency(custo.total) : 'informe o preço do m²'}</strong> ({custo.wholeSheets} inteira(s)
                {precoM2 > 0 && custo.perPieceM2 > 0 ? ` · ${formatCurrency(custo.perPieceM2)} por m² de peça` : ''}). Sobras do estoque não entram no custo.
              </p>
              {(metrosAcabamento > 0 || totalRecortes > 0) && (
                <p className="text-xs text-slate-600">
                  Acabamento: <strong>{metrosAcabamento.toFixed(2).replace('.', ',')} m</strong> lineares · Recortes: <strong>{totalRecortes}</strong>
                  {recortes.cuba > 0 && ` (cuba ${recortes.cuba})`}
                  {recortes.cooktop > 0 && ` (cooktop ${recortes.cooktop})`}
                  {recortes.outro > 0 && ` (outros ${recortes.outro})`}
                </p>
              )}
              <label className="flex items-center gap-2 text-xs text-slate-600 print:hidden">
                <input type="checkbox" checked={cotas} onChange={(e) => setCotas(e.target.checked)} /> Mostrar cotas (medidas) no desenho
              </label>
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-violet-200 bg-violet-50 p-3 text-xs print:hidden">
                {manual === null ? (
                  <>
                    <button className="btn-secondary !py-1.5 text-xs" onClick={ativarManual}>
                      <Hand className="h-3.5 w-3.5" /> Ajustar peças à mão
                    </button>
                    <span className="text-slate-600">Arraste as peças na chapa para organizar do seu jeito.</span>
                  </>
                ) : (
                  <>
                    <button
                      className="btn-secondary !py-1.5 text-xs"
                      onClick={() => {
                        voltarAoAutomatico();
                        setSaved(false);
                      }}
                    >
                      <Undo2 className="h-3.5 w-3.5" /> Voltar ao automático
                    </button>
                    <button className="btn-secondary !py-1.5 text-xs" onClick={girarSelecionada} disabled={!selecionada}>
                      <RotateCw className="h-3.5 w-3.5" /> Girar peça
                    </button>
                    {result.sheetCount > 1 && (
                      <select
                        className="field !w-auto !py-1.5 text-xs"
                        disabled={!selecionada}
                        value=""
                        onChange={(e) => levarParaChapa(Number(e.target.value))}
                        aria-label="Levar a peça para outra chapa"
                      >
                        <option value="">Levar para a chapa...</option>
                        {result.sheets.map((sh) => (
                          <option key={sh.index} value={sh.index}>Chapa {sh.index}</option>
                        ))}
                      </select>
                    )}
                    <span className={conflitos.size > 0 ? 'font-semibold text-rose-700' : 'text-slate-600'}>
                      {conflitos.size > 0 ? `${conflitos.size} peça(s) em conflito (vermelho)` : selecionada ? 'Arraste a peça selecionada.' : 'Clique numa peça e arraste.'}
                    </span>
                  </>
                )}
              </div>
              <div className="flex flex-wrap gap-2 print:hidden">
                {result.sheets.map((s, i) => (
                  <button key={s.index} onClick={() => setAba(i)} className={i === aba ? 'btn-primary !py-1.5 text-xs' : 'btn-secondary !py-1.5 text-xs'}>
                    Chapa {s.index}{s.fromStock ? ` · ${s.label}` : ''}
                  </button>
                ))}
              </div>
              {sheetAtiva && (
                <>
                  <PlanSvg
                    sheet={{ width: sheetAtiva.width, height: sheetAtiva.height }}
                    plan={sheetAtiva}
                    cotas={cotas}
                    editable={manual !== null}
                    kerf={config.kerf}
                    trim={config.trim}
                    selected={selecionada}
                    conflicts={conflitos}
                    onSelect={setSelecionada}
                    onMove={moverPeca}
                  />
                  <p className="text-xs text-slate-500">
                    Chapa {sheetAtiva.index} ({sheetAtiva.fromStock ? sheetAtiva.label : 'inteira'}, {cm(sheetAtiva.width)} × {cm(sheetAtiva.height)} cm): {sheetAtiva.placed.length} peças · aproveitamento {pct(sheetAtiva.utilization)} · linhas tracejadas = sobras.
                  </p>
                </>
              )}
            </>
          )}
        </section>
      </div>

      {/* Folha impressa para o marmorista: só aparece ao imprimir. */}
      <div className="hidden text-slate-900 print:block">
        <header className="mb-4 border-b-2 border-slate-800 pb-3">
          <h1 className="text-xl font-bold">Plano de corte · Orçamento {quote.quote_number}</h1>
          <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
            <div><strong>Cliente:</strong> {quote.customer?.name ?? '-'}</div>
            <div><strong>Data:</strong> {formatDate(localDateIso())}</div>
            <div className="col-span-2"><strong>Endereço da obra:</strong> {formatCustomerAddress(quote.customer) || 'Não informado'}</div>
            <div><strong>Chapa inteira:</strong> {cm(config.sheetWidth)} × {cm(config.sheetHeight)} cm</div>
            <div><strong>Disco:</strong> {config.kerf} mm · <strong>Refilo:</strong> {config.trim} mm</div>
            <div><strong>Chapas necessárias:</strong> {result.sheetCount}{result.sheets.some((x) => x.fromStock) ? ` (${result.sheets.filter((x) => x.fromStock).length} de sobra/estoque)` : ''}</div>
            <div><strong>Veio da chapa inteira:</strong> {VEIOS.find((v) => v.id === config.grain)?.label}</div>
            <div><strong>Aproveitamento:</strong> {pct(result.utilization)}</div>
            {precoM2 > 0 && <div><strong>Custo das chapas inteiras:</strong> {formatCurrency(custo.total)}</div>}
          </div>
        </header>

        <h2 className="mb-2 text-base font-bold">Lista de peças ({totalPieces(pieces)} no total)</h2>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-slate-100 text-left">
              <th className="border border-slate-400 px-2 py-1">Peça</th>
              <th className="border border-slate-400 px-2 py-1">Medidas (cm)</th>
              <th className="border border-slate-400 px-2 py-1 text-center">Qtd.</th>
              <th className="border border-slate-400 px-2 py-1 text-center">Pode girar</th>
              <th className="border border-slate-400 px-2 py-1">Acabamento</th>
              <th className="border border-slate-400 px-2 py-1">Recortes</th>
            </tr>
          </thead>
          <tbody>
            {pieces.filter((p) => p.width > 0 && p.height > 0 && p.qty > 0).map((p, i) => (
              <tr key={i}>
                <td className="border border-slate-400 px-2 py-1">{p.label || 'Peça'}</td>
                <td className="border border-slate-400 px-2 py-1">{cm(p.width)} × {cm(p.height)}</td>
                <td className="border border-slate-400 px-2 py-1 text-center">{p.qty}</td>
                <td className="border border-slate-400 px-2 py-1 text-center">{p.rotate ? 'Sim' : 'Não (veio)'}</td>
                <td className="border border-slate-400 px-2 py-1">{edgesText(p) || '-'}</td>
                <td className="border border-slate-400 px-2 py-1">{cutoutsText(p) || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {(metrosAcabamento > 0 || totalRecortes > 0) && (
          <p className="mt-3 text-sm">
            <strong>Acabamento total:</strong> {metrosAcabamento.toFixed(2).replace('.', ',')} m lineares · <strong>Recortes:</strong> {totalRecortes}
            {recortes.cuba > 0 && ` (cuba ${recortes.cuba})`}
            {recortes.cooktop > 0 && ` (cooktop ${recortes.cooktop})`}
            {recortes.outro > 0 && ` (outros ${recortes.outro})`}
          </p>
        )}
        {result.unplaced.length > 0 && (
          <p className="mt-3 border border-slate-800 p-2 text-sm font-semibold">
            Atenção, não cabem na chapa: {result.unplaced.map((u) => `${u.label} (${cm(u.w)} × ${cm(u.h)})`).join(', ')}.
          </p>
        )}

        {result.sheets.map((s) => (
          <section key={s.index} className="break-before-page pt-2">
            <h2 className="mb-2 text-base font-bold">
              Chapa {s.index} de {result.sheetCount} · {s.fromStock ? s.label : 'inteira'} {cm(s.width)} × {cm(s.height)} cm · {s.placed.length} peças · aproveitamento {pct(s.utilization)}
            </h2>
            <PlanSvg sheet={{ width: s.width, height: s.height }} plan={s} trim={config.trim} cotas />
            <table className="mt-3 w-full border-collapse text-sm">
              <thead>
                <tr className="bg-slate-100 text-left">
                  <th className="w-10 border border-slate-400 px-2 py-1 text-center">Nº</th>
                  <th className="border border-slate-400 px-2 py-1">Peça</th>
                  <th className="border border-slate-400 px-2 py-1">Medidas (cm)</th>
                  <th className="border border-slate-400 px-2 py-1 text-center">Girada</th>
                  <th className="w-20 border border-slate-400 px-2 py-1 text-center">Cortada</th>
                </tr>
              </thead>
              <tbody>
                {sheetRows(s).map((r) => (
                  <tr key={r.n}>
                    <td className="border border-slate-400 px-2 py-1 text-center font-bold">{r.n}</td>
                    <td className="border border-slate-400 px-2 py-1">{r.label}</td>
                    <td className="border border-slate-400 px-2 py-1">{r.size}</td>
                    <td className="border border-slate-400 px-2 py-1 text-center">{r.rotated ? 'Sim' : '-'}</td>
                    <td className="border border-slate-400 px-2 py-1 text-center text-lg leading-none">☐</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
    </div>
  );
};
