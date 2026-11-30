import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCarpenterOrderPrice,
  calculateCommission,
  computeAllBusinessReport,
  computeCarpenterPartnershipSummary,
  computeConsolidatedPnL,
  computeGroupDashboardKPIs,
  computeInstallmentAgingSummary,
  findCustomerBlueprints,
  formatExecutiveWhatsAppDigest,
  formatPKR,
  generateInstallmentSchedule,
  validateJournalBalance,
} from './finance';
import { createInitialDatabase } from '../../server/seedData';

test('formatPKR renders exact and compact PKR amounts', () => {
  assert.equal(formatPKR(125000), 'PKR 125,000');
  assert.equal(formatPKR(15000000, true), 'PKR 1.50 Cr');
  assert.equal(formatPKR(450000, true), 'PKR 4.50 Lac');
});

test('generateInstallmentSchedule reconciles exact netPrice with zero rounding drift', () => {
  const schedule = generateInstallmentSchedule({
    bookingId: 'bk-1',
    netPrice: 10000000,
    downPayment: 2000000,
    months: 12,
    startDateIso: '2026-11-01',
  });
  assert.equal(schedule.length, 13);
  const sum = schedule.reduce((acc, item) => acc + item.amount, 0);
  assert.equal(sum, 10000000);
  assert.equal(schedule[0].status, 'Paid');
});

test('calculateCommission computes receivable, payable, and agency margin', () => {
  const res = calculateCommission({
    salePrice: 10000000,
    societyCommissionPct: 5,
    agentSplitPct: 40,
  });
  assert.equal(res.receivableFromSociety, 500000);
  assert.equal(res.payableToAgent, 200000);
  assert.equal(res.agencyMargin, 300000);
});

test('calculateCarpenterOrderPrice converts inches to sq ft accurately', () => {
  const res = calculateCarpenterOrderPrice({
    widthIn: 36,
    heightIn: 84,
    ratePerSqFt: 2500,
    quantity: 2,
    discount: 5000,
  });
  assert.equal(res.areaSqFt, 21);
  assert.equal(res.grossAmount, 105000);
  assert.equal(res.netAmount, 100000);
});

test('validateJournalBalance enforces double-entry debits === credits', () => {
  assert.equal(
    validateJournalBalance({
      lines: [
        { accountId: '1', accountName: 'Cash', debit: 50000, credit: 0 },
        { accountId: '2', accountName: 'Sales', debit: 0, credit: 50000 },
      ],
    }).balanced,
    true
  );
  assert.equal(
    validateJournalBalance({
      lines: [
        { accountId: '1', accountName: 'Cash', debit: 50000, credit: 0 },
        { accountId: '2', accountName: 'Sales', debit: 0, credit: 49000 },
      ],
    }).balanced,
    false
  );
});

test('computeCarpenterPartnershipSummary splits profit 50/50 net of drawings', () => {
  const summary = computeCarpenterPartnershipSummary({
    carpenterUnitId: 'unit-carp',
    orders: [
      {
        id: 'co-1',
        orderNo: 'CP-1',
        businessUnitId: 'unit-carp',
        customerName: 'A',
        customerPhone: '0300',
        siteAddress: 'Lahore',
        designId: 'd1',
        designName: 'Oak Door',
        material: 'Solid Wood',
        widthIn: 36,
        heightIn: 84,
        quantity: 2,
        totalAmount: 200000,
        advancePaid: 100000,
        materialCost: 60000,
        machiningLaborCost: 20000,
        deliveryDate: '2026-12-01',
        installationCrew: 'Crew A',
        warrantyStatus: 'Active 12m',
        status: 'In Production',
      },
    ],
    expenses: [
      {
        id: 'ex-1',
        businessUnitId: 'unit-carp',
        date: '2026-11-10',
        category: 'Power',
        vendor: 'LESCO',
        amount: 20000,
        paymentMode: 'Bank',
        status: 'Approved',
        notes: 'Monthly bill',
      },
    ],
    partnerEntries: [
      {
        id: 'ps-1',
        businessUnitId: 'unit-carp',
        date: '2026-11-15',
        type: 'Partner Drawing',
        partnerName: 'Tariq Mahmood (50% Partner)',
        amount: 15000,
        notes: 'Drawing',
        verifiedByPartner: true,
      },
    ],
  });

  assert.equal(summary.netProfit, 100000);
  assert.equal(summary.ownerHalfShare, 50000);
  assert.equal(summary.partnerHalfShare, 50000);
  assert.equal(summary.partnerNetPayable, 35000);
});

test('computeConsolidatedPnL reconciles unit revenues, COGS, OpEx, and trial balance', () => {
  const db = createInitialDatabase();
  const report = computeConsolidatedPnL(db, 'all');
  assert.equal(report.unitRows.length, db.businessUnits.length);
  const sumUnitRevenue = report.unitRows.reduce((s, r) => s + r.revenue, 0);
  assert.equal(report.totals.revenue, sumUnitRevenue);
  assert.ok(report.totalDebits > 0);
  assert.equal(report.totalDebits, report.totalCredits);
});

test('computeInstallmentAgingSummary classifies overdue buckets accurately', () => {
  const bookings = [
    {
      id: 'b1',
      bookingNo: 'B1',
      businessUnitId: 'unit-re',
      societyId: 's1',
      plotId: 'p1',
      clientId: 'c1',
      agentId: 'a1',
      salePrice: 1000000,
      discount: 0,
      netPrice: 1000000,
      downPayment: 0,
      months: 4,
      bookingDate: '2026-01-01',
      status: 'Active' as const,
      installments: [
        { id: 'i1', sequence: 1, title: 'I1', dueDate: '2026-12-01', amount: 100000, paidAmount: 0, status: 'Pending' as const },
        { id: 'i2', sequence: 2, title: 'I2', dueDate: '2026-11-10', amount: 200000, paidAmount: 0, status: 'Overdue' as const },
        { id: 'i3', sequence: 3, title: 'I3', dueDate: '2026-10-01', amount: 300000, paidAmount: 0, status: 'Overdue' as const },
        { id: 'i4', sequence: 4, title: 'I4', dueDate: '2026-07-01', amount: 400000, paidAmount: 0, status: 'Overdue' as const },
      ],
    },
  ];
  const aging = computeInstallmentAgingSummary(bookings, '2026-11-22');
  assert.equal(aging.upcoming, 100000);
  assert.equal(aging.days1to30, 200000);
  assert.equal(aging.days31to60, 300000);
  assert.equal(aging.days90Plus, 400000);
});

test('formatExecutiveWhatsAppDigest formats clean executive snapshot', () => {
  const db = createInitialDatabase();
  const kpis = computeGroupDashboardKPIs(db, 'all', 'month');
  const digest = formatExecutiveWhatsAppDigest(db, kpis, '2026-11-22');
  assert.ok(digest.includes('Markaz Group OS'));
  assert.ok(digest.includes('Cash + Bank:'));
  assert.ok(digest.includes('Pending Approvals:'));
});

test('findCustomerBlueprints locates reusable layout blueprints by customer name or phone', () => {
  const db = createInitialDatabase();
  const byName = findCustomerBlueprints(db.bagBlueprints, 'al-fatah supermart');
  assert.equal(byName.length, 1);
  assert.equal(byName[0].blueprintCode, 'BLP-BAG-001');

  const byPhone = findCustomerBlueprints(db.bagBlueprints, 'Unknown', '0321-8401992');
  assert.equal(byPhone.length, 1);
  assert.equal(byPhone[0].customerName, 'Saeed Ghani Herbal');

  const firstTimer = findCustomerBlueprints(db.bagBlueprints, 'Brand New Client');
  assert.equal(firstTimer.length, 0);
});

test('computeAllBusinessReport aggregates inventory valuation, blueprint metrics, and payroll', () => {
  const db = createInitialDatabase();
  const report = computeAllBusinessReport(db, 'all');
  assert.ok(report.totalInventoryValuation > 0);
  assert.ok(report.supplierPayables > 0);
  assert.equal(report.blueprintsCount, db.bagBlueprints.length);
  assert.equal(report.workforceCount, db.employees.length);
  assert.ok(report.monthlyPayrollTotal > 0);
});

import {
  calculatePurchaseOrderTotal,
  computeCarpenterCustomerKhata,
  computeCarpenterMonthlyReport,
  validateDatabaseRestorePayload,
} from './finance';

test('calculatePurchaseOrderTotal multiplies integer qty and cost accurately', () => {
  assert.equal(calculatePurchaseOrderTotal(500, 680), 340000);
  assert.equal(calculatePurchaseOrderTotal(-10, 500), 0);
});

test('validateDatabaseRestorePayload validates schema integrity', () => {
  const db = createInitialDatabase();
  const good = validateDatabaseRestorePayload(db);
  assert.equal(good.valid, true);
  assert.equal(good.stats?.units, db.businessUnits.length);

  const bad = validateDatabaseRestorePayload({ businessUnits: [] });
  assert.equal(bad.valid, false);
  assert.ok(bad.error?.includes('missing'));
});

test('calculateCarpenterOrderPrice supports Per Piece and Per Sq.ft modes', () => {
  const perPiece = calculateCarpenterOrderPrice({
    widthIn: 48,
    heightIn: 96,
    ratePerSqFt: 1200,
    ratePerUnit: 18500,
    pricingMode: 'Per Piece',
    quantity: 3,
  });
  assert.equal(perPiece.grossAmount, 55500);
  assert.equal(perPiece.netAmount, 55500);

  const perSqFt = calculateCarpenterOrderPrice({
    widthIn: 48,
    heightIn: 96,
    ratePerSqFt: 1500,
    pricingMode: 'Per Sq.ft',
    quantity: 2,
  });
  assert.equal(perSqFt.areaSqFt, 32);
  assert.equal(perSqFt.netAmount, 96000);
});

test('computeCarpenterCustomerKhata reconciles Total Work, Advance, Further Payment & Balance', () => {
  const khata = computeCarpenterCustomerKhata(
    {
      customers: [
        {
          id: 'cus-k1',
          businessUnitId: 'unit-carp',
          name: 'Haji Boota',
          phone: '0300-1122334',
          email: '',
          cnic: '',
          address: 'Ichhra, Lahore',
          notes: '',
          createdAt: '2026-11-01',
        },
      ],
      carpenterOrders: [
        {
          id: 'co-k1',
          orderNo: 'CRP-2026-901',
          businessUnitId: 'unit-carp',
          customerName: 'Haji Boota',
          customerPhone: '0300-1122334',
          siteAddress: 'Ichhra, Lahore',
          orderDate: '2026-11-05',
          workType: 'MDF Jali Design',
          designId: 'cd-3',
          designName: 'MDF Jali Screen',
          material: 'MDF',
          widthIn: 48,
          heightIn: 96,
          thicknessMm: 16,
          quantity: 1,
          pricingMode: 'Per Piece',
          ratePerUnit: 50000,
          totalAmount: 50000,
          advancePaid: 30000,
          materialCost: 22000,
          machiningLaborCost: 7000,
          deliveryDate: '2026-11-12',
          installationCrew: 'Crew Alpha',
          warrantyStatus: 'Active 12m',
          status: 'Work Completed',
        },
      ],
      carpenterPayments: [
        {
          id: 'cp-k1',
          receiptNo: 'CNC-RCP-001',
          businessUnitId: 'unit-carp',
          orderId: 'co-k1',
          orderNo: 'CRP-2026-901',
          customerName: 'Haji Boota',
          customerPhone: '0300-1122334',
          date: '2026-11-05',
          amount: 20000,
          method: 'Cash',
          paymentType: 'Advance',
        },
        {
          id: 'cp-k2',
          receiptNo: 'CNC-RCP-002',
          businessUnitId: 'unit-carp',
          orderId: 'co-k1',
          orderNo: 'CRP-2026-901',
          customerName: 'Haji Boota',
          customerPhone: '0300-1122334',
          date: '2026-11-10',
          amount: 10000,
          method: 'JazzCash / Easypaisa',
          paymentType: 'Balance',
        },
      ],
    },
    'Haji Boota',
    '0300-1122334'
  );

  assert.equal(khata.totalWorkAmount, 50000);
  assert.equal(khata.advanceTotal, 20000);
  assert.equal(khata.furtherPaymentsTotal, 10000);
  assert.equal(khata.totalPaid, 30000);
  assert.equal(khata.balanceDue, 20000);
  assert.equal(khata.payments.length, 2);
});

test('computeCarpenterMonthlyReport aggregates orders, receipts, expenses, profit & machine stats', () => {
  const report = computeCarpenterMonthlyReport(
    {
      carpenterOrders: [
        {
          id: 'o1',
          orderNo: 'CRP-1',
          businessUnitId: 'unit-carp',
          customerName: 'Ali',
          customerPhone: '0300',
          siteAddress: 'Lahore',
          orderDate: '2026-11-10',
          workType: 'Door Design',
          designId: 'cd-1',
          designName: 'Door',
          material: 'Solid Wood',
          widthIn: 36,
          heightIn: 84,
          quantity: 1,
          totalAmount: 100000,
          advancePaid: 60000,
          materialCost: 40000,
          machiningLaborCost: 10000,
          deliveryDate: '2026-11-18',
          installationCrew: 'Crew A',
          warrantyStatus: 'Active 12m',
          status: 'Delivered',
        },
        {
          id: 'o2',
          orderNo: 'CRP-2',
          businessUnitId: 'unit-carp',
          customerName: 'Bilal',
          customerPhone: '0301',
          siteAddress: 'Lahore',
          orderDate: '2026-11-15',
          workType: '2D CNC Cutting',
          designId: 'cd-3',
          designName: 'Jali',
          material: 'MDF',
          widthIn: 48,
          heightIn: 96,
          quantity: 1,
          totalAmount: 50000,
          advancePaid: 20000,
          materialCost: 20000,
          machiningLaborCost: 5000,
          deliveryDate: '2026-11-25',
          installationCrew: 'Crew B',
          warrantyStatus: 'Active 12m',
          status: 'Machine Processing',
        },
      ],
      carpenterPayments: [
        {
          id: 'p1',
          receiptNo: 'R1',
          businessUnitId: 'unit-carp',
          orderId: 'o1',
          orderNo: 'CRP-1',
          customerName: 'Ali',
          customerPhone: '0300',
          date: '2026-11-10',
          amount: 60000,
          method: 'Bank',
          paymentType: 'Advance',
        },
        {
          id: 'p2',
          receiptNo: 'R2',
          businessUnitId: 'unit-carp',
          orderId: 'o2',
          orderNo: 'CRP-2',
          customerName: 'Bilal',
          customerPhone: '0301',
          date: '2026-11-15',
          amount: 20000,
          method: 'JazzCash / Easypaisa',
          paymentType: 'Advance',
        },
      ],
      incomes: [],
      expenses: [
        {
          id: 'e1',
          businessUnitId: 'unit-carp',
          date: '2026-11-12',
          category: 'Electricity Bill',
          vendor: 'LESCO',
          amount: 15000,
          paymentMode: 'Bank',
          status: 'Approved',
          notes: 'Nov',
        },
      ],
      cncMachines: [],
      cncMachineLogs: [
        {
          id: 'ml-1',
          businessUnitId: 'unit-carp',
          machineId: 'mch-1',
          machineName: 'Router 1',
          date: '2026-11-15',
          orderId: 'o1',
          orderNo: 'CRP-1',
          logType: 'Production Run',
          hoursRun: 6.5,
          downtimeHours: 0.5,
          electricityCost: 3200,
          outputSqFt: 84,
          notes: 'Carved doors',
        },
        {
          id: 'ml-2',
          businessUnitId: 'unit-carp',
          machineId: 'mch-1',
          machineName: 'Router 1',
          date: '2026-11-16',
          logType: 'Tool Bit Change',
          hoursRun: 0,
          downtimeHours: 0.4,
          electricityCost: 0,
          toolBitType: '6mm Ball Nose Carbide',
          outputSqFt: 0,
          notes: 'Replaced worn bit',
        },
      ],
    },
    '2026-11',
    '2026-11-15'
  );

  assert.equal(report.ordersReceived, 2);
  assert.equal(report.ordersCompleted, 1);
  assert.equal(report.ordersPending, 1);
  assert.equal(report.totalBilled, 150000);
  assert.equal(report.totalCollected, 80000);
  assert.equal(report.totalRemainingBalance, 70000);
  assert.equal(report.totalExpenses, 90000); // 15k shop + 75k order direct costs
  assert.equal(report.netProfit, 60000);
  assert.equal(report.dailyIncome, 20000);
  assert.equal(report.monthlyIncome, 80000);
  assert.equal(report.incomeByMethod['JazzCash / Easypaisa'], 20000);
  assert.equal(report.machineStats.totalRuntimeHours, 6.5);
  assert.equal(report.machineStats.toolChangesCount, 1);
});

import {
  computeChronologicalCustomerLedger,
  computeCncPeriodAnalytics,
  computeOrderPaymentStatus,
  computeSessionActiveMinutes,
  computeSupplierLedger,
  convertToInches,
  validateStockMovement,
} from './finance';

test('convertToInches & calculateCarpenterOrderPrice handle ft, mm, cm, additionalCharges and discount', () => {
  assert.equal(convertToInches(4, 'ft'), 48);
  assert.ok(Math.abs(convertToInches(254, 'mm') - 10) < 0.01);
  assert.ok(Math.abs(convertToInches(25.4, 'cm') - 10) < 0.01);

  const ftOrder = calculateCarpenterOrderPrice({
    widthIn: 4,
    heightIn: 8,
    measurementUnit: 'ft',
    ratePerSqFt: 1000,
    quantity: 1,
    additionalCharges: 2000,
    discount: 1500,
  });
  assert.equal(ftOrder.areaSqFt, 32);
  assert.equal(ftOrder.subtotalAmount, 32000);
  assert.equal(ftOrder.grossAmount, 34000);
  assert.equal(ftOrder.netAmount, 32500);

  assert.equal(computeOrderPaymentStatus(50000, 0), 'Unpaid');
  assert.equal(computeOrderPaymentStatus(50000, 20000), 'Partial');
  assert.equal(computeOrderPaymentStatus(50000, 50000), 'Paid');
  assert.equal(computeOrderPaymentStatus(50000, 55000), 'Overpaid');
});

test('computeChronologicalCustomerLedger builds exact Debit/Credit/Running Balance statement', () => {
  const statement = computeChronologicalCustomerLedger(
    {
      customers: [
        {
          id: 'cus-t1',
          customerCode: 'CUST-0099',
          businessUnitId: 'unit-carp',
          name: 'Tariq Builders',
          phone: '0300-9988776',
          email: '',
          cnic: '',
          address: 'Model Town, Lahore',
          notes: '',
          createdAt: '2026-11-01',
        },
      ],
      carpenterOrders: [
        {
          id: 'o-t1',
          orderNo: 'QACNC-2026-0010',
          businessUnitId: 'unit-carp',
          customerId: 'cus-t1',
          customerName: 'Tariq Builders',
          customerPhone: '0300-9988776',
          siteAddress: 'Model Town, Lahore',
          orderDate: '2026-11-05',
          workType: 'MDF Jali Design',
          designId: 'cd-3',
          designName: 'Lattice Jali',
          material: 'MDF',
          widthIn: 48,
          heightIn: 96,
          quantity: 1,
          totalAmount: 50000,
          advancePaid: 30000,
          materialCost: 20000,
          machiningLaborCost: 5000,
          deliveryDate: '2026-11-12',
          installationCrew: 'Crew Alpha',
          warrantyStatus: 'Active 12m',
          status: 'Work Completed',
        },
      ],
      carpenterPayments: [
        {
          id: 'p-t1',
          receiptNo: 'CNC-RCP-101',
          businessUnitId: 'unit-carp',
          orderId: 'o-t1',
          orderNo: 'QACNC-2026-0010',
          customerId: 'cus-t1',
          customerName: 'Tariq Builders',
          customerPhone: '0300-9988776',
          date: '2026-11-05',
          amount: 20000,
          method: 'JazzCash',
          paymentType: 'Advance',
        },
        {
          id: 'p-t2',
          receiptNo: 'CNC-RCP-102',
          businessUnitId: 'unit-carp',
          orderId: 'o-t1',
          orderNo: 'QACNC-2026-0010',
          customerId: 'cus-t1',
          customerName: 'Tariq Builders',
          customerPhone: '0300-9988776',
          date: '2026-11-10',
          amount: 10000,
          method: 'Easypaisa',
          paymentType: 'Partial',
        },
      ],
    },
    'Tariq Builders',
    '0300-9988776'
  );

  assert.equal(statement.customerCode, 'CUST-0099');
  assert.equal(statement.rows.length, 3);
  assert.equal(statement.rows[0].debit, 50000);
  assert.equal(statement.rows[0].runningBalance, 50000);
  assert.equal(statement.rows[1].credit, 20000);
  assert.equal(statement.rows[1].runningBalance, 30000);
  assert.equal(statement.rows[2].credit, 10000);
  assert.equal(statement.rows[2].runningBalance, 20000);
  assert.equal(statement.closingBalance, 20000);
});

test('computeSessionActiveMinutes excludes pause intervals and downtime accurately', () => {
  const stats = computeSessionActiveMinutes({
    startTime: '2026-11-22T09:00:00.000Z',
    endTime: '2026-11-22T12:00:00.000Z', // 180 mins total elapsed
    status: 'Completed',
    pauseEvents: [
      { pausedAt: '2026-11-22T10:00:00.000Z', resumedAt: '2026-11-22T10:30:00.000Z', reason: 'Lunch' },
    ], // 30 mins paused
    downtimeMinutes: 15, // 15 mins bit adjustment downtime
  });
  assert.equal(stats.elapsedMinutes, 180);
  assert.equal(stats.pausedMinutes, 30);
  assert.equal(stats.activeMinutes, 135);
});

test('computeCncPeriodAnalytics separates Billing, Cash Flow, and Net Profit cleanly', () => {
  const db = createInitialDatabase();
  const analytics = computeCncPeriodAnalytics(db, 'month', undefined, undefined, '2026-11-22');
  assert.equal(analytics.orderBilling, 537600 + 686000 + 50000);
  assert.ok(analytics.paymentsReceived > 0);
  assert.equal(analytics.netCashFlow, analytics.paymentsReceived - analytics.expensesPaid);
  assert.equal(analytics.netProfit, analytics.orderBilling - analytics.expensesPaid - analytics.directCogs);
  assert.ok(analytics.methodTotals['JazzCash'] >= 10000);
});

test('validateStockMovement blocks negative stock unless owner/manager override with reason', () => {
  const blocked = validateStockMovement({
    currentQty: 5,
    movementType: 'Order Usage',
    qtyDelta: -8,
    role: 'supervisor',
  });
  assert.equal(blocked.ok, false);

  const blockedNoReason = validateStockMovement({
    currentQty: 5,
    movementType: 'Order Usage',
    qtyDelta: -8,
    authorizedOverride: true,
    role: 'owner',
    reason: '',
  });
  assert.equal(blockedNoReason.ok, false);

  const allowed = validateStockMovement({
    currentQty: 5,
    movementType: 'Order Usage',
    qtyDelta: -8,
    authorizedOverride: true,
    role: 'owner',
    reason: 'Emergency night shift sheet substitution pending GRN',
  });
  assert.equal(allowed.ok, true);
  if (allowed.ok) assert.equal(allowed.newQty, -3);
});

test('computeSupplierLedger reconciles bills, payments, and payable balance', () => {
  const db = createInitialDatabase();
  const ledger = computeSupplierLedger(db, 'sup-5');
  assert.equal(ledger.bills.length, 1);
  assert.equal(ledger.totalBills, 72000);
  assert.equal(ledger.closingPayable, 72000);
});

import { computeExecutiveAuditReport, sanitizeSpreadsheetCell } from './finance';

test('sanitizeSpreadsheetCell neutralizes CSV formula injection prefixes', () => {
  assert.equal(sanitizeSpreadsheetCell('=SUM(A1:A5)'), `"'=SUM(A1:A5)"`);
  assert.equal(sanitizeSpreadsheetCell('+123'), `"'+123"`);
  assert.equal(sanitizeSpreadsheetCell('  -45'), `"'  -45"`);
  assert.equal(sanitizeSpreadsheetCell('@cmd'), `"'@cmd"`);
  assert.equal(sanitizeSpreadsheetCell('Normal "Text"'), `"Normal ""Text"""`);
});

test('computeExecutiveAuditReport computes daily/monthly/yearly comparisons, orders, clients, and leads pipeline', () => {
  const db = createInitialDatabase();
  const audit = computeExecutiveAuditReport(db, {
    unitFilter: 'all',
    period: 'monthly',
    refDate: '2026-11-22',
  });

  assert.equal(audit.comparison.daily.dateRangeLabel, '2026-11-22');
  assert.equal(audit.comparison.monthly.dateRangeLabel, '2026-11');
  assert.equal(audit.comparison.yearly.dateRangeLabel, '2026');
  assert.ok(audit.comparison.yearly.billedSales >= audit.comparison.monthly.billedSales);
  assert.ok(audit.comparison.monthly.billedSales >= audit.comparison.daily.billedSales);

  assert.equal(audit.unitAuditRows.length, db.businessUnits.length);
  assert.ok(audit.unifiedOrders.length >= 3);
  assert.ok(audit.unifiedClients.length >= 3);
  assert.ok(audit.leadsSummary.leads.length >= 1);
  assert.ok(audit.leadsSummary.conversionRatePct >= 0 && audit.leadsSummary.conversionRatePct <= 100);
});
