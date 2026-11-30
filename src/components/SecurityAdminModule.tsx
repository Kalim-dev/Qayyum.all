import React, { useMemo, useState } from 'react';
import { startRegistration } from '@simplewebauthn/browser';
import {
  Building2,
  Check,
  Copy,
  DatabaseBackup,
  Download,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { BusinessUnit, GroupDatabase, UserAccount, UserRole } from '../types/erp';
import { apiRequest } from '../utils/api';
import { formatDateLocalized, formatPKR } from '../utils/finance';
import { PERMISSIONS_MATRIX, ROLE_LABELS } from '../utils/rbac';

interface BusinessUnitPayload {
  code?: string;
  name: string;
  nameUr: string;
  type?: BusinessUnit['type'];
  ownershipPercent: number;
  partnerName?: string;
  monthlyTarget: number;
  cashInHand?: number;
  bankBalance?: number;
  active?: boolean;
  categoryLabel?: string;
  location?: string;
  phone?: string;
  notes?: string;
}

interface SecurityAdminModuleProps {
  db: GroupDatabase;
  token: string;
  hijri: boolean;
  previewRole: UserRole | null;
  onPreviewRoleChange: (role: UserRole | null) => void;
  onRefresh: () => Promise<void>;
  onAddBusinessUnit: (payload: BusinessUnitPayload) => Promise<void>;
  onUpdateBusinessUnit: (unitId: string, payload: Partial<BusinessUnitPayload>) => Promise<void>;
  onDeleteBusinessUnit: (unitId: string) => Promise<void>;
  onRevokeSession: (sessionId: string) => Promise<void>;
  onSetUserPasscode: (userId: string, passcode: string) => Promise<void>;
  onCreateUser: (payload: {
    name: string;
    email: string;
    phone: string;
    role: UserRole;
    passcode: string;
    businessUnitIds?: string[];
  }) => Promise<void>;
  onUpdateUser: (
    userId: string,
    payload: {
      name?: string;
      email?: string;
      phone?: string;
      role?: UserRole;
      businessUnitIds?: string[];
      active?: boolean;
      passcode?: string;
    }
  ) => Promise<void>;
  onDeleteUser: (userId: string) => Promise<void>;
  onToggleUser: (userId: string) => Promise<void>;
  onRestoreBackup: (backup: unknown) => Promise<void>;
  onCreateBackupSnapshot: () => Promise<void>;
  onRestoreBackupSnapshot: (snapshotId: string) => Promise<void>;
}

const BUSINESS_TYPES: { value: BusinessUnit['type']; label: string }[] = [
  { value: 'custom', label: 'Custom / Trading / Service' },
  { value: 'real_estate', label: 'Real Estate & Property' },
  { value: 'marketing', label: 'Marketing & Leads CRM' },
  { value: 'bag_factory', label: 'Manufacturing / Bag Factory' },
  { value: 'carpenter', label: 'CNC / Carpenter Workshop' },
];

export const SecurityAdminModule: React.FC<SecurityAdminModuleProps> = ({
  db,
  token,
  hijri,
  previewRole,
  onPreviewRoleChange,
  onRefresh,
  onAddBusinessUnit,
  onUpdateBusinessUnit,
  onDeleteBusinessUnit,
  onRevokeSession,
  onSetUserPasscode,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  onToggleUser,
  onRestoreBackup,
  onCreateBackupSnapshot,
  onRestoreBackupSnapshot,
}) => {
  const [deviceLabel, setDeviceLabel] = useState('Owner Mobile / Laptop Fingerprint');
  const [bioMsg, setBioMsg] = useState('');
  const [bioErr, setBioErr] = useState('');
  const [enrolling, setEnrolling] = useState(false);

  // Business Unit Add / Edit / Delete state
  const [unitModalMode, setUnitModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [buCode, setBuCode] = useState('');
  const [buName, setBuName] = useState('');
  const [buNameUr, setBuNameUr] = useState('');
  const [buType, setBuType] = useState<BusinessUnit['type']>('custom');
  const [buCategory, setBuCategory] = useState('');
  const [buEquity, setBuEquity] = useState('100');
  const [buPartner, setBuPartner] = useState('');
  const [buTarget, setBuTarget] = useState('3000000');
  const [buCash, setBuCash] = useState('0');
  const [buBank, setBuBank] = useState('0');
  const [buLocation, setBuLocation] = useState('');
  const [buPhone, setBuPhone] = useState('');
  const [buNotes, setBuNotes] = useState('');
  const [buActive, setBuActive] = useState(true);
  const [buErr, setBuErr] = useState('');
  const [buMsg, setBuMsg] = useState('');
  const [confirmDeleteUnitId, setConfirmDeleteUnitId] = useState<string | null>(null);

  // User Add / Edit / Delete state
  const [showAddUser, setShowAddUser] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPhone, setNewUserPhone] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('client');
  const [newUserPin, setNewUserPin] = useState('');
  const [showNewUserPin, setShowNewUserPin] = useState(false);
  const [newUserUnits, setNewUserUnits] = useState<string[]>([]);
  const [userErr, setUserErr] = useState('');
  const [userBanner, setUserBanner] = useState('');
  const [copiedPortalLink, setCopiedPortalLink] = useState(false);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Edit User Modal state
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserEmail, setEditUserEmail] = useState('');
  const [editUserPhone, setEditUserPhone] = useState('');
  const [editUserRole, setEditUserRole] = useState<UserRole>('client');
  const [editUserUnits, setEditUserUnits] = useState<string[]>([]);
  const [editUserActive, setEditUserActive] = useState(true);
  const [editUserPin, setEditUserPin] = useState('');
  const [showEditUserPin, setShowEditUserPin] = useState(false);
  const [editUserErr, setEditUserErr] = useState('');

  // Backup / Restore state
  const [restoreMsg, setRestoreMsg] = useState('');
  const [restoreErr, setRestoreErr] = useState('');
  const [snapshotBusy, setSnapshotBusy] = useState(false);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);

  // Staff & Owner Passcode modal
  const [passcodeUserId, setPasscodeUserId] = useState<string | null>(null);
  const [newPasscode, setNewPasscode] = useState('');
  const [passcodeMsg, setPasscodeMsg] = useState('');
  const [passcodeErr, setPasscodeErr] = useState('');

  // Audit & Message Log Viewer
  const [logTab, setLogTab] = useState<'audit' | 'messages'>('audit');
  const [auditFilter, setAuditFilter] = useState<string>('all');

  const filteredAudits = useMemo(() => {
    if (auditFilter === 'all') return db.auditLogs;
    return db.auditLogs.filter((a) => a.module === auditFilter);
  }, [db.auditLogs, auditFilter]);

  const portalLoginUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/?portal=login';
    return `${window.location.origin}/?portal=login`;
  }, []);

  const handleCopyPortalLink = async () => {
    try {
      await navigator.clipboard.writeText(portalLoginUrl);
      setCopiedPortalLink(true);
      setTimeout(() => setCopiedPortalLink(false), 2500);
    } catch {
      setUserBanner(`Share this login link with clients/staff: ${portalLoginUrl}`);
    }
  };

  const openAddUnitModal = () => {
    setBuErr('');
    setEditingUnitId(null);
    setBuCode(`BU-0${db.businessUnits.length + 1}`);
    setBuName('');
    setBuNameUr('');
    setBuType('custom');
    setBuCategory('');
    setBuEquity('100');
    setBuPartner('');
    setBuTarget('3000000');
    setBuCash('0');
    setBuBank('0');
    setBuLocation('');
    setBuPhone('');
    setBuNotes('');
    setBuActive(true);
    setUnitModalMode('add');
  };

  const openEditUnitModal = (u: BusinessUnit) => {
    setBuErr('');
    setEditingUnitId(u.id);
    setBuCode(u.code);
    setBuName(u.name);
    setBuNameUr(u.nameUr);
    setBuType(u.type);
    setBuCategory(u.categoryLabel || '');
    setBuEquity(String(u.ownershipPercent));
    setBuPartner(u.partnerName || '');
    setBuTarget(String(u.monthlyTarget));
    setBuCash(String(u.cashInHand));
    setBuBank(String(u.bankBalance));
    setBuLocation(u.location || '');
    setBuPhone(u.phone || '');
    setBuNotes(u.notes || '');
    setBuActive(u.active);
    setUnitModalMode('edit');
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBuErr('');
    setBuMsg('');
    const payload: BusinessUnitPayload = {
      code: buCode.trim().toUpperCase(),
      name: buName.trim(),
      nameUr: (buNameUr || buName).trim(),
      type: buType,
      categoryLabel: buCategory.trim(),
      ownershipPercent: Number(buEquity) || 100,
      partnerName: buPartner.trim(),
      monthlyTarget: Number(buTarget) || 0,
      cashInHand: Number(buCash) || 0,
      bankBalance: Number(buBank) || 0,
      location: buLocation.trim(),
      phone: buPhone.trim(),
      notes: buNotes.trim(),
      active: buActive,
    };

    try {
      if (unitModalMode === 'edit' && editingUnitId) {
        await onUpdateBusinessUnit(editingUnitId, payload);
        setBuMsg(`Business unit "${payload.name}" updated.`);
      } else {
        await onAddBusinessUnit(payload);
        setBuMsg(`Business unit "${payload.name}" added.`);
      }
      setUnitModalMode(null);
      setEditingUnitId(null);
    } catch (err) {
      setBuErr((err as Error).message);
    }
  };

  const openEditUserModal = (u: UserAccount) => {
    setEditingUser(u);
    setEditUserName(u.name);
    setEditUserEmail(u.email);
    setEditUserPhone(u.phone);
    setEditUserRole(u.role);
    setEditUserUnits(u.businessUnitIds || []);
    setEditUserActive(u.active);
    setEditUserPin('');
    setShowEditUserPin(false);
    setEditUserErr('');
  };

  const toggleUnitInList = (list: string[], id: string, setter: (next: string[]) => void) => {
    if (list.includes(id)) {
      setter(list.filter((x) => x !== id));
    } else {
      setter([...list, id]);
    }
  };

  const handleEnrollFingerprint = async () => {
    setBioMsg('');
    setBioErr('');
    setEnrolling(true);
    try {
      const { challengeId, options } = await apiRequest<{
        challengeId: string;
        options: Parameters<typeof startRegistration>[0]['optionsJSON'];
      }>('/api/auth/webauthn/register-options', {
        method: 'POST',
        token,
      });

      const attestation = await startRegistration({ optionsJSON: options });
      await apiRequest('/api/auth/webauthn/register-verify', {
        method: 'POST',
        token,
        body: { challengeId, response: attestation, deviceName: deviceLabel },
      });

      setBioMsg('Fingerprint passkey enrolled! You can now unlock from this device with one touch.');
      await onRefresh();
    } catch (err) {
      setBioErr(
        (err as Error).message ||
          'Browser cancelled biometric registration or no platform fingerprint sensor was detected.'
      );
    } finally {
      setEnrolling(false);
    }
  };

  const handleRemoveFingerprint = async (id: string) => {
    await apiRequest(`/api/auth/webauthn/${id}`, { method: 'DELETE', token });
    await onRefresh();
  };

  const handleDownloadBackup = async () => {
    const data = await apiRequest<Record<string, unknown>>('/api/admin/backup', { token });
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `markaz-group-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSavePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcodeUserId) return;
    setPasscodeErr('');
    setPasscodeMsg('');
    try {
      await onSetUserPasscode(passcodeUserId, newPasscode);
      const u = db.users.find((x) => x.id === passcodeUserId);
      setPasscodeMsg(`Passcode updated for ${u?.name || 'user'}.`);
      setPasscodeUserId(null);
      setNewPasscode('');
    } catch (err) {
      setPasscodeErr((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cross-Device Portal Accounts & Passcode Provisioning */}
      <section className="crystal-card rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#059669]" />
              <span>User Management & Cross-Device Portal Access ({db.users.length})</span>
            </h2>
            <p className="text-xs font-normal text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
              Add staff, partners, or external client accounts with an Email, Phone, and Passcode (4+ chars).
              Users can log in from any phone or browser using their Email, Phone, or Name + Passcode.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyPortalLink}
              className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/85 dark:bg-slate-900/85 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap"
            >
              {copiedPortalLink ? <Check className="h-3.5 w-3.5 text-[#059669]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedPortalLink ? 'Portal Link Copied' : 'Copy Portal Login Link'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setUserErr('');
                setNewUserName('');
                setNewUserEmail('');
                setNewUserPhone('');
                setNewUserRole('client');
                setNewUserPin('');
                setNewUserUnits([]);
                setShowAddUser(true);
              }}
              className="crystal-btn inline-flex items-center gap-1 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] px-3.5 py-1.5 text-xs font-bold text-white whitespace-nowrap shadow-sm"
            >
              <Plus className="h-3.5 w-3.5" />
              Add User / Client Login
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-blue-200/80 dark:border-blue-900/40 bg-blue-50/70 dark:bg-blue-950/30 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300">
          <strong className="font-bold text-[#344767] dark:text-white">Published URL Tip:</strong>{' '}
          The preview URL and your published URL each store their own local database. When sharing the published link with a client,
          create or verify their user passcode directly on the live published URL (and set <code className="font-mono font-bold">OWNER_PASSCODE</code> in Secrets if you want the Owner passcode synced automatically).
        </div>

        {(passcodeMsg || userBanner) && (
          <p className="text-xs font-bold text-[#059669] dark:text-emerald-400">
            {userBanner || passcodeMsg}
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="py-2 pr-4 font-bold">User & Assigned Units</th>
                <th className="py-2 pr-4 font-bold">Role</th>
                <th className="py-2 pr-4 font-bold">Login Credentials (Phone / Email)</th>
                <th className="py-2 pr-4 font-bold">Passcode & Status</th>
                <th className="py-2 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
              {db.users.map((u) => {
                const hasPin = u.role === 'owner' ? db.ownerAuth.claimed : Boolean(u.passcodeHash);
                const unitNames = (u.businessUnitIds || [])
                  .map((uid) => db.businessUnits.find((b) => b.id === uid)?.code || uid)
                  .join(', ');
                return (
                  <tr key={u.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="py-2.5 pr-4 font-bold text-slate-900 dark:text-white">
                      {u.name}
                      <span className="block text-[11px] font-normal text-slate-500">
                        {unitNames ? `Units: ${unitNames}` : 'All Business Units'}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700 dark:text-slate-300">
                      {ROLE_LABELS[u.role]?.en || u.role}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-600 dark:text-slate-400">
                      {u.email}
                      <span className="block text-[11px]">{u.phone}</span>
                    </td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-[11px] font-bold ${
                          !u.active
                            ? 'bg-red-600/10 text-red-700 dark:text-red-400'
                            : hasPin
                              ? 'bg-emerald-600/10 text-[#059669] dark:text-emerald-400'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {!u.active ? 'Suspended' : hasPin ? 'Ready for Login' : 'Set Passcode'}
                      </span>
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => openEditUserModal(u)}
                        className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                      {u.role !== 'owner' && (
                        <button
                          type="button"
                          onClick={() => onToggleUser(u.id)}
                          className="crystal-btn rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          {u.active ? 'Suspend' : 'Activate'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setPasscodeUserId(u.id);
                          setNewPasscode('');
                          setPasscodeErr('');
                        }}
                        className="crystal-btn rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-bold hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        {hasPin ? 'Rotate PIN' : 'Set PIN'}
                      </button>
                      {u.role !== 'owner' &&
                        (confirmDeleteUserId === u.id ? (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteUser(u.id);
                                setConfirmDeleteUserId(null);
                              }}
                              className="rounded-md bg-red-600 px-2 py-1 text-[11px] font-bold text-white"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUserId(null)}
                              className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-bold"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Delete ${u.name}`}
                            onClick={() => setConfirmDeleteUserId(u.id)}
                            className="inline-flex items-center rounded-md border border-red-200 dark:border-red-900/50 px-2 py-1 text-[11px] font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        ))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Multi-Business Organization (Addable, Editable, Pausable) */}
      <section className="crystal-card rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#5E72E4]" />
              <span>Multi-Business Organization ({db.businessUnits.length} Registered Businesses)</span>
            </h2>
            <p className="text-xs font-normal text-slate-500 mt-0.5">
              Add new ventures, edit existing business names, targets, equity %, opening balances, or pause inactive businesses.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddUnitModal}
            className="crystal-btn inline-flex items-center gap-1 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] px-3.5 py-2 text-xs font-bold text-white shadow-sm"
          >
            <Plus className="h-3.5 w-3.5" />
            Add New Business
          </button>
        </div>

        {buMsg && <p className="text-xs font-bold text-[#059669] dark:text-emerald-400">{buMsg}</p>}
        {buErr && !unitModalMode && <p className="text-xs font-bold text-red-600 dark:text-red-400">{buErr}</p>}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {db.businessUnits.map((u) => (
            <div
              key={u.id}
              className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/75 dark:bg-slate-950/40 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold text-[#5E72E4] dark:text-[#8294F2]">
                      {u.code}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        u.active
                          ? 'bg-emerald-600/10 text-[#059669] dark:text-emerald-400'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {u.active ? 'Active' : 'Paused'}
                    </span>
                    {u.categoryLabel && (
                      <span className="text-[11px] font-normal text-slate-500">· {u.categoryLabel}</span>
                    )}
                  </div>
                  <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-white truncate">
                    {u.name}
                  </h3>
                  <p className="text-xs font-normal text-slate-500">
                    {u.nameUr} · {u.ownershipPercent}% Equity
                    {u.partnerName ? ` · Partner: ${u.partnerName}` : ''}
                  </p>
                  {(u.location || u.phone) && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      {[u.location, u.phone].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
                <div className="text-right shrink-0 font-mono text-xs">
                  <p className="font-bold text-slate-900 dark:text-white">
                    {formatPKR(u.cashInHand + u.bankBalance, true)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Target {formatPKR(u.monthlyTarget, true)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => openEditUnitModal(u)}
                  className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Pencil className="h-3 w-3" />
                  Edit Details
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setBuErr('');
                    await onUpdateBusinessUnit(u.id, { active: !u.active });
                    setBuMsg(`${u.name} marked ${u.active ? 'Paused' : 'Active'}.`);
                  }}
                  className="crystal-btn rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {u.active ? 'Pause' : 'Activate'}
                </button>
                {confirmDeleteUnitId === u.id ? (
                  <span className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        setBuErr('');
                        try {
                          await onDeleteBusinessUnit(u.id);
                          setBuMsg(`Removed business unit "${u.name}".`);
                          setConfirmDeleteUnitId(null);
                        } catch (err) {
                          setBuErr((err as Error).message);
                          setConfirmDeleteUnitId(null);
                        }
                      }}
                      className="rounded-md bg-red-600 px-2 py-1 text-[11px] font-bold text-white"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteUnitId(null)}
                      className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-bold"
                    >
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    aria-label={`Delete ${u.name}`}
                    onClick={() => setConfirmDeleteUnitId(u.id)}
                    className="inline-flex items-center rounded-md border border-red-200 dark:border-red-900/50 px-2 py-1 text-[11px] font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Fingerprint Biometrics Section */}
      <section className="crystal-card rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Fingerprint className="h-5 w-5 text-[#059669]" />
              <span>Fingerprint & Biometric Passkeys (WebAuthn)</span>
            </h2>
            <p className="mt-1 text-xs font-normal text-slate-600 dark:text-slate-400 max-w-2xl">
              Enroll your Android fingerprint, iPhone Face ID/Touch ID, Mac Touch ID, or Windows Hello
              so you can monitor and approve all businesses securely from anywhere.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export Full DB Backup (JSON)
            </button>
            <label className="crystal-btn cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-blue-600/35 bg-blue-600/10 hover:bg-blue-600/20 px-3.5 py-2 text-xs font-bold text-[#5E72E4] dark:text-blue-300 whitespace-nowrap">
              <span>Restore Backup (JSON)</span>
              <input
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={async (e) => {
                  setRestoreMsg('');
                  setRestoreErr('');
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    const text = await file.text();
                    const parsed = JSON.parse(text);
                    await onRestoreBackup(parsed);
                    setRestoreMsg(`Database restored from "${file.name}".`);
                  } catch (err) {
                    setRestoreErr((err as Error).message || 'Invalid backup JSON file.');
                  }
                }}
              />
            </label>
          </div>
        </div>
        {restoreMsg && <p className="mt-2 text-xs font-bold text-[#059669] dark:text-emerald-400">{restoreMsg}</p>}
        {restoreErr && <p className="mt-2 text-xs font-bold text-red-600 dark:text-red-400">{restoreErr}</p>}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label htmlFor="bio-device-name" className="sr-only">
            Biometric device name
          </label>
          <input
            id="bio-device-name"
            type="text"
            value={deviceLabel}
            onChange={(e) => setDeviceLabel(e.target.value)}
            className="w-72 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            placeholder="Device label (e.g. Samsung S24 Fingerprint)"
          />
          <button
            type="button"
            onClick={handleEnrollFingerprint}
            disabled={enrolling}
            className="crystal-btn inline-flex items-center gap-2 rounded-lg bg-[#059669] hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-60 whitespace-nowrap shadow-sm"
          >
            <Fingerprint className="h-4 w-4" />
            <span>{enrolling ? 'Touch Sensor...' : 'Enroll This Device Fingerprint'}</span>
          </button>
        </div>

        {bioMsg && <p className="mt-3 text-xs font-bold text-[#059669] dark:text-emerald-400">{bioMsg}</p>}
        {bioErr && <p className="mt-3 text-xs font-bold text-red-600 dark:text-red-400">{bioErr}</p>}

        <div className="mt-4 divide-y divide-slate-200/70 dark:divide-slate-800 border-t border-slate-200/70 dark:border-slate-800 pt-3">
          {db.webauthnCredentials.length === 0 ? (
            <p className="text-xs font-normal text-slate-500 py-2">
              No fingerprint passkeys enrolled yet. Click &ldquo;Enroll This Device Fingerprint&rdquo; above
              on your phone or laptop.
            </p>
          ) : (
            db.webauthnCredentials.map((cred) => (
              <div key={cred.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">{cred.deviceName}</p>
                  <p className="text-[11px] font-mono font-normal text-slate-500">
                    Enrolled {cred.createdAt.slice(0, 10)}
                    {cred.lastUsedAt ? ` · Last used ${cred.lastUsedAt.slice(0, 10)}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${cred.deviceName}`}
                  onClick={() => handleRemoveFingerprint(cred.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Verified Server Backup Snapshots */}
      <section className="crystal-card rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <DatabaseBackup className="h-4 w-4 text-[#5E72E4] dark:text-[#8294F2]" />
              <span>Verified Server Backup Snapshots ({(db.backupSnapshots || []).length})</span>
            </h2>
            <p className="text-xs font-normal text-slate-600 dark:text-slate-400">
              Checksum-verified JSON snapshots stored on the server disk. Every restore saves a pre-restore safety snapshot automatically.
            </p>
          </div>
          <button
            type="button"
            disabled={snapshotBusy}
            onClick={async () => {
              setRestoreMsg('');
              setRestoreErr('');
              setSnapshotBusy(true);
              try {
                await onCreateBackupSnapshot();
                setRestoreMsg('Verified server backup snapshot saved and checksummed.');
              } catch (err) {
                setRestoreErr((err as Error).message);
              } finally {
                setSnapshotBusy(false);
              }
            }}
            className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-60 shadow-sm"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{snapshotBusy ? 'Creating Snapshot...' : 'Create Server Snapshot'}</span>
          </button>
        </div>

        {(db.backupSnapshots || []).length === 0 ? (
          <p className="text-xs font-normal text-slate-500 py-2">
            No server snapshots created yet. Click &ldquo;Create Server Snapshot&rdquo; to archive a verified copy of all records.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="py-2 pr-3 font-bold">Snapshot File</th>
                  <th className="py-2 pr-3 font-bold">Trigger</th>
                  <th className="py-2 pr-3 font-bold">Created By / Date</th>
                  <th className="py-2 pr-3 font-bold">Records</th>
                  <th className="py-2 pr-3 font-bold">SHA-256 Checksum</th>
                  <th className="py-2 text-right font-bold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
                {(db.backupSnapshots || []).map((snap) => (
                  <tr key={snap.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="py-2.5 pr-3 font-mono font-bold text-slate-900 dark:text-white">
                      {snap.fileName}
                      <span className="block text-[10px] font-normal text-slate-500">
                        {Math.round(snap.sizeBytes / 1024)} KB
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-slate-700 dark:text-slate-300">
                      {snap.trigger}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-400">
                      {snap.createdBy}
                      <span className="block text-[10px] font-mono">
                        {formatDateLocalized(snap.createdAt.slice(0, 10), hijri)} {snap.createdAt.slice(11, 16)}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                      {snap.counts.orders} orders · {snap.counts.customers} cust · {snap.counts.expenses} exp
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px]">
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-600/10 px-2 py-0.5 font-bold text-[#059669] dark:text-emerald-400">
                        <ShieldCheck className="h-3 w-3" />
                        {snap.checksumSha256.slice(0, 12)}...
                      </span>
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      {confirmRestoreId === snap.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={snapshotBusy}
                            onClick={async () => {
                              setRestoreMsg('');
                              setRestoreErr('');
                              setSnapshotBusy(true);
                              try {
                                await onRestoreBackupSnapshot(snap.id);
                                setRestoreMsg(`Verified snapshot "${snap.fileName}" restored.`);
                                setConfirmRestoreId(null);
                              } catch (err) {
                                setRestoreErr((err as Error).message);
                              } finally {
                                setSnapshotBusy(false);
                              }
                            }}
                            className="crystal-btn rounded-md bg-red-600 hover:bg-red-700 px-2.5 py-1 text-[11px] font-bold text-white"
                          >
                            Confirm Restore
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRestoreId(null)}
                            className="crystal-btn rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-bold"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRestoreId(snap.id)}
                          className="crystal-btn inline-flex items-center gap-1 rounded-md border border-blue-600/35 bg-blue-600/10 px-2.5 py-1 text-[11px] font-bold text-[#5E72E4] dark:text-blue-300 hover:bg-blue-600/20"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Restore
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Role-Based Access & Live Owner Role Preview */}
      <section className="crystal-card rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Role-Based Access Control (RBAC) & Role Preview
            </h2>
            <p className="text-xs font-normal text-slate-500">
              Preview exactly what each staff, partner, or client role can view; enforced server-side on every endpoint.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="preview-role-select" className="text-xs font-bold text-slate-600 dark:text-slate-300">
              View As Role:
            </label>
            <select
              id="preview-role-select"
              value={previewRole || 'owner'}
              onChange={(e) => {
                const val = e.target.value as UserRole;
                onPreviewRoleChange(val === 'owner' ? null : val);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-bold"
            >
              {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r].en}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200/70 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-2 pr-4 font-bold">Role</th>
                <th className="py-2 pr-4 font-bold">Accessible Modules & Rights</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
              {(Object.keys(PERMISSIONS_MATRIX) as UserRole[]).map((r) => (
                <tr key={r} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30 transition-colors">
                  <td className="py-2.5 pr-4 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                    {ROLE_LABELS[r].en}
                  </td>
                  <td className="py-2.5 text-slate-600 dark:text-slate-400">
                    {Object.entries(PERMISSIONS_MATRIX[r])
                      .map(([mod, acts]) => `${mod} (${(acts || []).join(', ')})`)
                      .join(' · ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Active Sessions */}
      <section className="crystal-card rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-600" />
          <span>Active Device Sessions & IP Log</span>
        </h3>
        <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
          {db.sessions.slice(0, 8).map((s) => (
            <div key={s.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="font-bold text-slate-900 dark:text-white truncate">
                  {s.userName} ({s.authMethod})
                </p>
                <p className="text-[11px] font-mono font-normal text-slate-500 truncate">
                  IP: {s.ipAddress} · {s.revoked ? 'Revoked' : 'Active'}
                  {s.expiresAt ? ` · Expires ${s.expiresAt.slice(0, 10)}` : ''}
                </p>
              </div>
              {!s.revoked && (
                <button
                  type="button"
                  onClick={() => onRevokeSession(s.id)}
                  className="crystal-btn px-2.5 py-1 rounded-md border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 text-[11px] font-bold whitespace-nowrap"
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Audit Trail & WhatsApp/SMS Message Log Viewer */}
      <section className="crystal-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLogTab('audit')}
              className={`crystal-btn inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold ${
                logTab === 'audit'
                  ? 'bg-[#5E72E4] text-white'
                  : 'border border-slate-200 dark:border-slate-700 text-[#344767] dark:text-slate-200'
              }`}
            >
              <ScrollText className="h-3.5 w-3.5" />
              Audit Trail ({db.auditLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setLogTab('messages')}
              className={`crystal-btn inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold ${
                logTab === 'messages'
                  ? 'bg-[#5E72E4] text-white'
                  : 'border border-slate-200 dark:border-slate-700 text-[#344767] dark:text-slate-200'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              WhatsApp / SMS Dispatch Log ({db.messageLogs.length})
            </button>
          </div>

          {logTab === 'audit' && (
            <select
              aria-label="Filter audit logs by module"
              value={auditFilter}
              onChange={(e) => setAuditFilter(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
            >
              <option value="all">All Modules</option>
              <option value="real_estate">Real Estate</option>
              <option value="marketing">Marketing CRM</option>
              <option value="bag_factory">Bag Factory</option>
              <option value="carpenter">Carpenter JV</option>
              <option value="accounting">Accounting</option>
              <option value="hr">HR & Payroll</option>
              <option value="admin">Security & Admin</option>
            </select>
          )}
        </div>

        {logTab === 'audit' ? (
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {filteredAudits.slice(0, 40).map((a) => (
              <div key={a.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">{a.action}</span>{' '}
                  <span className="text-slate-600 dark:text-slate-300">· {a.details}</span>
                  <span className="block text-[11px] text-slate-500">
                    {a.userName} ({a.role}) · Module: {a.module}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-slate-400">
                  {formatDateLocalized(a.timestamp.slice(0, 10), hijri)} {a.timestamp.slice(11, 16)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {db.messageLogs.length === 0 ? (
              <p className="py-6 text-center text-slate-500">
                No WhatsApp or SMS messages logged yet. Trigger an installment reminder or Executive Digest from the dashboard.
              </p>
            ) : (
              db.messageLogs.map((m) => (
                <div key={m.id} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {m.channel} → {m.recipient}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {m.sentAt.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 whitespace-pre-line bg-slate-50 dark:bg-slate-950/60 rounded p-2 text-[11px]">
                    {m.message}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {/* Set Passcode Modal */}
      {passcodeUserId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-sm p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Set User Passcode
              </h3>
              <button
                type="button"
                aria-label="Close passcode modal"
                onClick={() => setPasscodeUserId(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Account: {db.users.find((u) => u.id === passcodeUserId)?.name}
            </p>
            <form onSubmit={handleSavePasscode} className="mt-4 space-y-3">
              <div>
                <label htmlFor="staff-new-pin" className="block text-xs font-bold mb-1">
                  New Passcode (4+ characters)
                </label>
                <input
                  id="staff-new-pin"
                  type="password"
                  required
                  minLength={4}
                  value={newPasscode}
                  onChange={(e) => setNewPasscode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                />
              </div>
              {passcodeErr && <p className="text-xs font-bold text-red-600">{passcodeErr}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPasscodeUserId(null)}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white"
                >
                  Save Passcode
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Business Unit Modal */}
      {unitModalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="crystal-card w-full max-w-lg p-6 shadow-2xl my-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {unitModalMode === 'edit' ? 'Edit Business Unit' : 'Add New Business Unit'}
              </h3>
              <button
                type="button"
                aria-label="Close business modal"
                onClick={() => setUnitModalMode(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveUnit} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="bu-code" className="block text-xs font-bold mb-1">
                    Unit Code
                  </label>
                  <input
                    id="bu-code"
                    type="text"
                    required
                    value={buCode}
                    onChange={(e) => setBuCode(e.target.value)}
                    placeholder="SOL-05"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono uppercase"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="bu-en" className="block text-xs font-bold mb-1">
                    Business Name (English) *
                  </label>
                  <input
                    id="bu-en"
                    type="text"
                    required
                    value={buName}
                    onChange={(e) => setBuName(e.target.value)}
                    placeholder="e.g. Solar Energy Trading"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bu-ur" className="block text-xs font-bold mb-1">
                    Business Name (Urdu)
                  </label>
                  <input
                    id="bu-ur"
                    type="text"
                    value={buNameUr}
                    onChange={(e) => setBuNameUr(e.target.value)}
                    placeholder="Optional Urdu label"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="bu-type" className="block text-xs font-bold mb-1">
                    Division Template
                  </label>
                  <select
                    id="bu-type"
                    value={buType}
                    onChange={(e) => setBuType(e.target.value as BusinessUnit['type'])}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  >
                    {BUSINESS_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="bu-cat" className="block text-xs font-bold mb-1">
                    Category Label
                  </label>
                  <input
                    id="bu-cat"
                    type="text"
                    value={buCategory}
                    onChange={(e) => setBuCategory(e.target.value)}
                    placeholder="Trading / Retail"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="bu-eq" className="block text-xs font-bold mb-1">
                    Ownership %
                  </label>
                  <input
                    id="bu-eq"
                    type="number"
                    min={1}
                    max={100}
                    value={buEquity}
                    onChange={(e) => setBuEquity(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="bu-partner" className="block text-xs font-bold mb-1">
                    Partner Name
                  </label>
                  <input
                    id="bu-partner"
                    type="text"
                    value={buPartner}
                    onChange={(e) => setBuPartner(e.target.value)}
                    placeholder="Optional JV Partner"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="bu-tgt" className="block text-xs font-bold mb-1">
                    Monthly Target (PKR)
                  </label>
                  <input
                    id="bu-tgt"
                    type="number"
                    min={0}
                    value={buTarget}
                    onChange={(e) => setBuTarget(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="bu-cash" className="block text-xs font-bold mb-1">
                    Cash in Hand (PKR)
                  </label>
                  <input
                    id="bu-cash"
                    type="number"
                    min={0}
                    value={buCash}
                    onChange={(e) => setBuCash(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="bu-bank" className="block text-xs font-bold mb-1">
                    Bank Balance (PKR)
                  </label>
                  <input
                    id="bu-bank"
                    type="number"
                    min={0}
                    value={buBank}
                    onChange={(e) => setBuBank(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bu-loc" className="block text-xs font-bold mb-1">
                    Office / Factory Location
                  </label>
                  <input
                    id="bu-loc"
                    type="text"
                    value={buLocation}
                    onChange={(e) => setBuLocation(e.target.value)}
                    placeholder="Lahore / Industrial Estate"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="bu-phone" className="block text-xs font-bold mb-1">
                    Desk Phone / WhatsApp
                  </label>
                  <input
                    id="bu-phone"
                    type="text"
                    value={buPhone}
                    onChange={(e) => setBuPhone(e.target.value)}
                    placeholder="+92-300-..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="bu-notes" className="block text-xs font-bold mb-1">
                  Operations Notes
                </label>
                <input
                  id="bu-notes"
                  type="text"
                  value={buNotes}
                  onChange={(e) => setBuNotes(e.target.value)}
                  placeholder="Scope, key products, or management notes"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={buActive}
                  onChange={(e) => setBuActive(e.target.checked)}
                  className="h-4 w-4 accent-[#5E72E4]"
                />
                <span>Business Unit Active</span>
              </label>

              {buErr && <p className="text-xs font-bold text-red-600">{buErr}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUnitModalMode(null)}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white"
                >
                  {unitModalMode === 'edit' ? 'Save Business Changes' : 'Add Business Unit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Staff / Client User Modal */}
      {showAddUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="crystal-card w-full max-w-md p-6 shadow-xl my-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Create Portal User Account
              </h3>
              <button
                type="button"
                aria-label="Close add user modal"
                onClick={() => setShowAddUser(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setUserErr('');
                if (newUserPin.trim().length < 4) {
                  setUserErr('Initial passcode must be at least 4 characters so the user can sign in on other devices.');
                  return;
                }
                try {
                  await onCreateUser({
                    name: newUserName.trim(),
                    email: newUserEmail.trim(),
                    phone: newUserPhone.trim(),
                    role: newUserRole,
                    passcode: newUserPin.trim(),
                    businessUnitIds: newUserUnits,
                  });
                  setUserBanner(
                    `Account ready for ${newUserName.trim()} (${newUserEmail.trim()}). Share ${portalLoginUrl} with their passcode.`
                  );
                  setShowAddUser(false);
                } catch (err) {
                  setUserErr((err as Error).message);
                }
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label htmlFor="usr-name" className="block text-xs font-bold mb-1">Full Name *</label>
                <input
                  id="usr-name"
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="e.g. Hamza Javed"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="usr-email" className="block text-xs font-bold mb-1">Login Email *</label>
                  <input
                    id="usr-email"
                    type="email"
                    required
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="client@company.com"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="usr-phone" className="block text-xs font-bold mb-1">Phone Number</label>
                  <input
                    id="usr-phone"
                    type="text"
                    value={newUserPhone}
                    onChange={(e) => setNewUserPhone(e.target.value)}
                    placeholder="+92-300-1234567"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="usr-role" className="block text-xs font-bold mb-1">Access Role *</label>
                  <select
                    id="usr-role"
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  >
                    <option value="client">Client / Portal User</option>
                    <option value="manager">Business Manager</option>
                    <option value="agent">Sales Agent / Dealer</option>
                    <option value="accountant">Accountant</option>
                    <option value="supervisor">Production Supervisor</option>
                    <option value="storekeeper">Store Keeper</option>
                    <option value="partner">Partner (50% Read-Only)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="usr-pin" className="block text-xs font-bold mb-1">Initial Passcode (4+ chars) *</label>
                  <div className="relative">
                    <input
                      id="usr-pin"
                      type={showNewUserPin ? 'text' : 'password'}
                      required
                      minLength={4}
                      value={newUserPin}
                      onChange={(e) => setNewUserPin(e.target.value)}
                      placeholder="Required PIN"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 pr-8 py-2 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewUserPin((s) => !s)}
                      aria-label="Toggle initial passcode visibility"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showNewUserPin ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <p className="block text-xs font-bold mb-1.5">
                  Assigned Business Units (leave unchecked for All Units)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-32 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
                  {db.businessUnits.map((bu) => (
                    <label key={bu.id} className="inline-flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newUserUnits.includes(bu.id)}
                        onChange={() => toggleUnitInList(newUserUnits, bu.id, setNewUserUnits)}
                        className="h-3.5 w-3.5 accent-[#5E72E4]"
                      />
                      <span className="truncate">{bu.code} · {bu.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              {userErr && <p className="text-xs font-bold text-red-600">{userErr}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddUser(false)}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white"
                >
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="crystal-card w-full max-w-md p-6 shadow-xl my-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Edit User Account
              </h3>
              <button
                type="button"
                aria-label="Close edit user modal"
                onClick={() => setEditingUser(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setEditUserErr('');
                try {
                  await onUpdateUser(editingUser.id, {
                    name: editUserName.trim(),
                    email: editUserEmail.trim(),
                    phone: editUserPhone.trim(),
                    role: editingUser.role === 'owner' ? 'owner' : editUserRole,
                    businessUnitIds: editUserUnits,
                    active: editingUser.role === 'owner' ? true : editUserActive,
                    passcode: editUserPin.trim() ? editUserPin.trim() : undefined,
                  });
                  setUserBanner(`Updated account for ${editUserName.trim()}.`);
                  setEditingUser(null);
                } catch (err) {
                  setEditUserErr((err as Error).message);
                }
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label htmlFor="edit-usr-name" className="block text-xs font-bold mb-1">Full Name</label>
                <input
                  id="edit-usr-name"
                  type="text"
                  required
                  value={editUserName}
                  onChange={(e) => setEditUserName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-usr-email" className="block text-xs font-bold mb-1">Login Email</label>
                  <input
                    id="edit-usr-email"
                    type="email"
                    required
                    value={editUserEmail}
                    onChange={(e) => setEditUserEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="edit-usr-phone" className="block text-xs font-bold mb-1">Phone</label>
                  <input
                    id="edit-usr-phone"
                    type="text"
                    value={editUserPhone}
                    onChange={(e) => setEditUserPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-usr-role" className="block text-xs font-bold mb-1">Role</label>
                  <select
                    id="edit-usr-role"
                    disabled={editingUser.role === 'owner'}
                    value={editUserRole}
                    onChange={(e) => setEditUserRole(e.target.value as UserRole)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs disabled:opacity-60"
                  >
                    {editingUser.role === 'owner' && <option value="owner">Group Owner</option>}
                    <option value="client">Client / Portal User</option>
                    <option value="manager">Business Manager</option>
                    <option value="agent">Sales Agent / Dealer</option>
                    <option value="accountant">Accountant</option>
                    <option value="supervisor">Production Supervisor</option>
                    <option value="storekeeper">Store Keeper</option>
                    <option value="partner">Partner (50% Read-Only)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="edit-usr-pin" className="block text-xs font-bold mb-1">Reset Passcode (optional)</label>
                  <div className="relative">
                    <input
                      id="edit-usr-pin"
                      type={showEditUserPin ? 'text' : 'password'}
                      value={editUserPin}
                      onChange={(e) => setEditUserPin(e.target.value)}
                      placeholder="Leave blank to keep"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 pr-8 py-2 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEditUserPin((s) => !s)}
                      aria-label="Toggle reset passcode visibility"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showEditUserPin ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              {editingUser.role !== 'owner' && (
                <>
                  <div>
                    <p className="block text-xs font-bold mb-1.5">
                      Assigned Business Units (leave unchecked for All Units)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-32 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
                      {db.businessUnits.map((bu) => (
                        <label key={bu.id} className="inline-flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editUserUnits.includes(bu.id)}
                            onChange={() => toggleUnitInList(editUserUnits, bu.id, setEditUserUnits)}
                            className="h-3.5 w-3.5 accent-[#5E72E4]"
                          />
                          <span className="truncate">{bu.code} · {bu.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editUserActive}
                      onChange={(e) => setEditUserActive(e.target.checked)}
                      className="h-4 w-4 accent-[#5E72E4]"
                    />
                    <span>Account Active</span>
                  </label>
                </>
              )}

              {editUserErr && <p className="text-xs font-bold text-red-600">{editUserErr}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
