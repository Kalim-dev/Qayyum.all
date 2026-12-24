import React, { useState } from 'react';
import { FileText, Printer, Receipt, X } from 'lucide-react';
import type {
  CarpenterOrder,
  CarpenterPaymentRecord,
  GroupDatabase,
} from '../types/erp';
import {
  calculateCarpenterOrderPrice,
  computeChronologicalCustomerLedger,
  computeOrderPaymentStatus,
  computeSupplierLedger,
  formatDateLocalized,
  formatPKR,
} from '../utils/finance';

interface OrderBillModalProps {
  db: GroupDatabase;
  order: CarpenterOrder;
  hijri: boolean;
  onClose: () => void;
  onPrintPaymentReceipt?: (payment: CarpenterPaymentRecord) => void;
}

export const OrderBillModal: React.FC<OrderBillModalProps> = ({
  db,
  order,
  hijri,
  onClose,
  onPrintPaymentReceipt,
}) => {
  const balance = Math.max(0, order.totalAmount - order.advancePaid);
  const overpaymentCredit = Math.max(0, order.advancePaid - order.totalAmount);
  const unitLabel = order.measurementUnit || 'in';
  const dispW = order.widthInput ?? order.widthIn;
  const dispH = order.heightInput ?? order.heightIn;
  const calc = calculateCarpenterOrderPrice({
    widthIn: dispW,
    heightIn: dispH,
    measurementUnit: unitLabel,
    ratePerSqFt: order.ratePerUnit || 2200,
    ratePerUnit: order.ratePerUnit,
    pricingMode: order.pricingMode,
    quantity: order.quantity,
    additionalCharges: order.additionalCharges,
    discount: order.discount,
    lineItems: order.lineItems,
  });
  const rateDisplay =
    order.ratePerUnit ||
    (order.pricingMode === 'Per Piece'
      ? Math.round(order.totalAmount / Math.max(1, order.quantity))
      : Math.round(order.totalAmount / Math.max(1, calc.areaSqFt * order.quantity)));
  const orderPayments = (db.carpenterPayments || []).filter((p) => p.orderId === order.id);
  const paymentStatus = order.paymentStatus || computeOrderPaymentStatus(order.totalAmount, order.advancePaid);
  const linkedCustomer = (db.customers || []).find(
    (c) =>
      c.id === order.customerId ||
      (c.businessUnitId === 'unit-carp' &&
        c.name.trim().toLowerCase() === order.customerName.trim().toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-xl border border-slate-300 bg-white text-slate-900 p-6 sm:p-8 shadow-2xl my-6">
        {/* Top Action Bar (Hidden in Print) */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-5 no-print">
          <span className="text-xs font-bold text-slate-600 uppercase">
            Q&amp;A CNC · Printable Customer Bill / بل آرڈر
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3.5 py-1.5 text-xs font-bold text-white"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF (پرنٹ)
            </button>
            <button
              type="button"
              aria-label="Close order bill"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Brand / Q&A CNC Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
          <div className="flex items-center gap-3">
            {db.settings?.logoDataUrl ? (
              <img
                src={db.settings.logoDataUrl}
                alt="Q&A CNC Logo"
                className="h-14 w-14 rounded-lg object-contain border border-slate-200 bg-white p-1"
              />
            ) : (
              <div className="flex h-14 w-14 flex-col items-center justify-center rounded-xl bg-[#0F172A] text-white border-2 border-[#4F46E5]">
                <span className="text-sm font-bold leading-none">Q&amp;A</span>
                <span className="text-[10px] font-bold tracking-wider text-sky-300 mt-0.5">CNC</span>
              </div>
            )}
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Q&amp;A CNC · {db.settings?.brandName || 'Markaz Group'}
              </h2>
              <p className="text-xs font-normal text-slate-600">
                2D/3D CNC Carving, MDF Jali, Architectural Doors &amp; Wall Panels
              </p>
              <p className="text-[11px] font-normal text-slate-500 mt-0.5">
                {db.cms?.contactPhone || '+92-42-35761900'} · {db.cms?.officeAddress || 'Lahore'}
              </p>
            </div>
          </div>

          <div className="text-right">
            <p className="text-[11px] font-bold uppercase text-slate-500">OFFICIAL INVOICE / WORK BILL</p>
            <p className="text-sm font-mono font-bold text-[#4F46E5] dark:text-[#A5B4FC]">
              {order.invoiceNo || order.orderNo}
            </p>
            <p className="text-xs font-mono font-bold text-slate-700">Order: {order.orderNo}</p>
            <p className="text-xs font-normal text-slate-600 mt-0.5">
              Order Date: {formatDateLocalized(order.orderDate || order.deliveryDate, hijri)}
            </p>
            <p className="text-xs font-bold text-slate-800">
              Delivery: {formatDateLocalized(order.deliveryDate, hijri)}
            </p>
          </div>
        </div>

        {/* Customer Info */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg bg-slate-50 border border-slate-200 p-4 text-xs">
          <div>
            <p className="text-[11px] font-bold uppercase text-slate-500">
              Customer / گاہک کا نام {linkedCustomer?.customerCode ? `(${linkedCustomer.customerCode})` : ''}
            </p>
            <p className="mt-1 text-sm font-bold text-slate-900">{order.customerName}</p>
            <p className="font-normal text-slate-700">Mobile: {order.customerPhone}</p>
            <p className="font-normal text-slate-600">Address: {order.siteAddress}</p>
          </div>
          <div className="sm:text-right">
            <p className="text-[11px] font-bold uppercase text-slate-500">Production &amp; Payment Status</p>
            <p className="mt-1 font-bold text-[#047857]">
              {order.status} · <span className="text-[#4F46E5] dark:text-[#A5B4FC]">Payment: {paymentStatus}</span>
            </p>
            <p className="font-normal text-slate-700">
              Crew: {order.installationCrew} {order.assignedOperator ? `· Op: ${order.assignedOperator}` : ''}
            </p>
            <p className="font-normal text-slate-600">Warranty: {order.warrantyStatus}</p>
          </div>
        </div>

        {/* Work Details Table */}
        <div className="mt-4 overflow-x-auto rounded-lg border border-slate-300">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 text-white font-bold">
              <tr>
                <th className="px-3 py-2.5 font-bold">Work &amp; Design Details (کام کی تفصیل)</th>
                <th className="px-3 py-2.5 font-bold">Size (L×W×T)</th>
                <th className="px-3 py-2.5 font-bold text-right">Qty (مقدار)</th>
                <th className="px-3 py-2.5 font-bold text-right">Rate (ریٹ)</th>
                <th className="px-3 py-2.5 font-bold text-right">Amount (رقم)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {order.lineItems && order.lineItems.length > 0 ? (
                order.lineItems.map((li) => (
                  <tr key={li.id}>
                    <td className="px-3 py-2.5">
                      <p className="font-bold text-slate-900">{li.description}</p>
                      <p className="text-[11px] text-slate-600">
                        {li.workType || order.workType} · Material: {li.material}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-800 whitespace-nowrap">
                      {li.width} × {li.height} {li.unit}
                      {li.thicknessMm ? ` × ${li.thicknessMm}mm` : ''}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold">{li.quantity}</td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {formatPKR(li.ratePerUnit)}
                      <span className="block text-[10px] text-slate-500">{li.pricingMode}</span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold">{formatPKR(li.lineTotal)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="px-3 py-3">
                    <p className="font-bold text-slate-900">
                      {order.workType || 'Custom CNC'} — {order.designName}
                    </p>
                    <p className="text-[11px] font-normal text-slate-600 mt-0.5">
                      Material: {order.material}
                      {order.designDescription ? ` · ${order.designDescription}` : ''}
                    </p>
                    {order.designAttachmentName && (
                      <p className="text-[10px] font-bold text-[#4F46E5] dark:text-[#A5B4FC] mt-1 inline-flex items-center gap-1">
                        <FileText className="h-3 w-3" /> Attachment: {order.designAttachmentName}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-3 font-mono text-slate-800 whitespace-nowrap">
                    {dispW} × {dispH} {unitLabel}
                    {order.thicknessMm ? ` × ${order.thicknessMm}mm` : ''}
                    <span className="block text-[10px] text-slate-500">
                      {calc.areaSqFt} sq.ft/pc ({order.widthIn}&quot;×{order.heightIn}&quot;)
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right font-mono font-bold">{order.quantity} Pcs</td>
                  <td className="px-3 py-3 text-right font-mono">
                    {formatPKR(rateDisplay)}
                    <span className="block text-[10px] text-slate-500">
                      {order.pricingMode || 'Per Sq.ft'}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right font-mono font-bold text-slate-900">
                    {formatPKR(calc.subtotalAmount)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Financial Totals + Payment Breakdown */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <div className="rounded-lg border border-slate-200 p-3 text-xs">
            <p className="font-bold text-slate-800 mb-2">Receipts Logged (وصولیوں کی تفصیل)</p>
            {orderPayments.length === 0 ? (
              <p className="font-normal text-slate-500">
                Advance paid: {formatPKR(order.advancePaid)}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {orderPayments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 font-normal text-slate-700">
                    <span>
                      {p.date} · {p.paymentType} ({p.method})
                      {p.referenceNo ? ` · #${p.referenceNo}` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1.5 shrink-0">
                      <span className="font-mono font-bold">{formatPKR(p.amount)}</span>
                      {onPrintPaymentReceipt && (
                        <button
                          type="button"
                          onClick={() => onPrintPaymentReceipt(p)}
                          title="Open official payment receipt"
                          className="no-print rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-bold text-[#4F46E5] dark:text-[#A5B4FC] hover:bg-blue-50"
                        >
                          Receipt
                        </button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {order.priceAdjustmentReason && (
              <p className="mt-2 rounded bg-amber-50 border border-amber-200 px-2 py-1 text-[11px] font-bold text-amber-800">
                Authorized Adjustment: {order.priceAdjustmentReason}
              </p>
            )}
          </div>

          <div className="rounded-lg border-2 border-slate-900 p-3.5 space-y-1.5 text-xs">
            {(order.additionalCharges || 0) > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Additional Charges (Delivery/Setup)</span>
                <span className="font-mono">{formatPKR(order.additionalCharges || 0)}</span>
              </div>
            )}
            {(order.discount || 0) > 0 && (
              <div className="flex justify-between text-amber-700">
                <span>Discount (رعایت)</span>
                <span className="font-mono">-{formatPKR(order.discount || 0)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="font-bold text-slate-700">Total Bill (کل رقم)</span>
              <span className="font-mono font-bold text-slate-900">{formatPKR(order.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-[#047857]">
              <span className="font-bold">Received Amount (وصول شدہ رقم)</span>
              <span className="font-mono font-bold">{formatPKR(order.advancePaid)}</span>
            </div>
            <div className="border-t border-slate-300 pt-2 flex justify-between text-sm">
              <span className="font-bold text-slate-900">Balance Due (بقایا رقم)</span>
              <span className={`font-mono font-bold ${balance > 0 ? 'text-red-700' : 'text-[#047857]'}`}>
                {formatPKR(balance)}
              </span>
            </div>
            {overpaymentCredit > 0 && (
              <div className="flex justify-between text-xs text-[#4F46E5] dark:text-[#A5B4FC]">
                <span className="font-bold">Customer Credit Surplus</span>
                <span className="font-mono font-bold">{formatPKR(overpaymentCredit)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Status History (visible on screen for transparency) */}
        {order.statusHistory && order.statusHistory.length > 0 && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] no-print">
            <p className="font-bold text-slate-700 uppercase mb-1">Order Audit &amp; Status History</p>
            <ul className="space-y-1 text-slate-600">
              {order.statusHistory.map((h, i) => (
                <li key={i}>
                  <span className="font-mono">{h.changedAt.slice(0, 10)}</span> ·{' '}
                  <span className="font-bold text-slate-800">{h.fromStatus} -&gt; {h.toStatus}</span> by{' '}
                  <span className="font-bold">{h.changedBy}</span>
                  {h.notes ? ` (${h.notes})` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Signature & Date */}
        <div className="mt-8 pt-6 border-t border-slate-200 grid grid-cols-2 gap-8 text-xs">
          <div>
            <div className="h-8 border-b border-slate-400" />
            <p className="mt-1 font-bold text-slate-700">Customer Signature (دستخط گاہک)</p>
          </div>
          <div className="text-right">
            <div className="h-8 border-b border-slate-400" />
            <p className="mt-1 font-bold text-slate-700">
              Authorized Signature &amp; Date (دستخط و تاریخ) ·{' '}
              {formatDateLocalized(new Date().toISOString().slice(0, 10), hijri)}
            </p>
          </div>
        </div>

        <p className="mt-4 text-center text-[11px] font-normal text-slate-500">
          {db.settings?.invoiceFooterNote || 'Thank you for choosing Q&A CNC Precision Workshop.'}
        </p>
      </div>
    </div>
  );
};

interface PaymentReceiptModalProps {
  db: GroupDatabase;
  payment: CarpenterPaymentRecord;
  hijri: boolean;
  onClose: () => void;
}

export const PaymentReceiptModal: React.FC<PaymentReceiptModalProps> = ({
  db,
  payment,
  hijri,
  onClose,
}) => {
  const order = (db.carpenterOrders || []).find((o) => o.id === payment.orderId);
  const orderBalance = order ? Math.max(0, order.totalAmount - order.advancePaid) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-xl border border-slate-300 bg-white text-slate-900 p-6 shadow-2xl my-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4 no-print">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 uppercase">
            <Receipt className="h-4 w-4 text-[#4F46E5] dark:text-[#A5B4FC]" />
            Payment Receipt Voucher (وصولی رسید)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3 py-1.5 text-xs font-bold text-white"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Receipt
            </button>
            <button
              type="button"
              aria-label="Close payment receipt"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="border-b-2 border-slate-900 pb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Q&amp;A CNC · {db.settings?.brandName || 'Markaz Group'}
            </h2>
            <p className="text-xs text-slate-600">Official Payment Receipt / رسید ادائیگی</p>
          </div>
          <div className="text-right">
            <p className="text-sm font-mono font-bold text-[#4F46E5] dark:text-[#A5B4FC]">{payment.receiptNo}</p>
            <p className="text-xs text-slate-600">{formatDateLocalized(payment.date, hijri)}</p>
          </div>
        </div>

        <div className="mt-4 space-y-2.5 text-xs">
          <div className="flex justify-between border-b border-slate-200 pb-1.5">
            <span className="font-bold text-slate-600">Received From (گاہک)</span>
            <span className="font-bold text-slate-900">{payment.customerName}</span>
          </div>
          <div className="flex justify-between border-b border-slate-200 pb-1.5">
            <span className="font-bold text-slate-600">Order Reference (آرڈر نمبر)</span>
            <span className="font-mono font-bold text-slate-900">{payment.orderNo}</span>
          </div>
          <div className="flex justify-between border-b border-slate-200 pb-1.5">
            <span className="font-bold text-slate-600">Payment Channel &amp; Type</span>
            <span className="font-bold text-slate-900">
              {payment.method} · {payment.paymentType}
            </span>
          </div>
          {payment.referenceNo && (
            <div className="flex justify-between border-b border-slate-200 pb-1.5">
              <span className="font-bold text-slate-600">Transaction / Slip Ref #</span>
              <span className="font-mono font-bold text-slate-900">{payment.referenceNo}</span>
            </div>
          )}
          <div className="flex justify-between border-b border-slate-200 pb-1.5">
            <span className="font-bold text-slate-600">Received By</span>
            <span className="font-bold text-slate-900">{payment.receivedBy || 'Q&A CNC Desk'}</span>
          </div>
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 flex items-center justify-between">
            <span className="text-sm font-bold text-emerald-900">Amount Received (وصول شدہ رقم)</span>
            <span className="text-lg font-mono font-bold text-emerald-700">
              {formatPKR(payment.amount)}
            </span>
          </div>
          {order && (
            <div className="flex justify-between rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
              <span className="font-bold text-slate-700">Remaining Order Balance (بقایا)</span>
              <span className="font-mono font-bold text-red-700">{formatPKR(orderBalance)}</span>
            </div>
          )}
          {payment.notes && (
            <p className="text-[11px] text-slate-600 pt-1">Notes: {payment.notes}</p>
          )}
        </div>

        <div className="mt-8 pt-4 border-t border-slate-200 flex justify-between text-xs text-slate-700">
          <span className="font-bold">Payer Signature: _______________</span>
          <span className="font-bold">Cashier / Auth: _______________</span>
        </div>
      </div>
    </div>
  );
};

interface CustomerKhataModalProps {
  db: GroupDatabase;
  customerName: string;
  customerPhone?: string;
  customerId?: string;
  hijri: boolean;
  onClose: () => void;
}

export const CustomerKhataModal: React.FC<CustomerKhataModalProps> = ({
  db,
  customerName,
  customerPhone,
  customerId,
  hijri,
  onClose,
}) => {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const khata = computeChronologicalCustomerLedger(
    db,
    customerName,
    customerPhone,
    dateFrom || undefined,
    dateTo || undefined,
    customerId
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-xl border border-slate-300 bg-white text-slate-900 p-6 sm:p-8 shadow-2xl my-6">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 mb-5 no-print">
          <span className="text-xs font-bold text-slate-600 uppercase">
            Q&amp;A CNC · Chronological Customer Khata (گاہک کا کھاتہ)
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Statement from date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded border border-slate-300 px-2 py-1 text-xs"
            />
            <span className="text-xs text-slate-500">to</span>
            <input
              type="date"
              aria-label="Statement to date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded border border-slate-300 px-2 py-1 text-xs"
            />
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                className="rounded border border-slate-300 px-2 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3.5 py-1.5 text-xs font-bold text-white"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Export PDF
            </button>
            <button
              type="button"
              aria-label="Close customer khata"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
          <div className="flex items-center gap-3">
            {db.settings?.logoDataUrl ? (
              <img
                src={db.settings.logoDataUrl}
                alt="Q&A CNC Logo"
                className="h-12 w-12 rounded-lg object-contain border border-slate-200 p-1"
              />
            ) : (
              <div className="flex h-12 w-12 flex-col items-center justify-center rounded-xl bg-[#0F172A] text-white border-2 border-[#4F46E5]">
                <span className="text-xs font-bold leading-none">Q&amp;A</span>
                <span className="text-[9px] font-bold text-sky-300">CNC</span>
              </div>
            )}
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Customer Account Statement / گاہک کا کھاتہ
              </h2>
              <p className="text-xs font-normal text-slate-600">
                Q&amp;A CNC Workshop · {db.settings?.brandName || 'Markaz Group'}
              </p>
            </div>
          </div>
          <div className="text-right text-xs">
            <p className="font-mono font-bold text-[#4F46E5] dark:text-[#A5B4FC]">{khata.customerCode}</p>
            <p className="font-bold text-slate-900 text-sm">{khata.customerName}</p>
            <p className="font-normal text-slate-600">Mobile: {khata.customerPhone || '-'}</p>
            <p className="font-normal text-slate-600">Address: {khata.address}</p>
          </div>
        </div>

        {/* Requested Summary Ledger Box (کل کام / ایڈوانس / مزید ادائیگی / بقایا) */}
        <div className="mt-4 overflow-x-auto rounded-lg border-2 border-slate-900">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 text-white font-bold">
              <tr>
                <th className="px-4 py-2 font-bold">Account Summary (تفصیل)</th>
                <th className="px-4 py-2 font-bold text-right">Amount (رقم)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-bold">
              <tr>
                <td className="px-4 py-2 text-slate-800">
                  Total Work / Bill (کل کام) — {khata.totalOrdersCount} Orders
                </td>
                <td className="px-4 py-2 text-right font-mono">{formatPKR(khata.totalWorkAmount)}</td>
              </tr>
              <tr>
                <td className="px-4 py-2 text-slate-700">Initial Advance Received (ایڈوانس)</td>
                <td className="px-4 py-2 text-right font-mono text-[#047857]">
                  {formatPKR(khata.advanceTotal)}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2 text-slate-700">Further Payments Received (مزید ادائیگی)</td>
                <td className="px-4 py-2 text-right font-mono text-[#047857]">
                  {formatPKR(khata.furtherPaymentsTotal)}
                </td>
              </tr>
              <tr className="bg-slate-100 text-sm">
                <td className="px-4 py-2.5 text-slate-900">Remaining Balance Due (بقایا رقم)</td>
                <td
                  className={`px-4 py-2.5 text-right font-mono ${khata.balanceDue > 0 ? 'text-red-700' : 'text-[#047857]'}`}
                >
                  {formatPKR(khata.balanceDue)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Chronological Running Balance Statement */}
        <div className="mt-5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold uppercase text-slate-700">
              Chronological Running Ledger ({khata.rows.length} Entries)
            </h3>
            <span className="text-xs font-mono font-bold text-slate-700">
              Opening Balance: {formatPKR(khata.openingBalance)}
            </span>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-300">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-800 font-bold">
                <tr>
                  <th className="px-3 py-2 font-bold">Date</th>
                  <th className="px-3 py-2 font-bold">Ref #</th>
                  <th className="px-3 py-2 font-bold">Type &amp; Method</th>
                  <th className="px-3 py-2 font-bold">Description</th>
                  <th className="px-3 py-2 font-bold text-right">Debit (Bill)</th>
                  <th className="px-3 py-2 font-bold text-right">Credit (Paid)</th>
                  <th className="px-3 py-2 font-bold text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-normal">
                {khata.rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-3 text-center text-slate-500">
                      No transactions recorded in selected date window.
                    </td>
                  </tr>
                ) : (
                  khata.rows.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 whitespace-nowrap text-slate-700">
                        {formatDateLocalized(r.date, hijri)}
                      </td>
                      <td className="px-3 py-2 font-mono font-bold text-slate-900">{r.refNo}</td>
                      <td className="px-3 py-2 font-bold">
                        {r.type}
                        {r.method ? ` · ${r.method}` : ''}
                      </td>
                      <td className="px-3 py-2 text-slate-700">{r.description}</td>
                      <td className="px-3 py-2 text-right font-mono text-slate-900">
                        {r.debit > 0 ? formatPKR(r.debit) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-[#047857]">
                        {r.credit > 0 ? formatPKR(r.credit) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-slate-900">
                        {formatPKR(r.runningBalance)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="bg-slate-50 font-bold border-t border-slate-300">
                <tr>
                  <td colSpan={4} className="px-3 py-2 text-right">Period Totals &amp; Closing Balance</td>
                  <td className="px-3 py-2 text-right font-mono">{formatPKR(khata.rangeDebit)}</td>
                  <td className="px-3 py-2 text-right font-mono text-[#047857]">{formatPKR(khata.rangeCredit)}</td>
                  <td className="px-3 py-2 text-right font-mono text-red-700">{formatPKR(khata.closingBalance)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Footer Signature */}
        <div className="mt-7 pt-5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span>
            Printed: {formatDateLocalized(new Date().toISOString().slice(0, 10), hijri)}
          </span>
          <span className="font-bold">Authorized Signature (Q&amp;A CNC): ______________________</span>
        </div>
      </div>
    </div>
  );
};

interface SupplierStatementModalProps {
  db: GroupDatabase;
  supplierId: string;
  hijri: boolean;
  onClose: () => void;
}

export const SupplierStatementModal: React.FC<SupplierStatementModalProps> = ({
  db,
  supplierId,
  hijri,
  onClose,
}) => {
  const ledger = computeSupplierLedger(db, supplierId);
  if (!ledger.supplier) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 overflow-y-auto">
      <div className="w-full max-w-3xl rounded-xl border border-slate-300 bg-white text-slate-900 p-6 sm:p-8 shadow-2xl my-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-5 no-print">
          <span className="text-xs font-bold text-slate-600 uppercase">
            Q&amp;A CNC · Supplier Payable Statement (سپلائر کھاتہ)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3.5 py-1.5 text-xs font-bold text-white"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Statement
            </button>
            <button
              type="button"
              aria-label="Close supplier statement"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{ledger.supplier.name}</h2>
            <p className="text-xs text-slate-600">
              Contact: {ledger.supplier.contactPerson} · {ledger.supplier.phone}
            </p>
            <p className="text-xs text-slate-600">
              Category: {ledger.supplier.category} · Terms: {ledger.supplier.paymentTerms}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-bold uppercase text-slate-500">Payable Balance</p>
            <p className="text-xl font-mono font-bold text-red-700">{formatPKR(ledger.closingPayable)}</p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-lg border border-slate-300">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-800 font-bold">
              <tr>
                <th className="px-3 py-2 font-bold">Date</th>
                <th className="px-3 py-2 font-bold">Ref #</th>
                <th className="px-3 py-2 font-bold">Description</th>
                <th className="px-3 py-2 font-bold text-right">Bill (+)</th>
                <th className="px-3 py-2 font-bold text-right">Paid (-)</th>
                <th className="px-3 py-2 font-bold text-right">Payable Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-normal">
              {ledger.rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-center text-slate-500">
                    Opening payable balance: {formatPKR(ledger.openingPayable)} · No bills/payments logged yet.
                  </td>
                </tr>
              ) : (
                ledger.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2 whitespace-nowrap">{formatDateLocalized(r.date, hijri)}</td>
                    <td className="px-3 py-2 font-mono font-bold">{r.refNo}</td>
                    <td className="px-3 py-2 text-slate-700">{r.description}</td>
                    <td className="px-3 py-2 text-right font-mono">{r.debit > 0 ? formatPKR(r.debit) : '—'}</td>
                    <td className="px-3 py-2 text-right font-mono text-[#047857]">
                      {r.credit > 0 ? formatPKR(r.credit) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-bold text-slate-900">
                      {formatPKR(r.runningBalance)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
