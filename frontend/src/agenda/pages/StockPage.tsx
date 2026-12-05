import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { 
  Package, 
  AlertTriangle, 
  Plus, 
  ArrowUpRight, 
  ArrowDownLeft, 
  History, 
  Edit3, 
  Eye, 
  EyeOff, 
  Search,
  Check,
  X,
  Boxes
} from 'lucide-react';

import {
  type AgendaStockMovement,
  type AgendaStockMovementReason,
  type AgendaStockMovementType,
  type AgendaStockProduct,
  type AgendaStockUnit,
  getAgendaStockMovements,
  getAgendaStockProducts,
  saveAgendaStockMovements,
  saveAgendaStockProducts,
} from '@/agenda/services/agendaStock.service';
import { getActiveProfile } from '@/agenda/profile/terms';
import { appLogger } from '@/utils/logger';
import { CommissionMode } from './StockPage.types';
import { InputField, InputLabel, ProductCommissionFields } from './StockPage.productCommissionFields';
import { Card, calcMarginPercent, formatCurrency, formatQty, fromIsoToDateInput, newId, toIsoDateFromInput, toNumber } from './StockPage.shared';

// --- Componente Principal ---

export function StockPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [products, setProducts] = useState<AgendaStockProduct[]>([]);
  const [movements, setMovements] = useState<AgendaStockMovement[]>([]);

  const [isCreating, setIsCreating] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftCategory, setDraftCategory] = useState('');
  const [draftUnit, setDraftUnit] = useState<AgendaStockUnit>('un');
  const [draftSku, setDraftSku] = useState('');
  const [draftBarcode, setDraftBarcode] = useState('');
  const [draftSupplier, setDraftSupplier] = useState('');
  const [draftUsedInServices, setDraftUsedInServices] = useState(true);
  const [draftSoldToCustomer, setDraftSoldToCustomer] = useState(false);

  const [draftStockQty, setDraftStockQty] = useState('0');
  const [draftMinQty, setDraftMinQty] = useState('0');
  const [draftLocation, setDraftLocation] = useState('');
  const [draftExpiresAt, setDraftExpiresAt] = useState('');
  const [draftAverageCost, setDraftAverageCost] = useState('');
  const [draftSalePrice, setDraftSalePrice] = useState('');
  const [draftCommissionMode, setDraftCommissionMode] = useState<CommissionMode>('percent');
  const [draftCommissionPercent, setDraftCommissionPercent] = useState('0');
  const [draftCommissionFixed, setDraftCommissionFixed] = useState('0');
  const commissionEnabled = getActiveProfile().features.stockProductCommission;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<any>(null);

  const [movementProductId, setMovementProductId] = useState('');
  const [movementType, setMovementType] = useState<AgendaStockMovementType>('out');
  const [movementReason, setMovementReason] = useState<AgendaStockMovementReason>('manual_exit');
  const [movementQty, setMovementQty] = useState('1');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const [p, m] = await Promise.all([getAgendaStockProducts(), getAgendaStockMovements()]);
        if (!alive) return;
        setProducts(p);
        setMovements(m);
        if (!movementProductId && p.length > 0) setMovementProductId(p[0].id);
      } catch (e: any) {
        appLogger.error(e);
        toast.error(String(e?.message || 'Falha ao carregar estoque'));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const productById = useMemo(() => {
    const m = new Map<string, AgendaStockProduct>();
    for (const p of products) m.set(p.id, p);
    return m;
  }, [products]);

  const lowStock = useMemo(() => {
    return products
      .filter((p) => p.active !== false)
      .filter((p) => p.stockQuantity <= p.lowStockThreshold)
      .sort((a, b) => a.stockQuantity - b.stockQuantity);
  }, [products]);

  const persist = async (nextProducts: AgendaStockProduct[], nextMovements?: AgendaStockMovement[]) => {
    setSaving(true);
    try {
      await Promise.all([saveAgendaStockProducts(nextProducts), nextMovements ? saveAgendaStockMovements(nextMovements) : Promise.resolve()]);
      setProducts(nextProducts);
      if (nextMovements) setMovements(nextMovements);
      toast.success('Estoque atualizado com sucesso.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao salvar alterações'));
    } finally {
      setSaving(false);
    }
  };

  const onCreateProduct = async () => {
    const name = draftName.trim();
    if (!name) return toast.error('Nome é obrigatório.');
    const category = draftCategory.trim();
    if (!category) return toast.error('Categoria é obrigatória.');
    const sku = draftSku.trim();
    if (!sku) return toast.error('SKU é obrigatório.');

    if (!draftUsedInServices && !draftSoldToCustomer) {
      return toast.error('Marque ao menos 1 tipo de uso.');
    }

    const stockQty = Math.max(0, toNumber(draftStockQty) ?? 0);
    const minQty = Math.max(0, toNumber(draftMinQty) ?? 0);
    const averageCost = draftAverageCost.trim() ? Math.max(0, toNumber(draftAverageCost) ?? 0) : null;
    const salePrice = draftSoldToCustomer && draftSalePrice.trim() ? Math.max(0, toNumber(draftSalePrice) ?? 0) : null;
    const barberCommissionMode: CommissionMode = commissionEnabled && draftSoldToCustomer && draftCommissionMode === 'fixed' ? 'fixed' : 'percent';
    const barberCommissionPercent = commissionEnabled && draftSoldToCustomer && barberCommissionMode === 'percent' ? Math.max(0, toNumber(draftCommissionPercent) ?? 0) : 0;
    const barberCommissionFixedValue = commissionEnabled && draftSoldToCustomer && barberCommissionMode === 'fixed' ? Math.max(0, toNumber(draftCommissionFixed) ?? 0) : 0;

    const next: AgendaStockProduct[] = [
      {
        id: newId(),
        name,
        category,
        unit: draftUnit,
        sku,
        barcode: draftBarcode.trim() ? draftBarcode.trim() : null,
        supplier: draftSupplier.trim() ? draftSupplier.trim() : null,
        usedInServices: !!draftUsedInServices,
        soldToCustomer: !!draftSoldToCustomer,
        stockQuantity: stockQty,
        lowStockThreshold: minQty,
        active: true,
        location: draftLocation.trim() ? draftLocation.trim() : null,
        expiresAt: toIsoDateFromInput(draftExpiresAt),
        averageCost,
        salePrice,
        barberCommissionMode,
        barberCommissionPercent,
        barberCommissionFixedValue,
      },
      ...products,
    ];

    await persist(next);
    setIsCreating(false);
    setDraftName('');
    setDraftCategory('');
    setDraftUnit('un');
    setDraftSku('');
    setDraftBarcode('');
    setDraftSupplier('');
    setDraftUsedInServices(true);
    setDraftSoldToCustomer(false);
    setDraftStockQty('0');
    setDraftMinQty('0');
    setDraftLocation('');
    setDraftExpiresAt('');
    setDraftAverageCost('');
    setDraftSalePrice('');
    setDraftCommissionMode('percent');
    setDraftCommissionPercent('0');
    setDraftCommissionFixed('0');
  };

  const startEdit = (p: AgendaStockProduct) => {
    setEditingId(p.id);
    setEditDraft({
      id: p.id,
      name: p.name,
      category: p.category || '',
      unit: p.unit || 'un',
      sku: p.sku || '',
      barcode: p.barcode || '',
      supplier: p.supplier || '',
      usedInServices: !!p.usedInServices,
      soldToCustomer: !!p.soldToCustomer,
      stockQuantity: String(p.stockQuantity ?? 0),
      lowStockThreshold: String(p.lowStockThreshold ?? 0),
      location: p.location || '',
      expiresAt: fromIsoToDateInput(p.expiresAt || null),
      averageCost: p.averageCost != null ? String(p.averageCost) : '',
      salePrice: p.salePrice != null ? String(p.salePrice) : '',
      barberCommissionMode: p.barberCommissionMode === 'fixed' ? 'fixed' : 'percent',
      barberCommissionPercent: String(p.barberCommissionPercent ?? 0),
      barberCommissionFixedValue: String(p.barberCommissionFixedValue ?? 0),
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditDraft(null);
  };

  const saveEdit = async () => {
    if (!editingId || !editDraft) return;
    const name = String(editDraft.name || '').trim();
    const category = String(editDraft.category || '').trim();
    const sku = String(editDraft.sku || '').trim();
    if (!name || !category || !sku) return toast.error('Preencha os campos obrigatórios.');
    if (!editDraft.usedInServices && !editDraft.soldToCustomer) return toast.error('Selecione um tipo de uso.');

    const stockQuantity = Math.max(0, toNumber(String(editDraft.stockQuantity || '0')) ?? 0);
    const lowStockThreshold = Math.max(0, toNumber(String(editDraft.lowStockThreshold || '0')) ?? 0);
    const averageCost = String(editDraft.averageCost || '').trim() ? Math.max(0, toNumber(String(editDraft.averageCost)) ?? 0) : null;
    const salePrice = editDraft.soldToCustomer && String(editDraft.salePrice || '').trim() ? Math.max(0, toNumber(String(editDraft.salePrice)) ?? 0) : null;
    // Sem a flag do perfil o produto mantém a comissão que já tinha.
    const keepCommission = !commissionEnabled;
    const barberCommissionMode: CommissionMode = editDraft.soldToCustomer && editDraft.barberCommissionMode === 'fixed' ? 'fixed' : 'percent';
    const barberCommissionPercent = editDraft.soldToCustomer && barberCommissionMode === 'percent' ? Math.max(0, toNumber(String(editDraft.barberCommissionPercent || '0')) ?? 0) : 0;
    const barberCommissionFixedValue = editDraft.soldToCustomer && barberCommissionMode === 'fixed' ? Math.max(0, toNumber(String(editDraft.barberCommissionFixedValue || '0')) ?? 0) : 0;

    const next = products.map((p) => {
      if (p.id !== editingId) return p;
      return {
        ...p,
        name,
        category,
        unit: editDraft.unit as AgendaStockUnit,
        sku,
        barcode: String(editDraft.barcode || '').trim() || null,
        supplier: String(editDraft.supplier || '').trim() || null,
        usedInServices: !!editDraft.usedInServices,
        soldToCustomer: !!editDraft.soldToCustomer,
        stockQuantity,
        lowStockThreshold,
        location: String(editDraft.location || '').trim() || null,
        expiresAt: toIsoDateFromInput(String(editDraft.expiresAt || '')),
        averageCost,
        salePrice,
        ...(keepCommission ? {} : { barberCommissionMode, barberCommissionPercent, barberCommissionFixedValue }),
      } satisfies AgendaStockProduct;
    });

    await persist(next);
    cancelEdit();
  };

  const toggleActive = async (id: string) => {
    const next = products.map((p) => (p.id === id ? { ...p, active: !p.active } : p));
    await persist(next);
  };

  const onRegisterMovement = async () => {
    const productId = String(movementProductId || '').trim();
    if (!productId) return toast.error('Selecione um produto.');
    const qty = toNumber(movementQty);
    if (qty == null || qty <= 0) return toast.error('Quantidade inválida.');
    const product = productById.get(productId);
    if (!product) return toast.error('Produto inválido.');

    if (movementType === 'out' && movementReason === 'sale' && !product.soldToCustomer) {
      return toast.error('Este produto não é para venda.');
    }

    const delta = movementType === 'in' ? qty : -qty;
    const nextProducts = products.map((p) =>
      p.id === productId
        ? { ...p, stockQuantity: Math.max(0, Number((p.stockQuantity + delta).toFixed(6))) }
        : p
    );

    const movement: AgendaStockMovement = {
      id: newId(),
      at: new Date().toISOString(),
      productId,
      type: movementType,
      quantity: qty,
      reason: movementReason,
    };

    const nextMovements = [movement, ...movements].slice(0, 5000);
    await persist(nextProducts, nextMovements);
    setMovementQty('1');
  };

  const reasonOptions = useMemo(() => {
    if (movementType === 'in') return [{ value: 'manual_entry', label: 'Entrada manual' } as const];
    return [
      { value: 'manual_exit', label: 'Saída manual' } as const,
      { value: 'sale', label: 'Venda avulsa' } as const,
    ];
  }, [movementType]);

  useEffect(() => {
    setMovementReason(movementType === 'in' ? 'manual_entry' : 'manual_exit');
  }, [movementType]);

  const movementSelectedProduct = useMemo(() => {
    const id = String(movementProductId || '').trim();
    return id ? productById.get(id) || null : null;
  }, [movementProductId, productById]);

  const movementProductOptions = useMemo(() => {
    if (movementType === 'out' && movementReason === 'sale') {
      const sellables = products.filter((p) => p.soldToCustomer);
      return sellables.length > 0 ? sellables : products;
    }
    return products;
  }, [movementReason, movementType, products]);

  // --- Renderização ---

  if (loading) {
    return (
      <div className="flex min-h-[60vh] w-full flex-col items-center justify-center gap-4 text-slate-400">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-indigo-600" />
        <p className="text-sm font-medium">Sincronizando estoque...</p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[100vw] min-h-screen overflow-x-hidden bg-slate-50/50 p-4 sm:p-6 lg:p-8 space-y-6 sm:space-y-8 font-sans text-slate-900">
      
      {/* Header Section */}
      <div className="mx-auto max-w-7xl flex flex-col gap-4 md:flex-row md:items-end md:justify-between w-full">
        <div className="w-full md:w-auto">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">Gestão de Estoque</h1>
          <p className="mt-1 text-sm sm:text-base text-slate-500">Controle insumos de serviços e produtos para revenda.</p>
        </div>
        <div className="flex w-full md:w-auto">
          <button
            onClick={() => setIsCreating((v) => !v)}
            className={`w-full md:w-auto flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-6 text-sm font-bold transition-all active:scale-95 shadow-md
              ${isCreating 
                ? 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50' 
                : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-indigo-200'}`}
          >
            {isCreating ? <X size={18} /> : <Plus size={18} />}
            {isCreating ? 'Cancelar Cadastro' : 'Novo Produto'}
          </button>
        </div>
      </div>

      {/* Alert Section */}
      {lowStock.length > 0 && (
        <div className="mx-auto max-w-7xl rounded-2xl border border-amber-200 bg-amber-50/80 p-4 sm:p-6 shadow-sm w-full">
          <div className="flex items-center gap-2 text-amber-800 mb-4">
            <AlertTriangle size={20} className="fill-amber-500 text-white flex-shrink-0" />
            <h2 className="text-sm sm:text-base font-bold">Atenção: Estoque Baixo ({lowStock.length})</h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 w-full">
            {lowStock.slice(0, 8).map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-xl border border-amber-200 bg-white px-3 py-3 shadow-sm min-h-[44px]">
                <span className="text-xs sm:text-sm font-semibold text-slate-700 truncate pr-2">{p.name}</span>
                <span className="shrink-0 text-[10px] sm:text-xs font-black text-rose-600 bg-rose-50 px-2 py-1 rounded-lg">
                  {formatQty(p.stockQuantity)} {p.unit}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Form */}
      {isCreating && (
        <div className="mx-auto max-w-7xl w-full">
          <Card className="animate-in fade-in slide-in-from-top-4 duration-300 w-full">
            <div className="p-4 sm:p-6 lg:p-8 w-full">
              <div className="flex items-center gap-3 mb-6 sm:mb-8 border-b border-slate-100 pb-4">
                <div className="p-2 sm:p-3 bg-indigo-50 text-indigo-600 rounded-xl flex-shrink-0">
                  <Boxes size={20} className="sm:w-6 sm:h-6" />
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-bold text-slate-900">Cadastrar Produto</h3>
                  <p className="text-xs sm:text-sm text-slate-500">Preencha as informações técnicas e financeiras.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 w-full">
                <div className="md:col-span-2 w-full">
                  <InputLabel required>Nome do Produto</InputLabel>
                  <InputField value={draftName} onChange={(e) => setDraftName(e.target.value)} placeholder="Ex: Shampoo Anticaspa 500ml" />
                </div>
                <div className="w-full">
                  <InputLabel required>Categoria</InputLabel>
                  <InputField value={draftCategory} onChange={(e) => setDraftCategory(e.target.value)} placeholder="Ex: Cabelo" />
                </div>

                <div className="w-full">
                  <InputLabel required>Unidade</InputLabel>
                  <InputField value={draftUnit} onChange={(e) => setDraftUnit(e.target.value as any)} type="select">
                    <option value="un">Unidade (un)</option>
                    <option value="ml">Mililitro (ml)</option>
                    <option value="g">Grama (g)</option>
                  </InputField>
                </div>
                <div className="w-full">
                  <InputLabel required>SKU / Código</InputLabel>
                  <InputField value={draftSku} onChange={(e) => setDraftSku(e.target.value)} placeholder="SHAMP-001" />
                </div>
                <div className="w-full">
                  <InputLabel>EAN / Cód. Barras</InputLabel>
                  <InputField value={draftBarcode} onChange={(e) => setDraftBarcode(e.target.value)} placeholder="789..." inputMode="numeric" />
                </div>

                <div className="md:col-span-3 rounded-2xl bg-slate-50 p-4 sm:p-6 border border-slate-100 space-y-4 w-full">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-slate-700">Configurações de Uso</h4>
                    <span className="text-[10px] text-indigo-600 font-bold uppercase bg-indigo-50 px-2 py-1 rounded-full">Recomendado</span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-4 sm:gap-8 w-full">
                    <label className="flex items-center gap-3 cursor-pointer group min-h-[44px] sm:min-h-0">
                      <div className={`flex h-6 w-6 sm:h-5 sm:w-5 items-center justify-center rounded-lg border-2 transition-all flex-shrink-0
                        ${draftUsedInServices ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-300'}`}>
                        {draftUsedInServices && <Check size={14} strokeWidth={4} />}
                      </div>
                      <input type="checkbox" className="hidden" checked={draftUsedInServices} onChange={(e) => setDraftUsedInServices(e.target.checked)} />
                      <span className="text-sm font-semibold text-slate-700 group-hover:text-indigo-600 transition-colors select-none">Uso em serviços internos</span>
                    </label>
                    <label className="flex items-center gap-3 cursor-pointer group min-h-[44px] sm:min-h-0">
                      <div className={`flex h-6 w-6 sm:h-5 sm:w-5 items-center justify-center rounded-lg border-2 transition-all flex-shrink-0
                        ${draftSoldToCustomer ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-300'}`}>
                        {draftSoldToCustomer && <Check size={14} strokeWidth={4} />}
                      </div>
                      <input type="checkbox" className="hidden" checked={draftSoldToCustomer} onChange={(e) => setDraftSoldToCustomer(e.target.checked)} />
                      <span className="text-sm font-semibold text-slate-700 group-hover:text-indigo-600 transition-colors select-none">Disponível para Venda</span>
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:col-span-1 gap-3 sm:gap-4 w-full">
                  <div className="w-full">
                    <InputLabel>Estoque Inicial</InputLabel>
                    <InputField value={draftStockQty} onChange={(e) => setDraftStockQty(e.target.value)} inputMode="decimal" />
                  </div>
                  <div className="w-full">
                    <InputLabel>Estoque Mín.</InputLabel>
                    <InputField value={draftMinQty} onChange={(e) => setDraftMinQty(e.target.value)} inputMode="decimal" />
                  </div>
                </div>
                <div className="w-full">
                  <InputLabel>Localização</InputLabel>
                  <InputField value={draftLocation} onChange={(e) => setDraftLocation(e.target.value)} placeholder="Ex: Prateleira A2" />
                </div>
                <div className="w-full">
                  <InputLabel>Data de Validade</InputLabel>
                  <InputField type="date" value={draftExpiresAt} onChange={(e) => setDraftExpiresAt(e.target.value)} />
                </div>

                <div className="md:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-4 w-full">
                  <div className="w-full">
                    <InputLabel>Custo Médio (R$)</InputLabel>
                    <InputField value={draftAverageCost} onChange={(e) => setDraftAverageCost(e.target.value)} placeholder="0,00" inputMode="decimal" />
                  </div>
                  <div className="w-full">
                    <InputLabel>Preço de Venda (R$)</InputLabel>
                    <InputField 
                      value={draftSalePrice} 
                      onChange={(e) => setDraftSalePrice(e.target.value)} 
                      placeholder="0,00" 
                      inputMode="decimal" 
                      disabled={!draftSoldToCustomer}
                    />
                  </div>
                  <div className="flex items-end w-full">
                    <div className="w-full min-h-[44px] sm:min-h-[40px] bg-slate-50 border border-slate-100 rounded-xl flex items-center px-4 justify-between">
                      <span className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase">Margem Bruta:</span>
                      <span className="text-sm font-bold text-indigo-600">
                        {(() => {
                          const m = calcMarginPercent(toNumber(draftAverageCost) ?? null, toNumber(draftSalePrice) ?? null);
                          return m == null ? '—' : `${m.toFixed(1)}%`;
                        })()}
                      </span>
                    </div>
                  </div>
                  {commissionEnabled ? (
                    <ProductCommissionFields
                      mode={draftCommissionMode}
                      percent={draftCommissionPercent}
                      fixed={draftCommissionFixed}
                      disabled={!draftSoldToCustomer}
                      onMode={setDraftCommissionMode}
                      onPercent={setDraftCommissionPercent}
                      onFixed={setDraftCommissionFixed}
                    />
                  ) : null}
                </div>
              </div>

              <div className="mt-8 flex flex-col sm:flex-row justify-end gap-3 border-t border-slate-100 pt-6 w-full">
                <button onClick={() => setIsCreating(false)} className="min-h-[44px] w-full sm:w-auto px-8 rounded-xl text-sm font-bold text-slate-500 hover:bg-slate-100 transition-all border border-transparent hover:border-slate-200">
                  Descartar
                </button>
                <button
                  disabled={saving}
                  onClick={() => void onCreateProduct()}
                  className="min-h-[44px] w-full sm:w-auto px-10 rounded-xl bg-slate-900 text-white text-sm font-bold shadow-md shadow-slate-200 hover:bg-slate-800 transition-all active:scale-95 disabled:opacity-50"
                >
                  {saving ? 'Salvando...' : 'Confirmar Cadastro'}
                </button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Movement Registration Section */}
      <div className="mx-auto max-w-7xl w-full">
        <Card className="w-full">
          <div className="p-4 sm:p-6 w-full">
            <div className="flex items-center gap-3 mb-4 sm:mb-6">
               <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl flex-shrink-0"><Plus size={18} /></div>
               <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">Movimentação Rápida</h3>
                  <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5">Registre entradas e saídas manualmente.</p>
               </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-6 gap-4 w-full">
              <div className="md:col-span-2 w-full">
                <InputLabel>Produto</InputLabel>
                <InputField value={movementProductId} onChange={(e) => setMovementProductId(e.target.value)} type="select">
                  {movementProductOptions.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </InputField>
                {movementType === 'out' && movementReason === 'sale' && (
                  <p className="mt-1.5 text-[10px] text-slate-500 italic ml-1 truncate">
                    Venda sugerida: <span className="font-bold text-slate-900">{formatCurrency(movementSelectedProduct?.salePrice)}</span>
                  </p>
                )}
              </div>
              
              <div className="md:col-span-1 w-full">
                <InputLabel>Fluxo</InputLabel>
                <InputField value={movementType} onChange={(e) => setMovementType(e.target.value as any)} type="select">
                  <option value="in">Entrada (+)</option>
                  <option value="out">Saída (-)</option>
                </InputField>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-2 md:col-span-2 gap-4 w-full">
                <div className="w-full">
                  <InputLabel>Qtd</InputLabel>
                  <InputField value={movementQty} onChange={(e) => setMovementQty(e.target.value)} inputMode="decimal" />
                </div>

                <div className="w-full">
                  <InputLabel>Motivo</InputLabel>
                  <InputField value={movementReason} onChange={(e) => setMovementReason(e.target.value as any)} type="select">
                    {reasonOptions.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </InputField>
                </div>
              </div>

              <div className="md:col-span-1 flex items-end w-full mt-2 md:mt-0">
                <button
                  disabled={saving}
                  onClick={() => void onRegisterMovement()}
                  className="min-h-[44px] w-full rounded-xl bg-slate-900 text-white text-xs font-bold uppercase tracking-widest hover:bg-slate-800 transition-all active:scale-95 disabled:opacity-50 shadow-md shadow-slate-200"
                >
                  {saving ? '...' : 'Registrar'}
                </button>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Main Inventory List */}
      <div className="mx-auto max-w-7xl space-y-4 w-full">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between px-2 gap-3 w-full">
          <h3 className="text-lg font-bold flex items-center gap-2 text-slate-900">
            <Boxes size={20} className="text-slate-400" />
            Inventário Geral
          </h3>
          <div className="w-full sm:w-auto flex-shrink-0">
             <div className="relative w-full sm:w-64">
                <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-all" placeholder="Buscar por nome, SKU..." />
             </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 w-full">
          {products.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 sm:p-20 rounded-3xl bg-white border border-dashed border-slate-300 text-center w-full">
               <Boxes size={48} className="text-slate-200 mb-4" />
               <p className="text-slate-500 font-medium text-sm sm:text-base">Seu estoque está vazio. Cadastre o primeiro produto.</p>
            </div>
          ) : (
            products.map((p) => (
              <Card key={p.id} className={`transition-all w-full ${editingId === p.id ? 'ring-2 ring-indigo-500' : ''}`}>
                <div className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 w-full">
                  
                  {/* Info Principal */}
                  <div className="flex items-start gap-3 sm:gap-4 flex-1 min-w-0 w-full">
                    <div className={`h-12 w-12 shrink-0 rounded-2xl flex items-center justify-center 
                      ${p.stockQuantity <= p.lowStockThreshold ? 'bg-amber-50 text-amber-600' : 'bg-slate-50 text-slate-400'}`}>
                      <Package size={24} className="sm:w-6 sm:h-6 w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1 w-full">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-bold text-slate-900 truncate text-sm sm:text-base">{p.name}</span>
                        {!p.active && <span className="text-[9px] sm:text-[10px] font-black uppercase text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded flex-shrink-0">Inativo</span>}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] sm:text-xs text-slate-500">
                        <span className="bg-slate-100 px-2 py-0.5 rounded-md text-slate-600 font-medium truncate max-w-[120px]">{p.category}</span>
                        <span className="truncate">SKU: <span className="font-mono">{p.sku}</span></span>
                        {p.location && <span className="flex items-center gap-1 opacity-80 truncate max-w-[120px]">📍 {p.location}</span>}
                      </div>
                    </div>
                  </div>

                  {/* Detalhes Numéricos e Ações */}
                  <div className="grid grid-cols-3 md:grid-cols-4 gap-3 sm:gap-6 md:gap-8 w-full md:w-auto border-t border-slate-100 md:border-0 pt-4 md:pt-0">
                    <div className="text-left">
                       <p className="text-[10px] font-bold text-slate-400 uppercase truncate">Qtd Atual</p>
                       <p className={`text-sm sm:text-base font-black truncate mt-0.5 ${p.stockQuantity <= p.lowStockThreshold ? 'text-rose-600' : 'text-slate-900'}`}>
                         {formatQty(p.stockQuantity)} <span className="text-[9px] sm:text-[10px] text-slate-400 font-semibold">{p.unit}</span>
                       </p>
                    </div>
                    <div className="text-left">
                       <p className="text-[10px] font-bold text-slate-400 uppercase truncate">Custo Médio</p>
                       <p className="text-xs sm:text-sm font-bold text-slate-700 mt-1 truncate">{formatCurrency(p.averageCost)}</p>
                    </div>
                    <div className="text-left">
                       <p className="text-[10px] font-bold text-slate-400 uppercase truncate">Preço Venda</p>
                       <p className="text-xs sm:text-sm font-bold text-indigo-600 mt-1 truncate">{formatCurrency(p.salePrice)}</p>
                    </div>
                    
                    <div className="col-span-3 md:col-span-1 flex items-center justify-end gap-2 mt-2 md:mt-0">
                      <button
                        onClick={() => (editingId === p.id ? cancelEdit() : startEdit(p))}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-50 hover:text-indigo-600 transition-all border border-slate-200 sm:border-transparent sm:hover:border-slate-200 bg-white"
                        title="Editar"
                        aria-label="Editar"
                      >
                        <Edit3 size={18} />
                      </button>
                      <button
                        onClick={() => void toggleActive(p.id)}
                        className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-all border bg-white
                          ${p.active ? 'text-slate-400 hover:text-rose-500 border-slate-200 hover:border-rose-200 hover:bg-rose-50' : 'text-emerald-500 border-emerald-200 hover:bg-emerald-50'}`}
                        title={p.active ? 'Desativar' : 'Ativar'}
                        aria-label={p.active ? 'Desativar' : 'Ativar'}
                      >
                        {p.active ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Edit Drawer (Inline) */}
                {editingId === p.id && editDraft && (
                  <div className="bg-slate-50 p-4 sm:p-6 border-t border-slate-100 space-y-4 sm:space-y-6 animate-in slide-in-from-top-2 duration-200 w-full">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 w-full">
                      <div className="sm:col-span-2 w-full">
                        <InputLabel>Nome</InputLabel>
                        <InputField value={editDraft.name} onChange={(e) => setEditDraft((d: any) => ({ ...d, name: e.target.value }))} />
                      </div>
                      <div className="w-full">
                        <InputLabel>Categoria</InputLabel>
                        <InputField value={editDraft.category} onChange={(e) => setEditDraft((d: any) => ({ ...d, category: e.target.value }))} />
                      </div>
                      <div className="w-full">
                        <InputLabel>Unidade</InputLabel>
                        <InputField value={editDraft.unit} onChange={(e) => setEditDraft((d: any) => ({ ...d, unit: e.target.value }))} type="select">
                          <option value="un">un</option>
                          <option value="ml">ml</option>
                          <option value="g">g</option>
                        </InputField>
                      </div>
                      <div className="w-full">
                        <InputLabel>SKU</InputLabel>
                        <InputField value={editDraft.sku} onChange={(e) => setEditDraft((d: any) => ({ ...d, sku: e.target.value }))} />
                      </div>
                      <div className="w-full">
                        <InputLabel>Cód. Barras</InputLabel>
                        <InputField value={editDraft.barcode} onChange={(e) => setEditDraft((d: any) => ({ ...d, barcode: e.target.value }))} inputMode="numeric" />
                      </div>
                      <div className="w-full">
                        <InputLabel>Qtd Atual</InputLabel>
                        <InputField value={editDraft.stockQuantity} onChange={(e) => setEditDraft((d: any) => ({ ...d, stockQuantity: e.target.value }))} inputMode="decimal" />
                      </div>
                      <div className="w-full">
                        <InputLabel>Qtd Mínima</InputLabel>
                        <InputField value={editDraft.lowStockThreshold} onChange={(e) => setEditDraft((d: any) => ({ ...d, lowStockThreshold: e.target.value }))} inputMode="decimal" />
                      </div>
                      <div className="w-full">
                        <InputLabel>Custo</InputLabel>
                        <InputField value={editDraft.averageCost} onChange={(e) => setEditDraft((d: any) => ({ ...d, averageCost: e.target.value }))} inputMode="decimal" />
                      </div>
                      <div className="w-full">
                        <InputLabel>Preço Venda</InputLabel>
                        <InputField value={editDraft.salePrice} onChange={(e) => setEditDraft((d: any) => ({ ...d, salePrice: e.target.value }))} disabled={!editDraft.soldToCustomer} inputMode="decimal" />
                      </div>
                      {commissionEnabled ? (
                        <ProductCommissionFields
                          mode={editDraft.barberCommissionMode === 'fixed' ? 'fixed' : 'percent'}
                          percent={editDraft.barberCommissionPercent}
                          fixed={editDraft.barberCommissionFixedValue}
                          disabled={!editDraft.soldToCustomer}
                          onMode={(m) => setEditDraft((d: any) => ({ ...d, barberCommissionMode: m }))}
                          onPercent={(v) => setEditDraft((d: any) => ({ ...d, barberCommissionPercent: v }))}
                          onFixed={(v) => setEditDraft((d: any) => ({ ...d, barberCommissionFixedValue: v }))}
                        />
                      ) : null}
                    </div>
                    
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 py-4 px-4 bg-white rounded-xl border border-slate-200 w-full">
                       <label className="flex items-center gap-3 cursor-pointer min-h-[32px] sm:min-h-0 w-full sm:w-auto">
                          <input type="checkbox" className="rounded text-indigo-600 h-5 w-5 sm:h-4 sm:w-4 flex-shrink-0" checked={!!editDraft.usedInServices} onChange={(e) => setEditDraft((d: any) => ({ ...d, usedInServices: e.target.checked }))} />
                          <span className="text-sm sm:text-xs font-bold text-slate-700 select-none">Uso em Serviços Internos</span>
                       </label>
                       <label className="flex items-center gap-3 cursor-pointer min-h-[32px] sm:min-h-0 w-full sm:w-auto">
                          <input type="checkbox" className="rounded text-indigo-600 h-5 w-5 sm:h-4 sm:w-4 flex-shrink-0" checked={!!editDraft.soldToCustomer} onChange={(e) => setEditDraft((d: any) => ({ ...d, soldToCustomer: e.target.checked }))} />
                          <span className="text-sm sm:text-xs font-bold text-slate-700 select-none">Disponível para Venda</span>
                       </label>
                    </div>
                    
                    <div className="flex flex-col sm:flex-row justify-end gap-3 w-full pt-2">
                       <button onClick={cancelEdit} className="min-h-[44px] w-full sm:w-auto px-6 rounded-xl text-sm font-bold text-slate-500 hover:bg-slate-200 border border-slate-200 sm:border-transparent bg-white sm:bg-transparent">Cancelar</button>
                       <button onClick={() => void saveEdit()} className="min-h-[44px] w-full sm:w-auto px-8 rounded-xl bg-slate-900 text-white text-sm font-bold shadow-md active:scale-95 transition-all">Salvar Alterações</button>
                    </div>
                  </div>
                )}
              </Card>
            ))
          )}
        </div>
      </div>

      {/* Recent Movements Log */}
      <div className="mx-auto max-w-7xl w-full">
        <Card className="w-full">
          <div className="p-4 sm:p-6 border-b border-slate-100 flex items-center justify-between w-full">
             <div className="flex items-center gap-2">
                <History size={18} className="text-slate-400" />
                <h3 className="text-sm sm:text-base font-bold text-slate-900">Log de Movimentações</h3>
             </div>
             <button className="text-[10px] font-bold uppercase tracking-widest text-indigo-600 hover:underline min-h-[32px] px-2">Ver Completo</button>
          </div>
          <div className="p-0 w-full">
            {movements.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-sm italic w-full">Sem movimentações registradas.</div>
            ) : (
              <div className="w-full overflow-x-auto custom-scrollbar">
                <div className="min-w-[600px] w-full">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-slate-50/80 text-[10px] font-bold uppercase tracking-widest text-slate-400 border-b border-slate-100">
                        <th className="px-4 sm:px-6 py-3">Data/Hora</th>
                        <th className="px-4 sm:px-6 py-3">Produto</th>
                        <th className="px-4 sm:px-6 py-3">Operação</th>
                        <th className="px-4 sm:px-6 py-3">Motivo</th>
                        <th className="px-4 sm:px-6 py-3 text-right">Qtd</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {movements.slice(0, 10).map((m) => (
                        <tr key={m.id} className="text-xs hover:bg-slate-50/50 transition-colors">
                          <td className="px-4 sm:px-6 py-3 sm:py-4 text-slate-500 whitespace-nowrap">{new Date(m.at).toLocaleString('pt-BR')}</td>
                          <td className="px-4 sm:px-6 py-3 sm:py-4 font-bold text-slate-700 truncate max-w-[200px]">{productById.get(m.productId)?.name || 'Removido'}</td>
                          <td className="px-4 sm:px-6 py-3 sm:py-4 whitespace-nowrap">
                             <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-bold uppercase text-[9px] tracking-wider
                               ${m.type === 'in' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
                               {m.type === 'in' ? <ArrowDownLeft size={10} /> : <ArrowUpRight size={10} />}
                               {m.type === 'in' ? 'Entrada' : 'Saída'}
                             </span>
                          </td>
                          <td className="px-4 sm:px-6 py-3 sm:py-4 text-slate-600 whitespace-nowrap">
                            {m.reason === 'manual_entry' ? 'Manual (+)' : m.reason === 'manual_exit' ? 'Manual (-)' : 'Venda Cliente'}
                          </td>
                          <td className="px-4 sm:px-6 py-3 sm:py-4 text-right font-black text-slate-900 whitespace-nowrap">{formatQty(m.quantity)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}