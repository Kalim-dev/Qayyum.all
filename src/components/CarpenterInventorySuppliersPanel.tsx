import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  FileText,
  Package,
  Plus,
  Printer,
  Truck,
} from 'lucide-react';
import type {
  CarpenterPaymentMethod,
  GroupDatabase,
  RawMaterial,
  StockMovementType,
  SupplierRecord,
  UserRole,
} from '../types/erp';
import {
  CNC_PAYMENT_METHODS,
  formatDateLocalized,
  formatPKR,
} from '../utils/finance';

interface CarpenterInventorySuppliersPanelProps {
  db: GroupDatabase;
  hijri: boolean;
  role: UserRole;
  canManage: boolean;
  onAddRawMaterial: (payload: {
    businessUnitId: string;
    sku: string;
    name: string;
    category: RawMaterial['category'];
    materialSpecs?: RawMaterial['materialSpecs'];
    unit: string;
    stockQty: number;
    reorderLevel: number;
    unitCost: number;
    supplierName: string;
  }) => Promise<void>;
  onRecordStockMovement: (payload: {
    itemKind: 'Raw Material' | 'Inventory';
    itemId: string;
    movementType: StockMovementType;
    qty: number;
    orderId?: string;
    reason?: string;
    authorizedOverride?: boolean;
    date?: string;
  }) => Promise<void>;
  onAddSupplier: (payload: {
    businessUnitId: string;
    name: string;
    contactPerson: string;
    phone: string;
    category: string;
    paymentTerms: string;
    payableBalance: number;
  }) => Promise<void>;
  onRecordSupplierBill: (payload: {
    supplierId: string;
    date: string;
    dueDate?: string;
    notes?: string;
    items: {
      itemKind: 'Raw Material' | 'Inventory';
      itemId?: string;
      description: string;
      specs?: string;
      qty: number;
      unit: string;
      unitCost: number;
    }[];
  }) => Promise<void>;
  onRecordSupplierPayment: (payload: {
    supplierId: string;
    billId?: string;
    date: string;
    amount: number;
    method: CarpenterPaymentMethod;
    referenceNo?: string;
    notes?: string;
  }) => Promise<void>;
  onOpenSupplierStatement: (supplierId: string) => void;
}

const TODAY_ISO = new Date().toISOString().slice(0, 10);

export const CarpenterInventorySuppliersPanel: React.FC<CarpenterInventorySuppliersPanelProps> = ({
  db,
  hijri,
  role,
  canManage,
  onAddRawMaterial,
  onRecordStockMovement,
  onAddSupplier,
  onRecordSupplierBill,
  onRecordSupplierPayment,
  onOpenSupplierStatement,
}) => {
  const [subTab, setSubTab] = useState<'stock' | 'suppliers'>('stock');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

  // Add CNC Material Modal
  const [showAddMat, setShowAddMat] = useState(false);
  const [matSku, setMatSku] = useState(`MDF-CNC-${10 + db.rawMaterials.length}`);
  const [matName, setMatName] = useState('');
  const [matCat, setMatCat] = useState<RawMaterial['category']>('MDF Sheet');
  const [matThick, setMatThick] = useState('18');
  const [matSheetSize, setMatSheetSize] = useState('4x8 ft');
  const [matBoardType, setMatBoardType] = useState('ZRK High Density');
  const [matBitSize, setMatBitSize] = useState('');
  const [matUnit, setMatUnit] = useState('Sheets');
  const [matQty, setMatQty] = useState('25');
  const [matReorder, setMatReorder] = useState('10');
  const [matCost, setMatCost] = useState('4850');
  const [matSupplier, setMatSupplier] = useState('Lasani MDF & Timber Lahore');

  // Stock Movement Modal
  const carpMaterials = useMemo(
    () => db.rawMaterials.filter((m) => m.businessUnitId === 'unit-carp'),
    [db.rawMaterials]
  );
  const carpSuppliers = useMemo(
    () => db.suppliers.filter((s) => s.businessUnitId === 'unit-carp'),
    [db.suppliers]
  );
  const carpMovements = useMemo(
    () => (db.stockMovements || []).filter((m) => m.businessUnitId === 'unit-carp'),
    [db.stockMovements]
  );
  const carpBills = useMemo(
    () => (db.supplierBills || []).filter((b) => b.businessUnitId === 'unit-carp'),
    [db.supplierBills]
  );

  const [showMovementModal, setShowMovementModal] = useState(false);
  const [movMatId, setMovMatId] = useState(carpMaterials[0]?.id || '');
  const [movType, setMovType] = useState<StockMovementType>('Order Usage');
  const [movQty, setMovQty] = useState('2');
  const [movOrderId, setMovOrderId] = useState(db.carpenterOrders[0]?.id || '');
  const [movDate, setMovDate] = useState(TODAY_ISO);
  const [movReason, setMovReason] = useState('');
  const [movOverride, setMovOverride] = useState(false);

  // Add Supplier Modal
  const [showAddSupplier, setShowAddSupplier] = useState(false);
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supCategory, setSupCategory] = useState('MDF Sheets & Boards');
  const [supTerms, setSupTerms] = useState('15 Days Credit');
  const [supOpening, setSupOpening] = useState('0');

  // Supplier Purchase Bill Modal
  const [showBillModal, setShowBillModal] = useState(false);
  const [billSupplierId, setBillSupplierId] = useState(carpSuppliers[0]?.id || '');
  const [billDate, setBillDate] = useState(TODAY_ISO);
  const [billMatId, setBillMatId] = useState(carpMaterials[0]?.id || '');
  const [billQty, setBillQty] = useState('10');
  const [billUnitCost, setBillUnitCost] = useState('4850');
  const [billDesc, setBillDesc] = useState('');
  const [billNotes, setBillNotes] = useState('');

  // Supplier Payment Modal
  const [paySupplierTarget, setPaySupplierTarget] = useState<SupplierRecord | null>(null);
  const [spAmount, setSpAmount] = useState('');
  const [spMethod, setSpMethod] = useState<CarpenterPaymentMethod>('Bank');
  const [spRefNo, setSpRefNo] = useState('');
  const [spDate, setSpDate] = useState(TODAY_ISO);
  const [spBillId, setSpBillId] = useState('');
  const [spNotes, setSpNotes] = useState('');

  const lowStockMats = useMemo(
    () => carpMaterials.filter((m) => m.stockQty <= m.reorderLevel),
    [carpMaterials]
  );

  const selectedMovMat = carpMaterials.find((m) => m.id === (movMatId || carpMaterials[0]?.id));
  const requestedDelta =
    movType === 'Purchase' || movType === 'Return'
      ? Math.abs(Number(movQty) || 0)
      : -Math.abs(Number(movQty) || 0);
  const projectedQty = selectedMovMat ? selectedMovMat.stockQty + requestedDelta : 0;
  const canOverrideNegative = role === 'owner' || role === 'manager';
  const canPaySupplier = ['owner', 'manager', 'accountant'].includes(role);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="crystal-card inline-flex items-center rounded-xl p-1 gap-1">
          <button
            type="button"
            onClick={() => setSubTab('stock')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
              subTab === 'stock'
                ? 'bg-[#5E72E4] text-white'
                : 'text-slate-700 dark:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800/70'
            }`}
          >
            MDF Sheets, Wood &amp; Stock Ledger ({carpMaterials.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('suppliers')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
              subTab === 'suppliers'
                ? 'bg-[#5E72E4] text-white'
                : 'text-slate-700 dark:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800/70'
            }`}
          >
            CNC Suppliers, Bills &amp; Payables ({carpSuppliers.length})
          </button>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            {subTab === 'stock' ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setActionError('');
                    setMovMatId(carpMaterials[0]?.id || '');
                    setMovOverride(false);
                    setShowMovementModal(true);
                  }}
                  className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#059669] hover:bg-emerald-700 px-3 py-2 text-xs font-bold text-white"
                >
                  <ArrowDownUp className="h-3.5 w-3.5" />
                  Record Stock Movement
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionError('');
                    setShowAddMat(true);
                  }}
                  className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] px-3 py-2 text-xs font-bold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  + Add CNC Material
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setActionError('');
                    setBillSupplierId(carpSuppliers[0]?.id || '');
                    setBillMatId(carpMaterials[0]?.id || '');
                    setShowBillModal(true);
                  }}
                  className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#059669] hover:bg-emerald-700 px-3 py-2 text-xs font-bold text-white"
                >
                  <FileText className="h-3.5 w-3.5" />
                  + Record Purchase Bill
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionError('');
                    setShowAddSupplier(true);
                  }}
                  className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] px-3 py-2 text-xs font-bold text-white"
                >
                  <Truck className="h-3.5 w-3.5" />
                  + Add CNC Supplier
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {actionError && (
        <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50/90 dark:bg-red-950/40 px-3 py-2 text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* SUBTAB 1: STOCK & MOVEMENTS */}
      {subTab === 'stock' && (
        <div className="space-y-4">
          {lowStockMats.length > 0 && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 p-3 flex flex-wrap items-center gap-2 text-xs">
              <AlertTriangle className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span className="font-bold text-amber-900 dark:text-amber-200">
                Low Stock Alert ({lowStockMats.length}):
              </span>
              {lowStockMats.map((m) => (
                <span key={m.id} className="rounded bg-white/80 dark:bg-slate-900 px-2 py-0.5 font-mono font-bold text-amber-800 dark:text-amber-300">
                  {m.name} ({m.stockQty} / {m.reorderLevel} {m.unit})
                </span>
              ))}
            </div>
          )}

          <div className="crystal-card overflow-x-auto rounded-xl">
            <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Package className="h-4 w-4 text-[#5E72E4] dark:text-[#8294F2]" />
              Q&amp;A CNC Raw Materials, MDF Sheets &amp; Router Bits
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 font-bold">
                <tr>
                  <th className="px-4 py-2.5 font-bold">SKU &amp; Material</th>
                  <th className="px-4 py-2.5 font-bold">Category &amp; Specs</th>
                  <th className="px-4 py-2.5 font-bold">Primary Supplier</th>
                  <th className="px-4 py-2.5 font-bold text-right">Stock Qty</th>
                  <th className="px-4 py-2.5 font-bold text-right">Reorder At</th>
                  <th className="px-4 py-2.5 font-bold text-right">Unit Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
                {carpMaterials.map((m) => {
                  const low = m.stockQty <= m.reorderLevel;
                  const specs = m.materialSpecs;
                  return (
                    <tr key={m.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-2.5">
                        <span className="font-mono font-bold text-[#5E72E4] dark:text-[#8294F2]">{m.sku}</span>
                        <span className="block font-bold text-slate-900 dark:text-white">{m.name}</span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-bold">{m.category || 'Material'}</span>
                        {specs && (
                          <span className="block text-[11px] text-slate-500">
                            {[
                              specs.thicknessMm ? `${specs.thicknessMm}mm` : '',
                              specs.sheetSize || '',
                              specs.boardType || '',
                              specs.bitSize || '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">{m.supplierName}</td>
                      <td className={`px-4 py-2.5 text-right font-mono font-bold ${low ? 'text-red-600' : 'text-[#059669]'}`}>
                        {m.stockQty} {m.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-500">
                        {m.reorderLevel} {m.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatPKR(m.unitCost)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="crystal-card overflow-x-auto rounded-xl">
            <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ArrowDownUp className="h-4 w-4 text-[#059669]" />
              Stock Movement Ledger ({carpMovements.length})
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 font-bold">
                <tr>
                  <th className="px-4 py-2.5 font-bold">Ref # &amp; Date</th>
                  <th className="px-4 py-2.5 font-bold">Material</th>
                  <th className="px-4 py-2.5 font-bold">Type &amp; Ref Order/Bill</th>
                  <th className="px-4 py-2.5 font-bold text-right">Qty Delta</th>
                  <th className="px-4 py-2.5 font-bold text-right">Balance</th>
                  <th className="px-4 py-2.5 font-bold">Reason &amp; Operator</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
                {carpMovements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-4 text-center text-slate-500">
                      No stock movements recorded yet.
                    </td>
                  </tr>
                ) : (
                  carpMovements.map((mv) => (
                    <tr key={mv.id}>
                      <td className="px-4 py-2.5">
                        <span className="font-mono font-bold text-[#5E72E4] dark:text-[#8294F2]">{mv.movementNo}</span>
                        <span className="block text-[11px] text-slate-500">
                          {formatDateLocalized(mv.date, hijri)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-bold">{mv.itemName}</td>
                      <td className="px-4 py-2.5">
                        <span className="font-bold">{mv.movementType}</span>
                        <span className="block text-[11px] text-slate-500 font-mono">
                          {mv.orderNo || mv.supplierName || 'Workshop'}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono font-bold ${
                          mv.qtyDelta >= 0 ? 'text-[#059669]' : 'text-red-600'
                        }`}
                      >
                        {mv.qtyDelta >= 0 ? `+${mv.qtyDelta}` : mv.qtyDelta} {mv.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {mv.previousQty} → <span className="font-bold">{mv.newQty}</span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                        {mv.reason} · <span className="font-bold">{mv.performedBy}</span>
                        {mv.authorizedOverride && (
                          <span className="ml-1 text-[10px] font-bold text-amber-700">[Negative Override]</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 2: SUPPLIERS, BILLS & PAYABLES */}
      {subTab === 'suppliers' && (
        <div className="space-y-4">
          <div className="crystal-card overflow-x-auto rounded-xl">
            <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Truck className="h-4 w-4 text-[#5E72E4] dark:text-[#8294F2]" />
              Q&amp;A CNC Suppliers Directory &amp; Payables
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 font-bold">
                <tr>
                  <th className="px-4 py-2.5 font-bold">Supplier Name</th>
                  <th className="px-4 py-2.5 font-bold">Category &amp; Terms</th>
                  <th className="px-4 py-2.5 font-bold">Phone</th>
                  <th className="px-4 py-2.5 font-bold text-right">Payable Balance</th>
                  <th className="px-4 py-2.5 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
                {carpSuppliers.map((sup) => (
                  <tr key={sup.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-2.5">
                      <span className="font-bold text-slate-900 dark:text-white">{sup.name}</span>
                      <span className="block text-[11px] text-slate-500">{sup.contactPerson}</span>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="font-bold">{sup.category}</span>
                      <span className="block text-[11px] text-slate-500">{sup.paymentTerms}</span>
                    </td>
                    <td className="px-4 py-2.5 font-mono">{sup.phone}</td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono font-bold ${
                        sup.payableBalance > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-[#059669]'
                      }`}
                    >
                      {formatPKR(sup.payableBalance)}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1.5">
                      {canPaySupplier && sup.payableBalance > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPaySupplierTarget(sup);
                            setSpAmount(String(sup.payableBalance));
                            setSpBillId('');
                            setSpRefNo('');
                            setSpNotes('');
                          }}
                          className="crystal-btn inline-flex items-center gap-1 rounded-md bg-[#059669] hover:bg-emerald-700 px-2.5 py-1 text-xs font-bold text-white"
                        >
                          Pay Supplier
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenSupplierStatement(sup.id)}
                        className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Printer className="h-3 w-3 text-[#5E72E4] dark:text-[#8294F2]" />
                        Statement
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="crystal-card overflow-x-auto rounded-xl">
            <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#059669]" />
              Supplier Purchase Bills ({carpBills.length})
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 font-bold">
                <tr>
                  <th className="px-4 py-2.5 font-bold">Bill # &amp; Date</th>
                  <th className="px-4 py-2.5 font-bold">Supplier</th>
                  <th className="px-4 py-2.5 font-bold">Received Items (Stock Updated)</th>
                  <th className="px-4 py-2.5 font-bold text-right">Total Bill</th>
                  <th className="px-4 py-2.5 font-bold text-right">Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
                {carpBills.map((bl) => (
                  <tr key={bl.id}>
                    <td className="px-4 py-2.5">
                      <span className="font-mono font-bold text-[#5E72E4] dark:text-[#8294F2]">{bl.billNo}</span>
                      <span className="block text-[11px] text-slate-500">
                        {formatDateLocalized(bl.date, hijri)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-bold">{bl.supplierName}</td>
                    <td className="px-4 py-2.5">
                      {bl.items.map((it) => `${it.description} × ${it.qty} ${it.unit}`).join(', ')}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold">
                      {formatPKR(bl.totalAmount)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-[#059669]">
                      {formatPKR(bl.paidAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Record Stock Movement */}
      {showMovementModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Record Q&amp;A CNC Stock Movement
            </h3>
            <form
              className="mt-4 space-y-3 text-xs"
              onSubmit={async (e) => {
                e.preventDefault();
                setActionError('');
                setBusy(true);
                try {
                  await onRecordStockMovement({
                    itemKind: 'Raw Material',
                    itemId: movMatId || carpMaterials[0]?.id || '',
                    movementType: movType,
                    qty: Number(movQty) || 0,
                    orderId: movType === 'Order Usage' && movOrderId ? movOrderId : undefined,
                    reason: movReason.trim() || undefined,
                    authorizedOverride: canOverrideNegative ? movOverride : false,
                    date: movDate,
                  });
                  setShowMovementModal(false);
                  setMovReason('');
                  setMovOverride(false);
                } catch (err) {
                  setActionError((err as Error).message || 'Stock movement failed.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <div>
                <label className="block font-bold mb-1">Material / MDF Sheet / Bit</label>
                <select
                  value={movMatId || carpMaterials[0]?.id || ''}
                  onChange={(e) => setMovMatId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-bold"
                >
                  {carpMaterials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.stockQty} {m.unit} avail)
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">Movement Type</label>
                  <select
                    value={movType}
                    onChange={(e) => setMovType(e.target.value as StockMovementType)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-bold"
                  >
                    <option value="Order Usage">Order Usage (-)</option>
                    <option value="Wastage">Wastage (-)</option>
                    <option value="Return">Return (+)</option>
                    <option value="Purchase">Purchase Restock (+)</option>
                    <option value="Adjustment">Adjustment (+/-)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Quantity ({selectedMovMat?.unit || 'Units'})</label>
                  <input
                    type="number"
                    min={movType === 'Adjustment' ? undefined : 1}
                    required
                    value={movQty}
                    onChange={(e) => setMovQty(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              {movType === 'Order Usage' && (
                <div>
                  <label className="block font-bold mb-1">Allocate to Order (Optional)</label>
                  <select
                    value={movOrderId}
                    onChange={(e) => setMovOrderId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  >
                    <option value="">General Workshop Usage</option>
                    {db.carpenterOrders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.orderNo} — {o.customerName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">Date</label>
                  <input
                    type="date"
                    value={movDate}
                    onChange={(e) => setMovDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Reason / Notes</label>
                  <input
                    type="text"
                    required={projectedQty < 0}
                    placeholder="Reason for usage or adjustment"
                    value={movReason}
                    onChange={(e) => setMovReason(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              {projectedQty < 0 && (
                <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50/90 dark:bg-amber-950/40 p-2.5 space-y-1.5">
                  <p className="font-bold text-amber-800 dark:text-amber-300">
                    Warning: Projected stock is negative ({projectedQty} {selectedMovMat?.unit}).
                  </p>
                  {canOverrideNegative ? (
                    <label className="flex items-center gap-2 font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={movOverride}
                        onChange={(e) => setMovOverride(e.target.checked)}
                      />
                      Owner/Manager Authorize Negative Stock Override (reason required)
                    </label>
                  ) : (
                    <p className="text-[11px] text-red-700 dark:text-red-300 font-bold">
                      Negative stock override requires Owner or Manager authorization.
                    </p>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMovementModal(false)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#059669] text-white font-bold"
                >
                  {busy ? 'Posting...' : 'Post Stock Movement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add CNC Material */}
      {showAddMat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Add CNC Raw Material / MDF Sheet / Bit
            </h3>
            <form
              className="mt-4 space-y-3 text-xs"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await onAddRawMaterial({
                    businessUnitId: 'unit-carp',
                    sku: matSku,
                    name: matName,
                    category: matCat,
                    materialSpecs: {
                      thicknessMm: Number(matThick) || undefined,
                      sheetSize: matSheetSize.trim() || undefined,
                      boardType: matBoardType.trim() || undefined,
                      bitSize: matBitSize.trim() || undefined,
                    },
                    unit: matUnit,
                    stockQty: Number(matQty) || 0,
                    reorderLevel: Number(matReorder) || 10,
                    unitCost: Number(matCost) || 0,
                    supplierName: matSupplier,
                  });
                  setShowAddMat(false);
                  setMatName('');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="SKU (e.g. MDF-CNC-16)"
                  value={matSku}
                  onChange={(e) => setMatSku(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                />
                <select
                  value={matCat}
                  onChange={(e) => setMatCat(e.target.value as RawMaterial['category'])}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-bold"
                >
                  <option value="MDF Sheet">MDF Sheet</option>
                  <option value="Wood">Wood / Timber</option>
                  <option value="Tool / Bit">CNC Tool / Bit</option>
                  <option value="Consumable">Glue / Polish / Consumable</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <input
                required
                placeholder="Material Name (e.g. 18mm High Density MDF 4x8 ft)"
                value={matName}
                onChange={(e) => setMatName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  placeholder="Thickness mm"
                  value={matThick}
                  onChange={(e) => setMatThick(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                />
                <input
                  type="text"
                  placeholder="Sheet Size"
                  value={matSheetSize}
                  onChange={(e) => setMatSheetSize(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Bit Size / Grade"
                  value={matBitSize}
                  onChange={(e) => setMatBitSize(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                />
              </div>
              <input
                type="text"
                placeholder="Board Type / Grade (e.g. ZRK HD / Solid Ash)"
                value={matBoardType}
                onChange={(e) => setMatBoardType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-4 gap-2">
                <input
                  required
                  placeholder="Unit"
                  value={matUnit}
                  onChange={(e) => setMatUnit(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Stock Qty"
                  value={matQty}
                  onChange={(e) => setMatQty(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Reorder"
                  value={matReorder}
                  onChange={(e) => setMatReorder(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Cost PKR"
                  value={matCost}
                  onChange={(e) => setMatCost(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                />
              </div>
              <input
                type="text"
                placeholder="Primary Supplier Name"
                value={matSupplier}
                onChange={(e) => setMatSupplier(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddMat(false)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] text-white font-bold">
                  {busy ? 'Saving...' : 'Save Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Supplier */}
      {showAddSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Add Q&amp;A CNC Supplier
            </h3>
            <form
              className="mt-4 space-y-3 text-xs"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await onAddSupplier({
                    businessUnitId: 'unit-carp',
                    name: supName,
                    contactPerson: supContact || supName,
                    phone: supPhone,
                    category: supCategory,
                    paymentTerms: supTerms,
                    payableBalance: Number(supOpening) || 0,
                  });
                  setShowAddSupplier(false);
                  setSupName('');
                  setSupPhone('');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <input
                required
                placeholder="Supplier Business Name *"
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="Contact Person"
                  value={supContact}
                  onChange={(e) => setSupContact(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
                <input
                  required
                  placeholder="Phone *"
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="Supply Category"
                  value={supCategory}
                  onChange={(e) => setSupCategory(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Opening Payable"
                  value={supOpening}
                  onChange={(e) => setSupOpening(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                />
              </div>
              <input
                placeholder="Payment Terms"
                value={supTerms}
                onChange={(e) => setSupTerms(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddSupplier(false)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] text-white font-bold">
                  Save Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Record Supplier Purchase Bill */}
      {showBillModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Record Supplier Purchase Bill (Receives Stock)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Increases supplier payable and adds received quantity directly into Q&amp;A CNC stock without double-counting OpEx.
            </p>
            <form
              className="mt-4 space-y-3 text-xs"
              onSubmit={async (e) => {
                e.preventDefault();
                const mat = carpMaterials.find((m) => m.id === (billMatId || carpMaterials[0]?.id));
                setBusy(true);
                setActionError('');
                try {
                  await onRecordSupplierBill({
                    supplierId: billSupplierId || carpSuppliers[0]?.id || '',
                    date: billDate,
                    notes: billNotes.trim() || undefined,
                    items: [
                      {
                        itemKind: 'Raw Material',
                        itemId: mat?.id,
                        description: billDesc.trim() || mat?.name || 'MDF Sheet Supply',
                        qty: Number(billQty) || 1,
                        unit: mat?.unit || 'Sheets',
                        unitCost: Number(billUnitCost) || mat?.unitCost || 0,
                      },
                    ],
                  });
                  setShowBillModal(false);
                  setBillDesc('');
                  setBillNotes('');
                } catch (err) {
                  setActionError((err as Error).message || 'Could not record purchase bill.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <div>
                <label className="block font-bold mb-1">Supplier *</label>
                <select
                  required
                  value={billSupplierId || carpSuppliers[0]?.id || ''}
                  onChange={(e) => setBillSupplierId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-bold"
                >
                  {carpSuppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Stock Material to Receive</label>
                <select
                  value={billMatId || carpMaterials[0]?.id || ''}
                  onChange={(e) => {
                    const id = e.target.value;
                    setBillMatId(id);
                    const found = carpMaterials.find((m) => m.id === id);
                    if (found) setBillUnitCost(String(found.unitCost));
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-bold"
                >
                  {carpMaterials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.unit})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold mb-1">Qty</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={billQty}
                    onChange={(e) => setBillQty(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Unit Cost (PKR)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={billUnitCost}
                    onChange={(e) => setBillUnitCost(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Bill Date</label>
                  <input
                    type="date"
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <input
                type="text"
                placeholder="Notes / Supplier Invoice # (optional)"
                value={billNotes}
                onChange={(e) => setBillNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="rounded-lg bg-slate-50 dark:bg-slate-900 p-2.5 flex justify-between font-bold">
                <span>Bill Total:</span>
                <span className="font-mono text-[#5E72E4] dark:text-[#8294F2]">
                  {formatPKR((Number(billQty) || 0) * (Number(billUnitCost) || 0))}
                </span>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBillModal(false)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="crystal-btn px-4 py-2 rounded-lg bg-[#059669] text-white font-bold">
                  {busy ? 'Recording...' : 'Record Bill & Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Pay Supplier */}
      {paySupplierTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="crystal-card w-full max-w-sm rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Pay Supplier — {paySupplierTarget.name}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Payable Balance: {formatPKR(paySupplierTarget.payableBalance)}
            </p>
            <form
              className="mt-4 space-y-3 text-xs"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setActionError('');
                try {
                  await onRecordSupplierPayment({
                    supplierId: paySupplierTarget.id,
                    billId: spBillId || undefined,
                    date: spDate,
                    amount: Number(spAmount) || 0,
                    method: spMethod,
                    referenceNo: spRefNo.trim() || undefined,
                    notes: spNotes.trim() || undefined,
                  });
                  setPaySupplierTarget(null);
                } catch (err) {
                  setActionError((err as Error).message || 'Supplier payment failed.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <input
                type="number"
                min={1}
                required
                placeholder="Payment Amount (PKR)"
                value={spAmount}
                onChange={(e) => setSpAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={spMethod}
                  onChange={(e) => setSpMethod(e.target.value as CarpenterPaymentMethod)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-bold"
                >
                  {CNC_PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={spDate}
                  onChange={(e) => setSpDate(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                />
              </div>
              <input
                type="text"
                placeholder="Transaction / Cheque Ref # (optional)"
                value={spRefNo}
                onChange={(e) => setSpRefNo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Notes"
                value={spNotes}
                onChange={(e) => setSpNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaySupplierTarget(null)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="crystal-btn px-4 py-2 rounded-lg bg-[#059669] text-white font-bold">
                  {busy ? 'Posting...' : 'Post Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
