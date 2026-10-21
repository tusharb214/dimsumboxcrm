  import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Boxes,
  Package,
  TrendingUp,
  IndianRupee,
  RefreshCw,
  Search,
  Truck,
  Warehouse,
  ArrowDownToLine,
  ArrowUpFromLine,
  ClipboardList,
  Calculator,
    Download,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { warehouseApi } from '../../api/services';

interface WarehouseStock {
  id: number;
  materialId: number;
  materialName: string;
  category: string;
  unitsPerPacket: number;
  quantityPieces: number;
  averageCostPerPiece: number;
}

interface WarehouseTransaction {
  id: number;
  materialId: number;
  materialName: string;
  transactionType: 'INWARD' | 'DISPATCH' | 'ADJUSTMENT';
  packets: number;
  pieces: number;
  unitCost?: number;
  totalCost?: number;
  supplierName?: string;
  franchiseName?: string;
  referenceNumber?: string;
  notes?: string;
  createdAt: string;
}

interface Material {
  id: number;
  name: string;
  category?: string;
  unitsPerPacket?: number;
  isActive?: boolean;
  franchiseSellingPricePerPiece?: number;
}

interface Franchise {
  id: number;
  name: string;
  email?: string;
}

type Tab = 'stock' | 'inward' | 'dispatch' | 'transactions';

const BRAND = '#E3422C';

const money = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const numberFormat = (value: number) =>
  new Intl.NumberFormat('en-IN').format(Number(value) || 0);

const inputClass =
  'w-full min-w-0 rounded-xl border border-[#E3422C]/20 bg-white px-4 py-3 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition focus:border-[#E3422C] focus:ring-2 focus:ring-[#E3422C]/15 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500';

const cardClass =
  'min-w-0 rounded-2xl border border-[#E3422C]/20 bg-white p-4 shadow-sm sm:p-6';

const labelClass = 'block text-sm font-semibold text-gray-800';



const dateKey = (value?: string) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
};

const fmtDate = (value?: string) =>
  value ? new Date(value).toLocaleDateString('en-IN') : '';

const fmtTime = (value?: string) =>
  value ? new Date(value).toLocaleTimeString('en-IN') : '';

const saveWorkbook = async (
  filename: string,
  sheets: { name: string; rows: Record<string, string | number>[] }[]
) => {
  const wb = XLSX.utils.book_new();

  sheets.forEach(({ name, rows }) => {
    const ws = XLSX.utils.json_to_sheet(rows);
    const headers = Object.keys(rows[0] || {});
    ws['!cols'] = headers.map((h) => ({
      wch: Math.min(
        40,
        Math.max(h.length, ...rows.map((r) => String(r[h] ?? '').length)) + 2
      ),
    }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  });

  // Capacitor Android/iOS: save the workbook to app cache and open the native share sheet.
  // Browser: use the normal XLSX download.
  if (Capacitor.isNativePlatform()) {
    const base64Data = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
    const savedFile = await Filesystem.writeFile({
      path: filename,
      data: base64Data,
      directory: Directory.Cache,
    });
    await Share.share({
      title: filename,
      text: 'Warehouse Excel export',
      files: [savedFile.uri],
      dialogTitle: 'Export warehouse data',
    });
    return;
  }

  XLSX.writeFile(wb, filename);
};

const WarehousePage: React.FC = () => {
  const [tab, setTab] = useState<Tab>('stock');

  const [stock, setStock] = useState<WarehouseStock[]>([]);
  const [transactions, setTransactions] = useState<WarehouseTransaction[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [franchises, setFranchises] = useState<Franchise[]>([]);

  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [materialId, setMaterialId] = useState('');
  const [packets, setPackets] = useState('1');
  const [costPerPacket, setCostPerPacket] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [franchiseId, setFranchiseId] = useState('');
  const [sellingPricePerPiece, setSellingPricePerPiece] = useState('');
  const [notes, setNotes] = useState('');
    const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [productFilter, setProductFilter] = useState('');
  const [franchiseFilter, setFranchiseFilter] = useState('');
  const [transactionTypeFilter, setTransactionTypeFilter] = useState('');

  const selectedMaterial = useMemo(
    () => materials.find((item) => String(item.id) === materialId),
    [materials, materialId]
  );

  const selectedUnitsPerPacket = Number(
    selectedMaterial?.unitsPerPacket || 0
  );

  const packetCount = Math.max(0, Number(packets) || 0);

  const calculatedPieces = packetCount * selectedUnitsPerPacket;

  const loadData = async () => {
    setLoading(true);

    try {
      const [
        stockRes,
        materialsRes,
        franchisesRes,
        transactionsRes,
      ] = await Promise.all([
        warehouseApi.getStock(),
        warehouseApi.getMaterials(),
        warehouseApi.getFranchises(),
        warehouseApi.getTransactions(),
      ]);

      // Supports APIs returning either an array or { data: [...] }.
      const getArray = <T,>(response: any): T[] => {
        const result = response?.data;
        if (Array.isArray(result)) return result as T[];
        if (Array.isArray(result?.data)) return result.data as T[];
        return [];
      };

      setStock(getArray<WarehouseStock>(stockRes));
      setMaterials(getArray<Material>(materialsRes));
      setFranchises(getArray<Franchise>(franchisesRes));
      setTransactions(getArray<WarehouseTransaction>(transactionsRes));
    } catch (error) {
      console.error('Failed to load warehouse data:', error);
      toast.error('Could not load warehouse data. Check the backend connection.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    if (!materialId) {
      setSellingPricePerPiece('');
      return;
    }

    const selected = materials.find(
      (item) => String(item.id) === materialId
    );
    setSellingPricePerPiece(
      selected?.franchiseSellingPricePerPiece != null
        ? String(selected.franchiseSellingPricePerPiece)
        : ''
    );
  }, [materialId, materials]);

  const filteredStock = useMemo(() => {
    const query = search.trim().toLowerCase();

    return stock.filter((item) =>
      `${item.materialName} ${item.category || ''}`
        .toLowerCase()
        .includes(query)
    );
  }, [stock, search]);

  const totalPieces = stock.reduce(
    (sum, item) => sum + Number(item.quantityPieces || 0),
    0
  );

  const totalValue = stock.reduce(
    (sum, item) =>
      sum +
      Number(item.quantityPieces || 0) *
        Number(item.averageCostPerPiece || 0),
    0
  );

    const inRange = (value?: string) => {
    const key = dateKey(value);
    if (!key) return false;
    if (fromDate && key < fromDate) return false;
    if (toDate && key > toDate) return false;
    return true;
  };

  const rangeLabel = () =>
    fromDate || toDate
      ? `${fromDate || 'start'}_to_${toDate || 'today'}`
      : 'all-dates';

  const dateRangeInvalid = () => {
    if (fromDate && toDate && fromDate > toDate) {
      toast.error('From date cannot be after To date.');
      return true;
    }
    return false;
  };

  const filteredTransactions = useMemo(() => {
    return transactions.filter((item) => {
      const matchesProduct =
        !productFilter || String(item.materialId) === productFilter;
      const matchesFranchise =
        !franchiseFilter || item.franchiseName === franchiseFilter;
      const matchesType =
        !transactionTypeFilter || item.transactionType === transactionTypeFilter;
      const key = dateKey(item.createdAt);
      const matchesDate =
        Boolean(key) &&
        (!fromDate || key >= fromDate) &&
        (!toDate || key <= toDate);
      return matchesProduct && matchesFranchise && matchesType && matchesDate;
    });
  }, [
    transactions,
    productFilter,
    franchiseFilter,
    transactionTypeFilter,
    fromDate,
    toDate,
  ]);

  // Stock page: current stock + which day stock arrived (no prices)
  const exportStockExcel = async () => {
    if (dateRangeInvalid()) return;

    const stockRows = filteredStock.map((item) => {
      const units = Number(item.unitsPerPacket) || 0;
      const pieces = Number(item.quantityPieces) || 0;
      return {
        Material: item.materialName,
        Category: item.category || '',
        'Pieces per Packet': units,
        'Available Pieces': pieces,
        'Full Packets': units > 0 ? Math.floor(pieces / units) : 0,
        'Loose Pieces': units > 0 ? pieces % units : pieces,
      };
    });

    const inwardRows = transactions
      .filter((t) => t.transactionType === 'INWARD' && inRange(t.createdAt))
      .map((t) => ({
        Date: fmtDate(t.createdAt),
        Time: fmtTime(t.createdAt),
        Material: t.materialName,
        'Packets Received': t.packets,
        'Pieces Received': t.pieces,
        Supplier: t.supplierName || '',
        Reference: t.referenceNumber || '',
        Notes: t.notes || '',
      }));

    if (!stockRows.length && !inwardRows.length) {
      toast.error('No data to export.');
      return;
    }

    await saveWorkbook(`warehouse-stock-${rangeLabel()}.xlsx`, [
      { name: 'Current Stock', rows: stockRows },
      { name: 'Stock Inward by Date', rows: inwardRows },
    ]);
  };

  // Dispatch page: date-wise dispatches + totals per franchise
  const exportDispatchExcel = async () => {
    if (dateRangeInvalid()) return;

    const dispatches = filteredTransactions.filter(
      (t) => t.transactionType === 'DISPATCH'
    );

    if (!dispatches.length) {
      toast.error('No dispatch records in this date range.');
      return;
    }

    const rows = dispatches.map((t) => ({
      Date: fmtDate(t.createdAt),
      Time: fmtTime(t.createdAt),
      Franchise: t.franchiseName || '',
      Material: t.materialName,
      'Packets Dispatched': t.packets,
      'Pieces Dispatched': t.pieces,
      Reference: t.referenceNumber || '',
      Notes: t.notes || '',
    }));

    const totals = new Map<
      string,
      { Franchise: string; Material: string; Packets: number; Pieces: number }
    >();

    dispatches.forEach((t) => {
      const key = `${t.franchiseName || ''}|${t.materialName}`;
      const row = totals.get(key) || {
        Franchise: t.franchiseName || '',
        Material: t.materialName,
        Packets: 0,
        Pieces: 0,
      };
      row.Packets += Number(t.packets) || 0;
      row.Pieces += Number(t.pieces) || 0;
      totals.set(key, row);
    });

    await saveWorkbook(`warehouse-dispatch-${rangeLabel()}.xlsx`, [
      { name: 'Dispatch Details', rows },
      {
        name: 'Total by Franchise',
        rows: Array.from(totals.values()).map((r) => ({
          Franchise: r.Franchise,
          Material: r.Material,
          'Total Packets': r.Packets,
          'Total Pieces': r.Pieces,
        })),
      },
    ]);
  };

  // Transactions page: all transactions (no prices)
  const exportTransactionsExcel = async () => {
    if (dateRangeInvalid()) return;

    const rows = filteredTransactions.map((t) => ({
        Date: fmtDate(t.createdAt),
        Time: fmtTime(t.createdAt),
        Material: t.materialName,
        Type: t.transactionType,
        Packets: t.packets,
        Pieces: t.pieces,
        Supplier: t.supplierName || '',
        Franchise: t.franchiseName || '',
        Reference: t.referenceNumber || '',
        Notes: t.notes || '',
      }));

    if (!rows.length) {
      toast.error('No transactions in this date range.');
      return;
    }

    await saveWorkbook(`warehouse-transactions-${rangeLabel()}.xlsx`, [
      { name: 'Transactions', rows },
    ]);
  };

  const handleExport = async () => {
    try {
      if (tab === 'stock') await exportStockExcel();
      else if (tab === 'dispatch') await exportDispatchExcel();
      else if (tab === 'transactions') await exportTransactionsExcel();
    } catch (error) {
      console.error('Warehouse export failed:', error);
      toast.error('Export failed. Please try again or check app file/share permissions.');
    }
  };

  

  const resetForm = () => {
    setMaterialId('');
    setPackets('1');
    setCostPerPacket('');
    setSupplierName('');
    setFranchiseId('');
    setSellingPricePerPiece('');
    setNotes('');
  };

  const changeTab = (nextTab: Tab) => {
    setTab(nextTab);
    resetForm();
  };

  const submitInward = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const count = Number(packets);
    const cost = Number(costPerPacket);

    if (!materialId || !Number.isInteger(count) || count <= 0) {
      toast.error('Select a material and enter a valid packet quantity.');
      return;
    }

    if (!selectedMaterial) {
      toast.error('Please select a valid material.');
      return;
    }

    if (
      !Number.isInteger(selectedUnitsPerPacket) ||
      selectedUnitsPerPacket <= 0
    ) {
      toast.error(
        'Configure Units per Packet for this material first.'
      );
      return;
    }

    if (!Number.isFinite(cost) || cost < 0) {
      toast.error('Enter a valid cost per packet.');
      return;
    }

    setSaving(true);

    try {
      await warehouseApi.stockInward({
        materialId: Number(materialId),
        packets: count,
        costPerPacket: cost,
        supplierName: supplierName.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      toast.success(
        `${numberFormat(count)} packet(s), ${numberFormat(
          calculatedPieces
        )} pieces added successfully.`
      );

      resetForm();
      await loadData();
      setTab('stock');
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          'Failed to add warehouse stock.'
      );
    } finally {
      setSaving(false);
    }
  };

  const submitDispatch = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const count = Number(packets);
    const dispatchSellingPrice = Number(sellingPricePerPiece);

    if (
      !materialId ||
      !franchiseId ||
      !Number.isInteger(count) ||
      count <= 0
    ) {
      toast.error(
        'Select a material, franchise and valid packet quantity.'
      );
      return;
    }

    if (!selectedMaterial) {
      toast.error('Please select a valid material.');
      return;
    }

    if (
      !Number.isFinite(dispatchSellingPrice) ||
      dispatchSellingPrice <= 0
    ) {
      toast.error('Enter a valid selling price per piece greater than zero.');
      return;
    }

    if (
      !Number.isInteger(selectedUnitsPerPacket) ||
      selectedUnitsPerPacket <= 0
    ) {
      toast.error(
        'Configure Units per Packet for this material first.'
      );
      return;
    }

    const availablePieces = Number(
      stock.find((item) => item.materialId === Number(materialId))
        ?.quantityPieces || 0
    );

    if (calculatedPieces > availablePieces) {
      toast.error(
        `Insufficient stock. Available: ${numberFormat(
          availablePieces
        )} pieces.`
      );
      return;
    }

    setSaving(true);

    try {
      await warehouseApi.dispatchStock({
        materialId: Number(materialId),
        franchiseId: Number(franchiseId),
        packets: count,
        sellingPricePerPiece: dispatchSellingPrice,
        notes: notes.trim() || undefined,
      });

      toast.success(
        `${numberFormat(count)} packet(s), ${numberFormat(
          calculatedPieces
        )} pieces dispatched successfully.`
      );

      resetForm();
      await loadData();
      setTab('stock');
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          'Failed to dispatch warehouse stock.'
      );
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: Tab; label: string; icon: React.ElementType }[] = [
    { id: 'stock', label: 'Warehouse Stock', icon: Boxes },
    { id: 'inward', label: 'Stock Inward', icon: ArrowDownToLine },
    { id: 'dispatch', label: 'Stock Dispatch', icon: Truck },
    { id: 'transactions', label: 'Transactions', icon: ClipboardList },
  ];

  const availableForSelectedMaterial = Number(
    stock.find((item) => item.materialId === Number(materialId))
      ?.quantityPieces || 0
  );

  const validUnitsPerPacket =
    Number.isInteger(selectedUnitsPerPacket) &&
    selectedUnitsPerPacket > 0;

  return (
    <div className="min-h-full min-w-0 space-y-5 bg-[#FFF6F0] p-3 text-gray-900 sm:space-y-6 sm:p-5 lg:p-6">
      {/* Page heading */}
      <header className="flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#E3422C]">
            Admin / Inventory
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-gray-950 sm:text-3xl">
            Warehouse Management
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-600">
            Manage central stock, incoming materials, packet quantities and
            franchise dispatches.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#E3422C]/25 bg-white px-4 py-3 text-sm font-semibold text-[#C93420] transition hover:bg-[#FFF0E8] disabled:opacity-60 sm:w-auto"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Refresh data
        </button>
      </header>

      {/* Summary cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className={cardClass}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-gray-600">
                Materials in warehouse
              </p>
              <p className="mt-3 text-3xl font-extrabold text-gray-950">
                {numberFormat(stock.length)}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Materials with stock records
              </p>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#FFF0E8] text-[#E3422C]">
              <Package size={23} />
            </div>
          </div>
        </div>

        <div className={cardClass}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-gray-600">
                Total pieces in stock
              </p>
              <p className="mt-3 text-3xl font-extrabold text-gray-950">
                {numberFormat(totalPieces)}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Across all materials
              </p>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#FFF0E8] text-[#E3422C]">
              <Warehouse size={23} />
            </div>
          </div>
        </div>

        <div className={cardClass}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-gray-600">
                Estimated stock value
              </p>
              <p className="mt-3 break-words text-2xl font-extrabold text-gray-950 sm:text-3xl">
                {money(totalValue)}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Based on average cost per piece
              </p>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#FFF0E8] text-[#E3422C]">
              <IndianRupee size={23} />
            </div>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <nav
        aria-label="Warehouse sections"
        className="flex min-w-0 gap-2 overflow-x-auto rounded-2xl border border-[#E3422C]/15 bg-white p-2"
      >
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => changeTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold transition sm:px-4 ${
                active
                  ? 'bg-[#E3422C] text-white shadow-sm'
                  : 'bg-white text-gray-700 hover:bg-[#FFF0E8] hover:text-[#C93420]'
              }`}
            >
              <Icon size={17} />
              {item.label}
            </button>
          );
        })}
            </nav>

      {/* Date filter + Excel export (stock, dispatch, transactions) */}
      {tab !== 'inward' && (
        <section className={cardClass}>
          <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3 lg:flex lg:items-end">
              <label className="block min-w-0 space-y-2">
                <span className={labelClass}>From date</span>
                <input
                  type="date"
                  value={fromDate}
                  max={toDate || undefined}
                  onChange={(event) => setFromDate(event.target.value)}
                  className={inputClass}
                />
              </label>

              <label className="block min-w-0 space-y-2">
                <span className={labelClass}>To date</span>
                <input
                  type="date"
                  value={toDate}
                  min={fromDate || undefined}
                  onChange={(event) => setToDate(event.target.value)}
                  className={inputClass}
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                }}
                className="rounded-xl border border-[#E3422C]/25 bg-white px-4 py-3 text-sm font-semibold text-[#C93420] transition hover:bg-[#FFF0E8]"
              >
                Clear dates
              </button>
            </div>

            {(tab === 'dispatch' || tab === 'transactions') && (
              <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <label className="block min-w-0 space-y-2">
                  <span className={labelClass}>Filter by product</span>
                  <select
                    value={productFilter}
                    onChange={(event) => setProductFilter(event.target.value)}
                    className={inputClass}
                  >
                    <option value="">All products</option>
                    {materials.map((material) => (
                      <option key={material.id} value={String(material.id)}>
                        {material.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block min-w-0 space-y-2">
                  <span className={labelClass}>Filter by franchise</span>
                  <select
                    value={franchiseFilter}
                    onChange={(event) => setFranchiseFilter(event.target.value)}
                    className={inputClass}
                  >
                    <option value="">All franchises</option>
                    {Array.from(
                      new Set(
                        transactions
                          .filter((item) => item.franchiseName)
                          .map((item) => item.franchiseName as string)
                      )
                    ).map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </label>
                {tab === 'transactions' && (
                  <label className="block min-w-0 space-y-2">
                    <span className={labelClass}>Transaction type</span>
                    <select
                      value={transactionTypeFilter}
                      onChange={(event) => setTransactionTypeFilter(event.target.value)}
                      className={inputClass}
                    >
                      <option value="">All types</option>
                      <option value="INWARD">Inward</option>
                      <option value="DISPATCH">Dispatch</option>
                      <option value="ADJUSTMENT">Adjustment</option>
                    </select>
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setProductFilter('');
                    setFranchiseFilter('');
                    setTransactionTypeFilter('');
                  }}
                  className="rounded-xl border border-[#E3422C]/25 bg-white px-4 py-3 text-sm font-semibold text-[#C93420] transition hover:bg-[#FFF0E8] sm:self-end"
                >
                  Clear filters
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleExport()}
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#E3422C] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#C93420] disabled:opacity-50 lg:w-auto"
            >
              <Download size={17} />
              Export Excel
            </button>
          </div>

          <p className="mt-3 text-xs leading-5 text-gray-600">
            {tab === 'stock' &&
              'Excel has 2 sheets: Current Stock (respects the search box) and Stock Inward by Date (respects the date range). No prices included.'}
            {tab === 'dispatch' &&
              'Excel exports the selected date, product, franchise and type filters. On mobile app, use the share sheet to save or send the Excel file.'}
            {tab === 'transactions' &&
              'Excel exports only the transactions matching the selected filters. On mobile app, use the share sheet to save or send the Excel file.'}
          </p>
        </section>
      )}


      {/* Stock table */}
      {tab === 'stock' && (
        <section className={cardClass}>
          <div className="mb-5 flex min-w-0 flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-bold text-gray-950">
                Current Stock
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                View available material quantities and their value.
              </p>
            </div>

            <div className="relative w-full sm:max-w-xs">
              <Search
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search material..."
                aria-label="Search warehouse materials"
                className={`${inputClass} pl-10`}
              />
            </div>
          </div>

          {loading ? (
            <p className="py-10 text-center text-sm text-gray-500">
              Loading stock...
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E3422C]/15">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-[#FFF0E8] text-gray-800">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3 font-bold">
                      Material
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 font-bold">
                      Category
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 font-bold">
                      Pieces / Packet
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 font-bold">
                      Available Pieces
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 font-bold">
                      Average Cost / Piece
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 font-bold">
                      Stock Value
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3422C]/10">
                  {filteredStock.map((item) => (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-[#FFF9F5]"
                    >
                      <td className="px-4 py-4 font-semibold text-gray-950">
                        {item.materialName}
                      </td>
                      <td className="px-4 py-4 text-gray-600">
                        {item.category || '—'}
                      </td>
                      <td className="px-4 py-4 text-gray-800">
                        {numberFormat(item.unitsPerPacket)}
                      </td>
                      <td className="px-4 py-4 font-bold text-gray-950">
                        {numberFormat(item.quantityPieces)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-gray-700">
                        {money(item.averageCostPerPiece)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 font-semibold text-gray-950">
                        {money(
                          item.quantityPieces * item.averageCostPerPiece
                        )}
                      </td>
                    </tr>
                  ))}

                  {!filteredStock.length && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-gray-500"
                      >
                        {search
                          ? 'No matching materials found.'
                          : 'No warehouse stock yet.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Stock inward */}
      {tab === 'inward' && (
        <div className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
          <form onSubmit={submitInward} className={`${cardClass} space-y-5`}>
            <div>
              <h2 className="text-lg font-bold text-gray-950">
                Add Stock Inward
              </h2>
              <p className="mt-1 text-sm text-gray-600">
                Record incoming packets and their purchase cost.
              </p>
            </div>

            <label className="block space-y-2">
              <span className={labelClass}>Material</span>
              <select
                required
                value={materialId}
                onChange={(event) => setMaterialId(event.target.value)}
                className={inputClass}
              >
                <option value="">Select material</option>
                {materials.map((material) => (
                  <option key={material.id} value={material.id}>
                    {material.name} (
                    {Number(material.unitsPerPacket || 0)} pieces/packet)
                  </option>
                ))}
              </select>
            </label>

            {materialId && !validUnitsPerPacket && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
              >
                <p className="font-bold">
                  Units per Packet is not configured.
                </p>
                <p className="mt-1 leading-5">
                  Open Admin → Products, edit this material, configure its
                  pieces per packet, and save before recording stock.
                </p>
              </div>
            )}

            <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block min-w-0 space-y-2">
                <span className={labelClass}>Packets received</span>
                <input
                  required
                  min="1"
                  step="1"
                  type="number"
                  value={packets}
                  onChange={(event) => setPackets(event.target.value)}
                  className={inputClass}
                />
              </label>

              <label className="block min-w-0 space-y-2">
                <span className={labelClass}>Cost per packet (₹)</span>
                <input
                  required
                  min="0"
                  step="0.01"
                  type="number"
                  value={costPerPacket}
                  onChange={(event) => setCostPerPacket(event.target.value)}
                  className={inputClass}
                  placeholder="e.g. 250"
                />
              </label>
            </div>

            {/* Live packet-to-pieces calculation */}
            <div className="rounded-xl border border-[#E3422C]/20 bg-[#FFF6F0] p-4">
              <div className="flex items-center gap-2 text-[#C93420]">
                <Calculator size={19} />
                <p className="text-sm font-bold">Quantity calculation</p>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#E3422C]/10 bg-white p-3">
                  <p className="text-xs font-medium text-gray-600">
                    Pieces per packet
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-gray-950">
                    {numberFormat(selectedUnitsPerPacket)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E3422C]/10 bg-white p-3">
                  <p className="text-xs font-medium text-gray-600">
                    Packets received
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-gray-950">
                    {numberFormat(packetCount)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E3422C]/10 bg-white p-3">
                  <p className="text-xs font-medium text-gray-600">
                    Total pieces
                  </p>
                  <p className="mt-1 break-words text-xl font-extrabold text-[#E3422C]">
                    {numberFormat(calculatedPieces)}
                  </p>
                </div>
              </div>

              <p className="mt-3 text-xs leading-5 text-gray-600">
                Total pieces = packets received × pieces per packet.
              </p>
            </div>

            <label className="block space-y-2">
              <span className={labelClass}>Supplier name (optional)</span>
              <input
                value={supplierName}
                onChange={(event) => setSupplierName(event.target.value)}
                className={inputClass}
                placeholder="Enter supplier name"
              />
            </label>

            <label className="block space-y-2">
              <span className={labelClass}>Notes (optional)</span>
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                className={inputClass}
                rows={3}
                placeholder="Invoice number or additional details"
              />
            </label>

            <button
              type="submit"
              disabled={
                saving ||
                !materialId ||
                !validUnitsPerPacket ||
                loading
              }
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#E3422C] px-5 py-3 font-semibold text-white transition hover:bg-[#C93420] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              <ArrowDownToLine size={18} />
              {saving ? 'Saving...' : 'Add Stock'}
            </button>
          </form>

                     <div className="h-fit rounded-2xl border border-[#E3422C]/20 bg-[#FFF0E8] p-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#E3422C]/15 bg-white text-[#E3422C]">
              <Package size={23} />
            </div>
            <h3 className="mt-4 font-bold text-gray-950">Stock Inward</h3>
            <p className="mt-2 text-sm leading-6 text-gray-700">
              Check the packet size and purchase cost before recording a new
              delivery.
            </p>

            <div className="mt-5 border-t border-[#E3422C]/20 pt-4">
              <p className="text-xs font-bold uppercase tracking-wide text-gray-600">
                Estimated inward cost
              </p>
              <p className="mt-1 break-words text-2xl font-extrabold text-gray-950">
                {money(packetCount * (Number(costPerPacket) || 0))}
              </p>
               <p className="mt-2 text-sm text-gray-700">
                Material:{' '}
                <span className="font-semibold">
                  {selectedMaterial?.name || 'Not selected'}
                </span>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Stock dispatch */}

      {/* Stock dispatch */}
      {tab === 'dispatch' && (
        <div className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
          <form onSubmit={submitDispatch} className={`${cardClass} space-y-5`}>
            <div>
              <h2 className="text-lg font-bold text-gray-950">
                Dispatch to Franchise
              </h2>
              <p className="mt-1 text-sm text-gray-600">
                Select a material and destination before dispatching stock.
              </p>
            </div>

            <label className="block space-y-2">
              <span className={labelClass}>Material</span>
              <select
                required
                value={materialId}
                onChange={(event) => setMaterialId(event.target.value)}
                className={inputClass}
              >
                <option value="">Select material</option>
                {materials.map((material) => (
                  <option key={material.id} value={material.id}>
                    {material.name} (
                    {Number(material.unitsPerPacket || 0)} pieces/packet)
                  </option>
                ))}
              </select>
            </label>

            {materialId && !validUnitsPerPacket && (
              <p
                role="alert"
                className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-5 text-amber-900"
              >
                Configure Units per Packet for this material first.
              </p>
            )}

            <label className="block space-y-2">
              <span className={labelClass}>Destination franchise</span>
              <select
                required
                value={franchiseId}
                onChange={(event) => setFranchiseId(event.target.value)}
                className={inputClass}
              >
                <option value="">Select franchise</option>
                {franchises.map((franchise) => (
                  <option key={franchise.id} value={franchise.id}>
                    {franchise.name}
                    {franchise.email ? ` (${franchise.email})` : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-2">
              <span className={labelClass}>Packets to dispatch</span>
              <input
                required
                min="1"
                step="1"
                type="number"
                value={packets}
                onChange={(event) => setPackets(event.target.value)}
                className={inputClass}
              />
            </label>

            <label className="block space-y-2">
              <span className={labelClass}>Selling Price per Piece (₹)</span>
              <input
                required
                min="0.01"
                step="0.01"
                type="number"
                value={sellingPricePerPiece}
                onChange={(event) => setSellingPricePerPiece(event.target.value)}
                className={inputClass}
                placeholder="Enter selling price per piece"
              />
              <span className="text-xs leading-5 text-gray-500">
                Default price comes from product pricing. You can change it for this dispatch only.
              </span>
            </label>

            <div className="rounded-xl border border-[#E3422C]/20 bg-[#FFF6F0] p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl bg-white p-3">
                  <p className="text-xs font-medium text-gray-600">
                    Pieces per packet
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-gray-950">
                    {numberFormat(selectedUnitsPerPacket)}
                  </p>
                </div>
                <div className="rounded-xl bg-white p-3">
                  <p className="text-xs font-medium text-gray-600">
                    Available pieces
                  </p>
                  <p className="mt-1 break-words text-xl font-extrabold text-gray-950">
                    {numberFormat(availableForSelectedMaterial)}
                  </p>
                </div>
                <div className="rounded-xl bg-white p-3">
                  <p className="text-xs font-medium text-gray-600">
                    Dispatch pieces
                  </p>
                  <p className="mt-1 break-words text-xl font-extrabold text-[#E3422C]">
                    {numberFormat(calculatedPieces)}
                  </p>
                </div>
                <div className="rounded-xl bg-white p-3">
                  <p className="text-xs font-medium text-gray-600">
                    Selling total
                  </p>
                  <p className="mt-1 break-words text-xl font-extrabold text-gray-950">
                    {money(
                      calculatedPieces * (Number(sellingPricePerPiece) || 0)
                    )}
                  </p>
                </div>
              </div>

              <p className="mt-3 text-xs leading-5 text-gray-600">
                Total dispatch pieces = packets × pieces per packet.
              </p>

              {materialId &&
                validUnitsPerPacket &&
                calculatedPieces > availableForSelectedMaterial && (
                  <p className="mt-3 text-sm font-semibold text-red-700">
                    Insufficient stock for this dispatch.
                  </p>
                )}
            </div>

            <label className="block space-y-2">
              <span className={labelClass}>Notes (optional)</span>
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                className={inputClass}
                rows={3}
                placeholder="Enter dispatch notes"
              />
            </label>

            <button
              type="submit"
              disabled={
                saving ||
                loading ||
                !materialId ||
                !franchiseId ||
                !validUnitsPerPacket ||
                calculatedPieces > availableForSelectedMaterial
              }
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#E3422C] px-5 py-3 font-semibold text-white transition hover:bg-[#C93420] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              <Truck size={18} />
              {saving ? 'Dispatching...' : 'Dispatch Stock'}
            </button>
          </form>

                     <div className="h-fit rounded-2xl border border-[#E3422C]/20 bg-[#FFF0E8] p-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#E3422C]/15 bg-white text-[#E3422C]">
              <Truck size={23} />
            </div>
            <h3 className="mt-4 font-bold text-gray-950">Stock Dispatch</h3>
            <p className="mt-2 text-sm leading-6 text-gray-700">
              Verify the destination and available quantity before confirming
              the dispatch.
            </p>

            <div className="mt-5 border-t border-[#E3422C]/20 pt-4">
              <p className="text-xs font-bold uppercase tracking-wide text-gray-600">
                Total warehouse pieces
              </p>
              <p className="mt-1 text-2xl font-extrabold text-gray-950">
                {numberFormat(totalPieces)}
              </p>
              <p className="mt-2 text-sm text-gray-700">
                Registered franchises:{' '}
                <span className="font-semibold">{franchises.length}</span>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Transaction history */}
      {tab === 'transactions' && (
        <section className={cardClass}>
          <div className="mb-5">
            <h2 className="text-lg font-bold text-gray-950">
              Transaction History
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              Review warehouse inward and franchise dispatch records.
            </p>
          </div>

          {loading ? (
            <p className="py-10 text-center text-sm text-gray-500">
              Loading transactions...
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E3422C]/15">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-[#FFF0E8] text-gray-800">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3 font-bold">
                      Date
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 font-bold">
                      Material
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 font-bold">
                      Type
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 font-bold">
                      Packets
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 font-bold">
                      Pieces
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 font-bold">
                      Supplier / Franchise
                    </th>
                    <th className="whitespace-nowrap px-4 py-3 font-bold">
                      Total Cost
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#E3422C]/10">
                  {filteredTransactions.map((item) => (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-[#FFF9F5]"
                    >
                      <td className="whitespace-nowrap px-4 py-4 text-gray-600">
                        {item.createdAt
                          ? new Date(item.createdAt).toLocaleString('en-IN')
                          : '—'}
                      </td>
                      <td className="px-4 py-4 font-semibold text-gray-950">
                        {item.materialName}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${
                            item.transactionType === 'INWARD'
                              ? 'bg-emerald-50 text-emerald-700'
                              : item.transactionType === 'DISPATCH'
                                ? 'bg-[#FFF0E8] text-[#C93420]'
                                : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {item.transactionType}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-gray-800">
                        {numberFormat(item.packets)}
                      </td>
                      <td className="px-4 py-4 font-semibold text-gray-950">
                        {numberFormat(item.pieces)}
                      </td>
                      <td className="px-4 py-4 text-gray-700">
                        {item.supplierName || item.franchiseName || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 font-semibold text-gray-950">
                        {money(item.totalCost ?? 0)}
                      </td>
                    </tr>
                  ))}

                  {!filteredTransactions.length && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-gray-500"
                      >
                        No transactions match the selected filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export default WarehousePage;