import type {
  BagLayoutBlueprint,
  Booking,
  BusinessUnit,
  CarpenterOrder,
  CarpenterOrderStatus,
  CarpenterPaymentMethod,
  CarpenterPaymentRecord,
  CarpenterWorkType,
  CncProductionSession,
  CustomerLedgerRow,
  ExpenseRecord,
  GroupDatabase,
  InstallmentItem,
  JournalEntry,
  MeasurementUnit,
  OrderLineItem,
  PartnerShareEntry,
  StockMovementType,
  UserRole,
} from '../types/erp';

export const CNC_WORK_TYPES: CarpenterWorkType[] = [
  '2D CNC Cutting',
  '3D CNC Carving',
  'MDF Jali Design',
  'Door Design',
  'Wall Panels',
];

export const CNC_ORDER_STATUSES: CarpenterOrderStatus[] = [
  'New Order',
  'Design Pending',
  'Design Completed',
  'Machine Processing',
  'Work Completed',
  'Delivered',
  'Payment Pending',
];

export const CNC_PAYMENT_METHODS: CarpenterPaymentMethod[] = [
  'Cash',
  'Bank',
  'JazzCash',
  'Easypaisa',
];

export const CNC_ALL_PAYMENT_METHOD_LABELS: CarpenterPaymentMethod[] = [
  'Cash',
  'Bank',
  'JazzCash',
  'Easypaisa',
  'JazzCash / Easypaisa',
];

export const CNC_EXPENSE_CATEGORIES: string[] = [
  'MDF Sheet Purchase',
  'Wood & Material',
  'Electricity Bill',
  'Machine Repair',
  'CNC Tools & Bits',
  'Staff Salaries',
  'Shop Rent',
  'Transport',
  'Other Expenses',
];

export function formatPKR(amount: number, compact = false): string {
  const safe = Math.round(Number.isFinite(amount) ? amount : 0);
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  if (compact) {
    if (abs >= 10_000_000) return `${sign}PKR ${(abs / 10_000_000).toFixed(2)} Cr`;
    if (abs >= 100_000) return `${sign}PKR ${(abs / 100_000).toFixed(2)} Lac`;
    if (abs >= 1_000) return `${sign}PKR ${(abs / 1_000).toFixed(1)}K`;
  }
  return `${sign}PKR ${abs.toLocaleString('en-PK')}`;
}

export function formatDateLocalized(isoDate: string, includeHijri = false): string {
  if (!isoDate) return '-';
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return isoDate;
  const greg = dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  if (!includeHijri) return greg;
  try {
    const hijri = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(dt);
    return `${greg} · ${hijri}`;
  } catch {
    return greg;
  }
}

export function generateInstallmentSchedule(params: {
  bookingId: string;
  netPrice: number;
  downPayment: number;
  months: number;
  startDateIso: string;
}): InstallmentItem[] {
  const { bookingId, netPrice, downPayment, months, startDateIso } = params;
  if (months < 1) throw new Error('Installment months must be at least 1');
  if (downPayment < 0 || downPayment > netPrice) {
    throw new Error('Down payment must be between 0 and net price');
  }

  const start = new Date(startDateIso);
  const items: InstallmentItem[] = [
    {
      id: `${bookingId}-inst-0`,
      sequence: 0,
      title: 'Down Payment / Booking Token',
      dueDate: start.toISOString().slice(0, 10),
      amount: Math.round(downPayment),
      paidAmount: Math.round(downPayment),
      status: 'Paid',
    },
  ];

  const remaining = Math.round(netPrice - downPayment);
  if (remaining <= 0) return items;

  const baseMonthly = Math.floor(remaining / months);
  let distributed = 0;

  for (let i = 1; i <= months; i++) {
    const due = new Date(start);
    due.setMonth(due.getMonth() + i);
    const amount = i === months ? remaining - distributed : baseMonthly;
    distributed += amount;
    items.push({
      id: `${bookingId}-inst-${i}`,
      sequence: i,
      title: `Installment #${i}`,
      dueDate: due.toISOString().slice(0, 10),
      amount,
      paidAmount: 0,
      status: 'Pending',
    });
  }

  return items;
}

export function calculateCommission(params: {
  salePrice: number;
  societyCommissionPct: number;
  agentSplitPct: number;
}): { receivableFromSociety: number; payableToAgent: number; agencyMargin: number } {
  const receivable = Math.round((params.salePrice * params.societyCommissionPct) / 100);
  const payable = Math.round((receivable * params.agentSplitPct) / 100);
  return {
    receivableFromSociety: receivable,
    payableToAgent: payable,
    agencyMargin: receivable - payable,
  };
}

export function convertToInches(value: number, unit: MeasurementUnit = 'in'): number {
  const safe = Number.isFinite(value) && value > 0 ? value : 0;
  switch (unit) {
    case 'ft':
      return Number((safe * 12).toFixed(4));
    case 'mm':
      return Number((safe / 25.4).toFixed(4));
    case 'cm':
      return Number((safe / 2.54).toFixed(4));
    case 'in':
    default:
      return safe;
  }
}

export function computeOrderPaymentStatus(
  totalAmount: number,
  advancePaid: number
): 'Unpaid' | 'Partial' | 'Paid' | 'Overpaid' {
  const total = Math.round(totalAmount || 0);
  const paid = Math.round(advancePaid || 0);
  if (paid <= 0) return 'Unpaid';
  if (paid < total) return 'Partial';
  if (paid === total) return 'Paid';
  return 'Overpaid';
}

export function calculateCarpenterOrderPrice(params: {
  widthIn: number;
  heightIn: number;
  measurementUnit?: MeasurementUnit;
  ratePerSqFt: number;
  quantity: number;
  discount?: number;
  additionalCharges?: number;
  pricingMode?: 'Per Sq.ft' | 'Per Piece';
  ratePerUnit?: number;
  lineItems?: OrderLineItem[];
  priceOverrideAmount?: number;
}): {
  widthInches: number;
  heightInches: number;
  areaSqFt: number;
  subtotalAmount: number;
  additionalCharges: number;
  discount: number;
  grossAmount: number;
  netAmount: number;
} {
  const discount = Math.max(0, Math.round(params.discount ?? 0));
  const additionalCharges = Math.max(0, Math.round(params.additionalCharges ?? 0));

  let widthInches = convertToInches(params.widthIn, params.measurementUnit || 'in');
  let heightInches = convertToInches(params.heightIn, params.measurementUnit || 'in');
  let areaSqFt = Math.max(0.01, (widthInches * heightInches) / 144);
  if (widthInches <= 0 || heightInches <= 0) {
    areaSqFt = 1;
  }

  let subtotalAmount = 0;
  if (params.lineItems && params.lineItems.length > 0) {
    let totalSqFt = 0;
    for (const item of params.lineItems) {
      const wIn = convertToInches(item.width, item.unit || 'in');
      const hIn = convertToInches(item.height, item.unit || 'in');
      const itemArea = Math.max(0.01, (wIn * hIn) / 144);
      const qty = Math.max(1, item.quantity);
      const lineTotal =
        item.pricingMode === 'Per Piece'
          ? Math.round(item.ratePerUnit * qty)
          : Math.round(itemArea * item.ratePerUnit * qty);
      subtotalAmount += lineTotal;
      totalSqFt += itemArea * qty;
    }
    areaSqFt = Number(totalSqFt.toFixed(2));
    widthInches = convertToInches(params.lineItems[0].width, params.lineItems[0].unit || 'in');
    heightInches = convertToInches(params.lineItems[0].height, params.lineItems[0].unit || 'in');
  } else {
    const qty = Math.max(1, params.quantity);
    const effectiveRate =
      typeof params.ratePerUnit === 'number' && params.ratePerUnit > 0
        ? params.ratePerUnit
        : params.ratePerSqFt;
    // Preserve integer min 1 sq.ft compatibility for Per Sq.ft orders when dimensions >= 12x12
    const billedAreaSqFt = areaSqFt < 1 && params.measurementUnit === 'in' && params.widthIn * params.heightIn >= 144 ? 1 : areaSqFt;
    subtotalAmount =
      params.pricingMode === 'Per Piece'
        ? Math.round(effectiveRate * qty)
        : Math.round(Math.max(0.25, billedAreaSqFt) * effectiveRate * qty);
    areaSqFt = Number(areaSqFt.toFixed(2));
  }

  const computedGross = subtotalAmount + additionalCharges;
  const hasOverride =
    typeof params.priceOverrideAmount === 'number' &&
    Number.isFinite(params.priceOverrideAmount) &&
    params.priceOverrideAmount >= 0;
  const netAmount = hasOverride
    ? Math.round(params.priceOverrideAmount!)
    : Math.max(0, computedGross - discount);

  return {
    widthInches: Number(widthInches.toFixed(2)),
    heightInches: Number(heightInches.toFixed(2)),
    areaSqFt: Number(areaSqFt.toFixed(2)),
    subtotalAmount,
    additionalCharges,
    discount,
    grossAmount: computedGross,
    netAmount,
  };
}

function normalizePhoneTail(phone?: string): string {
  return (phone || '').replace(/\D/g, '').slice(-10);
}

export function computeChronologicalCustomerLedger(
  db: Pick<GroupDatabase, 'carpenterOrders' | 'carpenterPayments' | 'customers'>,
  customerName: string,
  customerPhone?: string,
  dateFrom?: string,
  dateTo?: string,
  customerId?: string
) {
  const normName = customerName.trim().toLowerCase();
  const normPhone = normalizePhoneTail(customerPhone);

  const profile = (db.customers || []).find((c) => {
    if (customerId && c.id === customerId) return true;
    const cPhone = normalizePhoneTail(c.phone);
    if (normPhone.length >= 7 && cPhone.length >= 7 && cPhone === normPhone) return true;
    return normName.length > 0 && c.name.trim().toLowerCase() === normName;
  });

  const targetName = (profile?.name || customerName).trim().toLowerCase();
  const targetPhone = normalizePhoneTail(profile?.phone || customerPhone);

  const matchesParty = (name: string, phone?: string, recCustId?: string) => {
    if (profile && recCustId && recCustId === profile.id) return true;
    const pName = name.trim().toLowerCase();
    const pPhone = normalizePhoneTail(phone);
    if (targetPhone.length >= 7 && pPhone.length >= 7 && pPhone === targetPhone) return true;
    return targetName.length > 0 && pName === targetName;
  };

  const orders = (db.carpenterOrders || [])
    .filter((o) => matchesParty(o.customerName, o.customerPhone, o.customerId))
    .sort((a, b) => (a.orderDate || a.deliveryDate || '').localeCompare(b.orderDate || b.deliveryDate || ''));
  const orderIds = new Set(orders.map((o) => o.id));

  const explicitPayments: CarpenterPaymentRecord[] = (db.carpenterPayments || []).filter(
    (p) => orderIds.has(p.orderId) || matchesParty(p.customerName, p.customerPhone, p.customerId)
  );

  // Fallback synthetic advance entries for legacy orders without explicit carpenterPayments rows
  const recordedByOrder = new Map<string, number>();
  for (const p of explicitPayments) {
    recordedByOrder.set(p.orderId, (recordedByOrder.get(p.orderId) || 0) + p.amount);
  }
  const allPayments: CarpenterPaymentRecord[] = [...explicitPayments];
  for (const o of orders) {
    const recorded = recordedByOrder.get(o.id) || 0;
    if (o.advancePaid > recorded) {
      allPayments.push({
        id: `legacy-pay-${o.id}`,
        receiptNo: `ADV-${o.orderNo}`,
        businessUnitId: o.businessUnitId,
        orderId: o.id,
        orderNo: o.orderNo,
        customerId: o.customerId,
        customerName: o.customerName,
        customerPhone: o.customerPhone,
        date: o.orderDate || o.deliveryDate,
        amount: o.advancePaid - recorded,
        method: 'Cash',
        paymentType: 'Advance',
        notes: 'Initial order advance',
      });
    }
  }

  type RawEvent = Omit<CustomerLedgerRow, 'runningBalance'> & { seq: number };
  const events: RawEvent[] = [];
  let seq = 0;

  for (const o of orders) {
    const dt = (o.orderDate || o.deliveryDate || '2026-01-01').slice(0, 10);
    events.push({
      id: `ord-evt-${o.id}`,
      date: dt,
      sortTime: `${dt}T08:00:00Z`,
      seq: seq++,
      refNo: o.invoiceNo || o.orderNo,
      type: 'Order Bill',
      description: `${o.workType || 'CNC Job'} — ${o.designName} (${o.quantity} ${o.pricingMode === 'Per Piece' ? 'Pcs' : 'Pcs'})`,
      orderId: o.id,
      debit: Math.round(o.totalAmount),
      credit: 0,
    });
  }

  for (const p of allPayments) {
    const dt = (p.date || '2026-01-01').slice(0, 10);
    const isRefund = p.paymentType === 'Refund' || p.amount < 0;
    const absAmt = Math.abs(Math.round(p.amount));
    events.push({
      id: `pay-evt-${p.id}`,
      date: dt,
      sortTime: p.createdAt || `${dt}T12:00:00Z`,
      seq: seq++,
      refNo: p.receiptNo,
      type: isRefund
        ? 'Refund'
        : p.paymentType === 'Advance'
          ? 'Advance'
          : p.paymentType === 'Credit Adjustment'
            ? 'Adjustment'
            : 'Payment',
      description: `${p.paymentType} for ${p.orderNo}${p.referenceNo ? ` · Ref: ${p.referenceNo}` : ''}${p.notes ? ` — ${p.notes}` : ''}`,
      method: p.method,
      orderId: p.orderId,
      paymentId: p.id,
      debit: isRefund ? absAmt : 0,
      credit: isRefund ? 0 : absAmt,
    });
  }

  events.sort((a, b) => {
    const dCmp = a.date.localeCompare(b.date);
    if (dCmp !== 0) return dCmp;
    // Order Bill sits before same-day Advance/Payment so running balance shows Bill 50k -> Payment -20k -> 30k
    if (a.type === 'Order Bill' && b.type !== 'Order Bill') return -1;
    if (b.type === 'Order Bill' && a.type !== 'Order Bill') return 1;
    return a.seq - b.seq;
  });

  let openingBalance = 0;
  const rows: CustomerLedgerRow[] = [];
  let running = 0;
  let rangeDebit = 0;
  let rangeCredit = 0;

  for (const ev of events) {
    if (dateFrom && ev.date < dateFrom) {
      openingBalance += ev.debit - ev.credit;
      running = openingBalance;
      continue;
    }
    if (dateTo && ev.date > dateTo) {
      continue;
    }
    running = running + ev.debit - ev.credit;
    rangeDebit += ev.debit;
    rangeCredit += ev.credit;
    rows.push({
      id: ev.id,
      date: ev.date,
      sortTime: ev.sortTime,
      refNo: ev.refNo,
      type: ev.type,
      description: ev.description,
      method: ev.method,
      orderId: ev.orderId,
      paymentId: ev.paymentId,
      debit: ev.debit,
      credit: ev.credit,
      runningBalance: running,
    });
  }

  const totalWorkAmount = orders.reduce((s, o) => s + o.totalAmount, 0);
  const totalPaid = orders.reduce((s, o) => s + o.advancePaid, 0);
  const advanceTotal = allPayments
    .filter((p) => p.paymentType === 'Advance' && !p.isReversal)
    .reduce((s, p) => s + p.amount, 0);
  const furtherPaymentsTotal = Math.max(0, totalPaid - advanceTotal);
  const balanceDue = Math.max(0, totalWorkAmount - totalPaid);
  const paymentsDescending = [...allPayments].sort((a, b) => b.date.localeCompare(a.date));

  return {
    customerCode: profile?.customerCode || 'CUST-UNREG',
    customerId: profile?.id,
    customerName: profile?.name || orders[0]?.customerName || customerName,
    customerPhone: profile?.phone || orders[0]?.customerPhone || customerPhone || '',
    address: profile?.address || orders[0]?.siteAddress || '-',
    createdAt: profile?.createdAt || orders[0]?.orderDate || '-',
    creditBalance: Math.max(0, profile?.creditBalance || 0),
    totalOrdersCount: orders.length,
    totalWorkAmount,
    totalPaid,
    advanceTotal,
    furtherPaymentsTotal,
    balanceDue,
    openingBalance,
    rangeDebit,
    rangeCredit,
    closingBalance: rows.length > 0 ? rows[rows.length - 1].runningBalance : openingBalance,
    rows,
    orders,
    payments: paymentsDescending,
  };
}

export function computeCarpenterCustomerKhata(
  db: Pick<GroupDatabase, 'carpenterOrders' | 'carpenterPayments' | 'customers'>,
  customerName: string,
  customerPhone?: string
) {
  return computeChronologicalCustomerLedger(db, customerName, customerPhone);
}

export function computeCarpenterMonthlyReport(
  db: Pick<
    GroupDatabase,
    'carpenterOrders' | 'carpenterPayments' | 'expenses' | 'incomes' | 'cncMachines' | 'cncMachineLogs'
  >,
  monthPrefix?: string, // e.g. '2026-11' or 'all'
  referenceDateIso?: string
) {
  const refDate = (referenceDateIso || new Date().toISOString()).slice(0, 10);
  const activeMonth = monthPrefix && monthPrefix !== 'all' ? monthPrefix : refDate.slice(0, 7);
  const activeYear = activeMonth.slice(0, 4);
  const filterByMonth = monthPrefix !== 'all';

  const orderDateOf = (o: CarpenterOrder) => (o.orderDate || o.deliveryDate || refDate).slice(0, 10);
  const allOrders = db.carpenterOrders || [];
  const orders = filterByMonth
    ? allOrders.filter((o) => orderDateOf(o).startsWith(activeMonth))
    : allOrders;

  const isCompletedStatus = (s: CarpenterOrderStatus) =>
    s === 'Work Completed' || s === 'Delivered' || s === 'Completed';

  const ordersReceived = orders.length;
  const ordersCompleted = orders.filter((o) => isCompletedStatus(o.status)).length;
  const ordersPending = ordersReceived - ordersCompleted;
  const totalBilled = orders.reduce((s, o) => s + o.totalAmount, 0);

  const allPayments = db.carpenterPayments || [];
  const paymentsInScope = filterByMonth
    ? allPayments.filter((p) => p.date.slice(0, 7) === activeMonth)
    : allPayments;

  const carpIncomes = (db.incomes || []).filter((i) => i.businessUnitId === 'unit-carp');
  const incomesInScope = filterByMonth
    ? carpIncomes.filter((i) => i.date.slice(0, 7) === activeMonth)
    : carpIncomes;

  // Collected calculation across payments + direct order advances lacking explicit rows + other CNC incomes
  const explicitOrderIds = new Set(allPayments.map((p) => p.orderId));
  const legacyAdvanceSum = orders
    .filter((o) => !explicitOrderIds.has(o.id))
    .reduce((s, o) => s + o.advancePaid, 0);

  const totalCollected =
    paymentsInScope.reduce((s, p) => s + p.amount, 0) +
    legacyAdvanceSum +
    incomesInScope.reduce((s, i) => s + i.amount, 0);

  const totalRemainingBalance = orders.reduce(
    (s, o) => s + Math.max(0, o.totalAmount - o.advancePaid),
    0
  );

  // Daily / Monthly / Annual income breakdowns
  const incomeEntries = [
    ...allPayments.map((p) => ({ date: p.date.slice(0, 10), amount: p.amount, method: p.method })),
    ...carpIncomes.map((i) => ({ date: i.date.slice(0, 10), amount: i.amount, method: i.paymentMode })),
  ];
  const dailyIncome = incomeEntries
    .filter((e) => e.date === refDate)
    .reduce((s, e) => s + e.amount, 0);
  const monthlyIncome = incomeEntries
    .filter((e) => e.date.startsWith(activeMonth))
    .reduce((s, e) => s + e.amount, 0);
  const annualIncome = incomeEntries
    .filter((e) => e.date.startsWith(activeYear))
    .reduce((s, e) => s + e.amount, 0);

  const incomeByMethod: Record<CarpenterPaymentMethod, number> = {
    Cash: 0,
    Bank: 0,
    JazzCash: 0,
    Easypaisa: 0,
    'JazzCash / Easypaisa': 0,
  };
  for (const e of incomeEntries) {
    if (!filterByMonth || e.date.startsWith(activeMonth)) {
      incomeByMethod[e.method] = (incomeByMethod[e.method] || 0) + e.amount;
    }
  }

  // Expenses in unit-carp (subtracting reversals since reversal amount is negative)
  const carpExpensesAll = (db.expenses || []).filter(
    (e) => e.businessUnitId === 'unit-carp' && e.status !== 'Rejected'
  );
  const expensesInScope = filterByMonth
    ? carpExpensesAll.filter((e) => e.date.slice(0, 7) === activeMonth)
    : carpExpensesAll;

  const totalShopExpenses = expensesInScope.reduce((s, e) => s + e.amount, 0);
  const directOrderCosts = orders.reduce(
    (s, o) => s + o.materialCost + o.machiningLaborCost,
    0
  );
  const totalExpenses = totalShopExpenses + directOrderCosts;
  const netProfit = totalBilled - totalExpenses;
  const netCashFlow = totalCollected - totalShopExpenses;

  const expenseByCategory: Record<string, number> = {};
  for (const cat of CNC_EXPENSE_CATEGORIES) expenseByCategory[cat] = 0;
  for (const e of expensesInScope) {
    expenseByCategory[e.category] = (expenseByCategory[e.category] || 0) + e.amount;
  }

  // Machine & Production Stats
  const allLogs = db.cncMachineLogs || [];
  const logsInScope = filterByMonth
    ? allLogs.filter((l) => l.date.slice(0, 7) === activeMonth)
    : allLogs;
  const totalRuntimeHours =
    logsInScope.length > 0
      ? Number(logsInScope.reduce((s, l) => s + l.hoursRun, 0).toFixed(1))
      : (db.cncMachines || []).reduce((s, m) => s + m.runtimeHours, 0);
  const totalDowntimeHours = Number(
    logsInScope.reduce((s, l) => s + l.downtimeHours, 0).toFixed(1)
  );
  const totalElectricityCost = logsInScope.reduce((s, l) => s + l.electricityCost, 0);
  const toolChangesCount = logsInScope.filter((l) => l.logType === 'Tool Bit Change').length;
  const repairsCount = logsInScope.filter((l) => l.logType === 'Machine Repair').length;
  const totalOutputSqFt = Number(
    logsInScope.reduce((s, l) => s + l.outputSqFt, 0).toFixed(1)
  );

  return {
    activeMonth,
    refDate,
    ordersReceived,
    ordersCompleted,
    ordersPending,
    totalBilled,
    totalCollected,
    totalRemainingBalance,
    totalShopExpenses,
    directOrderCosts,
    totalExpenses,
    netCashFlow,
    netProfit,
    dailyIncome,
    monthlyIncome,
    annualIncome,
    incomeByMethod,
    expenseByCategory,
    machineStats: {
      totalRuntimeHours,
      totalDowntimeHours,
      totalElectricityCost,
      toolChangesCount,
      repairsCount,
      totalOutputSqFt,
      logsCount: logsInScope.length,
    },
  };
}

export function computeSessionActiveMinutes(
  session: Pick<CncProductionSession, 'startTime' | 'endTime' | 'status' | 'pauseEvents' | 'downtimeMinutes'>,
  nowIso?: string
): {
  elapsedMinutes: number;
  pausedMinutes: number;
  activeMinutes: number;
} {
  const startMs = new Date(session.startTime).getTime();
  const endMs = new Date(session.endTime || nowIso || new Date().toISOString()).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return { elapsedMinutes: 0, pausedMinutes: 0, activeMinutes: 0 };
  }
  const elapsedMs = endMs - startMs;
  let pausedMs = 0;
  for (const ev of session.pauseEvents || []) {
    const pStart = new Date(ev.pausedAt).getTime();
    const pEnd = new Date(ev.resumedAt || session.endTime || nowIso || new Date().toISOString()).getTime();
    if (Number.isFinite(pStart) && Number.isFinite(pEnd) && pEnd > pStart) {
      pausedMs += pEnd - pStart;
    }
  }
  const elapsedMinutes = Math.round((elapsedMs / 60000) * 10) / 10;
  const pausedMinutes = Math.round((pausedMs / 60000) * 10) / 10;
  const downtime = Math.max(0, session.downtimeMinutes || 0);
  const activeMinutes = Math.max(0, Math.round((elapsedMinutes - pausedMinutes - downtime) * 10) / 10);
  return { elapsedMinutes, pausedMinutes, activeMinutes };
}

export function computeCncPeriodAnalytics(
  db: Pick<
    GroupDatabase,
    'carpenterOrders' | 'carpenterPayments' | 'expenses' | 'incomes' | 'cncMachines' | 'cncMachineLogs' | 'supplierBills'
  >,
  period: 'today' | 'month' | 'year' | 'all' | 'custom',
  customFrom?: string,
  customTo?: string,
  refDateIso?: string
) {
  const today = (refDateIso || new Date().toISOString()).slice(0, 10);
  const monthPrefix = today.slice(0, 7);
  const yearPrefix = today.slice(0, 4);

  const inPeriod = (dateStr?: string) => {
    const d = (dateStr || today).slice(0, 10);
    if (period === 'all') return true;
    if (period === 'today') return d === today;
    if (period === 'month') return d.startsWith(monthPrefix);
    if (period === 'year') return d.startsWith(yearPrefix);
    if (period === 'custom') {
      if (customFrom && d < customFrom) return false;
      if (customTo && d > customTo) return false;
      return true;
    }
    return true;
  };

  const orders = (db.carpenterOrders || []).filter((o) =>
    inPeriod(o.orderDate || o.deliveryDate)
  );
  const orderBilling = orders.reduce((s, o) => s + o.totalAmount, 0);

  const allPayments = db.carpenterPayments || [];
  const paymentsInPeriod = allPayments.filter((p) => inPeriod(p.date));
  const carpIncomes = (db.incomes || []).filter(
    (i) => i.businessUnitId === 'unit-carp' && inPeriod(i.date)
  );

  // Legacy advances not backed by explicit carpenterPayments rows
  const explicitIds = new Set(allPayments.map((p) => p.orderId));
  const legacyAdvance = orders
    .filter((o) => !explicitIds.has(o.id))
    .reduce((s, o) => s + o.advancePaid, 0);

  const paymentsReceived =
    paymentsInPeriod.reduce((s, p) => s + p.amount, 0) +
    legacyAdvance +
    carpIncomes.reduce((s, i) => s + i.amount, 0);

  const outstandingBalance = (db.carpenterOrders || []).reduce(
    (s, o) => s + Math.max(0, o.totalAmount - o.advancePaid),
    0
  );

  const expensesPaid = (db.expenses || [])
    .filter(
      (e) =>
        e.businessUnitId === 'unit-carp' &&
        e.status !== 'Rejected' &&
        inPeriod(e.date)
    )
    .reduce((s, e) => s + e.amount, 0);

  const directCogs = orders.reduce(
    (s, o) => s + o.materialCost + o.machiningLaborCost,
    0
  );
  const netCashFlow = paymentsReceived - expensesPaid;
  const netProfit = orderBilling - expensesPaid - directCogs;

  const methodTotals: Record<string, number> = {
    Cash: 0,
    Bank: 0,
    JazzCash: 0,
    Easypaisa: 0,
    'JazzCash / Easypaisa': 0,
  };
  for (const p of paymentsInPeriod) {
    methodTotals[p.method] = (methodTotals[p.method] || 0) + p.amount;
  }
  for (const inc of carpIncomes) {
    methodTotals[inc.paymentMode] = (methodTotals[inc.paymentMode] || 0) + inc.amount;
  }

  // Series by Date (sorted ascending, up to 14 points for clean chart rendering)
  const dayMap = new Map<string, { date: string; collections: number; expenses: number; billing: number }>();
  const ensureDay = (d: string) => {
    const k = d.slice(0, 10);
    if (!dayMap.has(k)) dayMap.set(k, { date: k, collections: 0, expenses: 0, billing: 0 });
    return dayMap.get(k)!;
  };
  for (const o of orders) ensureDay(o.orderDate || o.deliveryDate).billing += o.totalAmount;
  for (const p of paymentsInPeriod) ensureDay(p.date).collections += p.amount;
  for (const i of carpIncomes) ensureDay(i.date).collections += i.amount;
  for (const e of db.expenses || []) {
    if (e.businessUnitId === 'unit-carp' && e.status !== 'Rejected' && inPeriod(e.date)) {
      ensureDay(e.date).expenses += e.amount;
    }
  }
  const timeSeries = Array.from(dayMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-14);

  const workTypeMap = new Map<string, { label: string; total: number; count: number }>();
  for (const o of orders) {
    const wt = o.workType || 'Custom CNC';
    const cur = workTypeMap.get(wt) || { label: wt, total: 0, count: 0 };
    cur.total += o.totalAmount;
    cur.count += 1;
    workTypeMap.set(wt, cur);
  }
  const workTypeBreakdown = Array.from(workTypeMap.values()).sort((a, b) => b.total - a.total);

  const statusMap = new Map<string, number>();
  for (const o of db.carpenterOrders || []) {
    statusMap.set(o.status, (statusMap.get(o.status) || 0) + 1);
  }
  const statusBreakdown = Array.from(statusMap.entries()).map(([status, count]) => ({
    status,
    count,
  }));

  return {
    period,
    orderBilling,
    paymentsReceived,
    outstandingBalance,
    expensesPaid,
    directCogs,
    netCashFlow,
    netProfit,
    ordersCount: orders.length,
    completedCount: orders.filter((o) => ['Work Completed', 'Delivered', 'Completed'].includes(o.status)).length,
    methodTotals,
    timeSeries,
    workTypeBreakdown,
    statusBreakdown,
  };
}

export function computeSupplierLedger(
  db: Pick<GroupDatabase, 'suppliers' | 'supplierBills' | 'supplierPayments'>,
  supplierId: string
) {
  const supplier = (db.suppliers || []).find((s) => s.id === supplierId);
  const bills = (db.supplierBills || [])
    .filter((b) => b.supplierId === supplierId)
    .sort((a, b) => a.date.localeCompare(b.date));
  const payments = (db.supplierPayments || [])
    .filter((p) => p.supplierId === supplierId)
    .sort((a, b) => a.date.localeCompare(b.date));

  type Ev = {
    id: string;
    date: string;
    refNo: string;
    type: 'Bill' | 'Payment';
    description: string;
    debit: number; // bill owed increases payable
    credit: number; // payment decreases payable
    runningBalance: number;
  };
  const merged: Omit<Ev, 'runningBalance'>[] = [
    ...bills.map((b) => ({
      id: b.id,
      date: b.date,
      refNo: b.billNo,
      type: 'Bill' as const,
      description: b.items.map((i) => `${i.description} (${i.qty} ${i.unit})`).join(', '),
      debit: b.totalAmount,
      credit: 0,
    })),
    ...payments.map((p) => ({
      id: p.id,
      date: p.date,
      refNo: p.voucherNo,
      type: 'Payment' as const,
      description: `Paid via ${p.method}${p.referenceNo ? ` · Ref: ${p.referenceNo}` : ''}`,
      debit: 0,
      credit: p.amount,
    })),
  ].sort((a, b) => {
    const cmp = a.date.localeCompare(b.date);
    if (cmp !== 0) return cmp;
    return a.type === 'Bill' && b.type !== 'Bill' ? -1 : a.type !== 'Bill' && b.type === 'Bill' ? 1 : 0;
  });

  // Account for any initial payable seeded prior to itemized bills
  const netEvents = merged.reduce((s, e) => s + e.debit - e.credit, 0);
  const openingPayable = supplier ? Math.max(0, supplier.payableBalance - netEvents) : 0;
  let running = openingPayable;
  const rows: Ev[] = merged.map((m) => {
    running += m.debit - m.credit;
    return { ...m, runningBalance: running };
  });

  return {
    supplier,
    openingPayable,
    totalBills: bills.reduce((s, b) => s + b.totalAmount, 0),
    totalPaid: payments.reduce((s, p) => s + p.amount, 0),
    closingPayable: supplier?.payableBalance ?? running,
    bills,
    payments,
    rows,
  };
}

export function validateStockMovement(params: {
  currentQty: number;
  movementType: StockMovementType;
  qtyDelta: number;
  authorizedOverride?: boolean;
  role?: UserRole;
  reason?: string;
}): { ok: true; newQty: number } | { ok: false; error: string } {
  const newQty = Number((params.currentQty + params.qtyDelta).toFixed(3));
  if (newQty < 0) {
    const canOverride =
      params.authorizedOverride === true &&
      (params.role === 'owner' || params.role === 'manager') &&
      Boolean(params.reason && params.reason.trim().length >= 3);
    if (!canOverride) {
      return {
        ok: false,
        error: `Insufficient stock (available ${params.currentQty}, requested change ${params.qtyDelta}). Negative stock requires Owner/Manager authorization with reason.`,
      };
    }
  }
  return { ok: true, newQty };
}

export function validateJournalBalance(entry: Pick<JournalEntry, 'lines'>): {
  totalDebit: number;
  totalCredit: number;
  balanced: boolean;
} {
  const totalDebit = entry.lines.reduce((acc, l) => acc + Math.round(l.debit), 0);
  const totalCredit = entry.lines.reduce((acc, l) => acc + Math.round(l.credit), 0);
  return {
    totalDebit,
    totalCredit,
    balanced: totalDebit > 0 && totalDebit === totalCredit,
  };
}

export function computeCarpenterPartnershipSummary(params: {
  orders: CarpenterOrder[];
  expenses: ExpenseRecord[];
  partnerEntries: PartnerShareEntry[];
  carpenterUnitId: string;
}) {
  const revenue = params.orders
    .filter((o) => o.businessUnitId === params.carpenterUnitId)
    .reduce((sum, o) => sum + o.totalAmount, 0);

  const directCogs = params.orders
    .filter((o) => o.businessUnitId === params.carpenterUnitId)
    .reduce((sum, o) => sum + o.materialCost + o.machiningLaborCost, 0);

  const approvedOpex = params.expenses
    .filter((e) => e.businessUnitId === params.carpenterUnitId && e.status === 'Approved')
    .reduce((sum, e) => sum + e.amount, 0);

  const netProfit = revenue - directCogs - approvedOpex;
  const ownerHalfShare = Math.round(netProfit / 2);
  const partnerHalfShare = netProfit - ownerHalfShare;

  const ownerDrawings = params.partnerEntries
    .filter((p) => p.type === 'Partner Drawing' && p.partnerName.startsWith('Owner'))
    .reduce((sum, p) => sum + p.amount, 0);

  const partnerDrawings = params.partnerEntries
    .filter((p) => p.type === 'Partner Drawing' && p.partnerName.startsWith('Tariq'))
    .reduce((sum, p) => sum + p.amount, 0);

  return {
    revenue,
    directCogs,
    approvedOpex,
    netProfit,
    ownerHalfShare,
    partnerHalfShare,
    ownerDrawings,
    partnerDrawings,
    ownerNetPayable: ownerHalfShare - ownerDrawings,
    partnerNetPayable: partnerHalfShare - partnerDrawings,
  };
}

export function computeGroupDashboardKPIs(
  db: GroupDatabase,
  unitFilter: string = 'all',
  periodFilter: 'today' | 'week' | 'month' | 'year' = 'month'
) {
  const matchUnit = (id: string) => unitFilter === 'all' || id === unitFilter;

  const bookings = db.bookings.filter((b) => matchUnit(b.businessUnitId) && b.status !== 'Cancelled');
  const receipts = db.receipts.filter((r) => matchUnit(r.businessUnitId));
  const bagOrders = db.bagOrders.filter((o) => matchUnit(o.businessUnitId));
  const carpOrders = db.carpenterOrders.filter((o) => matchUnit(o.businessUnitId));
  const expenses = db.expenses.filter((e) => matchUnit(e.businessUnitId) && e.status === 'Approved');
  const units: BusinessUnit[] = db.businessUnits.filter((u) => matchUnit(u.id));

  const realEstateSales = bookings.reduce((s, b) => s + b.netPrice, 0);
  const bagSales = bagOrders.reduce((s, o) => s + o.totalAmount, 0);
  const carpSales = carpOrders.reduce((s, o) => s + o.totalAmount, 0);
  const otherIncomes = (db.incomes || [])
    .filter((inc) => matchUnit(inc.businessUnitId))
    .reduce((s, inc) => s + inc.amount, 0);
  const totalSales = realEstateSales + bagSales + carpSales + otherIncomes;

  const reCollections = receipts.reduce((s, r) => s + r.amount, 0);
  const bagCollections = bagOrders.reduce((s, o) => s + o.advancePaid, 0);
  const carpCollections = carpOrders.reduce((s, o) => s + o.advancePaid, 0);
  const totalCollections = reCollections + bagCollections + carpCollections + otherIncomes;

  const totalExpenses =
    expenses.reduce((s, e) => s + e.amount, 0) +
    bagOrders.reduce((s, o) => s + o.materialCost + o.laborOverheadCost, 0) +
    carpOrders.reduce((s, o) => s + o.materialCost + o.machiningLaborCost, 0);

  // Period scaling factor for synthetic trend views vs full-book totals
  const periodFactor =
    periodFilter === 'today' ? 0.08 : periodFilter === 'week' ? 0.25 : periodFilter === 'month' ? 1 : 3.6;

  const scaledSales = Math.round(totalSales * (periodFilter === 'month' ? 1 : periodFactor));
  const scaledCollections = Math.round(totalCollections * (periodFilter === 'month' ? 1 : periodFactor));
  const scaledExpenses = Math.round(totalExpenses * (periodFilter === 'month' ? 1 : periodFactor));
  const netProfit = scaledSales - scaledExpenses;

  const cashInHand = units.reduce((s, u) => s + u.cashInHand, 0);
  const bankBalance = units.reduce((s, u) => s + u.bankBalance, 0);

  const reReceivables = bookings.reduce((s, b) => {
    const due = b.installments.reduce((acc, i) => acc + Math.max(0, i.amount - i.paidAmount), 0);
    return s + due;
  }, 0);
  const factoryReceivables =
    bagOrders.reduce((s, o) => s + Math.max(0, o.totalAmount - o.advancePaid), 0) +
    carpOrders.reduce((s, o) => s + Math.max(0, o.totalAmount - o.advancePaid), 0);

  const receivables = reReceivables + factoryReceivables;

  const payables =
    db.commissions
      .filter((c) => matchUnit(c.businessUnitId) && c.status !== 'Paid')
      .reduce((s, c) => s + c.payableToAgent, 0) +
    db.expenses
      .filter((e) => matchUnit(e.businessUnitId) && e.status === 'Pending')
      .reduce((s, e) => s + e.amount, 0);

  const overdueInstallments = bookings.flatMap((b) =>
    b.installments.filter((i) => i.status === 'Overdue').map((i) => ({ booking: b, installment: i }))
  );

  const lowStockMaterials = db.rawMaterials.filter(
    (m) => matchUnit(m.businessUnitId) && m.stockQty <= m.reorderLevel
  );

  const delayedJobs = db.bagJobCards.filter((j) => matchUnit(j.businessUnitId) && j.delayed);
  const downMachines = db.cncMachines.filter(
    (m) => matchUnit(m.businessUnitId) && (m.status === 'Downtime' || m.status === 'Maintenance')
  );

  return {
    sales: scaledSales,
    collections: scaledCollections,
    expenses: scaledExpenses,
    netProfit,
    cashInHand,
    bankBalance,
    receivables,
    payables,
    overdueCount: overdueInstallments.length,
    lowStockCount: lowStockMaterials.length,
    delayedJobsCount: delayedJobs.length,
    downMachinesCount: downMachines.length,
    pendingApprovalsCount: db.approvals.filter(
      (a) => matchUnit(a.businessUnitId) && a.status === 'Pending'
    ).length,
  };
}

export interface UnitPnLRow {
  unitId: string;
  unitName: string;
  revenue: number;
  directCogs: number;
  approvedOpex: number;
  netProfit: number;
  marginPct: number;
}

export function computeConsolidatedPnL(db: GroupDatabase, unitFilter = 'all') {
  const units = db.businessUnits.filter((u) => unitFilter === 'all' || u.id === unitFilter);

  const unitRows: UnitPnLRow[] = units.map((u) => {
    const reRev = db.bookings
      .filter((b) => b.businessUnitId === u.id && b.status !== 'Cancelled')
      .reduce((s, b) => s + b.netPrice, 0);
    const bagRev = db.bagOrders
      .filter((o) => o.businessUnitId === u.id)
      .reduce((s, o) => s + o.totalAmount, 0);
    const carpRev = db.carpenterOrders
      .filter((o) => o.businessUnitId === u.id)
      .reduce((s, o) => s + o.totalAmount, 0);
    const otherRev = (db.incomes || [])
      .filter((i) => i.businessUnitId === u.id)
      .reduce((s, i) => s + i.amount, 0);

    const revenue = reRev + bagRev + carpRev + otherRev;

    const directCogs =
      db.bagOrders
        .filter((o) => o.businessUnitId === u.id)
        .reduce((s, o) => s + o.materialCost + o.laborOverheadCost, 0) +
      db.carpenterOrders
        .filter((o) => o.businessUnitId === u.id)
        .reduce((s, o) => s + o.materialCost + o.machiningLaborCost, 0) +
      db.commissions
        .filter((c) => c.businessUnitId === u.id)
        .reduce((s, c) => s + c.payableToAgent, 0);

    const approvedOpex = db.expenses
      .filter((e) => e.businessUnitId === u.id && e.status === 'Approved')
      .reduce((s, e) => s + e.amount, 0);

    const netProfit = revenue - directCogs - approvedOpex;
    const marginPct = revenue > 0 ? Math.round((netProfit / revenue) * 1000) / 10 : 0;

    return {
      unitId: u.id,
      unitName: u.name,
      revenue,
      directCogs,
      approvedOpex,
      netProfit,
      marginPct,
    };
  });

  const interBusinessEliminations = db.journals
    .filter((j) => j.isInterBusiness && !j.reversedByEntryId)
    .reduce((sum, j) => sum + j.lines.reduce((s, l) => s + l.debit, 0), 0);

  const totals = unitRows.reduce(
    (acc, r) => ({
      revenue: acc.revenue + r.revenue,
      directCogs: acc.directCogs + r.directCogs,
      approvedOpex: acc.approvedOpex + r.approvedOpex,
      netProfit: acc.netProfit + r.netProfit,
    }),
    { revenue: 0, directCogs: 0, approvedOpex: 0, netProfit: 0 }
  );

  // Trial balance across accounts
  const trialBalance = db.accounts
    .filter((a) => unitFilter === 'all' || a.businessUnitId === unitFilter || a.businessUnitId === 'group')
    .map((acc) => {
      const isDebitNormal = acc.type === 'Asset' || acc.type === 'Expense';
      return {
        ...acc,
        debit: isDebitNormal ? Math.max(0, acc.balance) : 0,
        credit: !isDebitNormal ? Math.max(0, acc.balance) : 0,
      };
    });

  return {
    unitRows,
    totals,
    interBusinessEliminations,
    trialBalance,
    totalDebits: trialBalance.reduce((s, r) => s + r.debit, 0),
    totalCredits: trialBalance.reduce((s, r) => s + r.credit, 0),
  };
}

export function computeInstallmentAgingSummary(bookings: Booking[], asOfIso: string) {
  const asOfMs = new Date(asOfIso).getTime();
  const buckets = {
    upcoming: 0,
    days1to30: 0,
    days31to60: 0,
    days61to90: 0,
    days90Plus: 0,
  };

  for (const b of bookings) {
    if (b.status === 'Cancelled') continue;
    for (const inst of b.installments) {
      const due = Math.max(0, inst.amount - inst.paidAmount);
      if (due <= 0) continue;
      const dueMs = new Date(inst.dueDate).getTime();
      const diffDays = Math.floor((asOfMs - dueMs) / 86_400_000);
      if (diffDays <= 0) buckets.upcoming += due;
      else if (diffDays <= 30) buckets.days1to30 += due;
      else if (diffDays <= 60) buckets.days31to60 += due;
      else if (diffDays <= 90) buckets.days61to90 += due;
      else buckets.days90Plus += due;
    }
  }

  return buckets;
}

export function formatExecutiveWhatsAppDigest(
  db: GroupDatabase,
  kpis: ReturnType<typeof computeGroupDashboardKPIs>,
  dateIso: string
): string {
  const downMachines = db.cncMachines.filter((m) => m.status === 'Downtime' || m.status === 'Maintenance').length;
  return [
    `*Markaz Group OS — Executive Digest (${dateIso})*`,
    `• Sales (Period): ${formatPKR(kpis.sales, true)}`,
    `• Collections: ${formatPKR(kpis.collections, true)}`,
    `• Net Profit: ${formatPKR(kpis.netProfit, true)}`,
    `• Cash + Bank: ${formatPKR(kpis.cashInHand + kpis.bankBalance, true)}`,
    `• Receivables: ${formatPKR(kpis.receivables, true)} | Payables: ${formatPKR(kpis.payables, true)}`,
    `• Pending Approvals: ${kpis.pendingApprovalsCount} | Overdue Inst.: ${kpis.overdueCount} | Low Stock: ${kpis.lowStockCount} | CNC Alerts: ${downMachines}`,
  ].join('\n');
}

export function findCustomerBlueprints(
  blueprints: BagLayoutBlueprint[],
  customerName: string,
  customerPhone?: string
): BagLayoutBlueprint[] {
  const normName = customerName.trim().toLowerCase();
  const normPhone = (customerPhone || '').replace(/\D/g, '').slice(-10);
  if (!normName && normPhone.length < 7) return [];

  return (blueprints || []).filter((bp) => {
    const bpName = bp.customerName.trim().toLowerCase();
    const bpPhone = bp.customerPhone.replace(/\D/g, '').slice(-10);
    const nameMatch = normName.length >= 2 && bpName === normName;
    const phoneMatch = normPhone.length >= 7 && bpPhone.length >= 7 && bpPhone === normPhone;
    return nameMatch || phoneMatch;
  });
}

export function computeAllBusinessReport(
  db: GroupDatabase,
  unitFilter = 'all',
  dateFrom?: string,
  dateTo?: string
) {
  const matchUnit = (id: string) => unitFilter === 'all' || id === unitFilter;
  const inDateRange = (isoDate: string) => {
    if (!isoDate) return true;
    const day = isoDate.slice(0, 10);
    if (dateFrom && day < dateFrom) return false;
    if (dateTo && day > dateTo) return false;
    return true;
  };

  const pnl = computeConsolidatedPnL(db, unitFilter);

  const filteredIncomes = (db.incomes || []).filter(
    (i) => matchUnit(i.businessUnitId) && inDateRange(i.date)
  );
  const filteredReceipts = db.receipts.filter(
    (r) => matchUnit(r.businessUnitId) && inDateRange(r.date)
  );
  const filteredExpenses = db.expenses.filter(
    (e) => matchUnit(e.businessUnitId) && inDateRange(e.date)
  );
  const filteredRawMaterials = db.rawMaterials.filter((m) => matchUnit(m.businessUnitId));
  const filteredInventory = (db.inventoryItems || []).filter((i) => matchUnit(i.businessUnitId));
  const filteredSuppliers = (db.suppliers || []).filter((s) => matchUnit(s.businessUnitId));
  const filteredEmployees = db.employees.filter((e) => matchUnit(e.businessUnitId));

  const rawMaterialValue = filteredRawMaterials.reduce((s, m) => s + m.stockQty * m.unitCost, 0);
  const finishedInventoryValue = filteredInventory.reduce((s, i) => s + i.stockQty * i.unitCost, 0);
  const supplierPayables = filteredSuppliers.reduce((s, sup) => s + sup.payableBalance, 0);

  const bagOrders = db.bagOrders.filter((o) => matchUnit(o.businessUnitId));
  const repeatBlueprintOrders = bagOrders.filter((o) => o.isRepeatBlueprint).length;
  const blueprintReuseRatePct =
    bagOrders.length > 0 ? Math.round((repeatBlueprintOrders / bagOrders.length) * 100) : 0;

  const monthlyPayrollTotal = filteredEmployees.reduce(
    (s, e) => s + e.baseSalary + e.pieceOrCommissionEarned - e.advanceBalance,
    0
  );

  return {
    pnl,
    incomes: filteredIncomes,
    receipts: filteredReceipts,
    expenses: filteredExpenses,
    totalIncomesCashflow:
      filteredIncomes.reduce((s, i) => s + i.amount, 0) +
      filteredReceipts.reduce((s, r) => s + r.amount, 0),
    totalApprovedExpenses: filteredExpenses
      .filter((e) => e.status === 'Approved')
      .reduce((s, e) => s + e.amount, 0),
    rawMaterialValue,
    finishedInventoryValue,
    totalInventoryValuation: rawMaterialValue + finishedInventoryValue,
    lowStockCount:
      filteredRawMaterials.filter((m) => m.stockQty <= m.reorderLevel).length +
      filteredInventory.filter((i) => i.stockQty <= i.reorderLevel).length,
    supplierPayables,
    blueprintsCount: (db.bagBlueprints || []).length,
    bagOrdersCount: bagOrders.length,
    repeatBlueprintOrders,
    blueprintReuseRatePct,
    workforceCount: filteredEmployees.length,
    presentCount: filteredEmployees.filter((e) => e.attendanceStatusToday === 'Present').length,
    monthlyPayrollTotal,
    cncMonthly: computeCarpenterMonthlyReport(db, 'all'),
  };
}

export function calculatePurchaseOrderTotal(qty: number, unitCost: number): number {
  const safeQty = Number.isFinite(qty) && qty > 0 ? Math.round(qty) : 0;
  const safeCost = Number.isFinite(unitCost) && unitCost >= 0 ? Math.round(unitCost) : 0;
  return safeQty * safeCost;
}

export function validateDatabaseRestorePayload(raw: unknown): {
  valid: boolean;
  error?: string;
  stats?: { units: number; bookings: number; bagOrders: number; carpenterOrders: number };
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Backup payload must be a valid JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  const requiredArrays = [
    'businessUnits',
    'users',
    'societies',
    'plots',
    'bookings',
    'leads',
    'bagOrders',
    'carpenterOrders',
    'accounts',
  ];
  for (const key of requiredArrays) {
    if (!Array.isArray(obj[key])) {
      return { valid: false, error: `Invalid backup structure: missing "${key}" array.` };
    }
  }
  if (!obj.settings || typeof obj.settings !== 'object') {
    return { valid: false, error: 'Invalid backup structure: missing settings object.' };
  }
  return {
    valid: true,
    stats: {
      units: (obj.businessUnits as unknown[]).length,
      bookings: (obj.bookings as unknown[]).length,
      bagOrders: (obj.bagOrders as unknown[]).length,
      carpenterOrders: (obj.carpenterOrders as unknown[]).length,
    },
  };
}

export function sanitizeSpreadsheetCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmed = str.trimStart();
  const safe = /^[=+\-@\t\r]/.test(trimmed) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export type AuditPeriodType = 'daily' | 'monthly' | 'yearly' | 'all' | 'custom';

export interface AuditPeriodMetrics {
  label: string;
  dateRangeLabel: string;
  billedSales: number;
  collections: number;
  expenses: number;
  netProfit: number;
  ordersCount: number;
  leadsCount: number;
  inquiriesCount: number;
}

export interface UnifiedOrderRow {
  id: string;
  orderNo: string;
  businessUnitId: string;
  businessUnitName: string;
  division: 'Real Estate' | 'Bag Factory' | 'Carpenter CNC';
  date: string;
  customerName: string;
  customerPhone: string;
  summary: string;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  status: string;
}

export interface UnifiedClientRow {
  key: string;
  name: string;
  phone: string;
  businessUnitId: string;
  businessUnitName: string;
  ordersCount: number;
  totalBilled: number;
  totalPaid: number;
  balanceDue: number;
  source: 'Real Estate Client' | 'Group / CNC Customer' | 'Bag Order Buyer';
}

export function computeExecutiveAuditReport(
  db: GroupDatabase,
  options: {
    unitFilter?: string;
    period?: AuditPeriodType;
    refDate?: string; // YYYY-MM-DD
    dateFrom?: string;
    dateTo?: string;
  } = {}
) {
  const unitFilter = options.unitFilter || 'all';
  const period: AuditPeriodType = options.period || 'monthly';
  const refDate = (options.refDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const monthPrefix = refDate.slice(0, 7);
  const yearPrefix = refDate.slice(0, 4);

  const matchUnit = (id: string) => unitFilter === 'all' || id === unitFilter;
  const unitNameOf = (id: string) =>
    db.businessUnits.find((u) => u.id === id)?.name || id;

  const isDateInPeriod = (
    isoDate: string | undefined,
    mode: AuditPeriodType,
    customFrom?: string,
    customTo?: string
  ) => {
    if (mode === 'all') return true;
    const d = (isoDate || '').slice(0, 10);
    if (!d) return true;
    if (mode === 'daily') return d === refDate;
    if (mode === 'monthly') return d.startsWith(monthPrefix);
    if (mode === 'yearly') return d.startsWith(yearPrefix);
    if (mode === 'custom') {
      if (customFrom && d < customFrom) return false;
      if (customTo && d > customTo) return false;
      return true;
    }
    return true;
  };

  const computePeriodBucket = (
    mode: AuditPeriodType,
    label: string,
    dateRangeLabel: string,
    customFrom?: string,
    customTo?: string
  ): AuditPeriodMetrics => {
    const inRange = (d?: string) => isDateInPeriod(d, mode, customFrom, customTo);

    const bookings = db.bookings.filter(
      (b) => matchUnit(b.businessUnitId) && b.status !== 'Cancelled' && inRange(b.bookingDate)
    );
    const bagOrders = db.bagOrders.filter(
      (o) => matchUnit(o.businessUnitId) && inRange(o.deliveryDate)
    );
    const carpOrders = db.carpenterOrders.filter(
      (o) => matchUnit(o.businessUnitId) && inRange(o.orderDate || o.deliveryDate)
    );

    const receipts = db.receipts.filter((r) => matchUnit(r.businessUnitId) && inRange(r.date));
    const carpPayments = (db.carpenterPayments || []).filter(
      (p) => matchUnit(p.businessUnitId) && inRange(p.date)
    );
    const incomes = (db.incomes || []).filter((i) => matchUnit(i.businessUnitId) && inRange(i.date));
    const expensesList = db.expenses.filter(
      (e) => matchUnit(e.businessUnitId) && e.status !== 'Rejected' && inRange(e.date)
    );

    const billedSales =
      bookings.reduce((s, b) => s + b.netPrice, 0) +
      bagOrders.reduce((s, o) => s + o.totalAmount, 0) +
      carpOrders.reduce((s, o) => s + o.totalAmount, 0) +
      incomes.reduce((s, i) => s + i.amount, 0);

    const explicitCarpOrderIds = new Set((db.carpenterPayments || []).map((p) => p.orderId));
    const legacyCarpAdvances = carpOrders
      .filter((o) => !explicitCarpOrderIds.has(o.id))
      .reduce((s, o) => s + o.advancePaid, 0);

    const collections =
      receipts.reduce((s, r) => s + r.amount, 0) +
      bagOrders.reduce((s, o) => s + o.advancePaid, 0) +
      carpPayments.reduce((s, p) => s + p.amount, 0) +
      legacyCarpAdvances +
      incomes.reduce((s, i) => s + i.amount, 0);

    const directCogs =
      bagOrders.reduce((s, o) => s + o.materialCost + o.laborOverheadCost, 0) +
      carpOrders.reduce((s, o) => s + o.materialCost + o.machiningLaborCost, 0);

    const expenses = expensesList.reduce((s, e) => s + e.amount, 0) + directCogs;
    const netProfit = billedSales - expenses;

    const leadsCount = db.leads.filter(
      (l) => matchUnit(l.businessUnitId) && inRange(l.createdAt)
    ).length;
    const inquiriesCount = (db.websiteInquiries || []).filter((q) => inRange(q.createdAt)).length;

    return {
      label,
      dateRangeLabel,
      billedSales,
      collections,
      expenses,
      netProfit,
      ordersCount: bookings.length + bagOrders.length + carpOrders.length,
      leadsCount,
      inquiriesCount,
    };
  };

  const daily = computePeriodBucket('daily', 'Daily Audit', refDate);
  const monthly = computePeriodBucket('monthly', 'Monthly Audit', monthPrefix);
  const yearly = computePeriodBucket('yearly', 'Yearly Audit', yearPrefix);
  const activeSummary =
    period === 'daily'
      ? daily
      : period === 'monthly'
        ? monthly
        : period === 'yearly'
          ? yearly
          : period === 'custom'
            ? computePeriodBucket(
                'custom',
                'Custom Audit',
                `${options.dateFrom || 'Start'} to ${options.dateTo || 'End'}`,
                options.dateFrom,
                options.dateTo
              )
            : computePeriodBucket('all', 'All-Time Audit', 'All Records');

  // Unified Orders across all divisions
  const inActivePeriod = (d?: string) =>
    isDateInPeriod(d, period, options.dateFrom, options.dateTo);

  const unifiedOrders: UnifiedOrderRow[] = [
    ...db.bookings
      .filter((b) => matchUnit(b.businessUnitId) && inActivePeriod(b.bookingDate))
      .map((b) => {
        const client = db.clients.find((c) => c.id === b.clientId);
        const plot = db.plots.find((p) => p.id === b.plotId);
        const paid = b.installments.reduce((s, inst) => s + inst.paidAmount, 0);
        return {
          id: b.id,
          orderNo: b.bookingNo,
          businessUnitId: b.businessUnitId,
          businessUnitName: unitNameOf(b.businessUnitId),
          division: 'Real Estate' as const,
          date: b.bookingDate,
          customerName: client?.name || 'Plot Client',
          customerPhone: client?.phone || '-',
          summary: `${plot ? `${plot.unitNumber} (${plot.sizeLabel})` : 'Property Booking'} · ${b.months}m plan`,
          totalAmount: b.netPrice,
          paidAmount: paid,
          balanceDue: Math.max(0, b.netPrice - paid),
          status: b.status,
        };
      }),
    ...db.bagOrders
      .filter((o) => matchUnit(o.businessUnitId) && inActivePeriod(o.deliveryDate))
      .map((o) => ({
        id: o.id,
        orderNo: o.orderNo,
        businessUnitId: o.businessUnitId,
        businessUnitName: unitNameOf(o.businessUnitId),
        division: 'Bag Factory' as const,
        date: o.deliveryDate,
        customerName: o.customerName,
        customerPhone: o.customerPhone,
        summary: `${o.bagType} ${o.sizeSpec} · ${o.quantity.toLocaleString()} pcs`,
        totalAmount: o.totalAmount,
        paidAmount: o.advancePaid,
        balanceDue: Math.max(0, o.totalAmount - o.advancePaid),
        status: o.status,
      })),
    ...db.carpenterOrders
      .filter((o) => matchUnit(o.businessUnitId) && inActivePeriod(o.orderDate || o.deliveryDate))
      .map((o) => ({
        id: o.id,
        orderNo: o.orderNo,
        businessUnitId: o.businessUnitId,
        businessUnitName: unitNameOf(o.businessUnitId),
        division: 'Carpenter CNC' as const,
        date: (o.orderDate || o.deliveryDate || refDate).slice(0, 10),
        customerName: o.customerName,
        customerPhone: o.customerPhone,
        summary: `${o.workType || 'CNC Job'} · ${o.designName} (${o.quantity})`,
        totalAmount: o.totalAmount,
        paidAmount: o.advancePaid,
        balanceDue: Math.max(0, o.totalAmount - o.advancePaid),
        status: o.status,
      })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  // Unified Clients & Receivables across all businesses
  const clientMap = new Map<string, UnifiedClientRow>();
  const upsertClient = (entry: Omit<UnifiedClientRow, 'balanceDue'>) => {
    const existing = clientMap.get(entry.key);
    if (!existing) {
      clientMap.set(entry.key, {
        ...entry,
        balanceDue: Math.max(0, entry.totalBilled - entry.totalPaid),
      });
    } else {
      existing.ordersCount += entry.ordersCount;
      existing.totalBilled += entry.totalBilled;
      existing.totalPaid += entry.totalPaid;
      existing.balanceDue = Math.max(0, existing.totalBilled - existing.totalPaid);
    }
  };

  for (const c of db.clients) {
    if (!matchUnit(c.businessUnitId)) continue;
    const cBookings = db.bookings.filter((b) => b.clientId === c.id && b.status !== 'Cancelled');
    const billed = cBookings.reduce((s, b) => s + b.netPrice, 0);
    const paid = cBookings.reduce(
      (s, b) => s + b.installments.reduce((acc, i) => acc + i.paidAmount, 0),
      0
    );
    upsertClient({
      key: `re:${c.name.toLowerCase()}:${normalizePhoneTail(c.phone)}`,
      name: c.name,
      phone: c.phone,
      businessUnitId: c.businessUnitId,
      businessUnitName: unitNameOf(c.businessUnitId),
      ordersCount: cBookings.length,
      totalBilled: billed,
      totalPaid: paid,
      source: 'Real Estate Client',
    });
  }

  for (const cust of db.customers || []) {
    if (!matchUnit(cust.businessUnitId)) continue;
    const normTail = normalizePhoneTail(cust.phone);
    const matchingCarp = db.carpenterOrders.filter(
      (o) =>
        o.businessUnitId === cust.businessUnitId &&
        (o.customerId === cust.id ||
          (normTail.length >= 7 && normalizePhoneTail(o.customerPhone) === normTail) ||
          o.customerName.trim().toLowerCase() === cust.name.trim().toLowerCase())
    );
    const matchingBag = db.bagOrders.filter(
      (o) =>
        o.businessUnitId === cust.businessUnitId &&
        ((normTail.length >= 7 && normalizePhoneTail(o.customerPhone) === normTail) ||
          o.customerName.trim().toLowerCase() === cust.name.trim().toLowerCase())
    );
    const billed =
      matchingCarp.reduce((s, o) => s + o.totalAmount, 0) +
      matchingBag.reduce((s, o) => s + o.totalAmount, 0);
    const paid =
      matchingCarp.reduce((s, o) => s + o.advancePaid, 0) +
      matchingBag.reduce((s, o) => s + o.advancePaid, 0);

    upsertClient({
      key: `cust:${cust.businessUnitId}:${cust.name.toLowerCase()}:${normTail}`,
      name: cust.name,
      phone: cust.phone,
      businessUnitId: cust.businessUnitId,
      businessUnitName: unitNameOf(cust.businessUnitId),
      ordersCount: matchingCarp.length + matchingBag.length,
      totalBilled: billed,
      totalPaid: paid,
      source: 'Group / CNC Customer',
    });
  }

  for (const bo of db.bagOrders) {
    if (!matchUnit(bo.businessUnitId)) continue;
    const key = `cust:${bo.businessUnitId}:${bo.customerName.trim().toLowerCase()}:${normalizePhoneTail(bo.customerPhone)}`;
    if (!clientMap.has(key)) {
      upsertClient({
        key,
        name: bo.customerName,
        phone: bo.customerPhone,
        businessUnitId: bo.businessUnitId,
        businessUnitName: unitNameOf(bo.businessUnitId),
        ordersCount: 1,
        totalBilled: bo.totalAmount,
        totalPaid: bo.advancePaid,
        source: 'Bag Order Buyer',
      });
    }
  }

  const unifiedClients = Array.from(clientMap.values()).sort((a, b) => b.balanceDue - a.balanceDue);

  // Leads & Website Inquiries Monitoring
  const leadsInScope = db.leads.filter(
    (l) => matchUnit(l.businessUnitId) && inActivePeriod(l.createdAt)
  );
  const allLeadsMatchingUnit = db.leads.filter((l) => matchUnit(l.businessUnitId));
  const stageCounts: Record<string, number> = {
    New: 0,
    Contacted: 0,
    Interested: 0,
    'Site Visit': 0,
    Negotiation: 0,
    Booked: 0,
    Lost: 0,
  };
  for (const l of leadsInScope) {
    stageCounts[l.stage] = (stageCounts[l.stage] || 0) + 1;
  }
  const bookedLeadsCount = stageCounts.Booked || 0;
  const conversionRatePct =
    leadsInScope.length > 0 ? Math.round((bookedLeadsCount / leadsInScope.length) * 1000) / 10 : 0;
  const totalPipelineBudget = leadsInScope
    .filter((l) => l.stage !== 'Lost')
    .reduce((s, l) => s + (l.budget || 0), 0);
  const overdueFollowUps = allLeadsMatchingUnit.filter(
    (l) => l.stage !== 'Booked' && l.stage !== 'Lost' && l.nextFollowUp && l.nextFollowUp < refDate
  );

  const inquiriesInScope = (db.websiteInquiries || []).filter((q) => inActivePeriod(q.createdAt));

  // Per-Unit Accountability Rows for Period
  const unitAuditRows = db.businessUnits
    .filter((u) => matchUnit(u.id))
    .map((u) => {
      const bucket = computePeriodBucket(
        period,
        u.name,
        activeSummary.dateRangeLabel,
        options.dateFrom,
        options.dateTo
      );
      const uBookings = db.bookings.filter(
        (b) => b.businessUnitId === u.id && b.status !== 'Cancelled' && inActivePeriod(b.bookingDate)
      );
      const uBag = db.bagOrders.filter(
        (o) => o.businessUnitId === u.id && inActivePeriod(o.deliveryDate)
      );
      const uCarp = db.carpenterOrders.filter(
        (o) => o.businessUnitId === u.id && inActivePeriod(o.orderDate || o.deliveryDate)
      );
      const uInc = (db.incomes || []).filter(
        (i) => i.businessUnitId === u.id && inActivePeriod(i.date)
      );
      const uExp = db.expenses.filter(
        (e) => e.businessUnitId === u.id && e.status !== 'Rejected' && inActivePeriod(e.date)
      );
      const uReceipts = db.receipts.filter(
        (r) => r.businessUnitId === u.id && inActivePeriod(r.date)
      );
      const uCarpPay = (db.carpenterPayments || []).filter(
        (p) => p.businessUnitId === u.id && inActivePeriod(p.date)
      );

      const revenue =
        uBookings.reduce((s, b) => s + b.netPrice, 0) +
        uBag.reduce((s, o) => s + o.totalAmount, 0) +
        uCarp.reduce((s, o) => s + o.totalAmount, 0) +
        uInc.reduce((s, i) => s + i.amount, 0);

      const explicitIds = new Set((db.carpenterPayments || []).map((p) => p.orderId));
      const collections =
        uReceipts.reduce((s, r) => s + r.amount, 0) +
        uBag.reduce((s, o) => s + o.advancePaid, 0) +
        uCarpPay.reduce((s, p) => s + p.amount, 0) +
        uCarp.filter((o) => !explicitIds.has(o.id)).reduce((s, o) => s + o.advancePaid, 0) +
        uInc.reduce((s, i) => s + i.amount, 0);

      const cogs =
        uBag.reduce((s, o) => s + o.materialCost + o.laborOverheadCost, 0) +
        uCarp.reduce((s, o) => s + o.materialCost + o.machiningLaborCost, 0);
      const expenses = uExp.reduce((s, e) => s + e.amount, 0) + cogs;
      const netProfit = revenue - expenses;
      const liquidFunds = u.cashInHand + u.bankBalance;
      const targetPct = u.monthlyTarget > 0 ? Math.min(200, Math.round((revenue / u.monthlyTarget) * 100)) : 0;

      void bucket;
      return {
        unitId: u.id,
        code: u.code,
        name: u.name,
        type: u.type,
        active: u.active,
        ownershipPercent: u.ownershipPercent,
        partnerName: u.partnerName,
        cashInHand: u.cashInHand,
        bankBalance: u.bankBalance,
        liquidFunds,
        monthlyTarget: u.monthlyTarget,
        targetPct,
        revenue,
        collections,
        expenses,
        netProfit,
        ordersCount: uBookings.length + uBag.length + uCarp.length,
        health: u.health,
      };
    });

  // Audit Exceptions
  const overdueInstallments = db.bookings
    .filter((b) => matchUnit(b.businessUnitId) && b.status !== 'Cancelled')
    .flatMap((b) =>
      b.installments
        .filter((i) => i.status === 'Overdue')
        .map((i) => ({
          bookingNo: b.bookingNo,
          clientName: db.clients.find((c) => c.id === b.clientId)?.name || 'Client',
          dueDate: i.dueDate,
          dueAmount: Math.max(0, i.amount - i.paidAmount),
        }))
    );

  const pendingApprovals = db.approvals.filter(
    (a) => matchUnit(a.businessUnitId) && a.status === 'Pending'
  );
  const lowStockItems = [
    ...db.rawMaterials
      .filter((m) => matchUnit(m.businessUnitId) && m.stockQty <= m.reorderLevel)
      .map((m) => ({ sku: m.sku, name: m.name, stockQty: m.stockQty, reorderLevel: m.reorderLevel })),
    ...(db.inventoryItems || [])
      .filter((i) => matchUnit(i.businessUnitId) && i.stockQty <= i.reorderLevel)
      .map((i) => ({ sku: i.sku, name: i.name, stockQty: i.stockQty, reorderLevel: i.reorderLevel })),
  ];
  const downMachines = db.cncMachines.filter(
    (m) => matchUnit(m.businessUnitId) && (m.status === 'Downtime' || m.status === 'Maintenance')
  );

  const auditLogsInScope = db.auditLogs.filter((a) => inActivePeriod(a.timestamp));

  return {
    period,
    refDate,
    activeSummary,
    comparison: { daily, monthly, yearly },
    unitAuditRows,
    unifiedOrders,
    unifiedClients,
    leadsSummary: {
      leads: leadsInScope,
      inquiries: inquiriesInScope,
      stageCounts,
      conversionRatePct,
      totalPipelineBudget,
      overdueFollowUpsCount: overdueFollowUps.length,
      overdueFollowUps,
    },
    exceptions: {
      overdueInstallments,
      pendingApprovals,
      lowStockItems,
      downMachines,
    },
    auditLogs: auditLogsInScope,
  };
}




