import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Edit3,
  History,
  Plus,
  Printer,
  QrCode,
  Receipt,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  CarpenterJobCard,
  CarpenterOrder,
  CarpenterOrderStatus,
  CarpenterPaymentMethod,
  CarpenterPaymentRecord,
  CarpenterPaymentType,
  CarpenterStage,
  CarpenterWorkType,
  CncMachine,
  CustomerRecord,
  GroupDatabase,
  MeasurementUnit,
  PartnerShareEntry,
  RawMaterial,
  StockMovementType,
  UserRole,
} from '../types/erp';
import {
  CNC_ORDER_STATUSES,
  CNC_PAYMENT_METHODS,
  CNC_WORK_TYPES,
  calculateCarpenterOrderPrice,
  computeCarpenterMonthlyReport,
  computeCarpenterPartnershipSummary,
  computeOrderPaymentStatus,
  formatDateLocalized,
  formatPKR,
} from '../utils/finance';
import { buildQrMatrix } from '../utils/qr';
import {
  CustomerKhataModal,
  OrderBillModal,
  PaymentReceiptModal,
  SupplierStatementModal,
} from './CarpenterPrintModals';
import { CarpenterCustomerKhataPanel } from './CarpenterCustomerKhataPanel';
import { CarpenterMachineTimerPanel } from './CarpenterMachineTimerPanel';
import { CarpenterInventorySuppliersPanel } from './CarpenterInventorySuppliersPanel';
import { CarpenterFinanceAnalyticsPanel } from './CarpenterFinanceAnalyticsPanel';

interface CarpenterModuleProps {
  db: GroupDatabase;
  hijri: boolean;
  role: UserRole;
  currentUserName: string;
  onCreateOrder: (payload: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    siteAddress: string;
    orderDate?: string;
    workType?: string;
    designId?: string;
    designName?: string;
    material?: string;
    measurementUnit?: MeasurementUnit;
    widthInput?: number;
    heightInput?: number;
    widthIn: number;
    heightIn: number;
    thicknessMm?: number;
    quantity: number;
    pricingMode?: 'Per Sq.ft' | 'Per Piece';
    ratePerUnit?: number;
    additionalCharges?: number;
    discount?: number;
    priceOverrideAmount?: number;
    priceAdjustmentReason?: string;
    advancePaid: number;
    paymentMethod?: CarpenterPaymentMethod;
    paymentReferenceNo?: string;
    allowCreditCarryForward?: boolean;
    idempotencyKey?: string;
    deliveryDate?: string;
    status?: CarpenterOrderStatus;
  }) => Promise<void>;
  onUpdateOrder: (
    orderId: string,
    payload: {
      status?: CarpenterOrder['status'];
      statusNotes?: string;
      addPayment?: number;
      paymentMethod?: CarpenterPaymentMethod;
      paymentType?: CarpenterPaymentType;
      warrantyStatus?: CarpenterOrder['warrantyStatus'];
      customerName?: string;
      customerPhone?: string;
      siteAddress?: string;
      workType?: CarpenterWorkType;
      material?: string;
      measurementUnit?: MeasurementUnit;
      widthInput?: number;
      heightInput?: number;
      thicknessMm?: number;
      quantity?: number;
      pricingMode?: 'Per Sq.ft' | 'Per Piece';
      ratePerUnit?: number;
      additionalCharges?: number;
      discount?: number;
      deliveryDate?: string;
    }
  ) => Promise<void>;
  onDeleteOrder: (orderId: string) => Promise<void>;
  onDeleteCustomer: (id: string) => Promise<void>;
  onAddOrderPayment: (
    orderId: string,
    payload: {
      amount: number;
      method: CarpenterPaymentMethod;
      paymentType: CarpenterPaymentType;
      referenceNo?: string;
      receivedBy?: string;
      notes?: string;
      date?: string;
      allowCreditCarryForward?: boolean;
      idempotencyKey?: string;
    }
  ) => Promise<void>;
  onUpdateJobStage: (jobId: string, stage: CarpenterStage) => Promise<void>;
  onUpdateMachine: (machineId: string, status: CncMachine['status'], reason?: string) => Promise<void>;
  onStartSession: (payload: {
    machineId: string;
    orderId?: string;
    operator: string;
    outputUnit?: 'Sq.ft' | 'Pcs';
    toolBitReplacement?: string;
    notes?: string;
  }) => Promise<void>;
  onPauseSession: (sessionId: string, reason?: string) => Promise<void>;
  onResumeSession: (sessionId: string) => Promise<void>;
  onStopSession: (
    sessionId: string,
    payload: {
      outputQty: number;
      outputUnit: 'Sq.ft' | 'Pcs';
      electricityCost: number;
      downtimeMinutes: number;
      downtimeReason?: string;
      toolBitReplacement?: string;
      repairCost?: number;
      notes?: string;
    }
  ) => Promise<void>;
  onCreateMachineLog: (payload: {
    machineId: string;
    date: string;
    orderId?: string;
    logType: 'Production Run' | 'Tool Bit Change' | 'Machine Repair' | 'Downtime';
    hoursRun: number;
    downtimeHours: number;
    electricityCost: number;
    toolBitType?: string;
    outputSqFt: number;
    notes: string;
  }) => Promise<void>;
  onCreateCarpenterExpense: (payload: {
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
  onReverseCarpenterExpense: (expenseId: string, reason: string) => Promise<void>;
  onAddCustomer: (payload: {
    businessUnitId: string;
    name: string;
    phone: string;
    address: string;
    notes: string;
  }) => Promise<CustomerRecord | void>;
  onUpdateCustomer: (
    id: string,
    payload: { name: string; phone: string; address: string; notes?: string }
  ) => Promise<void>;
  onAddRawMaterial: (payload: {
    businessUnitId: string;
    sku: string;
    name: string;
    category: RawMaterial['category'];
    materialSpecs?: RawMaterial['materialSpecs'];
    unit: string;
    stockQty: number;
    reorderLevel: number;
    unitCost: number;
    supplierName: string;
  }) => Promise<void>;
  onRecordStockMovement: (payload: {
    itemKind: 'Raw Material' | 'Inventory';
    itemId: string;
    movementType: StockMovementType;
    qty: number;
    orderId?: string;
    reason?: string;
    authorizedOverride?: boolean;
    date?: string;
  }) => Promise<void>;
  onAddSupplier: (payload: {
    businessUnitId: string;
    name: string;
    contactPerson: string;
    phone: string;
    category: string;
    paymentTerms: string;
    payableBalance: number;
  }) => Promise<void>;
  onRecordSupplierBill: (payload: {
    supplierId: string;
    date: string;
    dueDate?: string;
    notes?: string;
    items: {
      itemKind: 'Raw Material' | 'Inventory';
      itemId?: string;
      description: string;
      specs?: string;
      qty: number;
      unit: string;
      unitCost: number;
    }[];
  }) => Promise<void>;
  onRecordSupplierPayment: (payload: {
    supplierId: string;
    billId?: string;
    date: string;
    amount: number;
    method: CarpenterPaymentMethod;
    referenceNo?: string;
    notes?: string;
  }) => Promise<void>;
  onCreatePartnerEntry: (payload: {
    type: PartnerShareEntry['type'];
    partnerName: PartnerShareEntry['partnerName'];
    amount: number;
    notes: string;
  }) => Promise<void>;
  onVerifyPartnerEntry: (entryId: string) => Promise<void>;
}

const CARP_STAGES: CarpenterStage[] = [
  'Cutting',
  'CNC Machining',
  'Assembly',
  'Polishing',
  'Quality Check',
  'Packing',
  'Delivery',
];

const TODAY_ISO = new Date().toISOString().slice(0, 10);

export const CarpenterModule: React.FC<CarpenterModuleProps> = ({
  db,
  hijri,
  role,
  currentUserName,
  onCreateOrder,
  onUpdateOrder,
  onDeleteOrder,
  onAddOrderPayment,
  onUpdateJobStage,
  onUpdateMachine,
  onStartSession,
  onPauseSession,
  onResumeSession,
  onStopSession,
  onCreateMachineLog,
  onCreateCarpenterExpense,
  onReverseCarpenterExpense,
  onAddCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
  onAddRawMaterial,
  onRecordStockMovement,
  onAddSupplier,
  onRecordSupplierBill,
  onRecordSupplierPayment,
  onCreatePartnerEntry,
  onVerifyPartnerEntry,
}) => {
  const [tab, setTab] = useState<
    'orders' | 'khata' | 'machines' | 'inventory' | 'finance' | 'monthly' | 'partnership'
  >('orders');

  // Modals
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showPartnerModal, setShowPartnerModal] = useState(false);
  const [historyOrder, setHistoryOrder] = useState<CarpenterOrder | null>(null);

  const [payOrderTarget, setPayOrderTarget] = useState<CarpenterOrder | null>(null);
  const [payOrderAmt, setPayOrderAmt] = useState('');
  const [payMethod, setPayMethod] = useState<CarpenterPaymentMethod>('Cash');
  const [payType, setPayType] = useState<CarpenterPaymentType>('Balance');
  const [payRefNo, setPayRefNo] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [payAllowCredit, setPayAllowCredit] = useState(false);
  const [payIdemKey, setPayIdemKey] = useState('');
  const [payError, setPayError] = useState('');

  // Print modals
  const [billOrder, setBillOrder] = useState<CarpenterOrder | null>(null);
  const [receiptModalTarget, setReceiptModalTarget] = useState<CarpenterPaymentRecord | null>(null);
  const [khataModalTarget, setKhataModalTarget] = useState<{ id?: string; name: string; phone?: string } | null>(null);
  const [supplierStatementId, setSupplierStatementId] = useState<string | null>(null);
  const [qrJob, setQrJob] = useState<CarpenterJobCard | null>(null);

  // Selected inline khata customer
  const [selectedKhataCustomer, setSelectedKhataCustomer] = useState<{ id?: string; name: string; phone?: string }>(() => {
    const first =
      db.customers.find((c) => c.businessUnitId === 'unit-carp') || db.carpenterOrders[0];
    return first
      ? {
          id: 'id' in first && 'customerCode' in first ? first.id : (first as CarpenterOrder).customerId,
          name: 'name' in first ? first.name : first.customerName,
          phone: 'phone' in first ? first.phone : first.customerPhone,
        }
      : { name: 'Al-Noor Interior Studio', phone: '+92-300-4455667' };
  });

  // Filters
  const [orderSearch, setOrderSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [reportMonth, setReportMonth] = useState<string>('2026-11');

  // New Order Form State + Inline Customer Creation State
  const [orderIdemKey, setOrderIdemKey] = useState('');
  const [orderError, setOrderError] = useState('');
  const [selectedExistingCustId, setSelectedExistingCustId] = useState('');
  const [showInlineCustBox, setShowInlineCustBox] = useState(false);
  const [inlineCustName, setInlineCustName] = useState('');
  const [inlineCustPhone, setInlineCustPhone] = useState('');
  const [inlineCustAddress, setInlineCustAddress] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [siteAddress, setSiteAddress] = useState('');

  const [orderDate, setOrderDate] = useState(TODAY_ISO);
  const [deliveryDate, setDeliveryDate] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [workType, setWorkType] = useState<string>('2D CNC Cutting');
  const [material, setMaterial] = useState('MDF');
  const [measurementUnit, setMeasurementUnit] = useState<MeasurementUnit>('in');
  const [widthInput, setWidthInput] = useState('48');
  const [heightInput, setHeightInput] = useState('96');
  const [thicknessMm, setThicknessMm] = useState('18');
  const [quantity, setQuantity] = useState('2');
  const [pricingMode, setPricingMode] = useState<'Per Sq.ft' | 'Per Piece'>('Per Sq.ft');
  const [ratePerUnit, setRatePerUnit] = useState('1500');
  const [additionalCharges, setAdditionalCharges] = useState('0');
  const [discount, setDiscount] = useState('0');
  const [usePriceOverride, setUsePriceOverride] = useState(false);
  const [priceOverrideAmount, setPriceOverrideAmount] = useState('');
  const [priceAdjustmentReason, setPriceAdjustmentReason] = useState('');
  const [advancePaid, setAdvancePaid] = useState('15000');
  const [orderAdvMethod, setOrderAdvMethod] = useState<CarpenterPaymentMethod>('Cash');
  const [orderAdvRefNo, setOrderAdvRefNo] = useState('');
  const [orderAllowCredit, setOrderAllowCredit] = useState(false);
  const [initialStatus, setInitialStatus] = useState<CarpenterOrderStatus>('New Order');

  // Edit Order modal state
  const [editingOrder, setEditingOrder] = useState<CarpenterOrder | null>(null);
  const [editError, setEditError] = useState('');
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editCustomerPhone, setEditCustomerPhone] = useState('');
  const [editSiteAddress, setEditSiteAddress] = useState('');
  const [editWorkType, setEditWorkType] = useState('');
  const [editMaterial, setEditMaterial] = useState('MDF');
  const [editUnit, setEditUnit] = useState<MeasurementUnit>('in');
  const [editWidth, setEditWidth] = useState('48');
  const [editHeight, setEditHeight] = useState('96');
  const [editThickness, setEditThickness] = useState('18');
  const [editQty, setEditQty] = useState('1');
  const [editPricingMode, setEditPricingMode] = useState<'Per Sq.ft' | 'Per Piece'>('Per Sq.ft');
  const [editRate, setEditRate] = useState('1500');
  const [editCharges, setEditCharges] = useState('0');
  const [editDiscount, setEditDiscount] = useState('0');
  const [editDeliveryDate, setEditDeliveryDate] = useState('');

  const [psType, setPsType] = useState<PartnerShareEntry['type']>('Partner Drawing');
  const [psPartner, setPsPartner] = useState<PartnerShareEntry['partnerName']>('Tariq Mahmood (50% Partner)');
  const [psAmount, setPsAmount] = useState('50000');
  const [psNotes, setPsNotes] = useState('');

  const [busy, setBusy] = useState(false);

  const canCreate = ['owner', 'manager', 'supervisor'].includes(role);
  const canEdit = ['owner', 'manager', 'supervisor', 'accountant'].includes(role);
  const canOverridePrice = role === 'owner' || role === 'manager';
  const canManageStock = ['owner', 'manager', 'supervisor', 'storekeeper'].includes(role);
  const canVerifyPartner = ['owner', 'partner'].includes(role);

  const autoOrderPreviewNo = `QACNC-${(orderDate || TODAY_ISO).slice(0, 4)}-${String(
    db.carpenterOrders.length + 1
  ).padStart(4, '0')}`;

  // Merge standard work types + active Settings categories under Carpenter Design
  const workTypeOptions = useMemo(() => {
    const activeCats = (db.settings.categories || [])
      .filter((c) => c.scope === 'Carpenter Design' && c.active !== false)
      .map((c) => c.name);
    return Array.from(new Set([...CNC_WORK_TYPES, ...activeCats]));
  }, [db.settings.categories]);

  const workTypeLabel = (wt: string) => {
    if (wt === 'MDF Jali Design') return 'MDF Jali Cutting';
    if (wt === 'Door Design') return 'Door Making';
    return wt;
  };

  const carpCustomers = useMemo(
    () => (db.customers || []).filter((c) => c.businessUnitId === 'unit-carp'),
    [db.customers]
  );

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return db.carpenterOrders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.orderNo.toLowerCase().includes(q) ||
        (o.invoiceNo || '').toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        (o.workType || '').toLowerCase().includes(q) ||
        o.designName.toLowerCase().includes(q)
      );
    });
  }, [db.carpenterOrders, orderSearch, statusFilter]);

  const liveEstimate = useMemo(() => {
    return calculateCarpenterOrderPrice({
      widthIn: Number(widthInput) || 36,
      heightIn: Number(heightInput) || 84,
      measurementUnit,
      ratePerSqFt: Number(ratePerUnit) || 1500,
      ratePerUnit: Number(ratePerUnit) || 1500,
      pricingMode,
      quantity: Number(quantity) || 1,
      additionalCharges: Number(additionalCharges) || 0,
      discount: Number(discount) || 0,
      priceOverrideAmount:
        usePriceOverride && priceOverrideAmount !== '' ? Number(priceOverrideAmount) : undefined,
    });
  }, [
    widthInput,
    heightInput,
    measurementUnit,
    quantity,
    pricingMode,
    ratePerUnit,
    additionalCharges,
    discount,
    usePriceOverride,
    priceOverrideAmount,
  ]);

  const editEstimate = useMemo(() => {
    return calculateCarpenterOrderPrice({
      widthIn: Number(editWidth) || 36,
      heightIn: Number(editHeight) || 84,
      measurementUnit: editUnit,
      ratePerSqFt: Number(editRate) || 1500,
      ratePerUnit: Number(editRate) || 1500,
      pricingMode: editPricingMode,
      quantity: Number(editQty) || 1,
      additionalCharges: Number(editCharges) || 0,
      discount: Number(editDiscount) || 0,
    });
  }, [editWidth, editHeight, editUnit, editQty, editPricingMode, editRate, editCharges, editDiscount]);

  const monthlyReport = useMemo(
    () =>
      computeCarpenterMonthlyReport(
        db,
        reportMonth,
        db.carpenterPayments?.[0]?.date || db.carpenterOrders?.[0]?.orderDate || TODAY_ISO
      ),
    [db, reportMonth]
  );

  const allTimeReport = useMemo(
    () =>
      computeCarpenterMonthlyReport(
        db,
        'all',
        db.carpenterPayments?.[0]?.date || db.carpenterOrders?.[0]?.orderDate || TODAY_ISO
      ),
    [db]
  );

  const partnerSummary = useMemo(
    () =>
      computeCarpenterPartnershipSummary({
        orders: db.carpenterOrders,
        expenses: db.expenses,
        partnerEntries: db.partnerShares,
        carpenterUnitId: 'unit-carp',
      }),
    [db.carpenterOrders, db.expenses, db.partnerShares]
  );

  const machineLogs = useMemo(() => db.cncMachineLogs || [], [db.cncMachineLogs]);

  const handleOpenNewOrder = () => {
    setOrderIdemKey(`ord-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
    setOrderError('');
    setShowInlineCustBox(false);
    setUsePriceOverride(false);
    setPriceOverrideAmount('');
    setPriceAdjustmentReason('');
    setOrderAllowCredit(false);
    setShowOrderModal(true);
  };

  const openEditOrder = (o: CarpenterOrder) => {
    setEditingOrder(o);
    setEditError('');
    setEditCustomerName(o.customerName);
    setEditCustomerPhone(o.customerPhone);
    setEditSiteAddress(o.siteAddress);
    setEditWorkType(o.workType || o.designName || '2D CNC Cutting');
    setEditMaterial(o.material || 'MDF');
    setEditUnit(o.measurementUnit || 'in');
    setEditWidth(String(o.widthInput ?? o.widthIn));
    setEditHeight(String(o.heightInput ?? o.heightIn));
    setEditThickness(String(o.thicknessMm || 18));
    setEditQty(String(o.quantity));
    setEditPricingMode(o.pricingMode || 'Per Sq.ft');
    setEditRate(String(o.ratePerUnit || 1500));
    setEditCharges(String(o.additionalCharges || 0));
    setEditDiscount(String(o.discount || 0));
    setEditDeliveryDate(o.deliveryDate);
  };

  const handleSubmitEditOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    setEditError('');
    setBusy(true);
    try {
      await onUpdateOrder(editingOrder.id, {
        customerName: editCustomerName.trim(),
        customerPhone: editCustomerPhone.trim(),
        siteAddress: editSiteAddress.trim(),
        workType: editWorkType as CarpenterWorkType,
        material: editMaterial,
        measurementUnit: editUnit,
        widthInput: Number(editWidth) || 36,
        heightInput: Number(editHeight) || 84,
        thicknessMm: Number(editThickness) || 18,
        quantity: Number(editQty) || 1,
        pricingMode: editPricingMode,
        ratePerUnit: Number(editRate) || 1500,
        additionalCharges: Number(editCharges) || 0,
        discount: Number(editDiscount) || 0,
        deliveryDate: editDeliveryDate,
      });
      setEditingOrder(null);
    } catch (err) {
      setEditError((err as Error).message || 'Could not update order.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOrder = async (o: CarpenterOrder) => {
    const ok = window.confirm(
      `Delete order ${o.orderNo} for ${o.customerName}? Its payments (PKR ${o.advancePaid.toLocaleString()}) will be reversed and linked job card removed. This cannot be undone.`
    );
    if (!ok) return;
    await onDeleteOrder(o.id);
  };

  const handleSelectExistingCustomer = (custId: string) => {
    setSelectedExistingCustId(custId);
    const found = carpCustomers.find((c) => c.id === custId);
    if (found) {
      setCustomerName(found.name);
      setCustomerPhone(found.phone);
      setSiteAddress(found.address);
    }
  };

  const handleCreateInlineCustomer = async () => {
    if (!inlineCustName.trim() || !inlineCustPhone.trim()) {
      setOrderError('Customer name and mobile phone are required.');
      return;
    }
    setOrderError('');
    setBusy(true);
    try {
      const created = await onAddCustomer({
        businessUnitId: 'unit-carp',
        name: inlineCustName.trim(),
        phone: inlineCustPhone.trim(),
        address: inlineCustAddress.trim() || 'Lahore',
        notes: 'Added inline during order entry',
      });
      if (created && typeof created === 'object' && 'id' in created) {
        setSelectedExistingCustId(created.id);
        setCustomerName(created.name);
        setCustomerPhone(created.phone);
        setSiteAddress(created.address);
      } else {
        setCustomerName(inlineCustName.trim());
        setCustomerPhone(inlineCustPhone.trim());
        setSiteAddress(inlineCustAddress.trim() || 'Lahore');
      }
      setInlineCustName('');
      setInlineCustPhone('');
      setInlineCustAddress('');
      setShowInlineCustBox(false);
    } catch (err) {
      setOrderError((err as Error).message || 'Could not register inline customer.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderError('');
    setBusy(true);
    try {
      await onCreateOrder({
        customerId: selectedExistingCustId || undefined,
        customerName,
        customerPhone,
        siteAddress,
        orderDate,
        workType: workType as CarpenterWorkType,
        designName: workType,
        material,
        measurementUnit,
        widthInput: Number(widthInput) || 36,
        heightInput: Number(heightInput) || 84,
        widthIn: liveEstimate.widthInches,
        heightIn: liveEstimate.heightInches,
        thicknessMm: Number(thicknessMm) || 16,
        quantity: Number(quantity) || 1,
        pricingMode,
        ratePerUnit: Number(ratePerUnit) || 1800,
        additionalCharges: Number(additionalCharges) || 0,
        discount: Number(discount) || 0,
        priceOverrideAmount:
          usePriceOverride && priceOverrideAmount !== '' ? Number(priceOverrideAmount) : undefined,
        priceAdjustmentReason:
          usePriceOverride && priceAdjustmentReason.trim() ? priceAdjustmentReason.trim() : undefined,
        advancePaid: Number(advancePaid) || 0,
        paymentMethod: orderAdvMethod,
        paymentReferenceNo: orderAdvRefNo.trim() || undefined,
        allowCreditCarryForward: orderAllowCredit,
        idempotencyKey: orderIdemKey,
        deliveryDate,
        status: initialStatus,
      });
      setShowOrderModal(false);
      setCustomerName('');
      setCustomerPhone('');
      setSiteAddress('');
      setOrderAdvRefNo('');
    } catch (err) {
      setOrderError((err as Error).message || 'Could not create order.');
    } finally {
      setBusy(false);
    }
  };

  const isOrderOverpay = (Number(advancePaid) || 0) > liveEstimate.netAmount;
  const isPayModalOverpay =
    payOrderTarget &&
    payType !== 'Refund' &&
    (Number(payOrderAmt) || 0) > Math.max(0, payOrderTarget.totalAmount - payOrderTarget.advancePaid);

  return (
    <div className="space-y-5">
      {/* Top Navigation Bar */}
      <div className="crystal-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="inline-flex flex-wrap items-center rounded-xl bg-[#F1F5F9] dark:bg-[#0B1226] border border-[#E2E8F0] dark:border-white/10 p-1 gap-1">
          {(
            [
              ['orders', `Orders & Billing (${db.carpenterOrders.length})`],
              ['khata', `Customer Khata (${carpCustomers.length})`],
              ['machines', `Live CNC Timer & Logs (${machineLogs.length})`],
              ['inventory', 'MDF Stock & Suppliers'],
              ['finance', 'Finance & Analytics'],
              ['monthly', 'Monthly Report'],
              ['partnership', '50/50 JV'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap shrink-0 transition-all ${
                tab === key
                  ? 'crystal-btn bg-[#4F46E5] text-white shadow-xs'
                  : 'text-[#0F172A] dark:text-slate-200 hover:bg-white dark:hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={handleOpenNewOrder}
            className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap shadow-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            New CNC Order
          </button>
        )}
      </div>

      {/* TAB 1: ORDERS & BILLING */}
      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="crystal-card crystal-hover rounded-xl p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">Total Orders</p>
              <p className="mt-1 text-lg font-bold font-mono text-slate-900 dark:text-white">
                {db.carpenterOrders.length}
              </p>
            </div>
            <div className="crystal-card crystal-hover rounded-xl p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">Total Billed (کل بل)</p>
              <p className="mt-1 text-lg font-bold font-mono text-slate-900 dark:text-white">
                {formatPKR(allTimeReport.totalBilled)}
              </p>
            </div>
            <div className="crystal-card crystal-hover rounded-xl p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">Collected (وصول شدہ)</p>
              <p className="mt-1 text-lg font-bold font-mono text-[#047857] dark:text-emerald-400">
                {formatPKR(db.carpenterOrders.reduce((s, o) => s + o.advancePaid, 0))}
              </p>
            </div>
            <div className="crystal-card crystal-hover rounded-xl p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">Remaining (بقایا رقم)</p>
              <p className="mt-1 text-lg font-bold font-mono text-amber-700 dark:text-amber-400">
                {formatPKR(allTimeReport.totalRemainingBalance)}
              </p>
            </div>
          </div>

          <div className="crystal-card rounded-xl p-3 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search order #, invoice #, customer, phone, work type..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
            <select
              aria-label="Filter orders by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-bold"
            >
              <option value="all">All Order Statuses</option>
              {CNC_ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="crystal-card overflow-x-auto rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="crystal-card-header text-slate-800 dark:text-slate-100 font-bold">
                <tr>
                  <th className="px-3 py-3 font-bold">Order / Invoice &amp; Customer</th>
                  <th className="px-3 py-3 font-bold">Work Type &amp; Material</th>
                  <th className="px-3 py-3 font-bold">Size &amp; Qty</th>
                  <th className="px-3 py-3 font-bold text-right whitespace-nowrap">Bill / Paid / Due</th>
                  <th className="px-3 py-3 font-bold">Production &amp; Pay Status</th>
                  <th className="px-3 py-3 font-bold text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
                {filteredOrders.map((o) => {
                  const due = Math.max(0, o.totalAmount - o.advancePaid);
                  const payStat = o.paymentStatus || computeOrderPaymentStatus(o.totalAmount, o.advancePaid);
                  const statusOptions = CNC_ORDER_STATUSES.includes(o.status)
                    ? CNC_ORDER_STATUSES
                    : [o.status, ...CNC_ORDER_STATUSES];
                  const dispW = o.widthInput ?? o.widthIn;
                  const dispH = o.heightInput ?? o.heightIn;
                  const uLabel = o.measurementUnit || 'in';

                  return (
                    <tr key={o.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="px-3 py-3">
                        <span className="font-mono font-bold text-[#4F46E5] dark:text-blue-400">
                          {o.orderNo}
                        </span>
                        {o.invoiceNo && (
                          <span className="ml-1.5 text-[10px] font-mono text-slate-500">
                            {o.invoiceNo}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedKhataCustomer({
                              id: o.customerId,
                              name: o.customerName,
                              phone: o.customerPhone,
                            });
                            setTab('khata');
                          }}
                          className="block font-bold text-slate-900 dark:text-white hover:underline text-left"
                        >
                          {o.customerName}
                        </button>
                        <span className="block text-[11px] text-slate-500">
                          {o.customerPhone} · Due {formatDateLocalized(o.deliveryDate, hijri)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-slate-700 dark:text-slate-300">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {workTypeLabel(o.workType || 'Custom CNC')}
                        </span>
                        <span className="block text-[11px]">{o.material}</span>
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {dispW} × {dispH} {uLabel}
                        {o.thicknessMm ? ` × ${o.thicknessMm}mm` : ''}
                        <span className="block text-[11px] text-slate-500">
                          Qty {o.quantity} · {o.pricingMode || 'Per Sq.ft'}
                        </span>
                        <span className="block text-[11px] text-[#4F46E5] dark:text-sky-400">
                          CNC Hours: {o.machineHoursSpent || 0}h
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {formatPKR(o.totalAmount)}
                        </span>
                        <span className="block text-[11px] text-[#047857] dark:text-emerald-400">
                          Paid: {formatPKR(o.advancePaid)}
                        </span>
                        <span
                          className={`block text-[11px] font-bold ${
                            due > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-[#047857]'
                          }`}
                        >
                          Due: {formatPKR(due)}
                        </span>
                      </td>
                      <td className="px-3 py-3 space-y-1">
                        <select
                          aria-label={`Order status for ${o.orderNo}`}
                          value={o.status}
                          disabled={!canEdit}
                          onChange={(e) =>
                            onUpdateOrder(o.id, { status: e.target.value as CarpenterOrder['status'] })
                          }
                          className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-bold"
                        >
                          {statusOptions.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-1.5 text-[10px] font-bold">
                          <span
                            className={
                              payStat === 'Paid' || payStat === 'Overpaid'
                                ? 'text-[#047857]'
                                : payStat === 'Partial'
                                  ? 'text-amber-700'
                                  : 'text-red-600'
                            }
                          >
                            Payment: {payStat}
                          </span>
                          <button
                            type="button"
                            onClick={() => setHistoryOrder(o)}
                            className="inline-flex items-center gap-0.5 text-[#4F46E5] dark:text-[#A5B4FC] hover:underline"
                          >
                            <History className="h-3 w-3" />
                            Log
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap space-x-1.5">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditOrder(o)}
                            className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900 px-2.5 py-1 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-3 w-3" />
                            Edit
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayOrderTarget(o);
                              setPayOrderAmt(String(due > 0 ? due : 0));
                              setPayMethod('Cash');
                              setPayType(due > 0 ? 'Balance' : 'Advance');
                              setPayRefNo('');
                              setPayNotes('');
                              setPayAllowCredit(false);
                              setPayError('');
                              setPayIdemKey(`pay-${o.id}-${Date.now()}`);
                            }}
                            className="crystal-btn inline-flex items-center gap-1 rounded-md bg-[#047857] px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            <Receipt className="h-3 w-3" />
                            {due > 0 ? 'Collect' : 'Pay/Adjust'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setBillOrder(o)}
                          className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900 px-2.5 py-1 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Printer className="h-3 w-3 text-[#4F46E5] dark:text-[#A5B4FC]" />
                          Bill
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleDeleteOrder(o)}
                            className="crystal-btn inline-flex items-center gap-1 rounded-md border border-red-200 dark:border-red-900 bg-white/80 dark:bg-slate-900 px-2.5 py-1 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {db.carpenterJobCards.map((job) => (
              <div key={job.id} className="crystal-card crystal-hover rounded-xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-mono text-slate-500">{job.jobNo}</p>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      {job.customerName}
                    </h4>
                    <p className="text-xs font-normal text-slate-500 mt-0.5">{job.machineAssigned}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQrJob(job)}
                    className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    QR Tag
                  </button>
                </div>
                <div className="flex items-center justify-between text-xs font-mono text-slate-600 dark:text-slate-400">
                  <span>Sheet Yield: {job.sheetUtilizationPct}%</span>
                  <span>Offcut Saved: {job.offcutSavedSqFt} sq.ft</span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-xs text-slate-500">Workstation Stage</span>
                  <select
                    aria-label={`Stage for ${job.jobNo}`}
                    value={job.stage}
                    disabled={!canEdit}
                    onChange={(e) => onUpdateJobStage(job.id, e.target.value as CarpenterStage)}
                    className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-bold"
                  >
                    {CARP_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: CUSTOMER KHATA */}
      {tab === 'khata' && (
        <CarpenterCustomerKhataPanel
          db={db}
          hijri={hijri}
          canCreate={canCreate}
          canEdit={canEdit}
          selectedCustomer={selectedKhataCustomer}
          onSelectCustomer={setSelectedKhataCustomer}
          onAddCustomer={async (payload) => {
            await onAddCustomer({
              businessUnitId: 'unit-carp',
              name: payload.name,
              phone: payload.phone,
              address: payload.address,
              notes: payload.notes || '',
            });
          }}
          onUpdateCustomer={onUpdateCustomer}
          onDeleteCustomer={onDeleteCustomer}
          onOpenPrintKhata={(c) => setKhataModalTarget(c)}
          onOpenPaymentReceipt={(p) => setReceiptModalTarget(p)}
        />
      )}

      {/* TAB 3: LIVE CNC MACHINE TIMER & LOGS */}
      {tab === 'machines' && (
        <CarpenterMachineTimerPanel
          db={db}
          hijri={hijri}
          role={role}
          canCreate={canCreate}
          canEdit={canEdit}
          defaultOperator={currentUserName}
          onStartSession={onStartSession}
          onPauseSession={onPauseSession}
          onResumeSession={onResumeSession}
          onStopSession={onStopSession}
          onUpdateMachine={onUpdateMachine}
          onCreateMachineLog={onCreateMachineLog}
        />
      )}

      {/* TAB 4: MDF STOCK MOVEMENTS & CNC SUPPLIERS */}
      {tab === 'inventory' && (
        <CarpenterInventorySuppliersPanel
          db={db}
          hijri={hijri}
          role={role}
          canManage={canManageStock}
          onAddRawMaterial={onAddRawMaterial}
          onRecordStockMovement={onRecordStockMovement}
          onAddSupplier={onAddSupplier}
          onRecordSupplierBill={onRecordSupplierBill}
          onRecordSupplierPayment={onRecordSupplierPayment}
          onOpenSupplierStatement={(sid) => setSupplierStatementId(sid)}
        />
      )}

      {/* TAB 5: FINANCE ANALYTICS, CHARTS & EXPENSE REVERSALS */}
      {tab === 'finance' && (
        <CarpenterFinanceAnalyticsPanel
          db={db}
          hijri={hijri}
          role={role}
          canCreate={canEdit}
          onCreateExpense={onCreateCarpenterExpense}
          onReverseExpense={onReverseCarpenterExpense}
          onOpenPaymentReceipt={(p) => setReceiptModalTarget(p)}
        />
      )}

      {/* TAB 6: MONTHLY REPORT */}
      {tab === 'monthly' && (
        <div className="space-y-4">
          <div className="crystal-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex items-center gap-3">
              <CalendarRange className="h-4 w-4 text-[#4F46E5] dark:text-[#A5B4FC]" />
              <label htmlFor="cnc-report-month" className="text-xs font-bold">
                Report Period (مہینہ منتخب کریں):
              </label>
              <select
                id="cnc-report-month"
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-bold"
              >
                <option value="2026-11">November 2026</option>
                <option value="2026-12">December 2026</option>
                <option value={TODAY_ISO.slice(0, 7)}>Current Month ({TODAY_ISO.slice(0, 7)})</option>
                <option value="all">All-Time Cumulative</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3.5 py-1.5 text-xs font-bold text-white"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Monthly Report
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="crystal-card rounded-xl p-4">
              <p className="text-xs font-bold text-slate-500">Orders Received</p>
              <p className="mt-1 text-xl font-bold font-mono">{monthlyReport.ordersReceived}</p>
            </div>
            <div className="crystal-card rounded-xl p-4">
              <p className="text-xs font-bold text-slate-500">Completed</p>
              <p className="mt-1 text-xl font-bold font-mono text-[#047857]">
                {monthlyReport.ordersCompleted}
              </p>
            </div>
            <div className="crystal-card rounded-xl p-4">
              <p className="text-xs font-bold text-slate-500">Pending</p>
              <p className="mt-1 text-xl font-bold font-mono text-amber-700 dark:text-amber-400">
                {monthlyReport.ordersPending}
              </p>
            </div>
            <div className="crystal-card rounded-xl p-4">
              <p className="text-xs font-bold text-slate-500">Order Billing</p>
              <p className="mt-1 text-xl font-bold font-mono">{formatPKR(monthlyReport.totalBilled)}</p>
            </div>
            <div className="crystal-card rounded-xl p-4">
              <p className="text-xs font-bold text-slate-500">Payments Received</p>
              <p className="mt-1 text-xl font-bold font-mono text-[#047857]">
                {formatPKR(monthlyReport.totalCollected)}
              </p>
            </div>
            <div className="crystal-card rounded-xl p-4">
              <p className="text-xs font-bold text-slate-500">Remaining Due</p>
              <p className="mt-1 text-xl font-bold font-mono text-amber-700 dark:text-amber-400">
                {formatPKR(monthlyReport.totalRemainingBalance)}
              </p>
            </div>
            <div className="crystal-card rounded-xl p-4">
              <p className="text-xs font-bold text-slate-500">Net Cash Flow</p>
              <p className="mt-1 text-xl font-bold font-mono text-[#4F46E5] dark:text-[#A5B4FC]">
                {formatPKR(monthlyReport.netCashFlow)}
              </p>
            </div>
            <div className="crystal-card rounded-xl p-4 border-2 border-[#047857]/40">
              <p className="text-xs font-bold text-slate-500">Net Profit (Accrual)</p>
              <p
                className={`mt-1 text-xl font-bold font-mono ${
                  monthlyReport.netProfit >= 0 ? 'text-[#047857]' : 'text-red-600'
                }`}
              >
                {formatPKR(monthlyReport.netProfit)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="crystal-card rounded-xl p-4">
              <h3 className="text-xs font-bold uppercase text-slate-700 dark:text-slate-200 mb-3">
                Shop Expense Breakdown (Net of Reversals)
              </h3>
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
                {Object.entries(monthlyReport.expenseByCategory).map(([cat, amt]) => (
                  <div key={cat} className="py-2 flex justify-between">
                    <span className="font-bold text-slate-800 dark:text-slate-200">{cat}</span>
                    <span className="font-mono font-bold">{formatPKR(amt)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="crystal-card rounded-xl p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase text-slate-700 dark:text-slate-200">
                Collections by Channel &amp; Machine Performance
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {CNC_PAYMENT_METHODS.map((m) => (
                  <div key={m} className="rounded-lg bg-slate-50 dark:bg-slate-900 p-2.5">
                    <span className="text-slate-500 font-bold">{m}</span>
                    <p className="font-mono font-bold mt-0.5">
                      {formatPKR(monthlyReport.incomeByMethod[m] || 0)}
                    </p>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-slate-50 dark:bg-slate-900 p-3">
                  <span className="text-slate-500">Hours Run</span>
                  <p className="font-mono font-bold text-base mt-0.5">
                    {monthlyReport.machineStats.totalRuntimeHours} hrs
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-900 p-3">
                  <span className="text-slate-500">Electricity Cost</span>
                  <p className="font-mono font-bold text-base mt-0.5">
                    {formatPKR(monthlyReport.machineStats.totalElectricityCost)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: 50/50 PARTNERSHIP */}
      {tab === 'partnership' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="crystal-card crystal-hover rounded-xl p-4">
              <p className="text-xs font-bold text-slate-500">Factory Revenue</p>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums">
                {formatPKR(partnerSummary.revenue)}
              </p>
            </div>
            <div className="crystal-card crystal-hover rounded-xl p-4">
              <p className="text-xs font-bold text-slate-500">Net Profit (After COGS &amp; OpEx)</p>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#047857] dark:text-emerald-400">
                {formatPKR(partnerSummary.netProfit)}
              </p>
            </div>
            <div className="crystal-card crystal-hover rounded-xl p-4">
              <p className="text-xs font-bold text-slate-500">Owner 50% Net Share</p>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums">
                {formatPKR(partnerSummary.ownerNetPayable)}
              </p>
            </div>
            <div className="crystal-card crystal-hover rounded-xl p-4">
              <p className="text-xs font-bold text-slate-500">Tariq Mahmood 50% Net Share</p>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums">
                {formatPKR(partnerSummary.partnerNetPayable)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              50/50 Partnership Settlement Statement
            </h3>
            {canEdit && (
              <button
                type="button"
                onClick={() => setShowPartnerModal(true)}
                className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3 py-1.5 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Partnership Entry
              </button>
            )}
          </div>

          <div className="crystal-card overflow-x-auto rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="crystal-card-header text-slate-800 dark:text-slate-100 font-bold">
                <tr>
                  <th className="px-4 py-3 font-bold">Date</th>
                  <th className="px-4 py-3 font-bold">Partner</th>
                  <th className="px-4 py-3 font-bold">Entry Type</th>
                  <th className="px-4 py-3 font-bold">Notes</th>
                  <th className="px-4 py-3 font-bold text-right">Amount</th>
                  <th className="px-4 py-3 font-bold text-right">Sign-Off</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
                {db.partnerShares.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-400">
                      {formatDateLocalized(entry.date, hijri)}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                      {entry.partnerName}
                    </td>
                    <td className="px-4 py-3">{entry.type}</td>
                    <td className="px-4 py-3">{entry.notes}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold">{formatPKR(entry.amount)}</td>
                    <td className="px-4 py-3 text-right">
                      {entry.verifiedByPartner ? (
                        <span className="inline-flex items-center gap-1 text-[#047857] font-bold">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verified
                        </span>
                      ) : canVerifyPartner ? (
                        <button
                          type="button"
                          onClick={() => onVerifyPartnerEntry(entry.id)}
                          className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-bold"
                        >
                          Verify
                        </button>
                      ) : (
                        <span className="text-slate-400">Pending</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: NEW CNC ORDER WITH INLINE CUSTOMER, MULTI-UNIT, OVERRIDE & DESIGN UPLOAD */}
      {showOrderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="crystal-card w-full max-w-2xl rounded-xl p-6 shadow-2xl my-6">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  New Q&amp;A CNC Work Order
                </h3>
                <p className="text-xs font-mono font-bold text-[#4F46E5] dark:text-sky-400">
                  Auto Order #: {autoOrderPreviewNo}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close order modal"
                onClick={() => setShowOrderModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {orderError && (
              <div className="mt-3 rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{orderError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitOrder} className="mt-4 space-y-3">
              {/* Customer selection + Inline Add Customer without wiping order state */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="crp-existing-cust" className="text-xs font-bold">
                    Customer Account
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowInlineCustBox((v) => !v)}
                    className="inline-flex items-center gap-1 rounded border border-[#4F46E5] px-2 py-1 text-[11px] font-bold text-[#4F46E5] dark:text-[#A5B4FC] hover:bg-blue-50 dark:hover:bg-slate-800"
                  >
                    <UserPlus className="h-3 w-3" />
                    {showInlineCustBox ? 'Hide Quick Form' : '+ Quick Register Customer'}
                  </button>
                </div>

                {showInlineCustBox ? (
                  <div className="rounded-lg bg-blue-50/60 dark:bg-slate-900/80 p-3 space-y-2 text-xs">
                    <p className="font-bold text-[#4F46E5] dark:text-[#A5B4FC]">
                      Register &amp; Link Customer Immediately (Preserves Order Inputs)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        placeholder="Customer Name *"
                        value={inlineCustName}
                        onChange={(e) => setInlineCustName(e.target.value)}
                        className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Mobile Number *"
                        value={inlineCustPhone}
                        onChange={(e) => setInlineCustPhone(e.target.value)}
                        className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Full Address"
                        value={inlineCustAddress}
                        onChange={(e) => setInlineCustAddress(e.target.value)}
                        className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleCreateInlineCustomer}
                      className="rounded-lg bg-[#047857] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Save &amp; Select Customer
                    </button>
                  </div>
                ) : (
                  <select
                    id="crp-existing-cust"
                    value={selectedExistingCustId}
                    onChange={(e) => handleSelectExistingCustomer(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-bold"
                  >
                    <option value="">-- Enter Customer Details Below --</option>
                    {carpCustomers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.customerCode ? `[${c.customerCode}] ` : ''}
                        {c.name} ({c.phone})
                      </option>
                    ))}
                  </select>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="crp-cust" className="block text-[11px] font-bold mb-1">
                      Customer Name *
                    </label>
                    <input
                      id="crp-cust"
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="crp-phone" className="block text-[11px] font-bold mb-1">
                      Mobile Number *
                    </label>
                    <input
                      id="crp-phone"
                      type="text"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="crp-addr" className="block text-[11px] font-bold mb-1">
                      Site / Delivery Address *
                    </label>
                    <input
                      id="crp-addr"
                      type="text"
                      required
                      value={siteAddress}
                      onChange={(e) => setSiteAddress(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label htmlFor="crp-worktype" className="block text-[11px] font-bold mb-1">
                    Work Type
                  </label>
                  <select
                    id="crp-worktype"
                    value={workType}
                    onChange={(e) => setWorkType(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-bold"
                  >
                    {workTypeOptions.map((wt) => (
                      <option key={wt} value={wt}>
                        {workTypeLabel(wt)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="crp-odate" className="block text-[11px] font-bold mb-1">
                    Order Date
                  </label>
                  <input
                    id="crp-odate"
                    type="date"
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="crp-ddate" className="block text-[11px] font-bold mb-1">
                    Delivery Date
                  </label>
                  <input
                    id="crp-ddate"
                    type="date"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label htmlFor="crp-mat" className="block text-[11px] font-bold mb-1">
                    Material
                  </label>
                  <select
                    id="crp-mat"
                    value={material}
                    onChange={(e) =>
                      setMaterial(e.target.value as 'MDF' | 'Solid Wood' | 'uPVC' | 'Aluminum')
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-bold"
                  >
                    <option value="MDF">MDF</option>
                    <option value="Solid Wood">Solid Wood</option>
                    <option value="uPVC">uPVC</option>
                    <option value="Aluminum">Aluminum</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="crp-status" className="block text-[11px] font-bold mb-1">
                    Initial Status
                  </label>
                  <select
                    id="crp-status"
                    value={initialStatus}
                    onChange={(e) => setInitialStatus(e.target.value as CarpenterOrderStatus)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-bold"
                  >
                    {CNC_ORDER_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Multi-Unit Dimensions */}
              <div className="grid grid-cols-5 gap-2">
                <div>
                  <label htmlFor="crp-unit" className="block text-[11px] font-bold mb-1">
                    Unit
                  </label>
                  <select
                    id="crp-unit"
                    value={measurementUnit}
                    onChange={(e) => setMeasurementUnit(e.target.value as MeasurementUnit)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-bold"
                  >
                    <option value="in">Inches (in)</option>
                    <option value="ft">Feet (ft)</option>
                    <option value="mm">mm</option>
                    <option value="cm">cm</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="crp-w" className="block text-[11px] font-bold mb-1">
                    Width ({measurementUnit})
                  </label>
                  <input
                    id="crp-w"
                    type="number"
                    step="0.1"
                    min={0.1}
                    value={widthInput}
                    onChange={(e) => setWidthInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="crp-h" className="block text-[11px] font-bold mb-1">
                    Height ({measurementUnit})
                  </label>
                  <input
                    id="crp-h"
                    type="number"
                    step="0.1"
                    min={0.1}
                    value={heightInput}
                    onChange={(e) => setHeightInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="crp-t" className="block text-[11px] font-bold mb-1">
                    Thick (mm)
                  </label>
                  <input
                    id="crp-t"
                    type="number"
                    min={1}
                    value={thicknessMm}
                    onChange={(e) => setThicknessMm(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="crp-q" className="block text-[11px] font-bold mb-1">
                    Qty
                  </label>
                  <input
                    id="crp-q"
                    type="number"
                    min={1}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Rate, Additional Charges, Discount */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label htmlFor="crp-pmode" className="block text-[11px] font-bold mb-1">
                    Rate Mode
                  </label>
                  <select
                    id="crp-pmode"
                    value={pricingMode}
                    onChange={(e) => setPricingMode(e.target.value as 'Per Sq.ft' | 'Per Piece')}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-bold"
                  >
                    <option value="Per Sq.ft">Per Sq.ft</option>
                    <option value="Per Piece">Per Piece</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="crp-rate" className="block text-[11px] font-bold mb-1">
                    Rate (PKR)
                  </label>
                  <input
                    id="crp-rate"
                    type="number"
                    min={1}
                    value={ratePerUnit}
                    onChange={(e) => setRatePerUnit(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="crp-charges" className="block text-[11px] font-bold mb-1">
                    Extra Charges
                  </label>
                  <input
                    id="crp-charges"
                    type="number"
                    min={0}
                    value={additionalCharges}
                    onChange={(e) => setAdditionalCharges(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="crp-disc" className="block text-[11px] font-bold mb-1">
                    Discount (PKR)
                  </label>
                  <input
                    id="crp-disc"
                    type="number"
                    min={0}
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Owner/Manager Authorized Price Override */}
              {canOverridePrice && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 space-y-2 text-xs">
                  <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={usePriceOverride}
                      onChange={(e) => setUsePriceOverride(e.target.checked)}
                    />
                    Manual Final Price Override (Owner/Manager Only)
                  </label>
                  {usePriceOverride && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="number"
                        min={0}
                        required
                        placeholder="Override Total Bill (PKR)"
                        value={priceOverrideAmount}
                        onChange={(e) => setPriceOverrideAmount(e.target.value)}
                        className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono"
                      />
                      <input
                        type="text"
                        required
                        minLength={3}
                        placeholder="Mandatory Reason for Price Override *"
                        value={priceAdjustmentReason}
                        onChange={(e) => setPriceAdjustmentReason(e.target.value)}
                        className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Advance Payment + Reference # */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label htmlFor="crp-adv" className="block text-[11px] font-bold mb-1">
                    Advance Paid (PKR)
                  </label>
                  <input
                    id="crp-adv"
                    type="number"
                    min={0}
                    value={advancePaid}
                    onChange={(e) => setAdvancePaid(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="crp-amethod" className="block text-[11px] font-bold mb-1">
                    Payment Channel
                  </label>
                  <select
                    id="crp-amethod"
                    value={orderAdvMethod}
                    onChange={(e) => setOrderAdvMethod(e.target.value as CarpenterPaymentMethod)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-bold"
                  >
                    {CNC_PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="crp-aref" className="block text-[11px] font-bold mb-1">
                    Slip / Ref # (Optional)
                  </label>
                  <input
                    id="crp-aref"
                    type="text"
                    placeholder="JazzCash/Bank Tx ID"
                    value={orderAdvRefNo}
                    onChange={(e) => setOrderAdvRefNo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              {isOrderOverpay && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2.5 text-xs">
                  <label className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={orderAllowCredit}
                      onChange={(e) => setOrderAllowCredit(e.target.checked)}
                    />
                    Advance exceeds total bill. Confirm excess ({formatPKR((Number(advancePaid) || 0) - liveEstimate.netAmount)}) as customer credit carry-forward.
                  </label>
                </div>
              )}

              <div className="rounded-lg bg-slate-50/80 dark:bg-slate-950 p-3 text-xs font-mono flex flex-wrap justify-between gap-2">
                <span>
                  Area: {liveEstimate.areaSqFt} sq.ft/pc ({liveEstimate.widthInches}&quot; × {liveEstimate.heightInches}&quot;)
                </span>
                <span className="font-bold text-slate-900 dark:text-white">
                  Net Bill: {formatPKR(liveEstimate.netAmount)}
                </span>
                <span className="font-bold text-[#047857] dark:text-emerald-400">
                  Balance Due: {formatPKR(Math.max(0, liveEstimate.netAmount - (Number(advancePaid) || 0)))}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowOrderModal(false)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white disabled:opacity-60"
                >
                  {busy ? 'Creating...' : 'Create Order & CNC Job'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT CNC ORDER (CUSTOMER, WORK, SIZE, PRICING) */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="crystal-card w-full max-w-2xl rounded-xl p-6 shadow-2xl my-6">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Edit Order {editingOrder.orderNo}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Update customer, work type, dimensions and pricing. Bill and profit are recalculated automatically.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close edit order modal"
                onClick={() => setEditingOrder(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {editError && (
              <div className="mt-3 rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitEditOrder} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label htmlFor="edit-cust" className="block text-[11px] font-bold mb-1">
                    Customer Name *
                  </label>
                  <input
                    id="edit-cust"
                    type="text"
                    required
                    value={editCustomerName}
                    onChange={(e) => setEditCustomerName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="edit-phone" className="block text-[11px] font-bold mb-1">
                    Mobile Number
                  </label>
                  <input
                    id="edit-phone"
                    type="text"
                    value={editCustomerPhone}
                    onChange={(e) => setEditCustomerPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="edit-addr" className="block text-[11px] font-bold mb-1">
                    Site Address
                  </label>
                  <input
                    id="edit-addr"
                    type="text"
                    value={editSiteAddress}
                    onChange={(e) => setEditSiteAddress(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label htmlFor="edit-wt" className="block text-[11px] font-bold mb-1">
                    Work Type
                  </label>
                  <select
                    id="edit-wt"
                    value={editWorkType}
                    onChange={(e) => setEditWorkType(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-bold"
                  >
                    {Array.from(new Set([editWorkType, ...workTypeOptions].filter(Boolean))).map((wt) => (
                      <option key={wt} value={wt}>
                        {workTypeLabel(wt)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="edit-mat" className="block text-[11px] font-bold mb-1">
                    Material
                  </label>
                  <select
                    id="edit-mat"
                    value={editMaterial}
                    onChange={(e) => setEditMaterial(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-bold"
                  >
                    <option value="MDF">MDF</option>
                    <option value="Solid Wood">Solid Wood</option>
                    <option value="uPVC">uPVC</option>
                    <option value="Aluminum">Aluminum</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="edit-unit" className="block text-[11px] font-bold mb-1">
                    Unit
                  </label>
                  <select
                    id="edit-unit"
                    value={editUnit}
                    onChange={(e) => setEditUnit(e.target.value as MeasurementUnit)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-bold"
                  >
                    <option value="in">Inches (in)</option>
                    <option value="ft">Feet (ft)</option>
                    <option value="mm">mm</option>
                    <option value="cm">cm</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="edit-ddate" className="block text-[11px] font-bold mb-1">
                    Delivery Date
                  </label>
                  <input
                    id="edit-ddate"
                    type="date"
                    value={editDeliveryDate}
                    onChange={(e) => setEditDeliveryDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div>
                  <label htmlFor="edit-w" className="block text-[11px] font-bold mb-1">
                    Width ({editUnit})
                  </label>
                  <input
                    id="edit-w"
                    type="number"
                    step="0.1"
                    min={0.1}
                    value={editWidth}
                    onChange={(e) => setEditWidth(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="edit-h" className="block text-[11px] font-bold mb-1">
                    Height ({editUnit})
                  </label>
                  <input
                    id="edit-h"
                    type="number"
                    step="0.1"
                    min={0.1}
                    value={editHeight}
                    onChange={(e) => setEditHeight(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="edit-thick" className="block text-[11px] font-bold mb-1">
                    Thick (mm)
                  </label>
                  <input
                    id="edit-thick"
                    type="number"
                    min={1}
                    value={editThickness}
                    onChange={(e) => setEditThickness(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="edit-qty" className="block text-[11px] font-bold mb-1">
                    Qty
                  </label>
                  <input
                    id="edit-qty"
                    type="number"
                    min={1}
                    value={editQty}
                    onChange={(e) => setEditQty(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="edit-pmode" className="block text-[11px] font-bold mb-1">
                    Rate Mode
                  </label>
                  <select
                    id="edit-pmode"
                    value={editPricingMode}
                    onChange={(e) => setEditPricingMode(e.target.value as 'Per Sq.ft' | 'Per Piece')}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-bold"
                  >
                    <option value="Per Sq.ft">Per Sq.ft</option>
                    <option value="Per Piece">Per Piece</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="edit-rate" className="block text-[11px] font-bold mb-1">
                    Rate (PKR)
                  </label>
                  <input
                    id="edit-rate"
                    type="number"
                    min={1}
                    value={editRate}
                    onChange={(e) => setEditRate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="edit-charges" className="block text-[11px] font-bold mb-1">
                    Extra Charges
                  </label>
                  <input
                    id="edit-charges"
                    type="number"
                    min={0}
                    value={editCharges}
                    onChange={(e) => setEditCharges(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="edit-disc" className="block text-[11px] font-bold mb-1">
                    Discount (PKR)
                  </label>
                  <input
                    id="edit-disc"
                    type="number"
                    min={0}
                    value={editDiscount}
                    onChange={(e) => setEditDiscount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="rounded-lg bg-slate-50/80 dark:bg-slate-950 p-3 text-xs font-mono flex flex-wrap justify-between gap-2">
                <span>
                  Area: {editEstimate.areaSqFt} sq.ft/pc ({editEstimate.widthInches}&quot; × {editEstimate.heightInches}&quot;)
                </span>
                <span className="font-bold text-slate-900 dark:text-white">
                  New Bill: {formatPKR(editEstimate.netAmount)}
                </span>
                <span className="font-bold text-[#047857] dark:text-emerald-400">
                  Paid: {formatPKR(editingOrder.advancePaid)}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingOrder(null)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white disabled:opacity-60"
                >
                  {busy ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: COLLECT / ADJUST ORDER PAYMENT */}
      {payOrderTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="crystal-card w-full max-w-sm rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Record Payment — {payOrderTarget.orderNo}
            </h3>
            <p className="text-xs font-normal text-slate-500 mt-0.5">
              {payOrderTarget.customerName} · Remaining Balance:{' '}
              {formatPKR(Math.max(0, payOrderTarget.totalAmount - payOrderTarget.advancePaid))}
            </p>
            {payError && (
              <p className="mt-2 text-xs font-bold text-red-600">{payError}</p>
            )}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPayError('');
                setBusy(true);
                try {
                  await onAddOrderPayment(payOrderTarget.id, {
                    amount: Number(payOrderAmt) || 0,
                    method: payMethod,
                    paymentType: payType,
                    referenceNo: payRefNo.trim() || undefined,
                    notes: payNotes.trim() || undefined,
                    allowCreditCarryForward: payAllowCredit,
                    idempotencyKey: payIdemKey,
                  });
                  setPayOrderTarget(null);
                } catch (err) {
                  setPayError((err as Error).message || 'Could not record payment.');
                } finally {
                  setBusy(false);
                }
              }}
              className="mt-4 space-y-3 text-xs"
            >
              <div>
                <label htmlFor="pay-amt" className="block font-bold mb-1">
                  Amount (PKR)
                </label>
                <input
                  id="pay-amt"
                  type="number"
                  min={1}
                  required
                  value={payOrderAmt}
                  onChange={(e) => setPayOrderAmt(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="pay-type" className="block font-bold mb-1">
                    Receipt Type
                  </label>
                  <select
                    id="pay-type"
                    value={payType}
                    onChange={(e) => setPayType(e.target.value as CarpenterPaymentType)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-bold"
                  >
                    <option value="Balance">Balance Recovery</option>
                    <option value="Partial">Partial Payment</option>
                    <option value="Full">Full Settlement</option>
                    <option value="Advance">Advance</option>
                    <option value="Credit Adjustment">Credit Adjustment</option>
                    <option value="Refund">Refund</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="pay-method" className="block font-bold mb-1">
                    Channel
                  </label>
                  <select
                    id="pay-method"
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as CarpenterPaymentMethod)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-bold"
                  >
                    {CNC_PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <input
                type="text"
                placeholder="Transaction / JazzCash / Easypaisa Ref # (optional)"
                value={payRefNo}
                onChange={(e) => setPayRefNo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Notes (optional)"
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              {isPayModalOverpay && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2">
                  <label className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={payAllowCredit}
                      onChange={(e) => setPayAllowCredit(e.target.checked)}
                    />
                    Confirm excess as customer credit carry-forward
                  </label>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayOrderTarget(null)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#047857] hover:bg-emerald-700 text-white font-bold"
                >
                  {busy ? 'Posting...' : 'Post Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ORDER STATUS HISTORY */}
      {historyOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Audit History — {historyOrder.orderNo}
              </h3>
              <button
                type="button"
                aria-label="Close history modal"
                onClick={() => setHistoryOrder(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2 text-xs max-h-72 overflow-y-auto">
              {(historyOrder.statusHistory || []).length === 0 ? (
                <p className="text-slate-500">Created with status {historyOrder.status}.</p>
              ) : (
                (historyOrder.statusHistory || []).map((ev, i) => (
                  <div key={i} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
                    <p className="font-bold text-slate-900 dark:text-white">
                      {ev.fromStatus} -&gt; {ev.toStatus}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {ev.changedAt.slice(0, 16).replace('T', ' ')} · By <span className="font-bold">{ev.changedBy}</span>
                    </p>
                    {ev.notes && <p className="text-[11px] text-slate-600 mt-0.5">{ev.notes}</p>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* QR TAG, PARTNER, CAD MODALS */}
      {qrJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white text-slate-900 p-6 shadow-2xl text-center">
            {(() => {
              const qr = buildQrMatrix(`${qrJob.jobNo}|${qrJob.customerName}|${qrJob.stage}`);
              return (
                <>
                  <p className="text-xs font-mono font-bold text-slate-500">Q&amp;A CNC JOB TAG</p>
                  <h3 className="text-base font-bold mt-1">{qrJob.jobNo}</h3>
                  <p className="text-xs font-normal text-slate-600 mb-4">
                    {qrJob.customerName}
                  </p>
                  <svg viewBox="0 0 21 21" className="h-32 w-32 mx-auto" aria-label="Job Card QR">
                    {qr.map((row, r) =>
                      row.map((on, c) =>
                        on ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0f172a" /> : null
                      )
                    )}
                  </svg>
                  <p className="mt-3 text-xs font-mono font-bold">Stage: {qrJob.stage}</p>
                  <div className="mt-5 flex justify-center gap-2 no-print">
                    <button
                      type="button"
                      onClick={() => setQrJob(null)}
                      className="crystal-btn px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="crystal-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-xs font-bold text-white"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print Tag
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {showPartnerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Add 50/50 Partnership Entry
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onCreatePartnerEntry({
                  type: psType,
                  partnerName: psPartner,
                  amount: Number(psAmount) || 0,
                  notes: psNotes,
                });
                setShowPartnerModal(false);
                setPsNotes('');
              }}
              className="mt-4 space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={psType}
                  onChange={(e) => setPsType(e.target.value as PartnerShareEntry['type'])}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                >
                  <option value="Partner Drawing">Partner Drawing</option>
                  <option value="Capital Injection">Capital Injection</option>
                  <option value="Profit Distribution">Profit Distribution</option>
                  <option value="Shared Expense">Shared Expense</option>
                </select>
                <select
                  value={psPartner}
                  onChange={(e) => setPsPartner(e.target.value as PartnerShareEntry['partnerName'])}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                >
                  <option value="Tariq Mahmood (50% Partner)">Tariq Mahmood (50% Partner)</option>
                  <option value="Owner (50%)">Owner (50%)</option>
                </select>
              </div>
              <input
                type="number"
                min={1}
                required
                placeholder="Amount (PKR)"
                value={psAmount}
                onChange={(e) => setPsAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
              />
              <input
                type="text"
                required
                placeholder="Description / Voucher Reference"
                value={psNotes}
                onChange={(e) => setPsNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPartnerModal(false)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button type="submit" className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white">
                  Post Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRINTABLE MODALS */}
      {billOrder && (
        <OrderBillModal
          db={db}
          order={billOrder}
          hijri={hijri}
          onClose={() => setBillOrder(null)}
          onPrintPaymentReceipt={(p) => {
            setBillOrder(null);
            setReceiptModalTarget(p);
          }}
        />
      )}

      {receiptModalTarget && (
        <PaymentReceiptModal
          db={db}
          payment={receiptModalTarget}
          hijri={hijri}
          onClose={() => setReceiptModalTarget(null)}
        />
      )}

      {khataModalTarget && (
        <CustomerKhataModal
          db={db}
          customerId={khataModalTarget.id}
          customerName={khataModalTarget.name}
          customerPhone={khataModalTarget.phone}
          hijri={hijri}
          onClose={() => setKhataModalTarget(null)}
        />
      )}

      {supplierStatementId && (
        <SupplierStatementModal
          db={db}
          supplierId={supplierStatementId}
          hijri={hijri}
          onClose={() => setSupplierStatementId(null)}
        />
      )}
    </div>
  );
};
