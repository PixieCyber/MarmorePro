import { useUi } from '../context/UiContext';
import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Calculator, Save, ArrowLeft, Sparkles, Wrench, UserPlus, X } from 'lucide-react';
import { api, QuotePreview } from '../services/api';
import { Customer, Material, Finish, ServiceItem, Quote, QuoteItem, PricingMethod, FreightMode, FreightDistribution } from '../types';
import { formatCurrency, formatArea, localDateIso, errorMessage, formatCustomerAddress } from '../utils/formatters';
import { PaymentPlan, PlanRow, planSum } from '../components/PaymentPlan';

interface QuoteEditorPageProps {
  quoteToEdit?: Quote | null;
  initialCustomerId?: string;
  onSaveSuccess: (savedQuote: Quote) => void;
  onCancel: () => void;
}

/** O valor manual existe quando não é null/undefined (zero é um valor válido). */
const hasManualCost = (v: number | null | undefined): v is number => v !== null && v !== undefined;

export const QuoteEditorPage: React.FC<QuoteEditorPageProps> = ({
  quoteToEdit,
  initialCustomerId,
  onSaveSuccess,
  onCancel
}) => {
  const { toast } = useUi();
  // Catalogs
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [finishesCatalog, setFinishesCatalog] = useState<Finish[]>([]);
  const [servicesCatalog, setServicesCatalog] = useState<ServiceItem[]>([]);

  // Form Fields
  const [customerId, setCustomerId] = useState<string>(quoteToEdit?.customer_id || initialCustomerId || '');
  const [issueDate, setIssueDate] = useState<string>(
    quoteToEdit?.issue_date || localDateIso(0)
  );
  const [expirationDate, setExpirationDate] = useState<string>(
    quoteToEdit?.expiration_date || localDateIso(15)
  );
  const [deliveryDeadline, setDeliveryDeadline] = useState<string>(
    quoteToEdit?.delivery_deadline || 'Até 10 dias úteis'
  );
  const [paymentTerms, setPaymentTerms] = useState<string>(
    quoteToEdit?.payment_terms || 'Sinal de 50% e restante na entrega'
  );
  const [notes, setNotes] = useState<string>(quoteToEdit?.notes || '');

  // Pricing & Profit
  const [pricingMethod, setPricingMethod] = useState<PricingMethod>(
    quoteToEdit?.pricing_method && quoteToEdit.pricing_method !== 'MANUAL' ? quoteToEdit.pricing_method : 'MARGIN'
  );
  const [profitMargin, setProfitMargin] = useState<number>(
    quoteToEdit?.profit_margin !== undefined ? quoteToEdit.profit_margin : 35
  );
  const [markupFactor, setMarkupFactor] = useState<number>(
    quoteToEdit?.markup_factor !== undefined ? quoteToEdit.markup_factor : 1.54
  );

  // Freight
  const [freightMode, setFreightMode] = useState<FreightMode>(quoteToEdit?.freight_mode || 'FIXO');
  const [freightCost, setFreightCost] = useState<number>(quoteToEdit?.freight_cost || 0);
  const [freightDistanceKm, setFreightDistanceKm] = useState<number>(quoteToEdit?.freight_distance_km || 0);
  const [freightRatePerKm, setFreightRatePerKm] = useState<number>(quoteToEdit?.freight_rate_per_km || 3.0);
  const [freightDistribution, setFreightDistribution] = useState<FreightDistribution>(
    quoteToEdit?.freight_distribution || 'GLOBAL'
  );

  // Installation
  const [installationIncluded, setInstallationIncluded] = useState<boolean>(
    quoteToEdit?.installation_included || false
  );
  const [installationDate, setInstallationDate] = useState<string>(
    quoteToEdit?.installation?.scheduled_date || localDateIso(10)
  );
  const [installationTeam, setInstallationTeam] = useState<string>(
    quoteToEdit?.installation?.responsible_team || 'Equipe Especializada de Montagem'
  );

  // Payment plan (custom schedule is optional; server builds the default one)
  const [customPlan, setCustomPlan] = useState<boolean>((quoteToEdit?.payments?.length || 0) > 0 && !!quoteToEdit);
  const [planRows, setPlanRows] = useState<PlanRow[]>(() => {
    const pays = quoteToEdit?.payments || [];
    const total = quoteToEdit?.final_total || 0;
    let acc = 0;
    return pays.map((p, i) => {
      // A última parcela absorve a diferença de arredondamento para a soma fechar em 100%.
      const pct = i === pays.length - 1 ? Math.round((100 - acc) * 100) / 100 : total > 0 ? Math.round((p.amount / total) * 10000) / 100 : 0;
      acc += pct;
      return { id: p.id, description: p.description, percentage: pct, due_date: p.due_date, locked: p.status === 'PAGO' || p.status === 'PARCIAL', amount: p.amount };
    });
  });

  // Pieces / Items
  const [items, setItems] = useState<QuoteItem[]>(
    quoteToEdit?.items && quoteToEdit.items.length > 0
      ? quoteToEdit.items.map((it) => (quoteToEdit.pricing_method === 'MANUAL' ? { ...it, manual_pricing: true } : it))
      : [
          {
            description: 'Soleira 92 X 5',
            material_id: 'mat-001',
            quantity: 2,
            length_cm: 92,
            width_cm: 5,
            thickness_cm: 2,
            area_m2: 0.046,
            total_area_m2: 0.092,
            material_price_per_m2: 180,
            material_cost: 16.56,
            finishing_cost: 0,
            service_cost: 0,
            cutting_cost: 0,
            installation_cost: 0,
            labor_cost: 0,
            freight_cost: 0,
            other_cost: 0,
            total_cost: 16.56,
            profit_amount: 8.92,
            unit_price: 12.74,
            total_price: 25.48,
            finishes: [],
            services: [],
            notes: ''
          }
        ]
  );

  // Active item for Finishes/Services Submodal
  const [activeItemIndexForModal, setActiveItemIndexForModal] = useState<number | null>(null);
  const [modalType, setModalType] = useState<'finishes' | 'services' | null>(null);

  // New Customer Modal
  const [showNewCustomerModal, setShowNewCustomerModal] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustDoc, setNewCustDoc] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [newCustCity, setNewCustCity] = useState('');

  // Live Calculations result from backend
  const [calculationResult, setCalculationResult] = useState<QuotePreview | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const laborGlobal = quoteToEdit?.labor_cost_global ?? 0;
  const otherGlobal = quoteToEdit?.other_cost_global ?? 0;
  const isEditing = !!quoteToEdit;

  // Load Catalogs on mount
  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      try {
        const [cList, mList, fList, sList] = await Promise.all([
          api.getCustomers({ active: true }),
          api.getMaterials(true),
          api.getFinishes(true),
          api.getServices(true)
        ]);
        if (cancelled) return;
        setCustomers(cList);
        setMaterials(mList);
        setFinishesCatalog(fList);
        setServicesCatalog(sList);

        // Peça inicial de um orçamento novo: usa o 1º material realmente cadastrado (não um valor fixo).
        if (!isEditing && mList.length > 0) {
          setItems((prev) => prev.map((it) => {
            if (mList.some((m) => m.id === it.material_id)) return it;
            if (mList.some((m) => m.id === it.material_id)) return it;
            const m = mList[0];
            const cost = Math.round(it.total_area_m2 * m.price_per_m2 * 100) / 100;
            return { ...it, material_id: m.id, material_name: m.name, material_price_per_m2: m.price_per_m2, material_cost: cost, total_cost: cost };
          }));
        }

      } catch (err) {
        if (!cancelled) toast('error', `Erro ao carregar clientes e catálogos: ${errorMessage(err)}`);
      }
    }
    loadData();
    return () => {
      cancelled = true;
    };
    // Carrega uma única vez ao abrir a tela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live Recalculate whenever items, profit margin, or freight changes
  useEffect(() => {
    let cancelled = false;
    async function recalculate() {
      if (items.length === 0) return;
      try {
        const payload = {
          items,
          pricing_method: pricingMethod,
          profit_margin: Number(profitMargin),
          markup_factor: Number(markupFactor),
          freight_mode: freightMode,
          freight_cost: Number(freightCost),
          freight_distance_km: Number(freightDistanceKm),
          freight_rate_per_km: Number(freightRatePerKm),
          freight_distribution: freightDistribution,
          labor_cost_global: laborGlobal,
          other_cost_global: otherGlobal
        };
        const calc = await api.calculatePreview(payload);
        if (cancelled) return;
        setCalculationResult(calc);
        setErrorBanner(null);
      } catch (err) {
        if (!cancelled) setErrorBanner(`Não foi possível calcular: ${errorMessage(err)}`);
      }
    }
    const timer = setTimeout(recalculate, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    laborGlobal,
    otherGlobal,
    items, 
    pricingMethod, 
    profitMargin, 
    markupFactor, 
    freightMode, 
    freightCost, 
    freightDistanceKm, 
    freightRatePerKm, 
    freightDistribution
  ]);

  // Handle Piece Field Change
  const updateItemField = (index: number, field: string, value: string | number | boolean | null | undefined) => {
    setItems(prev => {
      const updated = [...prev];
      const item = { ...updated[index], [field]: value };

      // If material changed, update price_per_m2 & material_name
      if (field === 'material_id') {
        const found = materials.find(m => m.id === value);
        if (found) {
          item.material_name = found.name;
          item.material_price_per_m2 = found.price_per_m2;
        }
      }

      // Recalculate local item area
      const len = Number(item.length_cm) || 0;
      const wid = Number(item.width_cm) || 0;
      const qty = Math.max(1, Number(item.quantity) || 1);
      const singleArea = (len * wid) / 10000;
      const totalArea = singleArea * qty;

      item.area_m2 = Math.round(singleArea * 10000) / 10000;
      item.total_area_m2 = Math.round(totalArea * 10000) / 10000;
      if (hasManualCost(item.manual_area_m2)) { item.total_area_m2 = Number(item.manual_area_m2); item.area_m2 = Math.round((item.total_area_m2 / qty) * 10000) / 10000; }
      const areaForMaterial = hasManualCost(item.manual_area_m2) ? Number(item.manual_area_m2) : totalArea;
      item.material_cost = hasManualCost(item.manual_material_cost)
        ? Math.round(Number(item.manual_material_cost) * 100) / 100
        : Math.round((areaForMaterial * (item.material_price_per_m2 || 0)) * 100) / 100;

      updated[index] = item;
      return updated;
    });
  };

  const addItem = () => {
    const defaultMat = materials[0];
    if (!defaultMat) {
      toast('error', 'Cadastre ao menos um material antes de adicionar peças.');
      return;
    }
    const newItem: QuoteItem = {
      description: 'Nova Peça em Mármore/Granito',
      material_id: defaultMat.id,
      material_name: defaultMat.name,
      quantity: 1,
      length_cm: 100,
      width_cm: 60,
      thickness_cm: 2,
      area_m2: 0.6,
      total_area_m2: 0.6,
      material_price_per_m2: defaultMat.price_per_m2,
      material_cost: 0.6 * defaultMat.price_per_m2,
      finishing_cost: 0,
      service_cost: 0,
      cutting_cost: 0,
      installation_cost: 0,
      labor_cost: 0,
      freight_cost: 0,
      other_cost: 0,
      total_cost: 0.6 * defaultMat.price_per_m2,
      profit_amount: 0,
      unit_price: 0,
      total_price: 0,
      finishes: [],
      services: [],
      notes: ''
    };
    setItems(prev => [...prev, newItem]);
  };

  const removeItem = (index: number) => {
    if (items.length <= 1) {
      toast('error', 'O orçamento deve ter ao menos 1 peça.');
      return;
    }
    setItems(prev => prev.filter((_, i) => i !== index));
  };

  // Add Finish to active item
  const handleAddFinishToItem = (finish: Finish) => {
    if (activeItemIndexForModal === null) return;
    setItems(prev => {
      const updated = [...prev];
      const it = { ...updated[activeItemIndexForModal] };
      const currentFinishes = it.finishes ? [...it.finishes] : [];

      // Check if already added
      const existingIdx = currentFinishes.findIndex(f => f.finish_id === finish.id);
      if (existingIdx !== -1) {
        currentFinishes[existingIdx].quantity += 1;
      } else {
        const qty = finish.pricing_type === 'POR_METRO' ? (it.length_cm / 100) : 1;
        currentFinishes.push({
          finish_id: finish.id,
          name: finish.name,
          pricing_type: finish.pricing_type,
          price: finish.price,
          quantity: Math.round(qty * 100) / 100,
          unit: finish.unit,
          total: Math.round((qty * finish.price) * 100) / 100
        });
      }

      it.finishes = currentFinishes;
      updated[activeItemIndexForModal] = it;
      return updated;
    });
  };

  const handleRemoveFinishFromItem = (finishIndex: number) => {
    if (activeItemIndexForModal === null) return;
    setItems(prev => {
      const updated = [...prev];
      const it = { ...updated[activeItemIndexForModal] };
      it.finishes = it.finishes.filter((_, i) => i !== finishIndex);
      updated[activeItemIndexForModal] = it;
      return updated;
    });
  };

  // Add Service to active item
  const handleAddServiceToItem = (service: ServiceItem) => {
    if (activeItemIndexForModal === null) return;
    setItems(prev => {
      const updated = [...prev];
      const it = { ...updated[activeItemIndexForModal] };
      const currentServices = it.services ? [...it.services] : [];

      const existingIdx = currentServices.findIndex(s => s.service_id === service.id);
      if (existingIdx !== -1) {
        currentServices[existingIdx].quantity += 1;
      } else {
        currentServices.push({
          service_id: service.id,
          name: service.name,
          pricing_type: service.pricing_type,
          price: service.price,
          quantity: 1,
          unit: service.unit,
          total: service.price
        });
      }

      it.services = currentServices;
      updated[activeItemIndexForModal] = it;
      return updated;
    });
  };

  const handleRemoveServiceFromItem = (serviceIndex: number) => {
    if (activeItemIndexForModal === null) return;
    setItems(prev => {
      const updated = [...prev];
      const it = { ...updated[activeItemIndexForModal] };
      it.services = it.services.filter((_, i) => i !== serviceIndex);
      updated[activeItemIndexForModal] = it;
      return updated;
    });
  };

  // Quick Customer Creation
  const handleCreateCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim()) {
      toast('error', 'Nome do cliente é obrigatório');
      return;
    }
    try {
      const created = await api.createCustomer({
        name: newCustName.trim(),
        phone: newCustPhone,
        document: newCustDoc,
        address: newCustAddress,
        city: newCustCity
      });
      setCustomers(prev => [created, ...prev]);
      setCustomerId(created.id);
      setShowNewCustomerModal(false);
      setNewCustName('');
      setNewCustPhone('');
      setNewCustDoc('');
      setNewCustAddress('');
      setNewCustCity('');
    } catch (err) {
      toast('error', `Erro ao cadastrar cliente: ${errorMessage(err)}`);
    }
  };

  // Submit Save
  const handleSaveQuote = async () => {
    setErrorBanner(null);
    if (!customerId) {
      setErrorBanner('Selecione ou cadastre um cliente para o orçamento.');
      return;
    }
    if (items.length === 0) {
      setErrorBanner('Adicione pelo menos uma peça ao orçamento.');
      return;
    }

    if (customPlan && planRows.length > 0 && Math.abs(planSum(planRows) - 100) >= 0.005) {
      setErrorBanner('A soma das parcelas do plano de pagamento deve ser 100%.');
      return;
    }

    try {
      setSaving(true);
      const payload = {
        ...(quoteToEdit?.version !== undefined ? { version: quoteToEdit.version } : {}),
        ...(customPlan && planRows.length > 0
          ? { payments: planRows.map((r) => (r.locked && r.amount !== undefined
            ? { id: r.id, description: r.description, amount: r.amount, due_date: r.due_date }
            : { id: r.id, description: r.description, percentage: Number(r.percentage), due_date: r.due_date })) }
          : {}),
        customer_id: customerId,
        issue_date: issueDate,
        expiration_date: expirationDate,
        delivery_deadline: deliveryDeadline,
        payment_terms: paymentTerms,
        pricing_method: pricingMethod,
        profit_margin: Number(profitMargin),
        markup_factor: Number(markupFactor),
        freight_mode: freightMode,
        freight_cost: Number(freightCost),
        freight_distance_km: Number(freightDistanceKm),
        freight_rate_per_km: Number(freightRatePerKm),
        freight_distribution: freightDistribution,
        labor_cost_global: quoteToEdit?.labor_cost_global ?? 0,
        other_cost_global: quoteToEdit?.other_cost_global ?? 0,
        items,
        installation_included: installationIncluded,
        installation_details: installationIncluded ? {
          scheduled_date: installationDate,
          responsible_team: installationTeam
        } : undefined,
        notes
      };

      let saved: Quote;
      if (quoteToEdit) {
        saved = await api.updateQuote(quoteToEdit.id, payload);
      } else {
        saved = await api.createQuote(payload);
      }

      onSaveSuccess(saved);
    } catch (err) {
      setErrorBanner(errorMessage(err) || 'Erro ao salvar orçamento');
    } finally {
      setSaving(false);
    }
  };

  // Derived live items from calculation result if available
  const computedItems = calculationResult?.items || items;
  const currentTotal = calculationResult?.final_total || 0;
  const currentCost = calculationResult?.total_cost || 0;
  const currentProfit = calculationResult?.profit_amount || 0;

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-3">
          <button
            onClick={onCancel}
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              {quoteToEdit ? `Editar Orçamento ${quoteToEdit.quote_number}` : 'Elaboração de Orçamento'}
            </h2>
            <p className="text-xs text-slate-500">
              Cálculo automatizado de m², insumos, acabamentos, furos e frete
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveQuote}
            className="flex items-center gap-2 px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Gravando...' : quoteToEdit ? 'Salvar Alterações' : 'Concluir & Gerar Proposta'}</span>
          </button>
        </div>
      </div>

      {errorBanner && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium rounded-xl flex items-center justify-between shadow-xs">
          <span>{errorBanner}</span>
          <button onClick={() => setErrorBanner(null)} className="text-rose-600 font-bold">✕</button>
        </div>
      )}

      {/* Main Grid: Left Side Builder / Right Side Live Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* LEFT COLUMN: Items and Configuration (8 cols) */}
        <div className="lg:col-span-8 space-y-6">

          {/* Section 1: Customer & Commercial Parameters */}
          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                1. Cliente & Condições da Proposta
              </h3>
              <button
                type="button"
                onClick={() => setShowNewCustomerModal(true)}
                className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>+ Novo Cliente</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {/* Customer Selector */}
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Cliente Solicitante *
                </label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full p-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">Selecione um cliente...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.document ? `(${c.document})` : ''} - {c.phone}
                    </option>
                  ))}
                </select>
                {customerId && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    <strong>Endereço da obra:</strong>{' '}
                    {formatCustomerAddress(customers.find((c) => c.id === customerId)) || 'não informado no cadastro do cliente'}
                  </p>
                )}
              </div>

              {/* Delivery Deadline */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Prazo de Entrega
                </label>
                <input
                  type="text"
                  value={deliveryDeadline}
                  onChange={(e) => setDeliveryDeadline(e.target.value)}
                  placeholder="Ex: Até 10 dias úteis"
                  className="w-full p-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Issue Date */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Data de Emissão
                </label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full p-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Expiration Date */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Validade da Proposta
                </label>
                <input
                  type="date"
                  value={expirationDate}
                  onChange={(e) => setExpirationDate(e.target.value)}
                  className="w-full p-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Payment Terms */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Condições de Pagamento
                </label>
                <input
                  type="text"
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  placeholder="Ex: Sinal 50% e restante na entrega"
                  className="w-full p-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Pieces / Items Builder */}
          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  2. Peças do Orçamento (Medidas, Pedras & Acabamentos)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Informe o comprimento (cm), largura (cm), quantidade e adicione acabamentos e serviços
                </p>
              </div>

              <button
                type="button"
                onClick={addItem}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Adicionar Peça</span>
              </button>
            </div>

            {/* Pieces Cards */}
            <div className="space-y-4">
              {items.map((item, idx) => {
                const computedItem = computedItems[idx] || item;
                return (
                  <div 
                    key={idx} 
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 hover:bg-slate-50/80 transition-all space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-md bg-slate-900 text-white text-[11px] font-mono font-bold flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) => updateItemField(idx, 'description', e.target.value)}
                          placeholder="Descrição da peça (ex: Soleira 92 X 5, Bancada Cozinha)"
                          className="font-bold text-xs text-slate-900 bg-transparent border-b border-dashed border-slate-300 focus:border-emerald-600 focus:outline-hidden px-1 py-0.5 w-64 sm:w-80"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        title="Remover Peça"
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Dimensions & Material Row */}
                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 pt-1">
                      {/* Material */}
                      <div className="col-span-2">
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                          Tipo de Material / Mármore
                        </label>
                        <select
                          value={item.material_id}
                          onChange={(e) => updateItemField(idx, 'material_id', e.target.value)}
                          className="w-full p-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 font-medium"
                        >
                          {materials.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({formatCurrency(m.price_per_m2)}/m²)
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Length */}
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                          Comp. (cm)
                        </label>
                        <input
                          type="number"
                          min="1"
                          step="0.1"
                          value={item.length_cm}
                          onChange={(e) => updateItemField(idx, 'length_cm', Number(e.target.value))}
                          className="w-full p-2 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 text-center"
                        />
                      </div>

                      {/* Width */}
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                          Larg. (cm)
                        </label>
                        <input
                          type="number"
                          min="1"
                          step="0.1"
                          value={item.width_cm}
                          onChange={(e) => updateItemField(idx, 'width_cm', Number(e.target.value))}
                          className="w-full p-2 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 text-center"
                        />
                      </div>

                      {/* Quantity */}
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                          Quantidade
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={(e) => updateItemField(idx, 'quantity', Number(e.target.value))}
                          className="w-full p-2 text-xs font-mono font-bold bg-white border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 text-center"
                        />
                      </div>

                      {/* Calculated Area Output */}
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                          Área Total (m²)
                        </label>
                        <div className="p-2 text-xs font-mono font-bold bg-slate-100 text-slate-800 rounded-lg text-center border border-slate-200">
                          {formatArea(computedItem.total_area_m2)}
                        </div>
                      </div>
                    </div>

                    {/* Metragem informada à mão (opcional) */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                      <span className="font-medium text-slate-700">Metragem da peça (opcional)</span>
                      <label className="inline-flex items-center gap-2">
                        <span className="text-slate-500">Total em m²</span>
                        <input
                          type="number" min="0" step="0.01" inputMode="decimal"
                          aria-label={`Metros quadrados da peça ${idx + 1}`}
                          placeholder={String(computedItem.total_area_m2 ?? '')}
                          value={item.manual_area_m2 ?? ''}
                          onChange={(e) => updateItemField(idx, 'manual_area_m2', e.target.value === '' ? null : Math.max(0, Number(e.target.value)))}
                          className="w-24 p-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 text-right"
                        />
                      </label>
                      <label className="inline-flex items-center gap-2">
                        <span className="text-slate-500">Total em metros lineares</span>
                        <input
                          type="number" min="0" step="0.01" inputMode="decimal"
                          aria-label={`Metros lineares da peça ${idx + 1}`}
                          value={item.manual_linear_m ?? ''}
                          onChange={(e) => updateItemField(idx, 'manual_linear_m', e.target.value === '' ? null : Math.max(0, Number(e.target.value)))}
                          className="w-24 p-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 text-right"
                        />
                      </label>
                      <span className="basis-full text-slate-400">Vazio = calculado pelas medidas. Valem para a peça inteira (todas as {item.quantity || 1} un.): o m² substitui a área no material e nos itens por m²; os metros lineares substituem a metragem dos acabamentos e serviços cobrados por metro.</span>
                    </div>

                    {/* Valor do material: calculado (área × R$/m²) ou digitado à mão */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                      <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={hasManualCost(item.manual_material_cost)}
                          onChange={(e) => updateItemField(idx, 'manual_material_cost', e.target.checked ? Math.round((computedItem.material_cost || 0) * 100) / 100 : null)}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        Digitar o valor do material manualmente
                      </label>
                      {hasManualCost(item.manual_material_cost) ? (
                        <label className="inline-flex items-center gap-2">
                          <span className="text-slate-500">Valor total do material (R$)</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            inputMode="decimal"
                            aria-label={`Valor manual do material da peça ${idx + 1}`}
                            value={item.manual_material_cost ?? 0}
                            onChange={(e) => updateItemField(idx, 'manual_material_cost', e.target.value === '' ? 0 : Math.max(0, Number(e.target.value)))}
                            className="w-32 p-2 text-xs font-mono font-bold bg-white border border-emerald-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 text-right"
                          />
                          <span className="basis-full text-slate-400">Vale para a peça inteira (todas as {item.quantity || 1} un.); a margem do orçamento continua sendo aplicada.</span>
                        </label>
                      ) : (
                        <span className="text-slate-400">Calculado: área total × preço do material por m² = {formatCurrency(computedItem.material_cost || 0)}</span>
                      )}
                    </div>

                    <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border px-3 py-2 text-xs ${item.manual_pricing ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200 bg-white'}`}>
                      <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!item.manual_pricing}
                          onChange={(e) => {
                            updateItemField(idx, 'manual_pricing', e.target.checked);
                            updateItemField(idx, 'manual_price', e.target.checked ? Math.round((computedItem.total_price || 0) * 100) / 100 : null);
                          }}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span>Escolher preço manualmente (sem lucro automático nesta peça)</span>
                      </label>
                      {item.manual_pricing && (<>
                        <label className="inline-flex items-center gap-2 font-medium text-slate-700">
                          <span>Preço de venda da peça (R$)</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            inputMode="decimal"
                            aria-label={`Preço de venda da peça ${idx + 1}`}
                            value={item.manual_price ?? computedItem.total_price ?? 0}
                            onChange={(e) => updateItemField(idx, 'manual_price', e.target.value === '' ? 0 : Math.max(0, Number(e.target.value)))}
                            className="w-32 p-2 text-xs font-mono font-bold bg-white border border-emerald-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 text-right"
                          />
                        </label>
                        <span className="text-slate-500">Custo da peça: {formatCurrency(computedItem.total_cost || 0)} · vale para todas as {item.quantity || 1} un.</span>
                      </>)}
                    </div>

                    {/* Finishes and Services Buttons & Tags */}
                    <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Finishes Button */}
                        <button
                          type="button"
                          onClick={() => {
                            setActiveItemIndexForModal(idx);
                            setModalType('finishes');
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-medium transition-colors cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Acabamentos ({item.finishes?.length || 0})</span>
                        </button>

                        {/* Services Button */}
                        <button
                          type="button"
                          onClick={() => {
                            setActiveItemIndexForModal(idx);
                            setModalType('services');
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-medium transition-colors cursor-pointer"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          <span>Serviços & Furos ({item.services?.length || 0})</span>
                        </button>
                      </div>

                      {/* Calculated Financial Item Summary */}
                      <div className="flex items-center gap-3 font-mono text-xs">
                        <span className="text-slate-500">
                          Custo Peça: <strong className="text-slate-700">{formatCurrency(computedItem.total_cost)}</strong>
                        </span>
                        <span className="text-slate-300">|</span>
                        <span className="text-emerald-700 font-bold">
                          Preço Venda: {formatCurrency(computedItem.total_price)}
                        </span>
                      </div>
                    </div>

                    {/* Active Finishes & Services tags preview */}
                    {((item.finishes && item.finishes.length > 0) || (item.services && item.services.length > 0)) && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {item.finishes?.map((sel, fi) => {
                          const f = computedItem.finishes?.[fi] ?? sel;
                          return (
                          <span key={fi} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] text-slate-700">
                            <span>✨ {f.name} ({f.applied_quantity ?? f.quantity} {f.unit} - {formatCurrency(f.total)})</span>
                          </span>
                          );
                        })}
                        {item.services?.map((sel, si) => {
                          const s = computedItem.services?.[si] ?? sel;
                          return (
                          <span key={si} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] text-slate-700">
                            <span>🔧 {s.name} ({s.applied_quantity ?? s.quantity} {s.unit} - {formatCurrency(s.total)})</span>
                          </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 3: Freight & Installation */}
          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 pb-3 border-b border-slate-100">
              3. Frete, Logística & Instalação Técnica
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              {/* Freight Mode */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Modalidade do Frete
                </label>
                <select
                  value={freightMode}
                  onChange={(e) => setFreightMode(e.target.value as FreightMode)}
                  className="w-full p-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="FIXO">Valor Fixo</option>
                  <option value="POR_KM">Por Quilômetro (KM)</option>
                  <option value="MANUAL">Manual / Negociado</option>
                </select>
              </div>

              {/* Freight input based on mode */}
              {freightMode === 'POR_KM' ? (
                <>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Distância (km)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={freightDistanceKm}
                      onChange={(e) => setFreightDistanceKm(Number(e.target.value))}
                      className="w-full p-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Taxa por km (R$/km)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={freightRatePerKm}
                      onChange={(e) => setFreightRatePerKm(Number(e.target.value))}
                      className="w-full p-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Custo de Frete (R$)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="10"
                    value={freightCost}
                    onChange={(e) => setFreightCost(Number(e.target.value))}
                    className="w-full p-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
              )}

              {/* Distribution */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Distribuição do Frete
                </label>
                <select
                  value={freightDistribution}
                  onChange={(e) => setFreightDistribution(e.target.value as FreightDistribution)}
                  className="w-full p-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                >
                  <option value="GLOBAL">Global no Total</option>
                  <option value="PECA">Diluído por Peça</option>
                </select>
              </div>
            </div>

            {/* Installation Toggle */}
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={installationIncluded}
                  onChange={(e) => setInstallationIncluded(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded-sm border-slate-300 focus:ring-emerald-500"
                />
                <span className="text-xs font-bold text-slate-800">
                  Incluir Instalação Especializada no Local pela Marmoraria
                </span>
              </label>

              {installationIncluded && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-emerald-50/50 rounded-lg border border-emerald-200">
                  <div>
                    <label className="block text-[10px] font-semibold text-emerald-900 uppercase tracking-wider mb-1">
                      Data Prevista para Instalação
                    </label>
                    <input
                      type="date"
                      value={installationDate}
                      onChange={(e) => setInstallationDate(e.target.value)}
                      className="w-full p-2 text-xs bg-white border border-emerald-200 rounded-md text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-emerald-900 uppercase tracking-wider mb-1">
                      Equipe Responsável
                    </label>
                    <input
                      type="text"
                      value={installationTeam}
                      onChange={(e) => setInstallationTeam(e.target.value)}
                      placeholder="Ex: Equipe de Montagem Alfa"
                      className="w-full p-2 text-xs bg-white border border-emerald-200 rounded-md text-slate-900"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Section 4: Notes */}
          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-800">
              Observações & Detalhes Técnicos do Projeto
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Medidas conforme projeto executivo. Não inclui cubas ou torneiras de louça/metal."
              className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500"
            />
          </div>

        </div>

        {/* RIGHT COLUMN: Sticky Real-Time Financial Summary (4 cols) */}
        <div className="lg:col-span-4 sticky top-20 space-y-4">

          {/* Pricing Method Selector */}
          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center justify-between">
              <span>Formação de Preço</span>
              <Calculator className="w-4 h-4 text-emerald-600" />
            </h4>

            <p className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600">
              A margem/markup vale para as peças normais. Para fixar o preço de uma peça, marque <b>"Escolher preço manualmente"</b> no cartão dela.
            </p>

            {/* Mode Tabs */}
            <>
            <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setPricingMethod('MARGIN')}
                className={`py-1.5 text-xs font-bold rounded-md transition-colors ${
                  pricingMethod === 'MARGIN' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Margem de Lucro (%)
              </button>
              <button
                type="button"
                onClick={() => setPricingMethod('MARKUP')}
                className={`py-1.5 text-xs font-bold rounded-md transition-colors ${
                  pricingMethod === 'MARKUP' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Markup Multiplicador
              </button>
            </div>

            {pricingMethod === 'MARGIN' ? (
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>Margem Desejada:</span>
                  <span className="font-mono font-bold text-emerald-700">{profitMargin}% <span className="font-normal text-slate-500">(= lucro de {Math.round((Number(profitMargin) / (100 - Number(profitMargin))) * 100)}% sobre o custo)</span></span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="95"
                  step="1"
                  value={profitMargin}
                  onChange={(e) => setProfitMargin(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Fórmula oficial: <code>Preço = Custo / (1 - Margem/100)</code>. Margem de 80% sobre a venda = lucro de 400% sobre o custo (preço 5x o custo).
                </p>
              </div>
            ) : (
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>Fator de Markup:</span>
                  <span className="font-mono font-bold text-emerald-700">{markupFactor}x <span className="font-normal text-slate-500">(lucro de {Math.round((Number(markupFactor) - 1) * 100)}% sobre o custo)</span></span>
                </div>
                <input
                  type="range"
                  min="1.1"
                  max="5"
                  step="0.05"
                  value={markupFactor}
                  onChange={(e) => setMarkupFactor(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Fórmula: <code>Preço = Custo × Markup</code>. Markup 5x = lucro de 400% sobre o custo.
                </p>
              </div>
            )}
            </>
          </div>

          <PaymentPlan
            enabled={customPlan}
            onToggle={(v) => { setCustomPlan(v); if (v && planRows.length === 0) setPlanRows([{ description: 'Sinal', percentage: 50, due_date: issueDate }, { description: 'Saldo na entrega', percentage: 50, due_date: expirationDate }]); }}
            rows={planRows}
            onChange={setPlanRows}
            total={currentTotal}
            issueDate={issueDate}
          />

          {/* Detailed Costs Summary Card */}
          <div className="bg-slate-900 text-white p-5 rounded-xl shadow-lg space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 pb-2 border-b border-slate-800">
              Resumo Financeiro em Tempo Real
            </h4>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-slate-400">
                <span>Área Total de Pedras:</span>
                <span className="font-mono font-semibold text-slate-200">
                  {formatArea(calculationResult?.total_area_m2 || 0)}
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Custo de Materiais:</span>
                <span className="font-mono font-semibold text-slate-200">
                  {formatCurrency(calculationResult?.material_cost || 0)}
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Custo de Acabamentos:</span>
                <span className="font-mono font-semibold text-slate-200">
                  {formatCurrency(calculationResult?.finishing_cost || 0)}
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Custo de Serviços / Furos:</span>
                <span className="font-mono font-semibold text-slate-200">
                  {formatCurrency(calculationResult?.service_cost || 0)}
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Custo de Frete:</span>
                <span className="font-mono font-semibold text-slate-200">
                  {formatCurrency(calculationResult?.freight_cost || 0)}
                </span>
              </div>

              <div className="pt-2 border-t border-slate-800 flex justify-between text-xs font-bold text-slate-300">
                <span>CUSTO TOTAL:</span>
                <span className="font-mono text-slate-100">{formatCurrency(currentCost)}</span>
              </div>

              <div className="flex justify-between text-xs font-medium text-emerald-400">
                <span>Lucro Bruto Previsto:</span>
                <span className="font-mono">+{formatCurrency(currentProfit)}</span>
              </div>
            </div>

            {/* Final Price Highlight */}
            <div className="pt-4 border-t border-slate-700/80">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Preço Final da Proposta
              </div>
              <div className="text-3xl font-extrabold font-mono text-emerald-400 mt-1">
                {formatCurrency(currentTotal)}
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleSaveQuote}
              className="w-full py-3 px-4 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs rounded-lg shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2 mt-4"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Gravando...' : 'Salvar e Gerar Proposta'}</span>
            </button>
          </div>

        </div>

      </div>

      {/* Modal: Finishes & Services Drawer */}
      {modalType && activeItemIndexForModal !== null && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900 tracking-tight">
                  {modalType === 'finishes' ? 'Adicionar Acabamentos à Peça' : 'Adicionar Serviços & Furos à Peça'}
                </h3>
                <p className="text-xs text-slate-500">
                  Item: <strong className="text-slate-800">{items[activeItemIndexForModal]?.description}</strong>
                </p>
              </div>
              <button 
                onClick={() => {
                  setModalType(null);
                  setActiveItemIndexForModal(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Catalog List */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Selecione para incluir:
              </label>
              <div className="grid grid-cols-1 gap-2 max-h-56 overflow-y-auto pr-1">
                {modalType === 'finishes' ? (
                  finishesCatalog.map((f) => (
                    <div 
                      key={f.id}
                      className="p-2.5 rounded-lg border border-slate-200 hover:border-emerald-500 flex items-center justify-between bg-slate-50/50"
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-900">{f.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {formatCurrency(f.price)} / {f.unit} ({f.pricing_type})
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddFinishToItem(f)}
                        className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-md shadow-xs"
                      >
                        + Adicionar
                      </button>
                    </div>
                  ))
                ) : (
                  servicesCatalog.map((s) => (
                    <div 
                      key={s.id}
                      className="p-2.5 rounded-lg border border-slate-200 hover:border-emerald-500 flex items-center justify-between bg-slate-50/50"
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-900">{s.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {formatCurrency(s.price)} / {s.unit} ({s.pricing_type})
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddServiceToItem(s)}
                        className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-md shadow-xs"
                      >
                        + Adicionar
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Currently Selected in this Item */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Itens Atualmente Vinculados:
              </label>
              {modalType === 'finishes' ? (
                items[activeItemIndexForModal]?.finishes?.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">Nenhum acabamento adicionado a esta peça ainda.</p>
                ) : (
                  <div className="space-y-1.5">
                    {items[activeItemIndexForModal]?.finishes?.map((f, fi) => (
                      <div key={fi} className="flex items-center justify-between p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                        <span>{f.name} ({f.quantity} {f.unit} - {formatCurrency(f.price * f.quantity)})</span>
                        <button 
                          onClick={() => handleRemoveFinishFromItem(fi)}
                          className="text-rose-600 hover:text-rose-800 font-bold p-1"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                items[activeItemIndexForModal]?.services?.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">Nenhum serviço ou recorte adicionado a esta peça ainda.</p>
                ) : (
                  <div className="space-y-1.5">
                    {items[activeItemIndexForModal]?.services?.map((s, si) => (
                      <div key={si} className="flex items-center justify-between p-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900">
                        <span>{s.name} ({s.quantity} {s.unit} - {formatCurrency(s.price * s.quantity)})</span>
                        <button 
                          onClick={() => handleRemoveServiceFromItem(si)}
                          className="text-rose-600 hover:text-rose-800 font-bold p-1"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )
              )}
            </div>

            <div className="pt-3 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setModalType(null);
                  setActiveItemIndexForModal(null);
                }}
                className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg"
              >
                Concluir Ajustes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick New Customer Modal */}
      {showNewCustomerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleCreateCustomerSubmit} className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Cadastrar Novo Cliente</h3>
              <button type="button" onClick={() => setShowNewCustomerModal(false)} className="text-slate-400 hover:text-slate-700">✕</button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nome / Razão Social *</label>
                <input 
                  type="text" 
                  required
                  value={newCustName} 
                  onChange={(e) => setNewCustName(e.target.value)} 
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  placeholder="Nome completo ou da empresa"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Telefone / WhatsApp</label>
                  <input 
                    type="text" 
                    value={newCustPhone} 
                    onChange={(e) => setNewCustPhone(e.target.value)} 
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    placeholder="(21) 99999-9999"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">CPF / CNPJ</label>
                  <input 
                    type="text" 
                    value={newCustDoc} 
                    onChange={(e) => setNewCustDoc(e.target.value)} 
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    placeholder="000.000.000-00"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Endereço da Obra</label>
                <input 
                  type="text" 
                  value={newCustAddress} 
                  onChange={(e) => setNewCustAddress(e.target.value)} 
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  placeholder="Rua, número e bairro"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Cidade</label>
                <input 
                  type="text" 
                  value={newCustCity} 
                  onChange={(e) => setNewCustCity(e.target.value)} 
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  placeholder="Ex: São Gonçalo, Niterói..."
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowNewCustomerModal(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg"
              >
                Salvar Cliente
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
