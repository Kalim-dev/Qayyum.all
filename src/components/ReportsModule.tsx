import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Download,
  FileDown,
  OctagonAlert,
  Plus,
  Printer,
  Search,
} from 'lucide-react';
import type { GroupDatabase, UserRole } from '../types/erp';
import {
  computeAllBusinessReport,
  computeExecutiveAuditReport,
  formatDateLocalized,
  formatPKR,
  sanitizeSpreadsheetCell,
  type AuditPeriodType,
} from '../utils/finance';
import { downloadExecutiveAuditPdf } from '../utils/pdfReport';

interface ReportsModuleProps {
  db: GroupDatabase;
  hijri: boolean;
  role: UserRole;
  onOpenQuickAdd: (mode: 'customer' | 'supplier' | 'inventory' | 'raw_material' | 'income' | 'expense') => void;
}

type ReportTab =
  | 'audit'
  | 'accounts'
  | 'orders'
  | 'clients'
  | 'leads'
  | 'inventory'
  | 'cnc_workshop'
  | 'workforce';

export const ReportsModule: React.FC<ReportsModuleProps> = ({
  db,
  hijri,
  role,
  onOpenQuickAdd,
}) => {
  const [tab, setTab] = useState<ReportTab>('audit');
  const [unitFilter, setUnitFilter] = useState<string>('all');
  const [period, setPeriod] = useState<AuditPeriodType>('monthly');
  const [refDate, setRefDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');

  const [ordersQuery, setOrdersQuery] = useState('');
  const [ordersDivision, setOrdersDivision] = useState<'all' | 'Real Estate' | 'Bag Factory' | 'Carpenter CNC'>('all');
  const [clientsQuery, setClientsQuery] = useState('');
  const [leadsQuery, setLeadsQuery] = useState('');
  const [pdfNotice, setPdfNotice] = useState('');

  const audit = useMemo(
    () =>
      computeExecutiveAuditReport(db, {
        unitFilter,
        period,
        refDate,
        dateFrom: period === 'custom' ? dateFrom || undefined : undefined,
        dateTo: period === 'custom' ? dateTo || undefined : undefined,
      }),
    [db, unitFilter, period, refDate, dateFrom, dateTo]
  );

  const report = useMemo(
    () =>
      computeAllBusinessReport(
        db,
        unitFilter,
        period === 'custom' ? dateFrom || undefined : undefined,
        period === 'custom' ? dateTo || undefined : undefined
      ),
    [db, unitFilter, period, dateFrom, dateTo]
  );

  const matchUnit = (id: string) => unitFilter === 'all' || id === unitFilter;
  const filteredSuppliers = (db.suppliers || []).filter((s) => matchUnit(s.businessUnitId));
  const filteredRawMaterials = db.rawMaterials.filter((m) => matchUnit(m.businessUnitId));
  const filteredInventory = (db.inventoryItems || []).filter((i) => matchUnit(i.businessUnitId));
  const filteredEmployees = db.employees.filter((e) => matchUnit(e.businessUnitId));

  const visibleOrders = useMemo(() => {
    const q = ordersQuery.trim().toLowerCase();
    return audit.unifiedOrders.filter((o) => {
      if (ordersDivision !== 'all' && o.division !== ordersDivision) return false;
      if (!q) return true;
      return (
        o.orderNo.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.summary.toLowerCase().includes(q) ||
        o.status.toLowerCase().includes(q)
      );
    });
  }, [audit.unifiedOrders, ordersDivision, ordersQuery]);

  const visibleClients = useMemo(() => {
    const q = clientsQuery.trim().toLowerCase();
    return audit.unifiedClients.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.businessUnitName.toLowerCase().includes(q)
      );
    });
  }, [audit.unifiedClients, clientsQuery]);

  const visibleLeads = useMemo(() => {
    const q = leadsQuery.trim().toLowerCase();
    return audit.leadsSummary.leads.filter((l) => {
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q) ||
        l.interestedSociety.toLowerCase().includes(q) ||
        l.stage.toLowerCase().includes(q)
      );
    });
  }, [audit.leadsSummary.leads, leadsQuery]);

  const canAdd = ['owner', 'manager', 'accountant', 'supervisor', 'storekeeper'].includes(role);

  const handleDownloadPdf = (mode: ReportTab | 'full_packet') => {
    const fileName = downloadExecutiveAuditPdf({
      db,
      unitFilter,
      period,
      refDate,
      dateFrom: period === 'custom' ? dateFrom || undefined : undefined,
      dateTo: period === 'custom' ? dateTo || undefined : undefined,
      mode,
    });
    setPdfNotice(`Downloaded PDF: ${fileName}`);
    setTimeout(() => setPdfNotice(''), 4000);
  };

  const handleExportCsv = () => {
    const rows: (string | number)[][] = [];
    if (tab === 'audit') {
      rows.push(['Business Code', 'Business Unit', 'Status', 'Orders', 'Revenue (PKR)', 'Collections (PKR)', 'Expenses (PKR)', 'Net Profit (PKR)', 'Cash+Bank (PKR)', 'Target %']);
      audit.unitAuditRows.forEach((u) =>
        rows.push([u.code, u.name, u.active ? 'Active' : 'Paused', u.ordersCount, u.revenue, u.collections, u.expenses, u.netProfit, u.liquidFunds, `${u.targetPct}%`])
      );
    } else if (tab === 'accounts') {
      rows.push(['Business Unit', 'Revenue (PKR)', 'Direct COGS (PKR)', 'Approved OpEx (PKR)', 'Net Profit (PKR)', 'Margin %']);
      report.pnl.unitRows.forEach((r) =>
        rows.push([r.unitName, r.revenue, r.directCogs, r.approvedOpex, r.netProfit, `${r.marginPct}%`])
      );
      rows.push([]);
      rows.push(['Date', 'Type', 'Party / Vendor', 'Category', 'Mode', 'Amount (PKR)']);
      report.incomes.forEach((i) => rows.push([i.date, 'Income', i.payer, i.category, i.paymentMode, i.amount]));
      report.expenses.forEach((e) => rows.push([e.date, 'Expense', e.vendor, e.category, e.paymentMode, e.amount]));
    } else if (tab === 'orders') {
      rows.push(['Order / Booking No', 'Division', 'Date', 'Customer', 'Phone', 'Summary', 'Total (PKR)', 'Paid (PKR)', 'Balance Due (PKR)', 'Status']);
      visibleOrders.forEach((o) =>
        rows.push([o.orderNo, o.division, o.date, o.customerName, o.customerPhone, o.summary, o.totalAmount, o.paidAmount, o.balanceDue, o.status])
      );
    } else if (tab === 'clients') {
      rows.push(['Client Name', 'Phone', 'Business Unit', 'Source', 'Orders', 'Total Billed (PKR)', 'Total Paid (PKR)', 'Balance Due (PKR)']);
      visibleClients.forEach((c) =>
        rows.push([c.name, c.phone, c.businessUnitName, c.source, c.ordersCount, c.totalBilled, c.totalPaid, c.balanceDue])
      );
    } else if (tab === 'leads') {
      rows.push(['Lead Name', 'Phone', 'Source', 'Interest / Society', 'Stage', 'Budget (PKR)', 'Next Follow-Up']);
      visibleLeads.forEach((l) =>
        rows.push([l.name, l.phone, l.source, l.interestedSociety, l.stage, l.budget, l.nextFollowUp])
      );
    } else if (tab === 'inventory') {
      rows.push(['SKU', 'Name', 'Kind', 'Stock Qty', 'Unit', 'Unit Cost', 'Total Valuation']);
      filteredInventory.forEach((i) =>
        rows.push([i.sku, i.name, 'Finished Inventory', i.stockQty, i.unit, i.unitCost, i.stockQty * i.unitCost])
      );
      filteredRawMaterials.forEach((m) =>
        rows.push([m.sku, m.name, 'Raw Material', m.stockQty, m.unit, m.unitCost, m.stockQty * m.unitCost])
      );
    } else if (tab === 'cnc_workshop') {
      const m = report.cncMonthly;
      rows.push(['Metric / Category', 'Value']);
      rows.push(['Orders Received', m.ordersReceived]);
      rows.push(['Orders Completed / Delivered', m.ordersCompleted]);
      rows.push(['Orders Pending', m.ordersPending]);
      rows.push(['Total Billed (PKR)', m.totalBilled]);
      rows.push(['Total Collected (PKR)', m.totalCollected]);
      rows.push(['Balance Remaining (PKR)', m.totalRemainingBalance]);
      rows.push(['Total Expenses (PKR)', m.totalExpenses]);
      rows.push(['Net Profit (PKR)', m.netProfit]);
    } else {
      rows.push(['Name', 'Designation', 'Unit', 'Pay Model', 'Base Salary', 'Advance', 'Net Payable', 'Attendance']);
      filteredEmployees.forEach((e) =>
        rows.push([
          e.name,
          e.designation,
          e.businessUnitId,
          e.payType,
          e.baseSalary,
          e.advanceBalance,
          e.baseSalary + e.pieceOrCommissionEarned - e.advanceBalance,
          e.attendanceStatusToday,
        ])
      );
    }

    const csv = rows.map((r) => r.map((c) => sanitizeSpreadsheetCell(c)).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${db.settings.brandName.toLowerCase().replace(/\s+/g, '-')}-${tab}-${period}-${refDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalExceptionsCount =
    audit.exceptions.overdueInstallments.length +
    audit.exceptions.pendingApprovals.length +
    audit.exceptions.lowStockItems.length +
    audit.exceptions.downMachines.length;

  return (
    <div className="space-y-5">
      {/* Audit Horizon & PDF Export Controls */}
      <div className="crystal-card rounded-2xl p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-[#E9ECEF] dark:border-white/15 bg-[#F8F9FA] dark:bg-[#051139] p-1">
              {(
                [
                  ['daily', 'Daily Audit'],
                  ['monthly', 'Monthly Audit'],
                  ['yearly', 'Yearly Audit'],
                  ['all', 'All Time'],
                  ['custom', 'Custom'],
                ] as const
              ).map(([p, label]) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`crystal-btn px-2.5 py-1.5 text-xs font-bold rounded-md whitespace-nowrap ${
                    period === p
                      ? 'bg-[#5E72E4] text-white shadow-xs'
                      : 'text-[#67748E] dark:text-[#A8B8D8] hover:text-[#344767] dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter report by business unit"
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/85 px-3 py-1.5 text-xs font-bold text-slate-900 dark:text-white focus:border-[#5E72E4] focus:outline-none"
            >
              <option value="all">All Businesses ({db.businessUnits.length})</option>
              {db.businessUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} · {u.name}
                </option>
              ))}
            </select>

            {period !== 'custom' && period !== 'all' && (
              <div className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-[#5E72E4]" />
                <input
                  type="date"
                  aria-label="Audit reference date"
                  value={refDate}
                  onChange={(e) => setRefDate(e.target.value || new Date().toISOString().slice(0, 10))}
                  className="rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/85 px-2.5 py-1.5 text-xs font-normal"
                />
              </div>
            )}

            {period === 'custom' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="date"
                  aria-label="Report start date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/85 px-2.5 py-1.5 text-xs font-normal"
                />
                <span className="text-xs font-bold text-slate-500">to</span>
                <input
                  type="date"
                  aria-label="Report end date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/85 px-2.5 py-1.5 text-xs font-normal"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleDownloadPdf(tab)}
              className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#2DCE89] hover:bg-[#24A46D] px-3 py-1.5 text-xs font-bold text-white shadow-xs whitespace-nowrap"
            >
              <FileDown className="h-3.5 w-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => handleDownloadPdf('full_packet')}
              className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-[#5E72E4]/35 bg-[#5E72E4]/10 hover:bg-[#5E72E4]/20 px-3 py-1.5 text-xs font-bold text-[#5E72E4] dark:text-[#8294F2] whitespace-nowrap"
            >
              <FileDown className="h-3.5 w-3.5" />
              Full Audit PDF
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/80 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] px-3.5 py-1.5 text-xs font-bold text-white whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              Print A4
            </button>
          </div>
        </div>

        {pdfNotice && (
          <p className="text-xs font-bold text-[#059669] dark:text-emerald-400">{pdfNotice}</p>
        )}
      </div>

      {/* Print Header */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4">
        <h2 className="text-lg font-bold">
          {db.settings.brandName} — {audit.activeSummary.label} ({audit.activeSummary.dateRangeLabel})
        </h2>
        <p className="text-xs font-normal text-slate-700">
          Generated {formatDateLocalized(new Date().toISOString().slice(0, 10), hijri)} · Scope:{' '}
          {unitFilter === 'all'
            ? `All Business Units (${db.businessUnits.length})`
            : db.businessUnits.find((u) => u.id === unitFilter)?.name}
        </p>
      </div>

      {/* Daily / Monthly / Yearly Comparative Audit Cards */}
      <section aria-label="Daily Monthly Yearly Comparison" className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {(
          [
            ['daily', audit.comparison.daily],
            ['monthly', audit.comparison.monthly],
            ['yearly', audit.comparison.yearly],
          ] as const
        ).map(([key, bucket]) => {
          const isSelected = period === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={`crystal-card crystal-hover text-left rounded-2xl p-4 transition-all ${
                isSelected ? 'ring-2 ring-[#5E72E4] dark:ring-[#8294F2]' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="text-xs font-bold uppercase tracking-wider text-[#5E72E4] dark:text-[#8294F2]">
                  {bucket.label}
                </strong>
                <span className="font-mono text-[11px] font-bold text-[#67748E] dark:text-[#A8B8D8]">
                  {bucket.dateRangeLabel}
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[11px] text-[#67748E] dark:text-[#A8B8D8]">Billed Sales</span>
                  <p className="font-mono font-bold text-[#344767] dark:text-white">{formatPKR(bucket.billedSales, true)}</p>
                </div>
                <div>
                  <span className="text-[11px] text-[#67748E] dark:text-[#A8B8D8]">Collections</span>
                  <p className="font-mono font-bold text-[#10B981] dark:text-emerald-400">{formatPKR(bucket.collections, true)}</p>
                </div>
                <div>
                  <span className="text-[11px] text-[#67748E] dark:text-[#A8B8D8]">Expenses & COGS</span>
                  <p className="font-mono font-bold text-[#FB6340] dark:text-amber-400">{formatPKR(bucket.expenses, true)}</p>
                </div>
                <div>
                  <span className="text-[11px] text-[#67748E] dark:text-[#A8B8D8]">Net Profit</span>
                  <p
                    className={`font-mono font-bold ${
                      bucket.netProfit >= 0 ? 'text-[#10B981] dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {formatPKR(bucket.netProfit, true)}
                  </p>
                </div>
              </div>
              <p className="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-white/10 text-[11px] font-bold text-[#67748E] dark:text-[#A8B8D8]">
                {bucket.ordersCount} Orders · {bucket.leadsCount} Leads · {bucket.inquiriesCount} Inquiries
              </p>
            </button>
          );
        })}
      </section>

      {/* Monitoring Navigation Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 no-print">
        {(
          [
            ['audit', `Daily / Monthly / Yearly Audit (${totalExceptionsCount} flags)`],
            ['accounts', 'Accounts & P&L'],
            ['orders', `All Orders (${audit.unifiedOrders.length})`],
            ['clients', `Clients & Khata (${audit.unifiedClients.length})`],
            ['leads', `Leads & Inquiries (${audit.leadsSummary.leads.length})`],
            ['inventory', 'Inventory & Suppliers'],
            ['cnc_workshop', 'Q&A CNC Monthly'],
            ['workforce', 'Workforce & Payroll'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`crystal-btn rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap ${
              tab === id
                ? 'bg-[#5E72E4] text-white shadow-sm'
                : 'crystal-card text-slate-800 dark:text-slate-200 hover:bg-white/90 dark:hover:bg-slate-800/80'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: DAILY / MONTHLY / YEARLY EXECUTIVE AUDIT */}
      {tab === 'audit' && (
        <div className="space-y-4">
          <div className="crystal-card overflow-x-auto rounded-xl">
            <div className="crystal-card-header px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-900 dark:text-white">
                Multi-Business Unit Accountability ({audit.activeSummary.label}: {audit.activeSummary.dateRangeLabel})
              </span>
              <span className="font-mono font-bold text-[#5E72E4] dark:text-[#8294F2]">
                {audit.unitAuditRows.length} Business Units Tracked
              </span>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="crystal-card-header text-slate-700 dark:text-slate-200 font-bold">
                <tr>
                  <th className="px-4 py-3 font-bold">Business Unit</th>
                  <th className="px-4 py-3 font-bold text-right">Orders</th>
                  <th className="px-4 py-3 font-bold text-right">Billed Revenue</th>
                  <th className="px-4 py-3 font-bold text-right">Collections</th>
                  <th className="px-4 py-3 font-bold text-right">Expenses</th>
                  <th className="px-4 py-3 font-bold text-right">Net Profit</th>
                  <th className="px-4 py-3 font-bold text-right">Cash + Bank</th>
                  <th className="px-4 py-3 font-bold text-right">Target %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {audit.unitAuditRows.map((u) => (
                  <tr key={u.unitId} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                      {u.code} · {u.name}
                      <span className="block text-[11px] font-normal text-slate-500">
                        {u.active ? 'Active' : 'Paused'} · {u.ownershipPercent}% Equity
                        {u.partnerName ? ` · Partner: ${u.partnerName}` : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">{u.ordersCount}</td>
                    <td className="px-4 py-3 text-right font-mono">{formatPKR(u.revenue)}</td>
                    <td className="px-4 py-3 text-right font-mono text-[#059669] dark:text-emerald-400">
                      {formatPKR(u.collections)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-amber-700 dark:text-amber-400">
                      {formatPKR(u.expenses)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono font-bold ${
                        u.netProfit >= 0 ? 'text-[#059669] dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {formatPKR(u.netProfit)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold">{formatPKR(u.liquidFunds)}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold">{u.targetPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Operational Exceptions */}
            <div className="crystal-card rounded-xl overflow-hidden">
              <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white flex items-center justify-between">
                <span>Operational Audit Exceptions ({totalExceptionsCount})</span>
                {totalExceptionsCount === 0 && (
                  <span className="inline-flex items-center gap-1 text-[#059669]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Nominal
                  </span>
                )}
              </div>
              <div className="p-4 space-y-2.5 text-xs max-h-72 overflow-y-auto">
                {totalExceptionsCount === 0 && (
                  <p className="text-slate-500 py-4 text-center">No overdue installments, low stock, or pending approvals.</p>
                )}
                {audit.exceptions.overdueInstallments.map((ov, idx) => (
                  <div key={`${ov.bookingNo}-${idx}`} className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800 pb-2">
                    <div>
                      <span className="font-bold text-red-600 dark:text-red-400 inline-flex items-center gap-1">
                        <OctagonAlert className="h-3.5 w-3.5" /> Overdue Installment
                      </span>
                      <p className="font-bold text-slate-800 dark:text-slate-200">{ov.bookingNo} · {ov.clientName}</p>
                      <p className="text-[11px] text-slate-500">Due {formatDateLocalized(ov.dueDate, hijri)}</p>
                    </div>
                    <span className="font-mono font-bold text-red-600">{formatPKR(ov.dueAmount)}</span>
                  </div>
                ))}
                {audit.exceptions.pendingApprovals.map((ap) => (
                  <div key={ap.id} className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800 pb-2">
                    <div>
                      <span className="font-bold text-amber-600 inline-flex items-center gap-1">
                        <AlertTriangle className="h-3.5 w-3.5" /> Pending {ap.type}
                      </span>
                      <p className="font-bold text-slate-800 dark:text-slate-200">{ap.title}</p>
                      <p className="text-[11px] text-slate-500">Requested by {ap.requestedBy}</p>
                    </div>
                    <span className="font-mono font-bold">{formatPKR(ap.amount)}</span>
                  </div>
                ))}
                {audit.exceptions.lowStockItems.map((st, idx) => (
                  <div key={`${st.sku}-${idx}`} className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800 pb-2">
                    <div>
                      <span className="font-bold text-amber-600">Low Stock Alert</span>
                      <p className="font-bold text-slate-800 dark:text-slate-200">{st.sku} · {st.name}</p>
                    </div>
                    <span className="font-mono font-bold">{st.stockQty} / {st.reorderLevel}</span>
                  </div>
                ))}
                {audit.exceptions.downMachines.map((m) => (
                  <div key={m.id} className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800 pb-2">
                    <div>
                      <span className="font-bold text-red-600">CNC {m.status}</span>
                      <p className="font-bold text-slate-800 dark:text-slate-200">{m.name}</p>
                      <p className="text-[11px] text-slate-500">{m.lastDowntimeReason || 'Scheduled maintenance'}</p>
                    </div>
                    <span className="font-mono text-[11px]">{m.nextMaintenanceDate}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Audited Actions Log */}
            <div className="crystal-card rounded-xl overflow-hidden">
              <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white">
                Period System Audit Trail ({audit.auditLogs.length})
              </div>
              <div className="p-4 divide-y divide-slate-200/70 dark:divide-slate-800 text-xs max-h-72 overflow-y-auto">
                {audit.auditLogs.length === 0 ? (
                  <p className="text-slate-500 py-4 text-center">No audited user actions recorded in this period.</p>
                ) : (
                  audit.auditLogs.slice(0, 30).map((log) => (
                    <div key={log.id} className="py-2 flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-slate-900 dark:text-white">{log.action}</span>{' '}
                        <span className="text-slate-600 dark:text-slate-300">· {log.details}</span>
                        <span className="block text-[11px] text-slate-500">
                          {log.userName} ({log.role}) · {log.module}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">
                        {log.timestamp.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ACCOUNTS, P&L & CASHFLOW */}
      {tab === 'accounts' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="crystal-card rounded-xl p-4">
              <strong className="text-xs font-bold text-[#67748E] dark:text-[#A8B8D8]">Consolidated Revenue</strong>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#344767] dark:text-white">{formatPKR(report.pnl.totals.revenue, true)}</p>
            </div>
            <div className="crystal-card rounded-xl p-4">
              <strong className="text-xs font-bold text-[#67748E] dark:text-[#A8B8D8]">Group Net Profit</strong>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#10B981] dark:text-emerald-400">{formatPKR(report.pnl.totals.netProfit, true)}</p>
            </div>
            <div className="crystal-card rounded-xl p-4">
              <strong className="text-xs font-bold text-[#67748E] dark:text-[#A8B8D8]">Cashflow In (Incomes + Receipts)</strong>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#10B981] dark:text-emerald-400">{formatPKR(report.totalIncomesCashflow, true)}</p>
            </div>
            <div className="crystal-card rounded-xl p-4">
              <strong className="text-xs font-bold text-[#67748E] dark:text-[#A8B8D8]">Approved Expenses</strong>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">{formatPKR(report.totalApprovedExpenses, true)}</p>
            </div>
          </div>

          <div className="crystal-card overflow-x-auto rounded-xl">
            <div className="crystal-card-header px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-900 dark:text-white">
                All-Business Profit & Loss + Monthly Target Achievement
              </span>
              <span className="font-mono font-bold text-slate-600 dark:text-slate-300">
                Trial Balance: Dr {formatPKR(report.pnl.totalDebits, true)} = Cr {formatPKR(report.pnl.totalCredits, true)}
              </span>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="crystal-card-header text-slate-700 dark:text-slate-200 font-bold">
                <tr>
                  <th className="px-4 py-3 font-bold">Business Unit</th>
                  <th className="px-4 py-3 font-bold text-right">Revenue</th>
                  <th className="px-4 py-3 font-bold text-right">Direct COGS</th>
                  <th className="px-4 py-3 font-bold text-right">Approved OpEx</th>
                  <th className="px-4 py-3 font-bold text-right">Net Profit</th>
                  <th className="px-4 py-3 font-bold text-right">Target Achievement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {report.pnl.unitRows.map((row) => {
                  const unit = db.businessUnits.find((u) => u.id === row.unitId);
                  const target = unit?.monthlyTarget || 1;
                  const targetPct = Math.min(100, Math.round((row.revenue / target) * 100));
                  return (
                    <tr key={row.unitId} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                        {row.unitName}
                        <span className="block text-[11px] font-normal text-slate-500 dark:text-slate-400">
                          Ownership {unit?.ownershipPercent ?? 100}% · Margin {row.marginPct}%
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-normal">{formatPKR(row.revenue)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-normal">{formatPKR(row.directCogs)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-normal">{formatPKR(row.approvedOpex)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#059669] dark:text-emerald-400">
                        {formatPKR(row.netProfit)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold">
                        {targetPct}% of {formatPKR(target, true)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {canAdd && (
            <div className="flex flex-wrap items-center justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => onOpenQuickAdd('income')}
                className="crystal-btn inline-flex items-center gap-1 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] px-3 py-1.5 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add Income
              </button>
              <button
                type="button"
                onClick={() => onOpenQuickAdd('expense')}
                className="crystal-btn inline-flex items-center gap-1 rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/80 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <Plus className="h-3.5 w-3.5" /> Add Expense
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="crystal-card overflow-x-auto rounded-xl">
              <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white">
                Incomes & Receipts ({report.incomes.length + report.receipts.length})
              </div>
              <table className="w-full text-left text-xs">
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {report.incomes.map((inc) => (
                    <tr key={inc.id}>
                      <td className="px-4 py-2.5 font-normal text-slate-500">{formatDateLocalized(inc.date, hijri)}</td>
                      <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                        {inc.payer}
                        <span className="block text-[11px] font-normal text-slate-500">{inc.category}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-[#059669] dark:text-emerald-400">
                        + {formatPKR(inc.amount)}
                      </td>
                    </tr>
                  ))}
                  {report.receipts.map((rcp) => (
                    <tr key={rcp.id}>
                      <td className="px-4 py-2.5 font-normal text-slate-500">{formatDateLocalized(rcp.date, hijri)}</td>
                      <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                        {rcp.receiptNo}
                        <span className="block text-[11px] font-normal text-slate-500">Property Receipt · {rcp.method}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-[#059669] dark:text-emerald-400">
                        + {formatPKR(rcp.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="crystal-card overflow-x-auto rounded-xl">
              <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white">
                Operating Expenses ({report.expenses.length})
              </div>
              <table className="w-full text-left text-xs">
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {report.expenses.map((exp) => (
                    <tr key={exp.id}>
                      <td className="px-4 py-2.5 font-normal text-slate-500">{formatDateLocalized(exp.date, hijri)}</td>
                      <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                        {exp.vendor}
                        <span className="block text-[11px] font-normal text-slate-500">{exp.category} · {exp.status}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-amber-700 dark:text-amber-400">
                        - {formatPKR(exp.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: UNIFIED ALL-ORDERS MONITOR */}
      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="crystal-card rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ordersQuery}
                  onChange={(e) => setOrdersQuery(e.target.value)}
                  placeholder="Search order #, customer, item..."
                  className="rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/85 pl-8 pr-3 py-1.5 text-xs w-64"
                />
              </div>
              <select
                aria-label="Filter orders by division"
                value={ordersDivision}
                onChange={(e) => setOrdersDivision(e.target.value as typeof ordersDivision)}
                className="rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/85 px-3 py-1.5 text-xs font-bold"
              >
                <option value="all">All Divisions</option>
                <option value="Real Estate">Real Estate Bookings</option>
                <option value="Bag Factory">Bag Factory Orders</option>
                <option value="Carpenter CNC">Carpenter / Q&A CNC Orders</option>
              </select>
            </div>
            <div className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300">
              Bag Blueprint Reuse: {report.blueprintReuseRatePct}% ({report.repeatBlueprintOrders}/{report.bagOrdersCount})
            </div>
          </div>

          <div className="crystal-card overflow-x-auto rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="crystal-card-header text-slate-700 dark:text-slate-200 font-bold">
                <tr>
                  <th className="px-4 py-3 font-bold">Order / Booking</th>
                  <th className="px-4 py-3 font-bold">Division</th>
                  <th className="px-4 py-3 font-bold">Date</th>
                  <th className="px-4 py-3 font-bold">Customer & Scope</th>
                  <th className="px-4 py-3 font-bold text-right">Total</th>
                  <th className="px-4 py-3 font-bold text-right">Paid</th>
                  <th className="px-4 py-3 font-bold text-right">Balance Due</th>
                  <th className="px-4 py-3 font-bold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {visibleOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono font-bold text-slate-900 dark:text-white">{o.orderNo}</td>
                    <td className="px-4 py-2.5 font-bold text-[#5E72E4] dark:text-[#8294F2]">{o.division}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-500">{formatDateLocalized(o.date, hijri)}</td>
                    <td className="px-4 py-2.5">
                      <span className="font-bold text-slate-900 dark:text-white">{o.customerName}</span>
                      <span className="block text-[11px] text-slate-500">{o.summary}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">{formatPKR(o.totalAmount)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#059669] dark:text-emerald-400">{formatPKR(o.paidAmount)}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-amber-700 dark:text-amber-400">{formatPKR(o.balanceDue)}</td>
                    <td className="px-4 py-2.5 text-right font-bold">{o.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: UNIFIED CLIENTS & KHATA DIRECTORY */}
      {tab === 'clients' && (
        <div className="space-y-4">
          <div className="crystal-card rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={clientsQuery}
                onChange={(e) => setClientsQuery(e.target.value)}
                placeholder="Search client name, phone, business..."
                className="rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/85 pl-8 pr-3 py-1.5 text-xs w-72"
              />
            </div>
            {canAdd && (
              <button
                type="button"
                onClick={() => onOpenQuickAdd('customer')}
                className="crystal-btn inline-flex items-center gap-1 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] px-3 py-1.5 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add Customer
              </button>
            )}
          </div>

          <div className="crystal-card overflow-x-auto rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="crystal-card-header text-slate-700 dark:text-slate-200 font-bold">
                <tr>
                  <th className="px-4 py-3 font-bold">Client Name</th>
                  <th className="px-4 py-3 font-bold">Phone</th>
                  <th className="px-4 py-3 font-bold">Business Unit & Source</th>
                  <th className="px-4 py-3 font-bold text-right">Orders</th>
                  <th className="px-4 py-3 font-bold text-right">Total Billed</th>
                  <th className="px-4 py-3 font-bold text-right">Total Paid</th>
                  <th className="px-4 py-3 font-bold text-right">Balance Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {visibleClients.map((c) => (
                  <tr key={c.key} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">{c.name}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-400">{c.phone}</td>
                    <td className="px-4 py-2.5">
                      <span className="font-bold text-slate-800 dark:text-slate-200">{c.businessUnitName}</span>
                      <span className="block text-[11px] text-slate-500">{c.source}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">{c.ordersCount}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{formatPKR(c.totalBilled)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#059669] dark:text-emerald-400">{formatPKR(c.totalPaid)}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-amber-700 dark:text-amber-400">
                      {formatPKR(c.balanceDue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: LEADS & WEBSITE INQUIRIES */}
      {tab === 'leads' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="crystal-card rounded-xl p-4">
              <strong className="text-xs font-bold text-[#67748E] dark:text-[#A8B8D8]">Leads in Period</strong>
              <p className="mt-1 text-lg font-bold font-mono">{audit.leadsSummary.leads.length}</p>
            </div>
            <div className="crystal-card rounded-xl p-4">
              <strong className="text-xs font-bold text-[#67748E] dark:text-[#A8B8D8]">Booking Conversion Rate</strong>
              <p className="mt-1 text-lg font-bold font-mono text-[#10B981] dark:text-emerald-400">
                {audit.leadsSummary.conversionRatePct}%
              </p>
            </div>
            <div className="crystal-card rounded-xl p-4">
              <strong className="text-xs font-bold text-[#67748E] dark:text-[#A8B8D8]">Active Pipeline Budget</strong>
              <p className="mt-1 text-lg font-bold font-mono">{formatPKR(audit.leadsSummary.totalPipelineBudget, true)}</p>
            </div>
            <div className="crystal-card rounded-xl p-4">
              <strong className="text-xs font-bold text-[#67748E] dark:text-[#A8B8D8]">Overdue Follow-Ups</strong>
              <p className="mt-1 text-lg font-bold font-mono text-red-600 dark:text-red-400">
                {audit.leadsSummary.overdueFollowUpsCount}
              </p>
            </div>
          </div>

          <div className="crystal-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {Object.entries(audit.leadsSummary.stageCounts).map(([stage, count]) => (
                <span
                  key={stage}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-bold"
                >
                  {stage}: <strong className="font-mono text-[#5E72E4]">{count}</strong>
                </span>
              ))}
            </div>
            <div className="relative no-print">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={leadsQuery}
                onChange={(e) => setLeadsQuery(e.target.value)}
                placeholder="Search leads..."
                className="rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/85 pl-8 pr-3 py-1.5 text-xs w-56"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="crystal-card overflow-x-auto rounded-xl">
              <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white">
                CRM Leads Pipeline ({visibleLeads.length})
              </div>
              <table className="w-full text-left text-xs">
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {visibleLeads.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                        {l.name}
                        <span className="block text-[11px] font-normal text-slate-500">
                          {l.phone} · {l.source} · {l.interestedSociety}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <span className="font-bold text-[#5E72E4]">{l.stage}</span>
                        <span className="block font-mono text-[11px] text-slate-500">
                          {l.budget > 0 ? formatPKR(l.budget, true) : 'No budget'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="crystal-card overflow-x-auto rounded-xl">
              <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white">
                Public Website Quote Inquiries ({audit.leadsSummary.inquiries.length})
              </div>
              <table className="w-full text-left text-xs">
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {audit.leadsSummary.inquiries.length === 0 ? (
                    <tr>
                      <td className="px-4 py-6 text-center text-slate-500">
                        No public website quote inquiries recorded in this period.
                      </td>
                    </tr>
                  ) : (
                    audit.leadsSummary.inquiries.map((inq) => (
                      <tr key={inq.id}>
                        <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                          {inq.name} · {inq.division}
                          <span className="block text-[11px] font-normal text-slate-500">
                            {inq.phone} · {inq.subject}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-[#5E72E4]">
                          {inq.status}
                          <span className="block font-mono text-[11px] font-normal text-slate-400">
                            {formatDateLocalized(inq.createdAt, hijri)}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: INVENTORY, RAW MATERIALS & SUPPLIERS */}
      {tab === 'inventory' && (
        <div className="space-y-4">
          {canAdd && (
            <div className="flex flex-wrap items-center justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => onOpenQuickAdd('inventory')}
                className="crystal-btn inline-flex items-center gap-1 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] px-3 py-1.5 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add Inventory Item
              </button>
              <button
                type="button"
                onClick={() => onOpenQuickAdd('raw_material')}
                className="crystal-btn inline-flex items-center gap-1 rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/80 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <Plus className="h-3.5 w-3.5" /> Add Raw Material
              </button>
              <button
                type="button"
                onClick={() => onOpenQuickAdd('supplier')}
                className="crystal-btn inline-flex items-center gap-1 rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/80 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <Plus className="h-3.5 w-3.5" /> Add Supplier
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="crystal-card overflow-x-auto rounded-xl">
              <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white">
                Finished Inventory ({filteredInventory.length}) · {formatPKR(report.finishedInventoryValue)}
              </div>
              <table className="w-full text-left text-xs">
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {filteredInventory.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                        {item.name}
                        <span className="block text-[11px] font-mono font-normal text-slate-500">{item.sku} · {item.category}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-normal">
                        {item.stockQty} {item.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold">
                        {formatPKR(item.stockQty * item.unitCost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="crystal-card overflow-x-auto rounded-xl">
              <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white">
                Suppliers Directory ({filteredSuppliers.length}) · Payables {formatPKR(report.supplierPayables)}
              </div>
              <table className="w-full text-left text-xs">
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {filteredSuppliers.map((sup) => (
                    <tr key={sup.id}>
                      <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                        {sup.name}
                        <span className="block text-[11px] font-normal text-slate-500">
                          {sup.category} · {sup.phone} ({sup.paymentTerms})
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-amber-700 dark:text-amber-400">
                        {formatPKR(sup.payableBalance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="crystal-card overflow-x-auto rounded-xl">
            <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white">
              Raw Materials Stock Ledger ({filteredRawMaterials.length}) · {formatPKR(report.rawMaterialValue)}
            </div>
            <table className="w-full text-left text-xs">
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {filteredRawMaterials.map((mat) => (
                  <tr key={mat.id}>
                    <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                      {mat.name}
                      <span className="block text-[11px] font-mono font-normal text-slate-500">
                        {mat.sku} · Supplier: {mat.supplierName}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-normal">
                      {mat.stockQty} {mat.unit}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold">
                      {formatPKR(mat.stockQty * mat.unitCost)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 7: Q&A CNC WORKSHOP MONTHLY EXECUTIVE REPORT */}
      {tab === 'cnc_workshop' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="crystal-card rounded-xl p-4">
              <p className="text-xs font-normal text-slate-500">Orders Received / Completed / Pending</p>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {report.cncMonthly.ordersReceived} / {report.cncMonthly.ordersCompleted} / {report.cncMonthly.ordersPending}
              </p>
            </div>
            <div className="crystal-card rounded-xl p-4">
              <p className="text-xs font-normal text-slate-500">Total CNC Billed</p>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {formatPKR(report.cncMonthly.totalBilled)}
              </p>
            </div>
            <div className="crystal-card rounded-xl p-4">
              <p className="text-xs font-normal text-slate-500">Collected vs Remaining Balance</p>
              <p className="mt-1 text-sm font-bold font-mono tabular-nums text-[#059669] dark:text-emerald-400">
                {formatPKR(report.cncMonthly.totalCollected)}
              </p>
              <p className="text-[11px] font-bold font-mono text-amber-700 dark:text-amber-400">
                Due: {formatPKR(report.cncMonthly.totalRemainingBalance)}
              </p>
            </div>
            <div className="crystal-card rounded-xl p-4">
              <p className="text-xs font-normal text-slate-500">CNC Net Profit (After Expenses)</p>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#059669] dark:text-emerald-400">
                {formatPKR(report.cncMonthly.netProfit)}
              </p>
              <p className="text-[11px] font-normal text-slate-500">
                Expenses: {formatPKR(report.cncMonthly.totalExpenses)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="crystal-card overflow-x-auto rounded-xl">
              <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white">
                CNC Workshop Expense Breakdown (9 Heads)
              </div>
              <table className="w-full text-left text-xs">
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {Object.entries(report.cncMonthly.expenseByCategory).map(([category, amt]) => (
                    <tr key={category}>
                      <td className="px-4 py-2 font-bold text-slate-800 dark:text-slate-200">{category}</td>
                      <td className="px-4 py-2 text-right font-mono font-bold text-slate-900 dark:text-white">
                        {formatPKR(amt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="crystal-card overflow-x-auto rounded-xl">
              <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white">
                CNC Payment Channels & Machine Telemetry
              </div>
              <table className="w-full text-left text-xs">
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  <tr>
                    <td className="px-4 py-2 font-bold">Cash Collections</td>
                    <td className="px-4 py-2 text-right font-mono font-bold text-[#059669] dark:text-emerald-400">
                      {formatPKR(report.cncMonthly.incomeByMethod.Cash || 0)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-bold">Bank Transfers</td>
                    <td className="px-4 py-2 text-right font-mono font-bold text-[#5E72E4] dark:text-sky-400">
                      {formatPKR(report.cncMonthly.incomeByMethod.Bank || 0)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-bold">JazzCash</td>
                    <td className="px-4 py-2 text-right font-mono font-bold text-[#059669] dark:text-emerald-400">
                      {formatPKR(report.cncMonthly.incomeByMethod.JazzCash || 0)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-bold">Easypaisa</td>
                    <td className="px-4 py-2 text-right font-mono font-bold text-[#059669] dark:text-emerald-400">
                      {formatPKR(report.cncMonthly.incomeByMethod.Easypaisa || 0)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-bold">Machine Runtime / Downtime</td>
                    <td className="px-4 py-2 text-right font-mono font-bold">
                      {report.cncMonthly.machineStats.totalRuntimeHours} hrs run · {report.cncMonthly.machineStats.totalDowntimeHours} hrs down
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-bold">Daily Machine Production Output</td>
                    <td className="px-4 py-2 text-right font-mono font-bold">
                      {report.cncMonthly.machineStats.totalOutputSqFt} sq.ft
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-bold">Tool Bit Changes / Repairs / Electricity</td>
                    <td className="px-4 py-2 text-right font-mono font-bold">
                      {report.cncMonthly.machineStats.toolChangesCount} bits · {report.cncMonthly.machineStats.repairsCount} repairs · {formatPKR(report.cncMonthly.machineStats.totalElectricityCost)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: WORKFORCE & PAYROLL */}
      {tab === 'workforce' && (
        <div className="crystal-card overflow-x-auto rounded-xl">
          <div className="crystal-card-header px-4 py-3 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-900 dark:text-white">
              Workforce Attendance & Payroll Summary ({filteredEmployees.length} Staff · Monthly Total {formatPKR(report.monthlyPayrollTotal, true)})
            </span>
            <span className="font-mono font-bold text-[#059669] dark:text-emerald-400">
              Present: {report.presentCount} / {report.workforceCount}
            </span>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="crystal-card-header text-slate-700 dark:text-slate-200 font-bold">
              <tr>
                <th className="px-4 py-2.5 font-bold">Employee</th>
                <th className="px-4 py-2.5 font-bold">Unit</th>
                <th className="px-4 py-2.5 font-bold">Status</th>
                <th className="px-4 py-2.5 font-bold text-right">Net Monthly Pay</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {filteredEmployees.map((emp) => (
                <tr key={emp.id}>
                  <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                    {emp.name}
                    <span className="block text-[11px] font-normal text-slate-500">{emp.designation}</span>
                  </td>
                  <td className="px-4 py-2.5 font-normal text-slate-600 dark:text-slate-400">
                    {db.businessUnits.find((u) => u.id === emp.businessUnitId)?.name || emp.businessUnitId}
                  </td>
                  <td className="px-4 py-2.5 font-normal">{emp.attendanceStatusToday}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold">
                    {formatPKR(emp.baseSalary + emp.pieceOrCommissionEarned - emp.advanceBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
