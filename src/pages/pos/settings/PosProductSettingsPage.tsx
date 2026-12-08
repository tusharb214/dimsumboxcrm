 import React, { useEffect, useState } from 'react';
import { Package, Save, AlertTriangle, Plus, Trash2, X, Layers } from 'lucide-react';
import toast from 'react-hot-toast';
import { posSetupApi } from '../../../api/posServices';
import { FranchiseProduct } from '../../../types/pos';
import { LanguageProvider, useLanguage } from '../i18n/LanguageContext';
import { LanguageToggle } from '../billing/LanguageToggle';
import { ProductOptionsEditor } from './ProductOptionsEditor';
import { useNavigate } from 'react-router-dom';

interface Draft {
  sellingPrice: string;
  piecesPerPlate: string;
  unitsPerPacket: string;
  lowStockThreshold: string;
  stockProductId: string;
  isRawStockProduct: boolean;
  nameHi: string;
  categoryHi: string;
}

const PosProductSettingsContent: React.FC = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [products, setProducts] = useState<FranchiseProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});

  // Sync from admin
  const [syncing, setSyncing] = useState(false);

  // Add custom product
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newNameHi, setNewNameHi] = useState('');
  const [newCategoryHi, setNewCategoryHi] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newPieces, setNewPieces] = useState('1');
  const [newStock, setNewStock] = useState('0');
  const [newThreshold, setNewThreshold] = useState('20');
  const [adding, setAdding] = useState(false);

  // Delete
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [stockPackets, setStockPackets] = useState<Record<number, string>>({});
  const [stockUpdatingId, setStockUpdatingId] = useState<number | null>(null);
  const [stockHistory, setStockHistory] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  // Product whose option steps are being edited (null = editor closed)
  const [optionsProduct, setOptionsProduct] = useState<FranchiseProduct | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await posSetupApi.getAllProducts();
      const list: FranchiseProduct[] = (res.data as any)?.data ?? [];
      setProducts(list);
      const d: Record<number, Draft> = {};
      list.forEach(p => {
        d[p.id] = {
          sellingPrice: String(p.sellingPrice ?? ''),
          piecesPerPlate: String(p.piecesPerPlate ?? 1),
          unitsPerPacket: String(p.unitsPerPacket ?? 1),
          lowStockThreshold: String(p.lowStockThreshold ?? 20),
          stockProductId: p.stockProductId ? String(p.stockProductId) : '',
          isRawStockProduct: Boolean(p.isRawStockProduct),
          nameHi: p.nameHi ?? '',
          categoryHi: p.categoryHi ?? '',
        };
      });
      setDrafts(d);
    } catch {
      toast.error(t('settings.toast.loadFailed'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  // Refreshes the product list (e.g. option step counts) without the loading
  // skeleton and without resetting unsaved edits in the product cards.
  const refreshProductsOnly = async () => {
    try {
      const res = await posSetupApi.getAllProducts();
      setProducts((res.data as any)?.data ?? []);
    } catch {
      // Keep the current list; the next full load will catch up.
    }
  };

  const updateDraft = (
    id: number,
    field: keyof Draft,
    value: string | boolean
  ) => {
    setDrafts(prev => ({
      ...prev,
      [id]: { ...prev[id], [field]: value },
    }));
  };


  const toggleAvailable = async (p: FranchiseProduct) => {
    try {
      await posSetupApi.updateProduct(p.id, { isAvailable: !p.isAvailable });
      setProducts(prev => prev.map(x => x.id === p.id ? { ...x, isAvailable: !p.isAvailable } : x));
      toast.success(!p.isAvailable ? t('settings.toast.enabled') : t('settings.toast.disabled'));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || t('settings.toast.updateFailed'));
    }
  };

  const saveProduct = async (p: FranchiseProduct) => {
    const draft = drafts[p.id];
    if (!draft) return;
    const sellingPrice = parseFloat(draft.sellingPrice);
    const piecesPerPlate = parseInt(draft.piecesPerPlate, 10);
    const lowStockThreshold = parseInt(draft.lowStockThreshold, 10);
    const unitsPerPacket = parseInt(draft.unitsPerPacket, 10);
    const stockProductId = draft.stockProductId
      ? parseInt(draft.stockProductId, 10)
      : null;

    if (isNaN(sellingPrice) || sellingPrice <= 0) {
      return toast.error(t('settings.toast.invalidPrice'));
    }

    if (isNaN(piecesPerPlate) || piecesPerPlate <= 0) {
      return toast.error(t('settings.toast.invalidPieces'));
    }

    if (isNaN(unitsPerPacket) || unitsPerPacket <= 0) {
      return toast.error(t('settings.toast.invalidUnits'));
    }

    setSavingId(p.id);

    try {
      await posSetupApi.updateProduct(p.id, {
        sellingPrice,
        piecesPerPlate,
        lowStockThreshold: isNaN(lowStockThreshold) ? undefined : lowStockThreshold,
        unitsPerPacket,
        stockProductId,
        isRawStockProduct: draft.isRawStockProduct,
        nameHi: draft.nameHi.trim() || null,
        categoryHi: draft.categoryHi.trim() || null,
      });
      await load();
      toast.success(t('settings.toast.updated', { name: p.name }));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || t('settings.toast.updateFailed'));
    } finally {
      setSavingId(null);
    }
  };

  const syncNewProducts = async () => {
    setSyncing(true);
    try {
      const res = await posSetupApi.importProducts();
      const before = products.length;
      await load(); // refresh full list with drafts rebuilt
      const after = (res.data as any)?.data?.length ?? before;
      const newCount = after - before;
      toast.success(newCount > 0 ? t('settings.toast.synced', { count: newCount }) : t('settings.toast.nothingToSync'));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || t('settings.toast.syncFailed'));
    } finally {
      setSyncing(false);
    }
  };

  const addCustomProduct = async () => {
    if (!newName.trim()) return toast.error(t('settings.toast.enterName'));
    const price = parseFloat(newPrice);
    if (isNaN(price) || price <= 0) return toast.error(t('settings.toast.invalidPrice'));
    const pieces = parseInt(newPieces, 10);
    if (isNaN(pieces) || pieces <= 0) return toast.error(t('settings.toast.invalidPieces'));
    const stock = parseInt(newStock, 10);
    const threshold = parseInt(newThreshold, 10);

    setAdding(true);
    try {
      await posSetupApi.addCustomProduct({
        name: newName.trim(),
        category: newCategory.trim() || undefined,
        sellingPrice: price,
        piecesPerPlate: pieces,
        stockPieces: isNaN(stock) ? 0 : stock,
        lowStockThreshold: isNaN(threshold) ? 20 : threshold,
        nameHi: newNameHi.trim() || null,
        categoryHi: newCategoryHi.trim() || null,
      });
      toast.success(t('settings.toast.added', { name: newName.trim() }));
      setNewName(''); setNewCategory(''); setNewPrice('');
      setNewNameHi(''); setNewCategoryHi('');
      setNewPieces('1'); setNewStock('0'); setNewThreshold('20');
      setShowAddForm(false);
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || t('settings.toast.addFailed'));
    } finally {
      setAdding(false);
    }
  };

  const deleteProduct = async (p: FranchiseProduct) => {
    if (!window.confirm(t('settings.confirmDelete', { name: p.name }))) return;
    setDeletingId(p.id);
    try {
      await posSetupApi.deleteProduct(p.id);
      setProducts(prev => prev.filter(x => x.id !== p.id));
      toast.success(t('settings.toast.deleted', { name: p.name }));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || t('settings.toast.deleteFailed'));
    } finally {
      setDeletingId(null);
    }
  };

  const addStock = async (p: FranchiseProduct) => {
    const packets = parseInt(stockPackets[p.id] || '', 10);

    if (isNaN(packets) || packets <= 0) {
      return toast.error(t('settings.toast.invalidPackets'));
    }

    setStockUpdatingId(p.id);

    try {
      const res = await posSetupApi.addStock(p.id, { packets });

      const updated: FranchiseProduct = (res.data as any).data;

      setProducts(prev =>
        prev.map(x =>
          x.id === updated.id ? updated : x
        )
      );

      setStockPackets(prev => ({
        ...prev,
        [p.id]: '',
      }));

      toast.success(t('settings.toast.stockAdded', { count: packets }));
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || t('settings.toast.stockAddFailed')
      );
    } finally {
      setStockUpdatingId(null);
    }
  };

  const stockLabel = (p: FranchiseProduct) => {
    const stockProduct = p.stockProductId
      ? products.find(x => x.id === p.stockProductId)
      : p;

    const pieces = stockProduct?.stockPieces ?? 0;

    const unitsPerPacket =
      stockProduct?.unitsPerPacket && stockProduct.unitsPerPacket > 0
        ? stockProduct.unitsPerPacket
        : 1;

    const packets = Math.floor(pieces / unitsPerPacket);
    const loose = pieces % unitsPerPacket;

    return t('settings.stockLabel', { packets, loose });
  };
  const isLow = (p: FranchiseProduct) =>
    (p.stockPieces ?? 0) <= (p.lowStockThreshold ?? 20);

  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3, 4].map(i => <div key={i} className="skeleton h-20 rounded-xl" />)}
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-[fadeIn_0.3s_ease-out] overflow-x-hidden">
      <div className="flex items-start justify-between flex-wrap gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-black flex items-center gap-2">
            <Package className="w-5 h-5 text-[#E3422C]" /> {t('settings.title')}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {t('settings.subtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <LanguageToggle />
          <button
            onClick={() => setShowAddForm(v => !v)}
            className="min-h-[44px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#fdece8] text-[#E3422C] border border-[#f3c9be] hover:bg-[#fbdcd4] transition-all"
          >
            <Plus className="w-3.5 h-3.5" /> {t('settings.addProduct')}
          </button>
          <button
            onClick={syncNewProducts}
            disabled={syncing}
            className="min-h-[44px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-50 transition-all"
          >
            {syncing ? t('settings.syncing') : t('settings.syncFromAdmin')}
          </button>
        </div>
      </div>

      {showAddForm && (
        <div className="card p-4 border border-[#f3c9be] space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-black">{t('settings.newCustomProduct')}</p>
            <button onClick={() => setShowAddForm(false)} className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-black">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="text-xs text-slate-500 mb-1 block">{t('settings.productNameRequired')}</label>
              <input value={newName} onChange={e => setNewName(e.target.value)}
                placeholder={t('settings.productNamePlaceholder')} className="input-field w-full text-sm" />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">{t('settings.category')}</label>
              <input value={newCategory} onChange={e => setNewCategory(e.target.value)}
                placeholder={t('settings.categoryPlaceholder')} className="input-field w-full text-sm" />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">{t('settings.nameHi')}</label>
              <input value={newNameHi} onChange={e => setNewNameHi(e.target.value)} lang="hi"
                placeholder={t('settings.hindiPlaceholder')} className="input-field w-full text-sm" />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">{t('settings.categoryHi')}</label>
              <input value={newCategoryHi} onChange={e => setNewCategoryHi(e.target.value)} lang="hi"
                placeholder={t('settings.hindiPlaceholder')} className="input-field w-full text-sm" />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">{t('settings.sellingPriceRequired')}</label>
              <input type="number" value={newPrice} onChange={e => setNewPrice(e.target.value)}
                placeholder="e.g. 20" className="input-field w-full text-sm" />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">
                {t('settings.piecesPerPlateRequired')}
              </label>
              <input
                type="number"
                value={newPieces}
                onChange={e => setNewPieces(e.target.value)}
                placeholder="e.g. 6"
                className="input-field w-full text-sm"
              />
            </div>



            <div>
              <label className="text-xs text-slate-500 mb-1 block">{t('settings.openingStock')}</label>
              <input type="number" value={newStock} onChange={e => setNewStock(e.target.value)}
                placeholder="e.g. 0" className="input-field w-full text-sm" />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">{t('settings.lowStockAlert')}</label>
              <input type="number" value={newThreshold} onChange={e => setNewThreshold(e.target.value)}
                placeholder="e.g. 20" className="input-field w-full text-sm" />
            </div>
          </div>

          <p className="text-xs text-slate-500">
            {t('settings.addFormHelp')}
          </p>
          <button
            onClick={addCustomProduct}
            disabled={adding}
            className="min-h-[44px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#E3422C] text-white hover:bg-[#c93a24] disabled:opacity-50 transition-all"
          >
            {adding ? t('settings.adding') : t('settings.addProduct')}
          </button>
        </div>
      )}

      {products.length === 0 ? (
        <div className="card p-8 text-center text-slate-500 text-sm">
          {t('settings.noProducts')}
        </div>
      ) : (
        <div className="space-y-3">
          {products.map(p => {
            const draft = drafts[p.id] || {
              sellingPrice: '',
              piecesPerPlate: '1',
              unitsPerPacket: '1',
              lowStockThreshold: '20',
              stockProductId: '',
              isRawStockProduct: false,
              nameHi: '',
              categoryHi: '',
            };
            const low = isLow(p);
            return (
              <div key={p.id} className={`card p-4 border ${low ? 'border-red-300' : 'border-slate-200'}`}>
                <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-black break-words">{p.name}</p>
                    <p className="text-xs text-slate-500">{p.category}{p.brand ? ` · ${p.brand}` : ''}</p>
                  </div>
                  <div className="flex items-center gap-3 flex-wrap">
                    {low && (
                      <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-red-50 text-red-600 border border-red-200">
                        <AlertTriangle className="w-3 h-3" /> {t('settings.lowStock')}
                      </span>
                    )}
                    <button
                      onClick={() => setOptionsProduct(p)}
                      className="min-h-[44px] flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium bg-[#fdece8] text-[#E3422C] border border-[#f3c9be] hover:bg-[#fbdcd4] transition-all"
                    >
                      <Layers className="w-3.5 h-3.5" /> {t('settings.options')}
                      {p.optionGroups && p.optionGroups.length > 0 ? ` (${p.optionGroups.length})` : ''}
                    </button>
                    <button
                      onClick={() => toggleAvailable(p)}
                      className={`relative w-11 h-6 rounded-full transition-colors ${p.isAvailable ? 'bg-emerald-500' : 'bg-slate-300'}`}
                    >
                      <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${p.isAvailable ? 'translate-x-5' : ''}`} />
                    </button>
                    <span className="text-xs text-slate-500 w-16">{p.isAvailable ? t('settings.enabled') : t('settings.disabled')}</span>
                    <button
                      onClick={() => deleteProduct(p)}
                      disabled={deletingId === p.id}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50 disabled:opacity-50 transition-colors"
                      title={t('settings.deleteProduct')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">{t('settings.nameHi')}</label>
                    <input value={draft.nameHi} lang="hi"
                      onChange={e => updateDraft(p.id, 'nameHi', e.target.value)}
                      placeholder={p.name}
                      className="input-field w-full text-sm" />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">{t('settings.categoryHi')}</label>
                    <input value={draft.categoryHi} lang="hi"
                      onChange={e => updateDraft(p.id, 'categoryHi', e.target.value)}
                      placeholder={p.category}
                      className="input-field w-full text-sm" />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">{t('settings.sellingPrice')}</label>
                    <input type="number" value={draft.sellingPrice}
                      onChange={e => updateDraft(p.id, 'sellingPrice', e.target.value)}
                      className="input-field w-full text-sm" />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">{t('settings.piecesPerPlate')}</label>
                    <input type="number" value={draft.piecesPerPlate}
                      onChange={e => updateDraft(p.id, 'piecesPerPlate', e.target.value)}
                      className="input-field w-full text-sm" />
                  </div>

                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">
                      {draft.stockProductId ? t('settings.stockUnit') : t('settings.piecesPerPacket')}
                    </label>

                    {draft.stockProductId ? (
                      <div className="input-field w-full text-sm bg-slate-100 text-slate-500">
                        {t('settings.packetEquals', {
                          count: products.find(
                            x => x.id === Number(draft.stockProductId)
                          )?.unitsPerPacket ?? 1,
                        })}
                      </div>
                    ) : (
                      <input
                        type="number"
                        min="1"
                        value={draft.unitsPerPacket}
                        onChange={e =>
                          updateDraft(p.id, 'unitsPerPacket', e.target.value)
                        }
                        className="input-field w-full text-sm"
                      />
                    )}
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">{t('settings.lowStockAlert')}</label>
                    <input type="number" value={draft.lowStockThreshold}
                      onChange={e => updateDraft(p.id, 'lowStockThreshold', e.target.value)}
                      className="input-field w-full text-sm" />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      {t('settings.rawStockProduct')}
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.isRawStockProduct}
                        onChange={(e) =>
                          updateDraft(p.id, 'isRawStockProduct', e.target.checked)
                        }
                        className="h-4 w-4"
                      />
                      <span className="text-sm text-slate-300">
                        {t('settings.useAsRawStock')}
                      </span>
                    </label>
                  </div>

                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">
                      {t('settings.stockMapping')}
                    </label>

                    <select
                      value={draft.stockProductId}
                      onChange={e =>
                        updateDraft(p.id, 'stockProductId', e.target.value)
                      }
                      className="input-field w-full text-sm"
                    >
                      <option value="">{t('settings.ownStock')}</option>

                      {products
                        .filter(
                          stockProduct =>
                            stockProduct.id !== p.id &&
                            stockProduct.isRawStockProduct === true
                        )
                        .map(stockProduct => (
                          <option key={stockProduct.id} value={stockProduct.id}>
                            {stockProduct.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs text-slate-500 mb-1 block">
                      {t('settings.currentStock')}
                    </label>

                    <p
                      className={`text-sm font-semibold pt-2 ${low ? 'text-red-600' : 'text-emerald-600'
                        }`}
                    >
                      {stockLabel({
                        ...p,
                        stockProductId: draft.stockProductId
                          ? Number(draft.stockProductId)
                          : p.stockProductId,
                      })}
                    </p>

                    {p.stockUpdatedAt && (
                      <p className="text-[11px] text-slate-400 mt-1">
                        {t('settings.updated')}{' '}
                        {new Date(p.stockUpdatedAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    )}
                  </div>

                  {(() => {
                    // Material stock comes only from the franchise warehouse
                    const stockTarget = p.stockProductId
                      ? products.find(x => x.id === p.stockProductId) ?? p
                      : p;
                    if (stockTarget.materialId) {
                      return (
                        <div>
                          <label className="text-xs text-slate-500 mb-1 block">
                            {t('settings.addStockPackets')}
                          </label>
                          <button
                            onClick={() => navigate('/dashboard/warehouse')}
                            className="min-h-[44px] w-full px-3 py-2 rounded-lg text-xs font-medium border border-[#E3422C] text-[#E3422C] bg-white hover:bg-[#E3422C] hover:text-white transition-all"
                          >
                            {t('settings.takeFromWarehouse')}
                          </button>
                          <p className="text-[11px] text-slate-400 mt-1">
                            {t('settings.stockFromWarehouse')}
                          </p>
                        </div>
                      );
                    }
                    return (
                      <div>
                        <label className="text-xs text-slate-500 mb-1 block">
                          {t('settings.addStockPackets')}
                        </label>

                        <div className="flex gap-2">
                          <input
                            type="number"
                            min="1"
                            value={stockPackets[p.id] || ''}
                            onChange={e =>
                              setStockPackets(prev => ({
                                ...prev,
                                [p.id]: e.target.value,
                              }))
                            }
                            placeholder={t('settings.packetsPlaceholder')}
                            className="input-field w-full text-sm"
                          />

                          <button
                            onClick={() => addStock(p)}
                            disabled={stockUpdatingId === p.id}
                            className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-medium bg-[#E3422C] text-white hover:bg-[#c93a24] disabled:opacity-50 whitespace-nowrap"
                          >
                            {stockUpdatingId === p.id ? t('settings.adding') : t('settings.add')}
                          </button>
                        </div>

                        <p className="text-[11px] text-slate-400 mt-1">
                          {t('settings.packetEquals', {
                            count: p.stockProductId
                              ? products.find(x => x.id === p.stockProductId)?.unitsPerPacket ?? 1
                              : p.unitsPerPacket ?? 1,
                          })}
                        </p>
                      </div>
                    );
                  })()}
                </div>

                <div className="flex justify-end">
                  <button
                    onClick={() => saveProduct(p)}
                    disabled={savingId === p.id}
                    className="min-h-[44px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#E3422C] text-white hover:bg-[#c93a24] disabled:opacity-50 transition-all"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingId === p.id ? t('settings.saving') : t('settings.saveChanges')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {optionsProduct && (
        <ProductOptionsEditor
          product={optionsProduct}
          onClose={() => setOptionsProduct(null)}
          onChanged={refreshProductsOnly}
        />
      )}
    </div>
  );
};

// Wrapped in LanguageProvider so the EN / HI choice (saved in localStorage) applies here too.
const PosProductSettingsPage: React.FC = () => (
  <LanguageProvider>
    <PosProductSettingsContent />
  </LanguageProvider>
);

export default PosProductSettingsPage;