import type { AppModule, PermissionAction, UserRole } from '../types/erp';

type PermissionMap = Record<UserRole, Partial<Record<AppModule, PermissionAction[]>>>;

export const ROLE_LABELS: Record<UserRole, { en: string; ur: string }> = {
  owner: { en: 'Super Admin / Owner', ur: 'سپر ایڈمن / مالک' },
  manager: { en: 'Business Manager', ur: 'بزنس مینیجر' },
  agent: { en: 'Sales Agent / Dealer', ur: 'سیلز ایجنٹ / ڈیلر' },
  accountant: { en: 'Accountant', ur: 'اکاؤنٹنٹ' },
  supervisor: { en: 'Production Supervisor', ur: 'پروڈکشن سپروائزر' },
  storekeeper: { en: 'Store Keeper', ur: 'اسٹور کیپر' },
  partner: { en: 'Partner (Read-Only)', ur: 'پارٹنر (صرف دیکھنے کا اختیار)' },
  client: { en: 'Client / Portal User', ur: 'کلائنٹ / پورٹل صارف' },
};

const ALL_ACTIONS: PermissionAction[] = ['view', 'create', 'edit', 'delete', 'approve', 'export'];

export const PERMISSIONS_MATRIX: PermissionMap = {
  owner: {
    dashboard: ALL_ACTIONS,
    real_estate: ALL_ACTIONS,
    marketing: ALL_ACTIONS,
    bag_factory: ALL_ACTIONS,
    carpenter: ALL_ACTIONS,
    accounting: ALL_ACTIONS,
    hr: ALL_ACTIONS,
    reports: ALL_ACTIONS,
    settings: ALL_ACTIONS,
    cms: ALL_ACTIONS,
    admin: ALL_ACTIONS,
  },
  manager: {
    dashboard: ['view', 'export'],
    real_estate: ['view', 'create', 'edit', 'approve', 'export'],
    marketing: ['view', 'create', 'edit', 'export'],
    bag_factory: ['view', 'create', 'edit', 'approve', 'export'],
    carpenter: ['view', 'create', 'edit', 'approve', 'export'],
    accounting: ['view', 'create', 'export'],
    hr: ['view', 'create', 'edit'],
    reports: ['view', 'export'],
    cms: ['view', 'create', 'edit'],
  },
  agent: {
    dashboard: ['view'],
    real_estate: ['view', 'create'],
    marketing: ['view', 'create', 'edit'],
  },
  accountant: {
    dashboard: ['view', 'export'],
    real_estate: ['view', 'export'],
    bag_factory: ['view', 'export'],
    carpenter: ['view', 'export'],
    accounting: ['view', 'create', 'edit', 'export'],
    hr: ['view', 'create', 'edit', 'export'],
    reports: ['view', 'export'],
  },
  supervisor: {
    dashboard: ['view'],
    bag_factory: ['view', 'create', 'edit'],
    carpenter: ['view', 'create', 'edit'],
    hr: ['view'],
    reports: ['view'],
  },
  storekeeper: {
    dashboard: ['view'],
    bag_factory: ['view', 'edit'],
    carpenter: ['view', 'edit'],
  },
  partner: {
    dashboard: ['view'],
    carpenter: ['view', 'export'],
    reports: ['view', 'export'],
  },
  client: {
    dashboard: ['view'],
    real_estate: ['view'],
    bag_factory: ['view'],
    carpenter: ['view'],
    reports: ['view', 'export'],
  },
};

export function hasPermission(
  role: UserRole,
  module: AppModule,
  action: PermissionAction = 'view'
): boolean {
  const allowed = PERMISSIONS_MATRIX[role]?.[module];
  if (!allowed) return false;
  return allowed.includes(action);
}

export function getAccessibleModules(role: UserRole): AppModule[] {
  const map = PERMISSIONS_MATRIX[role] || {};
  return (Object.keys(map) as AppModule[]).filter((mod) => (map[mod]?.length ?? 0) > 0);
}

export function filterRecordsForAgent<T extends { agentId?: string; assignedAgentId?: string }>(
  records: T[],
  role: UserRole,
  userId: string
): T[] {
  if (role !== 'agent') return records;
  return records.filter((r) => (r.agentId ?? r.assignedAgentId) === userId);
}
