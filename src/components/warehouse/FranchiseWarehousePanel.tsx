import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Boxes, RefreshCw, ArrowRightLeft, CalendarDays, History, X,
  ShoppingBag, SlidersHorizontal, PackageOpen
} from 'lucide-react';
import toast from 'react-hot-toast';
import { franchiseWarehouseApi, adminFranchiseWarehouseApi } from '../../api/services';
import {
  FranchiseWarehouseStock, FranchiseWarehouseTxn, DailyToStore, FranchiseWarehouseTxnType
} from '../../types';

// One panel for both sides:
//   mode="franchise" → my own warehouse, "Take to Store" button
//   mode="admin"     → any franchise's warehouse, "Adjust" button
interface Props {
  mode: 'franchise' | 'admin';
  franchiseId?: string | number; // required when mode = admin
}

type Tab = 'stock' | 'daily' | 'history';

// ─── helpers ──────────────────────────────────────────────────────
const toIso = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};
const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
};
const money = (v?: number | null) =>
  v == null ? '—' : `₹${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

// "3 pkt + 20 pcs" style label
const qtyLabel = (pieces: number, perPacket: number) => {
  const abs = Math.abs(pieces);
  if (!perPacket || perPacket <= 0) return `${abs} pcs`;
  const pk = Math.floor(abs / perPacket);
  const loose = abs % perPacket;
  if (pk === 0) return `${loose} pcs`;
  if (loose === 0) return `${pk} pkt`;
  return `${pk} pkt + ${loose} pcs`;
};
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
const errMsg = (err: any, fallback: string) => err?.response?.data?.message || fallback;
const listFrom = (res: any): any[] => {
  const raw = res?.data;
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.data)) return raw.data;
  return [];
};

const TYPE_LABEL: Record<FranchiseWarehouseTxnType, string> = {
  PURCHASE_IN: 'Purchased',
  TO_STORE: 'To Store',
  ADJUSTMENT: 'Adjustment',
};
const TYPE_BADGE: Record<FranchiseWarehouseTxnType, string> = {
  PURCHASE_IN: 'badge-success',
  TO_STORE: 'badge-info',
  ADJUSTMENT: 'badge-warning',
};

// ─── component ────────────────────────────────────────────────────
const FranchiseWarehousePanel: React.FC<Props> = ({ mode, franchiseId }) => {
  const navigate = useNavigate();
  const isAdmin = mode === 'admin';

  const [tab, setTab] = useState<Tab>('stock');

  const [stock, setStock] = useState<FranchiseWarehouseStock[]>([]);
  const [stockLoading, setStockLoading] = useState(true);

  const [from, setFrom] = useState(toIso(daysAgo(29)));
  const [to, setTo] = useState(toIso(new Date()));
  const [typeFilter, setTypeFilter] = useState<'ALL' | FranchiseWarehouseTxnType>('ALL');

  const [daily, setDaily] = useState<DailyToStore[]>([]);
  const [history, setHistory] = useState<FranchiseWarehouseTxn[]>([]);
  const [listLoading, setListLoading] = useState(false);

  // Take-to-store modal (franchise)
  const [takeItem, setTakeItem] = useState<FranchiseWarehouseStock | null>(null);
  const [takeUnit, setTakeUnit] = useState<'PACKET' | 'PIECE'>('PACKET');
  const [takeQty, setTakeQty] = useState('');
  const [takeNote, setTakeNote] = useState('');
  const [taking, setTaking] = useState(false);

  // Adjust modal (admin)
  const [adjItem, setAdjItem] = useState<FranchiseWarehouseStock | null>(null);
  const [adjDirection, setAdjDirection] = useState<'ADD' | 'REMOVE'>('REMOVE');
  const [adjPieces, setAdjPieces] = useState('');
  const [adjNote, setAdjNote] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  // ── loaders ──
  const loadStock = useCallback(async () => {
    setStockLoading(true);
    try {
      const res = isAdmin
        ? await adminFranchiseWarehouseApi.getStock(franchiseId!)
        : await franchiseWarehouseApi.getStock();
      setStock(listFrom(res));
    } catch (err) {
      toast.error(errMsg(err, 'Failed to load warehouse stock'));
    } finally {
      setStockLoading(false);
    }
  }, [isAdmin, franchiseId]);

  const loadDaily = useCallback(async () => {
    setListLoading(true);
    try {
      const params = { from, to };
      const res = isAdmin
        ? await adminFranchiseWarehouseApi.getDailyToStore(franchiseId!, params)
        : await franchiseWarehouseApi.getDailyToStore(params);
      setDaily(listFrom(res));
    } catch (err) {
      toast.error(errMsg(err, 'Failed to load daily report'));
    } finally {
      setListLoading(false);
    }
  }, [isAdmin, franchiseId, from, to]);

  const loadHistory = useCallback(async () => {
    setListLoading(true);
    try {
      const params = { from, to, type: typeFilter === 'ALL' ? undefined : typeFilter };
      const res = isAdmin
        ? await adminFranchiseWarehouseApi.getTransactions(franchiseId!, params)
        : await franchiseWarehouseApi.getTransactions(params);
      setHistory(listFrom(res));
    } catch (err) {
      toast.error(errMsg(err, 'Failed to load history'));
    } finally {
      setListLoading(false);
    }
  }, [isAdmin, franchiseId, from, to, typeFilter]);

  useEffect(() => { loadStock(); }, [loadStock]);
  useEffect(() => {
    if (tab === 'daily') loadDaily();
    if (tab === 'history') loadHistory();
  }, [tab, loadDaily, loadHistory]);

  const refreshAll = () => {
    loadStock();
    if (tab === 'daily') loadDaily();
    if (tab === 'history') loadHistory();
  };

  // ── totals ──
  const totals = useMemo(() => ({
    items: stock.filter(s => s.quantityPieces > 0).length,
    value: stock.reduce((sum, s) => sum + Number(s.stockValue || 0), 0),
    bought: stock.reduce((sum, s) => sum + (s.totalInPieces || 0), 0),
    toStore: stock.reduce((sum, s) => sum + (s.totalToStorePieces || 0), 0),
  }), [stock]);

  // ── take to store ──
  const openTake = (s: FranchiseWarehouseStock) => {
    setTakeItem(s);
    setTakeUnit(s.unitsPerPacket > 0 ? 'PACKET' : 'PIECE');
    setTakeQty('');
    setTakeNote('');
  };
  const takePieces = useMemo(() => {
    const q = parseInt(takeQty, 10);
    if (!takeItem || isNaN(q) || q <= 0) return 0;
    return takeUnit === 'PACKET' ? q * (takeItem.unitsPerPacket || 0) : q;
  }, [takeQty, takeUnit, takeItem]);
  const takeShort = !!takeItem && takePieces > takeItem.quantityPieces;

  const submitTake = async () => {
    if (!takeItem) return;
    const q = parseInt(takeQty, 10);
    if (isNaN(q) || q <= 0) return toast.error('Enter a quantity greater than 0');
    if (takeShort) return toast.error('Not enough stock in your warehouse');
    setTaking(true);
    try {
      await franchiseWarehouseApi.takeToStore({
        materialId: takeItem.materialId,
        unitType: takeUnit,
        quantity: q,
        note: takeNote.trim() || undefined,
      });
      toast.success(`${qtyLabel(takePieces, takeItem.unitsPerPacket)} of ${takeItem.materialName} moved to store`);
      setTakeItem(null);
      refreshAll();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to move stock to store'));
    } finally {
      setTaking(false);
    }
  };

  // ── admin adjust ──
  const openAdjust = (s: FranchiseWarehouseStock) => {
    setAdjItem(s);
    setAdjDirection('REMOVE');
    setAdjPieces('');
    setAdjNote('');
  };
  const submitAdjust = async () => {
    if (!adjItem) return;
    const n = parseInt(adjPieces, 10);
    if (isNaN(n) || n <= 0) return toast.error('Enter pieces greater than 0');
    if (!adjNote.trim()) return toast.error('Enter a reason');
    const signed = adjDirection === 'ADD' ? n : -n;
    if (adjItem.quantityPieces + signed < 0) return toast.error('Balance cannot go below 0');
    setAdjusting(true);
    try {
      await adminFranchiseWarehouseApi.adjust(franchiseId!, {
        materialId: adjItem.materialId,
        pieces: signed,
        note: adjNote.trim(),
      });
      toast.success('Warehouse adjusted');
      setAdjItem(null);
      refreshAll();
    } catch (err) {
      toast.error(errMsg(err, 'Failed to adjust'));
    } finally {
      setAdjusting(false);
    }
  };

  // ── UI pieces ──
  const tabBtn = (key: Tab, label: string, Icon: React.ElementType) => (
    <button
      key={key}
      onClick={() => setTab(key)}
      className={`flex-1 flex items-center justify-center gap-1.5 py-3 text-xs font-semibold transition-colors ${
        tab === key ? 'text-[#E3422C] border-b-2 border-[#E3422C] bg-[#E3422C]/5' : 'text-black/50 hover:text-black/80'
      }`}
    >
      <Icon className="w-3.5 h-3.5" /> {label}
    </button>
  );

  const dateFilter = (
    <div className="flex flex-wrap items-end gap-2">
      <div>
        <label className="label">From</label>
        <input type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} className="input-field py-2" />
      </div>
      <div>
        <label className="label">To</label>
        <input type="date" value={to} min={from} onChange={e => setTo(e.target.value)} className="input-field py-2" />
      </div>
      {tab === 'history' && (
        <div>
          <label className="label">Type</label>
          <select
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value as any)}
            className="input-field py-2"
          >
            <option value="ALL">All</option>
            <option value="PURCHASE_IN">Purchased</option>
            <option value="TO_STORE">To Store</option>
            <option value="ADJUSTMENT">Adjustment</option>
          </select>
        </div>
      )}
    </div>
  );

  const loadingRow = <div className="py-10 text-center text-sm text-black/50">Loading…</div>;

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="bg-[#FFEEE7] rounded-xl px-3 py-2 border border-[#E3422C]/40">
          <p className="text-xs text-black/60">Items in stock</p>
          <p className="text-lg font-bold text-black">{totals.items}</p>
        </div>
        <div className="bg-[#FFEEE7] rounded-xl px-3 py-2 border border-[#E3422C]/40">
          <p className="text-xs text-black/60">Stock value</p>
          <p className="text-lg font-bold text-black truncate">{money(totals.value)}</p>
        </div>
        <div className="bg-[#FFEEE7] rounded-xl px-3 py-2 border border-[#E3422C]/40">
          <p className="text-xs text-black/60">Total bought</p>
          <p className="text-lg font-bold text-black">{totals.bought} pcs</p>
        </div>
        <div className="bg-[#FFEEE7] rounded-xl px-3 py-2 border border-[#E3422C]/40">
          <p className="text-xs text-black/60">Sent to store</p>
          <p className="text-lg font-bold text-black">{totals.toStore} pcs</p>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex border-b border-[#E3422C] overflow-x-auto">
          {tabBtn('stock', 'Current Stock', Boxes)}
          {tabBtn('daily', 'Daily to Store', CalendarDays)}
          {tabBtn('history', 'History', History)}
          <button onClick={refreshAll} className="px-3 text-black/50 hover:text-[#E3422C]" title="Refresh">
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4">
          {/* ══ CURRENT STOCK ══ */}
          {tab === 'stock' && (
            stockLoading ? loadingRow : stock.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <PackageOpen className="w-10 h-10 mx-auto text-black/30" />
                <p className="text-sm text-black/60">
                  {isAdmin ? 'This franchise has no warehouse stock yet.' : 'Your warehouse is empty.'}
                </p>
                {!isAdmin && (
                  <button onClick={() => navigate('/dashboard/order')} className="btn-primary mx-auto text-white">
                    <ShoppingBag className="w-4 h-4" /> Place Order
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Mobile cards */}
                <div className="md:hidden space-y-3">
                  {stock.map(s => (
                    <div key={s.materialId} className="border border-[#E3422C]/40 rounded-xl p-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-black truncate">{s.materialName}</p>
                          <p className="text-xs text-black/50">{s.category || '—'}</p>
                        </div>
                        <span className={s.quantityPieces > 0 ? 'badge-success' : 'badge-danger'}>
                          {qtyLabel(s.quantityPieces, s.unitsPerPacket)}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div><p className="text-black/50">Bought</p><p className="text-black">{s.totalInPieces} pcs</p></div>
                        <div><p className="text-black/50">To store</p><p className="text-black">{s.totalToStorePieces} pcs</p></div>
                        <div><p className="text-black/50">Remaining</p><p className="font-semibold text-black">{s.quantityPieces} pcs</p></div>
                        <div><p className="text-black/50">Price/pc</p><p className="text-black">{money(s.avgPricePerPiece)}</p></div>
                        <div><p className="text-black/50">Value</p><p className="text-black">{money(s.stockValue)}</p></div>
                      </div>
                      {isAdmin ? (
                        <button onClick={() => openAdjust(s)} className="btn-secondary w-full justify-center py-2 text-sm">
                          <SlidersHorizontal className="w-4 h-4" /> Adjust
                        </button>
                      ) : (
                        <button
                          onClick={() => openTake(s)}
                          disabled={s.quantityPieces <= 0}
                          className="btn-primary w-full justify-center py-2 text-sm text-white"
                        >
                          <ArrowRightLeft className="w-4 h-4" /> Take to Store
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-[#E3422C]/30">
                        <th className="table-th text-black/60">Material</th>
                        <th className="table-th text-black/60">Bought</th>
                        <th className="table-th text-black/60">Sent to Store</th>
                        <th className="table-th text-black/60">Remaining</th>
                        <th className="table-th text-black/60">Price / pc</th>
                        <th className="table-th text-black/60">Value</th>
                        <th className="table-th text-black/60"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {stock.map(s => (
                        <tr key={s.materialId} className="border-b border-[#E3422C]/10">
                          <td className="table-td text-black">
                            <p className="font-semibold">{s.materialName}</p>
                            <p className="text-xs text-black/50">{s.category || '—'}</p>
                          </td>
                          <td className="table-td text-black">{s.totalInPieces} pcs</td>
                          <td className="table-td text-black">{s.totalToStorePieces} pcs</td>
                          <td className="table-td">
                            <span className={s.quantityPieces > 0 ? 'badge-success' : 'badge-danger'}>
                              {qtyLabel(s.quantityPieces, s.unitsPerPacket)}
                            </span>
                            <p className="text-xs text-black/50 mt-0.5">{s.quantityPieces} pcs</p>
                          </td>
                          <td className="table-td text-black">{money(s.avgPricePerPiece)}</td>
                          <td className="table-td text-black">{money(s.stockValue)}</td>
                          <td className="table-td text-right">
                            {isAdmin ? (
                              <button onClick={() => openAdjust(s)} className="btn-secondary py-1.5 px-3 text-xs ml-auto">
                                <SlidersHorizontal className="w-3.5 h-3.5" /> Adjust
                              </button>
                            ) : (
                              <button
                                onClick={() => openTake(s)}
                                disabled={s.quantityPieces <= 0}
                                className="btn-primary py-1.5 px-3 text-xs ml-auto text-white"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" /> Take to Store
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )
          )}

          {/* ══ DAILY TO STORE ══ */}
          {tab === 'daily' && (
            <div className="space-y-4">
              {dateFilter}
              {listLoading ? loadingRow : daily.length === 0 ? (
                <p className="py-10 text-center text-sm text-black/50">Nothing sent to store in this period.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-[#E3422C]/30">
                        <th className="table-th text-black/60">Date</th>
                        <th className="table-th text-black/60">Material</th>
                        <th className="table-th text-black/60">Quantity</th>
                        <th className="table-th text-black/60">Pieces</th>
                      </tr>
                    </thead>
                    <tbody>
                      {daily.map((d, i) => (
                        <tr key={`${d.date}-${d.materialId}-${i}`} className="border-b border-[#E3422C]/10">
                          <td className="table-td text-black whitespace-nowrap">{fmtDate(d.date)}</td>
                          <td className="table-td text-black">{d.materialName}</td>
                          <td className="table-td text-black">{qtyLabel(d.pieces, d.unitsPerPacket)}</td>
                          <td className="table-td text-black">{d.pieces}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ══ HISTORY ══ */}
          {tab === 'history' && (
            <div className="space-y-4">
              {dateFilter}
              {listLoading ? loadingRow : history.length === 0 ? (
                <p className="py-10 text-center text-sm text-black/50">No movements in this period.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-[#E3422C]/30">
                        <th className="table-th text-black/60">Date</th>
                        <th className="table-th text-black/60">Type</th>
                        <th className="table-th text-black/60">Material</th>
                        <th className="table-th text-black/60">Qty</th>
                        <th className="table-th text-black/60">Price / pc</th>
                        <th className="table-th text-black/60">Amount</th>
                        <th className="table-th text-black/60">Balance</th>
                        <th className="table-th text-black/60">Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map(h => (
                        <tr key={h.id} className="border-b border-[#E3422C]/10">
                          <td className="table-td text-black whitespace-nowrap text-xs">{fmtDateTime(h.createdAt)}</td>
                          <td className="table-td"><span className={TYPE_BADGE[h.type]}>{TYPE_LABEL[h.type]}</span></td>
                          <td className="table-td text-black">{h.materialName}</td>
                          <td className={`table-td font-semibold ${h.pieces >= 0 ? 'text-emerald-600' : 'text-[#E3422C]'}`}>
                            {h.pieces >= 0 ? '+' : '−'}{Math.abs(h.pieces)} pcs
                            {h.packets ? <span className="block text-xs font-normal text-black/50">{h.packets} pkt</span> : null}
                          </td>
                          <td className="table-td text-black">{h.pricePerPiece != null ? money(h.pricePerPiece) : '—'}</td>
                          <td className="table-td text-black">{h.totalAmount != null ? money(h.totalAmount) : '—'}</td>
                          <td className="table-td text-black">{h.balanceAfter}</td>
                          <td className="table-td text-black/70 text-xs">
                            {h.orderId ? `Order #${h.orderId}` : ''}
                            {h.orderId && h.note && h.note !== `Order #${h.orderId}` ? ' · ' : ''}
                            {h.note && h.note !== `Order #${h.orderId}` ? h.note : ''}
                            {!h.orderId && !h.note ? '—' : ''}
                            {h.createdByName && <span className="block text-black/40">by {h.createdByName}</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ══ TAKE TO STORE MODAL ══ */}
      {takeItem && (
        <div className="modal-overlay" onClick={() => !taking && setTakeItem(null)}>
          <div className="bg-[#fff5f0] border border-[#E3422C] rounded-2xl shadow-2xl w-full max-w-md" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 bg-[#E3422C] rounded-t-2xl">
              <h2 className="text-sm font-bold text-white">Take to Store — {takeItem.materialName}</h2>
              <button onClick={() => setTakeItem(null)} className="text-white/80 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-black">
                In your warehouse: <b>{qtyLabel(takeItem.quantityPieces, takeItem.unitsPerPacket)}</b>
                <span className="text-black/50"> ({takeItem.quantityPieces} pcs)</span>
              </p>

              <div>
                <label className="label">Unit</label>
                <div className="flex gap-2">
                  {(['PACKET', 'PIECE'] as const).map(u => (
                    <button
                      key={u}
                      onClick={() => setTakeUnit(u)}
                      disabled={u === 'PACKET' && !(takeItem.unitsPerPacket > 0)}
                      className={`flex-1 py-2 rounded-xl text-sm font-semibold border transition-all disabled:opacity-40 ${
                        takeUnit === u ? 'bg-[#E3422C] text-white border-[#E3422C]' : 'bg-white text-black border-[#E3422C]'
                      }`}
                    >
                      {u === 'PACKET' ? `Packets (${takeItem.unitsPerPacket || 0} pcs)` : 'Pieces'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="label">Quantity</label>
                <input
                  type="number"
                  min="1"
                  value={takeQty}
                  onChange={e => setTakeQty(e.target.value)}
                  placeholder={takeUnit === 'PACKET' ? 'Packets' : 'Pieces'}
                  className="input-field"
                  autoFocus
                />
                {takePieces > 0 && (
                  <p className={`text-xs mt-1 ${takeShort ? 'text-[#E3422C] font-semibold' : 'text-black/60'}`}>
                    = {takePieces} pcs{takeShort ? ` — only ${takeItem.quantityPieces} pcs available` : ''}
                  </p>
                )}
              </div>

              <div>
                <label className="label">Note (optional)</label>
                <input value={takeNote} onChange={e => setTakeNote(e.target.value)} className="input-field" maxLength={255} />
              </div>

              {takeShort && (
                <div className="rounded-xl border border-[#E3422C] bg-[#FFEEE7] p-3 text-sm text-black flex items-center justify-between gap-2">
                  <span>Not enough in your warehouse.</span>
                  <button onClick={() => navigate('/dashboard/order')} className="btn-secondary py-1.5 px-3 text-xs">
                    <ShoppingBag className="w-3.5 h-3.5" /> Place Order
                  </button>
                </div>
              )}

              <div className="flex gap-2 justify-end">
                <button onClick={() => setTakeItem(null)} className="btn-secondary" disabled={taking}>Cancel</button>
                <button onClick={submitTake} className="btn-primary text-white" disabled={taking || takeShort || takePieces <= 0}>
                  <ArrowRightLeft className="w-4 h-4" /> {taking ? 'Moving…' : 'Move to Store'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══ ADMIN ADJUST MODAL ══ */}
      {adjItem && (
        <div className="modal-overlay" onClick={() => !adjusting && setAdjItem(null)}>
          <div className="bg-[#fff5f0] border border-[#E3422C] rounded-2xl shadow-2xl w-full max-w-md" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 bg-[#E3422C] rounded-t-2xl">
              <h2 className="text-sm font-bold text-white">Adjust — {adjItem.materialName}</h2>
              <button onClick={() => setAdjItem(null)} className="text-white/80 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-black">
                Current balance: <b>{adjItem.quantityPieces} pcs</b>
                <span className="text-black/50"> ({qtyLabel(adjItem.quantityPieces, adjItem.unitsPerPacket)})</span>
              </p>
              <div className="flex gap-2">
                {(['ADD', 'REMOVE'] as const).map(d => (
                  <button
                    key={d}
                    onClick={() => setAdjDirection(d)}
                    className={`flex-1 py-2 rounded-xl text-sm font-semibold border transition-all ${
                      adjDirection === d ? 'bg-[#E3422C] text-white border-[#E3422C]' : 'bg-white text-black border-[#E3422C]'
                    }`}
                  >
                    {d === 'ADD' ? '+ Add' : '− Remove'}
                  </button>
                ))}
              </div>
              <div>
                <label className="label">Pieces</label>
                <input type="number" min="1" value={adjPieces} onChange={e => setAdjPieces(e.target.value)} className="input-field" />
              </div>
              <div>
                <label className="label">Reason (required)</label>
                <input value={adjNote} onChange={e => setAdjNote(e.target.value)} className="input-field" maxLength={255}
                  placeholder="e.g. physical count correction" />
              </div>
              <div className="flex gap-2 justify-end">
                <button onClick={() => setAdjItem(null)} className="btn-secondary" disabled={adjusting}>Cancel</button>
                <button onClick={submitAdjust} className="btn-primary text-white" disabled={adjusting}>
                  {adjusting ? 'Saving…' : 'Save Adjustment'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FranchiseWarehousePanel;