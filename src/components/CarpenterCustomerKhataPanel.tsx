import React, { useMemo, useState } from 'react';
import { BookOpen, Edit3, Plus, Printer, Receipt, Search } from 'lucide-react';
import type { CarpenterPaymentRecord, CustomerRecord, GroupDatabase } from '../types/erp';
import {
  computeChronologicalCustomerLedger,
  formatDateLocalized,
  formatPKR,
} from '../utils/finance';

interface CarpenterCustomerKhataPanelProps {
  db: GroupDatabase;
  hijri: boolean;
  canCreate: boolean;
  canEdit: boolean;
  selectedCustomer: { id?: string; name: string; phone?: string };
  onSelectCustomer: (c: { id?: string; name: string; phone?: string }) => void;
  onAddCustomer: (payload: {
    name: string;
    phone: string;
    address: string;
    notes?: string;
  }) => Promise<void>;
  onUpdateCustomer: (
    id: string,
    payload: { name: string; phone: string; address: string; notes?: string }
  ) => Promise<void>;
  onDeleteCustomer: (id: string) => Promise<void>;
  onOpenPrintKhata: (c: { id?: string; name: string; phone?: string }) => void;
  onOpenPaymentReceipt: (payment: CarpenterPaymentRecord) => void;
}

export const CarpenterCustomerKhataPanel: React.FC<CarpenterCustomerKhataPanelProps> = ({
  db,
  hijri,
  canCreate,
  canEdit,
  selectedCustomer,
  onSelectCustomer,
  onAddCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
  onOpenPrintKhata,
  onOpenPaymentReceipt,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [showAddCust, setShowAddCust] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const cncCustomers = useMemo(() => {
    const map = new Map<
      string,
      { id?: string; code: string; name: string; phone: string; address: string; raw?: CustomerRecord }
    >();
    for (const c of (db.customers || []).filter((cu) => cu.businessUnitId === 'unit-carp')) {
      map.set(c.name.trim().toLowerCase(), {
        id: c.id,
        code: c.customerCode || 'CUST-CNC',
        name: c.name,
        phone: c.phone,
        address: c.address,
        raw: c,
      });
    }
    for (const o of db.carpenterOrders || []) {
      const key = o.customerName.trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          id: o.customerId,
          code: 'CUST-ORD',
          name: o.customerName,
          phone: o.customerPhone,
          address: o.siteAddress,
        });
      }
    }
    const list = Array.from(map.values());
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q)
    );
  }, [db.customers, db.carpenterOrders, searchQuery]);

  const khata = useMemo(
    () =>
      computeChronologicalCustomerLedger(
        db,
        selectedCustomer.name,
        selectedCustomer.phone,
        dateFrom || undefined,
        dateTo || undefined,
        selectedCustomer.id
      ),
    [db, selectedCustomer, dateFrom, dateTo]
  );

  const openEditModal = () => {
    const profile = (db.customers || []).find(
      (c) =>
        c.id === selectedCustomer.id ||
        (c.businessUnitId === 'unit-carp' &&
          c.name.trim().toLowerCase() === khata.customerName.trim().toLowerCase())
    );
    if (!profile) return;
    setEditingCustomer(profile);
    setEditName(profile.name);
    setEditPhone(profile.phone);
    setEditAddress(profile.address);
    setEditNotes(profile.notes || '');
  };

  return (
    <div className="space-y-4">
      {/* Top Customer Directory Bar + Search */}
      <div className="crystal-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#4F46E5] dark:text-[#A5B4FC]" />
              Customer Khata &amp; Chronological Ledger (گاہکوں کا کھاتہ)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Search by name, mobile, or Customer ID ({cncCustomers.length} Q&amp;A CNC customers)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                aria-label="Search customer khata"
                placeholder="Name, phone or CUST ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs font-bold w-56"
              />
            </div>
            {canCreate && (
              <button
                type="button"
                onClick={() => setShowAddCust(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#047857] hover:bg-[#047857] px-3 py-1.5 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Customer
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {cncCustomers.map((c) => {
            const cKhata = computeChronologicalCustomerLedger(db, c.name, c.phone, undefined, undefined, c.id);
            const active =
              c.name.trim().toLowerCase() === selectedCustomer.name.trim().toLowerCase();
            return (
              <button
                key={`${c.code}-${c.name}`}
                type="button"
                onClick={() => onSelectCustomer({ id: c.id, name: c.name, phone: c.phone })}
                className={`text-left rounded-lg border p-3 transition ${
                  active
                    ? 'border-[#4F46E5] bg-blue-50/70 dark:bg-blue-950/30 ring-1 ring-[#4F46E5]'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold text-[#4F46E5] dark:text-[#A5B4FC]">{c.code}</span>
                  <span className="text-[10px] font-bold text-slate-500">
                    {cKhata.totalOrdersCount} Orders
                  </span>
                </div>
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate mt-0.5">
                  {c.name}
                </p>
                <p className="text-[11px] font-normal text-slate-500 truncate">{c.phone}</p>
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-slate-400">
                    Due:{' '}
                    <span
                      className={`font-mono font-bold ${cKhata.balanceDue > 0 ? 'text-red-600' : 'text-[#047857]'}`}
                    >
                      {formatPKR(cKhata.balanceDue)}
                    </span>
                  </span>
                  {cKhata.creditBalance > 0 && (
                    <span className="font-mono font-bold text-[#4F46E5] dark:text-[#A5B4FC]">
                      Cr: {formatPKR(cKhata.creditBalance)}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Customer Account Ledger Sheet */}
      <div className="crystal-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-blue-100 dark:bg-blue-950 px-2 py-0.5 font-mono text-[11px] font-bold text-[#4F46E5] dark:text-[#A5B4FC]">
                {khata.customerCode}
              </span>
              <h4 className="text-base font-bold text-slate-900 dark:text-white">
                {khata.customerName}
              </h4>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Mobile: {khata.customerPhone || '-'} · Address: {khata.address} · Reg: {khata.createdAt}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && khata.customerId && (
              <button
                type="button"
                onClick={openEditModal}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Customer
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onOpenPrintKhata({
                  id: khata.customerId,
                  name: khata.customerName,
                  phone: khata.customerPhone,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3.5 py-1.5 text-xs font-bold text-white"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Export Khata Statement
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-500 font-bold">Total Work (کل کام)</p>
            <p className="text-base font-mono font-bold text-slate-900 dark:text-white mt-0.5">
              {formatPKR(khata.totalWorkAmount)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-500 font-bold">Advance (ایڈوانس)</p>
            <p className="text-base font-mono font-bold text-[#047857] mt-0.5">
              {formatPKR(khata.advanceTotal)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-500 font-bold">Further Paid (مزید ادائیگی)</p>
            <p className="text-base font-mono font-bold text-[#047857] mt-0.5">
              {formatPKR(khata.furtherPaymentsTotal)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-500 font-bold">Remaining Balance (بقایا)</p>
            <p
              className={`text-base font-mono font-bold mt-0.5 ${khata.balanceDue > 0 ? 'text-red-600' : 'text-[#047857]'}`}
            >
              {formatPKR(khata.balanceDue)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-500 font-bold">Credit Carry-Forward</p>
            <p className="text-base font-mono font-bold text-[#4F46E5] dark:text-[#A5B4FC] mt-0.5">
              {formatPKR(khata.creditBalance)}
            </p>
          </div>
        </div>

        {/* Date Range Filter for Statement */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-700 dark:text-slate-200">
            Chronological Account Statement (Debit / Credit / Running Balance)
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-slate-500 font-bold">From:</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
            />
            <label className="text-slate-500 font-bold">To:</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
            />
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                className="rounded border border-slate-300 dark:border-slate-700 px-2 py-1 font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 font-bold">
              <tr>
                <th className="px-3 py-2.5 font-bold">Date</th>
                <th className="px-3 py-2.5 font-bold">Ref #</th>
                <th className="px-3 py-2.5 font-bold">Type &amp; Method</th>
                <th className="px-3 py-2.5 font-bold">Description</th>
                <th className="px-3 py-2.5 font-bold text-right">Debit (Bill)</th>
                <th className="px-3 py-2.5 font-bold text-right">Credit (Paid)</th>
                <th className="px-3 py-2.5 font-bold text-right">Running Balance</th>
                <th className="px-3 py-2.5 font-bold text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-normal">
              {khata.openingBalance !== 0 && (
                <tr className="bg-slate-50/70 dark:bg-slate-900/40 font-bold">
                  <td colSpan={6} className="px-3 py-2 text-right">
                    Opening Balance Prior to {dateFrom}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">{formatPKR(khata.openingBalance)}</td>
                  <td />
                </tr>
              )}
              {khata.rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-4 text-center text-slate-500">
                    No ledger entries in this range.
                  </td>
                </tr>
              ) : (
                khata.rows.map((r) => {
                  const matchedPay = r.paymentId
                    ? khata.payments.find((p) => p.id === r.paymentId)
                    : undefined;
                  return (
                    <tr key={r.id}>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {formatDateLocalized(r.date, hijri)}
                      </td>
                      <td className="px-3 py-2 font-mono font-bold text-[#4F46E5] dark:text-[#A5B4FC]">{r.refNo}</td>
                      <td className="px-3 py-2 font-bold">
                        {r.type}
                        {r.method ? (
                          <span className="ml-1 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px]">
                            {r.method}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2">{r.description}</td>
                      <td className="px-3 py-2 text-right font-mono">
                        {r.debit > 0 ? formatPKR(r.debit) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-[#047857]">
                        {r.credit > 0 ? formatPKR(r.credit) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold">
                        {formatPKR(r.runningBalance)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {matchedPay && (
                          <button
                            type="button"
                            onClick={() => onOpenPaymentReceipt(matchedPay)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-[11px] font-bold text-[#4F46E5] dark:text-[#A5B4FC] hover:bg-blue-50 dark:hover:bg-slate-800"
                          >
                            <Receipt className="h-3 w-3" />
                            Receipt
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Customer Modal */}
      {showAddCust && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="crystal-card w-full max-w-md p-6">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Add Q&amp;A CNC Customer
            </h3>
            <form
              className="mt-4 space-y-3 text-xs"
              onSubmit={async (e) => {
                e.preventDefault();
                await onAddCustomer({
                  name: newName,
                  phone: newPhone,
                  address: newAddress || 'Lahore',
                  notes: newNotes,
                });
                onSelectCustomer({ name: newName, phone: newPhone });
                setShowAddCust(false);
                setNewName('');
                setNewPhone('');
                setNewAddress('');
                setNewNotes('');
              }}
            >
              <div>
                <label className="block font-bold mb-1">Customer Name *</label>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Haji Boota Woodworks"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Mobile Number *</label>
                <input
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+92-300-1234567"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Complete Address</label>
                <input
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="Shop / Site Address"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Notes</label>
                <input
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Optional reference notes"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddCust(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#047857] px-4 py-1.5 text-xs font-bold text-white"
                >
                  Save Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Customer Modal */}
      {editingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="crystal-card w-full max-w-md p-6">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Edit Customer ({editingCustomer.customerCode || editingCustomer.id})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Updates profile metadata safely without altering historical orders or payments.
            </p>
            <form
              className="mt-4 space-y-3 text-xs"
              onSubmit={async (e) => {
                e.preventDefault();
                await onUpdateCustomer(editingCustomer.id, {
                  name: editName,
                  phone: editPhone,
                  address: editAddress,
                  notes: editNotes,
                });
                onSelectCustomer({ id: editingCustomer.id, name: editName, phone: editPhone });
                setEditingCustomer(null);
              }}
            >
              <div>
                <label className="block font-bold mb-1">Customer Name *</label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Mobile Number *</label>
                <input
                  required
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Address</label>
                <input
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Notes</label>
                <input
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = window.confirm(
                      `Delete customer "${editingCustomer.name}" from the CNC directory? Existing orders are kept.`
                    );
                    if (!ok) return;
                    await onDeleteCustomer(editingCustomer.id);
                    setEditingCustomer(null);
                    onSelectCustomer({ name: '', phone: '' });
                  }}
                  className="rounded-lg border border-red-200 dark:border-red-900 px-3 py-1.5 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  Delete Customer
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingCustomer(null)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#4F46E5] px-4 py-1.5 text-xs font-bold text-white"
                  >
                    Save Profile
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
