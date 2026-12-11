import React, { useCallback, useEffect, useState } from 'react';
import { Boxes, Plus, Save, Trash2 } from 'lucide-react';
import { useUi } from '../context/UiContext';
import { api } from '../services/api';
import type { Offcut } from '../types';
import { CmField } from '../cutting/CmField';
import { cm } from '../cutting/units';
import { errorMessage } from '../utils/formatters';

type Grain = Offcut['grain'];
type Rascunho = Omit<Offcut, 'id' | 'company_id' | 'created_at' | 'updated_at'>;

const VAZIO: Rascunho = { label: '', material_name: '', width_mm: 1200, height_mm: 800, qty: 1, grain: 'horizontal', notes: '' };
const VEIO: Record<Grain, string> = { horizontal: 'Horizontal', vertical: 'Vertical', none: 'Sem veio' };

export const OffcutsPage: React.FC = () => {
  const { toast, confirm } = useUi();
  const [lista, setLista] = useState<Offcut[]>([]);
  const [loading, setLoading] = useState(true);
  const [novo, setNovo] = useState<Rascunho>(VAZIO);
  const [busy, setBusy] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setLista(await api.getOffcuts());
    } catch (err) {
      toast('error', errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const adicionar = async () => {
    if (!novo.label.trim()) {
      toast('error', 'Dê um nome para a sobra.');
      return;
    }
    setBusy(true);
    try {
      await api.createOffcut({ ...novo, label: novo.label.trim(), material_name: novo.material_name?.trim() || undefined, notes: novo.notes?.trim() || undefined });
      setNovo(VAZIO);
      toast('success', 'Sobra guardada no estoque.');
      await carregar();
    } catch (err) {
      toast('error', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const mudarQtd = async (o: Offcut, qty: number) => {
    try {
      await api.updateOffcut(o.id, { qty: Math.max(0, qty) });
      await carregar();
    } catch (err) {
      toast('error', errorMessage(err));
    }
  };

  const excluir = async (o: Offcut) => {
    if (!(await confirm({ title: 'Excluir sobra?', message: `“${o.label}” será removida do estoque.` }))) return;
    try {
      await api.deleteOffcut(o.id);
      await carregar();
    } catch (err) {
      toast('error', errorMessage(err));
    }
  };

  const disponiveis = lista.filter((o) => o.qty > 0);

  return (
    <div className="space-y-4">
      <h1 className="flex items-center gap-2 text-xl font-bold"><Boxes className="h-5 w-5" /> Estoque de sobras</h1>

      <section className="card space-y-3 p-4">
        <h2 className="text-sm font-bold">Nova sobra ou chapa avulsa</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            <span className="label">Nome</span>
            <input className="field" value={novo.label} onChange={(e) => setNovo({ ...novo, label: e.target.value })} placeholder="Ex.: Sobra da cozinha da Maria" />
          </label>
          <label>
            <span className="label">Material (opcional)</span>
            <input className="field" value={novo.material_name ?? ''} onChange={(e) => setNovo({ ...novo, material_name: e.target.value })} placeholder="Ex.: Granito São Gabriel" />
          </label>
          <CmField label="Largura (cm)" valueMm={novo.width_mm} onChangeMm={(v) => setNovo({ ...novo, width_mm: v })} />
          <CmField label="Altura (cm)" valueMm={novo.height_mm} onChangeMm={(v) => setNovo({ ...novo, height_mm: v })} />
          <label>
            <span className="label">Quantidade</span>
            <input className="field" type="number" min={0} value={novo.qty} onChange={(e) => setNovo({ ...novo, qty: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
          </label>
          <label>
            <span className="label">Veio</span>
            <select className="field" value={novo.grain} onChange={(e) => setNovo({ ...novo, grain: e.target.value as Grain })}>
              {(Object.keys(VEIO) as Grain[]).map((g) => (
                <option key={g} value={g}>{VEIO[g]}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="block">
          <span className="label">Observações (opcional)</span>
          <input className="field" value={novo.notes ?? ''} onChange={(e) => setNovo({ ...novo, notes: e.target.value })} />
        </label>
        <button className="btn-primary" onClick={adicionar} disabled={busy}>
          <Plus className="h-4 w-4" /> Guardar no estoque
        </button>
      </section>

      <section className="card divide-y divide-slate-100">
        <div className="p-4 text-sm text-slate-600">
          {disponiveis.length} tipo(s) disponível(is) · {lista.length - disponiveis.length} esgotado(s)
        </div>
        {loading && <p className="p-4 text-sm text-slate-500">Carregando…</p>}
        {!loading && lista.length === 0 && <p className="p-4 text-sm text-slate-500">Estoque vazio. Cadastre uma sobra acima ou guarde as sobras direto de um plano de corte.</p>}
        {lista.map((o) => (
          <div key={o.id} className={`flex flex-wrap items-center justify-between gap-3 p-4 ${o.qty === 0 ? 'opacity-50' : ''}`}>
            <div>
              <div className="font-semibold">{o.label}</div>
              <div className="text-xs text-slate-500">
                {cm(o.width_mm)} × {cm(o.height_mm)} cm · veio {VEIO[o.grain].toLowerCase()}
                {o.material_name ? ` · ${o.material_name}` : ''}
                {o.notes ? ` · ${o.notes}` : ''}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button className="btn-secondary !px-2.5 !py-1" onClick={() => mudarQtd(o, o.qty - 1)} aria-label="Diminuir">−</button>
              <span className="w-8 text-center font-bold">{o.qty}</span>
              <button className="btn-secondary !px-2.5 !py-1" onClick={() => mudarQtd(o, o.qty + 1)} aria-label="Aumentar">+</button>
              <button className="btn-secondary !px-2" onClick={() => excluir(o)} aria-label="Excluir sobra">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </section>
      <p className="text-xs text-slate-500 flex items-center gap-1"><Save className="h-3 w-3" /> O estoque fica salvo neste navegador, junto com o resto do MarmorePro.</p>
    </div>
  );
};
