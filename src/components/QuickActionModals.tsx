import React, { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { AppModule, CarpenterPaymentMethod, EmployeeRecord, GroupDatabase, UserRole } from '../types/erp';
import { CNC_PAYMENT_METHODS, formatPKR } from '../utils/finance';

export type QuickActionMode =
  | 'menu'
  | 'customer'
  | 'supplier'
  | 'inventory'
  | 'raw_material'
  | 'income'
  | 'expense'
  | 'staff'
  | 'lead';

interface GlobalSearchModalProps {
  db: GroupDatabase;
  open: boolean;
  onClose: () => void;
  onNavigate: (mod: AppModule) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  db,
  open,
  onClose,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const items: { label: string; sub: string; mod: AppModule }[] = [];

    db.clients.forEach((c) => {
      if (c.name.toLowerCase().includes(q) || c.cnic.includes(q) || c.phone.includes(q)) {
        items.push({ label: c.name, sub: `Client · ${c.cnic} · ${c.phone}`, mod: 'real_estate' });
      }
    });
    (db.customers || []).forEach((c) => {
      if (c.name.toLowerCase().includes(q) || c.phone.includes(q)) {
        items.push({ label: c.name, sub: `Customer · ${c.phone}`, mod: 'reports' });
      }
    });
    (db.suppliers || []).forEach((s) => {
      if (s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)) {
        items.push({ label: s.name, sub: `Supplier · ${s.category} · ${s.phone}`, mod: 'reports' });
      }
    });
    (db.bagBlueprints || []).forEach((bp) => {
      if (
        bp.blueprintCode.toLowerCase().includes(q) ||
        bp.customerName.toLowerCase().includes(q)
      ) {
        items.push({
          label: `${bp.blueprintCode} — ${bp.customerName}`,
          sub: `Bag Blueprint · ${bp.bagType} ${bp.widthIn}x${bp.heightIn}" (Used ${bp.usageCount}x)`,
          mod: 'bag_factory',
        });
      }
    });
    db.plots.forEach((p) => {
      if (p.unitNumber.toLowerCase().includes(q) || p.block.toLowerCase().includes(q)) {
        items.push({
          label: `${p.unitNumber} (${p.sizeLabel})`,
          sub: `Plot Inventory · ${p.status} · ${formatPKR(p.price)}`,
          mod: 'real_estate',
        });
      }
    });
    db.leads.forEach((l) => {
      if (l.name.toLowerCase().includes(q) || l.phone.includes(q)) {
        items.push({ label: l.name, sub: `Lead (${l.stage}) · ${l.phone}`, mod: 'marketing' });
      }
    });
    db.bagOrders.forEach((o) => {
      if (o.orderNo.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q)) {
        items.push({
          label: `${o.orderNo} — ${o.customerName}`,
          sub: `Bag Order · ${formatPKR(o.totalAmount)}`,
          mod: 'bag_factory',
        });
      }
    });
    db.carpenterOrders.forEach((o) => {
      if (o.orderNo.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q)) {
        items.push({
          label: `${o.orderNo} — ${o.customerName}`,
          sub: `Carpenter Order · ${formatPKR(o.totalAmount)}`,
          mod: 'carpenter',
        });
      }
    });
    (db.websiteInquiries || []).forEach((inq) => {
      if (
        inq.name.toLowerCase().includes(q) ||
        inq.subject.toLowerCase().includes(q) ||
        inq.division.toLowerCase().includes(q)
      ) {
        items.push({
          label: `${inq.name} — ${inq.subject}`,
          sub: `Website Inquiry (${inq.status}) · ${inq.division}`,
          mod: 'cms',
        });
      }
    });

    return items.slice(0, 14);
  }, [db, query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 backdrop-blur-xs pt-20 p-4">
      <div className="crystal-card w-full max-w-lg rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-200/70 dark:border-slate-800/70 px-4 py-3">
          <Search className="h-4 w-4 text-[#5E72E4] dark:text-blue-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search customers, suppliers, blueprints, plots, orders..."
            className="flex-1 bg-transparent text-sm font-normal text-slate-900 dark:text-white focus:outline-none"
          />
          <button
            type="button"
            aria-label="Close search"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800">
          {!query.trim() ? (
            <p className="p-6 text-center text-xs font-normal text-slate-500">
              Type a customer, supplier, blueprint code, plot number, lead, or order reference.
            </p>
          ) : results.length === 0 ? (
            <p className="p-6 text-center text-xs font-normal text-slate-500">No matching records found.</p>
          ) : (
            results.map((r, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  onNavigate(r.mod);
                  onClose();
                }}
                className="w-full text-start px-4 py-3 hover:bg-blue-50/50 dark:hover:bg-slate-800/60 transition-colors"
              >
                <p className="text-xs font-bold text-slate-900 dark:text-white">{r.label}</p>
                <p className="text-[11px] font-normal text-slate-500">{r.sub}</p>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

interface QuickActionModalProps {
  db: GroupDatabase;
  open: boolean;
  initialAction?: QuickActionMode;
  onClose: () => void;
  onNavigate: (mod: AppModule) => void;
  onSubmitExpense: (payload: {
    businessUnitId: string;
    category: string;
    vendor: string;
    amount: number;
    paymentMode: CarpenterPaymentMethod;
    notes: string;
  }) => Promise<void>;
  onSubmitIncome: (payload: {
    businessUnitId: string;
    category: string;
    payer: string;
    amount: number;
    paymentMode: CarpenterPaymentMethod;
    referenceNo: string;
    notes: string;
  }) => Promise<void>;
  onSubmitLead: (payload: {
    name: string;
    phone: string;
    source: string;
    interestedSociety: string;
    preferredSize: string;
    budget: number;
    notes: string;
  }) => Promise<void>;
  onSubmitCustomer: (payload: {
    businessUnitId: string;
    name: string;
    phone: string;
    email: string;
    cnic: string;
    address: string;
    notes: string;
  }) => Promise<void>;
  onSubmitSupplier: (payload: {
    businessUnitId: string;
    name: string;
    contactPerson: string;
    phone: string;
    category: string;
    paymentTerms: string;
    payableBalance: number;
  }) => Promise<void>;
  onSubmitInventoryItem: (payload: {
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
  onSubmitRawMaterial: (payload: {
    businessUnitId: string;
    sku: string;
    name: string;
    unit: string;
    stockQty: number;
    reorderLevel: number;
    unitCost: number;
    supplierName: string;
  }) => Promise<void>;
  onSubmitEmployee: (payload: {
    name: string;
    designation: string;
    businessUnitId: string;
    role: UserRole;
    payType: EmployeeRecord['payType'];
    baseSalary: number;
  }) => Promise<void>;
}

export const QuickActionModal: React.FC<QuickActionModalProps> = ({
  db,
  open,
  initialAction = 'menu',
  onClose,
  onNavigate,
  onSubmitExpense,
  onSubmitIncome,
  onSubmitLead,
  onSubmitCustomer,
  onSubmitSupplier,
  onSubmitInventoryItem,
  onSubmitRawMaterial,
  onSubmitEmployee,
}) => {
  const expenseCategories = useMemo(
    () => (db.settings?.categories || []).filter((c) => c.scope === 'Expense').map((c) => c.name),
    [db.settings?.categories]
  );
  const incomeCategories = useMemo(
    () => (db.settings?.categories || []).filter((c) => c.scope === 'Income').map((c) => c.name),
    [db.settings?.categories]
  );
  const inventoryCategories = useMemo(
    () => (db.settings?.categories || []).filter((c) => c.scope === 'Inventory').map((c) => c.name),
    [db.settings?.categories]
  );

  const [actionType, setActionType] = useState<QuickActionMode>(initialAction);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Expense fields
  const [expUnit, setExpUnit] = useState(db.businessUnits[0]?.id || 'unit-re');
  const [expCategory, setExpCategory] = useState(expenseCategories[0] || 'Office & Utilities');
  const [expVendor, setExpVendor] = useState('');
  const [expAmount, setExpAmount] = useState('15000');
  const [expMode, setExpMode] = useState<CarpenterPaymentMethod>('Cash');
  const [expNotes, setExpNotes] = useState('');

  // Income fields
  const [incUnit, setIncUnit] = useState(db.businessUnits[0]?.id || 'unit-re');
  const [incCategory, setIncCategory] = useState(incomeCategories[0] || 'Consultancy & Commission');
  const [incPayer, setIncPayer] = useState('');
  const [incAmount, setIncAmount] = useState('45000');
  const [incMode, setIncMode] = useState<CarpenterPaymentMethod>('Bank');
  const [incRef, setIncRef] = useState('');

  // Customer fields
  const [custUnit, setCustUnit] = useState('unit-bag');
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custCnic, setCustCnic] = useState('');
  const [custAddress, setCustAddress] = useState('Lahore');

  // Supplier fields
  const [supUnit, setSupUnit] = useState('unit-bag');
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supCat, setSupCat] = useState('Polypropylene & Packaging');
  const [supPayable, setSupPayable] = useState('0');

  // Inventory item fields
  const [invUnit, setInvUnit] = useState('unit-bag');
  const [invSku, setInvSku] = useState('');
  const [invName, setInvName] = useState('');
  const [invCat, setInvCat] = useState(inventoryCategories[0] || 'Finished Bags Stock');
  const [invUnitLabel, setInvUnitLabel] = useState('Pcs');
  const [invQty, setInvQty] = useState('1500');
  const [invCost, setInvCost] = useState('30');
  const [invSale, setInvSale] = useState('45');

  // Raw Material fields
  const [rmUnitId, setRmUnitId] = useState('unit-bag');
  const [rmSku, setRmSku] = useState('');
  const [rmName, setRmName] = useState('');
  const [rmUnitLabel, setRmUnitLabel] = useState('Kg');
  const [rmQty, setRmQty] = useState('300');
  const [rmReorder, setRmReorder] = useState('150');
  const [rmCost, setRmCost] = useState('680');
  const [rmSupplier, setRmSupplier] = useState(db.suppliers[0]?.name || 'Faisalabad Polymers');

  // Staff fields
  const [empName, setEmpName] = useState('');
  const [empDesig, setEmpDesig] = useState('');
  const [empUnit, setEmpUnit] = useState(db.businessUnits[0]?.id || 'unit-re');
  const [empRole, setEmpRole] = useState<UserRole>('agent');
  const [empPayType, setEmpPayType] = useState<EmployeeRecord['payType']>('Fixed Monthly');
  const [empSalary, setEmpSalary] = useState('45000');

  // Lead fields
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadSociety, setLeadSociety] = useState(db.societies[0]?.name || 'Bahria Town Phase 8 Extension');
  const [leadSize, setLeadSize] = useState('10 Marla');

  useEffect(() => {
    if (open) {
      setActionType(initialAction);
      setError('');
    }
  }, [open, initialAction]);

  if (!open) return null;

  const resetAndClose = () => {
    setActionType('menu');
    setError('');
    onClose();
  };

  const TITLES: Record<QuickActionMode, string> = {
    menu: 'Quick Actions & Direct Add',
    customer: 'Add New Customer',
    supplier: 'Add New Supplier',
    inventory: 'Add Inventory Item',
    raw_material: 'Add Raw Material SKU',
    income: 'Record Income Voucher',
    expense: 'Record Expense Voucher',
    staff: 'Onboard Staff Member',
    lead: 'Quick Property Lead Capture',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="crystal-card w-full max-w-lg rounded-xl p-6 shadow-2xl my-8">
        <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800/70 pb-3">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {TITLES[actionType]}
          </h3>
          <button
            type="button"
            aria-label="Close quick actions"
            onClick={resetAndClose}
            className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {actionType === 'menu' && (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  ['customer', 'Add Customer', 'Register group or factory client'],
                  ['supplier', 'Add Supplier', 'Vendor directory & credit terms'],
                  ['income', 'Record Income', 'Cash or bank income voucher'],
                  ['expense', 'Record Expense', 'Operational voucher entry'],
                  ['inventory', 'Add Inventory Item', 'Finished stock & pricing'],
                  ['raw_material', 'Add Raw Material', 'Factory raw stock & BOM SKU'],
                  ['staff', 'Add Staff Member', 'Onboard workforce & payroll'],
                  ['lead', 'Add Property Lead', 'CRM funnel inquiry'],
                ] as const
              ).map(([mode, title, sub]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setActionType(mode)}
                  className="crystal-card crystal-hover text-start rounded-xl p-3 hover:border-[#5E72E4]/60 transition-all"
                >
                  <p className="text-xs font-bold text-slate-900 dark:text-white">{title}</p>
                  <p className="text-[11px] font-normal text-slate-500 mt-0.5">{sub}</p>
                </button>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800">
              <p className="text-[11px] font-bold text-slate-500 mb-2">New Orders & Bookings</p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('bag_factory');
                    resetAndClose();
                  }}
                  className="crystal-btn rounded-lg border border-emerald-600/30 bg-emerald-600/10 px-2.5 py-2 text-xs font-bold text-[#059669] dark:text-emerald-400 hover:bg-emerald-600/20"
                >
                  Bag Order & Blueprint
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('carpenter');
                    resetAndClose();
                  }}
                  className="crystal-btn rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Carpenter Order
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('real_estate');
                    resetAndClose();
                  }}
                  className="crystal-btn rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Plot Booking
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Customer Form */}
        {actionType === 'customer' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              setBusy(true);
              try {
                await onSubmitCustomer({
                  businessUnitId: custUnit,
                  name: custName,
                  phone: custPhone,
                  email: '',
                  cnic: custCnic,
                  address: custAddress,
                  notes: 'Added via Quick Action',
                });
                setCustName('');
                setCustPhone('');
                resetAndClose();
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
            className="mt-4 space-y-3"
          >
            <select
              aria-label="Customer Business Unit"
              value={custUnit}
              onChange={(e) => setCustUnit(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              {db.businessUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Customer / Brand Name"
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Phone (+92-300-...)"
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="CNIC / NTN (optional)"
                value={custCnic}
                onChange={(e) => setCustCnic(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
            </div>
            <input
              type="text"
              placeholder="City / Address"
              value={custAddress}
              onChange={(e) => setCustAddress(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            {error && <p className="text-xs font-bold text-red-600">{error}</p>}
            <div className="flex justify-between pt-2">
              <button type="button" onClick={() => setActionType('menu')} className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold">
                Back
              </button>
              <button type="submit" disabled={busy} className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white disabled:opacity-60">
                {busy ? 'Saving...' : 'Save Customer'}
              </button>
            </div>
          </form>
        )}

        {/* Supplier Form */}
        {actionType === 'supplier' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              setBusy(true);
              try {
                await onSubmitSupplier({
                  businessUnitId: supUnit,
                  name: supName,
                  contactPerson: supContact || supName,
                  phone: supPhone,
                  category: supCat,
                  paymentTerms: '15 Days Credit',
                  payableBalance: Number(supPayable) || 0,
                });
                setSupName('');
                setSupPhone('');
                resetAndClose();
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
            className="mt-4 space-y-3"
          >
            <select
              aria-label="Supplier Business Unit"
              value={supUnit}
              onChange={(e) => setSupUnit(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              {db.businessUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Supplier Company Name"
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Contact Person"
                value={supContact}
                onChange={(e) => setSupContact(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Phone"
                value={supPhone}
                onChange={(e) => setSupPhone(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Supply Category"
                value={supCat}
                onChange={(e) => setSupCat(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="number"
                min={0}
                placeholder="Opening Payable (PKR)"
                value={supPayable}
                onChange={(e) => setSupPayable(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
              />
            </div>
            {error && <p className="text-xs font-bold text-red-600">{error}</p>}
            <div className="flex justify-between pt-2">
              <button type="button" onClick={() => setActionType('menu')} className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold">
                Back
              </button>
              <button type="submit" disabled={busy} className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white disabled:opacity-60">
                {busy ? 'Saving...' : 'Save Supplier'}
              </button>
            </div>
          </form>
        )}

        {/* Inventory Item Form */}
        {actionType === 'inventory' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              setBusy(true);
              try {
                await onSubmitInventoryItem({
                  businessUnitId: invUnit,
                  sku: invSku,
                  name: invName,
                  category: invCat,
                  unit: invUnitLabel,
                  stockQty: Number(invQty) || 0,
                  reorderLevel: 100,
                  unitCost: Number(invCost) || 0,
                  salePrice: Number(invSale) || 0,
                });
                setInvSku('');
                setInvName('');
                resetAndClose();
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
            className="mt-4 space-y-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <select
                value={invUnit}
                onChange={(e) => setInvUnit(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                {db.businessUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
              <select
                value={invCat}
                onChange={(e) => setInvCat(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                {(inventoryCategories.length > 0 ? inventoryCategories : ['Finished Bags Stock']).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                required
                placeholder="SKU"
                value={invSku}
                onChange={(e) => setInvSku(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
              />
              <input
                type="text"
                required
                placeholder="Item Name"
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
                className="col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
            </div>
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
                value={invUnitLabel}
                onChange={(e) => setInvUnitLabel(e.target.value)}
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
            {error && <p className="text-xs font-bold text-red-600">{error}</p>}
            <div className="flex justify-between pt-2">
              <button type="button" onClick={() => setActionType('menu')} className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold">
                Back
              </button>
              <button type="submit" disabled={busy} className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white disabled:opacity-60">
                {busy ? 'Saving...' : 'Save Inventory Item'}
              </button>
            </div>
          </form>
        )}

        {/* Raw Material Form */}
        {actionType === 'raw_material' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              setBusy(true);
              try {
                await onSubmitRawMaterial({
                  businessUnitId: rmUnitId,
                  sku: rmSku,
                  name: rmName,
                  unit: rmUnitLabel,
                  stockQty: Number(rmQty) || 0,
                  reorderLevel: Number(rmReorder) || 100,
                  unitCost: Number(rmCost) || 0,
                  supplierName: rmSupplier,
                });
                setRmSku('');
                setRmName('');
                resetAndClose();
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
            className="mt-4 space-y-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <select
                value={rmUnitId}
                onChange={(e) => setRmUnitId(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                {db.businessUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="SKU (e.g. NW-90-WHT)"
                value={rmSku}
                onChange={(e) => setRmSku(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
              />
            </div>
            <input
              type="text"
              required
              placeholder="Raw Material Name"
              value={rmName}
              onChange={(e) => setRmName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-4 gap-2">
              <input
                type="number"
                placeholder="Qty"
                value={rmQty}
                onChange={(e) => setRmQty(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
              />
              <input
                type="text"
                placeholder="Unit"
                value={rmUnitLabel}
                onChange={(e) => setRmUnitLabel(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs"
              />
              <input
                type="number"
                placeholder="Reorder"
                value={rmReorder}
                onChange={(e) => setRmReorder(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
              />
              <input
                type="number"
                placeholder="Cost"
                value={rmCost}
                onChange={(e) => setRmCost(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
              />
            </div>
            <input
              type="text"
              placeholder="Supplier"
              value={rmSupplier}
              onChange={(e) => setRmSupplier(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            {error && <p className="text-xs font-bold text-red-600">{error}</p>}
            <div className="flex justify-between pt-2">
              <button type="button" onClick={() => setActionType('menu')} className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold">
                Back
              </button>
              <button type="submit" disabled={busy} className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white disabled:opacity-60">
                {busy ? 'Saving...' : 'Save Raw Material'}
              </button>
            </div>
          </form>
        )}

        {/* Income Form */}
        {actionType === 'income' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              setBusy(true);
              try {
                await onSubmitIncome({
                  businessUnitId: incUnit,
                  category: incCategory || incomeCategories[0] || 'Consultancy & Commission',
                  payer: incPayer,
                  amount: Number(incAmount) || 0,
                  paymentMode: incMode,
                  referenceNo: incRef,
                  notes: 'Recorded via Quick Action',
                });
                setIncPayer('');
                setIncRef('');
                resetAndClose();
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
            className="mt-4 space-y-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <select
                value={incUnit}
                onChange={(e) => setIncUnit(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                {db.businessUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
              <select
                value={incCategory}
                onChange={(e) => setIncCategory(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                {(incomeCategories.length > 0 ? incomeCategories : ['Consultancy & Commission']).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              required
              placeholder="Received From / Payer Name"
              value={incPayer}
              onChange={(e) => setIncPayer(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min={1}
                required
                placeholder="Amount (PKR)"
                value={incAmount}
                onChange={(e) => setIncAmount(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
              />
              <select
                aria-label="Income Payment Mode"
                value={incMode}
                onChange={(e) => setIncMode(e.target.value as CarpenterPaymentMethod)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs"
              >
                {CNC_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Ref #"
                value={incRef}
                onChange={(e) => setIncRef(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              />
            </div>
            {error && <p className="text-xs font-bold text-red-600">{error}</p>}
            <div className="flex justify-between pt-2">
              <button type="button" onClick={() => setActionType('menu')} className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold">
                Back
              </button>
              <button type="submit" disabled={busy} className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white disabled:opacity-60">
                {busy ? 'Saving...' : 'Post Income'}
              </button>
            </div>
          </form>
        )}

        {/* Expense Form */}
        {actionType === 'expense' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              setBusy(true);
              try {
                await onSubmitExpense({
                  businessUnitId: expUnit,
                  category: expCategory || expenseCategories[0] || 'Office & Utilities',
                  vendor: expVendor,
                  amount: Number(expAmount) || 0,
                  paymentMode: expMode,
                  notes: expNotes,
                });
                setExpVendor('');
                setExpNotes('');
                resetAndClose();
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
            className="mt-4 space-y-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="qa-exp-unit" className="block text-xs font-bold mb-1">
                  Business Unit
                </label>
                <select
                  id="qa-exp-unit"
                  value={expUnit}
                  onChange={(e) => setExpUnit(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                >
                  {db.businessUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="qa-exp-cat" className="block text-xs font-bold mb-1">
                  Category
                </label>
                <select
                  id="qa-exp-cat"
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                >
                  {(expenseCategories.length > 0 ? expenseCategories : ['Office & Utilities']).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <input
              id="qa-exp-vendor"
              type="text"
              required
              value={expVendor}
              onChange={(e) => setExpVendor(e.target.value)}
              placeholder="Payee / Vendor (e.g. LESCO / Al-Noor Hardware)"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                id="qa-exp-amt"
                type="number"
                min={1}
                required
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
              />
              <select
                id="qa-exp-mode"
                value={expMode}
                onChange={(e) => setExpMode(e.target.value as CarpenterPaymentMethod)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                {CNC_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              placeholder="Voucher notes (optional)"
              value={expNotes}
              onChange={(e) => setExpNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            {error && <p className="text-xs font-bold text-red-600">{error}</p>}
            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setActionType('menu')}
                className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={busy}
                className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white disabled:opacity-60"
              >
                {busy ? 'Saving...' : 'Submit Expense'}
              </button>
            </div>
          </form>
        )}

        {/* Staff Onboarding Form */}
        {actionType === 'staff' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              setBusy(true);
              try {
                await onSubmitEmployee({
                  name: empName,
                  designation: empDesig,
                  businessUnitId: empUnit,
                  role: empRole,
                  payType: empPayType,
                  baseSalary: Number(empSalary) || 45000,
                });
                setEmpName('');
                setEmpDesig('');
                resetAndClose();
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
            className="mt-4 space-y-3"
          >
            <input
              type="text"
              required
              placeholder="Employee Full Name"
              value={empName}
              onChange={(e) => setEmpName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Designation"
              value={empDesig}
              onChange={(e) => setEmpDesig(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={empUnit}
                onChange={(e) => setEmpUnit(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                {db.businessUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
              <select
                value={empRole}
                onChange={(e) => setEmpRole(e.target.value as UserRole)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="agent">Sales Agent</option>
                <option value="supervisor">Supervisor</option>
                <option value="storekeeper">Storekeeper</option>
                <option value="accountant">Accountant</option>
                <option value="manager">Manager</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={empPayType}
                onChange={(e) => setEmpPayType(e.target.value as EmployeeRecord['payType'])}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="Fixed Monthly">Fixed Monthly</option>
                <option value="Piece Rate">Piece Rate</option>
                <option value="Base + Commission">Base + Commission</option>
              </select>
              <input
                type="number"
                min={0}
                required
                placeholder="Base Salary (PKR)"
                value={empSalary}
                onChange={(e) => setEmpSalary(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
              />
            </div>
            {error && <p className="text-xs font-bold text-red-600">{error}</p>}
            <div className="flex justify-between pt-2">
              <button type="button" onClick={() => setActionType('menu')} className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold">
                Back
              </button>
              <button type="submit" disabled={busy} className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white disabled:opacity-60">
                {busy ? 'Saving...' : 'Save Staff'}
              </button>
            </div>
          </form>
        )}

        {/* Lead Form */}
        {actionType === 'lead' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              setBusy(true);
              try {
                await onSubmitLead({
                  name: leadName,
                  phone: leadPhone,
                  source: 'WhatsApp',
                  interestedSociety: leadSociety,
                  preferredSize: leadSize,
                  budget: 10000000,
                  notes: 'Captured via Quick Action',
                });
                setLeadName('');
                setLeadPhone('');
                resetAndClose();
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
            className="mt-4 space-y-3"
          >
            <input
              type="text"
              required
              placeholder="Client Name"
              value={leadName}
              onChange={(e) => setLeadName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Phone (+92-300-...)"
              value={leadPhone}
              onChange={(e) => setLeadPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={leadSociety}
                onChange={(e) => setLeadSociety(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={leadSize}
                onChange={(e) => setLeadSize(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
            </div>
            {error && <p className="text-xs font-bold text-red-600">{error}</p>}
            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setActionType('menu')}
                className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={busy}
                className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white disabled:opacity-60"
              >
                {busy ? 'Saving...' : 'Save Lead'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
