import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Ban,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  FileCheck2,
  MessageSquare,
  Plus,
  Printer,
  Receipt,
  Upload,
} from 'lucide-react';
import type { Booking, GroupDatabase, PlotStatus, UserRole } from '../types/erp';
import {
  computeInstallmentAgingSummary,
  formatDateLocalized,
  formatPKR,
  generateInstallmentSchedule,
} from '../utils/finance';
import { buildQrMatrix } from '../utils/qr';

interface RealEstateModuleProps {
  db: GroupDatabase;
  hijri: boolean;
  role: UserRole;
  onUpdatePlotStatus: (plotId: string, status: PlotStatus) => Promise<void>;
  onAddSociety: (payload: {
    name: string;
    location: string;
    developer: string;
    commissionRatePct: number;
  }) => Promise<void>;
  onAddPlot: (payload: {
    societyId: string;
    block: string;
    unitNumber: string;
    itemType: string;
    sizeLabel: string;
    category: string;
    price: number;
  }) => Promise<void>;
  onImportPlots: (
    societyId: string,
    rows: { block: string; unitNumber: string; sizeLabel: string; price: number }[]
  ) => Promise<void>;
  onCreateBooking: (payload: {
    plotId: string;
    clientId?: string;
    clientName?: string;
    clientCnic?: string;
    clientPhone?: string;
    clientAddress?: string;
    nomineeName?: string;
    nomineeRelation?: string;
    discount: number;
    downPayment: number;
    months: number;
  }) => Promise<void>;
  onAddClient?: (payload: {
    name: string;
    phone: string;
    cnic: string;
    address: string;
    nomineeName: string;
    nomineeRelation: string;
  }) => Promise<string | undefined>;
  onTransferBooking: (
    bookingId: string,
    payload: { newClientName: string; newClientCnic: string; newClientPhone: string; transferFee: number }
  ) => Promise<void>;
  onCancelBooking: (bookingId: string) => Promise<void>;
  onSetPromiseToPay: (bookingId: string, instId: string, promiseDate: string) => Promise<void>;
  onPayCommission: (commissionId: string) => Promise<void>;
  onRecordReceipt: (payload: {
    bookingId: string;
    amount: number;
    method: 'Cash' | 'Cheque' | 'Bank Transfer' | 'Online';
    referenceNo: string;
    notes: string;
  }) => Promise<void>;
  onSendMessage: (recipient: string, message: string) => Promise<void>;
}

export const RealEstateModule: React.FC<RealEstateModuleProps> = ({
  db,
  hijri,
  role,
  onUpdatePlotStatus,
  onAddSociety,
  onAddPlot,
  onImportPlots,
  onCreateBooking,
  onAddClient,
  onTransferBooking,
  onCancelBooking,
  onSetPromiseToPay,
  onPayCommission,
  onRecordReceipt,
  onSendMessage,
}) => {
  const [tab, setTab] = useState<'inventory' | 'bookings' | 'recovery' | 'commissions'>('inventory');
  const [societyFilter, setSocietyFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [bookingPlotId, setBookingPlotId] = useState<string | null>(null);
  const [allotmentBooking, setAllotmentBooking] = useState<Booking | null>(null);
  const [ledgerBooking, setLedgerBooking] = useState<Booking | null>(null);
  const [transferBookingTarget, setTransferBookingTarget] = useState<Booking | null>(null);
  const [receiptBooking, setReceiptBooking] = useState<Booking | null>(null);
  const [ptpTarget, setPtpTarget] = useState<{ bookingId: string; instId: string; title: string } | null>(null);
  const [ptpDate, setPtpDate] = useState('2026-12-01');

  const [showAddSociety, setShowAddSociety] = useState(false);
  const [socName, setSocName] = useState('');
  const [socLoc, setSocLoc] = useState('');
  const [socDev, setSocDev] = useState('');
  const [socComm, setSocComm] = useState('3');

  const [showAddPlot, setShowAddPlot] = useState(false);
  const [newPlotSoc, setNewPlotSoc] = useState(db.societies[0]?.id || '');
  const [newPlotBlock, setNewPlotBlock] = useState('Block A');
  const [newPlotUnit, setNewPlotUnit] = useState('');
  const [newPlotSize, setNewPlotSize] = useState('10 Marla');
  const [newPlotPrice, setNewPlotPrice] = useState('11500000');

  const [showImportPlots, setShowImportPlots] = useState(false);
  const [importText, setImportText] = useState('Block C, Plot 305-C, 5 Marla, 6800000\nBlock C, Plot 306-C, 10 Marla, 12200000');

  const [txName, setTxName] = useState('');
  const [txCnic, setTxCnic] = useState('');
  const [txPhone, setTxPhone] = useState('');
  const [txFee, setTxFee] = useState('50000');

  // Add Client Modal State (Real Estate Clients Directory)
  const [showAddClientModal, setShowAddClientModal] = useState(false);
  const [clientSearch, setClientSearch] = useState('');
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientCnic, setNewClientCnic] = useState('');
  const [newClientAddress, setNewClientAddress] = useState('Lahore');
  const [newClientNominee, setNewClientNominee] = useState('');
  const [newClientRelation, setNewClientRelation] = useState('Spouse / Son');
  const [clientFormError, setClientFormError] = useState('');

  // New Booking Form State
  const [clientMode, setClientMode] = useState<'existing' | 'new'>('existing');
  const [clientId, setClientId] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientCnic, setClientCnic] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientAddress, setClientAddress] = useState('Lahore');
  const [nomineeName, setNomineeName] = useState('');
  const [nomineeRelation, setNomineeRelation] = useState('Family');
  const [discount, setDiscount] = useState('0');
  const [downPayment, setDownPayment] = useState('');
  const [months, setMonths] = useState('12');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  // Receipt Form State
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'Bank Transfer' | 'Cash' | 'Cheque' | 'Online'>('Bank Transfer');
  const [payRef, setPayRef] = useState('');

  const canCreate = ['owner', 'manager', 'agent'].includes(role);

  const filteredPlots = useMemo(() => {
    return db.plots.filter((p) => {
      if (societyFilter !== 'all' && p.societyId !== societyFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      return true;
    });
  }, [db.plots, societyFilter, statusFilter]);

  const bookablePlots = useMemo(
    () => db.plots.filter((p) => p.status === 'Available' || p.status === 'Hold'),
    [db.plots]
  );

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return db.clients;
    return db.clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.cnic.toLowerCase().includes(q)
    );
  }, [db.clients, clientSearch]);

  const selectedPlot = db.plots.find((p) => p.id === bookingPlotId) || null;

  const previewSchedule = useMemo(() => {
    if (!selectedPlot) return [];
    const disc = Math.max(0, Number(discount) || 0);
    const net = Math.max(0, selectedPlot.price - disc);
    const down = Math.min(net, Math.max(0, Number(downPayment) || Math.round(net * 0.25)));
    const m = Math.max(1, Math.min(60, Number(months) || 12));
    return generateInstallmentSchedule({
      bookingId: 'preview',
      netPrice: net,
      downPayment: down,
      months: m,
      startDateIso: new Date().toISOString().slice(0, 10),
    });
  }, [selectedPlot, discount, downPayment, months]);

  const openBookingModal = (
    plotId: string,
    presetClientId?: string,
    mode: 'existing' | 'new' = db.clients.length > 0 ? 'existing' : 'new'
  ) => {
    const targetPlotId = plotId || bookablePlots[0]?.id || '';
    const plot = db.plots.find((p) => p.id === targetPlotId);
    setBookingPlotId(targetPlotId);
    setClientMode(presetClientId ? 'existing' : mode);
    setClientId(presetClientId || (mode === 'existing' ? db.clients[0]?.id || '' : ''));
    setClientName('');
    setClientCnic('');
    setClientPhone('');
    setClientAddress('Lahore');
    setNomineeName('');
    setNomineeRelation('Family');
    setDiscount('0');
    setDownPayment(plot ? String(Math.round(plot.price * 0.25)) : '0');
    setMonths('12');
    setFormError('');
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlot) return;
    setFormError('');
    setBusy(true);
    try {
      const useExisting = clientMode === 'existing' && Boolean(clientId);
      await onCreateBooking({
        plotId: selectedPlot.id,
        clientId: useExisting ? clientId : undefined,
        clientName: !useExisting ? clientName : undefined,
        clientCnic: !useExisting ? clientCnic : undefined,
        clientPhone: !useExisting ? clientPhone : undefined,
        clientAddress: !useExisting ? clientAddress : undefined,
        nomineeName: !useExisting ? nomineeName : undefined,
        nomineeRelation: !useExisting ? nomineeRelation : undefined,
        discount: Number(discount) || 0,
        downPayment: Number(downPayment) || 0,
        months: Number(months) || 12,
      });
      setBookingPlotId(null);
      setTab('bookings');
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddClientSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddClient) return;
    setClientFormError('');
    setBusy(true);
    try {
      await onAddClient({
        name: newClientName,
        phone: newClientPhone,
        cnic: newClientCnic || '35202-0000000-0',
        address: newClientAddress || 'Lahore',
        nomineeName: newClientNominee || 'Next of Kin',
        nomineeRelation: newClientRelation || 'Family',
      });
      setShowAddClientModal(false);
      setNewClientName('');
      setNewClientPhone('');
      setNewClientCnic('');
      setNewClientNominee('');
    } catch (err) {
      setClientFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiptBooking) return;
    setBusy(true);
    try {
      await onRecordReceipt({
        bookingId: receiptBooking.id,
        amount: Number(payAmount) || 0,
        method: payMethod,
        referenceNo: payRef || `REF-${Date.now().toString().slice(-5)}`,
        notes: `Installment payment for ${receiptBooking.bookingNo}`,
      });
      setReceiptBooking(null);
      setPayAmount('');
      setPayRef('');
    } finally {
      setBusy(false);
    }
  };

  const canApprove = ['owner', 'manager'].includes(role);

  const overdueList = db.bookings
    .filter((b) => b.status !== 'Cancelled')
    .flatMap((b) =>
      b.installments
        .filter((i) => i.status === 'Overdue' || i.status === 'Pending')
        .slice(0, 3)
        .map((i) => ({
          booking: b,
          inst: i,
          client: db.clients.find((c) => c.id === b.clientId),
          plot: db.plots.find((p) => p.id === b.plotId),
        }))
    );

  const agingBuckets = useMemo(
    () => computeInstallmentAgingSummary(db.bookings, new Date().toISOString().slice(0, 10)),
    [db.bookings]
  );

  const statusTone = (status: PlotStatus) => {
    if (status === 'Available') return 'text-emerald-700 dark:text-emerald-400';
    if (status === 'Hold') return 'text-amber-700 dark:text-amber-400';
    if (status === 'Booked' || status === 'Sold') return 'text-slate-700 dark:text-slate-300';
    return 'text-red-600 dark:text-red-400';
  };

  return (
    <div className="space-y-5">
      {/* Header & Tabs */}
      <div className="crystal-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="inline-flex flex-wrap items-center rounded-xl bg-[#F1F5F9] dark:bg-[#0B1226] border border-[#E2E8F0] dark:border-white/10 p-1 gap-1">
          {(
            [
              ['inventory', `Societies & Inventory (${db.plots.length})`],
              ['bookings', `Bookings & Ledgers (${db.bookings.length})`],
              ['recovery', 'Installment Recovery'],
              ['commissions', 'Dealer Commissions'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`crystal-btn px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap shrink-0 ${
                tab === key
                  ? 'bg-[#4F46E5] text-white shadow-xs'
                  : 'text-[#0F172A] dark:text-slate-200 hover:bg-white dark:hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="text-xs font-bold text-[#475569] dark:text-[#94A3B8] px-1">
          {db.societies.length} Partner Societies · {db.plots.filter((p) => p.status === 'Available').length} Available Units
        </div>
      </div>

      {/* Tab 1: Societies & Plot Inventory */}
      {tab === 'inventory' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {db.societies.map((soc) => (
              <div
                key={soc.id}
                className="crystal-card crystal-hover rounded-xl p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{soc.name}</h3>
                    <p className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      {soc.location} · {soc.developer}
                    </p>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#047857] dark:text-emerald-400">
                    {soc.commissionRatePct}% Comm.
                  </span>
                </div>
                <p className="mt-2 text-xs font-normal text-slate-600 dark:text-slate-400">
                  NOC: {soc.nocStatus} · Blocks: {soc.blocks.join(', ')}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by society"
                value={societyFilter}
                onChange={(e) => setSocietyFilter(e.target.value)}
                className="rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/85 px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                <option value="all">All Housing Societies</option>
                {db.societies.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by plot status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/85 px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                <option value="all">All Statuses</option>
                <option value="Available">Available</option>
                <option value="Hold">Hold</option>
                <option value="Booked">Booked</option>
                <option value="Sold">Sold</option>
                <option value="Transferred">Transferred</option>
              </select>
            </div>

            {canCreate && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddSociety(true)}
                  className="crystal-btn inline-flex items-center gap-1 rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/80 px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Society
                </button>
                <button
                  type="button"
                  onClick={() => setShowImportPlots(true)}
                  className="crystal-btn inline-flex items-center gap-1 rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/80 px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Bulk CSV Import
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddPlot(true)}
                  className="crystal-btn inline-flex items-center gap-1 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3 py-2 text-xs font-bold text-white whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Plot / Unit
                </button>
              </div>
            )}
          </div>

          <div className="crystal-card overflow-x-auto rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="crystal-card-header text-slate-700 dark:text-slate-200 font-bold">
                <tr>
                  <th className="px-4 py-3 font-bold">Unit / Plot</th>
                  <th className="px-4 py-3 font-bold">Society & Block</th>
                  <th className="px-4 py-3 font-bold">Size · Category</th>
                  <th className="px-4 py-3 font-bold text-right">Price</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {filteredPlots.map((plot) => {
                  const soc = db.societies.find((s) => s.id === plot.societyId);
                  return (
                    <tr key={plot.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                        {plot.unitNumber}
                        <span className="block text-[11px] font-normal text-slate-500">{plot.itemType}</span>
                      </td>
                      <td className="px-4 py-3 font-normal text-slate-700 dark:text-slate-300">
                        {soc?.name}
                        <span className="block text-[11px] text-slate-500">{plot.block}</span>
                      </td>
                      <td className="px-4 py-3 font-normal text-slate-700 dark:text-slate-300">
                        {plot.sizeLabel} · {plot.category}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                        {formatPKR(plot.price)}
                      </td>
                      <td className={`px-4 py-3 font-bold ${statusTone(plot.status)}`}>
                        {plot.status}
                        {plot.holdExpiresAt && (
                          <span className="block text-[10px] font-normal text-slate-400">
                            Exp {plot.holdExpiresAt}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {canCreate && plot.status === 'Available' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onUpdatePlotStatus(plot.id, 'Hold')}
                                className="crystal-btn px-2.5 py-1 rounded-md border border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                              >
                                Hold
                              </button>
                              <button
                                type="button"
                                onClick={() => openBookingModal(plot.id)}
                                className="crystal-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#4F46E5] hover:bg-[#4338CA] text-white font-bold whitespace-nowrap"
                              >
                                <Plus className="h-3 w-3" />
                                Book
                              </button>
                            </>
                          )}
                          {canCreate && plot.status === 'Hold' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onUpdatePlotStatus(plot.id, 'Available')}
                                className="crystal-btn px-2.5 py-1 rounded-md border border-slate-200/80 dark:border-slate-700/80 font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap"
                              >
                                Release
                              </button>
                              <button
                                type="button"
                                onClick={() => openBookingModal(plot.id)}
                                className="crystal-btn px-2.5 py-1 rounded-md bg-[#4F46E5] hover:bg-[#4338CA] text-white font-bold whitespace-nowrap"
                              >
                                Book
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Bookings & Client Ledgers */}
      {tab === 'bookings' && (
        <div className="space-y-4">
          <div className="crystal-card rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {db.bookings.length} Active Bookings · {db.clients.length} Registered Clients ·{' '}
              <span className="text-[#047857] dark:text-emerald-400">
                {bookablePlots.length} Plots Available to Book
              </span>
            </div>

            {canCreate && (
              <div className="flex flex-wrap items-center gap-2">
                {onAddClient && (
                  <button
                    type="button"
                    onClick={() => {
                      setClientFormError('');
                      setShowAddClientModal(true);
                    }}
                    className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/85 dark:bg-slate-900/85 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white hover:border-[#4F46E5] whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#4F46E5] dark:text-blue-400" />
                    Add Client / Customer
                  </button>
                )}
                <button
                  type="button"
                  disabled={bookablePlots.length === 0}
                  onClick={() =>
                    openBookingModal(
                      bookablePlots[0]?.id || '',
                      undefined,
                      db.clients.length > 0 ? 'existing' : 'new'
                    )
                  }
                  className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Book Plot for Client
                </button>
              </div>
            )}
          </div>

          {/* Real Estate Client / Customer Directory */}
          <div className="crystal-card rounded-xl overflow-hidden">
            <div className="crystal-card-header flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Registered Real Estate Clients & Customers ({db.clients.length})
                </h3>
                <p className="text-xs font-normal text-slate-700 dark:text-slate-300">
                  Add a buyer profile or assign an available plot directly against any client.
                </p>
              </div>
              <input
                type="search"
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
                placeholder="Search client name, phone, or CNIC..."
                aria-label="Search real estate clients"
                className="w-full sm:w-64 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-normal text-slate-900 dark:text-white"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50 text-slate-800 dark:text-slate-200 font-bold">
                  <tr>
                    <th className="px-4 py-2.5 font-bold">Client Name</th>
                    <th className="px-4 py-2.5 font-bold">Phone & Address</th>
                    <th className="px-4 py-2.5 font-bold">CNIC</th>
                    <th className="px-4 py-2.5 font-bold">Nominee</th>
                    <th className="px-4 py-2.5 font-bold text-right">Plots Booked</th>
                    <th className="px-4 py-2.5 font-bold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {filteredClients.map((cli) => {
                    const bookedCount = db.bookings.filter(
                      (b) => b.clientId === cli.id && b.status !== 'Cancelled'
                    ).length;
                    return (
                      <tr key={cli.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">{cli.name}</td>
                        <td className="px-4 py-2.5 font-normal text-slate-800 dark:text-slate-200">
                          <span className="font-bold">{cli.phone}</span>
                          <span className="block text-[11px] text-slate-600 dark:text-slate-400">{cli.address}</span>
                        </td>
                        <td className="px-4 py-2.5 font-mono font-bold text-slate-800 dark:text-slate-200">
                          {cli.cnic}
                        </td>
                        <td className="px-4 py-2.5 font-normal text-slate-700 dark:text-slate-300">
                          {cli.nomineeName} ({cli.nomineeRelation})
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                          {bookedCount}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {canCreate && bookablePlots.length > 0 && (
                            <button
                              type="button"
                              onClick={() => openBookingModal(bookablePlots[0].id, cli.id, 'existing')}
                              className="crystal-btn inline-flex items-center gap-1 rounded-md bg-[#4F46E5] hover:bg-[#4338CA] px-2.5 py-1 text-xs font-bold text-white whitespace-nowrap"
                            >
                              <Plus className="h-3 w-3" />
                              Assign Plot
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {db.bookings.map((bk) => {
            const client = db.clients.find((c) => c.id === bk.clientId);
            const plot = db.plots.find((p) => p.id === bk.plotId);
            const soc = db.societies.find((s) => s.id === bk.societyId);
            const totalPaid = bk.installments.reduce((s, i) => s + i.paidAmount, 0);
            const balance = bk.netPrice - totalPaid;

            return (
              <div
                key={bk.id}
                className="crystal-card crystal-hover rounded-xl p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300">
                      {bk.bookingNo} · {formatDateLocalized(bk.bookingDate, hijri)} · {bk.status}
                    </p>
                    <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                      {client?.name} — {plot?.unitNumber} ({soc?.name})
                    </h3>
                    <p className="text-xs font-normal text-slate-700 dark:text-slate-300 mt-0.5">
                      CNIC: <strong className="font-bold">{client?.cnic}</strong> · Phone:{' '}
                      <strong className="font-bold">{client?.phone}</strong> · Nominee: {client?.nomineeName}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLedgerBooking(bk)}
                      className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white/75 dark:hover:bg-slate-800/75 whitespace-nowrap"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      Client Ledger
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllotmentBooking(bk)}
                      className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white/75 dark:hover:bg-slate-800/75 whitespace-nowrap"
                    >
                      <FileCheck2 className="h-3.5 w-3.5" />
                      Allotment Letter (QR)
                    </button>
                    {canCreate && bk.status !== 'Cancelled' && (
                      <button
                        type="button"
                        onClick={() => setTransferBookingTarget(bk)}
                        className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white/75 dark:hover:bg-slate-800/75 whitespace-nowrap"
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                        Transfer
                      </button>
                    )}
                    {canApprove && bk.status !== 'Cancelled' && (
                      <button
                        type="button"
                        onClick={() => onCancelBooking(bk.id)}
                        className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/50 px-3 py-1.5 text-xs font-bold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                    )}
                    {canCreate && bk.status !== 'Cancelled' && balance > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setReceiptBooking(bk);
                          setPayAmount(String(bk.installments.find((i) => i.status !== 'Paid')?.amount || 500000));
                        }}
                        className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 whitespace-nowrap"
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        Record Receipt
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-200/70 dark:border-slate-800/70 pt-3 text-xs font-mono tabular-nums">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block font-sans font-bold">Net Price</span>
                    <span className="font-bold text-slate-900 dark:text-white">{formatPKR(bk.netPrice)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block font-sans font-bold">Received</span>
                    <span className="font-bold text-[#047857] dark:text-emerald-400">{formatPKR(totalPaid)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block font-sans font-bold">Balance Due</span>
                    <span className="font-bold text-amber-700 dark:text-amber-400">{formatPKR(balance)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 3: Installment Recovery & Aging */}
      {tab === 'recovery' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: 'Upcoming Due', val: agingBuckets.upcoming, cls: 'text-slate-900 dark:text-white' },
              { label: '1–30 Days Overdue', val: agingBuckets.days1to30, cls: 'text-amber-700 dark:text-amber-400' },
              { label: '31–60 Days Overdue', val: agingBuckets.days31to60, cls: 'text-amber-700 dark:text-amber-400' },
              { label: '61–90 Days Overdue', val: agingBuckets.days61to90, cls: 'text-red-600 dark:text-red-400' },
              { label: '90+ Days Critical', val: agingBuckets.days90Plus, cls: 'text-red-700 dark:text-red-400' },
            ].map((b) => (
              <div key={b.label} className="crystal-card crystal-hover rounded-xl p-3.5">
                <p className="text-[11px] font-bold text-slate-500">{b.label}</p>
                <p className={`mt-1 text-sm font-bold font-mono tabular-nums ${b.cls}`}>
                  {formatPKR(b.val, true)}
                </p>
              </div>
            ))}
          </div>

          <div className="crystal-card overflow-x-auto rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="crystal-card-header text-slate-700 dark:text-slate-200 font-bold">
                <tr>
                  <th className="px-4 py-3 font-bold">Client & Plot</th>
                  <th className="px-4 py-3 font-bold">Installment</th>
                  <th className="px-4 py-3 font-bold">Due Date & PTP</th>
                  <th className="px-4 py-3 font-bold text-right">Due Amount</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Recovery Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {overdueList.map(({ booking, inst, client, plot }) => (
                  <tr key={inst.id}>
                    <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                      {client?.name}
                      <span className="block text-[11px] font-normal text-slate-500">
                        {plot?.unitNumber} · {client?.phone}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-normal text-slate-700 dark:text-slate-300">{inst.title}</td>
                    <td className="px-4 py-3 font-mono font-normal text-slate-600 dark:text-slate-400">
                      {formatDateLocalized(inst.dueDate, hijri)}
                      {inst.promiseToPayDate && (
                        <span className="block text-[11px] font-bold text-[#047857] dark:text-emerald-400">
                          PTP: {formatDateLocalized(inst.promiseToPayDate, hijri)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                      {formatPKR(inst.amount - inst.paidAmount)}
                    </td>
                    <td
                      className={`px-4 py-3 font-bold ${
                        inst.status === 'Overdue'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {inst.status}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canCreate && (
                          <button
                            type="button"
                            onClick={() => {
                              setPtpTarget({ bookingId: booking.id, instId: inst.id, title: inst.title });
                              setPtpDate(inst.promiseToPayDate || '2026-12-05');
                            }}
                            className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-200/80 dark:border-slate-700/80 px-2 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                          >
                            <CalendarClock className="h-3 w-3" />
                            Promise Date
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onSendMessage(
                              client?.phone || '',
                              `Assalam-o-Alaikum ${client?.name}, reminder for ${inst.title} (${formatPKR(
                                inst.amount - inst.paidAmount
                              )}) on ${plot?.unitNumber}.`
                            )
                          }
                          className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-200/80 dark:border-slate-700/80 px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <MessageSquare className="h-3 w-3" />
                          WhatsApp
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Dealer Commissions */}
      {tab === 'commissions' && (
        <div className="crystal-card overflow-x-auto rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="crystal-card-header text-slate-700 dark:text-slate-200 font-bold">
              <tr>
                <th className="px-4 py-3 font-bold">Agent / Dealer</th>
                <th className="px-4 py-3 font-bold">Booking</th>
                <th className="px-4 py-3 font-bold text-right">Society Receivable</th>
                <th className="px-4 py-3 font-bold text-right">Agent Payable</th>
                <th className="px-4 py-3 font-bold">Payout Status</th>
                <th className="px-4 py-3 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {db.commissions.map((c) => {
                const bk = db.bookings.find((b) => b.id === c.bookingId);
                return (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">{c.agentName}</td>
                    <td className="px-4 py-3 font-mono font-normal text-slate-600 dark:text-slate-400">
                      {bk?.bookingNo || c.bookingId}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-normal text-slate-800 dark:text-slate-200">
                      {formatPKR(c.receivableFromSociety)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#047857] dark:text-emerald-400">
                      {formatPKR(c.payableToAgent)}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-700 dark:text-slate-300">
                      {c.status}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canApprove && c.status !== 'Paid' && (
                        <button
                          type="button"
                          onClick={() => onPayCommission(c.id)}
                          className="crystal-btn inline-flex items-center gap-1 rounded-md bg-[#047857] px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-700 whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Release Payout
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* New Booking Modal */}
      {selectedPlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="crystal-card w-full max-w-2xl rounded-xl p-6 shadow-2xl my-6">
            <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800/70 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Book {selectedPlot.unitNumber} ({selectedPlot.sizeLabel})
                </h3>
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  List Price: {formatPKR(selectedPlot.price)} · Auto-generates installment plan
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingPlotId(null)}
                className="text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSubmitBooking} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="booking-plot-select"
                  className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1"
                >
                  Select Plot / Unit
                </label>
                <select
                  id="booking-plot-select"
                  value={selectedPlot.id}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const nextPlot = db.plots.find((p) => p.id === nextId);
                    setBookingPlotId(nextId);
                    if (nextPlot) {
                      setDownPayment(String(Math.round(nextPlot.price * 0.25)));
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                >
                  {(bookablePlots.some((p) => p.id === selectedPlot.id)
                    ? bookablePlots
                    : [selectedPlot, ...bookablePlots]
                  ).map((p) => {
                    const soc = db.societies.find((s) => s.id === p.societyId);
                    return (
                      <option key={p.id} value={p.id}>
                        {p.unitNumber} · {soc?.name} ({p.block}) · {p.sizeLabel} · {formatPKR(p.price)}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/75 dark:bg-slate-900/50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Buyer / Client Profile
                  </span>
                  <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-0.5 gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setClientMode('existing');
                        if (!clientId && db.clients[0]) setClientId(db.clients[0].id);
                      }}
                      className={`crystal-btn px-2.5 py-1 rounded-md text-xs font-bold ${
                        clientMode === 'existing'
                          ? 'bg-[#4F46E5] text-white'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      Existing Client ({db.clients.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setClientMode('new')}
                      className={`crystal-btn px-2.5 py-1 rounded-md text-xs font-bold ${
                        clientMode === 'new'
                          ? 'bg-[#4F46E5] text-white'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      + New Client / Customer
                    </button>
                  </div>
                </div>

                {clientMode === 'existing' ? (
                  <div>
                    <label
                      htmlFor="booking-client"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Choose Registered Client
                    </label>
                    <select
                      id="booking-client"
                      value={clientId}
                      onChange={(e) => setClientId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                    >
                      {db.clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} · {c.phone} ({c.cnic})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="bk-new-name" className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Client Full Name *
                      </label>
                      <input
                        id="bk-new-name"
                        type="text"
                        placeholder="e.g. Tariq Mahmood"
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        required
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="bk-new-phone" className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Phone / WhatsApp *
                      </label>
                      <input
                        id="bk-new-phone"
                        type="text"
                        placeholder="+92-300-1234567"
                        value={clientPhone}
                        onChange={(e) => setClientPhone(e.target.value)}
                        required
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="bk-new-cnic" className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        CNIC / Passport
                      </label>
                      <input
                        id="bk-new-cnic"
                        type="text"
                        placeholder="35202-1234567-1"
                        value={clientCnic}
                        onChange={(e) => setClientCnic(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="bk-new-addr" className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        City / Address
                      </label>
                      <input
                        id="bk-new-addr"
                        type="text"
                        placeholder="e.g. DHA Phase 6, Lahore"
                        value={clientAddress}
                        onChange={(e) => setClientAddress(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="bk-new-nominee" className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Nominee Name
                      </label>
                      <input
                        id="bk-new-nominee"
                        type="text"
                        placeholder="Next of Kin"
                        value={nomineeName}
                        onChange={(e) => setNomineeName(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="bk-new-rel" className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Nominee Relation
                      </label>
                      <input
                        id="bk-new-rel"
                        type="text"
                        placeholder="Spouse / Son / Brother"
                        value={nomineeRelation}
                        onChange={(e) => setNomineeRelation(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="bk-discount" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Discount (PKR)
                  </label>
                  <input
                    id="bk-discount"
                    type="number"
                    min={0}
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="bk-down" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Down Payment (PKR)
                  </label>
                  <input
                    id="bk-down"
                    type="number"
                    min={0}
                    value={downPayment}
                    onChange={(e) => setDownPayment(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="bk-months" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Installments (Months)
                  </label>
                  <input
                    id="bk-months"
                    type="number"
                    min={1}
                    max={60}
                    value={months}
                    onChange={(e) => setMonths(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/60 p-3 text-xs">
                <p className="font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Schedule Preview ({previewSchedule.length - 1} monthly installments)
                </p>
                <p className="font-mono font-bold text-slate-700 dark:text-slate-300">
                  Down: {formatPKR(previewSchedule[0]?.amount || 0)} · Monthly:{' '}
                  {formatPKR(previewSchedule[1]?.amount || 0)}
                </p>
              </div>

              {formError && <p className="text-xs font-bold text-red-600">{formError}</p>}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBookingPlotId(null)}
                  className="crystal-btn px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white disabled:opacity-60 shadow-sm"
                >
                  {busy ? 'Creating Booking...' : 'Confirm Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Register Real Estate Client / Customer Modal */}
      {showAddClientModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Add Real Estate Client / Customer
            </h3>
            <p className="text-xs font-normal text-slate-700 dark:text-slate-300 mt-0.5">
              Registers a verified client profile ready for plot bookings and allotment letters.
            </p>
            <form onSubmit={handleAddClientSubmit} className="mt-4 space-y-3">
              <div>
                <label htmlFor="re-cli-name" className="block text-xs font-bold mb-1">
                  Client Full Name *
                </label>
                <input
                  id="re-cli-name"
                  type="text"
                  required
                  placeholder="e.g. Ch. Aslam Parvez"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="re-cli-phone" className="block text-xs font-bold mb-1">
                    Phone / WhatsApp *
                  </label>
                  <input
                    id="re-cli-phone"
                    type="text"
                    required
                    placeholder="+92-300-1234567"
                    value={newClientPhone}
                    onChange={(e) => setNewClientPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="re-cli-cnic" className="block text-xs font-bold mb-1">
                    CNIC / NICOP
                  </label>
                  <input
                    id="re-cli-cnic"
                    type="text"
                    placeholder="35202-1234567-1"
                    value={newClientCnic}
                    onChange={(e) => setNewClientCnic(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="re-cli-addr" className="block text-xs font-bold mb-1">
                  City / Address
                </label>
                <input
                  id="re-cli-addr"
                  type="text"
                  placeholder="Lahore / Islamabad"
                  value={newClientAddress}
                  onChange={(e) => setNewClientAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="re-cli-nom" className="block text-xs font-bold mb-1">
                    Nominee Name
                  </label>
                  <input
                    id="re-cli-nom"
                    type="text"
                    placeholder="Next of Kin"
                    value={newClientNominee}
                    onChange={(e) => setNewClientNominee(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="re-cli-rel" className="block text-xs font-bold mb-1">
                    Nominee Relation
                  </label>
                  <input
                    id="re-cli-rel"
                    type="text"
                    placeholder="Spouse / Son"
                    value={newClientRelation}
                    onChange={(e) => setNewClientRelation(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              {clientFormError && <p className="text-xs font-bold text-red-600">{clientFormError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddClientModal(false)}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white disabled:opacity-60"
                >
                  {busy ? 'Saving...' : 'Save Client'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Payment Receipt Modal */}
      {receiptBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Record Installment Receipt
            </h3>
            <p className="text-xs font-normal text-slate-500 mt-0.5">{receiptBooking.bookingNo}</p>

            <form onSubmit={handleSubmitReceipt} className="mt-4 space-y-3">
              <div>
                <label htmlFor="rcp-amt" className="block text-xs font-bold mb-1">
                  Amount Received (PKR)
                </label>
                <input
                  id="rcp-amt"
                  type="number"
                  min={1}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label htmlFor="rcp-method" className="block text-xs font-bold mb-1">
                  Payment Method
                </label>
                <select
                  id="rcp-method"
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                >
                  <option value="Bank Transfer">Bank Transfer / IBFT</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Cash">Cash</option>
                  <option value="Online">Online Portal</option>
                </select>
              </div>
              <div>
                <label htmlFor="rcp-ref" className="block text-xs font-bold mb-1">
                  Bank / Cheque Reference #
                </label>
                <input
                  id="rcp-ref"
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="e.g. HBL-IBFT-99210"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReceiptBooking(null)}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white shadow-sm"
                >
                  {busy ? 'Posting...' : 'Post Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Allotment Letter with QR Code */}
      {allotmentBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white text-slate-900 p-8 shadow-2xl">
            {(() => {
              const client = db.clients.find((c) => c.id === allotmentBooking.clientId);
              const plot = db.plots.find((p) => p.id === allotmentBooking.plotId);
              const soc = db.societies.find((s) => s.id === allotmentBooking.societyId);
              const qr = buildQrMatrix(`${allotmentBooking.bookingNo}|${client?.cnic}|${plot?.unitNumber}`);
              return (
                <>
                  <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
                    <div>
                      <h2 className="text-lg font-bold tracking-tight">MARKAZ REAL ESTATE & BUILDERS</h2>
                      <p className="text-xs font-normal text-slate-600">
                        Official Booking Confirmation & Provisional Allotment Letter
                      </p>
                      <p className="text-xs font-mono font-bold mt-1">
                        Ref: {allotmentBooking.bookingNo} · Date: {allotmentBooking.bookingDate}
                      </p>
                    </div>
                    <svg viewBox="0 0 21 21" className="h-16 w-16 shrink-0" aria-label="Verification QR Code">
                      {qr.map((row, r) =>
                        row.map((on, c) =>
                          on ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0f172a" /> : null
                        )
                      )}
                    </svg>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <p className="font-normal text-slate-500">Allottee Name</p>
                      <p className="font-bold text-sm">{client?.name}</p>
                      <p className="font-normal text-slate-600">CNIC: {client?.cnic}</p>
                      <p className="font-normal text-slate-600">Nominee: {client?.nomineeName} ({client?.nomineeRelation})</p>
                    </div>
                    <div>
                      <p className="font-normal text-slate-500">Property Details</p>
                      <p className="font-bold text-sm">{plot?.unitNumber} ({plot?.sizeLabel})</p>
                      <p className="font-normal text-slate-600">{soc?.name} · {plot?.block}</p>
                      <p className="font-mono font-bold mt-1">Net Price: {formatPKR(allotmentBooking.netPrice)}</p>
                    </div>
                  </div>

                  <p className="mt-5 text-[11px] font-normal text-slate-600 leading-relaxed border-t border-slate-200 pt-3">
                    Terms & Conditions: This provisional allotment is subject to timely clearance of
                    scheduled installments and society by-laws. Scan the QR code above to verify
                    authenticity against Markaz Group OS.
                  </p>

                  <div className="mt-6 flex justify-end gap-2 no-print">
                    <button
                      type="button"
                      onClick={() => setAllotmentBooking(null)}
                      className="crystal-btn px-3 py-2 rounded-lg border border-slate-300 text-xs font-bold"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="crystal-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-xs font-bold text-white"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print Allotment Letter
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Printable Client Ledger Modal */}
      {ledgerBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="crystal-card w-full max-w-2xl rounded-xl p-6 shadow-2xl">
            {(() => {
              const client = db.clients.find((c) => c.id === ledgerBooking.clientId);
              const plot = db.plots.find((p) => p.id === ledgerBooking.plotId);
              const bkReceipts = db.receipts.filter((r) => r.bookingId === ledgerBooking.id);
              return (
                <>
                  <div className="flex items-start justify-between border-b border-slate-200/70 dark:border-slate-800/70 pb-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Client Ledger — {client?.name} ({ledgerBooking.bookingNo})
                      </h3>
                      <p className="text-xs font-normal text-slate-500">
                        Unit: {plot?.unitNumber} · Net Price: {formatPKR(ledgerBooking.netPrice)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLedgerBooking(null)}
                      className="text-xs font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      Close
                    </button>
                  </div>

                  <div className="mt-4 max-h-72 overflow-y-auto">
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                      Installment Schedule ({ledgerBooking.installments.length})
                    </h4>
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200/80 dark:border-slate-800/80 text-slate-500">
                        <tr>
                          <th className="py-1.5 font-bold">Title</th>
                          <th className="py-1.5 font-bold">Due</th>
                          <th className="py-1.5 font-bold text-right">Amount</th>
                          <th className="py-1.5 font-bold text-right">Paid</th>
                          <th className="py-1.5 font-bold text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100/80 dark:divide-slate-800/80">
                        {ledgerBooking.installments.map((inst) => (
                          <tr key={inst.id}>
                            <td className="py-1.5 font-bold">{inst.title}</td>
                            <td className="py-1.5 font-mono font-normal">{inst.dueDate}</td>
                            <td className="py-1.5 text-right font-mono font-bold">{formatPKR(inst.amount)}</td>
                            <td className="py-1.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                              {formatPKR(inst.paidAmount)}
                            </td>
                            <td className="py-1.5 text-right font-bold">{inst.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mt-4 mb-2">
                      Posted Receipts ({bkReceipts.length})
                    </h4>
                    <div className="divide-y divide-slate-100/80 dark:divide-slate-800/80 text-xs">
                      {bkReceipts.map((r) => (
                        <div key={r.id} className="py-1.5 flex justify-between font-mono">
                          <span className="font-normal">
                            {r.receiptNo} · {r.date} · {r.method} ({r.referenceNo})
                          </span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-400">
                            {formatPKR(r.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 flex justify-end gap-2 no-print">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="crystal-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white shadow-sm"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print Client Statement
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Add Society Modal */}
      {showAddSociety && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Register Housing Society</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onAddSociety({
                  name: socName,
                  location: socLoc,
                  developer: socDev,
                  commissionRatePct: Number(socComm) || 3,
                });
                setShowAddSociety(false);
                setSocName('');
                setSocLoc('');
              }}
              className="mt-4 space-y-3"
            >
              <input
                type="text"
                required
                placeholder="Society Name (e.g. DHA Phase 9 Town)"
                value={socName}
                onChange={(e) => setSocName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                placeholder="City / Location"
                value={socLoc}
                onChange={(e) => setSocLoc(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Developer Name"
                  value={socDev}
                  onChange={(e) => setSocDev(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  step="0.5"
                  placeholder="Comm %"
                  value={socComm}
                  onChange={(e) => setSocComm(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddSociety(false)}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button type="submit" className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white shadow-sm">
                  Save Society
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Plot Unit Modal */}
      {showAddPlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Add Plot / File / Unit</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onAddPlot({
                  societyId: newPlotSoc || db.societies[0]?.id,
                  block: newPlotBlock,
                  unitNumber: newPlotUnit,
                  itemType: 'Plot',
                  sizeLabel: newPlotSize,
                  category: 'General',
                  price: Number(newPlotPrice) || 10000000,
                });
                setShowAddPlot(false);
                setNewPlotUnit('');
              }}
              className="mt-4 space-y-3"
            >
              <select
                value={newPlotSoc}
                onChange={(e) => setNewPlotSoc(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              >
                {db.societies.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Unit # (e.g. Plot 409-B)"
                  value={newPlotUnit}
                  onChange={(e) => setNewPlotUnit(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Block / Sector"
                  value={newPlotBlock}
                  onChange={(e) => setNewPlotBlock(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Size (e.g. 10 Marla)"
                  value={newPlotSize}
                  onChange={(e) => setNewPlotSize(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  required
                  placeholder="Price (PKR)"
                  value={newPlotPrice}
                  onChange={(e) => setNewPlotPrice(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddPlot(false)}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button type="submit" className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white shadow-sm">
                  Add to Inventory
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk CSV Import Modal */}
      {showImportPlots && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Bulk Import Inventory (CSV)</h3>
            <p className="text-xs font-normal text-slate-500 mt-0.5">Format per line: Block, UnitNumber, SizeLabel, Price</p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const rows = importText
                  .split('\n')
                  .map((line) => line.split(',').map((s) => s.trim()))
                  .filter((parts) => parts.length >= 4)
                  .map(([block, unitNumber, sizeLabel, price]) => ({
                    block,
                    unitNumber,
                    sizeLabel,
                    price: Number(price) || 0,
                  }));
                await onImportPlots(newPlotSoc || db.societies[0]?.id, rows);
                setShowImportPlots(false);
              }}
              className="mt-4 space-y-3"
            >
              <select
                value={newPlotSoc}
                onChange={(e) => setNewPlotSoc(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              >
                {db.societies.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <textarea
                rows={4}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportPlots(false)}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button type="submit" className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white shadow-sm">
                  Import Plots
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Booking Modal */}
      {transferBookingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Transfer Booking — {transferBookingTarget.bookingNo}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onTransferBooking(transferBookingTarget.id, {
                  newClientName: txName,
                  newClientCnic: txCnic,
                  newClientPhone: txPhone,
                  transferFee: Number(txFee) || 0,
                });
                setTransferBookingTarget(null);
                setTxName('');
                setTxCnic('');
                setTxPhone('');
              }}
              className="mt-4 space-y-3"
            >
              <input
                type="text"
                required
                placeholder="New Owner Full Name"
                value={txName}
                onChange={(e) => setTxName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="CNIC"
                  value={txCnic}
                  onChange={(e) => setTxCnic(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder="Phone (+92-...)"
                  value={txPhone}
                  onChange={(e) => setTxPhone(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="tx-fee" className="block text-xs font-bold mb-1">
                  Transfer Fee (PKR)
                </label>
                <input
                  id="tx-fee"
                  type="number"
                  min={0}
                  value={txFee}
                  onChange={(e) => setTxFee(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTransferBookingTarget(null)}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button type="submit" className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white shadow-sm">
                  Confirm Transfer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Promise to Pay Modal */}
      {ptpTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-sm rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Set Promise-to-Pay ({ptpTarget.title})
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onSetPromiseToPay(ptpTarget.bookingId, ptpTarget.instId, ptpDate);
                setPtpTarget(null);
              }}
              className="mt-4 space-y-3"
            >
              <input
                type="date"
                required
                value={ptpDate}
                onChange={(e) => setPtpDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPtpTarget(null)}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button type="submit" className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white shadow-sm">
                  Save Promise Date
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
