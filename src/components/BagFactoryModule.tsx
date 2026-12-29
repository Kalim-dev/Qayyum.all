import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  PackagePlus,
  Plus,
  Printer,
  Receipt,
  Trash2,
  X,
} from 'lucide-react';
import type { BagOrder, CustomerRecord, GroupDatabase, UserRole } from '../types/erp';
import { formatDateLocalized, formatPKR } from '../utils/finance';

type BagOrderEditableFields = {
  customerName?: string;
  customerPhone?: string;
  bagType?: BagOrder['bagType'];
  sizeSpec?: string;
  gsm?: number;
  quantity?: number;
  ratePerUnit?: number;
  deliveryDate?: string;
};

interface BagFactoryModuleProps {
  db: GroupDatabase;
  hijri: boolean;
  role: UserRole;
  onCreateOrder: (payload: {
    customerName: string;
    customerPhone: string;
    bagType: BagOrder['bagType'];
    sizeSpec: string;
    gsm: number;
    quantity: number;
    ratePerUnit: number;
    advancePaid: number;
    deliveryDate?: string;
  }) => Promise<void>;
  onUpdateOrder: (
    orderId: string,
    payload: BagOrderEditableFields & { status?: BagOrder['status']; addPayment?: number }
  ) => Promise<void>;
  onDeleteOrder: (orderId: string) => Promise<void>;
  onAddCustomer: (payload: {
    businessUnitId: string;
    name: string;
    phone: string;
    address?: string;
    notes?: string;
  }) => Promise<void>;
  onUpdateCustomer: (
    id: string,
    payload: { name: string; phone: string; address?: string; notes?: string }
  ) => Promise<void>;
  onDeleteCustomer: (id: string) => Promise<void>;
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

const BAG_TYPES: { value: BagOrder['bagType']; label: string }[] = [
  { value: 'Non-Woven', label: 'Non-Woven' },
  { value: 'Paper', label: 'Kraft Paper' },
  { value: 'Plastic', label: 'Biodegradable Plastic' },
  { value: 'Cloth', label: 'Cotton Cloth' },
];

export const BagFactoryModule: React.FC<BagFactoryModuleProps> = ({
  db,
  hijri,
  role,
  onCreateOrder,
  onUpdateOrder,
  onDeleteOrder,
  onAddCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
  onRestockMaterial,
  onAddRawMaterial,
  onAddInventoryItem,
  onAdjustInventory,
  onCreatePurchaseOrder,
  onReceivePurchaseOrder,
}) => {
  const [tab, setTab] = useState<'orders' | 'customers' | 'materials' | 'inventory'>('orders');
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showCustModal, setShowCustModal] = useState(false);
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
  const [payOrderTarget, setPayOrderTarget] = useState<BagOrder | null>(null);
  const [payOrderAmt, setPayOrderAmt] = useState('');

  // Order create/edit state
  const [editingOrder, setEditingOrder] = useState<BagOrder | null>(null);
  const [orderError, setOrderError] = useState('');
  const [busy, setBusy] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [bagType, setBagType] = useState<BagOrder['bagType']>('Non-Woven');
  const [sizeSpec, setSizeSpec] = useState('14x18x4 in');
  const [gsm, setGsm] = useState('80');
  const [quantity, setQuantity] = useState('10000');
  const [ratePerUnit, setRatePerUnit] = useState('40');
  const [advancePaid, setAdvancePaid] = useState('0');
  const [deliveryDate, setDeliveryDate] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );

  // Customer directory modal state
  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custNotes, setCustNotes] = useState('');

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
  const canEdit = ['owner', 'manager', 'supervisor', 'accountant'].includes(role);
  const canManageCustomers = ['owner', 'manager', 'supervisor', 'accountant', 'agent'].includes(role);
  const canRestock = ['owner', 'manager', 'supervisor', 'storekeeper'].includes(role);
  const bagMaterials = db.rawMaterials.filter((m) => m.businessUnitId === 'unit-bag');
  const bagInventory = (db.inventoryItems || []).filter((i) => i.businessUnitId === 'unit-bag');
  const bagCustomers = useMemo(
    () => (db.customers || []).filter((c) => c.businessUnitId === 'unit-bag'),
    [db.customers]
  );
  const inventoryCategories = (db.settings?.categories || []).filter((c) => c.scope === 'Inventory');

  const totals = useMemo(() => {
    const orderValue = db.bagOrders.reduce((s, o) => s + o.totalAmount, 0);
    const collected = db.bagOrders.reduce((s, o) => s + o.advancePaid, 0);
    const profit = db.bagOrders.reduce(
      (s, o) => s + (o.totalAmount - o.materialCost - o.laborOverheadCost),
      0
    );
    return { orderValue, collected, due: Math.max(0, orderValue - collected), profit };
  }, [db.bagOrders]);

  const openNewOrder = () => {
    setEditingOrder(null);
    setOrderError('');
    setCustomerName('');
    setCustomerPhone('');
    setBagType('Non-Woven');
    setSizeSpec('14x18x4 in');
    setGsm('80');
    setQuantity('10000');
    setRatePerUnit('40');
    setAdvancePaid('0');
    setDeliveryDate(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    setShowOrderModal(true);
  };

  const openEditOrder = (o: BagOrder) => {
    setEditingOrder(o);
    setOrderError('');
    setCustomerName(o.customerName);
    setCustomerPhone(o.customerPhone);
    setBagType(o.bagType);
    setSizeSpec(o.sizeSpec);
    setGsm(String(o.gsm));
    setQuantity(String(o.quantity));
    setRatePerUnit(String(o.ratePerUnit));
    setDeliveryDate(o.deliveryDate);
    setShowOrderModal(true);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderError('');
    setBusy(true);
    try {
      const payload: BagOrderEditableFields = {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        bagType,
        sizeSpec: sizeSpec.trim() || '14x18 in',
        gsm: Number(gsm) || 80,
        quantity: Number(quantity) || 1000,
        ratePerUnit: Number(ratePerUnit) || 1,
        deliveryDate,
      };
      if (editingOrder) {
        await onUpdateOrder(editingOrder.id, payload);
      } else {
        await onCreateOrder({
          ...payload,
          customerName: payload.customerName || '',
          customerPhone: payload.customerPhone || '',
          bagType: payload.bagType || 'Non-Woven',
          sizeSpec: payload.sizeSpec || '14x18 in',
          gsm: payload.gsm || 80,
          quantity: payload.quantity || 1000,
          ratePerUnit: payload.ratePerUnit || 1,
          advancePaid: Number(advancePaid) || 0,
        });
      }
      setShowOrderModal(false);
      setEditingOrder(null);
    } catch (err) {
      setOrderError((err as Error).message || 'Could not save order.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOrder = async (o: BagOrder) => {
    const ok = window.confirm(
      `Delete order ${o.orderNo} for ${o.customerName}? Collected payments (${formatPKR(o.advancePaid)}) will be reversed. This cannot be undone.`
    );
    if (!ok) return;
    await onDeleteOrder(o.id);
  };

  const openNewCustomer = () => {
    setEditingCustomer(null);
    setCustName('');
    setCustPhone('');
    setCustAddress('');
    setCustNotes('');
    setShowCustModal(true);
  };

  const openEditCustomer = (c: CustomerRecord) => {
    setEditingCustomer(c);
    setCustName(c.name);
    setCustPhone(c.phone);
    setCustAddress(c.address || '');
    setCustNotes(c.notes || '');
    setShowCustModal(true);
  };

  const handleSubmitCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingCustomer) {
      await onUpdateCustomer(editingCustomer.id, {
        name: custName.trim(),
        phone: custPhone.trim(),
        address: custAddress.trim(),
        notes: custNotes.trim(),
      });
    } else {
      await onAddCustomer({
        businessUnitId: 'unit-bag',
        name: custName.trim(),
        phone: custPhone.trim(),
        address: custAddress.trim() || 'Lahore',
        notes: custNotes.trim(),
      });
    }
    setShowCustModal(false);
    setEditingCustomer(null);
  };

  const handleDeleteCustomer = async (c: CustomerRecord) => {
    const ok = window.confirm(
      `Delete customer "${c.name}" from the Shopping Bag directory? Existing orders are kept.`
    );
    if (!ok) return;
    await onDeleteCustomer(c.id);
  };

  const modalTotal = (Number(quantity) || 0) * (Number(ratePerUnit) || 0);
  const modalPaid = editingOrder ? editingOrder.advancePaid : Number(advancePaid) || 0;

  return (
    <div className="space-y-5">
      <div className="crystal-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="inline-flex flex-wrap items-center rounded-xl bg-[#F1F5F9] dark:bg-[#0B1226] border border-[#E2E8F0] dark:border-white/10 p-1 gap-1">
          {(
            [
              ['orders', `Orders (${db.bagOrders.length})`],
              ['customers', `Customers (${bagCustomers.length})`],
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
                  ? 'crystal-btn bg-[#4F46E5] text-white shadow-xs'
                  : 'text-[#0F172A] dark:text-slate-200 hover:bg-white dark:hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'orders' && canCreate && (
          <button
            type="button"
            onClick={openNewOrder}
            className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap shadow-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            New Bag Order
          </button>
        )}
        {tab === 'customers' && canManageCustomers && (
          <button
            type="button"
            onClick={openNewCustomer}
            className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap shadow-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Customer
          </button>
        )}
      </div>

      {/* TAB: Orders */}
      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="crystal-card crystal-hover rounded-xl p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">Total Orders</p>
              <p className="mt-1 text-lg font-bold font-mono text-slate-900 dark:text-white">
                {db.bagOrders.length}
              </p>
            </div>
            <div className="crystal-card crystal-hover rounded-xl p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">Order Value</p>
              <p className="mt-1 text-lg font-bold font-mono text-slate-900 dark:text-white">
                {formatPKR(totals.orderValue)}
              </p>
            </div>
            <div className="crystal-card crystal-hover rounded-xl p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">Collected / Due</p>
              <p className="mt-1 text-lg font-bold font-mono text-[#047857] dark:text-emerald-400">
                {formatPKR(totals.collected)}
              </p>
              <p className="text-[11px] font-bold text-amber-700 dark:text-amber-400 font-mono">
                Due: {formatPKR(totals.due)}
              </p>
            </div>
            <div className="crystal-card crystal-hover rounded-xl p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">Est. Profit</p>
              <p className="mt-1 text-lg font-bold font-mono text-[#047857] dark:text-emerald-400">
                {formatPKR(totals.profit)}
              </p>
            </div>
          </div>

          <div className="crystal-card overflow-x-auto rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="crystal-card-header text-slate-800 dark:text-slate-100 font-bold">
                <tr>
                  <th className="px-4 py-3 font-bold">Order &amp; Customer</th>
                  <th className="px-4 py-3 font-bold">Bag Spec</th>
                  <th className="px-4 py-3 font-bold text-right">Order Value / Paid</th>
                  <th className="px-4 py-3 font-bold text-right">Est. Profit</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80 font-normal">
                {db.bagOrders.map((o) => {
                  const profit = o.totalAmount - o.materialCost - o.laborOverheadCost;
                  const due = Math.max(0, o.totalAmount - o.advancePaid);
                  return (
                    <tr key={o.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                        {o.orderNo} · {o.customerName}
                        <span className="block text-[11px] font-normal text-slate-500">
                          Due {formatDateLocalized(o.deliveryDate, hijri)} · {o.customerPhone}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                        {o.bagType} · {o.sizeSpec} · {o.gsm} GSM
                        <span className="block text-[11px] text-slate-500 font-mono">
                          {o.quantity.toLocaleString()} × {formatPKR(o.ratePerUnit)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                        {formatPKR(o.totalAmount)}
                        <span className="block text-[11px] font-normal text-[#047857] dark:text-emerald-400">
                          Paid: {formatPKR(o.advancePaid)}
                        </span>
                        {due > 0 && (
                          <span className="block text-[11px] font-bold text-amber-700 dark:text-amber-400">
                            Due: {formatPKR(due)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#047857] dark:text-emerald-400">
                        {formatPKR(profit)}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Order status for ${o.orderNo}`}
                          value={o.status}
                          disabled={!canEdit}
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
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditOrder(o)}
                              className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setInvoiceOrder(o)}
                            className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                          >
                            <Printer className="h-3 w-3" />
                            Challan
                          </button>
                          {canEdit && due > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayOrderTarget(o);
                                setPayOrderAmt(String(due));
                              }}
                              className="crystal-btn inline-flex items-center gap-1 rounded-md bg-[#4F46E5] hover:bg-[#4338CA] px-2.5 py-1 text-xs text-white font-bold whitespace-nowrap"
                            >
                              <Receipt className="h-3 w-3" />
                              Collect
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => handleDeleteOrder(o)}
                              className="crystal-btn inline-flex items-center gap-1 rounded-md border border-red-200 dark:border-red-900 px-2.5 py-1 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {db.bagOrders.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                      No shopping bag orders yet. Click &quot;New Bag Order&quot; to create one.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: Customers */}
      {tab === 'customers' && (
        <div className="space-y-4">
          <div className="crystal-card overflow-x-auto rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="crystal-card-header text-slate-800 dark:text-slate-100 font-bold">
                <tr>
                  <th className="px-4 py-3 font-bold">Customer</th>
                  <th className="px-4 py-3 font-bold">Phone &amp; Address</th>
                  <th className="px-4 py-3 font-bold">Notes</th>
                  <th className="px-4 py-3 font-bold text-right">Orders / Value</th>
                  <th className="px-4 py-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80 font-normal">
                {bagCustomers.map((c) => {
                  const custOrders = db.bagOrders.filter(
                    (o) => o.customerName.trim().toLowerCase() === c.name.trim().toLowerCase()
                  );
                  const custValue = custOrders.reduce((s, o) => s + o.totalAmount, 0);
                  return (
                    <tr key={c.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                        {c.name}
                        <span className="block text-[11px] font-mono font-normal text-slate-500">
                          {c.customerCode || c.id}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                        {c.phone}
                        <span className="block text-[11px] font-normal text-slate-500">{c.address}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400 max-w-[220px] truncate">
                        {c.notes || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                        {custOrders.length}
                        <span className="block text-[11px] font-normal text-slate-500">
                          {formatPKR(custValue)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        {canManageCustomers && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditCustomer(c)}
                              className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomer(c)}
                              className="crystal-btn inline-flex items-center gap-1 rounded-md border border-red-200 dark:border-red-900 px-2.5 py-1 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {bagCustomers.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      No bag factory customers yet. They are added automatically with the first order, or click &quot;Add Customer&quot;.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: Raw Material, BOM & Purchase Orders (GRN) */}
      {tab === 'materials' && (
        <div className="space-y-5">
          {canRestock && (
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPoModal(true)}
                className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3.5 py-1.5 text-xs font-bold text-white"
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
                  <th className="px-4 py-3 font-bold">SKU &amp; Raw Material</th>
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
                          isLow ? 'text-red-600 dark:text-red-400' : 'text-[#047857] dark:text-emerald-400'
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
                {bagMaterials.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-500">
                      No raw materials yet.
                    </td>
                  </tr>
                )}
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
              <span className="text-xs font-mono font-bold text-[#4F46E5] dark:text-blue-400">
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
                          <span className="text-[#047857] dark:text-emerald-400">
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
                            className="crystal-btn inline-flex items-center gap-1 rounded-md bg-[#0F766E] hover:bg-teal-700 px-3 py-1 text-xs font-bold text-white whitespace-nowrap"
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

      {/* TAB: Finished Bags Inventory */}
      {tab === 'inventory' && (
        <div className="space-y-3">
          {canRestock && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowInvModal(true)}
                className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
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
                  <th className="px-4 py-3 font-bold">SKU &amp; Item</th>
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
                {bagInventory.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-xs text-slate-500">
                      No finished bag inventory items yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New / Edit Bag Order Modal */}
      {showOrderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="crystal-card w-full max-w-xl rounded-xl p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingOrder ? `Edit Order ${editingOrder.orderNo}` : 'New Shopping Bag Order'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Customer, quantity, rate and delivery details. Profit is estimated from standard material and labour cost.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close bag order modal"
                onClick={() => {
                  setShowOrderModal(false);
                  setEditingOrder(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {orderError && (
              <div className="mt-3 rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs font-bold text-red-700 dark:text-red-300">
                {orderError}
              </div>
            )}

            <form onSubmit={handleSubmitOrder} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bag-cust" className="block text-xs font-bold mb-1">
                    Customer / Brand Name *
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
                      if (!customerPhone) {
                        const match = bagCustomers.find(
                          (c) => c.name.trim().toLowerCase() === val.trim().toLowerCase()
                        );
                        if (match) setCustomerPhone(match.phone);
                      }
                    }}
                    placeholder="Type new or existing brand..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                  <datalist id="bag-existing-customers">
                    {bagCustomers.map((c) => (
                      <option key={c.id} value={c.name} />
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="bag-type" className="block text-xs font-bold mb-1">
                    Bag Type
                  </label>
                  <select
                    id="bag-type"
                    value={bagType}
                    onChange={(e) => setBagType(e.target.value as BagOrder['bagType'])}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-bold"
                  >
                    {BAG_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="bag-size" className="block text-xs font-bold mb-1">
                    Size
                  </label>
                  <input
                    id="bag-size"
                    type="text"
                    value={sizeSpec}
                    onChange={(e) => setSizeSpec(e.target.value)}
                    placeholder="14x18x4 in"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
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
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                {!editingOrder && (
                  <div>
                    <label htmlFor="bag-adv" className="block text-xs font-bold mb-1">
                      Advance Paid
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
                )}
                <div>
                  <label htmlFor="bag-delivery" className="block text-xs font-bold mb-1">
                    Delivery Date
                  </label>
                  <input
                    id="bag-delivery"
                    type="date"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1 font-mono">
                <div className="flex justify-between text-slate-500">
                  <span>Order Total:</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {formatPKR(modalTotal)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>{editingOrder ? 'Already Collected:' : 'Advance Paid:'}</span>
                  <span className="font-bold text-[#047857] dark:text-emerald-400">
                    {formatPKR(modalPaid)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Balance Due:</span>
                  <span className="font-bold text-amber-700 dark:text-amber-400">
                    {formatPKR(Math.max(0, modalTotal - modalPaid))}
                  </span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Est. Profit (after material &amp; labour):</span>
                  <span className="font-bold text-[#047857] dark:text-emerald-400">
                    {formatPKR(Math.round(modalTotal * 0.3))}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowOrderModal(false);
                    setEditingOrder(null);
                  }}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white disabled:opacity-60"
                >
                  {busy ? 'Saving...' : editingOrder ? 'Save Changes' : 'Create Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Bag Customer Modal */}
      {showCustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {editingCustomer ? `Edit Customer (${editingCustomer.customerCode || editingCustomer.id})` : 'Add Shopping Bag Customer'}
            </h3>
            <form onSubmit={handleSubmitCustomer} className="mt-4 space-y-3 text-xs">
              <div>
                <label htmlFor="bag-cust-name" className="block font-bold mb-1">
                  Customer / Brand Name *
                </label>
                <input
                  id="bag-cust-name"
                  required
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="bag-cust-phone" className="block font-bold mb-1">
                  Mobile Number *
                </label>
                <input
                  id="bag-cust-phone"
                  required
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="bag-cust-addr" className="block font-bold mb-1">
                  Address
                </label>
                <input
                  id="bag-cust-addr"
                  value={custAddress}
                  onChange={(e) => setCustAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="bag-cust-notes" className="block font-bold mb-1">
                  Notes
                </label>
                <input
                  id="bag-cust-notes"
                  value={custNotes}
                  onChange={(e) => setCustNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCustModal(false);
                    setEditingCustomer(null);
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#047857] hover:bg-emerald-700 text-xs font-bold text-white"
                >
                  {editingCustomer ? 'Save Changes' : 'Save Customer'}
                </button>
              </div>
            </form>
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
                <button type="submit" className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white">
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
                    Tax Invoice &amp; Delivery Challan · {invoiceOrder.orderNo}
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
                {invoiceOrder.gsm} GSM
              </p>
              <p>
                <strong>Quantity &amp; Rate:</strong> {invoiceOrder.quantity.toLocaleString()} pcs @{' '}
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
                className="crystal-btn px-3.5 py-1.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-xs font-bold text-white inline-flex items-center gap-1"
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
                <button type="submit" className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white">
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
                <strong className="font-bold text-[#4F46E5] dark:text-blue-400">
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
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white"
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
                <button type="submit" className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white">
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
