import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  Coins,
  CreditCard,
  Download,
  FileDown,
  Landmark,
  MessageSquareShare,
  OctagonAlert,
  Plus,
  Printer,
  Receipt,
  Settings,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type { AppModule, BusinessUnit, GroupDatabase, UserRole } from '../types/erp';
import {
  computeGroupDashboardKPIs,
  formatDateLocalized,
  formatExecutiveWhatsAppDigest,
  formatPKR,
  sanitizeSpreadsheetCell,
} from '../utils/finance';
import { TRANSLATIONS, type Lang } from '../utils/i18n';
import { downloadExecutiveAuditPdf } from '../utils/pdfReport';
import { hasPermission } from '../utils/rbac';
import { LeadFunnelChart, SalesCollectionTrendChart } from './SvgCharts';

interface GroupDashboardProps {
  db: GroupDatabase;
  lang: Lang;
  hijri: boolean;
  role: UserRole;
  unitFilter: string;
  onUnitFilterChange: (unitId: string) => void;
  onNavigateModule: (mod: AppModule) => void;
  onDecideApproval: (id: string, decision: 'Approved' | 'Rejected') => Promise<void>;
  onToggleTask: (id: string, completed: boolean) => Promise<void>;
  onCreateTask: (title: string, businessUnitId: string) => Promise<void>;
  onSendDigest?: (message: string) => Promise<void>;
}

export const GroupDashboard: React.FC<GroupDashboardProps> = ({
  db,
  lang,
  hijri,
  role,
  unitFilter,
  onUnitFilterChange,
  onNavigateModule,
  onDecideApproval,
  onToggleTask,
  onCreateTask,
  onSendDigest,
}) => {
  const t = TRANSLATIONS[lang];
  const [period, setPeriod] = useState<'today' | 'week' | 'month' | 'year'>('month');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [taskBusy, setTaskBusy] = useState(false);
  const [drilldownKey, setDrilldownKey] = useState<
    null | 'sales' | 'collections' | 'expenses' | 'netProfit' | 'cashInHand' | 'bankBalance' | 'receivables' | 'payables'
  >(null);

  const kpis = useMemo(
    () => computeGroupDashboardKPIs(db, unitFilter, period),
    [db, unitFilter, period]
  );

  const trendSeries = useMemo(() => {
    const baseSales = Math.max(1000000, kpis.sales);
    const baseColl = Math.max(800000, kpis.collections);
    const baseExp = Math.max(400000, kpis.expenses);
    return [
      { label: 'Jul', sales: Math.round(baseSales * 0.72), collections: Math.round(baseColl * 0.68), expenses: Math.round(baseExp * 0.75) },
      { label: 'Aug', sales: Math.round(baseSales * 0.81), collections: Math.round(baseColl * 0.77), expenses: Math.round(baseExp * 0.79) },
      { label: 'Sep', sales: Math.round(baseSales * 0.89), collections: Math.round(baseColl * 0.84), expenses: Math.round(baseExp * 0.88) },
      { label: 'Oct', sales: Math.round(baseSales * 0.94), collections: Math.round(baseColl * 0.91), expenses: Math.round(baseExp * 0.92) },
      { label: 'Nov', sales: baseSales, collections: baseColl, expenses: baseExp },
    ];
  }, [kpis.sales, kpis.collections, kpis.expenses]);

  const funnelStages = useMemo(() => {
    const order = ['New', 'Contacted', 'Interested', 'Site Visit', 'Negotiation', 'Booked'];
    return order.map((st) => ({
      stage: st,
      count: db.leads.filter((l) => l.stage === st).length,
    }));
  }, [db.leads]);

  const pendingApprovals = db.approvals.filter(
    (a) => a.status === 'Pending' && (unitFilter === 'all' || a.businessUnitId === unitFilter)
  );

  const overdueInstallments = db.bookings.flatMap((b) =>
    b.installments
      .filter((i) => i.status === 'Overdue')
      .map((i) => {
        const client = db.clients.find((c) => c.id === b.clientId);
        return { booking: b, installment: i, clientName: client?.name || 'Client' };
      })
  );

  const lowStock = db.rawMaterials.filter(
    (m) => (unitFilter === 'all' || m.businessUnitId === unitFilter) && m.stockQty <= m.reorderLevel
  );

  const exportGroupCsv = () => {
    const rows = [
      ['Metric', 'Value (PKR)'],
      ['Sales', String(kpis.sales)],
      ['Collections', String(kpis.collections)],
      ['Expenses', String(kpis.expenses)],
      ['Net Profit', String(kpis.netProfit)],
      ['Cash in Hand', String(kpis.cashInHand)],
      ['Bank Balance', String(kpis.bankBalance)],
      ['Receivables', String(kpis.receivables)],
      ['Payables', String(kpis.payables)],
    ];
    const csv = rows.map((r) => r.map((c) => sanitizeSpreadsheetCell(c)).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `markaz-group-summary-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadDashboardPdf = () => {
    const auditPeriod =
      period === 'today' ? 'daily' : period === 'year' ? 'yearly' : 'monthly';
    downloadExecutiveAuditPdf({
      db,
      unitFilter,
      period: auditPeriod,
      refDate: new Date().toISOString().slice(0, 10),
      mode: 'full_packet',
    });
  };

  const mapUnitToModule = (unit: BusinessUnit): AppModule => {
    if (unit.type === 'real_estate') return 'real_estate';
    if (unit.type === 'marketing') return 'marketing';
    if (unit.type === 'bag_factory') return 'bag_factory';
    if (unit.type === 'carpenter') return 'carpenter';
    return 'accounting';
  };

  const healthMeta = (h: BusinessUnit['health']) => {
    if (h === 'nominal') {
      return {
        label: t.nominal,
        cls: 'text-emerald-700 dark:text-emerald-400',
        Icon: CheckCircle2,
      };
    }
    if (h === 'attention') {
      return {
        label: t.attention,
        cls: 'text-amber-700 dark:text-amber-400',
        Icon: AlertTriangle,
      };
    }
    return {
      label: t.critical,
      cls: 'text-red-700 dark:text-red-400',
      Icon: OctagonAlert,
    };
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    setTaskBusy(true);
    try {
      await onCreateTask(newTaskTitle.trim(), unitFilter === 'all' ? 'unit-re' : unitFilter);
      setNewTaskTitle('');
    } finally {
      setTaskBusy(false);
    }
  };

  const kpiCards: {
    key: 'sales' | 'collections' | 'expenses' | 'netProfit' | 'cashInHand' | 'bankBalance' | 'receivables' | 'payables';
    label: string;
    value: number;
    tone: string;
    badgeGradient: string;
    Icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { key: 'sales', label: t.sales, value: kpis.sales, tone: 'text-[#0F172A] dark:text-white', badgeGradient: 'from-[#4F46E5] to-[#7C3AED]', Icon: TrendingUp },
    { key: 'collections', label: t.collections, value: kpis.collections, tone: 'text-[#10B981] dark:text-emerald-400', badgeGradient: 'from-[#10B981] to-[#0D9488]', Icon: Coins },
    { key: 'expenses', label: t.expenses, value: kpis.expenses, tone: 'text-[#EA580C] dark:text-amber-400', badgeGradient: 'from-[#E11D48] to-[#EA580C]', Icon: Receipt },
    { key: 'netProfit', label: t.netProfit, value: kpis.netProfit, tone: kpis.netProfit >= 0 ? 'text-[#10B981] dark:text-emerald-400' : 'text-[#E11D48] dark:text-red-400', badgeGradient: 'from-[#0EA5E9] to-[#2563EB]', Icon: Banknote },
    { key: 'cashInHand', label: t.cashInHand, value: kpis.cashInHand, tone: 'text-[#0F172A] dark:text-white', badgeGradient: 'from-[#EA580C] to-[#D97706]', Icon: Wallet },
    { key: 'bankBalance', label: t.bankBalance, value: kpis.bankBalance, tone: 'text-[#4F46E5] dark:text-[#A5B4FC]', badgeGradient: 'from-[#4F46E5] to-[#2563EB]', Icon: Landmark },
    { key: 'receivables', label: t.receivables, value: kpis.receivables, tone: 'text-[#0F172A] dark:text-white', badgeGradient: 'from-[#7C3AED] to-[#9333EA]', Icon: ArrowUpRight },
    { key: 'payables', label: t.payables, value: kpis.payables, tone: 'text-[#E11D48] dark:text-red-400', badgeGradient: 'from-[#E11D48] to-[#EA580C]', Icon: CreditCard },
  ];

  const handleTriggerDigest = async () => {
    if (!onSendDigest) return;
    const text = formatExecutiveWhatsAppDigest(db, kpis, new Date().toISOString().slice(0, 10));
    await onSendDigest(text);
  };

  const downMachines = db.cncMachines.filter(
    (m) => (unitFilter === 'all' || m.businessUnitId === unitFilter) && (m.status === 'Downtime' || m.status === 'Maintenance')
  );

  return (
    <div className="space-y-6">
      {/* Argon Minimal Filter Toolbar Card */}
      <div className="crystal-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-[#E2E8F0] dark:border-white/15 bg-[#F1F5F9] dark:bg-[#070B1E] p-1">
            {(['today', 'week', 'month', 'year'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`crystal-btn px-3 py-1.5 text-xs font-bold rounded-md whitespace-nowrap shrink-0 ${
                  period === p
                    ? 'bg-[#4F46E5] text-white shadow-xs'
                    : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {t[p]}
              </button>
            ))}
          </div>

          <label className="sr-only" htmlFor="unit-filter">
            Filter by business unit
          </label>
          <select
            id="unit-filter"
            value={unitFilter}
            onChange={(e) => onUnitFilterChange(e.target.value)}
            className="rounded-lg border border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#070B1E] px-3 py-2 text-xs font-bold text-[#0F172A] dark:text-white focus:outline-none focus:border-[#4F46E5]"
          >
            <option value="all">{t.allBusinesses}</option>
            {db.businessUnits.map((u) => (
              <option key={u.id} value={u.id}>
                {lang === 'ur' ? u.nameUr : u.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          {hasPermission(role, 'reports', 'view') && (
            <button
              type="button"
              onClick={() => onNavigateModule('reports')}
              className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-[#4F46E5]/35 bg-[#4F46E5]/10 px-3 py-2 text-xs font-bold text-[#4F46E5] dark:text-[#A5B4FC] hover:bg-[#4F46E5]/20 whitespace-nowrap shrink-0"
            >
              <span>Audits & PDF</span>
            </button>
          )}
          {onSendDigest && (
            <button
              type="button"
              onClick={handleTriggerDigest}
              className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-2 text-xs font-bold text-[#047857] dark:text-emerald-400 hover:bg-[#10B981]/20 whitespace-nowrap shrink-0"
            >
              <MessageSquareShare className="h-3.5 w-3.5" />
              <span>WhatsApp Digest</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadDashboardPdf}
            className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] hover:bg-[#047857] px-3 py-2 text-xs font-bold text-white shadow-xs whitespace-nowrap shrink-0"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>{t.downloadPdf}</span>
          </button>
          <button
            type="button"
            onClick={exportGroupCsv}
            className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#070B1E] px-3 py-2 text-xs font-bold text-[#0F172A] dark:text-white hover:bg-[#F1F5F9] dark:hover:bg-white/10 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.exportCsv}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3.5 py-2 text-xs font-bold text-white shadow-xs whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{t.printReport}</span>
          </button>
        </div>
      </div>

      {/* Signature Argon 8 KPI Stat Cards with Circular Gradient Badges */}
      <section aria-label="Group Key Financial Indicators" className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const KpiIcon = card.Icon;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setDrilldownKey(card.key)}
              className="crystal-card crystal-hover text-start rounded-2xl p-3.5 sm:p-4.5 group"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <strong className="block text-[11px] font-bold uppercase tracking-wider text-[#475569] dark:text-white/60 leading-snug truncate">
                    {card.label}
                  </strong>
                  <p
                    dir="ltr"
                    className={`mt-1.5 text-base sm:text-xl font-bold font-mono tabular-nums whitespace-nowrap ${
                      lang === 'ur' ? 'text-right' : 'text-left'
                    } ${card.tone}`}
                  >
                    <strong>{formatPKR(card.value, true)}</strong>
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className={`hidden sm:inline-flex h-10 w-10 rounded-full bg-gradient-to-tl ${card.badgeGradient} text-white items-center justify-center shadow-sm shrink-0`}
                >
                  <KpiIcon className="h-4 w-4" />
                </span>
              </div>
              <p
                dir="ltr"
                className={`mt-2 text-xs font-normal font-mono tabular-nums text-[#64748B] dark:text-white/60 whitespace-nowrap ${
                  lang === 'ur' ? 'text-right' : 'text-left'
                }`}
              >
                {formatPKR(card.value)}
              </p>
            </button>
          );
        })}
      </section>

      {/* Per-Business Health Tiles */}
      <section aria-label="Business Units Overview" className="crystal-card rounded-2xl overflow-hidden">
        <div className="crystal-card-header px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
            <strong>{t.businessHealthTitle}</strong>
          </h2>
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
              {db.businessUnits.length} {t.businessHealthSub}
            </span>
            {hasPermission(role, 'admin', 'view') && (
              <button
                type="button"
                onClick={() => onNavigateModule('admin')}
                className="aatrox-outline-btn inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold no-print"
              >
                <Settings className="h-3 w-3" />
                <span>Manage Businesses</span>
              </button>
            )}
          </div>
        </div>
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {db.businessUnits.map((unit) => {
            const hm = healthMeta(unit.health);
            const HIcon = hm.Icon;
            return (
              <button
                key={unit.id}
                type="button"
                onClick={() => onNavigateModule(mapUnitToModule(unit))}
                className={`crystal-card crystal-hover text-start rounded-2xl p-4 group ${
                  unit.active === false ? 'opacity-70' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-mono font-bold text-[#64748B] dark:text-white/60">
                      {unit.code} · {unit.ownershipPercent}% Equity
                      {unit.active === false ? ' · Paused' : ''}
                    </p>
                    <h3 className="mt-0.5 text-base font-bold text-[#0F172A] dark:text-white group-hover:text-[#4F46E5] dark:group-hover:text-[#A5B4FC] transition-colors">
                      {lang === 'ur' ? unit.nameUr : unit.name}
                    </h3>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-[#64748B] group-hover:text-[#4F46E5] dark:group-hover:text-white shrink-0" />
                </div>

                <div className={`mt-3 inline-flex items-center gap-1.5 text-xs font-bold ${hm.cls}`}>
                  <HIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{hm.label}</span>
                </div>
                <p className="mt-1 text-xs font-normal text-[#475569] dark:text-[#94A3B8] line-clamp-2">
                  {unit.healthReason}
                </p>

                <div className="mt-3 pt-3 border-t border-[#E2E8F0] dark:border-white/10 flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="font-bold text-[#475569] dark:text-[#94A3B8]">Cash + Bank</span>
                  <strong className="font-bold text-[#0F172A] dark:text-white">
                    {formatPKR(unit.cashInHand + unit.bankBalance, true)}
                  </strong>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Charts + Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 crystal-card rounded-2xl overflow-hidden">
          <div className="crystal-card-header px-5 py-3.5 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                <strong>{t.salesTrendTitle}</strong>
              </h2>
              <p className="text-xs font-normal text-[#475569] dark:text-[#94A3B8]">
                {t.salesTrendSub}
              </p>
            </div>
          </div>
          <div className="p-5">
            <SalesCollectionTrendChart series={trendSeries} />
          </div>
        </div>

        <div className="crystal-card rounded-2xl overflow-hidden">
          <div className="crystal-card-header px-5 py-3.5 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                <strong>{t.leadFunnelTitle}</strong>
              </h2>
              <p className="text-xs font-normal text-[#475569] dark:text-[#94A3B8]">
                {db.leads.length} active pipeline inquiries
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateModule('marketing')}
              className="aatrox-outline-btn px-3 py-1 text-xs font-bold whitespace-nowrap shrink-0"
            >
              Open CRM
            </button>
          </div>
          <div className="p-5">
            <LeadFunnelChart stages={funnelStages} />
          </div>
        </div>
      </div>

      {/* Pending Approvals + Operational Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="crystal-card rounded-2xl overflow-hidden">
          <div className="crystal-card-header px-5 py-3.5 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
              <strong>{t.pendingApprovals} ({pendingApprovals.length})</strong>
            </h2>
            <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
              Owner / Manager Authorization
            </span>
          </div>

          <div className="p-5">
            {pendingApprovals.length === 0 ? (
              <div className="py-8 text-center text-xs font-normal text-[#475569] dark:text-[#94A3B8]">
                All approval requests have been processed.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0] dark:divide-white/10">
                {pendingApprovals.map((item) => (
                  <div key={item.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-mono font-bold text-[#475569] dark:text-[#94A3B8]">
                        {item.type} · {item.requestedBy} · {formatDateLocalized(item.date, hijri)}
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-[#0F172A] dark:text-white">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs font-normal text-[#475569] dark:text-[#94A3B8]">
                        {item.notes} ·{' '}
                        <strong className="font-mono font-bold text-[#0F172A] dark:text-white">
                          {formatPKR(item.amount)}
                        </strong>
                      </p>
                    </div>
                    {(role === 'owner' || role === 'manager') && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onDecideApproval(item.id, 'Approved')}
                          className="crystal-btn px-3 py-1.5 rounded-lg bg-[#10B981] text-xs font-bold text-white hover:bg-[#047857] whitespace-nowrap"
                        >
                          {t.approve}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDecideApproval(item.id, 'Rejected')}
                          className="crystal-btn px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-white/15 text-xs font-bold text-[#0F172A] dark:text-white hover:bg-[#F1F5F9] dark:hover:bg-white/10 whitespace-nowrap"
                        >
                          {t.reject}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="crystal-card rounded-2xl overflow-hidden">
          <div className="crystal-card-header px-5 py-3.5 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
              <strong>{t.alerts}</strong>
            </h2>
            <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">Live Exceptions</span>
          </div>

          <div className="p-5 space-y-3 text-xs">
            {overdueInstallments.map(({ booking, installment, clientName }) => (
              <div
                key={installment.id}
                className="flex items-center justify-between gap-3 py-2 border-b border-[#E2E8F0] dark:border-white/10 last:border-0"
              >
                <div>
                  <strong className="font-bold text-[#E11D48] dark:text-rose-400">
                    Overdue Installment
                  </strong>{' '}
                  <span className="text-[#64748B]">·</span>{' '}
                  <strong className="font-bold text-[#0F172A] dark:text-slate-100">
                    {clientName} ({booking.bookingNo})
                  </strong>
                  <p className="font-normal text-[#475569] dark:text-[#94A3B8] mt-0.5">
                    {installment.title} due {formatDateLocalized(installment.dueDate, hijri)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateModule('real_estate')}
                  className="water-link font-mono font-bold text-[#4F46E5] dark:text-[#A5B4FC] hover:text-[#4338CA] dark:hover:text-white whitespace-nowrap shrink-0"
                >
                  {formatPKR(installment.amount - installment.paidAmount)}
                </button>
              </div>
            ))}

            {lowStock.map((mat) => (
              <div
                key={mat.id}
                className="flex items-center justify-between gap-3 py-2 border-b border-[#E2E8F0] dark:border-white/10 last:border-0"
              >
                <div>
                  <strong className="font-bold text-[#EA580C] dark:text-amber-400">
                    Low Stock Alert
                  </strong>{' '}
                  <span className="text-[#64748B]">·</span>{' '}
                  <strong className="font-bold text-[#0F172A] dark:text-slate-100">{mat.name}</strong>
                  <p className="font-normal text-[#475569] dark:text-[#94A3B8] mt-0.5">
                    Remaining: {mat.stockQty} {mat.unit} (Reorder at {mat.reorderLevel} {mat.unit})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateModule('bag_factory')}
                  className="aatrox-outline-btn px-2.5 py-0.5 text-xs font-bold whitespace-nowrap shrink-0"
                >
                  Reorder
                </button>
              </div>
            ))}

            {db.bagJobCards
              .filter((j) => j.delayed)
              .map((job) => (
                <div key={job.id} className="flex items-center justify-between gap-3 py-2">
                  <div>
                    <strong className="font-bold text-[#E11D48] dark:text-rose-400">
                      Delayed Factory Job
                    </strong>{' '}
                    <span className="text-[#64748B]">·</span>{' '}
                    <strong className="font-bold text-[#0F172A] dark:text-slate-100">
                      {job.jobNo} ({job.customerName})
                    </strong>
                    <p className="font-normal text-[#475569] dark:text-[#94A3B8] mt-0.5">
                      Stage: {job.stage} · {job.actualQty.toLocaleString()} /{' '}
                      {job.plannedQty.toLocaleString()} bags
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateModule('bag_factory')}
                    className="aatrox-outline-btn px-2.5 py-0.5 text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    Inspect
                  </button>
                </div>
              ))}

            {downMachines.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-3 py-2 border-t border-[#E2E8F0] dark:border-white/10">
                <div>
                  <strong className="font-bold text-[#E11D48] dark:text-rose-400">
                    CNC Machine {m.status}
                  </strong>{' '}
                  <span className="text-[#64748B]">·</span>{' '}
                  <strong className="font-bold text-[#0F172A] dark:text-slate-100">{m.name}</strong>
                  <p className="font-normal text-[#475569] dark:text-[#94A3B8] mt-0.5">
                    {m.lastDowntimeReason || `Tool life at ${m.toolLifePct}%`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateModule('carpenter')}
                  className="aatrox-outline-btn px-2.5 py-0.5 text-xs font-bold whitespace-nowrap shrink-0"
                >
                  Open CNC
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Tasks & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="crystal-card rounded-2xl overflow-hidden">
          <div className="crystal-card-header px-5 py-3.5">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
              <strong>{t.tasksTitle}</strong>
            </h2>
          </div>
          <div className="p-5">
            {role !== 'client' && role !== 'partner' && (
              <form onSubmit={handleAddTask} className="flex items-center gap-2 mb-4">
                <label htmlFor="new-task-input" className="sr-only">
                  New task title
                </label>
                <input
                  id="new-task-input"
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Assign quick task or reminder..."
                  className="flex-1 rounded-lg border border-[#E2E8F0] dark:border-white/15 bg-[#F1F5F9] dark:bg-[#0B1226] px-3 py-2 text-xs font-normal text-[#0F172A] dark:text-white focus:border-[#4F46E5] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={taskBusy}
                  className="crystal-btn inline-flex items-center gap-1 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Task</span>
                </button>
              </form>
            )}

            <ul className="divide-y divide-[#E2E8F0] dark:divide-white/10">
              {db.tasks.map((task) => {
                const canEditTasks = role !== 'client' && role !== 'partner';
                return (
                  <li key={task.id} className="py-2.5 flex items-start gap-3">
                    <input
                      id={`task-${task.id}`}
                      type="checkbox"
                      checked={task.completed}
                      disabled={!canEditTasks}
                      onChange={(e) => canEditTasks && onToggleTask(task.id, e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-[#64748B] text-[#4F46E5] focus:ring-[#4F46E5] disabled:opacity-60"
                    />
                    <label
                      htmlFor={`task-${task.id}`}
                      className={`flex-1 text-xs ${canEditTasks ? 'cursor-pointer' : 'cursor-default'} ${
                        task.completed
                          ? 'line-through text-[#64748B]'
                          : 'text-[#0F172A] dark:text-slate-100'
                      }`}
                    >
                      <strong className="font-bold block">{task.title}</strong>
                      <span className="text-[11px] font-normal text-[#475569] dark:text-[#94A3B8]">
                        {task.assignedTo} · Due {formatDateLocalized(task.dueDate, hijri)} ·{' '}
                        {task.priority} Priority
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <section className="crystal-card rounded-2xl overflow-hidden">
          <div className="crystal-card-header px-5 py-3.5">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
              <strong>{t.auditTitle}</strong>
            </h2>
          </div>
          <div className="p-5">
            <ul className="divide-y divide-[#E2E8F0] dark:divide-white/10">
              {db.auditLogs.slice(0, 6).map((log) => (
                <li key={log.id} className="py-2.5 text-xs">
                  <div className="flex items-center justify-between text-[#475569] dark:text-[#94A3B8]">
                    <strong className="font-bold text-[#0F172A] dark:text-white">
                      {log.userName} · {log.action}
                    </strong>
                    <span className="font-mono font-bold text-[11px]">
                      {new Date(log.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="mt-0.5 font-normal text-[#475569] dark:text-[#94A3B8]">{log.details}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      {/* KPI Drill-Down Modal */}
      {drilldownKey && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#070B1E]/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="crystal-card w-full max-w-2xl rounded-2xl overflow-hidden shadow-2xl">
            <div className="px-6 py-4 bg-[#4F46E5] text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">
                  <strong>KPI Breakdown — {kpiCards.find((k) => k.key === drilldownKey)?.label}</strong>
                </h3>
                <p className="text-xs font-mono font-bold text-white/80 mt-0.5">
                  {formatPKR(kpiCards.find((k) => k.key === drilldownKey)?.value || 0)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close drilldown"
                onClick={() => setDrilldownKey(null)}
                className="p-1 text-white/80 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 max-h-80 overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-white/10 text-xs font-normal">
              {(drilldownKey === 'sales' || drilldownKey === 'netProfit') && (
                <>
                  {db.bookings.filter((b) => b.status !== 'Cancelled').map((b) => (
                    <div key={b.id} className="py-2.5 flex justify-between">
                      <span>Real Estate Booking · {b.bookingNo}</span>
                      <strong className="font-mono font-bold">{formatPKR(b.netPrice)}</strong>
                    </div>
                  ))}
                  {db.bagOrders.map((o) => (
                    <div key={o.id} className="py-2.5 flex justify-between">
                      <span>Bag Factory · {o.orderNo} ({o.customerName})</span>
                      <strong className="font-mono font-bold">{formatPKR(o.totalAmount)}</strong>
                    </div>
                  ))}
                  {db.carpenterOrders.map((o) => (
                    <div key={o.id} className="py-2.5 flex justify-between">
                      <span>Carpenter Factory · {o.orderNo} ({o.customerName})</span>
                      <strong className="font-mono font-bold">{formatPKR(o.totalAmount)}</strong>
                    </div>
                  ))}
                </>
              )}

              {drilldownKey === 'collections' &&
                db.receipts.map((r) => (
                  <div key={r.id} className="py-2.5 flex justify-between">
                    <span>
                      {r.receiptNo} · {r.method} ({r.date})
                    </span>
                    <strong className="font-mono font-bold text-[#10B981] dark:text-emerald-400">
                      {formatPKR(r.amount)}
                    </strong>
                  </div>
                ))}

              {drilldownKey === 'expenses' &&
                db.expenses.map((ex) => (
                  <div key={ex.id} className="py-2.5 flex justify-between">
                    <span>
                      {ex.category} · {ex.vendor} ({ex.status})
                    </span>
                    <strong className="font-mono font-bold text-[#EA580C] dark:text-amber-400">
                      {formatPKR(ex.amount)}
                    </strong>
                  </div>
                ))}

              {(drilldownKey === 'cashInHand' || drilldownKey === 'bankBalance') &&
                db.businessUnits.map((u) => (
                  <div key={u.id} className="py-2.5 flex justify-between">
                    <span>
                      {u.code} · {u.name}
                    </span>
                    <strong className="font-mono font-bold">
                      {formatPKR(drilldownKey === 'cashInHand' ? u.cashInHand : u.bankBalance)}
                    </strong>
                  </div>
                ))}

              {drilldownKey === 'receivables' &&
                db.bookings
                  .filter((b) => b.status !== 'Cancelled')
                  .map((b) => {
                    const due = b.installments.reduce((s, i) => s + Math.max(0, i.amount - i.paidAmount), 0);
                    return (
                      <div key={b.id} className="py-2.5 flex justify-between">
                        <span>{b.bookingNo} Installment Balance</span>
                        <strong className="font-mono font-bold">{formatPKR(due)}</strong>
                      </div>
                    );
                  })}

              {drilldownKey === 'payables' &&
                db.commissions
                  .filter((c) => c.status !== 'Paid')
                  .map((c) => (
                    <div key={c.id} className="py-2.5 flex justify-between">
                      <span>Commission Payable · {c.agentName}</span>
                      <strong className="font-mono font-bold text-[#E11D48] dark:text-rose-400">
                        {formatPKR(c.payableToAgent)}
                      </strong>
                    </div>
                  ))}
            </div>

            <div className="crystal-card-header px-6 py-3.5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  onNavigateModule(
                    drilldownKey === 'expenses' || drilldownKey === 'cashInHand' || drilldownKey === 'bankBalance'
                      ? 'accounting'
                      : 'real_estate'
                  );
                  setDrilldownKey(null);
                }}
                className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white"
              >
                Open Full Module
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
