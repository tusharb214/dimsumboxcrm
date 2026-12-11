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
  // DISPATCH only: franchise (B2C) price per piece and total charged
  sellingPricePerPiece?: number;
  sellingTotalAmount?: number;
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
  // Latest B2B purchase price per piece (admin only)
  purchasePricePerPiece?: number;
}

// Row of the Pricing tab (GET /admin/warehouse/pricing)
interface PricingRow {
  materialId: number;
  materialName: string;
  category?: string;
  unitsPerPacket?: number;
  purchasePricePerPiece?: number | null;
  franchiseSellingPricePerPiece?: number | null;
  orderPricePerPacket?: number | null;
}

// How a warehouse entry is counted
type UnitType = 'PACKET' | 'PIECE';

interface Franchise {
  id: number;
  name: string;
  email?: string;
}

type Tab = 'stock' | 'inward' | 'dispatch' | 'transactions' | 'pricing';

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

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

// Price shown in exports. DISPATCH → franchise (B2C) price; INWARD → purchase price.
// Dispatch rows never show the B2B purchase cost.
const priceOf = (t: WarehouseTransaction) => {
  if (t.transactionType === 'DISPATCH') {
    const price = Number(t.sellingPricePerPiece) || 0;
    const amount = t.sellingTotalAmount != null ? Number(t.sellingTotalAmount) : price * (Number(t.pieces) || 0);
    return { type: 'Franchise price', price: round2(price), amount: round2(amount) };
  }
  if (t.transactionType === 'INWARD') {
    const price = Number(t.unitCost) || 0;
    const amount = t.totalCost != null ? Number(t.totalCost) : price * (Number(t.pieces) || 0);
    return { type: 'Purchase price', price: round2(price), amount: round2(amount) };
  }
  return { type: '', price: 0, amount: 0 };
};

const TYPE_ORDER: Record<string, number> = { DISPATCH: 0, INWARD: 1, ADJUSTMENT: 2 };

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
  // Quantity of the entry: packets or pieces depending on unitType
  const [packets, setPackets] = useState('1');
  const [unitType, setUnitType] = useState<UnitType>('PACKET');
  const [piecesPerPacket, setPiecesPerPacket] = useState('');
  // B2B purchase price per piece (inward)
  const [purchasePricePerPiece, setPurchasePricePerPiece] = useState('');
  // Pricing tab
  const [pricingRows, setPricingRows] = useState<PricingRow[]>([]);
  const [pricingDrafts, setPricingDrafts] = useState<Record<number, string>>({});
  const [pricingLoading, setPricingLoading] = useState(false);
  const [savingPriceId, setSavingPriceId] = useState<number | null>(null);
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

  // Pieces in one packet for this entry (1 when the entry is in pieces)
  const entryPiecesPerPacket =
    unitType === 'PACKET' ? Math.max(0, Number(piecesPerPacket) || 0) : 1;

  const calculatedPieces = packetCount * entryPiecesPerPacket;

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
      setPiecesPerPacket('');
      setPurchasePricePerPiece('');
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
    // Defaults from the material; both can be changed for this entry
    setPiecesPerPacket(
      selected?.unitsPerPacket ? String(selected.unitsPerPacket) : ''
    );
    setPurchasePricePerPiece(
      selected?.purchasePricePerPiece != null
        ? String(selected.purchasePricePerPiece)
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
      'Price / pc (₹)': priceOf(t).price,
      'Amount (₹)': priceOf(t).amount,
      Reference: t.referenceNumber || '',
      Notes: t.notes || '',
    }));

    await saveWorkbook(`warehouse-dispatch-${rangeLabel()}.xlsx`, [
      { name: 'Dispatch Details', rows },
      { name: 'Total by Franchise', rows: franchiseTotalRows(dispatches) },
    ]);
  };

  // Transactions page: every row with price + amount, plus totals per material and per franchise
  const exportTransactionsExcel = async () => {
    if (dateRangeInvalid()) return;

    const rows = filteredTransactions.map((t) => {
      const p = priceOf(t);
      return {
        Date: fmtDate(t.createdAt),
        Time: fmtTime(t.createdAt),
        Material: t.materialName,
        Type: t.transactionType,
        Packets: t.packets,
        Pieces: t.pieces,
        'Price Type': p.type,
        'Price / pc (₹)': p.type ? p.price : '',
        'Amount (₹)': p.type ? p.amount : '',
        Supplier: t.supplierName || '',
        Franchise: t.franchiseName || '',
        Reference: t.referenceNumber || '',
        Notes: t.notes || '',
      };
    });

    if (!rows.length) {
      toast.error('No transactions in this date range.');
      return;
    }

    // Summary: per type → per material totals, then a TOTAL line per type
    const byTypeMaterial = new Map<string, { type: string; material: string; packets: number; pieces: number; amount: number }>();
    filteredTransactions.forEach((t) => {
      const key = `${t.transactionType}|${t.materialName}`;
      const r = byTypeMaterial.get(key) || { type: t.transactionType, material: t.materialName, packets: 0, pieces: 0, amount: 0 };
      r.packets += Number(t.packets) || 0;
      r.pieces += Number(t.pieces) || 0;
      r.amount += priceOf(t).amount;
      byTypeMaterial.set(key, r);
    });

    const typeLabel: Record<string, string> = {
      DISPATCH: 'DISPATCH (sent to franchise, franchise price)',
      INWARD: 'INWARD (bought, purchase price)',
      ADJUSTMENT: 'ADJUSTMENT',
    };
    const summary: Record<string, string | number>[] = [];
    const types = Array.from(new Set(Array.from(byTypeMaterial.values()).map((r) => r.type)))
      .sort((a, b) => (TYPE_ORDER[a] ?? 9) - (TYPE_ORDER[b] ?? 9));
    types.forEach((type) => {
      const list = Array.from(byTypeMaterial.values())
        .filter((r) => r.type === type)
        .sort((a, b) => a.material.localeCompare(b.material));
      let pk = 0, pc = 0, amt = 0;
      list.forEach((r) => {
        pk += r.packets; pc += r.pieces; amt += r.amount;
        summary.push({
          Type: typeLabel[type] || type,
          Material: r.material,
          'Total Packets': r.packets,
          'Total Pieces': r.pieces,
          'Avg Price / pc (₹)': type === 'ADJUSTMENT' || !r.pieces ? '' : round2(r.amount / r.pieces),
          'Total Amount (₹)': type === 'ADJUSTMENT' ? '' : round2(r.amount),
        });
      });
      summary.push({
        Type: `TOTAL ${type}`,
        Material: '',
        'Total Packets': pk,
        'Total Pieces': pc,
        'Avg Price / pc (₹)': '',
        'Total Amount (₹)': type === 'ADJUSTMENT' ? '' : round2(amt),
      });
      summary.push({ Type: '', Material: '', 'Total Packets': '', 'Total Pieces': '', 'Avg Price / pc (₹)': '', 'Total Amount (₹)': '' });
    });

    const dispatches = filteredTransactions.filter((t) => t.transactionType === 'DISPATCH');
    const sheets = [
      { name: 'Summary', rows: summary },
      { name: 'Transactions', rows },
    ];
    if (dispatches.length) {
      sheets.push({ name: 'Dispatch by Franchise', rows: franchiseTotalRows(dispatches) });
    }

    await saveWorkbook(`warehouse-transactions-${rangeLabel()}.xlsx`, sheets);
  };

  // Franchise → material totals for dispatches (franchise price), with a TOTAL per franchise and a GRAND TOTAL
  function franchiseTotalRows(dispatches: WarehouseTransaction[]) {
    const map = new Map<string, { franchise: string; material: string; packets: number; pieces: number; amount: number }>();
    dispatches.forEach((t) => {
      const key = `${t.franchiseName || ''}|${t.materialName}`;
      const r = map.get(key) || { franchise: t.franchiseName || '', material: t.materialName, packets: 0, pieces: 0, amount: 0 };
      r.packets += Number(t.packets) || 0;
      r.pieces += Number(t.pieces) || 0;
      r.amount += priceOf(t).amount;
      map.set(key, r);
    });

    const out: Record<string, string | number>[] = [];
    const franchises = Array.from(new Set(Array.from(map.values()).map((r) => r.franchise))).sort();
    let gPk = 0, gPc = 0, gAmt = 0;
    franchises.forEach((f) => {
      const list = Array.from(map.values())
        .filter((r) => r.franchise === f)
        .sort((a, b) => a.material.localeCompare(b.material));
      let pk = 0, pc = 0, amt = 0;
      list.forEach((r) => {
        pk += r.packets; pc += r.pieces; amt += r.amount;
        out.push({
          Franchise: r.franchise,
          Material: r.material,
          'Total Packets': r.packets,
          'Total Pieces': r.pieces,
          'Avg Price / pc (₹)': r.pieces ? round2(r.amount / r.pieces) : '',
          'Total Amount (₹)': round2(r.amount),
        });
      });
      out.push({
        Franchise: `TOTAL ${f}`,
        Material: '',
        'Total Packets': pk,
        'Total Pieces': pc,
        'Avg Price / pc (₹)': '',
        'Total Amount (₹)': round2(amt),
      });
      out.push({ Franchise: '', Material: '', 'Total Packets': '', 'Total Pieces': '', 'Avg Price / pc (₹)': '', 'Total Amount (₹)': '' });
      gPk += pk; gPc += pc; gAmt += amt;
    });
    if (franchises.length > 1) {
      out.push({
        Franchise: 'GRAND TOTAL',
        Material: '',
        'Total Packets': gPk,
        'Total Pieces': gPc,
        'Avg Price / pc (₹)': '',
        'Total Amount (₹)': round2(gAmt),
      });
    }
    return out;
  }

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
    setUnitType('PACKET');
    setPiecesPerPacket('');
    setPurchasePricePerPiece('');
    setSupplierName('');
    setFranchiseId('');
    setSellingPricePerPiece('');
    setNotes('');
  };

  const changeTab = (nextTab: Tab) => {
    setTab(nextTab);
    resetForm();
  };

  // Label for toasts, e.g. "3 packet(s), 150 pieces" or "40 pieces"
  const quantityLabel = (count: number) =>
    unitType === 'PACKET'
      ? `${numberFormat(count)} packet(s), ${numberFormat(calculatedPieces)} pieces`
      : `${numberFormat(calculatedPieces)} pieces`;

  const submitInward = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const count = Number(packets);
    const pricePerPiece = Number(purchasePricePerPiece);

    if (!materialId || !Number.isInteger(count) || count <= 0) {
      toast.error('Select a material and enter a valid quantity.');
      return;
    }

    if (!selectedMaterial) {
      toast.error('Please select a valid material.');
      return;
    }

    if (!validUnitsPerPacket) {
      toast.error('Enter how many pieces are in one packet.');
      return;
    }

    if (purchasePricePerPiece === '' || !Number.isFinite(pricePerPiece) || pricePerPiece < 0) {
      toast.error('Enter a valid B2B price per piece.');
      return;
    }

    setSaving(true);

    try {
      await warehouseApi.stockInward({
        materialId: Number(materialId),
        unitType,
        quantity: count,
        piecesPerPacket: unitType === 'PACKET' ? entryPiecesPerPacket : undefined,
        purchasePricePerPiece: pricePerPiece,
        supplierName: supplierName.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      toast.success(`${quantityLabel(count)} added successfully.`);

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
        'Select a material, franchise and a valid quantity.'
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
      toast.error('Enter a valid B2C price per piece greater than zero.');
      return;
    }

    if (!validUnitsPerPacket) {
      toast.error('Enter how many pieces are in one packet.');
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
        unitType,
        quantity: count,
        piecesPerPacket: unitType === 'PACKET' ? entryPiecesPerPacket : undefined,
        sellingPricePerPiece: dispatchSellingPrice,
        notes: notes.trim() || undefined,
      });

      toast.success(`${quantityLabel(count)} dispatched to the franchise warehouse.`);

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

  // ─── Pricing tab: B2B (last purchase) and B2C (franchise) price per piece ───
  const loadPricing = async () => {
    setPricingLoading(true);
    try {
      const res: any = await warehouseApi.getProductPricing();
      const rows: PricingRow[] = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.data?.data)
          ? res.data.data
          : [];
      setPricingRows(rows);
      const drafts: Record<number, string> = {};
      rows.forEach((row) => {
        drafts[row.materialId] =
          row.franchiseSellingPricePerPiece != null
            ? String(row.franchiseSellingPricePerPiece)
            : '';
      });
      setPricingDrafts(drafts);
    } catch {
      toast.error('Could not load pricing.');
    } finally {
      setPricingLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'pricing') void loadPricing();
  }, [tab]);

  const savePrice = async (row: PricingRow) => {
    const price = Number(pricingDrafts[row.materialId]);
    if (!Number.isFinite(price) || price <= 0) {
      toast.error('Enter a B2C price per piece greater than zero.');
      return;
    }
    setSavingPriceId(row.materialId);
    try {
      await warehouseApi.updateProductPricing(row.materialId, price);
      toast.success(`${row.materialName}: B2C price updated.`);
      await Promise.all([loadPricing(), loadData()]);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to update price.');
    } finally {
      setSavingPriceId(null);
    }
  };

  const tabs: { id: Tab; label: string; icon: React.ElementType }[] = [
    { id: 'stock', label: 'Warehouse Stock', icon: Boxes },
    { id: 'inward', label: 'Stock Inward', icon: ArrowDownToLine },
    { id: 'dispatch', label: 'Stock Dispatch', icon: Truck },
    { id: 'transactions', label: 'Transactions', icon: ClipboardList },
    { id: 'pricing', label: 'Pricing', icon: IndianRupee },
  ];

  const availableForSelectedMaterial = Number(
    stock.find((item) => item.materialId === Number(materialId))
      ?.quantityPieces || 0
  );

  // Entry in pieces is always valid; entry in packets needs pieces per packet
  const validUnitsPerPacket =
    unitType === 'PIECE' ||
    (Number.isInteger(entryPiecesPerPacket) && entryPiecesPerPacket > 0);

  // Packet / Piece switch shared by Inward and Dispatch
  const unitToggle = (
    <div className="space-y-2">
      <span className={labelClass}>Count in</span>
      <div
        role="group"
        aria-label="Count in packets or pieces"
        className="grid grid-cols-2 gap-2 sm:inline-grid sm:w-auto"
      >
        {(['PACKET', 'PIECE'] as UnitType[]).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setUnitType(value)}
            aria-pressed={unitType === value}
            className={`min-h-[44px] rounded-xl border px-5 text-sm font-semibold transition ${
              unitType === value
                ? 'border-[#E3422C] bg-[#E3422C] text-white'
                : 'border-[#E3422C]/25 bg-white text-gray-700 hover:bg-[#FFF0E8]'
            }`}
          >
            {value === 'PACKET' ? 'Packet' : 'Piece'}
          </button>
        ))}
      </div>
    </div>
  );

  // Quantity + pieces per packet inputs shared by Inward and Dispatch
  const quantityInputs = (quantityLabelText: string) => (
    <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
      <label className="block min-w-0 space-y-2">
        <span className={labelClass}>
          {unitType === 'PACKET' ? `Packets ${quantityLabelText}` : `Pieces ${quantityLabelText}`}
        </span>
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
      {unitType === 'PACKET' && (
        <label className="block min-w-0 space-y-2">
          <span className={labelClass}>Pieces in one packet</span>
          <input
            required
            min="1"
            step="1"
            type="number"
            value={piecesPerPacket}
            onChange={(event) => setPiecesPerPacket(event.target.value)}
            className={inputClass}
            placeholder="e.g. 50"
          />
          <span className="text-xs leading-5 text-gray-500">
            Filled from the material ({numberFormat(selectedUnitsPerPacket)} pcs). Change it if this packet is different.
          </span>
        </label>
      )}
    </div>
  );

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
      {tab !== 'inward' && tab !== 'pricing' && (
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
                Record stock received from the manufacturer and its B2B price.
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

            {unitToggle}

            {quantityInputs('received')}

            <label className="block space-y-2">
              <span className={labelClass}>B2B price per piece (₹)</span>
              <input
                required
                min="0"
                step="0.01"
                type="number"
                value={purchasePricePerPiece}
                onChange={(event) => setPurchasePricePerPiece(event.target.value)}
                className={inputClass}
                placeholder="e.g. 4.50"
              />
              <span className="text-xs leading-5 text-gray-500">
                Purchase price from the manufacturer. Admin only — never shown to franchises.
              </span>
            </label>

            {/* Live calculation */}
            <div className="rounded-xl border border-[#E3422C]/20 bg-[#FFF6F0] p-4">
              <div className="flex items-center gap-2 text-[#C93420]">
                <Calculator size={19} />
                <p className="text-sm font-bold">Calculation</p>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#E3422C]/10 bg-white p-3">
                  <p className="text-xs font-medium text-gray-600">
                    {unitType === 'PACKET' ? 'B2B price per packet' : 'B2B price per piece'}
                  </p>
                  <p className="mt-1 break-words text-xl font-extrabold text-gray-950">
                    {money((Number(purchasePricePerPiece) || 0) * entryPiecesPerPacket)}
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
                <div className="rounded-xl border border-[#E3422C]/10 bg-white p-3">
                  <p className="text-xs font-medium text-gray-600">
                    Total B2B cost
                  </p>
                  <p className="mt-1 break-words text-xl font-extrabold text-gray-950">
                    {money(calculatedPieces * (Number(purchasePricePerPiece) || 0))}
                  </p>
                </div>
              </div>

              <p className="mt-3 text-xs leading-5 text-gray-600">
                {unitType === 'PACKET'
                  ? 'Price per packet = price per piece × pieces in one packet. Total pieces = packets × pieces in one packet.'
                  : 'Total cost = pieces × price per piece.'}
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
              Check the quantity and B2B price before recording a new
              delivery.
            </p>

            <div className="mt-5 border-t border-[#E3422C]/20 pt-4">
              <p className="text-xs font-bold uppercase tracking-wide text-gray-600">
                Estimated inward cost
              </p>
              <p className="mt-1 break-words text-2xl font-extrabold text-gray-950">
                {money(calculatedPieces * (Number(purchasePricePerPiece) || 0))}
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
                Select a material and franchise. Stock goes into that franchise's own warehouse;
                the franchise then moves it to its store with "Take to Store".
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

            {unitToggle}

            {quantityInputs('to dispatch')}

            <label className="block space-y-2">
              <span className={labelClass}>B2C price per piece (₹)</span>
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
                Filled from the Pricing tab. You can change it for this dispatch only.
              </span>
            </label>

            <div className="rounded-xl border border-[#E3422C]/20 bg-[#FFF6F0] p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl bg-white p-3">
                  <p className="text-xs font-medium text-gray-600">
                    {unitType === 'PACKET' ? 'B2C price per packet' : 'B2C price per piece'}
                  </p>
                  <p className="mt-1 break-words text-xl font-extrabold text-gray-950">
                    {money((Number(sellingPricePerPiece) || 0) * entryPiecesPerPacket)}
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
                {unitType === 'PACKET'
                  ? 'Dispatch pieces = packets × pieces in one packet. Price per packet = price per piece × pieces in one packet.'
                  : 'Selling total = pieces × price per piece.'}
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

      {/* Pricing: B2B (admin only) and B2C price per piece */}
      {tab === 'pricing' && (
        <section className={cardClass}>
          <div className="mb-5">
            <h2 className="text-lg font-bold text-gray-950">Pricing</h2>
            <p className="mt-1 text-sm text-gray-600">
              B2B = latest purchase price from the manufacturer (admin only).
              B2C = price per piece for franchises; used as the default at dispatch.
              Packet price = price per piece × pieces in one packet.
            </p>
          </div>

          {pricingLoading ? (
            <p className="text-sm text-gray-500">Loading pricing...</p>
          ) : pricingRows.length === 0 ? (
            <p className="text-sm text-gray-500">No active materials.</p>
          ) : (
            <div className="space-y-3">
              {pricingRows.map((row) => {
                const perPacket = Number(row.unitsPerPacket) || 0;
                const b2b = row.purchasePricePerPiece;
                const draft = pricingDrafts[row.materialId] ?? '';
                const b2c = Number(draft) || 0;
                const changed =
                  draft !== (row.franchiseSellingPricePerPiece != null
                    ? String(row.franchiseSellingPricePerPiece)
                    : '');
                return (
                  <div
                    key={row.materialId}
                    className="grid min-w-0 grid-cols-2 gap-3 rounded-xl border border-[#E3422C]/15 bg-white p-3 sm:grid-cols-3 lg:grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(0,1fr))_auto] lg:items-end"
                  >
                    <div className="col-span-2 min-w-0 sm:col-span-3 lg:col-span-1">
                      <p className="break-words font-bold text-gray-950">{row.materialName}</p>
                      <p className="text-xs text-gray-500">
                        {row.category || '—'} · {perPacket > 0 ? `${numberFormat(perPacket)} pcs/packet` : 'pcs/packet not set'}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-gray-600">B2B / piece</p>
                      <p className="mt-1 font-semibold text-gray-950">
                        {b2b != null ? money(b2b) : '—'}
                      </p>
                    </div>
                    <label className="block min-w-0">
                      <span className="text-xs font-medium text-gray-600">B2C / piece (₹)</span>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={draft}
                        onChange={(event) =>
                          setPricingDrafts((prev) => ({
                            ...prev,
                            [row.materialId]: event.target.value,
                          }))
                        }
                        className={`${inputClass} mt-1 min-h-[44px]`}
                        placeholder="Set price"
                      />
                    </label>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-gray-600">B2C / packet</p>
                      <p className="mt-1 font-semibold text-gray-950">
                        {perPacket > 0 && b2c > 0 ? money(b2c * perPacket) : '—'}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-gray-600">Margin / piece</p>
                      <p
                        className={`mt-1 font-semibold ${
                          b2b != null && b2c > 0 && b2c - b2b < 0 ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {b2b != null && b2c > 0 ? money(b2c - b2b) : '—'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => savePrice(row)}
                      disabled={!changed || savingPriceId === row.materialId}
                      className="col-span-2 min-h-[44px] rounded-xl bg-[#E3422C] px-4 text-sm font-semibold text-white transition hover:bg-[#C93420] disabled:cursor-not-allowed disabled:opacity-40 sm:col-span-1"
                    >
                      {savingPriceId === row.materialId ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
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