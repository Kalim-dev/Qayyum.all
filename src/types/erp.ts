export type UserRole =
  | 'owner'
  | 'manager'
  | 'agent'
  | 'accountant'
  | 'supervisor'
  | 'storekeeper'
  | 'partner'
  | 'client';

export type AppModule =
  | 'dashboard'
  | 'real_estate'
  | 'marketing'
  | 'bag_factory'
  | 'carpenter'
  | 'accounting'
  | 'hr'
  | 'reports'
  | 'settings'
  | 'cms'
  | 'admin';

export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'export';

export type BusinessUnitType = 'real_estate' | 'marketing' | 'bag_factory' | 'carpenter' | 'custom';

export interface BusinessUnit {
  id: string;
  code: string;
  name: string;
  nameUr: string;
  type: BusinessUnitType;
  ownershipPercent: number;
  partnerName?: string;
  health: 'nominal' | 'attention' | 'critical';
  healthReason: string;
  cashInHand: number;
  bankBalance: number;
  monthlyTarget: number;
  active: boolean;
  categoryLabel?: string;
  location?: string;
  phone?: string;
  notes?: string;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  businessUnitIds: string[]; // empty = all units
  active: boolean;
  passcodeHash?: string;
}

export interface WebAuthnCredentialRecord {
  id: string;
  userId: string;
  credentialId: string;
  publicKey: string; // base64url
  counter: number;
  transports?: string[];
  deviceName: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface SessionRecord {
  id: string;
  userId: string;
  userName: string;
  role: UserRole;
  authMethod: 'fingerprint' | 'passcode' | 'preview';
  deviceLabel: string;
  ipAddress: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt?: string;
  keepLoggedIn?: boolean;
  revoked: boolean;
}

export interface Society {
  id: string;
  businessUnitId: string;
  name: string;
  location: string;
  developer: string;
  nocStatus: 'Approved' | 'Under Process';
  commissionRatePct: number;
  blocks: string[];
  documents: { name: string; version: string; updatedAt: string }[];
}

export type PlotStatus = 'Available' | 'Hold' | 'Booked' | 'Sold' | 'Cancelled' | 'Transferred';

export interface PlotUnit {
  id: string;
  businessUnitId: string;
  societyId: string;
  block: string;
  unitNumber: string;
  itemType: 'Plot' | 'File' | 'Apartment' | 'Shop' | 'Commercial';
  sizeLabel: string; // e.g., "10 Marla"
  category: 'General' | 'Corner' | 'Park Facing' | 'Main Boulevard';
  price: number;
  status: PlotStatus;
  holdExpiresAt?: string;
}

export interface ClientProfile {
  id: string;
  businessUnitId: string;
  name: string;
  cnic: string;
  phone: string;
  nomineeName: string;
  nomineeRelation: string;
  address: string;
  assignedAgentId?: string;
}

export interface InstallmentItem {
  id: string;
  sequence: number;
  title: string;
  dueDate: string;
  amount: number;
  paidAmount: number;
  status: 'Paid' | 'Partial' | 'Pending' | 'Overdue';
  promiseToPayDate?: string;
  lastReminderAt?: string;
}

export interface Booking {
  id: string;
  bookingNo: string;
  businessUnitId: string;
  societyId: string;
  plotId: string;
  clientId: string;
  agentId: string;
  salePrice: number;
  discount: number;
  netPrice: number;
  downPayment: number;
  months: number;
  bookingDate: string;
  status: 'Active' | 'Pending Approval' | 'Transferred' | 'Cancelled' | 'Completed';
  installments: InstallmentItem[];
}

export interface PaymentReceipt {
  id: string;
  receiptNo: string;
  businessUnitId: string;
  bookingId: string;
  clientId: string;
  amount: number;
  method: 'Cash' | 'Cheque' | 'Bank Transfer' | 'Online';
  referenceNo: string;
  date: string;
  reconciled: boolean;
  notes?: string;
}

export interface CommissionEntry {
  id: string;
  businessUnitId: string;
  bookingId: string;
  agentId: string;
  agentName: string;
  receivableFromSociety: number;
  payableToAgent: number;
  status: 'Accrued' | 'Approved' | 'Paid';
  updatedAt: string;
}

export type LeadStage =
  | 'New'
  | 'Contacted'
  | 'Interested'
  | 'Site Visit'
  | 'Negotiation'
  | 'Booked'
  | 'Lost';

export interface Lead {
  id: string;
  businessUnitId: string;
  name: string;
  phone: string;
  source: 'Meta Ads' | 'Google Ads' | 'WhatsApp' | 'Walk-in' | 'Call' | 'Web Form';
  campaignId: string;
  interestedSociety: string;
  preferredSize: string;
  budget: number;
  assignedAgentId: string;
  assignedAgentName: string;
  stage: LeadStage;
  score: number;
  nextFollowUp: string;
  notes: string;
  lostReason?: string;
  createdAt: string;
}

export interface Campaign {
  id: string;
  businessUnitId: string;
  name: string;
  channel: 'Meta Ads' | 'Google Ads' | 'WhatsApp Broadcast' | 'Outdoor';
  budget: number;
  spend: number;
  leadsCount: number;
  bookingsCount: number;
  revenueGenerated: number;
  active: boolean;
}

export interface BagLayoutBlueprint {
  id: string;
  blueprintCode: string;
  customerName: string;
  customerPhone: string;
  bagType: 'Paper' | 'Non-Woven' | 'Plastic' | 'Cloth';
  widthIn: number;
  heightIn: number;
  gussetIn: number;
  gsm: number;
  baseColor: string;
  inkColor: string;
  handleType: 'D-Cut' | 'Loop' | 'Twisted Paper' | 'Die-Cut';
  printText: string;
  printPlacement: 'Center' | 'Top Crest' | 'Full Pattern';
  sidesPrinted: 'Single Side' | 'Double Side';
  plateNo: string;
  designNotes: string;
  version: string;
  usageCount: number;
  createdAt: string;
  lastUsedAt: string;
}

export interface BagOrder {
  id: string;
  orderNo: string;
  businessUnitId: string;
  customerName: string;
  customerPhone: string;
  bagType: 'Paper' | 'Non-Woven' | 'Plastic' | 'Cloth';
  sizeSpec: string;
  gsm: number;
  color: string;
  handleType: 'D-Cut' | 'Loop' | 'Twisted Paper' | 'Die-Cut';
  printingDesign: string;
  artworkStatus: 'Pending' | 'Sample Approved' | 'Revision';
  quantity: number;
  ratePerUnit: number;
  totalAmount: number;
  advancePaid: number;
  materialCost: number;
  laborOverheadCost: number;
  deliveryDate: string;
  status: 'Quoted' | 'In Production' | 'Ready' | 'Delivered';
  blueprintId?: string;
  blueprintCode?: string;
  isRepeatBlueprint?: boolean;
}

export type BagStage = 'Cutting' | 'Printing' | 'Stitching' | 'Handle Fitting' | 'Packing';

export interface BagJobCard {
  id: string;
  jobNo: string;
  businessUnitId: string;
  orderId: string;
  customerName: string;
  stage: BagStage;
  plannedQty: number;
  actualQty: number;
  wastageQty: number;
  shiftLeader: string;
  delayed: boolean;
  dueDate: string;
}

export interface RawMaterial {
  id: string;
  businessUnitId: string;
  sku: string;
  name: string;
  category?: 'MDF Sheet' | 'Wood' | 'Tool / Bit' | 'Consumable' | 'Fabric / Paper' | 'Other';
  materialSpecs?: {
    thicknessMm?: number;
    sheetSize?: string;
    boardType?: string;
    bitSize?: string;
  };
  unit: string;
  stockQty: number;
  reorderLevel: number;
  unitCost: number;
  supplierName: string;
  lastRestockedAt: string;
}

export interface PurchaseOrderRecord {
  id: string;
  poNo: string;
  businessUnitId: string;
  supplierId: string;
  supplierName: string;
  itemType: 'Raw Material' | 'Inventory';
  itemId: string;
  itemName: string;
  qty: number;
  unitCost: number;
  totalAmount: number;
  status: 'Ordered' | 'Received' | 'Cancelled';
  grnNo?: string;
  receivedAt?: string;
  createdAt: string;
}

export interface CarpenterDesign {
  id: string;
  designCode: string;
  businessUnitId: string;
  category: 'Door' | 'Window' | 'Frame' | 'Cabinet' | 'Custom';
  name: string;
  material: 'Solid Wood' | 'MDF' | 'Aluminum' | 'uPVC';
  finish: string;
  defaultWidthIn: number;
  defaultHeightIn: number;
  ratePerSqFt: number;
  cadFileName: string;
  cadFormat: 'DXF' | 'DWG' | 'SVG' | 'G-code';
  version: string;
}

export type CarpenterWorkType =
  | '2D CNC Cutting'
  | '3D CNC Carving'
  | 'MDF Jali Design'
  | 'Door Design'
  | 'Wall Panels';

export type CarpenterOrderStatus =
  | 'New Order'
  | 'Design Pending'
  | 'Design Completed'
  | 'Machine Processing'
  | 'Work Completed'
  | 'Delivered'
  | 'Payment Pending'
  | 'Survey'
  | 'Design Approved'
  | 'In Production'
  | 'Installing'
  | 'Completed';

export type MeasurementUnit = 'in' | 'ft' | 'mm' | 'cm';

export type CarpenterPaymentMethod =
  | 'Cash'
  | 'Bank'
  | 'JazzCash'
  | 'Easypaisa'
  | 'JazzCash / Easypaisa';

export type CarpenterPaymentType =
  | 'Advance'
  | 'Partial'
  | 'Balance'
  | 'Full'
  | 'Credit Adjustment'
  | 'Refund';

export interface CarpenterPaymentRecord {
  id: string;
  receiptNo: string;
  businessUnitId: string;
  orderId: string;
  orderNo: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  date: string;
  amount: number;
  method: CarpenterPaymentMethod;
  paymentType: CarpenterPaymentType;
  referenceNo?: string;
  receivedBy?: string;
  notes?: string;
  idempotencyKey?: string;
  isReversal?: boolean;
  reversedPaymentId?: string;
  createdAt?: string;
}

export interface OrderLineItem {
  id: string;
  description: string;
  workType?: CarpenterWorkType;
  material: string;
  unit: MeasurementUnit;
  width: number;
  height: number;
  thicknessMm?: number;
  quantity: number;
  pricingMode: 'Per Sq.ft' | 'Per Piece';
  ratePerUnit: number;
  lineTotal: number;
}

export interface OrderStatusHistoryItem {
  fromStatus: CarpenterOrderStatus | 'Created';
  toStatus: CarpenterOrderStatus;
  changedAt: string;
  changedBy: string;
  notes?: string;
}

export interface CarpenterOrder {
  id: string;
  orderNo: string;
  invoiceNo?: string;
  invoiceIssuedAt?: string;
  invoiceRevision?: number;
  businessUnitId: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  siteAddress: string;
  orderDate?: string;
  workType?: CarpenterWorkType;
  designId: string;
  designName: string;
  designDescription?: string;
  designAttachmentName?: string;
  designAttachmentDataUrl?: string;
  material: string;
  measurementUnit?: MeasurementUnit;
  widthInput?: number;
  heightInput?: number;
  widthIn: number;
  heightIn: number;
  thicknessMm?: number;
  quantity: number;
  pricingMode?: 'Per Sq.ft' | 'Per Piece';
  ratePerUnit?: number;
  lineItems?: OrderLineItem[];
  additionalCharges?: number;
  discount?: number;
  priceOverrideAmount?: number;
  priceAdjustmentReason?: string;
  totalAmount: number;
  advancePaid: number;
  paymentStatus?: 'Unpaid' | 'Partial' | 'Paid' | 'Overpaid';
  materialCost: number;
  machiningLaborCost: number;
  machineHoursSpent?: number;
  deliveryDate: string;
  actualDeliveryDate?: string;
  installationCrew: string;
  assignedOperator?: string;
  warrantyStatus: 'None' | 'Active 12m' | 'Service Claim';
  status: CarpenterOrderStatus;
  statusHistory?: OrderStatusHistoryItem[];
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type CarpenterStage =
  | 'Cutting'
  | 'CNC Machining'
  | 'Assembly'
  | 'Polishing'
  | 'Quality Check'
  | 'Packing'
  | 'Delivery';

export interface CarpenterJobCard {
  id: string;
  jobNo: string;
  businessUnitId: string;
  orderId: string;
  customerName: string;
  designCode: string;
  stage: CarpenterStage;
  sheetUtilizationPct: number;
  offcutSavedSqFt: number;
  machineAssigned: string;
  dueDate: string;
}

export interface CncMachine {
  id: string;
  businessUnitId: string;
  name: string;
  model: string;
  status: 'Running' | 'Idle' | 'Maintenance' | 'Downtime';
  currentJobNo: string;
  queueCount: number;
  runtimeHours: number;
  downtimeHours?: number;
  toolLifePct: number;
  toolChangesCount?: number;
  electricityCostTotal?: number;
  repairsCount?: number;
  nextMaintenanceDate: string;
  lastDowntimeReason?: string;
  integrationMode: 'Shared Folder DXF/G-Code' | 'OPC-UA Bridge' | 'Manual Operator';
}

export interface CncMachineLog {
  id: string;
  businessUnitId: string;
  machineId: string;
  machineName: string;
  date: string;
  orderId?: string;
  orderNo?: string;
  logType: 'Production Run' | 'Tool Bit Change' | 'Machine Repair' | 'Downtime';
  hoursRun: number;
  downtimeHours: number;
  electricityCost: number;
  toolBitType?: string;
  outputSqFt: number;
  notes: string;
  sessionId?: string;
  operator?: string;
}

export interface CncPauseEvent {
  pausedAt: string;
  resumedAt?: string;
  reason?: string;
}

export interface CncProductionSession {
  id: string;
  sessionNo: string;
  businessUnitId: string;
  machineId: string;
  machineName: string;
  orderId?: string;
  orderNo?: string;
  operator: string;
  productionDate: string;
  startTime: string;
  endTime?: string;
  status: 'Running' | 'Paused' | 'Completed';
  pauseEvents: CncPauseEvent[];
  downtimeMinutes: number;
  downtimeReason?: string;
  runningMinutes: number;
  outputQty: number;
  outputUnit: 'Sq.ft' | 'Pcs';
  electricityCost: number;
  toolBitReplacement?: string;
  repairCost?: number;
  notes?: string;
}

export interface PartnerShareEntry {
  id: string;
  businessUnitId: string;
  date: string;
  type: 'Capital Injection' | 'Partner Drawing' | 'Profit Distribution' | 'Shared Expense';
  partnerName: 'Owner (50%)' | 'Tariq Mahmood (50% Partner)';
  amount: number;
  notes: string;
  verifiedByPartner: boolean;
}

export interface AccountHead {
  id: string;
  code: string;
  name: string;
  type: 'Asset' | 'Liability' | 'Equity' | 'Revenue' | 'Expense';
  businessUnitId: string; // 'group' or unit id
  balance: number;
}

export interface JournalLine {
  accountId: string;
  accountName: string;
  debit: number;
  credit: number;
}

export interface JournalEntry {
  id: string;
  entryNo: string;
  businessUnitId: string;
  date: string;
  description: string;
  reference: string;
  isInterBusiness: boolean;
  reversedByEntryId?: string;
  lines: JournalLine[];
  createdBy: string;
}

export interface ExpenseRecord {
  id: string;
  expenseNo?: string;
  businessUnitId: string;
  date: string;
  category: string;
  vendor: string;
  paidTo?: string;
  supplierId?: string;
  orderId?: string;
  machineId?: string;
  receiptAttachmentName?: string;
  amount: number;
  paymentMode: CarpenterPaymentMethod;
  status: 'Pending' | 'Approved' | 'Rejected';
  notes: string;
  createdBy?: string;
  updatedBy?: string;
  isReversal?: boolean;
  reversedExpenseId?: string;
  reversedByExpenseId?: string;
}

export interface EmployeeRecord {
  id: string;
  businessUnitId: string;
  name: string;
  designation: string;
  role: UserRole;
  payType: 'Fixed Monthly' | 'Piece Rate' | 'Base + Commission';
  baseSalary: number;
  pieceOrCommissionEarned: number;
  advanceBalance: number;
  attendanceStatusToday: 'Present' | 'Late' | 'Leave' | 'Absent';
  checkInTime?: string;
}

export interface ApprovalRequest {
  id: string;
  businessUnitId: string;
  type: 'Discount' | 'Expense' | 'Purchase Order' | 'Commission Payout';
  title: string;
  requestedBy: string;
  amount: number;
  date: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  targetEntityId?: string;
  notes: string;
}

export interface TaskItem {
  id: string;
  businessUnitId: string;
  title: string;
  assignedTo: string;
  dueDate: string;
  priority: 'High' | 'Medium' | 'Low';
  completed: boolean;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  role: UserRole;
  module: string;
  action: string;
  details: string;
}

export interface SupplierRecord {
  id: string;
  businessUnitId: string;
  name: string;
  contactPerson: string;
  phone: string;
  category: string;
  paymentTerms: string;
  payableBalance: number;
  createdAt: string;
}

export interface InventoryItem {
  id: string;
  businessUnitId: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  stockQty: number;
  reorderLevel: number;
  unitCost: number;
  salePrice: number;
  updatedAt: string;
}

export interface IncomeRecord {
  id: string;
  businessUnitId: string;
  date: string;
  category: string;
  payer: string;
  amount: number;
  paymentMode: CarpenterPaymentMethod;
  referenceNo: string;
  notes: string;
}

export interface CustomerRecord {
  id: string;
  customerCode?: string;
  businessUnitId: string;
  name: string;
  phone: string;
  email: string;
  cnic: string;
  address: string;
  notes: string;
  creditBalance?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface CustomerLedgerRow {
  id: string;
  date: string;
  sortTime: string;
  refNo: string;
  type: 'Order Bill' | 'Payment' | 'Advance' | 'Adjustment' | 'Refund';
  description: string;
  method?: string;
  orderId?: string;
  paymentId?: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export type StockMovementType = 'Purchase' | 'Order Usage' | 'Return' | 'Wastage' | 'Adjustment';

export interface StockMovementRecord {
  id: string;
  movementNo: string;
  businessUnitId: string;
  itemKind: 'Raw Material' | 'Inventory';
  itemId: string;
  itemName: string;
  unit: string;
  movementType: StockMovementType;
  qtyDelta: number; // positive = in, negative = out
  previousQty: number;
  newQty: number;
  unitCost: number;
  totalValue: number;
  date: string;
  orderId?: string;
  orderNo?: string;
  supplierId?: string;
  supplierName?: string;
  billId?: string;
  reason?: string;
  authorizedOverride?: boolean;
  performedBy: string;
  createdAt: string;
}

export interface SupplierBillItem {
  id: string;
  itemKind?: 'Raw Material' | 'Inventory';
  itemId?: string;
  description: string;
  specs?: string;
  qty: number;
  unit: string;
  unitCost: number;
  lineTotal: number;
}

export interface SupplierBillRecord {
  id: string;
  billNo: string;
  businessUnitId: string;
  supplierId: string;
  supplierName: string;
  date: string;
  dueDate?: string;
  items: SupplierBillItem[];
  totalAmount: number;
  paidAmount: number;
  notes?: string;
  createdBy: string;
  createdAt: string;
}

export interface SupplierPaymentRecord {
  id: string;
  voucherNo: string;
  businessUnitId: string;
  supplierId: string;
  supplierName: string;
  billId?: string;
  date: string;
  amount: number;
  method: CarpenterPaymentMethod;
  referenceNo?: string;
  notes?: string;
  paidBy: string;
  createdAt: string;
}

export interface BackupSnapshotMeta {
  id: string;
  fileName: string;
  createdAt: string;
  createdBy: string;
  trigger: 'Manual' | 'Scheduled' | 'Pre-Restore';
  sizeBytes: number;
  checksumSha256: string;
  verified: boolean;
  counts: {
    customers: number;
    orders: number;
    payments: number;
    expenses: number;
    stockMovements: number;
  };
}

export type CategoryScope = 'Expense' | 'Income' | 'Bag Product' | 'Carpenter Design' | 'Inventory';

export interface CategoryItem {
  id: string;
  scope: CategoryScope;
  name: string;
  active?: boolean;
}

export interface GroupSettings {
  brandName: string;
  brandTagline: string;
  logoDataUrl?: string;
  primaryAccent: 'emerald' | 'slate' | 'blue' | 'amber';
  currencyLabel: string;
  taxRatePct: number;
  approvalThresholdPkr: number;
  defaultLanguage: 'en' | 'ur';
  defaultHijriCalendar: boolean;
  invoiceFooterNote: string;
  allowOverlappingCncSessions?: boolean;
  categories: CategoryItem[];
}

export interface CmsDivisionCard {
  id: string;
  businessUnitId: string;
  numberLabel: string;
  title: string;
  subtitle: string;
  summary: string;
  highlights: string[];
  imageUrl: string;
  ctaLabel: string;
  visible: boolean;
}

export interface CmsShowcaseItem {
  id: string;
  division: 'Real Estate' | 'Property Marketing' | 'Bag Factory' | 'Carpenter CNC';
  title: string;
  specSummary: string;
  priceLabel: string;
  imageUrl: string;
  featured: boolean;
  visible: boolean;
}

export interface CmsMetric {
  id: string;
  value: string;
  label: string;
  detail: string;
}

export interface CmsTestimonial {
  id: string;
  quote: string;
  authorName: string;
  authorTitle: string;
  companyOrCity: string;
  visible: boolean;
}

export interface CmsContent {
  heroKicker: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryCtaLabel: string;
  heroSecondaryCtaLabel: string;
  heroImageUrl: string;
  aboutHeadline: string;
  aboutSummary: string;
  showDivisions: boolean;
  showShowcase: boolean;
  showTestimonials: boolean;
  showLiveInventoryStats: boolean;
  inquiriesEnabled: boolean;
  contactPhone: string;
  contactWhatsApp: string;
  contactEmail: string;
  officeAddress: string;
  businessHours: string;
  footerNote: string;
  metrics: CmsMetric[];
  divisions: CmsDivisionCard[];
  showcaseItems: CmsShowcaseItem[];
  testimonials: CmsTestimonial[];
}

export interface WebsiteInquiry {
  id: string;
  name: string;
  phone: string;
  email: string;
  division: 'Real Estate' | 'Property Marketing' | 'Bag Factory' | 'Carpenter CNC' | 'General Group';
  subject: string;
  message: string;
  status: 'New' | 'Contacted' | 'Converted';
  linkedLeadId?: string;
  createdAt: string;
}

export interface PublicSitePayload {
  brandName: string;
  brandTagline: string;
  logoDataUrl?: string;
  currencyLabel: string;
  cms: CmsContent;
  liveStats: {
    activeUnits: number;
    availablePlots: number;
    savedBlueprints: number;
    societiesCount: number;
  };
}

export interface GroupDatabase {
  version: number;
  settings: GroupSettings;
  cms: CmsContent;
  websiteInquiries: WebsiteInquiry[];
  ownerAuth: {
    claimed: boolean;
    passcodeHash: string | null;
    claimedAt: string | null;
  };
  businessUnits: BusinessUnit[];
  users: UserAccount[];
  webauthnCredentials: WebAuthnCredentialRecord[];
  sessions: SessionRecord[];
  societies: Society[];
  plots: PlotUnit[];
  clients: ClientProfile[];
  customers: CustomerRecord[];
  suppliers: SupplierRecord[];
  inventoryItems: InventoryItem[];
  bookings: Booking[];
  receipts: PaymentReceipt[];
  commissions: CommissionEntry[];
  leads: Lead[];
  campaigns: Campaign[];
  bagBlueprints: BagLayoutBlueprint[];
  bagOrders: BagOrder[];
  bagJobCards: BagJobCard[];
  rawMaterials: RawMaterial[];
  purchaseOrders: PurchaseOrderRecord[];
  carpenterDesigns: CarpenterDesign[];
  carpenterOrders: CarpenterOrder[];
  carpenterJobCards: CarpenterJobCard[];
  carpenterPayments?: CarpenterPaymentRecord[];
  cncMachines: CncMachine[];
  cncMachineLogs?: CncMachineLog[];
  cncProductionSessions?: CncProductionSession[];
  stockMovements?: StockMovementRecord[];
  supplierBills?: SupplierBillRecord[];
  supplierPayments?: SupplierPaymentRecord[];
  backupSnapshots?: BackupSnapshotMeta[];
  partnerShares: PartnerShareEntry[];
  accounts: AccountHead[];
  journals: JournalEntry[];
  incomes: IncomeRecord[];
  expenses: ExpenseRecord[];
  employees: EmployeeRecord[];
  approvals: ApprovalRequest[];
  tasks: TaskItem[];
  auditLogs: AuditLog[];
  messageLogs: { id: string; channel: 'WhatsApp' | 'SMS'; recipient: string; message: string; sentAt: string }[];
}
