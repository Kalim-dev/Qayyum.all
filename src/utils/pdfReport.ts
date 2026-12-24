import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { GroupDatabase } from '../types/erp';
import {
  computeAllBusinessReport,
  computeExecutiveAuditReport,
  formatPKR,
  type AuditPeriodType,
} from './finance';

type PdfDocWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

function sanitizePdfCell(v: unknown): string {
  return String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim();
}

function addBrandedHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  brandName: string,
  generatedDate: string
) {
  doc.setFillColor(94, 114, 228); // Argon #4F46E5
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(sanitizePdfCell(brandName), 14, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(sanitizePdfCell(title), 14, 19);
  doc.text(sanitizePdfCell(subtitle), 14, 24);

  doc.setFontSize(8.5);
  doc.text(`Generated: ${generatedDate}`, doc.internal.pageSize.getWidth() - 14, 12, {
    align: 'right',
  });
  doc.text('System-Verified Audit Export', doc.internal.pageSize.getWidth() - 14, 18, {
    align: 'right',
  });

  doc.setTextColor(52, 71, 103); // #0F172A
}

function addPageFooters(doc: jsPDF, footerNote: string) {
  const pageCount = doc.getNumberOfPages();
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(103, 116, 142);
    doc.text(sanitizePdfCell(footerNote).slice(0, 95), 14, height - 8);
    doc.text(`Page ${i} of ${pageCount}`, width - 14, height - 8, { align: 'right' });
  }
}

export function downloadExecutiveAuditPdf(params: {
  db: GroupDatabase;
  unitFilter: string;
  period: AuditPeriodType;
  refDate: string;
  dateFrom?: string;
  dateTo?: string;
  mode: 'full_packet' | 'audit' | 'accounts' | 'orders' | 'clients' | 'leads' | 'inventory' | 'cnc_workshop' | 'workforce';
}) {
  const { db, unitFilter, period, refDate, dateFrom, dateTo, mode } = params;
  const audit = computeExecutiveAuditReport(db, {
    unitFilter,
    period,
    refDate,
    dateFrom,
    dateTo,
  });
  const legacyReport = computeAllBusinessReport(db, unitFilter, dateFrom, dateTo);

  const unitLabel =
    unitFilter === 'all'
      ? `All Business Units (${db.businessUnits.length})`
      : db.businessUnits.find((u) => u.id === unitFilter)?.name || unitFilter;
  const todayIso = new Date().toISOString().slice(0, 10);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as PdfDocWithAutoTable;
  const sectionTitles: Record<typeof mode, string> = {
    full_packet: 'Complete Multi-Business Executive Audit Packet',
    audit: `${audit.activeSummary.label} (${audit.activeSummary.dateRangeLabel})`,
    accounts: 'Consolidated Accounts, P&L & Cash/Bank Audit',
    orders: 'All-Business Orders & Bookings Monitor',
    clients: 'Unified Clients & Receivables Khata Report',
    leads: 'CRM Leads & Website Inquiries Funnel Report',
    inventory: 'Inventory, Raw Materials & Supplier Payables Report',
    cnc_workshop: 'Q&A CNC Workshop Financial & Machine Report',
    workforce: 'Workforce Attendance & Payroll Summary',
  };

  addBrandedHeader(
    doc,
    sectionTitles[mode],
    `Scope: ${unitLabel} | Period: ${audit.activeSummary.label} (${audit.activeSummary.dateRangeLabel})`,
    db.settings.brandName || 'Markaz Group OS',
    todayIso
  );

  let y = 35;

  const nextY = (offset = 8) => (doc.lastAutoTable ? doc.lastAutoTable.finalY + offset : y + offset);

  const addSectionHeading = (heading: string) => {
    if (y > 260) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(52, 71, 103);
    doc.text(sanitizePdfCell(heading), 14, y);
    y += 3;
  };

  if (mode === 'full_packet' || mode === 'audit') {
    addSectionHeading('1. Daily / Monthly / Yearly Comparative Audit');
    autoTable(doc, {
      startY: y,
      head: [['Audit Horizon', 'Range', 'Billed / Sales', 'Collections', 'Expenses', 'Net Profit', 'Orders', 'Leads']],
      body: [audit.comparison.daily, audit.comparison.monthly, audit.comparison.yearly].map((row) => [
        row.label,
        row.dateRangeLabel,
        formatPKR(row.billedSales),
        formatPKR(row.collections),
        formatPKR(row.expenses),
        formatPKR(row.netProfit),
        String(row.ordersCount),
        String(row.leadsCount),
      ]),
      styles: { fontSize: 8, cellPadding: 2.5 },
      headStyles: { fillColor: [94, 114, 228], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 249, 250] },
    });
    y = nextY(9);
  }

  if (mode === 'full_packet' || mode === 'audit' || mode === 'accounts') {
    addSectionHeading('Business Units Accounts, Liquidity & P&L');
    autoTable(doc, {
      startY: y,
      head: [['Code & Business Unit', 'Status', 'Revenue', 'Collections', 'Expenses', 'Net Profit', 'Cash + Bank', 'Target %']],
      body: audit.unitAuditRows.map((u) => [
        `${u.code} · ${u.name}`,
        u.active ? 'Active' : 'Paused',
        formatPKR(u.revenue),
        formatPKR(u.collections),
        formatPKR(u.expenses),
        formatPKR(u.netProfit),
        formatPKR(u.liquidFunds),
        `${u.targetPct}%`,
      ]),
      styles: { fontSize: 7.8, cellPadding: 2.3 },
      headStyles: { fillColor: [52, 71, 103], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 249, 250] },
    });
    y = nextY(9);
  }

  if (mode === 'accounts') {
    addSectionHeading('Trial Balance & Ledger Verification');
    autoTable(doc, {
      startY: y,
      head: [['Code', 'Account Head', 'Type', 'Debit (PKR)', 'Credit (PKR)']],
      body: [
        ...legacyReport.pnl.trialBalance.map((acc) => [
          acc.code,
          acc.name,
          acc.type,
          acc.debit > 0 ? formatPKR(acc.debit) : '-',
          acc.credit > 0 ? formatPKR(acc.credit) : '-',
        ]),
        [
          'TOTAL',
          'Trial Balance Check',
          legacyReport.pnl.totalDebits === legacyReport.pnl.totalCredits ? 'Balanced' : 'Review',
          formatPKR(legacyReport.pnl.totalDebits),
          formatPKR(legacyReport.pnl.totalCredits),
        ],
      ],
      styles: { fontSize: 8, cellPadding: 2.4 },
      headStyles: { fillColor: [94, 114, 228], textColor: 255 },
    });
    y = nextY(9);
  }

  if (mode === 'full_packet' || mode === 'orders') {
    addSectionHeading(`Orders & Bookings Across All Divisions (${audit.unifiedOrders.length})`);
    autoTable(doc, {
      startY: y,
      head: [['Order / Booking', 'Division', 'Date', 'Customer', 'Total', 'Paid', 'Balance Due', 'Status']],
      body: audit.unifiedOrders.slice(0, 60).map((o) => [
        o.orderNo,
        o.division,
        o.date,
        o.customerName,
        formatPKR(o.totalAmount),
        formatPKR(o.paidAmount),
        formatPKR(o.balanceDue),
        o.status,
      ]),
      styles: { fontSize: 7.5, cellPadding: 2.2 },
      headStyles: { fillColor: [45, 206, 137], textColor: 255 },
      alternateRowStyles: { fillColor: [248, 249, 250] },
    });
    y = nextY(9);
  }

  if (mode === 'full_packet' || mode === 'clients') {
    addSectionHeading(`Clients & Receivables Directory (${audit.unifiedClients.length})`);
    autoTable(doc, {
      startY: y,
      head: [['Client Name', 'Phone', 'Business Unit', 'Orders', 'Total Billed', 'Paid', 'Balance Due']],
      body: audit.unifiedClients.slice(0, 60).map((c) => [
        c.name,
        c.phone,
        c.businessUnitName,
        String(c.ordersCount),
        formatPKR(c.totalBilled),
        formatPKR(c.totalPaid),
        formatPKR(c.balanceDue),
      ]),
      styles: { fontSize: 7.8, cellPadding: 2.2 },
      headStyles: { fillColor: [17, 205, 239], textColor: 255 },
      alternateRowStyles: { fillColor: [248, 249, 250] },
    });
    y = nextY(9);
  }

  if (mode === 'full_packet' || mode === 'leads') {
    addSectionHeading(
      `CRM Leads & Pipeline (${audit.leadsSummary.leads.length} Leads · ${audit.leadsSummary.conversionRatePct}% Booked)`
    );
    autoTable(doc, {
      startY: y,
      head: [['Lead Name', 'Phone', 'Source', 'Interest / Society', 'Stage', 'Budget', 'Next Follow-Up']],
      body: audit.leadsSummary.leads.slice(0, 60).map((l) => [
        l.name,
        l.phone,
        l.source,
        l.interestedSociety,
        l.stage,
        l.budget > 0 ? formatPKR(l.budget, true) : '-',
        l.nextFollowUp || '-',
      ]),
      styles: { fontSize: 7.8, cellPadding: 2.2 },
      headStyles: { fillColor: [251, 99, 64], textColor: 255 },
      alternateRowStyles: { fillColor: [248, 249, 250] },
    });
    y = nextY(9);
  }

  if (mode === 'inventory') {
    addSectionHeading('Raw Materials & Finished Inventory Valuation');
    const rmRows = db.rawMaterials
      .filter((m) => unitFilter === 'all' || m.businessUnitId === unitFilter)
      .map((m) => [m.sku, m.name, 'Raw Material', `${m.stockQty} ${m.unit}`, formatPKR(m.unitCost), formatPKR(m.stockQty * m.unitCost)]);
    const invRows = (db.inventoryItems || [])
      .filter((i) => unitFilter === 'all' || i.businessUnitId === unitFilter)
      .map((i) => [i.sku, i.name, 'Finished Stock', `${i.stockQty} ${i.unit}`, formatPKR(i.unitCost), formatPKR(i.stockQty * i.unitCost)]);
    autoTable(doc, {
      startY: y,
      head: [['SKU', 'Item Name', 'Type', 'Qty', 'Unit Cost', 'Total Value']],
      body: [...invRows, ...rmRows],
      styles: { fontSize: 8, cellPadding: 2.3 },
      headStyles: { fillColor: [94, 114, 228], textColor: 255 },
    });
    y = nextY(9);
  }

  if (mode === 'cnc_workshop') {
    const m = legacyReport.cncMonthly;
    addSectionHeading('Q&A CNC Workshop Summary & 9 Expense Heads');
    autoTable(doc, {
      startY: y,
      head: [['Metric / Expense Head', 'Value / Amount']],
      body: [
        ['Orders Received / Completed / Pending', `${m.ordersReceived} / ${m.ordersCompleted} / ${m.ordersPending}`],
        ['Total CNC Billed', formatPKR(m.totalBilled)],
        ['Total Collected', formatPKR(m.totalCollected)],
        ['Remaining Customer Balance', formatPKR(m.totalRemainingBalance)],
        ['Total Expenses', formatPKR(m.totalExpenses)],
        ['Net Profit', formatPKR(m.netProfit)],
        ['Machine Runtime / Downtime', `${m.machineStats.totalRuntimeHours} hrs run / ${m.machineStats.totalDowntimeHours} hrs down`],
        ...Object.entries(m.expenseByCategory).map(([k, v]) => [`Expense: ${k}`, formatPKR(v)]),
      ],
      styles: { fontSize: 8, cellPadding: 2.3 },
      headStyles: { fillColor: [245, 54, 92], textColor: 255 },
    });
    y = nextY(9);
  }

  if (mode === 'workforce') {
    addSectionHeading('Workforce Attendance & Payroll Summary');
    autoTable(doc, {
      startY: y,
      head: [['Employee', 'Designation', 'Pay Type', 'Attendance', 'Advance', 'Net Monthly Pay']],
      body: db.employees
        .filter((e) => unitFilter === 'all' || e.businessUnitId === unitFilter)
        .map((e) => [
          e.name,
          e.designation,
          e.payType,
          e.attendanceStatusToday,
          formatPKR(e.advanceBalance),
          formatPKR(e.baseSalary + e.pieceOrCommissionEarned - e.advanceBalance),
        ]),
      styles: { fontSize: 8, cellPadding: 2.3 },
      headStyles: { fillColor: [94, 114, 228], textColor: 255 },
    });
    y = nextY(9);
  }

  if (mode === 'full_packet' || mode === 'audit') {
    addSectionHeading('Operational Exceptions & System Audit Trail');
    const exceptionRows: string[][] = [
      ...audit.exceptions.overdueInstallments.slice(0, 15).map((e) => [
        'Overdue Installment',
        `${e.bookingNo} · ${e.clientName}`,
        e.dueDate,
        formatPKR(e.dueAmount),
      ]),
      ...audit.exceptions.pendingApprovals.slice(0, 15).map((a) => [
        `Pending ${a.type}`,
        a.title,
        a.date,
        formatPKR(a.amount),
      ]),
      ...audit.exceptions.lowStockItems.slice(0, 15).map((s) => [
        'Low Stock Alert',
        `${s.sku} · ${s.name}`,
        'Immediate',
        `${s.stockQty} <= ${s.reorderLevel}`,
      ]),
      ...audit.exceptions.downMachines.map((m) => [
        `CNC ${m.status}`,
        m.name,
        m.nextMaintenanceDate,
        m.lastDowntimeReason || 'Check machine',
      ]),
    ];

    autoTable(doc, {
      startY: y,
      head: [['Audit Flag', 'Item / Party', 'Date / Priority', 'Impact']],
      body:
        exceptionRows.length > 0
          ? exceptionRows
          : [['All Clear', 'No overdue installments, low stock, or pending exceptions.', todayIso, 'Nominal']],
      styles: { fontSize: 7.8, cellPadding: 2.2 },
      headStyles: { fillColor: [245, 54, 92], textColor: 255 },
    });
    y = nextY(9);

    if (audit.auditLogs.length > 0) {
      addSectionHeading(`Recent Audited Actions (${Math.min(audit.auditLogs.length, 25)})`);
      autoTable(doc, {
        startY: y,
        head: [['Timestamp', 'User', 'Module', 'Action', 'Details']],
        body: audit.auditLogs.slice(0, 25).map((log) => [
          log.timestamp.slice(0, 16).replace('T', ' '),
          `${log.userName} (${log.role})`,
          log.module,
          log.action,
          log.details,
        ]),
        styles: { fontSize: 7.3, cellPadding: 2.1 },
        headStyles: { fillColor: [52, 71, 103], textColor: 255 },
      });
    }
  }

  addPageFooters(
    doc,
    db.settings.invoiceFooterNote || 'Markaz Group OS · Confidential Business Audit Report'
  );

  const safeBrand = (db.settings.brandName || 'markaz-group')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  const fileName = `${safeBrand}-${mode}-${period}-${refDate}.pdf`;
  doc.save(fileName);
  return fileName;
}
