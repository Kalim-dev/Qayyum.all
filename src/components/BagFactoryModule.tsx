import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Layers,
  PackagePlus,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  BagLayoutBlueprint,
  BagOrder,
  BagStage,
  GroupDatabase,
  UserRole,
} from '../types/erp';
import {
  findCustomerBlueprints,
  formatDateLocalized,
  formatPKR,
} from '../utils/finance';
import { BagBlueprintPreview } from './BagBlueprintPreview';

interface BagFactoryModuleProps {
  db: GroupDatabase;
  hijri: boolean;
  role: UserRole;
  onCreateOrder: (payload: {
    customerName: string;
    customerPhone: string;
    bagType: string;
    sizeSpec: string;
    gsm: number;
    quantity: number;
    ratePerUnit: number;
    advancePaid: number;
    blueprintId?: string;
    forceNewBlueprint?: boolean;
    blueprint?: {
      widthIn: number;
      heightIn: number;
      gussetIn: number;
      baseColor: string;
      inkColor: string;
      handleType: BagLayoutBlueprint['handleType'];
      printText: string;
      printPlacement: BagLayoutBlueprint['printPlacement'];
      sidesPrinted: BagLayoutBlueprint['sidesPrinted'];
      plateNo: string;
      designNotes: string;
    };
  }) => Promise<void>;
  onUpdateOrder: (orderId: string, payload: { status?: BagOrder['status']; addPayment?: number }) => Promise<void>;
  onUpdateJobStage: (jobId: string, stage: BagStage, actualQty?: number, wastageQty?: number) => Promise<void>;
  onRestockMaterial: (materialId: string, addQty: number) => Promise<void>;
  onAddRawMaterial: (payload: {
    businessUnitId: string;
    sku: string;
    name: string;
    unit: string;
    stockQty: number;
    reorderLevel: number;
    unitCost: number;
    supplierName: string;
  }) => Promise<void>;
  onAddInventoryItem: (payload: {
    businessUnitId: string;
    sku: string;
    name: string;
    category: string;
    unit: string;
    stockQty: number;
    reorderLevel: number;
    unitCost: number;
    salePrice: number;
  }) => Promise<void>;
  onAdjustInventory: (itemId: string, delta: number) => Promise<void>;
  onCreatePurchaseOrder: (payload: {
    supplierId: string;
    itemType: 'Raw Material' | 'Inventory';
    itemId: string;
    qty: number;
    unitCost: number;
  }) => Promise<void>;
  onReceivePurchaseOrder: (poId: string) => Promise<void>;
}

const BAG_STAGES: BagStage[] = ['Cutting', 'Printing', 'Stitching', 'Handle Fitting', 'Packing'];

export const BagFactoryModule: React.FC<BagFactoryModuleProps> = ({
  db,
  hijri,
  role,
  onCreateOrder,
  onUpdateOrder,
  onUpdateJobStage,
  onRestockMaterial,
  onAddRawMaterial,
  onAddInventoryItem,
  onAdjustInventory,
  onCreatePurchaseOrder,
  onReceivePurchaseOrder,
}) => {
  const [tab, setTab] = useState<'orders' | 'blueprints' | 'jobs' | 'materials' | 'inventory'>('orders');
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showRawMatModal, setShowRawMatModal] = useState(false);
  const [showInvModal, setShowInvModal] = useState(false);
  const [showPoModal, setShowPoModal] = useState(false);

  const [poSupplierId, setPoSupplierId] = useState(db.suppliers[0]?.id || '');
  const [poItemType, setPoItemType] = useState<'Raw Material' | 'Inventory'>('Raw Material');
  const [poItemId, setPoItemId] = useState(
    db.rawMaterials.find((m) => m.businessUnitId === 'unit-bag')?.id || db.rawMaterials[0]?.id || ''
  );
  const [poQty, setPoQty] = useState('500');
  const [poUnitCost, setPoUnitCost] = useState('680');

  const [invoiceOrder, setInvoiceOrder] = useState<BagOrder | null>(null);
  const [specBlueprint, setSpecBlueprint] = useState<BagLayoutBlueprint | null>(null);
  const [payOrderTarget, setPayOrderTarget] = useState<BagOrder | null>(null);
  const [payOrderAmt, setPayOrderAmt] = useState('');

  // Order + Blueprint Designer state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [bagType, setBagType] = useState<BagLayoutBlueprint['bagType']>('Non-Woven');
  const [gsm, setGsm] = useState('80');
  const [quantity, setQuantity] = useState('10000');
  const [ratePerUnit, setRatePerUnit] = useState('40');
  const [advancePaid, setAdvancePaid] = useState('150000');

  const [selectedBlueprintId, setSelectedBlueprintId] = useState<string>('');
  const [forceNewBlueprint, setForceNewBlueprint] = useState(false);

  // Blueprint fields for 1st-time / new layout variant
  const [bpWidth, setBpWidth] = useState('14');
  const [bpHeight, setBpHeight] = useState('18');
  const [bpGusset, setBpGusset] = useState('4');
  const [bpHandle, setBpHandle] = useState<BagLayoutBlueprint['handleType']>('Loop');
  const [bpBaseColor, setBpBaseColor] = useState('#14532d');
  const [bpInkColor, setBpInkColor] = useState('#ffffff');
  const [bpPrintText, setBpPrintText] = useState('');
  const [bpPlacement, setBpPlacement] = useState<BagLayoutBlueprint['printPlacement']>('Center');
  const [bpSides, setBpSides] = useState<BagLayoutBlueprint['sidesPrinted']>('Double Side');
  const [bpPlateNo, setBpPlateNo] = useState('');
  const [bpNotes, setBpNotes] = useState('');

  // Raw Material creation state
  const [rmSku, setRmSku] = useState('');
  const [rmName, setRmName] = useState('');
  const [rmUnit, setRmUnit] = useState('Kg');
  const [rmQty, setRmQty] = useState('300');
  const [rmReorder, setRmReorder] = useState('150');
  const [rmCost, setRmCost] = useState('650');
  const [rmSupplier, setRmSupplier] = useState(db.suppliers[0]?.name || 'Faisalabad Polymers');

  // Finished Inventory creation state
  const [invSku, setInvSku] = useState('');
  const [invName, setInvName] = useState('');
  const [invCategory, setInvCategory] = useState('Finished Bags Stock');
  const [invUnit, setInvUnit] = useState('Pcs');
  const [invQty, setInvQty] = useState('2000');
  const [invReorder, setInvReorder] = useState('500');
  const [invCost, setInvCost] = useState('28');
  const [invSale, setInvSale] = useState('42');

  const canCreate = ['owner', 'manager', 'supervisor'].includes(role);
  const canRestock = ['owner', 'manager', 'supervisor', 'storekeeper'].includes(role);
  const bagMaterials = db.rawMaterials.filter((m) => m.businessUnitId === 'unit-bag');
  const bagInventory = (db.inventoryItems || []).filter((i) => i.businessUnitId === 'unit-bag');
  const bagBlueprints = db.bagBlueprints || [];
  const inventoryCategories = (db.settings?.categories || []).filter((c) => c.scope === 'Inventory');

  // Live first-time vs repeat customer blueprint lookup
  const matchedBlueprints = useMemo(
    () => findCustomerBlueprints(bagBlueprints, customerName, customerPhone),
    [bagBlueprints, customerName, customerPhone]
  );

  const isRepeatCustomer = matchedBlueprints.length > 0 && !forceNewBlueprint;
  const activeSavedBlueprint = isRepeatCustomer
    ? matchedBlueprints.find((b) => b.id === selectedBlueprintId) || matchedBlueprints[0]
    : null;

  const openNewOrderForBlueprint = (bp?: BagLayoutBlueprint) => {
    if (bp) {
      setCustomerName(bp.customerName);
      setCustomerPhone(bp.customerPhone);
      setSelectedBlueprintId(bp.id);
      setForceNewBlueprint(false);
      setBagType(bp.bagType);
      setGsm(String(bp.gsm));
    } else {
      setCustomerName('');
      setCustomerPhone('');
      setSelectedBlueprintId('');
      setForceNewBlueprint(false);
      setBagType('Non-Woven');
      setGsm('80');
      setBpWidth('14');
      setBpHeight('18');
      setBpGusset('4');
      setBpHandle('Loop');
      setBpBaseColor('#14532d');
      setBpInkColor('#ffffff');
      setBpPrintText('');
      setBpPlacement('Center');
      setBpSides('Double Side');
      setBpPlateNo('');
      setBpNotes('');
    }
    setShowOrderModal(true);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = Number(bpWidth) || 14;
    const h = Number(bpHeight) || 18;
    const g = Number(bpGusset) || 0;
    await onCreateOrder({
      customerName,
      customerPhone,
      bagType: activeSavedBlueprint ? activeSavedBlueprint.bagType : bagType,
      sizeSpec: activeSavedBlueprint
        ? `${activeSavedBlueprint.widthIn}x${activeSavedBlueprint.heightIn}${
            activeSavedBlueprint.gussetIn > 0 ? `x${activeSavedBlueprint.gussetIn}` : ''
          } in`
        : `${w}x${h}${g > 0 ? `x${g}` : ''} in`,
      gsm: Number(gsm) || activeSavedBlueprint?.gsm || 80,
      quantity: Number(quantity) || 1000,
      ratePerUnit: Number(ratePerUnit) || 35,
      advancePaid: Number(advancePaid) || 0,
      blueprintId: activeSavedBlueprint?.id,
      forceNewBlueprint,
      blueprint: activeSavedBlueprint
        ? undefined
        : {
            widthIn: w,
            heightIn: h,
            gussetIn: g,
            baseColor: bpBaseColor,
            inkColor: bpInkColor,
            handleType: bpHandle,
            printText: bpPrintText.trim() || customerName.trim().toUpperCase(),
            printPlacement: bpPlacement,
            sidesPrinted: bpSides,
            plateNo: bpPlateNo.trim() || `PLT-${String(bagBlueprints.length + 1).padStart(3, '0')}`,
            designNotes: bpNotes.trim() || 'First-time customer master layout blueprint.',
          },
    });
    setShowOrderModal(false);
    setCustomerName('');
    setCustomerPhone('');
    setSelectedBlueprintId('');
    setForceNewBlueprint(false);
  };

  return (
    <div className="space-y-5">
      <div className="crystal-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="inline-flex flex-wrap items-center rounded-xl bg-[#F8F9FA] dark:bg-[#0B173D] border border-[#E9ECEF] dark:border-white/10 p-1 gap-1">
          {(
            [
              ['orders', `Orders & Costing (${db.bagOrders.length})`],
              ['blueprints', `Layout Blueprints (${bagBlueprints.length})`],
              ['jobs', `Job Cards (${db.bagJobCards.length})`],
              ['materials', `Raw Material & PO (${bagMaterials.length})`],
              ['inventory', `Finished Inventory (${bagInventory.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap shrink-0 transition-all ${
                tab === key
                  ? 'crystal-btn bg-[#5E72E4] text-white shadow-xs'
                  : 'text-[#344767] dark:text-slate-200 hover:bg-white dark:hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => openNewOrderForBlueprint()}
            className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap shadow-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            New Bag Order
          </button>
        )}
      </div>

      {/* Tab 1: Orders & Costing */}
      {tab === 'orders' && (
        <div className="crystal-card overflow-x-auto rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="crystal-card-header text-slate-800 dark:text-slate-100 font-bold">
              <tr>
                <th className="px-4 py-3 font-bold">Order & Customer</th>
                <th className="px-4 py-3 font-bold">Layout Blueprint</th>
                <th className="px-4 py-3 font-bold">Bag Spec</th>
                <th className="px-4 py-3 font-bold text-right">Order Value / Paid</th>
                <th className="px-4 py-3 font-bold text-right">Est. Profit</th>
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3 font-bold text-right">Invoice & Payment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80 font-normal">
              {db.bagOrders.map((o) => {
                const profit = o.totalAmount - o.materialCost - o.laborOverheadCost;
                const due = Math.max(0, o.totalAmount - o.advancePaid);
                const linkedBp = bagBlueprints.find((b) => b.id === o.blueprintId);
                return (
                  <tr key={o.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                      {o.orderNo} · {o.customerName}
                      <span className="block text-[11px] font-normal text-slate-500">
                        Due {formatDateLocalized(o.deliveryDate, hijri)} · {o.customerPhone}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {linkedBp ? (
                        <button
                          type="button"
                          onClick={() => setSpecBlueprint(linkedBp)}
                          className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-200/80 dark:border-slate-700 bg-white/70 dark:bg-slate-900/70 px-2 py-1 text-[11px] font-mono font-bold hover:border-[#0d9488] whitespace-nowrap"
                        >
                          <Layers className="h-3 w-3 text-[#0d9488]" />
                          {linkedBp.blueprintCode}
                          <span className="text-[10px] font-sans font-normal text-slate-500">
                            · {o.isRepeatBlueprint ? 'Repeat' : '1st Order'}
                          </span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {o.bagType} · {o.sizeSpec} · {o.gsm} GSM
                      <span className="block text-[11px] text-slate-500">
                        {o.quantity.toLocaleString()} × {o.ratePerUnit} · {o.handleType}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                      {formatPKR(o.totalAmount)}
                      <span className="block text-[11px] font-normal text-[#059669] dark:text-emerald-400">
                        Paid: {formatPKR(o.advancePaid)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#059669] dark:text-emerald-400">
                      {formatPKR(profit)}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Order status for ${o.orderNo}`}
                        value={o.status}
                        disabled={!canCreate}
                        onChange={(e) =>
                          onUpdateOrder(o.id, { status: e.target.value as BagOrder['status'] })
                        }
                        className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-bold"
                      >
                        <option value="Quoted">Quoted</option>
                        <option value="In Production">In Production</option>
                        <option value="Ready">Ready</option>
                        <option value="Delivered">Delivered</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInvoiceOrder(o)}
                          className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <Printer className="h-3 w-3" />
                          Challan
                        </button>
                        {canCreate && due > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayOrderTarget(o);
                              setPayOrderAmt(String(due));
                            }}
                            className="crystal-btn inline-flex items-center gap-1 rounded-md bg-[#5E72E4] hover:bg-[#324CDD] px-2.5 py-1 text-xs text-white font-bold whitespace-nowrap"
                          >
                            <Receipt className="h-3 w-3" />
                            Collect
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 2: Master Customer Layout Blueprints Library */}
      {tab === 'blueprints' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {bagBlueprints.map((bp) => (
            <div
              key={bp.id}
              className="crystal-card crystal-hover rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-mono font-bold text-[#0d9488] dark:text-teal-400">
                      {bp.blueprintCode} · {bp.version}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {bp.customerName}
                    </h3>
                    <p className="text-[11px] font-normal text-slate-500">{bp.customerPhone}</p>
                  </div>
                  <span className="rounded-md bg-blue-50/80 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-mono font-bold text-[#5E72E4] dark:text-blue-300">
                    Used {bp.usageCount}x
                  </span>
                </div>

                <BagBlueprintPreview
                  widthIn={bp.widthIn}
                  heightIn={bp.heightIn}
                  gussetIn={bp.gussetIn}
                  baseColor={bp.baseColor}
                  inkColor={bp.inkColor}
                  handleType={bp.handleType}
                  printText={bp.printText}
                  printPlacement={bp.printPlacement}
                  sidesPrinted={bp.sidesPrinted}
                  blueprintCode={bp.blueprintCode}
                  plateNo={bp.plateNo}
                  bagType={bp.bagType}
                  gsm={bp.gsm}
                  compact
                />

                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  {bp.bagType} · {bp.gsm} GSM · {bp.handleType} · Plate <span className="font-mono">{bp.plateNo}</span>
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSpecBlueprint(bp)}
                  className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Printer className="h-3 w-3" />
                  Print Spec
                </button>
                {canCreate && (
                  <button
                    type="button"
                    onClick={() => openNewOrderForBlueprint(bp)}
                    className="crystal-btn inline-flex items-center gap-1 rounded-md bg-[#059669] px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Repeat Order
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 3: Production Job Cards */}
      {tab === 'jobs' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {db.bagJobCards.map((job) => {
            const pct = Math.min(100, Math.round((job.actualQty / Math.max(1, job.plannedQty)) * 100));
            return (
              <div
                key={job.id}
                className="crystal-card crystal-hover rounded-xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-mono text-slate-500">
                      {job.jobNo} · {job.shiftLeader}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {job.customerName}
                    </h3>
                  </div>
                  {job.delayed && (
                    <span className="text-xs font-bold text-red-600 dark:text-red-400">Delayed</span>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                  <span>
                    Output: {job.actualQty.toLocaleString()} / {job.plannedQty.toLocaleString()} ({pct}%)
                  </span>
                  <span className="text-amber-700 dark:text-amber-400">Wastage: {job.wastageQty} pcs</span>
                </div>

                <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-[#0d9488]" style={{ width: `${pct}%` }} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateJobStage(
                          job.id,
                          job.stage,
                          Math.min(job.plannedQty, job.actualQty + 1000),
                          job.wastageQty + 15
                        )
                      }
                      className="crystal-btn rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      +1,000 Output Log
                    </button>
                  )}
                  <select
                    aria-label={`Stage for ${job.jobNo}`}
                    value={job.stage}
                    disabled={!canCreate}
                    onChange={(e) => onUpdateJobStage(job.id, e.target.value as BagStage)}
                    className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-bold"
                  >
                    {BAG_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 4: Raw Material, BOM & Purchase Orders (GRN) */}
      {tab === 'materials' && (
        <div className="space-y-5">
          {canRestock && (
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPoModal(true)}
                className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] px-3.5 py-1.5 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Raise Purchase Order
              </button>
              <button
                type="button"
                onClick={() => setShowRawMatModal(true)}
                className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900 px-3 py-1.5 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Raw Material SKU
              </button>
            </div>
          )}
          <div className="crystal-card overflow-x-auto rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="crystal-card-header text-slate-800 dark:text-slate-100 font-bold">
                <tr>
                  <th className="px-4 py-3 font-bold">SKU & Raw Material</th>
                  <th className="px-4 py-3 font-bold">Supplier</th>
                  <th className="px-4 py-3 font-bold text-right">Stock on Hand</th>
                  <th className="px-4 py-3 font-bold text-right">Reorder Level</th>
                  <th className="px-4 py-3 font-bold">Stock Status</th>
                  <th className="px-4 py-3 font-bold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
                {bagMaterials.map((mat) => {
                  const isLow = mat.stockQty <= mat.reorderLevel;
                  return (
                    <tr key={mat.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                        {mat.name}
                        <span className="block text-[11px] font-mono font-normal text-slate-500">{mat.sku}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{mat.supplierName}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold">
                        {mat.stockQty} {mat.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500">
                        {mat.reorderLevel} {mat.unit}
                      </td>
                      <td
                        className={`px-4 py-3 font-bold ${
                          isLow ? 'text-red-600 dark:text-red-400' : 'text-[#059669] dark:text-emerald-400'
                        }`}
                      >
                        {isLow ? 'Low Stock — Reorder' : 'Healthy'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canRestock && (
                          <button
                            type="button"
                            onClick={() => onRestockMaterial(mat.id, 250)}
                            className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                          >
                            <PackagePlus className="h-3.5 w-3.5" />
                            +250 {mat.unit}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Purchase Orders & Goods Received Notes (GRN) */}
          <div className="crystal-card overflow-hidden rounded-xl">
            <div className="crystal-card-header px-5 py-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Purchase Orders &amp; Goods Received Notes (GRN)
                </h3>
                <p className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  Receiving a PO assigns an official GRN, increments warehouse stock, and posts supplier payable to the ledger.
                </p>
              </div>
              <span className="text-xs font-mono font-bold text-[#5E72E4] dark:text-blue-400">
                {(db.purchaseOrders || []).length} POs
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 text-slate-700 dark:text-slate-200 font-bold">
                  <tr>
                    <th className="px-4 py-2.5 font-bold">PO # &amp; Date</th>
                    <th className="px-4 py-2.5 font-bold">Supplier</th>
                    <th className="px-4 py-2.5 font-bold">Item &amp; Type</th>
                    <th className="px-4 py-2.5 font-bold text-right">Qty</th>
                    <th className="px-4 py-2.5 font-bold text-right">Total Value</th>
                    <th className="px-4 py-2.5 font-bold">GRN / Status</th>
                    <th className="px-4 py-2.5 font-bold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
                  {(db.purchaseOrders || []).map((po) => (
                    <tr key={po.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white">
                        {po.poNo}
                        <span className="block text-[11px] font-sans font-normal text-slate-500">
                          {formatDateLocalized(po.createdAt.slice(0, 10), hijri)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{po.supplierName}</td>
                      <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                        {po.itemName}
                        <span className="block text-[11px] font-normal text-slate-500">{po.itemType}</span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold">
                        {po.qty.toLocaleString()}{' '}
                        {db.rawMaterials.find((r) => r.id === po.itemId)?.unit ||
                          db.inventoryItems.find((i) => i.id === po.itemId)?.unit ||
                          'units'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold">
                        {formatPKR(po.totalAmount)}
                      </td>
                      <td className="px-4 py-3 font-bold">
                        {po.status === 'Received' ? (
                          <span className="text-[#059669] dark:text-emerald-400">
                            Received · <span className="font-mono">{po.grnNo}</span>
                          </span>
                        ) : (
                          <span className="text-amber-700 dark:text-amber-400">{po.status}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canRestock && po.status === 'Ordered' ? (
                          <button
                            type="button"
                            onClick={() => onReceivePurchaseOrder(po.id)}
                            className="crystal-btn inline-flex items-center gap-1 rounded-md bg-[#0d9488] hover:bg-teal-700 px-3 py-1 text-xs font-bold text-white whitespace-nowrap"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Receive GRN
                          </button>
                        ) : (
                          <span className="text-[11px] font-mono text-slate-400">
                            {po.receivedAt ? formatDateLocalized(po.receivedAt.slice(0, 10), hijri) : '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {(db.purchaseOrders || []).length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-xs text-slate-500">
                        No purchase orders created yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Finished Bags Inventory */}
      {tab === 'inventory' && (
        <div className="space-y-3">
          {canRestock && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowInvModal(true)}
                className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#059669] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Inventory Item
              </button>
            </div>
          )}
          <div className="crystal-card overflow-x-auto rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="crystal-card-header text-slate-800 dark:text-slate-100 font-bold">
                <tr>
                  <th className="px-4 py-3 font-bold">SKU & Item</th>
                  <th className="px-4 py-3 font-bold">Category</th>
                  <th className="px-4 py-3 font-bold text-right">Stock Qty</th>
                  <th className="px-4 py-3 font-bold text-right">Cost / Sale Rate</th>
                  <th className="px-4 py-3 font-bold text-right">Adjust Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
                {bagInventory.map((item) => (
                  <tr key={item.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                      {item.name}
                      <span className="block text-[11px] font-mono font-normal text-slate-500">{item.sku}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{item.category}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold">
                      {item.stockQty.toLocaleString()} {item.unit}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-500">
                      {formatPKR(item.unitCost)} / {formatPKR(item.salePrice)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      {canRestock && (
                        <>
                          <button
                            type="button"
                            onClick={() => onAdjustInventory(item.id, 500)}
                            className="crystal-btn rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            +500
                          </button>
                          <button
                            type="button"
                            onClick={() => onAdjustInventory(item.id, -100)}
                            className="crystal-btn rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            -100
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Bag Order + First-Time vs Repeat Customer Layout Blueprint Modal */}
      {showOrderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="crystal-card w-full max-w-3xl rounded-xl p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  New Shopping Bag Order & Layout Blueprint
                </h3>
                <p className="text-[11px] text-slate-500">
                  1st-time customers get a custom layout blueprint designed & saved; repeat orders automatically reuse their blueprint.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close bag order modal"
                onClick={() => setShowOrderModal(false)}
                className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitOrder} className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left 7 columns: Customer Lookup & Order Inputs */}
              <div className="lg:col-span-7 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="bag-cust" className="block text-xs font-bold mb-1">
                      Customer / Brand Name
                    </label>
                    <input
                      id="bag-cust"
                      type="text"
                      list="bag-existing-customers"
                      required
                      value={customerName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomerName(val);
                        const match = findCustomerBlueprints(bagBlueprints, val, '');
                        if (match.length > 0 && !customerPhone) {
                          setCustomerPhone(match[0].customerPhone);
                        }
                      }}
                      placeholder="Type new or existing brand..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                    />
                    <datalist id="bag-existing-customers">
                      {Array.from(
                        new Set([
                          ...bagBlueprints.map((b) => b.customerName),
                          ...(db.customers || [])
                            .filter((c) => c.businessUnitId === 'unit-bag')
                            .map((c) => c.name),
                        ])
                      ).map((name) => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label htmlFor="bag-phone" className="block text-xs font-bold mb-1">
                      Phone
                    </label>
                    <input
                      id="bag-phone"
                      type="text"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+92-300-..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                {/* Blueprint Detection Status Banner */}
                {customerName.trim().length >= 2 && (
                  isRepeatCustomer && activeSavedBlueprint ? (
                    <div className="rounded-lg border border-emerald-600/30 bg-emerald-600/10 p-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>
                            Repeat Customer Detected — Reusing Saved Layout Blueprint ({activeSavedBlueprint.blueprintCode})
                          </span>
                        </div>
                      </div>
                      {matchedBlueprints.length > 1 && (
                        <select
                          aria-label="Select saved blueprint"
                          value={activeSavedBlueprint.id}
                          onChange={(e) => setSelectedBlueprintId(e.target.value)}
                          className="w-full rounded border border-emerald-600/30 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                        >
                          {matchedBlueprints.map((bp) => (
                            <option key={bp.id} value={bp.id}>
                              {bp.blueprintCode} — {bp.bagType} {bp.widthIn}x{bp.heightIn}&quot; (Used {bp.usageCount}x)
                            </option>
                          ))}
                        </select>
                      )}
                      <label className="flex items-center gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={forceNewBlueprint}
                          onChange={(e) => setForceNewBlueprint(e.target.checked)}
                        />
                        Need a new bag size/design? Create a new layout variant instead
                      </label>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                        <Sparkles className="h-4 w-4 shrink-0" />
                        <span>
                          First-Time Customer — Design Layout Blueprint Required
                        </span>
                      </div>
                      <p className="text-[11px] font-normal text-slate-600 dark:text-slate-400">
                        Configure the bag dimensions, handle, ink & print plate below. This blueprint will be archived and reused on all future orders.
                      </p>
                      {matchedBlueprints.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setForceNewBlueprint(false)}
                          className="text-[11px] font-bold text-[#059669] dark:text-emerald-400 underline"
                        >
                          Switch back to customer&apos;s saved blueprint
                        </button>
                      )}
                    </div>
                  )
                )}

                {/* Inline Blueprint Designer (only shown when designing new/1st-time blueprint) */}
                {(!isRepeatCustomer || !activeSavedBlueprint) && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 space-y-2.5 bg-slate-50/70 dark:bg-slate-950/50">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Layout Blueprint Specifications
                    </p>
                    <div className="grid grid-cols-4 gap-2">
                      <div>
                        <label htmlFor="bp-type" className="block text-[11px] mb-1">Material</label>
                        <select
                          id="bp-type"
                          value={bagType}
                          onChange={(e) => setBagType(e.target.value as BagLayoutBlueprint['bagType'])}
                          className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                        >
                          <option value="Non-Woven">Non-Woven</option>
                          <option value="Paper">Kraft Paper</option>
                          <option value="Plastic">Biodeg. Plastic</option>
                          <option value="Cloth">Cotton Cloth</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="bp-w" className="block text-[11px] mb-1">Width (in)</label>
                        <input
                          id="bp-w"
                          type="number"
                          min={4}
                          max={40}
                          value={bpWidth}
                          onChange={(e) => setBpWidth(e.target.value)}
                          className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label htmlFor="bp-h" className="block text-[11px] mb-1">Height (in)</label>
                        <input
                          id="bp-h"
                          type="number"
                          min={4}
                          max={40}
                          value={bpHeight}
                          onChange={(e) => setBpHeight(e.target.value)}
                          className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label htmlFor="bp-g" className="block text-[11px] mb-1">Gusset (in)</label>
                        <input
                          id="bp-g"
                          type="number"
                          min={0}
                          max={16}
                          value={bpGusset}
                          onChange={(e) => setBpGusset(e.target.value)}
                          className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label htmlFor="bp-handle" className="block text-[11px] mb-1">Handle Type</label>
                        <select
                          id="bp-handle"
                          value={bpHandle}
                          onChange={(e) => setBpHandle(e.target.value as BagLayoutBlueprint['handleType'])}
                          className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                        >
                          <option value="Loop">Loop Handle</option>
                          <option value="D-Cut">D-Cut</option>
                          <option value="Twisted Paper">Twisted Paper</option>
                          <option value="Die-Cut">Die-Cut</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="bp-base-col" className="block text-[11px] mb-1">Bag Color</label>
                        <input
                          id="bp-base-col"
                          type="color"
                          value={bpBaseColor}
                          onChange={(e) => setBpBaseColor(e.target.value)}
                          className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white px-1 cursor-pointer"
                        />
                      </div>
                      <div>
                        <label htmlFor="bp-ink-col" className="block text-[11px] mb-1">Print Ink</label>
                        <input
                          id="bp-ink-col"
                          type="color"
                          value={bpInkColor}
                          onChange={(e) => setBpInkColor(e.target.value)}
                          className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white px-1 cursor-pointer"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label htmlFor="bp-text" className="block text-[11px] mb-1">Printed Text</label>
                        <input
                          id="bp-text"
                          type="text"
                          value={bpPrintText}
                          onChange={(e) => setBpPrintText(e.target.value)}
                          placeholder={customerName ? customerName.toUpperCase() : 'BRAND TEXT'}
                          className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label htmlFor="bp-place" className="block text-[11px] mb-1">Placement</label>
                        <select
                          id="bp-place"
                          value={bpPlacement}
                          onChange={(e) =>
                            setBpPlacement(e.target.value as BagLayoutBlueprint['printPlacement'])
                          }
                          className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                        >
                          <option value="Center">Center</option>
                          <option value="Top Crest">Top Crest</option>
                          <option value="Full Pattern">Full Pattern</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="bp-plate" className="block text-[11px] mb-1">Cylinder / Plate #</label>
                        <input
                          id="bp-plate"
                          type="text"
                          value={bpPlateNo}
                          onChange={(e) => setBpPlateNo(e.target.value)}
                          placeholder="Auto / PLT-004"
                          className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-4 gap-2">
                  <div>
                    <label htmlFor="bag-gsm" className="block text-xs font-bold mb-1">
                      GSM
                    </label>
                    <input
                      id="bag-gsm"
                      type="number"
                      value={gsm}
                      onChange={(e) => setGsm(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="bag-qty" className="block text-xs font-bold mb-1">
                      Quantity
                    </label>
                    <input
                      id="bag-qty"
                      type="number"
                      min={100}
                      required
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="bag-rate" className="block text-xs font-bold mb-1">
                      Rate (PKR)
                    </label>
                    <input
                      id="bag-rate"
                      type="number"
                      min={1}
                      required
                      value={ratePerUnit}
                      onChange={(e) => setRatePerUnit(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="bag-adv" className="block text-xs font-bold mb-1">
                      Advance
                    </label>
                    <input
                      id="bag-adv"
                      type="number"
                      min={0}
                      value={advancePaid}
                      onChange={(e) => setAdvancePaid(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowOrderModal(false)}
                    className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white"
                  >
                    {isRepeatCustomer && activeSavedBlueprint
                      ? `Confirm Repeat Order (${activeSavedBlueprint.blueprintCode})`
                      : 'Save Blueprint & Create 1st Order'}
                  </button>
                </div>
              </div>

              {/* Right 5 columns: Live Blueprint Technical Preview */}
              <div className="lg:col-span-5 flex flex-col justify-between space-y-3">
                <BagBlueprintPreview
                  widthIn={activeSavedBlueprint ? activeSavedBlueprint.widthIn : Number(bpWidth) || 14}
                  heightIn={activeSavedBlueprint ? activeSavedBlueprint.heightIn : Number(bpHeight) || 18}
                  gussetIn={activeSavedBlueprint ? activeSavedBlueprint.gussetIn : Number(bpGusset) || 4}
                  baseColor={activeSavedBlueprint ? activeSavedBlueprint.baseColor : bpBaseColor}
                  inkColor={activeSavedBlueprint ? activeSavedBlueprint.inkColor : bpInkColor}
                  handleType={activeSavedBlueprint ? activeSavedBlueprint.handleType : bpHandle}
                  printText={
                    activeSavedBlueprint
                      ? activeSavedBlueprint.printText
                      : bpPrintText || customerName.toUpperCase() || 'BRAND LOGO'
                  }
                  printPlacement={activeSavedBlueprint ? activeSavedBlueprint.printPlacement : bpPlacement}
                  sidesPrinted={activeSavedBlueprint ? activeSavedBlueprint.sidesPrinted : bpSides}
                  blueprintCode={
                    activeSavedBlueprint
                      ? `${activeSavedBlueprint.blueprintCode} (REUSED #${activeSavedBlueprint.usageCount + 1})`
                      : `NEW BLP-BAG-${String(bagBlueprints.length + 1).padStart(3, '0')}`
                  }
                  plateNo={activeSavedBlueprint ? activeSavedBlueprint.plateNo : bpPlateNo || 'Auto'}
                  bagType={activeSavedBlueprint ? activeSavedBlueprint.bagType : bagType}
                  gsm={Number(gsm) || 80}
                />

                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1 font-mono">
                  <div className="flex justify-between text-slate-500">
                    <span>Order Total:</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {formatPKR((Number(quantity) || 0) * (Number(ratePerUnit) || 0))}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>Balance on Delivery:</span>
                    <span className="font-bold">
                      {formatPKR(
                        Math.max(
                          0,
                          (Number(quantity) || 0) * (Number(ratePerUnit) || 0) -
                            (Number(advancePaid) || 0)
                        )
                      )}
                    </span>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Blueprint Spec Sheet Modal */}
      {specBlueprint && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white text-slate-900 p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3">
              <div>
                <p className="text-[11px] font-mono font-bold uppercase text-[#059669]">
                  {db.settings.brandName} · Bag Production Blueprint
                </p>
                <h3 className="text-base font-bold">
                  {specBlueprint.blueprintCode} — {specBlueprint.customerName}
                </h3>
                <p className="text-xs font-normal text-slate-600">
                  Plate: {specBlueprint.plateNo} · Version {specBlueprint.version} · Reused {specBlueprint.usageCount} times
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSpecBlueprint(null)}
                className="p-1 text-slate-400 hover:text-slate-800 no-print"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <BagBlueprintPreview
              widthIn={specBlueprint.widthIn}
              heightIn={specBlueprint.heightIn}
              gussetIn={specBlueprint.gussetIn}
              baseColor={specBlueprint.baseColor}
              inkColor={specBlueprint.inkColor}
              handleType={specBlueprint.handleType}
              printText={specBlueprint.printText}
              printPlacement={specBlueprint.printPlacement}
              sidesPrinted={specBlueprint.sidesPrinted}
              blueprintCode={specBlueprint.blueprintCode}
              plateNo={specBlueprint.plateNo}
              bagType={specBlueprint.bagType}
              gsm={specBlueprint.gsm}
            />

            <p className="text-xs text-slate-700 bg-slate-50 rounded-lg p-3">
              <strong>Design Notes:</strong> {specBlueprint.designNotes}
            </p>

            <div className="flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => setSpecBlueprint(null)}
                className="crystal-btn px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="crystal-btn inline-flex items-center gap-1 rounded-lg bg-[#344767] hover:bg-[#1E293B] px-3.5 py-1.5 text-xs font-bold text-white"
              >
                <Printer className="h-3.5 w-3.5" /> Print Blueprint
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collect Payment Modal */}
      {payOrderTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-sm rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Collect Balance — {payOrderTarget.orderNo}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{payOrderTarget.customerName}</p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onUpdateOrder(payOrderTarget.id, { addPayment: Number(payOrderAmt) || 0 });
                setPayOrderTarget(null);
              }}
              className="mt-4 space-y-3"
            >
              <input
                type="number"
                min={1}
                required
                value={payOrderAmt}
                onChange={(e) => setPayOrderAmt(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayOrderTarget(null)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button type="submit" className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white">
                  Post Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Delivery Challan & Branded Tax Invoice */}
      {invoiceOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white text-slate-900 p-6 shadow-2xl">
            <div className="border-b-2 border-slate-900 pb-3 flex justify-between items-start gap-3">
              <div className="flex items-center gap-3">
                {db.settings.logoDataUrl && (
                  <img
                    src={db.settings.logoDataUrl}
                    alt={`${db.settings.brandName} logo`}
                    className="h-10 w-10 object-contain"
                  />
                )}
                <div>
                  <h3 className="text-base font-bold uppercase">{db.settings.brandName} — Packaging Unit</h3>
                  <p className="text-xs font-normal text-slate-600">
                    Tax Invoice & Delivery Challan · {invoiceOrder.orderNo}
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono font-bold">{invoiceOrder.status}</span>
            </div>
            <div className="mt-4 text-xs space-y-1.5">
              <p>
                <strong>Customer:</strong> {invoiceOrder.customerName} ({invoiceOrder.customerPhone})
              </p>
              <p>
                <strong>Specification:</strong> {invoiceOrder.bagType} · {invoiceOrder.sizeSpec} ·{' '}
                {invoiceOrder.gsm} GSM · {invoiceOrder.handleType}
              </p>
              {invoiceOrder.blueprintCode && (
                <p>
                  <strong>Layout Blueprint:</strong>{' '}
                  <span className="font-mono font-bold">{invoiceOrder.blueprintCode}</span> (
                  {invoiceOrder.isRepeatBlueprint ? 'Repeat Archived Spec' : 'Initial Master Blueprint'})
                </p>
              )}
              <p>
                <strong>Quantity & Rate:</strong> {invoiceOrder.quantity.toLocaleString()} pcs @{' '}
                {db.settings.currencyLabel} {invoiceOrder.ratePerUnit}
              </p>
              <div className="mt-3 pt-3 border-t border-slate-200 font-mono space-y-1">
                <div className="flex justify-between">
                  <span>Total Invoice:</span>
                  <span className="font-bold">{formatPKR(invoiceOrder.totalAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Received:</span>
                  <span className="font-bold">{formatPKR(invoiceOrder.advancePaid)}</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>Balance Due:</span>
                  <span>{formatPKR(Math.max(0, invoiceOrder.totalAmount - invoiceOrder.advancePaid))}</span>
                </div>
              </div>
              {db.settings.invoiceFooterNote && (
                <p className="pt-3 text-[11px] font-normal text-slate-500 border-t border-slate-100">
                  {db.settings.invoiceFooterNote}
                </p>
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => setInvoiceOrder(null)}
                className="crystal-btn px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="crystal-btn px-3.5 py-1.5 rounded-lg bg-[#344767] hover:bg-[#1E293B] text-xs font-bold text-white inline-flex items-center gap-1"
              >
                <Printer className="h-3.5 w-3.5" /> Print Challan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Raw Material Modal */}
      {showRawMatModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Add Raw Material SKU
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onAddRawMaterial({
                  businessUnitId: 'unit-bag',
                  sku: rmSku,
                  name: rmName,
                  unit: rmUnit,
                  stockQty: Number(rmQty) || 0,
                  reorderLevel: Number(rmReorder) || 100,
                  unitCost: Number(rmCost) || 0,
                  supplierName: rmSupplier,
                });
                setShowRawMatModal(false);
                setRmSku('');
                setRmName('');
              }}
              className="mt-4 space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="SKU (e.g. NW-90-BLK)"
                  value={rmSku}
                  onChange={(e) => setRmSku(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                />
                <input
                  type="text"
                  required
                  placeholder="Unit (Kg / Litre / Roll)"
                  value={rmUnit}
                  onChange={(e) => setRmUnit(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Material Name"
                value={rmName}
                onChange={(e) => setRmName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  placeholder="Opening Qty"
                  value={rmQty}
                  onChange={(e) => setRmQty(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                />
                <input
                  type="number"
                  placeholder="Reorder Lvl"
                  value={rmReorder}
                  onChange={(e) => setRmReorder(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                />
                <input
                  type="number"
                  placeholder="Cost/Unit"
                  value={rmCost}
                  onChange={(e) => setRmCost(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                />
              </div>
              <input
                type="text"
                placeholder="Supplier Name"
                value={rmSupplier}
                onChange={(e) => setRmSupplier(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRawMatModal(false)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button type="submit" className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white">
                  Save Raw Material
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Raise Purchase Order Modal */}
      {showPoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Raise Supplier Purchase Order (PO)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Stock updates automatically upon Goods Received Note (GRN) confirmation.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onCreatePurchaseOrder({
                  supplierId: poSupplierId,
                  itemType: poItemType,
                  itemId: poItemId,
                  qty: Number(poQty) || 100,
                  unitCost: Number(poUnitCost) || 100,
                });
                setShowPoModal(false);
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label htmlFor="po-sup" className="block text-xs font-bold mb-1">
                  Supplier
                </label>
                <select
                  id="po-sup"
                  value={poSupplierId}
                  onChange={(e) => setPoSupplierId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                >
                  {db.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.category})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="po-type" className="block text-xs font-bold mb-1">
                    Item Category
                  </label>
                  <select
                    id="po-type"
                    value={poItemType}
                    onChange={(e) => {
                      const nextType = e.target.value as 'Raw Material' | 'Inventory';
                      setPoItemType(nextType);
                      const firstItem =
                        nextType === 'Raw Material'
                          ? db.rawMaterials[0]?.id || ''
                          : (db.inventoryItems || [])[0]?.id || '';
                      setPoItemId(firstItem);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  >
                    <option value="Raw Material">Raw Material</option>
                    <option value="Inventory">Inventory</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="po-item" className="block text-xs font-bold mb-1">
                    SKU Item
                  </label>
                  <select
                    id="po-item"
                    value={poItemId}
                    onChange={(e) => setPoItemId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  >
                    {(poItemType === 'Raw Material' ? db.rawMaterials : db.inventoryItems || []).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.sku} — {item.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="po-qty" className="block text-xs font-bold mb-1">
                    Order Quantity
                  </label>
                  <input
                    id="po-qty"
                    type="number"
                    min={1}
                    required
                    value={poQty}
                    onChange={(e) => setPoQty(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="po-cost" className="block text-xs font-bold mb-1">
                    Unit Cost (PKR)
                  </label>
                  <input
                    id="po-cost"
                    type="number"
                    min={1}
                    required
                    value={poUnitCost}
                    onChange={(e) => setPoUnitCost(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/70 px-3 py-2 text-xs font-mono flex justify-between">
                <span>PO Total Value:</span>
                <strong className="font-bold text-[#5E72E4] dark:text-blue-400">
                  {formatPKR((Number(poQty) || 0) * (Number(poUnitCost) || 0))}
                </strong>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPoModal(false)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white"
                >
                  Issue Purchase Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Inventory Item Modal */}
      {showInvModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Add Finished Inventory Item
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onAddInventoryItem({
                  businessUnitId: 'unit-bag',
                  sku: invSku,
                  name: invName,
                  category: invCategory,
                  unit: invUnit,
                  stockQty: Number(invQty) || 0,
                  reorderLevel: Number(invReorder) || 100,
                  unitCost: Number(invCost) || 0,
                  salePrice: Number(invSale) || 0,
                });
                setShowInvModal(false);
                setInvSku('');
                setInvName('');
              }}
              className="mt-4 space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="SKU (e.g. FG-DC-1215)"
                  value={invSku}
                  onChange={(e) => setInvSku(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                />
                <select
                  value={invCategory}
                  onChange={(e) => setInvCategory(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                >
                  {(inventoryCategories.length > 0
                    ? inventoryCategories
                    : [{ id: 'def', name: 'Finished Bags Stock' }]
                  ).map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                required
                placeholder="Inventory Item Name"
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-4 gap-2">
                <input
                  type="number"
                  placeholder="Qty"
                  value={invQty}
                  onChange={(e) => setInvQty(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                />
                <input
                  type="text"
                  placeholder="Unit"
                  value={invUnit}
                  onChange={(e) => setInvUnit(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs"
                />
                <input
                  type="number"
                  placeholder="Cost"
                  value={invCost}
                  onChange={(e) => setInvCost(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                />
                <input
                  type="number"
                  placeholder="Sale"
                  value={invSale}
                  onChange={(e) => setInvSale(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowInvModal(false)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button type="submit" className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white">
                  Save Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
