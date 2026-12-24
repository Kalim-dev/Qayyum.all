import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  DollarSign,
  Plus,
  Receipt,
  RotateCcw,
} from 'lucide-react';
import type {
  CarpenterPaymentMethod,
  CarpenterPaymentRecord,
  ExpenseRecord,
  GroupDatabase,
  UserRole,
} from '../types/erp';
import {
  CNC_EXPENSE_CATEGORIES,
  CNC_PAYMENT_METHODS,
  computeCncPeriodAnalytics,
  formatDateLocalized,
  formatPKR,
} from '../utils/finance';

interface CarpenterFinanceAnalyticsPanelProps {
  db: GroupDatabase;
  hijri: boolean;
  role: UserRole;
  canCreate: boolean;
  onCreateExpense: (payload: {
    category: string;
    vendor: string;
    paidTo?: string;
    orderId?: string;
    machineId?: string;
    receiptAttachmentName?: string;
    amount: number;
    paymentMode: CarpenterPaymentMethod;
    date: string;
    notes: string;
  }) => Promise<void>;
  onReverseExpense: (expenseId: string, reason: string) => Promise<void>;
  onOpenPaymentReceipt: (payment: CarpenterPaymentRecord) => void;
}

const TODAY_ISO = new Date().toISOString().slice(0, 10);

export const CarpenterFinanceAnalyticsPanel: React.FC<CarpenterFinanceAnalyticsPanelProps> = ({
  db,
  hijri,
  role,
  canCreate,
  onCreateExpense,
  onReverseExpense,
  onOpenPaymentReceipt,
}) => {
  const [period, setPeriod] = useState<'today' | 'month' | 'year' | 'all' | 'custom'>('all');
  const [customFrom, setCustomFrom] = useState('2026-11-01');
  const [customTo, setCustomTo] = useState(TODAY_ISO);
  const [methodFilter, setMethodFilter] = useState('all');

  // Active Expense categories from Settings (preserving CNC standard categories fallback)
  const expenseCategories = useMemo(() => {
    const activeFromSettings = (db.settings.categories || [])
      .filter((c) => c.scope === 'Expense' && c.active !== false)
      .map((c) => c.name);
    const merged = Array.from(new Set([...CNC_EXPENSE_CATEGORIES, ...activeFromSettings]));
    return merged;
  }, [db.settings.categories]);

  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expCategory, setExpCategory] = useState(expenseCategories[0] || 'MDF Sheet Purchase');
  const [expVendor, setExpVendor] = useState('');
  const [expPaidTo, setExpPaidTo] = useState('');
  const [expOrderId, setExpOrderId] = useState('');
  const [expMachineId, setExpMachineId] = useState('');
  const [expReceiptName, setExpReceiptName] = useState('');
  const [expAmount, setExpAmount] = useState('12000');
  const [expPayMode, setExpPayMode] = useState<CarpenterPaymentMethod>('Cash');
  const [expDate, setExpDate] = useState(TODAY_ISO);
  const [expNotes, setExpNotes] = useState('');

  const [reverseTarget, setReverseTarget] = useState<ExpenseRecord | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [errBanner, setErrBanner] = useState('');
  const [busy, setBusy] = useState(false);

  const refDate = db.carpenterPayments?.[0]?.date || db.carpenterOrders?.[0]?.orderDate || TODAY_ISO;
  const analytics = useMemo(
    () =>
      computeCncPeriodAnalytics(
        db,
        period,
        customFrom || undefined,
        customTo || undefined,
        refDate
      ),
    [db, period, customFrom, customTo, refDate]
  );

  const carpPayments = useMemo(() => {
    const list = db.carpenterPayments || [];
    if (methodFilter === 'all') return list;
    return list.filter((p) => p.method === methodFilter);
  }, [db.carpenterPayments, methodFilter]);

  const carpExpenses = useMemo(
    () => db.expenses.filter((e) => e.businessUnitId === 'unit-carp'),
    [db.expenses]
  );

  const canReverse = ['owner', 'manager', 'accountant'].includes(role);
  const maxChartVal = useMemo(() => {
    let mx = 1000;
    for (const pt of analytics.timeSeries) {
      mx = Math.max(mx, pt.collections, pt.expenses, pt.billing);
    }
    return mx;
  }, [analytics.timeSeries]);

  return (
    <div className="space-y-4">
      {/* Period Selector & Expense CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="crystal-card inline-flex flex-wrap items-center rounded-xl p-1 gap-1">
          {(
            [
              ['today', 'Today'],
              ['month', 'This Month'],
              ['year', 'This Year'],
              ['all', 'All Time'],
              ['custom', 'Custom Range'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                period === key
                  ? 'bg-[#4F46E5] text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800/70'
              }`}
            >
              {label}
            </button>
          ))}
          {period === 'custom' && (
            <div className="flex items-center gap-1.5 px-2 text-xs">
              <input
                type="date"
                aria-label="Analytics custom start date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono"
              />
              <span className="font-bold">to</span>
              <input
                type="date"
                aria-label="Analytics custom end date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono"
              />
            </div>
          )}
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setErrBanner('');
              setShowExpenseModal(true);
            }}
            className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3.5 py-2 text-xs font-bold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            + Record CNC Expense
          </button>
        )}
      </div>

      {/* Period Financial KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="crystal-card rounded-xl p-3.5">
          <p className="text-[11px] font-bold text-slate-500">Order Billing</p>
          <p className="mt-1 text-base font-bold font-mono">{formatPKR(analytics.orderBilling)}</p>
        </div>
        <div className="crystal-card rounded-xl p-3.5">
          <p className="text-[11px] font-bold text-slate-500">Payments Received</p>
          <p className="mt-1 text-base font-bold font-mono text-[#047857]">
            {formatPKR(analytics.paymentsReceived)}
          </p>
        </div>
        <div className="crystal-card rounded-xl p-3.5">
          <p className="text-[11px] font-bold text-slate-500">Outstanding Due</p>
          <p className="mt-1 text-base font-bold font-mono text-amber-700 dark:text-amber-400">
            {formatPKR(analytics.outstandingBalance)}
          </p>
        </div>
        <div className="crystal-card rounded-xl p-3.5">
          <p className="text-[11px] font-bold text-slate-500">Expenses Paid (Net)</p>
          <p className="mt-1 text-base font-bold font-mono text-red-600 dark:text-red-400">
            {formatPKR(analytics.expensesPaid)}
          </p>
        </div>
        <div className="crystal-card rounded-xl p-3.5">
          <p className="text-[11px] font-bold text-slate-500">Net Cash Flow</p>
          <p className="mt-1 text-base font-bold font-mono text-[#4F46E5] dark:text-[#A5B4FC]">
            {formatPKR(analytics.netCashFlow)}
          </p>
        </div>
        <div className="crystal-card rounded-xl p-3.5">
          <p className="text-[11px] font-bold text-slate-500">Net Profit (Accrual)</p>
          <p className="mt-1 text-base font-bold font-mono text-[#047857]">
            {formatPKR(analytics.netProfit)}
          </p>
        </div>
      </div>

      {/* Explicit Financial Definitions Callout */}
      <div className="crystal-card rounded-xl p-3.5 text-xs flex flex-wrap gap-x-6 gap-y-1.5 items-center bg-blue-50/50 dark:bg-slate-900/60">
        <span className="font-bold text-[#4F46E5] dark:text-[#A5B4FC] flex items-center gap-1.5">
          <BookOpen className="h-3.5 w-3.5" />
          Financial Definitions:
        </span>
        <span>
          <span className="font-bold">Order Billing</span> = total quoted/invoiced jobs
        </span>
        <span>
          <span className="font-bold">Payments Received</span> = actual cash/bank/mobile collections (unpaid balances excluded)
        </span>
        <span>
          <span className="font-bold">Net Cash Flow</span> = Payments Received minus Approved Expenses (net of reversals)
        </span>
      </div>

      {/* Charts & Breakdown Row (Real DB-Computed SVG Charts) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="crystal-card rounded-xl p-4 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <BarChart3 className="h-4 w-4 text-[#4F46E5] dark:text-[#A5B4FC]" />
              Collections vs Expenses Trend (DB-Computed)
            </h4>
            <div className="flex items-center gap-3 text-[11px] font-bold">
              <span className="text-[#047857]">■ Collections</span>
              <span className="text-red-600">■ Expenses</span>
            </div>
          </div>

          {analytics.timeSeries.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              No transactions recorded inside this selected period.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <svg
                viewBox={`0 0 ${Math.max(420, analytics.timeSeries.length * 64)} 150`}
                className="w-full h-40"
                role="img"
                aria-label="Collections versus expenses trend chart"
              >
                {analytics.timeSeries.map((pt, idx) => {
                  const xBase = 24 + idx * 60;
                  const colH = Math.max(4, Math.round((pt.collections / maxChartVal) * 95));
                  const expH = Math.max(4, Math.round((pt.expenses / maxChartVal) * 95));
                  return (
                    <g key={pt.date}>
                      <rect
                        x={xBase}
                        y={115 - colH}
                        width={18}
                        height={colH}
                        rx={3}
                        fill="#047857"
                      />
                      <rect
                        x={xBase + 22}
                        y={115 - expH}
                        width={18}
                        height={expH}
                        rx={3}
                        fill="#dc2626"
                      />
                      <text
                        x={xBase + 20}
                        y={135}
                        textAnchor="middle"
                        fontSize="9"
                        fill="#64748b"
                      >
                        {pt.date.slice(5)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>

        {/* Method Split + Work Type Revenue */}
        <div className="crystal-card rounded-xl p-4 space-y-3">
          <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <DollarSign className="h-4 w-4 text-[#047857]" />
            Method Totals &amp; Work Types
          </h4>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {CNC_PAYMENT_METHODS.map((m) => (
              <div key={m} className="rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-2">
                <p className="text-[11px] font-bold text-slate-500">{m}</p>
                <p className="font-mono font-bold text-slate-900 dark:text-white">
                  {formatPKR(analytics.methodTotals[m] || 0)}
                </p>
              </div>
            ))}
          </div>
          {(analytics.methodTotals['JazzCash / Easypaisa'] || 0) > 0 && (
            <p className="text-[11px] text-slate-500 font-mono">
              Legacy Combined Receipts: {formatPKR(analytics.methodTotals['JazzCash / Easypaisa'])}
            </p>
          )}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-2 space-y-1.5 text-xs">
            {analytics.workTypeBreakdown.slice(0, 5).map((wt) => {
              const pct =
                analytics.orderBilling > 0
                  ? Math.round((wt.total / analytics.orderBilling) * 100)
                  : 0;
              return (
                <div key={wt.label}>
                  <div className="flex justify-between font-bold text-[11px]">
                    <span>{wt.label} ({wt.count})</span>
                    <span className="font-mono">{formatPKR(wt.total)} ({pct}%)</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Payments & Expenses Side-by-Side Ledgers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Payments Ledger */}
        <div className="crystal-card overflow-x-auto rounded-xl">
          <div className="crystal-card-header px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Payments &amp; Collections Ledger ({carpPayments.length})
            </span>
            <select
              aria-label="Filter payments by method"
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-bold"
            >
              <option value="all">All Methods</option>
              {CNC_PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 font-bold">
              <tr>
                <th className="px-3 py-2 font-bold">Receipt &amp; Date</th>
                <th className="px-3 py-2 font-bold">Customer &amp; Method</th>
                <th className="px-3 py-2 font-bold text-right">Amount</th>
                <th className="px-3 py-2 font-bold text-right">Voucher</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
              {carpPayments.map((p) => (
                <tr key={p.id}>
                  <td className="px-3 py-2">
                    <span className="font-mono font-bold text-[#4F46E5] dark:text-[#A5B4FC]">{p.receiptNo}</span>
                    <span className="block text-[11px] text-slate-500">
                      {formatDateLocalized(p.date, hijri)}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span className="font-bold">{p.customerName}</span>
                    <span className="block text-[11px] text-slate-500">
                      {p.orderNo} · {p.method} ({p.paymentType})
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-bold text-[#047857]">
                    {formatPKR(p.amount)}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => onOpenPaymentReceipt(p)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Receipt className="h-3 w-3 text-[#4F46E5] dark:text-[#A5B4FC]" />
                      Receipt
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Workshop Expenses + Auditable Reversal */}
        <div className="crystal-card overflow-x-auto rounded-xl">
          <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white">
            Workshop Expenses &amp; Reversals ({carpExpenses.length})
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 font-bold">
              <tr>
                <th className="px-3 py-2 font-bold">Voucher &amp; Category</th>
                <th className="px-3 py-2 font-bold">Vendor / Notes</th>
                <th className="px-3 py-2 font-bold text-right">Amount</th>
                <th className="px-3 py-2 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
              {carpExpenses.map((e) => (
                <tr key={e.id} className={e.isReversal ? 'bg-red-50/40 dark:bg-red-950/20' : ''}>
                  <td className="px-3 py-2">
                    <span className="font-mono font-bold text-[#4F46E5] dark:text-[#A5B4FC]">{e.expenseNo || e.id}</span>
                    <span className="block font-bold">{e.category}</span>
                    <span className="block text-[11px] text-slate-500">
                      {formatDateLocalized(e.date, hijri)} · {e.paymentMode}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span className="font-bold">{e.vendor}</span>
                    <span className="block text-[11px] text-slate-500">{e.notes}</span>
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-mono font-bold ${
                      e.amount < 0 ? 'text-[#047857]' : 'text-red-600'
                    }`}
                  >
                    {formatPKR(e.amount)}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    {e.reversedByExpenseId ? (
                      <span className="text-[11px] font-bold text-slate-500">Reversed</span>
                    ) : e.isReversal ? (
                      <span className="text-[11px] font-bold text-red-700">Reversal</span>
                    ) : canReverse ? (
                      <button
                        type="button"
                        onClick={() => {
                          setReverseTarget(e);
                          setReverseReason('');
                          setErrBanner('');
                        }}
                        className="inline-flex items-center gap-1 rounded border border-red-300 dark:border-red-800 px-2 py-1 text-[11px] font-bold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reverse
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">{e.status}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Record CNC Expense */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Record Q&amp;A CNC Expense
            </h3>
            {errBanner && (
              <p className="mt-2 text-xs font-bold text-red-600">{errBanner}</p>
            )}
            <form
              className="mt-4 space-y-3 text-xs"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setErrBanner('');
                try {
                  await onCreateExpense({
                    category: expCategory,
                    vendor: expVendor,
                    paidTo: expPaidTo.trim() || undefined,
                    orderId: expOrderId || undefined,
                    machineId: expMachineId || undefined,
                    receiptAttachmentName: expReceiptName.trim() || undefined,
                    amount: Number(expAmount) || 0,
                    paymentMode: expPayMode,
                    date: expDate,
                    notes: expNotes,
                  });
                  setShowExpenseModal(false);
                  setExpVendor('');
                  setExpPaidTo('');
                  setExpNotes('');
                } catch (err) {
                  setErrBanner((err as Error).message || 'Could not record expense.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <div>
                <label className="block font-bold mb-1">Expense Category (Settings-Managed)</label>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-bold"
                >
                  {expenseCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="Vendor / Supplier *"
                  value={expVendor}
                  onChange={(e) => setExpVendor(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
                <input
                  placeholder="Paid To (Person / Account)"
                  value={expPaidTo}
                  onChange={(e) => setExpPaidTo(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Amount"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                />
                <select
                  value={expPayMode}
                  onChange={(e) => setExpPayMode(e.target.value as CarpenterPaymentMethod)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-bold"
                >
                  {CNC_PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={expOrderId}
                  onChange={(e) => setExpOrderId(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                >
                  <option value="">General Workshop (No Order)</option>
                  {db.carpenterOrders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderNo} — {o.customerName}
                    </option>
                  ))}
                </select>
                <select
                  value={expMachineId}
                  onChange={(e) => setExpMachineId(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                >
                  <option value="">No Specific Machine</option>
                  {db.cncMachines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                placeholder="Receipt Filename / Ref # (optional)"
                value={expReceiptName}
                onChange={(e) => setExpReceiptName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                placeholder="Notes"
                value={expNotes}
                onChange={(e) => setExpNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] text-white font-bold">
                  {busy ? 'Saving...' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Auditable Expense Reversal */}
      {reverseTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="crystal-card w-full max-w-sm rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Reverse Expense — {reverseTarget.expenseNo || reverseTarget.id}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {reverseTarget.category} ({reverseTarget.vendor}) · {formatPKR(reverseTarget.amount)}. Posts an offsetting reversal entry without deleting history.
            </p>
            {errBanner && <p className="mt-2 text-xs font-bold text-red-600">{errBanner}</p>}
            <form
              className="mt-4 space-y-3 text-xs"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setErrBanner('');
                try {
                  await onReverseExpense(reverseTarget.id, reverseReason.trim());
                  setReverseTarget(null);
                } catch (err) {
                  setErrBanner((err as Error).message || 'Reversal failed.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <div>
                <label className="block font-bold mb-1">Mandatory Reversal Reason *</label>
                <input
                  required
                  minLength={3}
                  placeholder="e.g. Duplicate entry or wrong vendor bill"
                  value={reverseReason}
                  onChange={(e) => setReverseReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReverseTarget(null)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="crystal-btn px-4 py-2 rounded-lg bg-red-600 text-white font-bold">
                  {busy ? 'Reversing...' : 'Confirm Reversal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
