import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Printer,
  Package,
  FolderPlus,
  Download,
  LayoutGrid,
  LayoutList,
  ImagePlus,
  X,
  RefreshCw,
  Copy,
  ScanLine,
  Camera,
  Minus,
  Check,
  Loader2,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { exportRowsToCsv, formatCurrency, LIMITS } from '../../lib/validation';
import { roundCurrency } from '../../lib/billing';
import {
  areAllFilteredSelected,
  clampPageNumber,
  pruneSelectionIds,
  resolveValidCategoryFilter,
  toggleFilteredSelection,
} from '../../lib/auditHelpers';
import {
  findDuplicateBarcode,
  generateUniqueEan13,
  getBarcodeHint,
  isBarcodePrintable,
  normalizeScannedCode,
} from '../../lib/barcode';
import { useBarcodeScanner } from '../../hooks/useBarcodeScanner';
import {
  compressProductImage,
  estimateDataUrlBytes,
  formatImageByteSize,
} from '../../lib/imageUpload';
import { getUserFriendlyError } from '../../lib/firebase';
import { Product } from '../../types';
import { ProductImage } from '../ProductImage';
import { BarcodePreview } from '../BarcodePreview';
import { CameraBarcodeScannerModal } from '../CameraBarcodeScannerModal';
import {
  PageHeader,
  StatTile,
  StatusText,
  EmptyState,
  Modal,
  ConfirmDialog,
  Pagination,
  inputClass,
  selectClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../ui/WorkspaceUI';

const PAGE_SIZE = 15;

const BLANK_PRODUCT = {
  name: '',
  sku: '',
  barcode: '',
  description: '',
  purchasePrice: '',
  sellingPrice: '',
  unit: 'pcs',
  stockQuantity: '0',
  minStockLevel: '5',
  trackStock: true,
  categoryId: '',
  warehouseId: '',
  branchId: '',
  imageUrl: '',
};

export function InventoryView({
  initialSearch = '',
  onConsumeInitialSearch,
  autoOpenCreate = false,
  onConsumeAutoOpenCreate,
  showToast,
}: {
  initialSearch?: string;
  onConsumeInitialSearch?: () => void;
  autoOpenCreate?: boolean;
  onConsumeAutoOpenCreate?: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const {
    settings,
    products,
    categories,
    warehouses,
    branches,
    saveProduct,
    deleteProduct,
    saveCategory,
    deleteCategory,
  } = useWorkspace();
  const currency = settings?.currency || '₹';

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('grid');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(BLANK_PRODUCT);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState('');
  const [imageDragOver, setImageDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [labelCopies, setLabelCopies] = useState<Record<string, number>>({});
  const [generatingMissing, setGeneratingMissing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const deleteBusyRef = useRef(false);
  const [deletingCatId, setDeletingCatId] = useState<string | null>(null);
  const [cameraScannerTarget, setCameraScannerTarget] = useState<'lookup' | 'form' | null>(null);

  const [stockDrafts, setStockDrafts] = useState<Record<string, number>>({});
  const [stockSavingIds, setStockSavingIds] = useState<Record<string, boolean>>({});
  const [copiedBarcodeId, setCopiedBarcodeId] = useState<string | null>(null);
  const stockTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const stockPendingQtyRef = useRef<Map<string, number>>(new Map());
  const stockInFlightRef = useRef<Set<string>>(new Set());
  const productsRef = useRef<Product[]>(products);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const validProdIds = new Set(products.map((p) => p.id));
    setSelectedIds((prev) => {
      const pruned = pruneSelectionIds(prev, validProdIds);
      return pruned.length === prev.length ? prev : pruned;
    });
    setLabelCopies((prev) => {
      const keys = Object.keys(prev);
      const keep = keys.filter((k) => validProdIds.has(k));
      if (keep.length === keys.length) return prev;
      const next: Record<string, number> = {};
      keep.forEach((k) => {
        next[k] = prev[k];
      });
      return next;
    });
  }, [products]);

  useEffect(() => {
    const validCatIds = new Set(categories.map((c) => c.id));
    setCatFilter((prev) => resolveValidCategoryFilter(prev, validCatIds));
  }, [categories]);

  useEffect(() => {
    if (initialSearch) {
      setSearch(initialSearch);
      setPage(1);
      onConsumeInitialSearch?.();
    }
  }, [initialSearch, onConsumeInitialSearch]);

  useEffect(() => {
    if (autoOpenCreate) {
      setEditingId(null);
      setForm({ ...BLANK_PRODUCT, sku: `SKU-${String(Date.now()).slice(-5)}` });
      setImageError('');
      setImageBusy(false);
      setImageDragOver(false);
      setModalOpen(true);
      onConsumeAutoOpenCreate?.();
    }
  }, [autoOpenCreate, onConsumeAutoOpenCreate]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const effectiveStock = stockDrafts[p.id] ?? p.stockQuantity;
      if (catFilter === 'uncategorized') {
        if (p.categoryId) return false;
      } else if (catFilter !== 'all' && p.categoryId !== catFilter) {
        return false;
      }
      if (stockFilter === 'low' && (p.trackStock === false || effectiveStock > (p.minStockLevel ?? 5))) return false;
      if (stockFilter === 'out' && (p.trackStock === false || effectiveStock > 0)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q))
      );
    });
  }, [products, stockDrafts, search, catFilter, stockFilter]);

  const safePage = clampPageNumber(page, filtered.length, PAGE_SIZE);

  useEffect(() => {
    setPage((prev) => clampPageNumber(prev, filtered.length, PAGE_SIZE));
  }, [filtered.length]);

  const pageItems = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  const persistQuickStock = useCallback(
    async (productId: string, targetQty: number) => {
      if (stockInFlightRef.current.has(productId)) {
        stockPendingQtyRef.current.set(productId, targetQty);
        return;
      }
      const current = productsRef.current.find((item) => item.id === productId);
      if (!current || current.trackStock === false) {
        stockPendingQtyRef.current.delete(productId);
        setStockDrafts((prev) => {
          if (!(productId in prev)) return prev;
          const next = { ...prev };
          delete next[productId];
          return next;
        });
        return;
      }

      stockInFlightRef.current.add(productId);
      setStockSavingIds((prev) => ({ ...prev, [productId]: true }));
      try {
        await saveProduct({
          id: current.id,
          name: current.name,
          sku: current.sku,
          barcode: current.barcode || '',
          description: current.description || '',
          purchasePrice: current.purchasePrice ?? 0,
          costConfigured: current.costConfigured === true || Number(current.purchasePrice) > 0,
          sellingPrice: current.sellingPrice ?? 0,
          unit: current.unit || 'pcs',
          stockQuantity: targetQty,
          minStockLevel: current.minStockLevel ?? 5,
          trackStock: true,
          categoryId: current.categoryId || '',
          warehouseId: current.warehouseId || '',
          branchId: current.branchId || '',
          imageUrl: current.imageUrl || '',
        });

        const queued = stockPendingQtyRef.current.get(productId);
        if (queued !== undefined && queued !== targetQty) {
          stockPendingQtyRef.current.delete(productId);
          stockInFlightRef.current.delete(productId);
          void persistQuickStock(productId, queued);
          return;
        }
        stockPendingQtyRef.current.delete(productId);
        setStockDrafts((prev) => {
          if (!(productId in prev)) return prev;
          const next = { ...prev };
          delete next[productId];
          return next;
        });
      } catch (err) {
        stockPendingQtyRef.current.delete(productId);
        setStockDrafts((prev) => {
          if (!(productId in prev)) return prev;
          const next = { ...prev };
          delete next[productId];
          return next;
        });
        showToast(getUserFriendlyError(err), 'error');
      } finally {
        stockInFlightRef.current.delete(productId);
        if (!stockPendingQtyRef.current.has(productId)) {
          setStockSavingIds((prev) => {
            if (!prev[productId]) return prev;
            const next = { ...prev };
            delete next[productId];
            return next;
          });
        }
      }
    },
    [saveProduct, showToast]
  );

  const persistQuickStockRef = useRef(persistQuickStock);
  useEffect(() => {
    persistQuickStockRef.current = persistQuickStock;
  }, [persistQuickStock]);

  useEffect(() => {
    const timers = stockTimersRef.current;
    const pending = stockPendingQtyRef.current;
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      timers.forEach((timer, id) => {
        clearTimeout(timer);
        const queuedQty = pending.get(id);
        if (queuedQty !== undefined) {
          void persistQuickStockRef.current(id, queuedQty);
        }
      });
      timers.clear();
    };
  }, []);

  const handleQuickStockAdjust = useCallback(
    (product: Product, delta: number) => {
      if (product.trackStock === false) return;
      const currentQty = stockDrafts[product.id] ?? Number(product.stockQuantity ?? 0);
      const nextQty = Math.min(
        LIMITS.maxStock,
        Math.max(0, Math.round((currentQty + delta) * 1000) / 1000)
      );
      if (nextQty === currentQty) return;

      setStockDrafts((prev) => ({ ...prev, [product.id]: nextQty }));
      stockPendingQtyRef.current.set(product.id, nextQty);

      const existingTimer = stockTimersRef.current.get(product.id);
      if (existingTimer) clearTimeout(existingTimer);
      const timer = setTimeout(() => {
        stockTimersRef.current.delete(product.id);
        const latestQty = stockPendingQtyRef.current.get(product.id);
        if (latestQty !== undefined) {
          void persistQuickStock(product.id, latestQty);
        }
      }, 300);
      stockTimersRef.current.set(product.id, timer);
    },
    [stockDrafts, persistQuickStock]
  );

  const handleCopyCardBarcode = useCallback(
    async (product: Product) => {
      const clean = normalizeScannedCode(product.barcode || '');
      if (!clean) return;
      try {
        await navigator.clipboard.writeText(clean);
        setCopiedBarcodeId(product.id);
        if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = setTimeout(() => setCopiedBarcodeId(null), 1500);
        showToast('Barcode copied.', 'success');
      } catch {
        showToast('Could not copy barcode.', 'error');
      }
    },
    [showToast]
  );

  const stats = useMemo(() => {
    const totalUnits =
      Math.round(
        products.reduce((sum, p) => sum + (Number(stockDrafts[p.id] ?? p.stockQuantity) || 0), 0) *
          1000
      ) / 1000;
    const stockValue = roundCurrency(
      products.reduce(
        (sum, p) =>
          sum + (Number(stockDrafts[p.id] ?? p.stockQuantity) || 0) * (Number(p.purchasePrice) || 0),
        0
      )
    );
    const lowCount = products.filter((p) => {
      if (p.trackStock === false) return false;
      const qty = stockDrafts[p.id] ?? p.stockQuantity;
      return qty <= (p.minStockLevel ?? 5);
    }).length;
    const outCount = products.filter((p) => {
      if (p.trackStock === false) return false;
      const qty = stockDrafts[p.id] ?? p.stockQuantity;
      return qty <= 0;
    }).length;
    return { totalUnits, stockValue, lowCount, outCount };
  }, [products, stockDrafts]);

  const openCreateWithBarcode = useCallback((initialBarcode = '') => {
    setEditingId(null);
    setForm({
      ...BLANK_PRODUCT,
      sku: `SKU-${String(Date.now()).slice(-5)}`,
      barcode: normalizeScannedCode(initialBarcode),
    });
    setImageError('');
    setImageBusy(false);
    setImageDragOver(false);
    setModalOpen(true);
  }, []);

  const openCreate = () => openCreateWithBarcode('');

  const openEdit = useCallback((p: Product) => {
    setEditingId(p.id);
    const hasKnownCost = p.costConfigured === true || Number(p.purchasePrice) > 0;
    setForm({
      name: p.name,
      sku: p.sku,
      barcode: p.barcode || '',
      description: p.description || '',
      purchasePrice: hasKnownCost ? String(p.purchasePrice ?? 0) : '',
      sellingPrice: String(p.sellingPrice ?? 0),
      unit: p.unit || 'pcs',
      stockQuantity: String(p.stockQuantity ?? 0),
      minStockLevel: String(p.minStockLevel ?? 5),
      trackStock: p.trackStock !== false,
      categoryId: p.categoryId || '',
      warehouseId: p.warehouseId || '',
      branchId: p.branchId || '',
      imageUrl: p.imageUrl || '',
    });
    setImageError('');
    setImageBusy(false);
    setImageDragOver(false);
    setModalOpen(true);
  }, []);

  const handleInventoryScan = useCallback(
    (rawCode: string) => {
      const code = normalizeScannedCode(rawCode);
      if (!code) return;
      const lower = code.toLowerCase();
      const match = products.find(
        (p) =>
          (p.barcode && normalizeScannedCode(p.barcode).toLowerCase() === lower) ||
          p.sku.trim().toLowerCase() === lower
      );
      if (match) {
        setSearch('');
        openEdit(match);
        showToast(`Found "${match.name}" — opened for editing.`, 'info');
      } else {
        setSearch('');
        openCreateWithBarcode(code);
        showToast(`New barcode ${code} scanned — fill product details to add it.`, 'info');
      }
    },
    [products, openEdit, openCreateWithBarcode, showToast]
  );

  useBarcodeScanner({
    enabled: !modalOpen && !catModalOpen && !barcodeOpen && !deleteTarget && !cameraScannerTarget,
    onScan: handleInventoryScan,
  });

  const existingBarcodes = useMemo(
    () =>
      products
        .filter((p) => p.id !== editingId && p.barcode)
        .map((p) => p.barcode as string),
    [products, editingId]
  );

  const duplicateBarcodeMatch = useMemo(
    () => findDuplicateBarcode(form.barcode, products, editingId),
    [form.barcode, products, editingId]
  );

  const barcodeHint = useMemo(() => getBarcodeHint(form.barcode), [form.barcode]);

  const handleGenerateBarcode = () => {
    const code = generateUniqueEan13(existingBarcodes);
    setForm((prev) => ({ ...prev, barcode: code }));
    showToast(`Generated EAN-13 barcode: ${code}`, 'success');
  };

  const handleCopyBarcode = async () => {
    const clean = normalizeScannedCode(form.barcode);
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
      showToast('Barcode copied.', 'success');
    } catch {
      showToast('Could not copy barcode.', 'error');
    }
  };

  const handleImageFile = async (file?: File | null) => {
    if (!file) return;
    setImageError('');
    setImageBusy(true);
    try {
      const compressed = await compressProductImage(file);
      setForm((prev) => ({ ...prev, imageUrl: compressed.dataUrl }));
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Unable to process this image.');
    } finally {
      setImageBusy(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    const cleanName = form.name.trim();
    const cleanSku = form.sku.trim();
    if (!cleanName) {
      showToast('Product name is required.', 'error');
      return;
    }
    if (!cleanSku) {
      showToast('SKU is required.', 'error');
      return;
    }
    const duplicateSku = products.find(
      (p) => p.id !== editingId && p.sku.trim().toLowerCase() === cleanSku.toLowerCase()
    );
    if (duplicateSku) {
      showToast(`SKU "${cleanSku}" is already assigned to "${duplicateSku.name}".`, 'error');
      return;
    }
    const cleanBarcode = normalizeScannedCode(form.barcode);
    if (cleanBarcode) {
      if (!isBarcodePrintable(cleanBarcode)) {
        showToast('Barcode contains unsupported characters.', 'error');
        return;
      }
      const dupBarcode = findDuplicateBarcode(cleanBarcode, products, editingId);
      if (dupBarcode) {
        showToast(`Barcode "${cleanBarcode}" is already assigned to "${dupBarcode.name}".`, 'error');
        return;
      }
    }
    const rawPurchaseStr = String(form.purchasePrice ?? '').trim();
    const costConfigured = rawPurchaseStr !== '';
    const purchasePrice = costConfigured ? Number(rawPurchaseStr) : 0;
    const sellingPrice = Number(form.sellingPrice);
    const rawStockStr = String(form.stockQuantity ?? '').trim();
    const rawMinStockStr = String(form.minStockLevel ?? '').trim();
    const stockQuantity = Number(rawStockStr || '0');
    const minStockLevel = Number(rawMinStockStr || '0');
    if (!Number.isFinite(purchasePrice) || purchasePrice < 0 || !Number.isFinite(sellingPrice) || sellingPrice < 0) {
      showToast('Prices must be valid non-negative numbers.', 'error');
      return;
    }
    if (!Number.isFinite(stockQuantity) || stockQuantity < 0 || !Number.isFinite(minStockLevel) || minStockLevel < 0) {
      showToast('Stock quantities cannot be negative.', 'error');
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      await saveProduct({
        id: editingId || undefined,
        name: cleanName,
        sku: cleanSku,
        barcode: cleanBarcode,
        description: form.description,
        purchasePrice,
        costConfigured,
        sellingPrice,
        unit: form.unit || 'pcs',
        stockQuantity,
        minStockLevel,
        trackStock: form.trackStock,
        categoryId: form.categoryId,
        warehouseId: form.warehouseId,
        branchId: form.branchId,
        imageUrl: form.imageUrl,
      });
      showToast(editingId ? 'Product updated.' : 'Product added to inventory.', 'success');
      setModalOpen(false);
    } catch (err) {
      showToast(getUserFriendlyError(err, 'Failed to save product.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await saveCategory({ name: newCatName, description: newCatDesc });
      setNewCatName('');
      setNewCatDesc('');
      showToast('Category added.', 'success');
    } catch (err) {
      showToast(getUserFriendlyError(err, 'Failed to save category.'), 'error');
    }
  };

  const handleExport = () => {
    exportRowsToCsv(
      filtered.map((p) => ({
        Name: p.name,
        SKU: p.sku,
        Barcode: p.barcode || '',
        Category: categories.find((c) => c.id === p.categoryId)?.name || '',
        PurchasePrice: p.purchasePrice,
        SellingPrice: p.sellingPrice,
        Stock: p.stockQuantity,
        MinStock: p.minStockLevel,
        Unit: p.unit,
      })),
      'billvuz-inventory.csv'
    );
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedProducts = products.filter((p) => selectedIds.includes(p.id));
  const missingBarcodeProducts = selectedProducts.filter((p) => !normalizeScannedCode(p.barcode || ''));
  const totalLabelsToPrint = selectedProducts.reduce(
    (sum, p) => sum + Math.max(1, Math.min(100, labelCopies[p.id] ?? 1)),
    0
  );

  const handleGenerateMissingBarcodes = async () => {
    if (!missingBarcodeProducts.length || generatingMissing) return;
    setGeneratingMissing(true);
    let succeeded = 0;
    let failed = 0;
    try {
      const taken = products.map((p) => p.barcode || '').filter(Boolean);
      for (const p of missingBarcodeProducts) {
        const nextCode = generateUniqueEan13(taken);
        taken.push(nextCode);
        try {
          await saveProduct({
            id: p.id,
            name: p.name,
            sku: p.sku,
            barcode: nextCode,
            description: p.description || '',
            purchasePrice: p.purchasePrice,
            costConfigured: p.costConfigured === true || Number(p.purchasePrice) > 0,
            sellingPrice: p.sellingPrice,
            unit: p.unit || 'pcs',
            stockQuantity: p.stockQuantity,
            minStockLevel: p.minStockLevel,
            trackStock: p.trackStock !== false,
            categoryId: p.categoryId || '',
            warehouseId: p.warehouseId || '',
            branchId: p.branchId || '',
            imageUrl: p.imageUrl || '',
          });
          succeeded += 1;
        } catch {
          failed += 1;
        }
      }
      if (failed === 0) {
        showToast(
          `Generated & saved ${succeeded} EAN-13 barcode${succeeded === 1 ? '' : 's'}.`,
          'success'
        );
      } else if (succeeded > 0) {
        showToast(
          `Saved ${succeeded} barcode${succeeded === 1 ? '' : 's'}; ${failed} failed. Please retry.`,
          'info'
        );
      } else {
        showToast('Failed to generate missing barcodes. Please try again.', 'error');
      }
    } finally {
      setGeneratingMissing(false);
    }
  };

  return (
    <div className="space-y-4 md:space-y-6">
      <PageHeader
        title="Products"
        description="Real-time stock levels, pricing, categories, and barcode labels."
        actions={
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setCameraScannerTarget('lookup')}
              className="md:hidden col-span-2 inline-flex items-center justify-center gap-2 px-4 min-h-[44px] text-[13px] font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] rounded-full whitespace-nowrap shrink-0 shadow-[0_6px_16px_rgba(37,99,235,0.22)]"
            >
              <Camera size={16} strokeWidth={2} />
              Scan Barcode
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] text-[13px] font-semibold text-[#0F172A] md:text-white bg-white md:bg-[#2563EB] border border-[#E2E8F0] md:border-transparent hover:bg-[#EFF6FF] md:hover:bg-[#1D4ED8] hover:text-[#2563EB] md:hover:text-white rounded-full whitespace-nowrap shrink-0"
            >
              <Plus size={15} strokeWidth={1.85} />
              Add Product
            </button>
            <button
              type="button"
              onClick={() => setCatModalOpen(true)}
              className={`${secondaryBtnClass} min-h-[44px]`}
            >
              <FolderPlus size={15} strokeWidth={1.75} />
              Categories
            </button>
            <button
              type="button"
              onClick={() => setBarcodeOpen(true)}
              disabled={selectedIds.length === 0}
              className={`${secondaryBtnClass} hidden md:inline-flex`}
            >
              <Printer size={15} strokeWidth={1.75} />
              Barcodes ({selectedIds.length})
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={!filtered.length}
              className={`${secondaryBtnClass} hidden md:inline-flex`}
            >
              <Download size={15} strokeWidth={1.75} />
              Export
            </button>
          </div>
        }
      />

      {/* Compact mobile summary tiles */}
      <div className="grid grid-cols-2 gap-2.5 md:hidden">
        <button
          type="button"
          onClick={() => {
            setCatFilter('all');
            setStockFilter('all');
            setPage(1);
          }}
          className="text-left bg-white border border-[#E2E8F0]/85 rounded-[20px] px-4 py-3.5 shadow-card active:scale-[0.99] transition-all"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
            Total Products
          </p>
          <p className="text-[22px] font-bold text-[#0F172A] tabular-nums leading-tight mt-0.5">
            {products.length}
          </p>
          <p className="text-[11.5px] text-[#64748B] tabular-nums mt-0.5">
            {categories.length} categories · {stats.totalUnits.toLocaleString()} units
          </p>
        </button>
        <button
          type="button"
          onClick={() => {
            setStockFilter((prev) => (prev === 'low' ? 'all' : 'low'));
            setPage(1);
          }}
          className={`text-left border rounded-[20px] px-4 py-3.5 shadow-card active:scale-[0.99] transition-all ${
            stockFilter === 'low'
              ? 'bg-[#FFFBEB] border-[#F59E0B]'
              : 'bg-white border-[#E2E8F0]/85'
          }`}
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
            Low / Out Stock
          </p>
          <p
            className={`text-[22px] font-bold tabular-nums leading-tight mt-0.5 ${
              stats.lowCount > 0 ? 'text-[#D97706]' : 'text-[#0F172A]'
            }`}
          >
            {stats.lowCount}
          </p>
          <p className="text-[11.5px] text-[#64748B] tabular-nums mt-0.5">
            {stats.outCount} out of stock
          </p>
        </button>
      </div>

      <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile label="Total SKUs" value={String(products.length)} meta={`${categories.length} categories`} />
        <StatTile label="Units in Stock" value={stats.totalUnits.toLocaleString()} />
        <StatTile label="Inventory Cost Value" value={formatCurrency(stats.stockValue, currency)} />
        <StatTile
          label="Low / Out of Stock"
          value={String(stats.lowCount)}
          tone={stats.lowCount > 0 ? 'warning' : 'default'}
        />
      </div>

      {/* Filters */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 flex-1">
          <div className="relative flex-1 min-w-0 sm:min-w-[220px]">
            <Search size={15} strokeWidth={1.75} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && search.trim()) {
                  e.preventDefault();
                  handleInventoryScan(search);
                }
              }}
              placeholder="Search name, SKU, or scan barcode..."
              className={`${inputClass} min-h-[44px] pl-10 pr-24 md:pr-9`}
            />
            <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setPage(1);
                  }}
                  aria-label="Clear search"
                  className="w-10 h-10 md:w-8 md:h-8 rounded-full flex items-center justify-center text-[#94A3B8] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors"
                >
                  <X size={15} strokeWidth={2} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setCameraScannerTarget('lookup')}
                aria-label="Scan barcode with camera"
                className="md:hidden w-10 h-10 rounded-full flex items-center justify-center text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] active:scale-[0.95] transition-all"
              >
                <Camera size={17} strokeWidth={2} />
              </button>
            </div>
          </div>

          {/* Mobile horizontal swipeable category filter pills */}
          <div className="relative md:hidden -mx-1">
            <div
              role="group"
              aria-label="Filter products by category"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar px-1 py-0.5 scroll-smooth"
            >
              <button
                type="button"
                onClick={() => {
                  setCatFilter('all');
                  setPage(1);
                }}
                aria-pressed={catFilter === 'all'}
                className={`inline-flex items-center gap-1.5 px-4 min-h-[44px] text-[13px] font-semibold rounded-full whitespace-nowrap shrink-0 transition-all active:scale-[0.97] ${
                  catFilter === 'all'
                    ? 'bg-[#2563EB] text-white shadow-[0_4px_12px_rgba(37,99,235,0.22)]'
                    : 'bg-white text-[#475569] border border-[#E2E8F0] hover:border-[#93C5FD]'
                }`}
              >
                <span>All</span>
                <span className={`tabular-nums text-[12px] ${catFilter === 'all' ? 'text-white/80' : 'text-[#94A3B8]'}`}>
                  {products.length}
                </span>
              </button>
              {categories.map((c) => {
                const count = products.filter((p) => p.categoryId === c.id).length;
                const active = catFilter === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCatFilter(c.id);
                      setPage(1);
                    }}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1.5 px-4 min-h-[44px] text-[13px] font-semibold rounded-full whitespace-nowrap shrink-0 transition-all active:scale-[0.97] ${
                      active
                        ? 'bg-[#2563EB] text-white shadow-[0_4px_12px_rgba(37,99,235,0.22)]'
                        : 'bg-white text-[#475569] border border-[#E2E8F0] hover:border-[#93C5FD]'
                    }`}
                  >
                    <span>{c.name}</span>
                    <span className={`tabular-nums text-[12px] ${active ? 'text-white/80' : 'text-[#94A3B8]'}`}>
                      {count}
                    </span>
                  </button>
                );
              })}
              {products.some((p) => !p.categoryId) && (
                <button
                  type="button"
                  onClick={() => {
                    setCatFilter('uncategorized');
                    setPage(1);
                  }}
                  aria-pressed={catFilter === 'uncategorized'}
                  className={`inline-flex items-center gap-1.5 px-4 min-h-[44px] text-[13px] font-semibold rounded-full whitespace-nowrap shrink-0 transition-all active:scale-[0.97] ${
                    catFilter === 'uncategorized'
                      ? 'bg-[#2563EB] text-white shadow-[0_4px_12px_rgba(37,99,235,0.22)]'
                      : 'bg-white text-[#475569] border border-[#E2E8F0] hover:border-[#93C5FD]'
                  }`}
                >
                  <span>Uncategorized</span>
                  <span
                    className={`tabular-nums text-[12px] ${
                      catFilter === 'uncategorized' ? 'text-white/80' : 'text-[#94A3B8]'
                    }`}
                  >
                    {products.filter((p) => !p.categoryId).length}
                  </span>
                </button>
              )}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-[#F4F6F9] to-transparent"
            />
          </div>

          <select
            value={catFilter}
            onChange={(e) => {
              setCatFilter(e.target.value);
              setPage(1);
            }}
            className={`${selectClass} hidden md:block min-h-[44px] sm:w-48`}
            aria-label="Filter category"
          >
            <option value="all">All Categories ({products.length})</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({products.filter((p) => p.categoryId === c.id).length})
              </option>
            ))}
            {products.some((p) => !p.categoryId) && (
              <option value="uncategorized">
                Uncategorized ({products.filter((p) => !p.categoryId).length})
              </option>
            )}
          </select>
          {products.length > 0 && (
            <div className="hidden md:flex items-center gap-1.5 shrink-0">
              <select
                value=""
                onChange={(e) => {
                  const chosen = e.target.value;
                  if (!chosen) return;
                  const matchingIds =
                    chosen === '__all__'
                      ? products.map((p) => p.id)
                      : chosen === 'uncategorized'
                      ? products.filter((p) => !p.categoryId).map((p) => p.id)
                      : products.filter((p) => p.categoryId === chosen).map((p) => p.id);
                  setSelectedIds((prev) => Array.from(new Set([...prev, ...matchingIds])));
                  const catLabel =
                    chosen === '__all__'
                      ? 'all products'
                      : chosen === 'uncategorized'
                      ? 'Uncategorized'
                      : categories.find((c) => c.id === chosen)?.name || 'category';
                  showToast(
                    `Selected ${matchingIds.length} product${matchingIds.length === 1 ? '' : 's'} from ${catLabel}.`,
                    'success'
                  );
                }}
                className={`${selectClass} sm:w-48`}
                aria-label="Select products by category"
              >
                <option value="">Select by category...</option>
                <option value="__all__">All products ({products.length})</option>
                {categories.map((c) => {
                  const count = products.filter((p) => p.categoryId === c.id).length;
                  if (count === 0) return null;
                  return (
                    <option key={c.id} value={c.id}>
                      {c.name} ({count})
                    </option>
                  );
                })}
                {products.some((p) => !p.categoryId) && (
                  <option value="uncategorized">
                    Uncategorized ({products.filter((p) => !p.categoryId).length})
                  </option>
                )}
              </select>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="px-3 h-10 rounded-[12px] text-[12px] font-semibold text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] whitespace-nowrap transition-colors"
                >
                  Clear ({selectedIds.length})
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div
            role="group"
            aria-label="Filter products by stock status"
            className="flex items-center gap-1 p-1 bg-white border border-[#E2E8F0]/90 rounded-full shadow-card overflow-x-auto no-scrollbar max-w-full"
          >
            {([
              { id: 'all', label: 'All Stock', count: products.length },
              { id: 'low', label: 'Low Stock', count: stats.lowCount },
              { id: 'out', label: 'Out of Stock', count: stats.outCount },
            ] as const).map((t) => {
              const active = stockFilter === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setStockFilter(t.id);
                    setPage(1);
                  }}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 px-3.5 min-h-[44px] md:min-h-0 md:h-8 text-[12px] font-semibold rounded-full whitespace-nowrap shrink-0 transition-colors active:scale-[0.98] ${
                    active
                      ? t.id === 'out'
                        ? 'bg-[#DC2626] text-white'
                        : t.id === 'low'
                        ? 'bg-[#D97706] text-white'
                        : 'bg-[#2563EB] text-white'
                      : 'text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF]'
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`tabular-nums text-[11px] ${
                      active ? 'text-white/85' : 'text-[#94A3B8]'
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Products view mode"
            className="flex items-center gap-1 p-1 bg-white border border-[#E2E8F0]/90 rounded-full shadow-card shrink-0"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
              className={`inline-flex items-center gap-1.5 px-3 min-h-[44px] md:min-h-0 md:h-8 text-[12px] font-semibold rounded-full whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF]'
              }`}
            >
              <LayoutGrid size={13} strokeWidth={1.85} />
              Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-pressed={viewMode === 'table'}
              className={`inline-flex items-center gap-1.5 px-3 min-h-[44px] md:min-h-0 md:h-8 text-[12px] font-semibold rounded-full whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'table'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF]'
              }`}
            >
              <LayoutList size={13} strokeWidth={1.85} />
              Table
            </button>
          </div>
        </div>
      </div>

      {products.length === 0 ? (
        <div className="space-y-3">
          <EmptyState
            icon={Package}
            title="Your inventory is empty"
            description="Scan a barcode or add your first product with SKU, pricing, and stock quantity."
            actionLabel="Add First Product"
            onAction={openCreate}
          />
          <div className="flex justify-center md:hidden">
            <button
              type="button"
              onClick={() => setCameraScannerTarget('lookup')}
              className={`${secondaryBtnClass} min-h-[44px]`}
            >
              <Camera size={15} strokeWidth={1.85} />
              Scan Barcode to Add Product
            </button>
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="space-y-4">
          {filtered.length === 0 ? (
            <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] p-8 sm:p-12 text-center text-sm text-[#475569] shadow-card space-y-3">
              <p>No products match the current filter.</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCatFilter('all');
                  setStockFilter('all');
                  setPage(1);
                }}
                className={`${secondaryBtnClass} min-h-[44px]`}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-4">
              {pageItems.map((p) => {
                const effectiveStock = stockDrafts[p.id] ?? p.stockQuantity;
                const status =
                  p.trackStock === false
                    ? 'service'
                    : effectiveStock <= 0
                    ? 'out_of_stock'
                    : effectiveStock <= (p.minStockLevel ?? 5)
                    ? 'low_stock'
                    : 'in_stock';
                const catName = categories.find((c) => c.id === p.categoryId)?.name || 'Uncategorized';
                const isSelected = selectedIds.includes(p.id);
                const compactStockText =
                  status === 'service'
                    ? 'Service'
                    : status === 'out_of_stock'
                    ? 'Out'
                    : `${effectiveStock} ${p.unit}`;
                return (
                  <div
                    key={p.id}
                    onClick={() => openEdit(p)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openEdit(p);
                      }
                    }}
                    aria-label={`Edit ${p.name}`}
                    className={`group text-left bg-white border rounded-[14px] sm:rounded-[22px] shadow-card overflow-hidden flex flex-col transition-colors cursor-pointer min-w-0 ${
                      isSelected ? 'border-[#2563EB]' : 'border-[#E2E8F0]/85 hover:border-[#93C5FD]'
                    }`}
                  >
                    <div className="relative aspect-square sm:aspect-[4/3] bg-[#F8FAFC] border-b border-[#EEF2F6] overflow-hidden">
                      <ProductImage
                        src={p.imageUrl}
                        alt={p.name}
                        className="w-full h-full"
                        imgClassName="group-hover:scale-[1.03] transition-transform duration-200"
                        iconSize={22}
                      />
                      <label
                        onClick={(e) => e.stopPropagation()}
                        className="absolute top-1.5 left-1.5 sm:top-3 sm:left-3 w-6 h-6 sm:w-7 sm:h-7 rounded-[7px] sm:rounded-[8px] bg-white/95 border border-[#E2E8F0] shadow-sm flex items-center justify-center cursor-pointer hover:border-[#2563EB]"
                        title={`Select ${p.name} for barcode printing`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(p.id)}
                          aria-label={`Select ${p.name}`}
                          className="rounded border-[#E5E7EB] accent-[#2563EB]"
                        />
                      </label>
                    </div>
                    <div className="p-2 sm:p-4 flex-1 flex flex-col justify-between gap-1.5 sm:gap-3 min-w-0">
                      <div className="space-y-0.5 sm:space-y-1 min-w-0">
                        <p className="text-[11.5px] sm:text-[14px] font-semibold text-[#0F172A] leading-tight truncate">
                          {p.name}
                        </p>
                        <p className="hidden sm:block text-[12px] text-[#64748B] truncate tabular-nums">
                          {p.sku} · {catName}
                        </p>
                      </div>
                      <div className="flex flex-col items-start sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2 pt-1.5 sm:pt-2.5 border-t border-[#EEF2F6] min-w-0 w-full">
                        <span className="tabular-nums text-[12.5px] sm:text-[16px] font-bold text-[#0F172A] leading-tight truncate max-w-full">
                          {formatCurrency(p.sellingPrice, currency)}
                        </span>
                        <span
                          className={`sm:hidden text-[9.5px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full border leading-tight whitespace-nowrap max-w-full truncate ${
                            status === 'service'
                              ? 'bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]'
                              : status === 'out_of_stock'
                              ? 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]'
                              : status === 'low_stock'
                              ? 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]'
                              : 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]'
                          }`}
                        >
                          {compactStockText}
                        </span>
                        <div className="hidden sm:block shrink-0">
                          <StatusText status={status} />
                        </div>
                      </div>
                      <div className="hidden sm:flex items-center justify-between gap-2">
                        <span className="text-[12px] font-medium text-[#64748B] tabular-nums truncate">
                          {p.trackStock === false ? 'Stock untracked' : `${effectiveStock} ${p.unit} in stock`}
                        </span>
                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            title="Edit product"
                            className="p-1.5 text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF] rounded-[8px] transition-colors"
                          >
                            <Edit2 size={14} strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            title="Delete product"
                            className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-[8px] transition-colors"
                          >
                            <Trash2 size={14} strokeWidth={1.75} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {filtered.length > PAGE_SIZE && (
            <div className="bg-white border border-[#E2E8F0]/85 rounded-[20px] shadow-card overflow-hidden">
              <Pagination
                page={safePage}
                totalItems={filtered.length}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
              />
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Mobile rich touch card feed */}
          <div className="md:hidden space-y-2.5">
            {filtered.length === 0 ? (
              <div className="bg-white border border-[#E2E8F0]/85 rounded-[22px] p-8 text-center shadow-card space-y-3">
                <p className="text-[14px] font-medium text-[#475569]">
                  No products match the current filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCatFilter('all');
                    setStockFilter('all');
                    setPage(1);
                  }}
                  className={`${secondaryBtnClass} min-h-[44px]`}
                >
                  Clear filters
                </button>
              </div>
            ) : (
              pageItems.map((p) => {
                const effectiveStock = stockDrafts[p.id] ?? p.stockQuantity;
                const isStockSaving = Boolean(stockSavingIds[p.id]);
                const status =
                  p.trackStock === false
                    ? 'service'
                    : effectiveStock <= 0
                    ? 'out_of_stock'
                    : effectiveStock <= (p.minStockLevel ?? 5)
                    ? 'low_stock'
                    : 'in_stock';
                const catName =
                  categories.find((c) => c.id === p.categoryId)?.name || 'Uncategorized';
                const isCopied = copiedBarcodeId === p.id;
                return (
                  <article
                    key={p.id}
                    className="bg-white border border-[#E2E8F0]/85 rounded-[22px] p-4 shadow-card space-y-3"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="relative w-20 h-20 rounded-[16px] border border-[#EEF2F6] bg-[#F8FAFC] overflow-hidden shrink-0">
                        <ProductImage
                          src={p.imageUrl}
                          alt={p.name}
                          className="w-full h-full"
                          iconSize={24}
                        />
                      </div>
                      <div className="min-w-0 flex-1 flex flex-col justify-between min-h-[80px] gap-1">
                        <div className="min-w-0 space-y-0.5">
                          <h3 className="text-[15px] font-semibold leading-snug text-[#0F172A] line-clamp-2">
                            {p.name}
                          </h3>
                          <p className="text-[12px] text-[#64748B] truncate tabular-nums">
                            {p.sku} · {catName}
                          </p>
                          {p.barcode && (
                            <button
                              type="button"
                              onClick={() => void handleCopyCardBarcode(p)}
                              aria-label={`Copy barcode ${p.barcode} for ${p.name}`}
                              className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#64748B] hover:text-[#2563EB] active:scale-[0.98] transition-colors max-w-full"
                            >
                              <span className="truncate tabular-nums">{p.barcode}</span>
                              {isCopied ? (
                                <Check size={12} strokeWidth={2.5} className="text-[#16A34A] shrink-0" />
                              ) : (
                                <Copy size={12} strokeWidth={1.85} className="text-[#94A3B8] shrink-0" />
                              )}
                            </button>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="text-[17px] font-bold tracking-[-0.02em] text-[#0F172A] tabular-nums">
                            {formatCurrency(p.sellingPrice, currency)}
                          </span>
                          <StatusText status={status} />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#EEF2F6]">
                      {p.trackStock === false ? (
                        <span className="text-[12.5px] font-medium text-[#64748B] truncate">
                          Stock untracked
                        </span>
                      ) : (
                        <div className="inline-flex items-center gap-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-[14px] p-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleQuickStockAdjust(p, -1)}
                            disabled={effectiveStock <= 0}
                            aria-label={`Decrease stock for ${p.name}`}
                            className="w-11 h-11 rounded-[11px] bg-white border border-[#E2E8F0]/80 flex items-center justify-center text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#2563EB] disabled:opacity-40 disabled:pointer-events-none active:scale-[0.94] transition-all"
                          >
                            <Minus size={16} strokeWidth={2.2} />
                          </button>
                          <div className="min-w-[60px] px-1.5 text-center leading-tight">
                            <div className="inline-flex items-center justify-center gap-1">
                              <span className="text-[14px] font-bold text-[#0F172A] tabular-nums">
                                {effectiveStock}
                              </span>
                              {isStockSaving && (
                                <Loader2
                                  size={11}
                                  strokeWidth={2.2}
                                  className="animate-spin text-[#2563EB]"
                                  aria-label="Saving stock"
                                />
                              )}
                            </div>
                            <p className="text-[10.5px] font-medium text-[#64748B] truncate">
                              {p.unit || 'pcs'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleQuickStockAdjust(p, 1)}
                            disabled={effectiveStock >= LIMITS.maxStock}
                            aria-label={`Increase stock for ${p.name}`}
                            className="w-11 h-11 rounded-[11px] bg-[#2563EB] hover:bg-[#1D4ED8] flex items-center justify-center text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] disabled:opacity-40 disabled:pointer-events-none active:scale-[0.94] transition-all"
                          >
                            <Plus size={16} strokeWidth={2.2} />
                          </button>
                        </div>
                      )}

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          aria-label={`Edit ${p.name}`}
                          className="w-11 h-11 rounded-[12px] border border-[#E2E8F0] bg-white flex items-center justify-center text-[#334155] hover:text-[#2563EB] hover:border-[#93C5FD] hover:bg-[#EFF6FF] active:scale-[0.95] transition-all"
                        >
                          <Edit2 size={16} strokeWidth={1.85} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          aria-label={`Delete ${p.name}`}
                          className="w-11 h-11 rounded-[12px] border border-[#E2E8F0] bg-white flex items-center justify-center text-[#64748B] hover:text-[#DC2626] hover:border-[#FECACA] hover:bg-[#FEF2F2] active:scale-[0.95] transition-all"
                        >
                          <Trash2 size={16} strokeWidth={1.85} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
            {filtered.length > PAGE_SIZE && (
              <div className="bg-white border border-[#E2E8F0]/85 rounded-[20px] shadow-card overflow-hidden">
                <Pagination
                  page={safePage}
                  totalItems={filtered.length}
                  pageSize={PAGE_SIZE}
                  onPageChange={setPage}
                />
              </div>
            )}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] text-left">
              <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6]">
                <tr>
                  <th className="px-4 py-3 w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={areAllFilteredSelected(
                        filtered.map((p) => p.id),
                        selectedIds
                      )}
                      onChange={(e) =>
                        setSelectedIds((prev) =>
                          toggleFilteredSelection(
                            filtered.map((p) => p.id),
                            prev,
                            e.target.checked
                          )
                        )
                      }
                      className="rounded border-[#E5E7EB] accent-[#2563EB]"
                    />
                  </th>
                  <th className="table-header-cell px-4 py-3">Product</th>
                  <th className="table-header-cell px-4 py-3">SKU</th>
                  <th className="table-header-cell px-4 py-3">Category</th>
                  <th className="table-header-cell px-4 py-3 text-right">Cost</th>
                  <th className="table-header-cell px-4 py-3 text-right">Price</th>
                  <th className="table-header-cell px-4 py-3 text-right">Stock</th>
                  <th className="table-header-cell px-4 py-3">Status</th>
                  <th className="table-header-cell px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {pageItems.map((p) => {
                  const effectiveStock = stockDrafts[p.id] ?? p.stockQuantity;
                  const status =
                    p.trackStock === false
                      ? 'service'
                      : effectiveStock <= 0
                      ? 'out_of_stock'
                      : effectiveStock <= (p.minStockLevel ?? 5)
                      ? 'low_stock'
                      : 'in_stock';
                  const catName = categories.find((c) => c.id === p.categoryId)?.name || '—';
                  return (
                    <tr key={p.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(p.id)}
                          onChange={() => toggleSelect(p.id)}
                          aria-label={`Select ${p.name}`}
                          className="rounded border-[#E5E7EB] accent-[#2563EB]"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <ProductImage
                            src={p.imageUrl}
                            alt={p.name}
                            className="w-10 h-10 rounded-[10px] border border-[#E2E8F0] shrink-0"
                            iconSize={16}
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-[#0F172A] truncate">{p.name}</p>
                            {p.barcode && (
                              <p className="text-xs text-[#94A3B8] tabular-nums truncate">{p.barcode}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#475569] tabular-nums whitespace-nowrap">{p.sku}</td>
                      <td className="px-4 py-3 text-xs text-[#475569] whitespace-nowrap">{catName}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-xs text-[#475569] whitespace-nowrap">
                        {p.costConfigured === false || (!p.costConfigured && Number(p.purchasePrice) === 0) ? (
                          <span className="text-[#94A3B8]">Not set</span>
                        ) : (
                          formatCurrency(p.purchasePrice, currency)
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-medium text-[#0F172A] whitespace-nowrap">
                        {formatCurrency(p.sellingPrice, currency)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-xs font-medium text-[#0F172A] whitespace-nowrap">
                        {p.trackStock === false ? (
                          <span className="text-[#64748B]">Untracked</span>
                        ) : (
                          `${effectiveStock} ${p.unit}`
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText status={status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            title="Edit product"
                            className="p-1.5 text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF] rounded-[8px] transition-colors"
                          >
                            <Edit2 size={14} strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            title="Delete product"
                            className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-[8px] transition-colors"
                          >
                            <Trash2 size={14} strokeWidth={1.75} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-sm text-[#475569]">
                      No products match the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {filtered.length > PAGE_SIZE && (
            <Pagination
              page={safePage}
              totalItems={filtered.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          )}
        </div>
        </>
      )}

      {/* Product Create/Edit Modal */}
      <Modal
        open={modalOpen}
        title={editingId ? 'Edit Product' : 'Add Product'}
        onClose={() => setModalOpen(false)}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelClass}>Product Photo (optional)</label>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setImageDragOver(true);
                }}
                onDragLeave={() => setImageDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setImageDragOver(false);
                  void handleImageFile(e.dataTransfer.files?.[0]);
                }}
                className={`flex flex-col sm:flex-row sm:items-center gap-4 p-3.5 rounded-[16px] border transition-colors ${
                  imageDragOver
                    ? 'border-[#2563EB] bg-[#EFF6FF]/60'
                    : 'border-[#E2E8F0] bg-[#F8FAFC]/70'
                }`}
              >
                <ProductImage
                  src={form.imageUrl}
                  alt={form.name || 'Product preview'}
                  className="w-20 h-20 rounded-[14px] border border-[#E2E8F0] bg-white shrink-0"
                  iconSize={24}
                />
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/*"
                      onChange={(e) => void handleImageFile(e.target.files?.[0])}
                      className="sr-only"
                      id="product-image-upload"
                    />
                    <button
                      type="button"
                      disabled={imageBusy}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] sm:min-h-0 sm:h-8 text-[12px] font-semibold text-[#0F172A] bg-white border border-[#E2E8F0] hover:bg-[#EFF6FF] hover:text-[#2563EB] hover:border-[#93C5FD] disabled:opacity-50 rounded-full whitespace-nowrap shrink-0"
                    >
                      <ImagePlus size={14} strokeWidth={1.85} />
                      {imageBusy
                        ? 'Compressing...'
                        : form.imageUrl
                        ? 'Replace Photo'
                        : 'Upload Image'}
                    </button>
                    {form.imageUrl && (
                      <button
                        type="button"
                        disabled={imageBusy}
                        onClick={() => {
                          setForm((prev) => ({ ...prev, imageUrl: '' }));
                          setImageError('');
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="inline-flex items-center gap-1 px-3 min-h-[40px] sm:min-h-0 sm:h-8 text-[12px] font-semibold text-[#DC2626] bg-white border border-[#FECACA] hover:bg-[#FEF2F2] rounded-full whitespace-nowrap shrink-0"
                      >
                        <X size={13} strokeWidth={2} />
                        Remove
                      </button>
                    )}
                  </div>
                  <p className="text-[12px] text-[#64748B]">
                    {form.imageUrl
                      ? `Compressed ready · ${formatImageByteSize(estimateDataUrlBytes(form.imageUrl))}`
                      : 'Drag and drop or choose JPG, PNG, or WebP. Auto-compressed for Products and POS.'}
                  </p>
                  {imageError && (
                    <p className="text-[12px] font-medium text-[#DC2626]">{imageError}</p>
                  )}
                </div>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Product Name</label>
              <input
                required
                className={inputClass}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Wireless Barcode Scanner"
              />
            </div>
            <div>
              <label className={labelClass}>SKU</label>
              <input
                required
                className={`${inputClass} font-mono`}
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className={`${labelClass} mb-0`}>Barcode (optional)</label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setCameraScannerTarget('form')}
                    className="md:hidden inline-flex items-center gap-1 px-2.5 min-h-[36px] sm:min-h-0 sm:h-7 rounded-full text-[11px] font-semibold bg-white border border-[#E2E8F0] text-[#0F172A] hover:text-[#2563EB] hover:bg-[#EFF6FF] hover:border-[#93C5FD] transition-colors"
                  >
                    <Camera size={12} strokeWidth={2} />
                    Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      barcodeInputRef.current?.focus();
                      barcodeInputRef.current?.select();
                      showToast('Ready — scan barcode with your USB/Bluetooth scanner.', 'info');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 min-h-[36px] sm:min-h-0 sm:h-7 rounded-full text-[11px] font-semibold bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF] hover:border-[#93C5FD] transition-colors"
                  >
                    <ScanLine size={12} strokeWidth={2} />
                    USB Scan
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateBarcode}
                    className="inline-flex items-center gap-1 px-2.5 min-h-[36px] sm:min-h-0 sm:h-7 rounded-full text-[11px] font-semibold bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB] hover:bg-[#DBEAFE] transition-colors"
                  >
                    <RefreshCw size={12} strokeWidth={2} />
                    Generate EAN-13
                  </button>
                  {form.barcode.trim() && (
                    <button
                      type="button"
                      onClick={() => void handleCopyBarcode()}
                      className="inline-flex items-center gap-1 px-2.5 min-h-[36px] sm:min-h-0 sm:h-7 rounded-full text-[11px] font-semibold bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF] hover:border-[#93C5FD] transition-colors"
                    >
                      <Copy size={12} strokeWidth={2} />
                      Copy
                    </button>
                  )}
                </div>
              </div>
              <input
                ref={barcodeInputRef}
                className={`${inputClass} font-mono tabular-nums`}
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const clean = normalizeScannedCode(e.currentTarget.value);
                    setForm((prev) => ({ ...prev, barcode: clean }));
                    if (clean) {
                      const dup = findDuplicateBarcode(clean, products, editingId);
                      if (dup) {
                        showToast(`Barcode "${clean}" is already assigned to "${dup.name}".`, 'error');
                      } else {
                        showToast(`Barcode ${clean} captured.`, 'success');
                      }
                    }
                  }
                }}
                placeholder="Scan existing barcode or click Generate EAN-13"
              />
              {duplicateBarcodeMatch ? (
                <p className="text-[11px] font-medium text-[#DC2626]">
                  Duplicate barcode: already assigned to &ldquo;{duplicateBarcodeMatch.name}&rdquo;.
                </p>
              ) : (
                <p
                  className={`text-[11px] ${
                    barcodeHint.tone === 'ok'
                      ? 'text-[#16A34A] font-medium'
                      : barcodeHint.tone === 'warn'
                      ? 'text-[#D97706] font-medium'
                      : 'text-[#64748B]'
                  }`}
                >
                  {barcodeHint.label}
                </p>
              )}
              {normalizeScannedCode(form.barcode) && (
                <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-3 flex flex-col items-center justify-center">
                  <BarcodePreview
                    value={form.barcode}
                    height={38}
                    width={1.5}
                    fontSize={11}
                  />
                </div>
              )}
            </div>
            <div>
              <label className={labelClass}>Purchase Cost (optional, for profit) ({currency})</label>
              <input
                type="number"
                step="0.01"
                min={0}
                placeholder="Leave blank if unknown"
                className={`${inputClass} font-mono tabular-nums`}
                value={form.purchasePrice}
                onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })}
              />
            </div>
            <div>
              <label className={labelClass}>Selling Price ({currency})</label>
              <input
                type="number"
                step="0.01"
                min={0}
                required
                className={`${inputClass} font-mono tabular-nums`}
                value={form.sellingPrice}
                onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
              />
            </div>
            <div>
              <label className={labelClass}>Stock Quantity</label>
              <input
                type="number"
                step="0.01"
                min={0}
                required={form.trackStock}
                disabled={!form.trackStock}
                className={`${inputClass} font-mono tabular-nums disabled:bg-[#F8FAFC] disabled:text-[#94A3B8]`}
                value={form.stockQuantity}
                onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })}
              />
            </div>
            <div>
              <label className={labelClass}>Low Stock Alert Level</label>
              <input
                type="number"
                min={0}
                required={form.trackStock}
                disabled={!form.trackStock}
                className={`${inputClass} font-mono tabular-nums disabled:bg-[#F8FAFC] disabled:text-[#94A3B8]`}
                value={form.minStockLevel}
                onChange={(e) => setForm({ ...form, minStockLevel: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="flex items-center gap-2.5 text-sm text-[#0F172A] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.trackStock}
                  onChange={(e) => setForm({ ...form, trackStock: e.target.checked })}
                  className="rounded border-[#CBD5E1] accent-[#2563EB]"
                />
                <span>Track stock levels &amp; include in low-stock alerts</span>
              </label>
            </div>
            <div>
              <label className={labelClass}>Unit</label>
              <input
                required
                className={inputClass}
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                placeholder="pcs, kg, box"
              />
            </div>
            <div>
              <label className={labelClass}>Category</label>
              <select
                className={selectClass}
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            {settings?.enableWarehouse && (
              <div>
                <label className={labelClass}>Warehouse</label>
                <select
                  className={selectClass}
                  value={form.warehouseId}
                  onChange={(e) => setForm({ ...form, warehouseId: e.target.value })}
                >
                  <option value="">Default</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              </div>
            )}
            {settings?.enableBranch && (
              <div>
                <label className={labelClass}>Branch</label>
                <select
                  className={selectClass}
                  value={form.branchId}
                  onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                >
                  <option value="">All Branches</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div className="sticky bottom-0 bg-white flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 pb-1 border-t border-[#E5E7EB]">
            <button type="button" onClick={() => setModalOpen(false)} className={`${secondaryBtnClass} w-full sm:w-auto`}>
              Cancel
            </button>
            <button type="submit" disabled={saving || imageBusy} className={`${primaryBtnClass} w-full sm:w-auto`}>
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Categories Modal */}
      <Modal
        open={catModalOpen}
        title="Manage Categories"
        onClose={() => setCatModalOpen(false)}
        size="md"
      >
        <div className="space-y-5">
          <form onSubmit={handleAddCategory} className="space-y-3">
            <input
              required
              placeholder="New category name"
              className={inputClass}
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
            />
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                placeholder="Optional description"
                className={inputClass}
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
              />
              <button type="submit" className={`${primaryBtnClass} w-full sm:w-auto`}>Add</button>
            </div>
          </form>

          <div className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-[8px]">
            {categories.length === 0 ? (
              <p className="p-4 text-xs text-[#475569] text-center">No categories created yet.</p>
            ) : (
              categories.map((c) => (
                <div key={c.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-[#0F172A]">{c.name}</p>
                    <p className="text-xs text-[#475569]">
                      {products.filter((p) => p.categoryId === c.id).length} products
                      {c.description ? ` · ${c.description}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={deletingCatId === c.id}
                    onClick={async () => {
                      if (deletingCatId) return;
                      setDeletingCatId(c.id);
                      try {
                        await deleteCategory(c.id);
                        setCatFilter((prev) => (prev === c.id ? 'all' : prev));
                        showToast(`Category "${c.name}" deleted.`, 'success');
                      } catch (err) {
                        showToast(getUserFriendlyError(err, 'Failed to delete category.'), 'error');
                      } finally {
                        setDeletingCatId(null);
                      }
                    }}
                    className="w-11 h-11 rounded-xl flex items-center justify-center text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors disabled:opacity-50"
                    aria-label={`Delete ${c.name}`}
                  >
                    <Trash2 size={15} strokeWidth={1.85} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      {/* Barcode Sheet Modal */}
      <Modal
        open={barcodeOpen}
        title="Printable Barcode Labels"
        description={`${selectedProducts.length} product(s) · ${totalLabelsToPrint} label(s) total`}
        onClose={() => setBarcodeOpen(false)}
        size="xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="text-xs text-[#64748B]">
              {missingBarcodeProducts.length > 0 ? (
                <span>
                  {missingBarcodeProducts.length} selected product(s) have no saved barcode (showing SKU as CODE-128).
                </span>
              ) : (
                <span>All selected products have saved barcodes ready to print.</span>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {missingBarcodeProducts.length > 0 && (
                <button
                  type="button"
                  disabled={generatingMissing}
                  onClick={() => void handleGenerateMissingBarcodes()}
                  className={secondaryBtnClass}
                >
                  <RefreshCw size={14} strokeWidth={1.85} />
                  {generatingMissing
                    ? 'Generating...'
                    : `Generate Missing EAN-13 (${missingBarcodeProducts.length})`}
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                disabled={selectedProducts.length === 0}
                className={primaryBtnClass}
              >
                <Printer size={15} strokeWidth={1.75} />
                Print Labels ({totalLabelsToPrint})
              </button>
            </div>
          </div>

          {/* Label copies editor (screen only) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 no-print">
            {selectedProducts.map((p) => {
              const copies = Math.max(1, Math.min(100, labelCopies[p.id] ?? 1));
              const hasBarcode = Boolean(normalizeScannedCode(p.barcode || ''));
              return (
                <div
                  key={`cfg-${p.id}`}
                  className="border border-[#E5E7EB] rounded-[12px] p-3 flex items-center justify-between gap-3 bg-[#F8FAFC]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#0F172A] truncate">{p.name}</p>
                    <p className="text-[11px] font-mono text-[#64748B] truncate">
                      {hasBarcode ? p.barcode : `${p.sku} (SKU)`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <label className="text-[11px] text-[#64748B]">Qty</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={copies}
                      aria-label={`Copies for ${p.name}`}
                      onChange={(e) => {
                        const val = Math.max(1, Math.min(100, Math.floor(Number(e.target.value) || 1)));
                        setLabelCopies((prev) => ({ ...prev, [p.id]: val }));
                      }}
                      className="w-16 h-10 sm:h-8 px-2 text-xs font-mono tabular-nums text-center bg-white border border-[#E2E8F0] rounded-lg outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Printable grid */}
          <div className="print-barcode-sheet grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {selectedProducts.flatMap((p) => {
              const copies = Math.max(1, Math.min(100, labelCopies[p.id] ?? 1));
              const codeValue = normalizeScannedCode(p.barcode || '') || p.sku;
              return Array.from({ length: copies }, (_, idx) => (
                <div
                  key={`${p.id}-${idx}`}
                  className="print-barcode-label border border-[#E5E7EB] rounded-[12px] p-4 flex flex-col items-center justify-center bg-white text-center shadow-card break-inside-avoid"
                >
                  <p className="text-xs font-semibold text-[#0F172A] truncate w-full">{p.name}</p>
                  <p className="text-xs text-[#2563EB] font-semibold tabular-nums mt-0.5">
                    {formatCurrency(p.sellingPrice, currency)}
                  </p>
                  <div className="mt-2 overflow-hidden max-w-full">
                    <BarcodePreview
                      value={codeValue}
                      height={38}
                      width={1.4}
                      fontSize={11}
                      displayValue
                    />
                  </div>
                </div>
              ));
            })}
          </div>
        </div>
      </Modal>

      <CameraBarcodeScannerModal
        open={cameraScannerTarget !== null}
        title={cameraScannerTarget === 'form' ? 'Scan Product Barcode' : 'Scan Barcode'}
        subtitle={
          cameraScannerTarget === 'form'
            ? 'Capture barcode directly into this product.'
            : 'Existing barcode opens edit; new barcode adds a product.'
        }
        onDetected={(code) => {
          if (cameraScannerTarget === 'form') {
            setForm((prev) => ({ ...prev, barcode: code }));
            const dup = findDuplicateBarcode(code, products, editingId);
            if (dup) {
              showToast(`Barcode "${code}" is already assigned to "${dup.name}".`, 'error');
            } else {
              showToast(`Barcode ${code} captured.`, 'success');
            }
          } else {
            handleInventoryScan(code);
          }
        }}
        onClose={() => setCameraScannerTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete product?"
        message={`Remove ${deleteTarget?.name} (${deleteTarget?.sku}) from your inventory permanently?`}
        loading={deleteBusy}
        onConfirm={async () => {
          if (!deleteTarget || deleteBusyRef.current) return;
          deleteBusyRef.current = true;
          setDeleteBusy(true);
          const targetId = deleteTarget.id;
          try {
            await deleteProduct(targetId);
            setSelectedIds((prev) => prev.filter((id) => id !== targetId));
            setLabelCopies((prev) => {
              if (!(targetId in prev)) return prev;
              const next = { ...prev };
              delete next[targetId];
              return next;
            });
            showToast('Product deleted.', 'success');
          } catch (err) {
            showToast(getUserFriendlyError(err, 'Delete failed.'), 'error');
          } finally {
            deleteBusyRef.current = false;
            setDeleteBusy(false);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => {
          if (!deleteBusyRef.current) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
