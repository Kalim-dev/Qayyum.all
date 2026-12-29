import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import type {
  BagLayoutBlueprint,
  CarpenterOrderStatus,
  CarpenterPaymentMethod,
  CarpenterWorkType,
  CategoryScope,
  CmsDivisionCard,
  CmsMetric,
  CmsShowcaseItem,
  CmsTestimonial,
  GroupDatabase,
  PublicSitePayload,
  UserRole,
} from './src/types/erp';
import {
  DEFAULT_SITE_ASSETS,
  sanitizePublicAssetUrl,
  validateInquiryPayload,
} from './src/utils/cms';
import {
  calculateCarpenterOrderPrice,
  calculateCommission,
  calculatePurchaseOrderTotal,
  computeOrderPaymentStatus,
  computeSessionActiveMinutes,
  convertToInches,
  findCustomerBlueprints,
  generateInstallmentSchedule,
  validateDatabaseRestorePayload,
  validateJournalBalance,
  validateStockMovement,
} from './src/utils/finance';
import { filterRecordsForAgent } from './src/utils/rbac';
import {
  buildAuthMiddleware,
  createWebAuthnLoginOptions,
  createWebAuthnRegistration,
  findUserByLoginIdentifier,
  hashPasscode,
  isOwnerClaimedOrConfigured,
  issueSessionToken,
  requirePermission,
  verifyOwnerPasscode,
  verifyPasscodeHash,
  verifyWebAuthnLogin,
  verifyWebAuthnRegistration,
  type AuthenticatedRequest,
} from './server/auth';
import { getStore } from '@netlify/blobs';
import { createInitialDatabase } from './server/seedData';

const IS_NETLIFY = Boolean(
  process.env.NETLIFY_BLOBS_CONTEXT || process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME
);
const DATA_DIR = process.env.MARKAZ_DATA_DIR
  ? path.resolve(process.env.MARKAZ_DATA_DIR)
  : IS_NETLIFY
    ? path.join('/tmp', 'markaz-data')
    : path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'markaz-db.json');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const SEED_DB_FILE = path.resolve(process.cwd(), 'data', 'markaz-db.json');

const recentIdempotencyKeys = new Map<string, { at: number; response: unknown }>();
function checkIdempotencyReplay(key?: unknown): unknown | null {
  if (typeof key !== 'string' || key.trim().length < 6) return null;
  const now = Date.now();
  for (const [k, v] of recentIdempotencyKeys.entries()) {
    if (now - v.at > 5 * 60_000) recentIdempotencyKeys.delete(k);
  }
  return recentIdempotencyKeys.get(key.trim())?.response ?? null;
}
function storeIdempotencyResponse(key: unknown, response: unknown) {
  if (typeof key === 'string' && key.trim().length >= 6) {
    recentIdempotencyKeys.set(key.trim(), { at: Date.now(), response });
  }
}

function resolveCncMethod(val: unknown): CarpenterPaymentMethod {
  const allowed: CarpenterPaymentMethod[] = [
    'Cash',
    'Bank',
    'JazzCash',
    'Easypaisa',
    'JazzCash / Easypaisa',
  ];
  return allowed.includes(val as CarpenterPaymentMethod)
    ? (val as CarpenterPaymentMethod)
    : 'Cash';
}

function hydrateDatabaseCollections(rawDb: GroupDatabase): GroupDatabase {
  const defaults = createInitialDatabase();
  const merged: GroupDatabase = {
    ...defaults,
    ...rawDb,
    settings: {
      ...defaults.settings,
      ...(rawDb.settings || {}),
      allowOverlappingCncSessions: Boolean(rawDb.settings?.allowOverlappingCncSessions),
      categories: (Array.isArray(rawDb.settings?.categories)
        ? rawDb.settings.categories
        : defaults.settings.categories
      ).map((c) => ({ ...c, active: c.active !== false })),
    },
    customers: Array.isArray(rawDb.customers) ? rawDb.customers : defaults.customers,
    suppliers: Array.isArray(rawDb.suppliers) ? rawDb.suppliers : defaults.suppliers,
    inventoryItems: Array.isArray(rawDb.inventoryItems)
      ? rawDb.inventoryItems
      : defaults.inventoryItems,
    bagBlueprints: Array.isArray(rawDb.bagBlueprints)
      ? rawDb.bagBlueprints
      : defaults.bagBlueprints,
    purchaseOrders: Array.isArray(rawDb.purchaseOrders)
      ? rawDb.purchaseOrders
      : defaults.purchaseOrders,
    incomes: Array.isArray(rawDb.incomes) ? rawDb.incomes : defaults.incomes,
    carpenterPayments: Array.isArray(rawDb.carpenterPayments)
      ? rawDb.carpenterPayments
      : defaults.carpenterPayments || [],
    cncMachineLogs: Array.isArray(rawDb.cncMachineLogs)
      ? rawDb.cncMachineLogs
      : defaults.cncMachineLogs || [],
    cncProductionSessions: Array.isArray(rawDb.cncProductionSessions)
      ? rawDb.cncProductionSessions
      : defaults.cncProductionSessions || [],
    stockMovements: Array.isArray(rawDb.stockMovements)
      ? rawDb.stockMovements
      : defaults.stockMovements || [],
    supplierBills: Array.isArray(rawDb.supplierBills)
      ? rawDb.supplierBills
      : defaults.supplierBills || [],
    supplierPayments: Array.isArray(rawDb.supplierPayments)
      ? rawDb.supplierPayments
      : defaults.supplierPayments || [],
    backupSnapshots: Array.isArray(rawDb.backupSnapshots)
      ? rawDb.backupSnapshots
      : [],
  };

  // Non-destructive backward-compatible normalization
  let custCounter = 1;
  merged.customers = merged.customers.map((c) => {
    const code = c.customerCode || `CUST-${String(custCounter).padStart(4, '0')}`;
    custCounter += 1;
    return { ...c, customerCode: code, creditBalance: c.creditBalance ?? 0 };
  });

  merged.carpenterOrders = (merged.carpenterOrders || []).map((o, idx) => ({
    ...o,
    invoiceNo:
      o.invoiceNo ||
      `QACNC-INV-${(o.orderDate || o.deliveryDate || '2026').slice(0, 4)}-${String(idx + 1).padStart(4, '0')}`,
    paymentStatus: o.paymentStatus || computeOrderPaymentStatus(o.totalAmount, o.advancePaid),
    measurementUnit: o.measurementUnit || 'in',
  }));

  merged.expenses = (merged.expenses || []).map((e, idx) => ({
    ...e,
    expenseNo:
      e.expenseNo ||
      `EXP-${(e.date || '2026').slice(0, 4)}-${String(idx + 1).padStart(4, '0')}`,
  }));

  return merged;
}

function loadDatabase(): GroupDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    if (fs.existsSync(SEED_DB_FILE) && path.resolve(SEED_DB_FILE) !== path.resolve(DB_FILE)) {
      fs.copyFileSync(SEED_DB_FILE, DB_FILE);
    } else {
      const initial = hydrateDatabaseCollections(createInitialDatabase());
      fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as GroupDatabase;
    return hydrateDatabaseCollections(parsed);
  } catch {
    const fallback = hydrateDatabaseCollections(createInitialDatabase());
    fs.writeFileSync(DB_FILE, JSON.stringify(fallback, null, 2), 'utf8');
    return fallback;
  }
}

let db: GroupDatabase = loadDatabase();

function createBackupSnapshotRecord(
  trigger: 'Manual' | 'Scheduled' | 'Pre-Restore',
  createdBy: string
) {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
  const now = new Date();
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  const id = `bkp-${crypto.randomUUID().slice(0, 8)}`;
  const fileName = `markaz-snapshot-${stamp}-${id}.json`;
  const targetPath = path.resolve(BACKUP_DIR, fileName);
  if (!targetPath.startsWith(BACKUP_DIR + path.sep)) {
    throw new Error('Invalid backup path.');
  }
  const serialized = JSON.stringify(
    {
      ...db,
      ownerAuth: {
        claimed: db.ownerAuth.claimed,
        passcodeHash: '[REDACTED]',
        claimedAt: db.ownerAuth.claimedAt,
      },
      users: db.users.map((u) => ({ ...u, passcodeHash: undefined })),
    },
    null,
    2
  );
  fs.writeFileSync(targetPath, serialized, 'utf8');
  const checksumSha256 = crypto.createHash('sha256').update(serialized, 'utf8').digest('hex');
  const meta = {
    id,
    fileName,
    createdAt: now.toISOString(),
    createdBy,
    trigger,
    sizeBytes: Buffer.byteLength(serialized, 'utf8'),
    checksumSha256,
    verified: true,
    counts: {
      customers: db.customers.length,
      orders: db.carpenterOrders.length,
      payments: (db.carpenterPayments || []).length,
      expenses: db.expenses.length,
      stockMovements: (db.stockMovements || []).length,
    },
  };
  if (!Array.isArray(db.backupSnapshots)) db.backupSnapshots = [];
  db.backupSnapshots.unshift(meta);
  if (db.backupSnapshots.length > 30) {
    const removed = db.backupSnapshots.splice(30);
    for (const r of removed) {
      const p = path.resolve(BACKUP_DIR, r.fileName);
      if (p.startsWith(BACKUP_DIR + path.sep) && fs.existsSync(p)) {
        try {
          fs.unlinkSync(p);
        } catch {
          // ignore cleanup failure
        }
      }
    }
  }
  return meta;
}

// Daily automatic backup snapshot check on startup
(() => {
  const today = new Date().toISOString().slice(0, 10);
  const hasToday = (db.backupSnapshots || []).some((b) => b.createdAt.slice(0, 10) === today);
  if (!hasToday) {
    try {
      createBackupSnapshotRecord('Scheduled', 'System Auto-Backup');
    } catch {
      // non-fatal on readonly fs
    }
  }
})();

const BLOB_KEY = 'markaz-db.json';
let pendingPersist: Promise<unknown> | null = null;

function netlifyStore() {
  return getStore({ name: 'markaz', consistency: 'strong' });
}

async function refreshFromBlobs() {
  try {
    const store = netlifyStore();
    const stored = (await store.get(BLOB_KEY, { type: 'json' })) as GroupDatabase | null;
    if (stored && typeof stored === 'object') {
      db = hydrateDatabaseCollections(stored);
    } else {
      pendingPersist = store.set(BLOB_KEY, JSON.stringify(db));
    }
  } catch (err) {
    console.error('[netlify] Failed to read database from Blobs:', err);
  }
}

function saveDatabase() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
  if (IS_NETLIFY) {
    try {
      pendingPersist = netlifyStore().set(BLOB_KEY, JSON.stringify(db));
    } catch (err) {
      console.error('[netlify] Failed to persist database to Blobs:', err);
    }
  }
}

function appendAudit(
  req: AuthenticatedRequest,
  module: string,
  action: string,
  details: string
) {
  db.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
    userId: req.authUser?.id || 'system',
    userName: req.authUser?.name || 'System',
    role: req.authUser?.role || 'owner',
    module,
    action,
    details,
  });
  if (db.auditLogs.length > 250) {
    db.auditLogs = db.auditLogs.slice(0, 250);
  }
}

function createUserSession(
  req: express.Request,
  userId: string,
  userName: string,
  role: UserRole,
  authMethod: 'fingerprint' | 'passcode' | 'preview',
  keepLoggedIn = true
) {
  const sessionId = `ses-${crypto.randomUUID().slice(0, 10)}`;
  const ua = (req.headers['user-agent'] || 'Unknown Device').slice(0, 90);
  const ip =
    ((req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1')
      .split(',')[0]
      .trim();

  const ttlMs = keepLoggedIn ? 30 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
  const now = Date.now();

  db.sessions.unshift({
    id: sessionId,
    userId,
    userName,
    role,
    authMethod,
    deviceLabel: ua,
    ipAddress: ip,
    createdAt: new Date(now).toISOString(),
    lastSeenAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttlMs).toISOString(),
    keepLoggedIn,
    revoked: false,
  });
  if (db.sessions.length > 50) db.sessions = db.sessions.slice(0, 50);
  saveDatabase();
  return {
    token: issueSessionToken(sessionId, userId),
    sessionId,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  if (IS_NETLIFY) {
    app.use(async (req, res, next) => {
      await refreshFromBlobs();
      if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
        const sendJson = res.json.bind(res);
        res.json = ((body: unknown) => {
          const pending = pendingPersist;
          if (!pending) return sendJson(body);
          pending
            .catch((err) => console.error('[netlify] Failed to persist database to Blobs:', err))
            .finally(() => sendJson(body));
          return res;
        }) as typeof res.json;
      }
      next();
    });
  }

  const requireAuth = buildAuthMiddleware(() => db);

  // Public health & auth status
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // Public Marketing Website Endpoint (Strictly sanitized public slice — never exposes PII, finance, or auth records)
  app.get('/api/public/site', (_req, res) => {
    const payload: PublicSitePayload = {
      brandName: db.settings.brandName,
      brandTagline: db.settings.brandTagline,
      logoDataUrl: db.settings.logoDataUrl || '',
      currencyLabel: db.settings.currencyLabel || 'PKR',
      cms: db.cms,
      liveStats: {
        activeUnits: db.businessUnits.filter((u) => u.active).length,
        availablePlots: db.plots.filter((p) => p.status === 'Available' || p.status === 'Hold').length,
        savedBlueprints: db.bagBlueprints.length,
        societiesCount: db.societies.length,
      },
    };
    res.json(payload);
  });

  // Public Quote & Inquiry Submission -> persists to websiteInquiries AND feeds Marketing CRM Lead pipeline
  app.post('/api/public/inquiry', (req, res) => {
    if (!db.cms.inquiriesEnabled) {
      res.status(403).json({ error: 'Online inquiry submissions are currently paused. Please call us directly.' });
      return;
    }
    const validation = validateInquiryPayload((req.body || {}) as Record<string, unknown>);
    if (!validation.valid || !validation.sanitized) {
      res.status(400).json({ error: validation.error || 'Invalid inquiry submission.' });
      return;
    }

    const { name, phone, email, division, subject, message } = validation.sanitized;
    const todayIso = new Date().toISOString().slice(0, 10);
    const normPhone = phone.replace(/\D/g, '').slice(-10);

    let linkedLead = db.leads.find((l) => l.phone.replace(/\D/g, '').slice(-10) === normPhone);
    if (!linkedLead) {
      linkedLead = {
        id: `ld-${crypto.randomUUID().slice(0, 8)}`,
        businessUnitId: 'unit-mkt',
        name,
        phone,
        source: 'Web Form',
        campaignId: 'cmp-1',
        interestedSociety: division === 'Real Estate' ? 'DHA Phase 9 Prism' : division,
        preferredSize: subject.slice(0, 48),
        budget: 0,
        assignedAgentId: 'u-agent-1',
        assignedAgentName: 'Bilal Ahmed',
        stage: 'New',
        score: 82,
        nextFollowUp: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
        notes: `[Public Website · ${division}] ${message}`,
        createdAt: todayIso,
      };
      db.leads.unshift(linkedLead);
    }

    const inquiry = {
      id: `inq-${crypto.randomUUID().slice(0, 8)}`,
      name,
      phone,
      email,
      division,
      subject,
      message,
      status: 'New' as const,
      linkedLeadId: linkedLead.id,
      createdAt: todayIso,
    };
    db.websiteInquiries.unshift(inquiry);
    if (db.websiteInquiries.length > 200) {
      db.websiteInquiries = db.websiteInquiries.slice(0, 200);
    }

    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      userId: 'public-web',
      userName: 'Public Website Visitor',
      role: 'owner',
      module: 'cms',
      action: 'PUBLIC_INQUIRY',
      details: `${name} (${division}) submitted quote request: ${subject}`,
    });
    saveDatabase();

    res.json({
      ok: true,
      inquiryId: inquiry.id,
      message: 'Inquiry received and routed to the division desk.',
    });
  });

  app.get('/api/auth/status', (_req, res) => {
    const claimed = isOwnerClaimedOrConfigured(db);
    const hasEnvPasscode = Boolean((process.env.OWNER_PASSCODE || '').trim());
    const enrolledFingerprints = db.webauthnCredentials.map((c) => ({
      id: c.id,
      userId: c.userId,
      deviceName: c.deviceName,
      createdAt: c.createdAt,
      lastUsedAt: c.lastUsedAt,
    }));
    res.json({
      ownerClaimed: claimed,
      hasEnvPasscode,
      fingerprintCount: enrolledFingerprints.length,
      users: db.users
        .filter((u) => u.active)
        .map((u) => ({
          id: u.id,
          name: u.name,
          role: u.role,
          hasFingerprint: enrolledFingerprints.some((f) => f.userId === u.id),
          hasPasscode: u.role === 'owner' ? claimed : Boolean(u.passcodeHash),
        })),
    });
  });

  // Set or rotate passcode (Owner can set for any staff user; non-owner only for self)
  app.post('/api/auth/set-user-passcode', requireAuth, (req: AuthenticatedRequest, res) => {
    const targetUserId = typeof req.body?.userId === 'string' ? req.body.userId : req.authUser!.id;
    const newPasscode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (newPasscode.length < 4 || newPasscode.length > 64) {
      res.status(400).json({ error: 'Passcode must be between 4 and 64 characters.' });
      return;
    }
    if (req.authUser!.role !== 'owner' && req.authUser!.id !== targetUserId) {
      res.status(403).json({ error: 'Only the Owner can assign passcodes to other staff members.' });
      return;
    }
    const targetUser = db.users.find((u) => u.id === targetUserId);
    if (!targetUser) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    const hashed = hashPasscode(newPasscode);
    if (targetUser.role === 'owner') {
      db.ownerAuth = {
        claimed: true,
        passcodeHash: hashed,
        claimedAt: db.ownerAuth.claimedAt || new Date().toISOString(),
      };
    } else {
      targetUser.passcodeHash = hashed;
    }
    appendAudit(req, 'admin', 'SET_USER_PASSCODE', `Updated passcode for ${targetUser.name} (${targetUser.role})`);
    saveDatabase();
    res.json({ ok: true });
  });

  // First-run owner claim (locks automatically once claimed or if OWNER_PASSCODE env is set)
  app.post('/api/auth/claim-owner', (req, res) => {
    if (isOwnerClaimedOrConfigured(db)) {
      res.status(409).json({ error: 'Owner passcode has already been claimed. Please sign in.' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 4) {
      res.status(400).json({ error: 'Passcode must be at least 4 characters.' });
      return;
    }
    db.ownerAuth = {
      claimed: true,
      passcodeHash: hashPasscode(passcode),
      claimedAt: new Date().toISOString(),
    };
    const owner = db.users.find((u) => u.role === 'owner')!;
    const { token, sessionId } = createUserSession(req, owner.id, owner.name, owner.role, 'passcode');
    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      userId: owner.id,
      userName: owner.name,
      role: owner.role,
      module: 'admin',
      action: 'OWNER_CLAIMED',
      details: 'Owner passcode configured and terminal claimed.',
    });
    saveDatabase();
    res.json({ token, sessionId, user: owner });
  });

  // Passcode login (supports email, phone, name, or userId across any device)
  app.post('/api/auth/login-passcode', (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    const rawIdentifier =
      typeof req.body?.identifier === 'string' && req.body.identifier.trim()
        ? req.body.identifier.trim()
        : typeof req.body?.userId === 'string' && req.body.userId.trim()
          ? req.body.userId.trim()
          : 'u-owner';
    const keepLoggedIn = req.body?.keepLoggedIn !== false;

    if (!passcode) {
      res.status(400).json({ error: 'Passcode is required.' });
      return;
    }

    const user = findUserByLoginIdentifier(db.users, rawIdentifier);
    if (!user) {
      res.status(404).json({ error: 'No account found for that email, phone, or account name.' });
      return;
    }
    if (!user.active) {
      res.status(403).json({ error: 'This account is suspended. Contact the administrator.' });
      return;
    }

    let valid = false;
    if (user.role === 'owner') {
      valid = verifyOwnerPasscode(passcode, db);
    } else if (user.passcodeHash) {
      valid = verifyPasscodeHash(passcode, user.passcodeHash);
    } else {
      res.status(401).json({
        error: 'No passcode is configured for this account yet. Ask the Owner to set a passcode in Security & Admin.',
      });
      return;
    }

    if (!valid) {
      res.status(401).json({ error: 'Invalid passcode. Access denied.' });
      return;
    }

    const { token, sessionId } = createUserSession(
      req,
      user.id,
      user.name,
      user.role,
      'passcode',
      keepLoggedIn
    );
    db.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      userId: user.id,
      userName: user.name,
      role: user.role,
      module: 'admin',
      action: 'LOGIN_PASSCODE',
      details: `Authenticated via passcode from ${req.ip}`,
    });
    saveDatabase();
    res.json({ token, sessionId, user: { ...user, passcodeHash: undefined } });
  });

  // WebAuthn Fingerprint Login
  app.post('/api/auth/webauthn/login-options', async (req, res) => {
    try {
      const userId = typeof req.body?.userId === 'string' ? req.body.userId : undefined;
      const result = await createWebAuthnLoginOptions(req, db, userId);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/auth/webauthn/login-verify', async (req, res) => {
    try {
      const { challengeId, response } = req.body || {};
      const { user, credential } = await verifyWebAuthnLogin({
        req,
        challengeId,
        response,
        db,
      });
      const { token, sessionId } = createUserSession(
        req,
        user.id,
        user.name,
        user.role,
        'fingerprint'
      );
      db.auditLogs.unshift({
        id: `aud-${crypto.randomUUID().slice(0, 8)}`,
        timestamp: new Date().toISOString(),
        userId: user.id,
        userName: user.name,
        role: user.role,
        module: 'admin',
        action: 'LOGIN_FINGERPRINT',
        details: `Biometric fingerprint unlock via ${credential.deviceName}`,
      });
      saveDatabase();
      res.json({ token, sessionId, user: { ...user, passcodeHash: undefined } });
    } catch (err) {
      res.status(401).json({ error: (err as Error).message });
    }
  });

  // WebAuthn Fingerprint Enrollment (requires active session)
  app.post('/api/auth/webauthn/register-options', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.authUser!;
      const result = await createWebAuthnRegistration(req, user, db);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/auth/webauthn/register-verify', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { challengeId, response, deviceName } = req.body || {};
      const record = await verifyWebAuthnRegistration({
        req,
        challengeId,
        response,
        deviceName: typeof deviceName === 'string' ? deviceName : 'Owner Fingerprint',
        db,
      });
      appendAudit(req, 'admin', 'ENROLL_FINGERPRINT', `Enrolled biometric passkey: ${record.deviceName}`);
      saveDatabase();
      res.json({
        credential: {
          id: record.id,
          deviceName: record.deviceName,
          createdAt: record.createdAt,
        },
      });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/auth/webauthn/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const idx = db.webauthnCredentials.findIndex(
      (c) => c.id === req.params.id && (c.userId === req.authUser!.id || req.authUser!.role === 'owner')
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Fingerprint passkey not found.' });
      return;
    }
    const [removed] = db.webauthnCredentials.splice(idx, 1);
    appendAudit(req, 'admin', 'REMOVE_FINGERPRINT', `Removed biometric passkey: ${removed.deviceName}`);
    saveDatabase();
    res.json({ ok: true });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    const s = db.sessions.find((item) => item.id === req.sessionId);
    if (s) s.revoked = true;
    saveDatabase();
    res.json({ ok: true });
  });

  // Bootstrap full scoped workspace data for authenticated user
  app.get('/api/bootstrap', requireAuth, (req: AuthenticatedRequest, res) => {
    const role = req.effectiveRole!;
    const uid = req.authUser!.id;
    const assignedUnitIds = req.authUser!.businessUnitIds || [];
    const restrictUnits = role !== 'owner' && assignedUnitIds.length > 0;
    const allowedUnitSet = new Set(assignedUnitIds);

    // Sanitize sensitive credential hashes before sending to client
    const safeDb: GroupDatabase = {
      ...db,
      ownerAuth: {
        claimed: db.ownerAuth.claimed,
        passcodeHash: null,
        claimedAt: db.ownerAuth.claimedAt,
      },
      businessUnits: restrictUnits
        ? db.businessUnits.filter((u) => allowedUnitSet.has(u.id))
        : db.businessUnits,
      users:
        role === 'client'
          ? [{ ...req.authUser!, passcodeHash: undefined }]
          : db.users.map((u) => ({ ...u, passcodeHash: undefined })),
      webauthnCredentials: db.webauthnCredentials.map((c) => ({ ...c, publicKey: '' })),
      sessions: role === 'client' ? [] : db.sessions,
      auditLogs: role === 'client' ? [] : db.auditLogs,
      bookings: filterRecordsForAgent(db.bookings, role, uid),
      leads: filterRecordsForAgent(db.leads, role, uid),
      commissions: filterRecordsForAgent(db.commissions, role, uid),
    };

    res.json({
      db: safeDb,
      currentUser: { ...req.authUser, passcodeHash: undefined },
      effectiveRole: role,
    });
  });

  // Group Approvals
  app.post(
    '/api/approvals/:id/decide',
    requireAuth,
    requirePermission('dashboard', 'view'),
    (req: AuthenticatedRequest, res) => {
      const role = req.effectiveRole!;
      if (role !== 'owner' && role !== 'manager') {
        res.status(403).json({ error: 'Only Owner or Business Manager can decide approvals.' });
        return;
      }
      const decision = req.body?.decision === 'Approved' ? 'Approved' : 'Rejected';
      const approval = db.approvals.find((a) => a.id === req.params.id);
      if (!approval) {
        res.status(404).json({ error: 'Approval request not found.' });
        return;
      }
      approval.status = decision;

      if (approval.targetEntityId) {
        if (approval.type === 'Commission Payout') {
          const com = db.commissions.find((c) => c.id === approval.targetEntityId);
          if (com && decision === 'Approved') {
            com.status = 'Paid';
            com.updatedAt = new Date().toISOString().slice(0, 10);
          }
        } else if (approval.type === 'Expense') {
          const exp = db.expenses.find((e) => e.id === approval.targetEntityId);
          if (exp && exp.status === 'Pending' && decision === 'Approved') {
            exp.status = 'Approved';
            const unit = db.businessUnits.find((u) => u.id === exp.businessUnitId);
            if (unit) {
              if (exp.paymentMode === 'Cash') unit.cashInHand = Math.max(0, unit.cashInHand - exp.amount);
              else unit.bankBalance = Math.max(0, unit.bankBalance - exp.amount);
            }
            const cashAcc = db.accounts.find((a) => a.id === (exp.paymentMode === 'Cash' ? 'acc-1001' : 'acc-1002'));
            const expAcc = db.accounts.find((a) => a.id === 'acc-5001');
            if (cashAcc) cashAcc.balance = Math.max(0, cashAcc.balance - exp.amount);
            if (expAcc) expAcc.balance += exp.amount;
          } else if (exp) {
            exp.status = decision;
          }
        } else if (approval.type === 'Purchase Order' && decision === 'Approved') {
          const mat = db.rawMaterials.find((m) => m.id === approval.targetEntityId);
          if (mat) {
            mat.stockQty += 500;
            mat.lastRestockedAt = new Date().toISOString().slice(0, 10);
          }
        }
      }

      appendAudit(req, 'dashboard', `APPROVAL_${decision.toUpperCase()}`, `${decision}: ${approval.title}`);
      saveDatabase();
      res.json({ ok: true, approval });
    }
  );

  // Tasks toggle & create
  app.post('/api/tasks', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.effectiveRole === 'client' || req.effectiveRole === 'partner') {
      res.status(403).json({ error: 'Read-only portal accounts cannot create internal tasks.' });
      return;
    }
    const { title, businessUnitId, assignedTo, dueDate, priority } = req.body || {};
    if (!title || typeof title !== 'string') {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }
    const task = {
      id: `tsk-${crypto.randomUUID().slice(0, 8)}`,
      businessUnitId: businessUnitId || 'unit-re',
      title: title.trim(),
      assignedTo: assignedTo || req.authUser!.name,
      dueDate: dueDate || new Date().toISOString().slice(0, 10),
      priority: priority || 'Medium',
      completed: false,
    };
    db.tasks.unshift(task);
    saveDatabase();
    res.json({ task });
  });

  app.patch('/api/tasks/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.effectiveRole === 'client' || req.effectiveRole === 'partner') {
      res.status(403).json({ error: 'Read-only portal accounts cannot update tasks.' });
      return;
    }
    const task = db.tasks.find((t) => t.id === req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    task.completed = Boolean(req.body?.completed);
    saveDatabase();
    res.json({ task });
  });

  // Real Estate: Hold/Release Plot
  app.patch(
    '/api/real-estate/plots/:id/status',
    requireAuth,
    requirePermission('real_estate', 'create'),
    (req: AuthenticatedRequest, res) => {
      const plot = db.plots.find((p) => p.id === req.params.id);
      if (!plot) {
        res.status(404).json({ error: 'Plot/unit not found.' });
        return;
      }
      const nextStatus = req.body?.status;
      if (!['Available', 'Hold', 'Booked', 'Sold', 'Cancelled', 'Transferred'].includes(nextStatus)) {
        res.status(400).json({ error: 'Invalid plot status.' });
        return;
      }
      plot.status = nextStatus;
      plot.holdExpiresAt = nextStatus === 'Hold' ? req.body?.holdExpiresAt || '2026-12-05' : undefined;
      appendAudit(req, 'real_estate', 'UPDATE_PLOT_STATUS', `${plot.unitNumber} -> ${nextStatus}`);
      saveDatabase();
      res.json({ plot });
    }
  );

  // Real Estate: Create Booking + Auto Installments + Commission + Receipt
  app.post(
    '/api/real-estate/bookings',
    requireAuth,
    requirePermission('real_estate', 'create'),
    (req: AuthenticatedRequest, res) => {
      const {
        plotId,
        clientId,
        clientName,
        clientCnic,
        clientPhone,
        clientAddress,
        nomineeName,
        nomineeRelation,
        discount,
        downPayment,
        months,
      } = req.body || {};

      const plot = db.plots.find((p) => p.id === plotId);
      if (!plot) {
        res.status(404).json({ error: 'Selected plot/unit not found.' });
        return;
      }
      if (plot.status === 'Booked' || plot.status === 'Sold') {
        res.status(409).json({ error: `${plot.unitNumber} is already ${plot.status}.` });
        return;
      }

      let resolvedClientId = clientId as string;
      if (!resolvedClientId) {
        if (!clientName || !clientPhone) {
          res.status(400).json({ error: 'Client name and phone are required.' });
          return;
        }
        const cleanName = String(clientName).trim();
        const cleanPhone = String(clientPhone).trim();
        const cleanCnic = String(clientCnic || '35202-0000000-0').trim();
        const cleanAddress = String(clientAddress || 'Lahore / Islamabad').trim();
        const newClient = {
          id: `cli-${crypto.randomUUID().slice(0, 8)}`,
          businessUnitId: plot.businessUnitId,
          name: cleanName,
          cnic: cleanCnic,
          phone: cleanPhone,
          nomineeName: String(nomineeName || 'Next of Kin').trim(),
          nomineeRelation: String(nomineeRelation || 'Family').trim(),
          address: cleanAddress,
          assignedAgentId: req.authUser!.id,
        };
        db.clients.unshift(newClient);
        db.customers.unshift({
          id: `cust-${crypto.randomUUID().slice(0, 8)}`,
          businessUnitId: plot.businessUnitId,
          name: cleanName,
          phone: cleanPhone,
          email: '',
          cnic: cleanCnic,
          address: cleanAddress,
          notes: `Plot booking: ${plot.unitNumber}`,
          createdAt: new Date().toISOString().slice(0, 10),
        });
        resolvedClientId = newClient.id;
      }

      const discAmt = Math.max(0, Math.round(Number(discount) || 0));
      const netPrice = Math.max(0, plot.price - discAmt);
      const downAmt = Math.max(0, Math.round(Number(downPayment) || Math.round(netPrice * 0.25)));
      const numMonths = Math.max(1, Math.min(60, Math.round(Number(months) || 12)));

      if (downAmt > netPrice) {
        res.status(400).json({ error: 'Down payment cannot exceed net sale price.' });
        return;
      }

      const bookingId = `bk-${crypto.randomUUID().slice(0, 8)}`;
      const bookingNo = `MRK-RE-2026-${104 + db.bookings.length}`;
      const todayIso = new Date().toISOString().slice(0, 10);
      const needsApproval = discAmt > plot.price * 0.03;

      const installments = generateInstallmentSchedule({
        bookingId,
        netPrice,
        downPayment: downAmt,
        months: numMonths,
        startDateIso: todayIso,
      });

      const booking = {
        id: bookingId,
        bookingNo,
        businessUnitId: plot.businessUnitId,
        societyId: plot.societyId,
        plotId: plot.id,
        clientId: resolvedClientId,
        agentId: req.authUser!.id,
        salePrice: plot.price,
        discount: discAmt,
        netPrice,
        downPayment: downAmt,
        months: numMonths,
        bookingDate: todayIso,
        status: needsApproval ? ('Pending Approval' as const) : ('Active' as const),
        installments,
      };

      plot.status = 'Booked';
      db.bookings.unshift(booking);

      if (downAmt > 0) {
        db.receipts.unshift({
          id: `rcp-${crypto.randomUUID().slice(0, 8)}`,
          receiptNo: `RCP-2026-${950 + db.receipts.length}`,
          businessUnitId: plot.businessUnitId,
          bookingId: booking.id,
          clientId: resolvedClientId,
          amount: downAmt,
          method: 'Bank Transfer',
          referenceNo: `BNK-${Math.floor(10000 + Math.random() * 89999)}`,
          date: todayIso,
          reconciled: true,
          notes: `Booking Down Payment for ${plot.unitNumber}`,
        });
      }

      const soc = db.societies.find((s) => s.id === plot.societyId);
      const comm = calculateCommission({
        salePrice: netPrice,
        societyCommissionPct: soc?.commissionRatePct ?? 3,
        agentSplitPct: 40,
      });

      db.commissions.unshift({
        id: `com-${crypto.randomUUID().slice(0, 8)}`,
        businessUnitId: plot.businessUnitId,
        bookingId: booking.id,
        agentId: req.authUser!.id,
        agentName: req.authUser!.name,
        receivableFromSociety: comm.receivableFromSociety,
        payableToAgent: comm.payableToAgent,
        status: 'Accrued',
        updatedAt: todayIso,
      });

      if (needsApproval) {
        db.approvals.unshift({
          id: `apr-${crypto.randomUUID().slice(0, 8)}`,
          businessUnitId: plot.businessUnitId,
          type: 'Discount',
          title: `Approve Discount (${discAmt.toLocaleString()} PKR) on ${plot.unitNumber}`,
          requestedBy: req.authUser!.name,
          amount: discAmt,
          date: todayIso,
          status: 'Pending',
          targetEntityId: booking.id,
          notes: 'Discount exceeds standard 3% threshold.',
        });
      }

      appendAudit(req, 'real_estate', 'CREATE_BOOKING', `Booked ${plot.unitNumber} (${bookingNo})`);
      saveDatabase();
      res.json({ booking });
    }
  );

  // Real Estate: Record Installment Receipt
  app.post(
    '/api/real-estate/receipts',
    requireAuth,
    requirePermission('real_estate', 'create'),
    (req: AuthenticatedRequest, res) => {
      const { bookingId, amount, method, referenceNo, notes } = req.body || {};
      const booking = db.bookings.find((b) => b.id === bookingId);
      if (!booking) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }
      const payAmt = Math.round(Number(amount) || 0);
      if (payAmt <= 0) {
        res.status(400).json({ error: 'Payment amount must be greater than zero.' });
        return;
      }

      let remaining = payAmt;
      for (const inst of booking.installments) {
        if (remaining <= 0) break;
        const due = inst.amount - inst.paidAmount;
        if (due > 0) {
          const applied = Math.min(due, remaining);
          inst.paidAmount += applied;
          remaining -= applied;
          inst.status = inst.paidAmount >= inst.amount ? 'Paid' : 'Partial';
        }
      }

      const receipt = {
        id: `rcp-${crypto.randomUUID().slice(0, 8)}`,
        receiptNo: `RCP-2026-${950 + db.receipts.length}`,
        businessUnitId: booking.businessUnitId,
        bookingId: booking.id,
        clientId: booking.clientId,
        amount: payAmt,
        method: method || 'Bank Transfer',
        referenceNo: referenceNo || `REF-${Date.now().toString().slice(-6)}`,
        date: new Date().toISOString().slice(0, 10),
        reconciled: true,
        notes: notes || 'Installment recovery payment',
      };
      db.receipts.unshift(receipt);

      const reUnit = db.businessUnits.find((u) => u.id === booking.businessUnitId);
      if (reUnit) {
        if (receipt.method === 'Cash') reUnit.cashInHand += payAmt;
        else reUnit.bankBalance += payAmt;
      }
      const cashAcc = db.accounts.find((a) => a.id === (receipt.method === 'Cash' ? 'acc-1001' : 'acc-1002'));
      const arAcc = db.accounts.find((a) => a.id === 'acc-1100');
      if (cashAcc) cashAcc.balance += payAmt;
      if (arAcc) arAcc.balance = Math.max(0, arAcc.balance - payAmt);

      appendAudit(req, 'real_estate', 'RECORD_RECEIPT', `${receipt.receiptNo} · PKR ${payAmt}`);
      saveDatabase();
      res.json({ receipt, booking });
    }
  );

  // WhatsApp / SMS reminder log
  app.post('/api/messages/send', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.effectiveRole === 'client' || req.effectiveRole === 'partner') {
      res.status(403).json({ error: 'Read-only portal accounts cannot dispatch messages.' });
      return;
    }
    const { channel, recipient, message } = req.body || {};
    if (!recipient || !message) {
      res.status(400).json({ error: 'Recipient and message text are required.' });
      return;
    }
    const log = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      channel: channel === 'SMS' ? ('SMS' as const) : ('WhatsApp' as const),
      recipient: String(recipient),
      message: String(message),
      sentAt: new Date().toISOString(),
    };
    db.messageLogs.unshift(log);
    appendAudit(req, 'marketing', 'SEND_MESSAGE', `${log.channel} to ${log.recipient}`);
    saveDatabase();
    res.json({ log });
  });

  // Marketing CRM: Create Lead (with duplicate phone check) & Update Stage
  app.post(
    '/api/crm/leads',
    requireAuth,
    requirePermission('marketing', 'create'),
    (req: AuthenticatedRequest, res) => {
      const { name, phone, source, interestedSociety, preferredSize, budget, notes } = req.body || {};
      if (!name || !phone) {
        res.status(400).json({ error: 'Lead name and phone are required.' });
        return;
      }
      const normPhone = String(phone).replace(/\D/g, '').slice(-10);
      const duplicate = db.leads.find((l) => l.phone.replace(/\D/g, '').slice(-10) === normPhone);
      if (duplicate && !req.body?.allowDuplicate) {
        res.status(409).json({
          error: `Duplicate lead detected for phone ${phone} (Existing: ${duplicate.name}, Stage: ${duplicate.stage}).`,
          duplicateId: duplicate.id,
        });
        return;
      }

      const lead = {
        id: `ld-${crypto.randomUUID().slice(0, 8)}`,
        businessUnitId: 'unit-mkt',
        name: String(name).trim(),
        phone: String(phone).trim(),
        source: source || 'WhatsApp',
        campaignId: 'cmp-1',
        interestedSociety: interestedSociety || 'Bahria Town Phase 8 Extension',
        preferredSize: preferredSize || '10 Marla',
        budget: Math.max(0, Number(budget) || 10000000),
        assignedAgentId: req.authUser!.role === 'agent' ? req.authUser!.id : 'u-agent-1',
        assignedAgentName: req.authUser!.role === 'agent' ? req.authUser!.name : 'Bilal Ahmed',
        stage: 'New' as const,
        score: 75,
        nextFollowUp: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
        notes: String(notes || 'New inquiry captured.'),
        createdAt: new Date().toISOString().slice(0, 10),
      };
      db.leads.unshift(lead);
      appendAudit(req, 'marketing', 'CREATE_LEAD', `${lead.name} (${lead.source})`);
      saveDatabase();
      res.json({ lead });
    }
  );

  app.patch(
    '/api/crm/leads/:id/stage',
    requireAuth,
    requirePermission('marketing', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const lead = db.leads.find((l) => l.id === req.params.id);
      if (!lead) {
        res.status(404).json({ error: 'Lead not found.' });
        return;
      }
      const stages = ['New', 'Contacted', 'Interested', 'Site Visit', 'Negotiation', 'Booked', 'Lost'];
      if (!stages.includes(req.body?.stage)) {
        res.status(400).json({ error: 'Invalid pipeline stage.' });
        return;
      }
      lead.stage = req.body.stage;
      if (typeof req.body?.notes === 'string') lead.notes = req.body.notes;
      appendAudit(req, 'marketing', 'LEAD_STAGE_CHANGE', `${lead.name} -> ${lead.stage}`);
      saveDatabase();
      res.json({ lead });
    }
  );

  // Shopping Bag Factory: Orders (First-time Blueprint Creation & Repeat Blueprint Reuse), Job Cards & Raw Material Restock
  app.post(
    '/api/bag-factory/orders',
    requireAuth,
    requirePermission('bag_factory', 'create'),
    (req: AuthenticatedRequest, res) => {
      const {
        customerName,
        customerPhone,
        bagType,
        sizeSpec,
        gsm,
        quantity,
        ratePerUnit,
        advancePaid,
        blueprintId,
        forceNewBlueprint,
        blueprint,
      } = req.body || {};
      if (!customerName || !quantity || !ratePerUnit) {
        res.status(400).json({ error: 'Customer name, quantity, and unit rate are required.' });
        return;
      }

      const cleanCustomer = String(customerName).trim();
      const cleanPhone = String(customerPhone || '+92-300-0000000').trim();
      const todayIso = new Date().toISOString().slice(0, 10);
      const qty = Math.max(100, Math.round(Number(quantity)));
      const rate = Math.max(1, Math.round(Number(ratePerUnit)));
      const total = qty * rate;

      // Resolve first-time vs repeat customer blueprint
      let matchedBlueprint: BagLayoutBlueprint | undefined = blueprintId
        ? db.bagBlueprints.find((b) => b.id === blueprintId)
        : undefined;

      if (!matchedBlueprint && !forceNewBlueprint) {
        const existingMatches = findCustomerBlueprints(db.bagBlueprints, cleanCustomer, cleanPhone);
        if (existingMatches.length > 0) {
          matchedBlueprint = existingMatches[0];
        }
      }

      let activeBlueprint: BagLayoutBlueprint;
      let isRepeatBlueprint = false;

      if (matchedBlueprint) {
        isRepeatBlueprint = true;
        matchedBlueprint.usageCount += 1;
        matchedBlueprint.lastUsedAt = todayIso;
        activeBlueprint = matchedBlueprint;
      } else {
        const bpInput = blueprint || {};
        const validTypes: BagLayoutBlueprint['bagType'][] = ['Paper', 'Non-Woven', 'Plastic', 'Cloth'];
        const resolvedBagType: BagLayoutBlueprint['bagType'] = validTypes.includes(bagType)
          ? bagType
          : validTypes.includes(bpInput.bagType)
            ? bpInput.bagType
            : 'Non-Woven';
        const validHandles: BagLayoutBlueprint['handleType'][] = ['D-Cut', 'Loop', 'Twisted Paper', 'Die-Cut'];
        const resolvedHandle: BagLayoutBlueprint['handleType'] = validHandles.includes(bpInput.handleType)
          ? bpInput.handleType
          : resolvedBagType === 'Paper'
            ? 'Twisted Paper'
            : 'Loop';
        const validPlacement: BagLayoutBlueprint['printPlacement'][] = ['Center', 'Top Crest', 'Full Pattern'];
        const resolvedPlacement: BagLayoutBlueprint['printPlacement'] = validPlacement.includes(
          bpInput.printPlacement
        )
          ? bpInput.printPlacement
          : 'Center';
        const widthIn = Math.max(4, Math.min(40, Number(bpInput.widthIn) || 14));
        const heightIn = Math.max(4, Math.min(40, Number(bpInput.heightIn) || 18));
        const gussetIn = Math.max(0, Math.min(16, Number(bpInput.gussetIn) ?? 4));
        const seqNum = String(db.bagBlueprints.length + 1).padStart(3, '0');

        activeBlueprint = {
          id: `blp-${crypto.randomUUID().slice(0, 8)}`,
          blueprintCode: `BLP-BAG-${seqNum}`,
          customerName: cleanCustomer,
          customerPhone: cleanPhone,
          bagType: resolvedBagType,
          widthIn,
          heightIn,
          gussetIn,
          gsm: Number(gsm) || 80,
          baseColor:
            typeof bpInput.baseColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(bpInput.baseColor)
              ? bpInput.baseColor
              : '#14532d',
          inkColor:
            typeof bpInput.inkColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(bpInput.inkColor)
              ? bpInput.inkColor
              : '#ffffff',
          handleType: resolvedHandle,
          printText: String(bpInput.printText || cleanCustomer.toUpperCase()).trim(),
          printPlacement: resolvedPlacement,
          sidesPrinted: bpInput.sidesPrinted === 'Single Side' ? 'Single Side' : 'Double Side',
          plateNo: String(bpInput.plateNo || `PLT-${seqNum}`).trim(),
          designNotes: String(
            bpInput.designNotes || 'First-time customer layout blueprint archived for repeat runs.'
          ).trim(),
          version: 'v1.0',
          usageCount: 1,
          createdAt: todayIso,
          lastUsedAt: todayIso,
        };
        db.bagBlueprints.unshift(activeBlueprint);
      }

      // Auto-register customer into Group Customer Directory if new
      const customerExists = db.customers.some(
        (c) => c.name.trim().toLowerCase() === cleanCustomer.toLowerCase()
      );
      if (!customerExists) {
        db.customers.unshift({
          id: `cust-${crypto.randomUUID().slice(0, 8)}`,
          businessUnitId: 'unit-bag',
          name: cleanCustomer,
          phone: cleanPhone,
          email: '',
          cnic: '',
          address: 'Lahore',
          notes: `Bag Factory customer · Blueprint ${activeBlueprint.blueprintCode}`,
          createdAt: todayIso,
        });
      }

      const orderId = `bo-${crypto.randomUUID().slice(0, 8)}`;
      const orderNo = `BAG-2026-${422 + db.bagOrders.length}`;

      const order = {
        id: orderId,
        orderNo,
        businessUnitId: 'unit-bag',
        customerName: cleanCustomer,
        customerPhone: cleanPhone,
        bagType: activeBlueprint.bagType,
        sizeSpec:
          sizeSpec ||
          `${activeBlueprint.widthIn}x${activeBlueprint.heightIn}${
            activeBlueprint.gussetIn > 0 ? `x${activeBlueprint.gussetIn}` : ''
          } in`,
        gsm: Number(gsm) || activeBlueprint.gsm || 80,
        color: activeBlueprint.baseColor,
        handleType: activeBlueprint.handleType,
        printingDesign: `${activeBlueprint.printText} (${activeBlueprint.sidesPrinted})`,
        artworkStatus: 'Sample Approved' as const,
        quantity: qty,
        ratePerUnit: rate,
        totalAmount: total,
        advancePaid: Math.min(total, Math.max(0, Math.round(Number(advancePaid) || 0))),
        materialCost: Math.round(total * 0.54),
        laborOverheadCost: Math.round(total * 0.16),
        deliveryDate:
          typeof req.body?.deliveryDate === 'string' && req.body.deliveryDate
            ? req.body.deliveryDate
            : new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
        status: 'In Production' as const,
        blueprintId: activeBlueprint.id,
        blueprintCode: activeBlueprint.blueprintCode,
        isRepeatBlueprint,
      };
      db.bagOrders.unshift(order);
      db.bagJobCards.unshift({
        id: `bj-${crypto.randomUUID().slice(0, 8)}`,
        jobNo: `JOB-BAG-${885 + db.bagJobCards.length}`,
        businessUnitId: 'unit-bag',
        orderId: order.id,
        customerName: order.customerName,
        stage: 'Cutting',
        plannedQty: qty,
        actualQty: 0,
        wastageQty: 0,
        shiftLeader: 'Riaz Ahmad (Shift A)',
        delayed: false,
        dueDate: order.deliveryDate,
      });

      appendAudit(
        req,
        'bag_factory',
        isRepeatBlueprint ? 'REPEAT_BAG_ORDER' : 'CREATE_BAG_ORDER_BLUEPRINT',
        `${orderNo} for ${order.customerName} using ${activeBlueprint.blueprintCode} (${
          isRepeatBlueprint ? `Repeat #${activeBlueprint.usageCount}` : '1st Time Blueprint'
        })`
      );
      saveDatabase();
      res.json({ order, blueprint: activeBlueprint, isRepeatBlueprint });
    }
  );

  app.patch(
    '/api/bag-factory/job-cards/:id/stage',
    requireAuth,
    requirePermission('bag_factory', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const card = db.bagJobCards.find((j) => j.id === req.params.id);
      if (!card) {
        res.status(404).json({ error: 'Job card not found.' });
        return;
      }
      const stages = ['Cutting', 'Printing', 'Stitching', 'Handle Fitting', 'Packing'];
      if (!stages.includes(req.body?.stage)) {
        res.status(400).json({ error: 'Invalid production stage.' });
        return;
      }
      card.stage = req.body.stage;
      if (typeof req.body?.actualQty === 'number') card.actualQty = req.body.actualQty;
      if (typeof req.body?.wastageQty === 'number') card.wastageQty = req.body.wastageQty;
      card.delayed = Boolean(req.body?.delayed ?? card.delayed);
      appendAudit(req, 'bag_factory', 'UPDATE_BAG_JOB', `${card.jobNo} -> ${card.stage}`);
      saveDatabase();
      res.json({ card });
    }
  );

  app.post(
    '/api/inventory/restock',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const role = req.effectiveRole!;
      if (!['owner', 'manager', 'supervisor', 'storekeeper'].includes(role)) {
        res.status(403).json({ error: 'Permission denied for inventory restock.' });
        return;
      }
      const { materialId, addQty } = req.body || {};
      const mat = db.rawMaterials.find((m) => m.id === materialId);
      if (!mat) {
        res.status(404).json({ error: 'Raw material not found.' });
        return;
      }
      const qty = Math.max(1, Math.round(Number(addQty) || 100));
      mat.stockQty += qty;
      mat.lastRestockedAt = new Date().toISOString().slice(0, 10);
      appendAudit(req, 'bag_factory', 'RESTOCK_MATERIAL', `Added ${qty} ${mat.unit} to ${mat.sku}`);
      saveDatabase();
      res.json({ material: mat });
    }
  );

  // Carpenter Factory (Q&A CNC): Orders, Multi-Unit Pricing, Payments, Job Cards & Live CNC Timer
  app.post(
    '/api/carpenter/orders',
    requireAuth,
    requirePermission('carpenter', 'create'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body || {};
      const replay = checkIdempotencyReplay(b.idempotencyKey);
      if (replay) {
        res.json(replay);
        return;
      }

      const cleanCustomer = String(b.customerName || '').trim();
      if (!cleanCustomer) {
        res.status(400).json({ error: 'Customer name is required.' });
        return;
      }
      const design = b.designId
        ? db.carpenterDesigns.find((d) => d.id === b.designId)
        : undefined;

      const validWorkTypes: CarpenterWorkType[] = [
        '2D CNC Cutting',
        '3D CNC Carving',
        'MDF Jali Design',
        'Door Design',
        'Wall Panels',
      ];
      const workType: CarpenterWorkType = validWorkTypes.includes(b.workType)
        ? b.workType
        : 'Door Design';

      const validStatuses: CarpenterOrderStatus[] = [
        'New Order',
        'Design Pending',
        'Design Completed',
        'Machine Processing',
        'Work Completed',
        'Delivered',
        'Payment Pending',
        'Survey',
        'Design Approved',
        'In Production',
        'Installing',
        'Completed',
      ];
      const orderStatus: CarpenterOrderStatus = validStatuses.includes(b.status)
        ? b.status
        : 'New Order';

      const measurementUnit = (['in', 'ft', 'mm', 'cm'].includes(b.measurementUnit)
        ? b.measurementUnit
        : 'in') as 'in' | 'ft' | 'mm' | 'cm';
      const pricingMode: 'Per Sq.ft' | 'Per Piece' =
        b.pricingMode === 'Per Piece' ? 'Per Piece' : 'Per Sq.ft';
      const wRaw = Math.max(0.1, Number(b.widthInput ?? b.widthIn) || design?.defaultWidthIn || 36);
      const hRaw = Math.max(0.1, Number(b.heightInput ?? b.heightIn) || design?.defaultHeightIn || 84);
      const thicknessMm = Math.max(1, Math.round(Number(b.thicknessMm) || 18));
      const qty = Math.max(1, Math.round(Number(b.quantity) || 1));
      const rateNum =
        Number(b.ratePerUnit) > 0
          ? Math.round(Number(b.ratePerUnit))
          : design?.ratePerSqFt || 2200;
      const additionalCharges = Math.max(0, Math.round(Number(b.additionalCharges) || 0));
      const discount = Math.max(0, Math.round(Number(b.discount) || 0));

      const hasOverride =
        b.priceOverrideAmount !== undefined &&
        b.priceOverrideAmount !== '' &&
        b.priceOverrideAmount !== null &&
        Number.isFinite(Number(b.priceOverrideAmount));
      let priceOverrideAmount: number | undefined;
      let priceAdjustmentReason: string | undefined;
      if (hasOverride) {
        if (!['owner', 'manager'].includes(req.effectiveRole!)) {
          res.status(403).json({
            error: 'Manual price override requires Owner or Manager authorization.',
          });
          return;
        }
        const reason = String(b.priceAdjustmentReason || '').trim();
        if (reason.length < 3) {
          res.status(400).json({
            error: 'Price adjustment reason is mandatory when overriding calculated price.',
          });
          return;
        }
        priceOverrideAmount = Math.max(0, Math.round(Number(b.priceOverrideAmount)));
        priceAdjustmentReason = reason.slice(0, 240);
      }

      // Optional design attachment validation (PNG, JPEG, WebP, or PDF < 1.5MB)
      let designAttachmentName: string | undefined;
      let designAttachmentDataUrl: string | undefined;
      if (typeof b.designAttachmentDataUrl === 'string' && b.designAttachmentDataUrl.length > 0) {
        const isSafeAttach =
          /^data:(image\/(png|jpeg|jpg|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.test(
            b.designAttachmentDataUrl
          );
        if (!isSafeAttach || b.designAttachmentDataUrl.length > 2_000_000) {
          res.status(400).json({
            error: 'Design attachment must be a valid PNG, JPEG, WebP, or PDF under 1.5 MB.',
          });
          return;
        }
        designAttachmentDataUrl = b.designAttachmentDataUrl;
        designAttachmentName = String(b.designAttachmentName || 'design-reference').slice(0, 80);
      }

      const lineItems = Array.isArray(b.lineItems) && b.lineItems.length > 0 ? b.lineItems : undefined;
      const calc = calculateCarpenterOrderPrice({
        widthIn: wRaw,
        heightIn: hRaw,
        measurementUnit,
        ratePerSqFt: design?.ratePerSqFt || rateNum,
        ratePerUnit: rateNum,
        pricingMode,
        quantity: qty,
        additionalCharges,
        discount,
        lineItems,
        priceOverrideAmount,
      });

      const todayIso = new Date().toISOString().slice(0, 10);
      const orderDate = typeof b.orderDate === 'string' && b.orderDate ? b.orderDate : todayIso;
      const deliveryDate =
        typeof b.deliveryDate === 'string' && b.deliveryDate
          ? b.deliveryDate
          : new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
      if (deliveryDate < orderDate) {
        res.status(400).json({ error: 'Delivery date cannot be earlier than order date.' });
        return;
      }

      const rawAdv = Math.max(0, Math.round(Number(b.advancePaid) || 0));
      const allowCreditCarryForward = Boolean(b.allowCreditCarryForward);
      if (rawAdv > calc.netAmount && !allowCreditCarryForward) {
        res.status(400).json({
          error: `Advance (PKR ${rawAdv.toLocaleString()}) exceeds order total (PKR ${calc.netAmount.toLocaleString()}). Confirm credit carry-forward or adjust amount.`,
        });
        return;
      }

      const cleanPhone = String(b.customerPhone || '+92-300-0000000').trim();
      const cleanAddress = String(b.siteAddress || 'Lahore').trim();
      const paymentMethod = resolveCncMethod(b.paymentMethod);

      // Link or auto-register customer with CUST-XXXX code
      const normPhone = cleanPhone.replace(/\D/g, '').slice(-10);
      let linkedCust =
        (b.customerId ? db.customers.find((c) => c.id === b.customerId) : undefined) ||
        db.customers.find(
          (c) =>
            c.businessUnitId === 'unit-carp' &&
            (c.name.trim().toLowerCase() === cleanCustomer.toLowerCase() ||
              (normPhone.length >= 7 && c.phone.replace(/\D/g, '').slice(-10) === normPhone))
        );
      if (!linkedCust) {
        const nextNum = db.customers.length + 1;
        linkedCust = {
          id: `cus-${crypto.randomUUID().slice(0, 8)}`,
          customerCode: `CUST-${String(nextNum).padStart(4, '0')}`,
          businessUnitId: 'unit-carp',
          name: cleanCustomer,
          phone: cleanPhone,
          email: '',
          cnic: '',
          address: cleanAddress,
          notes: `Q&A CNC · ${workType}`,
          creditBalance: 0,
          createdAt: orderDate,
        };
        db.customers.unshift(linkedCust);
      }

      const seqNum = String(db.carpenterOrders.length + 1).padStart(4, '0');
      const year = orderDate.slice(0, 4);
      const orderId = `co-${crypto.randomUUID().slice(0, 8)}`;
      const orderNo = `QACNC-${year}-${seqNum}`;
      const invoiceNo = `QACNC-INV-${year}-${seqNum}`;

      const advApplied = Math.min(calc.netAmount, rawAdv);
      const excessCredit = Math.max(0, rawAdv - calc.netAmount);
      if (excessCredit > 0) {
        linkedCust.creditBalance = (linkedCust.creditBalance || 0) + excessCredit;
      }

      const nowIso = new Date().toISOString();
      const order = {
        id: orderId,
        orderNo,
        invoiceNo,
        invoiceIssuedAt: orderDate,
        invoiceRevision: 1,
        businessUnitId: 'unit-carp',
        customerId: linkedCust.id,
        customerName: linkedCust.name,
        customerPhone: cleanPhone,
        siteAddress: cleanAddress,
        orderDate,
        workType,
        designId: design?.id || 'custom',
        designName: String(b.designName || design?.name || workType).trim(),
        designDescription: String(b.designDescription || design?.finish || '').trim(),
        designAttachmentName,
        designAttachmentDataUrl,
        material: String(b.material || design?.material || 'MDF').trim(),
        measurementUnit,
        widthInput: wRaw,
        heightInput: hRaw,
        widthIn: convertToInches(wRaw, measurementUnit),
        heightIn: convertToInches(hRaw, measurementUnit),
        thicknessMm,
        quantity: qty,
        pricingMode,
        ratePerUnit: rateNum,
        lineItems,
        additionalCharges,
        discount,
        priceOverrideAmount,
        priceAdjustmentReason,
        totalAmount: calc.netAmount,
        advancePaid: rawAdv,
        paymentStatus: computeOrderPaymentStatus(calc.netAmount, rawAdv),
        materialCost: Math.round(calc.netAmount * 0.44),
        machiningLaborCost: Math.round(calc.netAmount * 0.14),
        machineHoursSpent: 0,
        deliveryDate,
        actualDeliveryDate: orderStatus === 'Delivered' ? todayIso : undefined,
        installationCrew: String(b.installationCrew || 'Crew Alpha (Ustad Akram)').trim(),
        assignedOperator: String(b.assignedOperator || 'Ustad Akram').trim(),
        warrantyStatus: 'Active 12m' as const,
        status: orderStatus,
        statusHistory: [
          {
            fromStatus: 'Created' as const,
            toStatus: orderStatus,
            changedAt: nowIso,
            changedBy: req.authUser!.name,
            notes: priceAdjustmentReason
              ? `Created with authorized price override: ${priceAdjustmentReason}`
              : 'Order registered',
          },
        ],
        createdBy: req.authUser!.name,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.carpenterOrders.unshift(order);

      if (rawAdv > 0) {
        if (!Array.isArray(db.carpenterPayments)) db.carpenterPayments = [];
        db.carpenterPayments.unshift({
          id: `cpay-${crypto.randomUUID().slice(0, 8)}`,
          receiptNo: `CNC-RCP-${year}-${String(db.carpenterPayments.length + 1).padStart(3, '0')}`,
          businessUnitId: 'unit-carp',
          orderId: order.id,
          orderNo: order.orderNo,
          customerId: linkedCust.id,
          customerName: linkedCust.name,
          customerPhone: cleanPhone,
          date: orderDate,
          amount: rawAdv,
          method: paymentMethod,
          paymentType: rawAdv >= calc.netAmount ? 'Full' : 'Advance',
          referenceNo: typeof b.paymentReferenceNo === 'string' ? b.paymentReferenceNo.trim() : undefined,
          receivedBy: req.authUser!.name,
          notes:
            excessCredit > 0
              ? `Initial advance on ${orderNo} (PKR ${excessCredit.toLocaleString()} carried to customer credit)`
              : `Initial advance on ${orderNo} (${workType})`,
          idempotencyKey: typeof b.idempotencyKey === 'string' ? b.idempotencyKey : undefined,
          createdAt: nowIso,
        });
        const unit = db.businessUnits.find((u) => u.id === 'unit-carp');
        if (unit) {
          if (paymentMethod === 'Cash') unit.cashInHand += rawAdv;
          else unit.bankBalance += rawAdv;
        }
        const assetAcc = db.accounts.find((a) => a.id === (paymentMethod === 'Cash' ? 'acc-1001' : 'acc-1002'));
        const revAcc = db.accounts.find((a) => a.id === 'acc-4001');
        if (assetAcc) assetAcc.balance += advApplied;
        if (revAcc) revAcc.balance += advApplied;
      }

      db.carpenterJobCards.unshift({
        id: `cj-${crypto.randomUUID().slice(0, 8)}`,
        jobNo: `JOB-CRP-${505 + db.carpenterJobCards.length}`,
        businessUnitId: 'unit-carp',
        orderId: order.id,
        customerName: order.customerName,
        designCode: design?.designCode || workType.slice(0, 6).toUpperCase(),
        stage: 'Cutting',
        sheetUtilizationPct: 90.2,
        offcutSavedSqFt: 11.4,
        machineAssigned: db.cncMachines[0]?.name || 'Robotic CNC Router #1',
        dueDate: order.deliveryDate,
      });

      appendAudit(
        req,
        'carpenter',
        'CREATE_CARPENTER_ORDER',
        `${orderNo} (${workType} · PKR ${calc.netAmount}${priceAdjustmentReason ? ` · Override: ${priceAdjustmentReason}` : ''})`
      );
      saveDatabase();
      const payload = { order, customer: linkedCust };
      storeIdempotencyResponse(b.idempotencyKey, payload);
      res.json(payload);
    }
  );

  app.patch(
    '/api/carpenter/job-cards/:id/stage',
    requireAuth,
    requirePermission('carpenter', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const card = db.carpenterJobCards.find((j) => j.id === req.params.id);
      if (!card) {
        res.status(404).json({ error: 'Carpenter job card not found.' });
        return;
      }
      const stages = [
        'Cutting',
        'CNC Machining',
        'Assembly',
        'Polishing',
        'Quality Check',
        'Packing',
        'Delivery',
      ];
      if (!stages.includes(req.body?.stage)) {
        res.status(400).json({ error: 'Invalid carpenter job stage.' });
        return;
      }
      card.stage = req.body.stage;
      appendAudit(req, 'carpenter', 'UPDATE_CARPENTER_JOB', `${card.jobNo} -> ${card.stage}`);
      saveDatabase();
      res.json({ card });
    }
  );

  app.patch(
    '/api/carpenter/machines/:id',
    requireAuth,
    requirePermission('carpenter', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const machine = db.cncMachines.find((m) => m.id === req.params.id);
      if (!machine) {
        res.status(404).json({ error: 'CNC machine not found.' });
        return;
      }
      const allowed = ['Running', 'Idle', 'Maintenance', 'Downtime'];
      if (req.body?.status && allowed.includes(req.body.status)) {
        machine.status = req.body.status;
      }
      if (typeof req.body?.lastDowntimeReason === 'string') {
        machine.lastDowntimeReason = req.body.lastDowntimeReason;
      }
      appendAudit(req, 'carpenter', 'MACHINE_STATUS', `${machine.name} -> ${machine.status}`);
      saveDatabase();
      res.json({ machine });
    }
  );

  // Accounting: Post Double-Entry Journal or Reversal
  app.post(
    '/api/accounting/journals',
    requireAuth,
    requirePermission('accounting', 'create'),
    (req: AuthenticatedRequest, res) => {
      const { businessUnitId, description, reference, isInterBusiness, lines } = req.body || {};
      if (!description || !Array.isArray(lines) || lines.length < 2) {
        res.status(400).json({ error: 'Description and at least 2 journal lines are required.' });
        return;
      }
      const check = validateJournalBalance({ lines });
      if (!check.balanced) {
        res.status(400).json({
          error: `Journal must balance (Debits PKR ${check.totalDebit} !== Credits PKR ${check.totalCredit}).`,
        });
        return;
      }
      const entry = {
        id: `jrn-${crypto.randomUUID().slice(0, 8)}`,
        entryNo: `JV-2026-${416 + db.journals.length}`,
        businessUnitId: businessUnitId || 'unit-re',
        date: new Date().toISOString().slice(0, 10),
        description: String(description).trim(),
        reference: String(reference || 'MANUAL'),
        isInterBusiness: Boolean(isInterBusiness),
        lines,
        createdBy: req.authUser!.name,
      };
      db.journals.unshift(entry);
      for (const l of lines) {
        const acc = db.accounts.find((a) => a.id === l.accountId);
        if (acc) {
          const isDebitNormal = acc.type === 'Asset' || acc.type === 'Expense';
          acc.balance += isDebitNormal ? l.debit - l.credit : l.credit - l.debit;
        }
      }
      appendAudit(req, 'accounting', 'POST_JOURNAL', `${entry.entryNo} · PKR ${check.totalDebit}`);
      saveDatabase();
      res.json({ entry });
    }
  );

  app.post(
    '/api/accounting/journals/:id/reverse',
    requireAuth,
    requirePermission('accounting', 'create'),
    (req: AuthenticatedRequest, res) => {
      const original = db.journals.find((j) => j.id === req.params.id);
      if (!original) {
        res.status(404).json({ error: 'Journal entry not found.' });
        return;
      }
      if (original.reversedByEntryId) {
        res.status(409).json({ error: 'Journal entry has already been reversed.' });
        return;
      }
      const revId = `jrn-${crypto.randomUUID().slice(0, 8)}`;
      const reversal = {
        id: revId,
        entryNo: `JV-REV-${416 + db.journals.length}`,
        businessUnitId: original.businessUnitId,
        date: new Date().toISOString().slice(0, 10),
        description: `Reversal of ${original.entryNo}: ${original.description}`,
        reference: original.entryNo,
        isInterBusiness: original.isInterBusiness,
        lines: original.lines.map((l) => ({
          accountId: l.accountId,
          accountName: l.accountName,
          debit: l.credit,
          credit: l.debit,
        })),
        createdBy: req.authUser!.name,
      };
      original.reversedByEntryId = revId;
      db.journals.unshift(reversal);
      for (const l of reversal.lines) {
        const acc = db.accounts.find((a) => a.id === l.accountId);
        if (acc) {
          const isDebitNormal = acc.type === 'Asset' || acc.type === 'Expense';
          acc.balance += isDebitNormal ? l.debit - l.credit : l.credit - l.debit;
        }
      }
      appendAudit(req, 'accounting', 'REVERSE_JOURNAL', `Reversed ${original.entryNo} -> ${reversal.entryNo}`);
      saveDatabase();
      res.json({ reversal });
    }
  );

  // HR: Toggle Attendance
  app.patch(
    '/api/hr/employees/:id/attendance',
    requireAuth,
    requirePermission('hr', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const emp = db.employees.find((e) => e.id === req.params.id);
      if (!emp) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }
      const allowed = ['Present', 'Late', 'Leave', 'Absent'];
      if (!allowed.includes(req.body?.status)) {
        res.status(400).json({ error: 'Invalid attendance status.' });
        return;
      }
      emp.attendanceStatusToday = req.body.status;
      emp.checkInTime =
        req.body.status === 'Present' || req.body.status === 'Late'
          ? new Date().toTimeString().slice(0, 5)
          : undefined;
      appendAudit(req, 'hr', 'UPDATE_ATTENDANCE', `${emp.name} -> ${emp.attendanceStatusToday}`);
      saveDatabase();
      res.json({ employee: emp });
    }
  );

  // HR: Add Employee & Manage Advance/Loan
  app.post(
    '/api/hr/employees',
    requireAuth,
    requirePermission('hr', 'create'),
    (req: AuthenticatedRequest, res) => {
      const { name, designation, businessUnitId, role, payType, baseSalary } = req.body || {};
      if (!name || !designation) {
        res.status(400).json({ error: 'Employee name and designation are required.' });
        return;
      }
      const emp = {
        id: `emp-${crypto.randomUUID().slice(0, 8)}`,
        businessUnitId: businessUnitId || 'unit-re',
        name: String(name).trim(),
        designation: String(designation).trim(),
        role: (['owner', 'manager', 'agent', 'accountant', 'supervisor', 'storekeeper', 'partner'].includes(role)
          ? role
          : 'agent') as UserRole,
        payType: (['Fixed Monthly', 'Piece Rate', 'Base + Commission'].includes(payType)
          ? payType
          : 'Fixed Monthly') as 'Fixed Monthly' | 'Piece Rate' | 'Base + Commission',
        baseSalary: Math.max(0, Math.round(Number(baseSalary) || 45000)),
        pieceOrCommissionEarned: 0,
        advanceBalance: 0,
        attendanceStatusToday: 'Present' as const,
        checkInTime: new Date().toTimeString().slice(0, 5),
      };
      db.employees.unshift(emp);
      appendAudit(req, 'hr', 'ADD_EMPLOYEE', `Onboarded ${emp.name} (${emp.designation})`);
      saveDatabase();
      res.json({ employee: emp });
    }
  );

  app.post(
    '/api/hr/employees/:id/advance',
    requireAuth,
    requirePermission('hr', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const emp = db.employees.find((e) => e.id === req.params.id);
      if (!emp) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }
      const amount = Math.round(Number(req.body?.amount) || 0);
      const mode = req.body?.mode === 'repay' ? 'repay' : 'issue';
      if (amount <= 0) {
        res.status(400).json({ error: 'Amount must be greater than zero.' });
        return;
      }
      if (mode === 'issue') {
        emp.advanceBalance += amount;
      } else {
        emp.advanceBalance = Math.max(0, emp.advanceBalance - amount);
      }
      appendAudit(
        req,
        'hr',
        mode === 'issue' ? 'ISSUE_ADVANCE' : 'REPAY_ADVANCE',
        `${emp.name}: PKR ${amount} (Balance: PKR ${emp.advanceBalance})`
      );
      saveDatabase();
      res.json({ employee: emp });
    }
  );

  // Accounting: Submit Expense Voucher (auto-routes >= 50,000 PKR to Pending Approvals)
  app.post(
    '/api/accounting/expenses',
    requireAuth,
    requirePermission('accounting', 'create'),
    (req: AuthenticatedRequest, res) => {
      const { businessUnitId, category, vendor, amount, paymentMode, notes } = req.body || {};
      const amt = Math.round(Number(amount) || 0);
      if (!category || !vendor || amt <= 0) {
        res.status(400).json({ error: 'Category, vendor, and positive amount are required.' });
        return;
      }
      const unitId = String(businessUnitId || 'unit-re');
      const todayIso = new Date().toISOString().slice(0, 10);
      const threshold = db.settings?.approvalThresholdPkr || 50_000;
      const needsApproval = amt >= threshold && req.effectiveRole !== 'owner';
      const expenseId = `exp-${crypto.randomUUID().slice(0, 8)}`;

      const expense = {
        id: expenseId,
        expenseNo: `EXP-${todayIso.slice(0, 4)}-${String(db.expenses.length + 1).padStart(4, '0')}`,
        businessUnitId: unitId,
        date: todayIso,
        category: String(category).trim(),
        vendor: String(vendor).trim(),
        amount: amt,
        paymentMode: resolveCncMethod(paymentMode),
        status: needsApproval ? ('Pending' as const) : ('Approved' as const),
        notes: String(notes || 'Operational voucher'),
        createdBy: req.authUser!.name,
      };
      db.expenses.unshift(expense);

      if (needsApproval) {
        db.approvals.unshift({
          id: `apr-${crypto.randomUUID().slice(0, 8)}`,
          businessUnitId: unitId,
          type: 'Expense',
          title: `Expense: ${expense.category} — ${expense.vendor}`,
          requestedBy: req.authUser!.name,
          amount: amt,
          date: todayIso,
          status: 'Pending',
          targetEntityId: expense.id,
          notes: expense.notes,
        });
      } else {
        const unit = db.businessUnits.find((u) => u.id === unitId);
        if (unit) {
          if (expense.paymentMode === 'Cash') unit.cashInHand = Math.max(0, unit.cashInHand - amt);
          else unit.bankBalance = Math.max(0, unit.bankBalance - amt);
        }
        const cashAcc = db.accounts.find((a) => a.id === (expense.paymentMode === 'Cash' ? 'acc-1001' : 'acc-1002'));
        const expAcc = db.accounts.find((a) => a.id === 'acc-5001');
        if (cashAcc) cashAcc.balance = Math.max(0, cashAcc.balance - amt);
        if (expAcc) expAcc.balance += amt;
      }

      appendAudit(req, 'accounting', 'CREATE_EXPENSE', `${expense.category} (${expense.vendor}) · PKR ${amt} [${expense.status}]`);
      saveDatabase();
      res.json({ expense });
    }
  );

  // Real Estate: Add Society, Add Plot Unit, Bulk CSV Import
  app.post(
    '/api/real-estate/societies',
    requireAuth,
    requirePermission('real_estate', 'create'),
    (req: AuthenticatedRequest, res) => {
      const { name, location, developer, nocStatus, commissionRatePct, blocks } = req.body || {};
      if (!name || !location) {
        res.status(400).json({ error: 'Society name and location are required.' });
        return;
      }
      const society = {
        id: `soc-${crypto.randomUUID().slice(0, 8)}`,
        businessUnitId: 'unit-re',
        name: String(name).trim(),
        location: String(location).trim(),
        developer: String(developer || 'Partner Developer').trim(),
        nocStatus: nocStatus === 'Under Process' ? ('Under Process' as const) : ('Approved' as const),
        commissionRatePct: Math.max(0.5, Math.min(20, Number(commissionRatePct) || 3)),
        blocks: Array.isArray(blocks) && blocks.length > 0
          ? blocks.map((b) => String(b).trim()).filter(Boolean)
          : ['Block A', 'Block B'],
        documents: [
          {
            name: 'Master Price List & Map',
            version: 'v1.0',
            updatedAt: new Date().toISOString().slice(0, 10),
          },
        ],
      };
      db.societies.push(society);
      appendAudit(req, 'real_estate', 'ADD_SOCIETY', `Registered society ${society.name}`);
      saveDatabase();
      res.json({ society });
    }
  );

  app.post(
    '/api/real-estate/plots',
    requireAuth,
    requirePermission('real_estate', 'create'),
    (req: AuthenticatedRequest, res) => {
      const { societyId, block, unitNumber, itemType, sizeLabel, category, price } = req.body || {};
      if (!societyId || !unitNumber || !price) {
        res.status(400).json({ error: 'Society, unit number, and price are required.' });
        return;
      }
      const plot = {
        id: `plt-${crypto.randomUUID().slice(0, 8)}`,
        businessUnitId: 'unit-re',
        societyId: String(societyId),
        block: String(block || 'Block A').trim(),
        unitNumber: String(unitNumber).trim(),
        itemType: (['Plot', 'File', 'Apartment', 'Shop', 'Commercial'].includes(itemType) ? itemType : 'Plot') as
          | 'Plot'
          | 'File'
          | 'Apartment'
          | 'Shop'
          | 'Commercial',
        sizeLabel: String(sizeLabel || '10 Marla').trim(),
        category: (['General', 'Corner', 'Park Facing', 'Main Boulevard'].includes(category)
          ? category
          : 'General') as 'General' | 'Corner' | 'Park Facing' | 'Main Boulevard',
        price: Math.max(100000, Math.round(Number(price))),
        status: 'Available' as const,
      };
      db.plots.unshift(plot);
      appendAudit(req, 'real_estate', 'ADD_PLOT_UNIT', `Added ${plot.unitNumber} (${plot.sizeLabel})`);
      saveDatabase();
      res.json({ plot });
    }
  );

  app.post(
    '/api/real-estate/plots/import',
    requireAuth,
    requirePermission('real_estate', 'create'),
    (req: AuthenticatedRequest, res) => {
      const { societyId, rows } = req.body || {};
      if (!societyId || !Array.isArray(rows) || rows.length === 0) {
        res.status(400).json({ error: 'Society and at least one inventory row are required.' });
        return;
      }
      let addedCount = 0;
      for (const row of rows.slice(0, 100)) {
        const unitNum = String(row?.unitNumber || '').trim();
        const priceNum = Math.round(Number(row?.price) || 0);
        if (!unitNum || priceNum <= 0) continue;
        db.plots.unshift({
          id: `plt-${crypto.randomUUID().slice(0, 8)}`,
          businessUnitId: 'unit-re',
          societyId: String(societyId),
          block: String(row.block || 'Block A').trim(),
          unitNumber: unitNum,
          itemType: 'Plot',
          sizeLabel: String(row.sizeLabel || '10 Marla').trim(),
          category: 'General',
          price: priceNum,
          status: 'Available',
        });
        addedCount++;
      }
      if (addedCount === 0) {
        res.status(400).json({ error: 'No valid rows found in CSV import.' });
        return;
      }
      appendAudit(req, 'real_estate', 'BULK_IMPORT_PLOTS', `Imported ${addedCount} plots into inventory`);
      saveDatabase();
      res.json({ addedCount });
    }
  );

  // Real Estate: Booking Transfer, Cancel, Installment Promise-to-Pay, Commission Payout
  app.post(
    '/api/real-estate/bookings/:id/transfer',
    requireAuth,
    requirePermission('real_estate', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const booking = db.bookings.find((b) => b.id === req.params.id);
      if (!booking) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }
      const { newClientName, newClientCnic, newClientPhone, transferFee } = req.body || {};
      if (!newClientName || !newClientPhone) {
        res.status(400).json({ error: 'New transferee name and phone are required.' });
        return;
      }
      const newClient = {
        id: `cli-${crypto.randomUUID().slice(0, 8)}`,
        businessUnitId: booking.businessUnitId,
        name: String(newClientName).trim(),
        cnic: String(newClientCnic || '35202-0000000-0').trim(),
        phone: String(newClientPhone).trim(),
        nomineeName: 'Next of Kin',
        nomineeRelation: 'Family',
        address: 'Transfer Record',
        assignedAgentId: booking.agentId,
      };
      db.clients.unshift(newClient);
      booking.clientId = newClient.id;
      booking.status = 'Transferred';
      const plot = db.plots.find((p) => p.id === booking.plotId);
      if (plot) plot.status = 'Transferred';
      const fee = Math.max(0, Math.round(Number(transferFee) || 0));
      if (fee > 0) {
        const reUnit = db.businessUnits.find((u) => u.id === booking.businessUnitId);
        if (reUnit) reUnit.bankBalance += fee;
      }
      appendAudit(req, 'real_estate', 'TRANSFER_BOOKING', `${booking.bookingNo} transferred to ${newClient.name} (Fee: PKR ${fee})`);
      saveDatabase();
      res.json({ booking, client: newClient });
    }
  );

  app.post(
    '/api/real-estate/bookings/:id/cancel',
    requireAuth,
    requirePermission('real_estate', 'approve'),
    (req: AuthenticatedRequest, res) => {
      const booking = db.bookings.find((b) => b.id === req.params.id);
      if (!booking) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }
      booking.status = 'Cancelled';
      const plot = db.plots.find((p) => p.id === booking.plotId);
      if (plot) plot.status = 'Available';
      appendAudit(req, 'real_estate', 'CANCEL_BOOKING', `Cancelled ${booking.bookingNo}; unit released to Available`);
      saveDatabase();
      res.json({ booking });
    }
  );

  app.patch(
    '/api/real-estate/bookings/:bookingId/installments/:instId/promise',
    requireAuth,
    requirePermission('real_estate', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const booking = db.bookings.find((b) => b.id === req.params.bookingId);
      const inst = booking?.installments.find((i) => i.id === req.params.instId);
      if (!booking || !inst) {
        res.status(404).json({ error: 'Installment record not found.' });
        return;
      }
      const ptpDate = typeof req.body?.promiseToPayDate === 'string' ? req.body.promiseToPayDate.trim() : '';
      if (!ptpDate) {
        res.status(400).json({ error: 'Promise-to-pay date is required.' });
        return;
      }
      inst.promiseToPayDate = ptpDate;
      inst.lastReminderAt = new Date().toISOString().slice(0, 10);
      appendAudit(req, 'real_estate', 'PROMISE_TO_PAY', `${booking.bookingNo} ${inst.title} -> PTP ${ptpDate}`);
      saveDatabase();
      res.json({ installment: inst });
    }
  );

  app.post(
    '/api/real-estate/commissions/:id/payout',
    requireAuth,
    requirePermission('real_estate', 'approve'),
    (req: AuthenticatedRequest, res) => {
      const com = db.commissions.find((c) => c.id === req.params.id);
      if (!com) {
        res.status(404).json({ error: 'Commission entry not found.' });
        return;
      }
      com.status = 'Paid';
      com.updatedAt = new Date().toISOString().slice(0, 10);
      const reUnit = db.businessUnits.find((u) => u.id === com.businessUnitId);
      if (reUnit) reUnit.bankBalance = Math.max(0, reUnit.bankBalance - com.payableToAgent);
      const bankAcc = db.accounts.find((a) => a.id === 'acc-1002');
      const payAcc = db.accounts.find((a) => a.id === 'acc-2001');
      if (bankAcc) bankAcc.balance = Math.max(0, bankAcc.balance - com.payableToAgent);
      if (payAcc) payAcc.balance = Math.max(0, payAcc.balance - com.payableToAgent);
      appendAudit(req, 'real_estate', 'PAY_COMMISSION', `Paid PKR ${com.payableToAgent} to ${com.agentName}`);
      saveDatabase();
      res.json({ commission: com });
    }
  );

  // Bag Factory & Carpenter Order Updates (Status, Payment Collection, Crew, Partner Ledger)
  app.patch(
    '/api/bag-factory/orders/:id',
    requireAuth,
    requirePermission('bag_factory', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const order = db.bagOrders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Bag order not found.' });
        return;
      }
      const b = req.body || {};
      const validStatuses = ['Quoted', 'In Production', 'Ready', 'Delivered'];
      if (b.status && validStatuses.includes(b.status)) {
        order.status = b.status;
      }
      const prevQty = order.quantity;
      const prevRate = order.ratePerUnit;
      if (typeof b.customerName === 'string' && b.customerName.trim()) {
        order.customerName = b.customerName.trim().slice(0, 120);
      }
      if (typeof b.customerPhone === 'string') {
        order.customerPhone = b.customerPhone.trim().slice(0, 40) || order.customerPhone;
      }
      if (typeof b.bagType === 'string' && ['Paper', 'Non-Woven', 'Plastic', 'Cloth'].includes(b.bagType)) {
        order.bagType = b.bagType as (typeof order.bagType);
      }
      if (typeof b.sizeSpec === 'string' && b.sizeSpec.trim()) {
        order.sizeSpec = b.sizeSpec.trim().slice(0, 60);
      }
      if (b.gsm !== undefined && Number(b.gsm) > 0) {
        order.gsm = Math.round(Number(b.gsm));
      }
      if (b.quantity !== undefined && Number(b.quantity) > 0) {
        order.quantity = Math.max(100, Math.round(Number(b.quantity)));
      }
      if (b.ratePerUnit !== undefined && Number(b.ratePerUnit) > 0) {
        order.ratePerUnit = Math.max(1, Math.round(Number(b.ratePerUnit)));
      }
      if (typeof b.deliveryDate === 'string' && b.deliveryDate) {
        order.deliveryDate = b.deliveryDate;
      }
      if (order.quantity !== prevQty || order.ratePerUnit !== prevRate) {
        order.totalAmount = order.quantity * order.ratePerUnit;
        order.materialCost = Math.round(order.totalAmount * 0.54);
        order.laborOverheadCost = Math.round(order.totalAmount * 0.16);
        order.advancePaid = Math.min(order.advancePaid, order.totalAmount);
        const job = db.bagJobCards.find((j) => j.orderId === order.id);
        if (job) {
          job.customerName = order.customerName;
          job.plannedQty = order.quantity;
          job.actualQty = Math.min(job.actualQty, order.quantity);
          job.dueDate = order.deliveryDate;
        }
      } else {
        const job = db.bagJobCards.find((j) => j.orderId === order.id);
        if (job) {
          job.customerName = order.customerName;
          job.dueDate = order.deliveryDate;
        }
      }
      const addPayment = Math.max(0, Math.round(Number(b.addPayment) || 0));
      if (addPayment > 0) {
        const capped = Math.min(addPayment, Math.max(0, order.totalAmount - order.advancePaid));
        order.advancePaid += capped;
        const unit = db.businessUnits.find((u) => u.id === order.businessUnitId);
        if (unit) unit.bankBalance += capped;
      }
      appendAudit(req, 'bag_factory', 'UPDATE_BAG_ORDER', `${order.orderNo} (${order.status}, Total: PKR ${order.totalAmount}, Paid: PKR ${order.advancePaid})`);
      saveDatabase();
      res.json({ order });
    }
  );

  app.delete(
    '/api/bag-factory/orders/:id',
    requireAuth,
    requirePermission('bag_factory', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const idx = db.bagOrders.findIndex((o) => o.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Bag order not found.' });
        return;
      }
      const [order] = db.bagOrders.splice(idx, 1);
      const unit = db.businessUnits.find((u) => u.id === order.businessUnitId);
      if (unit && order.advancePaid > 0) {
        unit.bankBalance = Math.max(0, unit.bankBalance - order.advancePaid);
      }
      db.bagJobCards = db.bagJobCards.filter((j) => j.orderId !== order.id);
      appendAudit(
        req,
        'bag_factory',
        'DELETE_BAG_ORDER',
        `${order.orderNo} (${order.customerName}) deleted; PKR ${order.advancePaid} collections reversed`
      );
      saveDatabase();
      res.json({ ok: true });
    }
  );

  function recordCarpenterOrderPayment(
    req: AuthenticatedRequest,
    order: (typeof db.carpenterOrders)[number],
    params: {
      amount: number;
      method: CarpenterPaymentMethod;
      paymentType?: 'Advance' | 'Partial' | 'Balance' | 'Full' | 'Credit Adjustment' | 'Refund';
      referenceNo?: string;
      receivedBy?: string;
      notes?: string;
      date?: string;
      allowCreditCarryForward?: boolean;
      idempotencyKey?: string;
    }
  ) {
    const rawAmt = Math.round(params.amount);
    if (rawAmt <= 0) {
      return { ok: false as const, status: 400, error: 'Payment amount must be greater than zero.' };
    }
    if (
      params.idempotencyKey &&
      (db.carpenterPayments || []).some((p) => p.idempotencyKey === params.idempotencyKey)
    ) {
      const existing = (db.carpenterPayments || []).find(
        (p) => p.idempotencyKey === params.idempotencyKey
      )!;
      return { ok: true as const, order, payment: existing, duplicateReplay: true };
    }

    const isRefund = params.paymentType === 'Refund';
    if (isRefund) {
      if (rawAmt > order.advancePaid) {
        return { ok: false as const, status: 400, error: 'Refund exceeds collected amount on this order.' };
      }
      order.advancePaid = Math.max(0, order.advancePaid - rawAmt);
    } else {
      const remainingDue = Math.max(0, order.totalAmount - order.advancePaid);
      if (rawAmt > remainingDue && !params.allowCreditCarryForward) {
        return {
          ok: false as const,
          status: 400,
          error: `Payment PKR ${rawAmt.toLocaleString()} exceeds remaining balance (PKR ${remainingDue.toLocaleString()}). Confirm credit carry-forward or adjust amount.`,
        };
      }
      const excess = Math.max(0, rawAmt - remainingDue);
      order.advancePaid += rawAmt;
      if (excess > 0) {
        const cust = db.customers.find(
          (c) =>
            c.id === order.customerId ||
            (c.businessUnitId === 'unit-carp' &&
              c.name.trim().toLowerCase() === order.customerName.trim().toLowerCase())
        );
        if (cust) cust.creditBalance = (cust.creditBalance || 0) + excess;
      }
    }

    order.paymentStatus = computeOrderPaymentStatus(order.totalAmount, order.advancePaid);
    order.updatedAt = new Date().toISOString();

    const payDate =
      typeof params.date === 'string' && params.date
        ? params.date
        : new Date().toISOString().slice(0, 10);
    if (!Array.isArray(db.carpenterPayments)) db.carpenterPayments = [];
    const effectiveType =
      params.paymentType ||
      (order.advancePaid >= order.totalAmount ? 'Full' : 'Partial');
    const payment = {
      id: `cpay-${crypto.randomUUID().slice(0, 8)}`,
      receiptNo: `CNC-RCP-${payDate.slice(0, 4)}-${String(db.carpenterPayments.length + 1).padStart(3, '0')}`,
      businessUnitId: 'unit-carp',
      orderId: order.id,
      orderNo: order.orderNo,
      customerId: order.customerId,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      date: payDate,
      amount: isRefund ? -rawAmt : rawAmt,
      method: params.method,
      paymentType: effectiveType,
      referenceNo: params.referenceNo?.trim() || undefined,
      receivedBy: params.receivedBy?.trim() || req.authUser!.name,
      notes:
        params.notes?.trim() ||
        `${effectiveType} payment on ${order.orderNo}`,
      idempotencyKey: params.idempotencyKey,
      createdAt: new Date().toISOString(),
    };
    db.carpenterPayments.unshift(payment);

    const signedDelta = isRefund ? -rawAmt : rawAmt;
    const unit = db.businessUnits.find((u) => u.id === order.businessUnitId);
    if (unit) {
      if (params.method === 'Cash') unit.cashInHand = Math.max(0, unit.cashInHand + signedDelta);
      else unit.bankBalance = Math.max(0, unit.bankBalance + signedDelta);
    }
    const assetAcc = db.accounts.find((a) => a.id === (params.method === 'Cash' ? 'acc-1001' : 'acc-1002'));
    const revAcc = db.accounts.find((a) => a.id === 'acc-4001');
    if (assetAcc) assetAcc.balance = Math.max(0, assetAcc.balance + signedDelta);
    if (revAcc) revAcc.balance = Math.max(0, revAcc.balance + signedDelta);

    return { ok: true as const, order, payment, duplicateReplay: false };
  }

  app.post(
    '/api/carpenter/orders/:id/payments',
    requireAuth,
    requirePermission('carpenter', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body || {};
      const replay = checkIdempotencyReplay(b.idempotencyKey);
      if (replay) {
        res.json(replay);
        return;
      }
      const order = db.carpenterOrders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Carpenter order not found.' });
        return;
      }
      const result = recordCarpenterOrderPayment(req, order, {
        amount: Number(b.amount) || 0,
        method: resolveCncMethod(b.method),
        paymentType: b.paymentType,
        referenceNo: b.referenceNo,
        receivedBy: b.receivedBy,
        notes: b.notes,
        date: b.date,
        allowCreditCarryForward: Boolean(b.allowCreditCarryForward),
        idempotencyKey: typeof b.idempotencyKey === 'string' ? b.idempotencyKey : undefined,
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      appendAudit(
        req,
        'carpenter',
        'CNC_ORDER_PAYMENT',
        `${result.payment.receiptNo} · ${order.orderNo} · PKR ${result.payment.amount} (${result.payment.method})`
      );
      saveDatabase();
      const payload = { order: result.order, payment: result.payment };
      storeIdempotencyResponse(b.idempotencyKey, payload);
      res.json(payload);
    }
  );

  app.patch(
    '/api/carpenter/orders/:id',
    requireAuth,
    requirePermission('carpenter', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const order = db.carpenterOrders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Carpenter order not found.' });
        return;
      }
      const b = req.body || {};
      if (typeof b.customerName === 'string' && b.customerName.trim()) {
        order.customerName = b.customerName.trim().slice(0, 120);
      }
      if (typeof b.customerPhone === 'string' && b.customerPhone.trim()) {
        order.customerPhone = b.customerPhone.trim().slice(0, 40);
      }
      if (typeof b.siteAddress === 'string') {
        order.siteAddress = b.siteAddress.trim().slice(0, 220) || order.siteAddress;
      }
      if (typeof b.workType === 'string' && b.workType.trim()) {
        order.workType = b.workType.trim() as CarpenterWorkType;
      }
      if (typeof b.material === 'string' && b.material.trim()) {
        order.material = b.material.trim();
      }
      if (typeof b.deliveryDate === 'string' && b.deliveryDate) {
        if (order.orderDate && b.deliveryDate < order.orderDate) {
          res.status(400).json({ error: 'Delivery date cannot be earlier than order date.' });
          return;
        }
        order.deliveryDate = b.deliveryDate;
      }
      const pricingFields = [
        'measurementUnit',
        'widthInput',
        'heightInput',
        'quantity',
        'pricingMode',
        'ratePerUnit',
        'additionalCharges',
        'discount',
        'thicknessMm',
      ];
      if (pricingFields.some((k) => b[k] !== undefined)) {
        const measurementUnit = (['in', 'ft', 'mm', 'cm'].includes(b.measurementUnit)
          ? b.measurementUnit
          : order.measurementUnit || 'in') as 'in' | 'ft' | 'mm' | 'cm';
        const widthInput = Math.max(0.1, Number(b.widthInput ?? order.widthInput ?? order.widthIn) || 36);
        const heightInput = Math.max(0.1, Number(b.heightInput ?? order.heightInput ?? order.heightIn) || 84);
        const quantity = Math.max(1, Math.round(Number(b.quantity ?? order.quantity) || 1));
        const pricingMode: 'Per Sq.ft' | 'Per Piece' =
          (b.pricingMode ?? order.pricingMode) === 'Per Piece' ? 'Per Piece' : 'Per Sq.ft';
        const ratePerUnit =
          Number(b.ratePerUnit ?? order.ratePerUnit) > 0
            ? Math.round(Number(b.ratePerUnit ?? order.ratePerUnit))
            : 2000;
        const additionalCharges = Math.max(
          0,
          Math.round(Number(b.additionalCharges ?? order.additionalCharges) || 0)
        );
        const discount = Math.max(0, Math.round(Number(b.discount ?? order.discount) || 0));
        const thicknessMm = Math.max(1, Math.round(Number(b.thicknessMm ?? order.thicknessMm) || 18));
        const calc = calculateCarpenterOrderPrice({
          widthIn: widthInput,
          heightIn: heightInput,
          measurementUnit,
          ratePerSqFt: ratePerUnit,
          ratePerUnit,
          pricingMode,
          quantity,
          additionalCharges,
          discount,
        });
        order.measurementUnit = measurementUnit;
        order.widthInput = widthInput;
        order.heightInput = heightInput;
        order.widthIn = convertToInches(widthInput, measurementUnit);
        order.heightIn = convertToInches(heightInput, measurementUnit);
        order.thicknessMm = thicknessMm;
        order.quantity = quantity;
        order.pricingMode = pricingMode;
        order.ratePerUnit = ratePerUnit;
        order.additionalCharges = additionalCharges;
        order.discount = discount;
        order.priceOverrideAmount = undefined;
        order.priceAdjustmentReason = undefined;
        order.totalAmount = calc.netAmount;
        order.materialCost = Math.round(calc.netAmount * 0.44);
        order.machiningLaborCost = Math.round(calc.netAmount * 0.14);
        order.paymentStatus = computeOrderPaymentStatus(calc.netAmount, order.advancePaid);
      }
      const validStatuses: CarpenterOrderStatus[] = [
        'New Order',
        'Design Pending',
        'Design Completed',
        'Machine Processing',
        'Work Completed',
        'Delivered',
        'Payment Pending',
        'Survey',
        'Design Approved',
        'In Production',
        'Installing',
        'Completed',
      ];
      if (req.body?.status && validStatuses.includes(req.body.status) && req.body.status !== order.status) {
        const prev = order.status;
        order.status = req.body.status;
        if (!Array.isArray(order.statusHistory)) order.statusHistory = [];
        order.statusHistory.push({
          fromStatus: prev,
          toStatus: req.body.status,
          changedAt: new Date().toISOString(),
          changedBy: req.authUser!.name,
          notes: typeof req.body?.statusNotes === 'string' ? req.body.statusNotes.trim() : undefined,
        });
        if (req.body.status === 'Delivered' && !order.actualDeliveryDate) {
          order.actualDeliveryDate = new Date().toISOString().slice(0, 10);
        }
      }
      if (typeof req.body?.installationCrew === 'string' && req.body.installationCrew.trim()) {
        order.installationCrew = req.body.installationCrew.trim();
      }
      if (typeof req.body?.assignedOperator === 'string' && req.body.assignedOperator.trim()) {
        order.assignedOperator = req.body.assignedOperator.trim();
      }
      if (typeof req.body?.machineHoursSpent === 'number' && req.body.machineHoursSpent >= 0) {
        order.machineHoursSpent = Number(req.body.machineHoursSpent.toFixed(1));
      }
      const validWarranties = ['None', 'Active 12m', 'Service Claim'];
      if (req.body?.warrantyStatus && validWarranties.includes(req.body.warrantyStatus)) {
        order.warrantyStatus = req.body.warrantyStatus;
      }
      const addPayment = Math.round(Number(req.body?.addPayment) || 0);
      if (addPayment > 0) {
        const result = recordCarpenterOrderPayment(req, order, {
          amount: addPayment,
          method: resolveCncMethod(req.body?.paymentMethod),
          paymentType: req.body?.paymentType,
          referenceNo: req.body?.referenceNo,
          receivedBy: req.body?.receivedBy,
          notes: req.body?.paymentNotes,
          date: req.body?.paymentDate,
          allowCreditCarryForward: Boolean(req.body?.allowCreditCarryForward),
          idempotencyKey:
            typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : undefined,
        });
        if (!result.ok) {
          res.status(result.status).json({ error: result.error });
          return;
        }
      }
      order.updatedAt = new Date().toISOString();
      appendAudit(
        req,
        'carpenter',
        'UPDATE_CARPENTER_ORDER',
        `${order.orderNo} -> ${order.status} (Paid: PKR ${order.advancePaid})`
      );
      saveDatabase();
      res.json({ order });
    }
  );

  app.delete(
    '/api/carpenter/orders/:id',
    requireAuth,
    requirePermission('carpenter', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const idx = db.carpenterOrders.findIndex((o) => o.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Carpenter order not found.' });
        return;
      }
      const [order] = db.carpenterOrders.splice(idx, 1);
      const linkedPayments = (db.carpenterPayments || []).filter((p) => p.orderId === order.id);
      const unit = db.businessUnits.find((u) => u.id === order.businessUnitId);
      for (const p of linkedPayments) {
        if (unit) {
          if (p.method === 'Cash') unit.cashInHand = Math.max(0, unit.cashInHand - p.amount);
          else unit.bankBalance = Math.max(0, unit.bankBalance - p.amount);
        }
        const assetAcc = db.accounts.find(
          (a) => a.id === (p.method === 'Cash' ? 'acc-1001' : 'acc-1002')
        );
        const revAcc = db.accounts.find((a) => a.id === 'acc-4001');
        if (assetAcc) assetAcc.balance = Math.max(0, assetAcc.balance - p.amount);
        if (revAcc) revAcc.balance = Math.max(0, revAcc.balance - p.amount);
      }
      if (Array.isArray(db.carpenterPayments)) {
        db.carpenterPayments = db.carpenterPayments.filter((p) => p.orderId !== order.id);
      }
      db.carpenterJobCards = db.carpenterJobCards.filter((j) => j.orderId !== order.id);
      appendAudit(
        req,
        'carpenter',
        'DELETE_CARPENTER_ORDER',
        `${order.orderNo} (${order.customerName}) deleted; ${linkedPayments.length} payment(s) reversed`
      );
      saveDatabase();
      res.json({ ok: true });
    }
  );

  // Q&A CNC: Live Production Session Timer (Start / Pause / Resume / Stop)
  app.post(
    '/api/carpenter/sessions/start',
    requireAuth,
    requirePermission('carpenter', 'create'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body || {};
      const machine = db.cncMachines.find((m) => m.id === b.machineId);
      if (!machine) {
        res.status(404).json({ error: 'CNC machine not found.' });
        return;
      }
      if (!Array.isArray(db.cncProductionSessions)) db.cncProductionSessions = [];

      const activeOnMachine = db.cncProductionSessions.find(
        (s) => s.machineId === machine.id && (s.status === 'Running' || s.status === 'Paused')
      );
      if (activeOnMachine && !db.settings?.allowOverlappingCncSessions) {
        res.status(409).json({
          error: `${machine.name} already has an active session (${activeOnMachine.sessionNo} · ${activeOnMachine.status}). Stop or complete it before starting a new run.`,
        });
        return;
      }

      const order = b.orderId ? db.carpenterOrders.find((o) => o.id === b.orderId) : undefined;
      const nowIso = new Date().toISOString();
      const sessionNo = `SES-${nowIso.slice(0, 4)}-${String(db.cncProductionSessions.length + 1).padStart(3, '0')}`;
      const session = {
        id: `cses-${crypto.randomUUID().slice(0, 8)}`,
        sessionNo,
        businessUnitId: 'unit-carp',
        machineId: machine.id,
        machineName: machine.name,
        orderId: order?.id,
        orderNo: order?.orderNo,
        operator: String(b.operator || order?.assignedOperator || req.authUser!.name).trim(),
        productionDate: nowIso.slice(0, 10),
        startTime: nowIso,
        status: 'Running' as const,
        pauseEvents: [],
        downtimeMinutes: 0,
        runningMinutes: 0,
        outputQty: 0,
        outputUnit: (b.outputUnit === 'Pcs' ? 'Pcs' : 'Sq.ft') as 'Sq.ft' | 'Pcs',
        electricityCost: 0,
        toolBitReplacement: typeof b.toolBitReplacement === 'string' ? b.toolBitReplacement.trim() : undefined,
        notes: typeof b.notes === 'string' ? b.notes.trim() : undefined,
      };
      db.cncProductionSessions.unshift(session);
      machine.status = 'Running';
      if (order) machine.currentJobNo = order.orderNo;
      appendAudit(
        req,
        'carpenter',
        'CNC_SESSION_START',
        `Started ${sessionNo} on ${machine.name}${order ? ` (${order.orderNo})` : ''}`
      );
      saveDatabase();
      res.json({ session, machine });
    }
  );

  app.post(
    '/api/carpenter/sessions/:id/pause',
    requireAuth,
    requirePermission('carpenter', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const ses = (db.cncProductionSessions || []).find((s) => s.id === req.params.id);
      if (!ses) {
        res.status(404).json({ error: 'Production session not found.' });
        return;
      }
      if (ses.status !== 'Running') {
        res.status(400).json({ error: 'Only running sessions can be paused.' });
        return;
      }
      const nowIso = new Date().toISOString();
      ses.pauseEvents.push({
        pausedAt: nowIso,
        reason: typeof req.body?.reason === 'string' ? req.body.reason.trim() : 'Operator pause',
      });
      ses.status = 'Paused';
      ses.runningMinutes = computeSessionActiveMinutes(ses, nowIso).activeMinutes;
      const machine = db.cncMachines.find((m) => m.id === ses.machineId);
      if (machine) machine.status = 'Idle';
      appendAudit(req, 'carpenter', 'CNC_SESSION_PAUSE', `Paused ${ses.sessionNo} on ${ses.machineName}`);
      saveDatabase();
      res.json({ session: ses, machine });
    }
  );

  app.post(
    '/api/carpenter/sessions/:id/resume',
    requireAuth,
    requirePermission('carpenter', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const ses = (db.cncProductionSessions || []).find((s) => s.id === req.params.id);
      if (!ses) {
        res.status(404).json({ error: 'Production session not found.' });
        return;
      }
      if (ses.status !== 'Paused') {
        res.status(400).json({ error: 'Only paused sessions can be resumed.' });
        return;
      }
      const conflict = (db.cncProductionSessions || []).find(
        (s) => s.id !== ses.id && s.machineId === ses.machineId && s.status === 'Running'
      );
      if (conflict && !db.settings?.allowOverlappingCncSessions) {
        res.status(409).json({ error: `${ses.machineName} has another running session (${conflict.sessionNo}).` });
        return;
      }
      const nowIso = new Date().toISOString();
      const lastPause = ses.pauseEvents[ses.pauseEvents.length - 1];
      if (lastPause && !lastPause.resumedAt) {
        lastPause.resumedAt = nowIso;
      }
      ses.status = 'Running';
      const machine = db.cncMachines.find((m) => m.id === ses.machineId);
      if (machine) machine.status = 'Running';
      appendAudit(req, 'carpenter', 'CNC_SESSION_RESUME', `Resumed ${ses.sessionNo} on ${ses.machineName}`);
      saveDatabase();
      res.json({ session: ses, machine });
    }
  );

  app.post(
    '/api/carpenter/sessions/:id/stop',
    requireAuth,
    requirePermission('carpenter', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const ses = (db.cncProductionSessions || []).find((s) => s.id === req.params.id);
      if (!ses) {
        res.status(404).json({ error: 'Production session not found.' });
        return;
      }
      if (ses.status === 'Completed') {
        res.status(400).json({ error: 'Session is already completed.' });
        return;
      }
      const b = req.body || {};
      const nowIso = new Date().toISOString();
      const openPause = ses.pauseEvents[ses.pauseEvents.length - 1];
      if (openPause && !openPause.resumedAt) {
        openPause.resumedAt = nowIso;
      }
      ses.endTime = nowIso;
      ses.downtimeMinutes = Math.max(0, Math.round(Number(b.downtimeMinutes) || 0));
      ses.downtimeReason = typeof b.downtimeReason === 'string' ? b.downtimeReason.trim() : ses.downtimeReason;
      ses.outputQty = Math.max(0, Number(b.outputQty) || 0);
      ses.outputUnit = b.outputUnit === 'Pcs' ? 'Pcs' : ses.outputUnit;
      ses.electricityCost = Math.max(0, Math.round(Number(b.electricityCost) || 0));
      ses.repairCost = Math.max(0, Math.round(Number(b.repairCost) || 0));
      if (typeof b.toolBitReplacement === 'string' && b.toolBitReplacement.trim()) {
        ses.toolBitReplacement = b.toolBitReplacement.trim();
      }
      if (typeof b.notes === 'string' && b.notes.trim()) {
        ses.notes = b.notes.trim();
      }
      ses.status = 'Completed';

      const timing = computeSessionActiveMinutes(ses, nowIso);
      ses.runningMinutes = timing.activeMinutes;
      const hoursRun = Number(Math.max(0.1, timing.activeMinutes / 60).toFixed(2));
      const downtimeHours = Number(((timing.pausedMinutes + ses.downtimeMinutes) / 60).toFixed(2));

      const machine = db.cncMachines.find((m) => m.id === ses.machineId);
      if (machine) {
        machine.status = 'Idle';
        machine.currentJobNo = '—';
        machine.runtimeHours = Number((machine.runtimeHours + hoursRun).toFixed(2));
        machine.downtimeHours = Number(((machine.downtimeHours || 0) + downtimeHours).toFixed(2));
        machine.electricityCostTotal = (machine.electricityCostTotal || 0) + ses.electricityCost;
        if (ses.toolBitReplacement) {
          machine.toolChangesCount = (machine.toolChangesCount || 0) + 1;
          machine.toolLifePct = 100;
        } else {
          machine.toolLifePct = Math.max(10, Math.round(machine.toolLifePct - hoursRun * 1.5));
        }
        if ((ses.repairCost || 0) > 0) {
          machine.repairsCount = (machine.repairsCount || 0) + 1;
        }
      }

      const order = ses.orderId ? db.carpenterOrders.find((o) => o.id === ses.orderId) : undefined;
      if (order) {
        order.machineHoursSpent = Number(((order.machineHoursSpent || 0) + hoursRun).toFixed(2));
      }

      if (!Array.isArray(db.cncMachineLogs)) db.cncMachineLogs = [];
      const log = {
        id: `mlog-${crypto.randomUUID().slice(0, 8)}`,
        businessUnitId: 'unit-carp',
        machineId: ses.machineId,
        machineName: ses.machineName,
        date: ses.productionDate,
        orderId: ses.orderId,
        orderNo: ses.orderNo,
        logType: 'Production Run' as const,
        hoursRun,
        downtimeHours,
        electricityCost: ses.electricityCost,
        toolBitType: ses.toolBitReplacement,
        outputSqFt: ses.outputQty,
        sessionId: ses.id,
        operator: ses.operator,
        notes:
          ses.notes ||
          `Completed timed session ${ses.sessionNo} (${timing.activeMinutes} active mins)`,
      };
      db.cncMachineLogs.unshift(log);

      appendAudit(
        req,
        'carpenter',
        'CNC_SESSION_STOP',
        `Stopped ${ses.sessionNo}: ${hoursRun}h run, output ${ses.outputQty} ${ses.outputUnit}`
      );
      saveDatabase();
      res.json({ session: ses, log, machine });
    }
  );

  // Q&A CNC: Machine Runtime, Order Hours, Electricity, Tool Bit Change & Repair Logging
  app.post(
    '/api/carpenter/machine-logs',
    requireAuth,
    requirePermission('carpenter', 'create'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body || {};
      const machine = db.cncMachines.find((m) => m.id === b.machineId) || db.cncMachines[0];
      if (!machine) {
        res.status(404).json({ error: 'CNC machine not found.' });
        return;
      }
      const validLogTypes = ['Production Run', 'Tool Bit Change', 'Machine Repair', 'Downtime'] as const;
      const logType: (typeof validLogTypes)[number] = validLogTypes.includes(b.logType)
        ? b.logType
        : 'Production Run';
      const hoursRun = Math.max(0, Number(b.hoursRun) || 0);
      const downtimeHours = Math.max(0, Number(b.downtimeHours) || 0);
      const electricityCost = Math.max(0, Math.round(Number(b.electricityCost) || 0));
      const outputSqFt = Math.max(0, Number(b.outputSqFt) || 0);
      const order = b.orderId ? db.carpenterOrders.find((o) => o.id === b.orderId) : undefined;
      const todayIso = new Date().toISOString().slice(0, 10);

      const log = {
        id: `mlog-${crypto.randomUUID().slice(0, 8)}`,
        businessUnitId: 'unit-carp',
        machineId: machine.id,
        machineName: machine.name,
        date: typeof b.date === 'string' && b.date ? b.date : todayIso,
        orderId: order?.id,
        orderNo: order?.orderNo,
        logType,
        hoursRun: Number(hoursRun.toFixed(1)),
        downtimeHours: Number(downtimeHours.toFixed(1)),
        electricityCost,
        toolBitType: b.toolBitType ? String(b.toolBitType).trim() : undefined,
        outputSqFt: Number(outputSqFt.toFixed(1)),
        operator: typeof b.operator === 'string' ? b.operator.trim() : req.authUser!.name,
        notes: String(b.notes || `${logType} recorded`).trim(),
      };

      if (!Array.isArray(db.cncMachineLogs)) db.cncMachineLogs = [];
      db.cncMachineLogs.unshift(log);

      machine.runtimeHours = Number((machine.runtimeHours + hoursRun).toFixed(1));
      machine.downtimeHours = Number(((machine.downtimeHours || 0) + downtimeHours).toFixed(1));
      machine.electricityCostTotal = (machine.electricityCostTotal || 0) + electricityCost;

      if (logType === 'Tool Bit Change') {
        machine.toolChangesCount = (machine.toolChangesCount || 0) + 1;
        machine.toolLifePct = 100;
      } else if (hoursRun > 0) {
        machine.toolLifePct = Math.max(10, Math.round(machine.toolLifePct - hoursRun * 1.5));
      }

      if (logType === 'Machine Repair') {
        machine.repairsCount = (machine.repairsCount || 0) + 1;
        machine.lastDowntimeReason = log.notes;
      } else if (logType === 'Downtime') {
        machine.status = 'Downtime';
        machine.lastDowntimeReason = log.notes;
      }

      if (order && hoursRun > 0) {
        order.machineHoursSpent = Number(((order.machineHoursSpent || 0) + hoursRun).toFixed(1));
      }

      appendAudit(
        req,
        'carpenter',
        'CNC_MACHINE_LOG',
        `${machine.name}: ${logType} (${hoursRun}h run, ${downtimeHours}h down${order ? `, ${order.orderNo}` : ''})`
      );
      saveDatabase();
      res.json({ log, machine });
    }
  );

  // Q&A CNC: Dedicated Workshop Expenses + Reversal Support
  app.post(
    '/api/carpenter/expenses',
    requireAuth,
    requirePermission('carpenter', 'create'),
    (req: AuthenticatedRequest, res) => {
      const { category, vendor, paidTo, supplierId, orderId, machineId, receiptAttachmentName, amount, paymentMode, notes, date } =
        req.body || {};
      const amt = Math.round(Number(amount) || 0);
      if (!category || !vendor || amt <= 0) {
        res.status(400).json({ error: 'Category, vendor/payee, and positive amount are required.' });
        return;
      }
      const mode = resolveCncMethod(paymentMode);
      const todayIso = new Date().toISOString().slice(0, 10);
      const expDate = typeof date === 'string' && date ? date : todayIso;
      const threshold = db.settings?.approvalThresholdPkr || 50_000;
      const needsApproval = amt >= threshold && req.effectiveRole !== 'owner';

      const expense = {
        id: `exp-${crypto.randomUUID().slice(0, 8)}`,
        expenseNo: `EXP-${expDate.slice(0, 4)}-${String(db.expenses.length + 1).padStart(4, '0')}`,
        businessUnitId: 'unit-carp',
        date: expDate,
        category: String(category).trim(),
        vendor: String(vendor).trim(),
        paidTo: typeof paidTo === 'string' && paidTo.trim() ? paidTo.trim() : undefined,
        supplierId: typeof supplierId === 'string' && supplierId ? supplierId : undefined,
        orderId: typeof orderId === 'string' && orderId ? orderId : undefined,
        machineId: typeof machineId === 'string' && machineId ? machineId : undefined,
        receiptAttachmentName:
          typeof receiptAttachmentName === 'string' && receiptAttachmentName.trim()
            ? receiptAttachmentName.trim().slice(0, 80)
            : undefined,
        amount: amt,
        paymentMode: mode,
        status: needsApproval ? ('Pending' as const) : ('Approved' as const),
        notes: String(notes || 'Q&A CNC Workshop expense').trim(),
        createdBy: req.authUser!.name,
      };
      db.expenses.unshift(expense);

      if (needsApproval) {
        db.approvals.unshift({
          id: `apr-${crypto.randomUUID().slice(0, 8)}`,
          businessUnitId: 'unit-carp',
          type: 'Expense',
          title: `CNC Expense: ${expense.category} — ${expense.vendor}`,
          requestedBy: req.authUser!.name,
          amount: amt,
          date: expDate,
          status: 'Pending',
          targetEntityId: expense.id,
          notes: expense.notes,
        });
      } else {
        const unit = db.businessUnits.find((u) => u.id === 'unit-carp');
        if (unit) {
          if (mode === 'Cash') unit.cashInHand = Math.max(0, unit.cashInHand - amt);
          else unit.bankBalance = Math.max(0, unit.bankBalance - amt);
        }
        const cashAcc = db.accounts.find((a) => a.id === (mode === 'Cash' ? 'acc-1001' : 'acc-1002'));
        const expAcc = db.accounts.find((a) => a.id === 'acc-5001');
        if (cashAcc) cashAcc.balance = Math.max(0, cashAcc.balance - amt);
        if (expAcc) expAcc.balance += amt;
      }

      appendAudit(req, 'carpenter', 'CARPENTER_EXPENSE', `${expense.expenseNo} ${expense.category} (${expense.vendor}) · PKR ${amt}`);
      saveDatabase();
      res.json({ expense });
    }
  );

  app.post(
    '/api/carpenter/expenses/:id/reverse',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      if (!['owner', 'manager', 'accountant'].includes(req.effectiveRole!)) {
        res.status(403).json({ error: 'Only Owner, Manager, or Accountant can reverse expenses.' });
        return;
      }
      const original = db.expenses.find((e) => e.id === req.params.id);
      if (!original) {
        res.status(404).json({ error: 'Expense voucher not found.' });
        return;
      }
      if (original.isReversal || original.reversedByExpenseId) {
        res.status(409).json({ error: 'Expense has already been reversed.' });
        return;
      }
      const reason = String(req.body?.reason || '').trim();
      if (reason.length < 3) {
        res.status(400).json({ error: 'Reversal reason is mandatory for audit integrity.' });
        return;
      }
      const todayIso = new Date().toISOString().slice(0, 10);
      const revId = `exp-${crypto.randomUUID().slice(0, 8)}`;
      const reversal = {
        id: revId,
        expenseNo: `EXP-REV-${String(db.expenses.length + 1).padStart(4, '0')}`,
        businessUnitId: original.businessUnitId,
        date: todayIso,
        category: original.category,
        vendor: `Reversal: ${original.vendor}`,
        amount: -Math.abs(original.amount),
        paymentMode: original.paymentMode,
        status: 'Approved' as const,
        notes: `Reversal of ${original.expenseNo || original.id}: ${reason}`,
        createdBy: req.authUser!.name,
        isReversal: true,
        reversedExpenseId: original.id,
      };
      original.reversedByExpenseId = revId;
      original.updatedBy = req.authUser!.name;
      db.expenses.unshift(reversal);

      if (original.status === 'Approved') {
        const unit = db.businessUnits.find((u) => u.id === original.businessUnitId);
        if (unit) {
          if (original.paymentMode === 'Cash') unit.cashInHand += original.amount;
          else unit.bankBalance += original.amount;
        }
        const cashAcc = db.accounts.find((a) => a.id === (original.paymentMode === 'Cash' ? 'acc-1001' : 'acc-1002'));
        const expAcc = db.accounts.find((a) => a.id === 'acc-5001');
        if (cashAcc) cashAcc.balance += original.amount;
        if (expAcc) expAcc.balance = Math.max(0, expAcc.balance - original.amount);
      }

      appendAudit(
        req,
        'carpenter',
        'REVERSE_EXPENSE',
        `Reversed ${original.expenseNo || original.id} (PKR ${original.amount}): ${reason}`
      );
      saveDatabase();
      res.json({ reversal, original });
    }
  );

  app.post(
    '/api/carpenter/designs',
    requireAuth,
    requirePermission('carpenter', 'create'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body || {};
      const name = String(b.name || '').trim();
      const designCode = String(b.designCode || '').trim();
      if (!name || !designCode) {
        res.status(400).json({ error: 'Design code and name are required.' });
        return;
      }
      const design = {
        id: `cd-${crypto.randomUUID().slice(0, 6)}`,
        designCode,
        businessUnitId: 'unit-carp',
        category: (['Door', 'Window', 'Frame', 'Cabinet', 'Custom'].includes(b.category)
          ? b.category
          : 'Door') as 'Door' | 'Window' | 'Frame' | 'Cabinet' | 'Custom',
        name,
        material: (['Solid Wood', 'MDF', 'Aluminum', 'uPVC'].includes(b.material)
          ? b.material
          : 'Solid Wood') as 'Solid Wood' | 'MDF' | 'Aluminum' | 'uPVC',
        finish: String(b.finish || 'Natural Satin Polish').trim(),
        defaultWidthIn: Math.max(12, Math.round(Number(b.defaultWidthIn) || 36)),
        defaultHeightIn: Math.max(12, Math.round(Number(b.defaultHeightIn) || 84)),
        ratePerSqFt: Math.max(100, Math.round(Number(b.ratePerSqFt) || 2800)),
        cadFileName: String(b.cadFileName || `${designCode}_v1.dxf`).trim(),
        cadFormat: (['DXF', 'DWG', 'SVG', 'G-code'].includes(b.cadFormat)
          ? b.cadFormat
          : 'DXF') as 'DXF' | 'DWG' | 'SVG' | 'G-code',
        version: 'v1.0',
      };
      db.carpenterDesigns.unshift(design);
      appendAudit(req, 'carpenter', 'ADD_CAD_DESIGN', `Added CAD/CNC design ${design.designCode} (${design.cadFileName})`);
      saveDatabase();
      res.json({ design });
    }
  );

  // CRM Campaign Launch & WhatsApp Bulk Broadcast
  app.post(
    '/api/crm/campaigns',
    requireAuth,
    requirePermission('marketing', 'create'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body || {};
      const name = String(b.name || '').trim();
      const budget = Math.max(1000, Math.round(Number(b.budget) || 0));
      if (!name) {
        res.status(400).json({ error: 'Campaign name is required.' });
        return;
      }
      const campaign = {
        id: `cmp-${crypto.randomUUID().slice(0, 6)}`,
        businessUnitId: 'unit-mkt',
        name,
        channel: (['Meta Ads', 'Google Ads', 'WhatsApp Broadcast', 'Outdoor'].includes(b.channel)
          ? b.channel
          : 'Meta Ads') as 'Meta Ads' | 'Google Ads' | 'WhatsApp Broadcast' | 'Outdoor',
        budget,
        spend: 0,
        leadsCount: 0,
        bookingsCount: 0,
        revenueGenerated: 0,
        active: true,
      };
      db.campaigns.unshift(campaign);
      appendAudit(req, 'marketing', 'CREATE_CAMPAIGN', `Launched campaign "${campaign.name}" (${campaign.channel}, Budget PKR ${budget})`);
      saveDatabase();
      res.json({ campaign });
    }
  );

  app.post(
    '/api/messages/broadcast',
    requireAuth,
    requirePermission('marketing', 'create'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body || {};
      const message = String(b.message || '').trim();
      const targetStage = String(b.stage || 'all');
      const channel = b.channel === 'SMS' ? 'SMS' : 'WhatsApp';
      if (!message) {
        res.status(400).json({ error: 'Broadcast message text is required.' });
        return;
      }
      const recipients = db.leads.filter((l) => {
        if (l.stage === 'Lost') return false;
        if (targetStage !== 'all' && l.stage !== targetStage) return false;
        return Boolean(l.phone);
      });
      const nowIso = new Date().toISOString();
      recipients.slice(0, 100).forEach((lead) => {
        db.messageLogs.unshift({
          id: `msg-${crypto.randomUUID().slice(0, 8)}`,
          channel,
          recipient: `${lead.name} (${lead.phone})`,
          message,
          sentAt: nowIso,
        });
      });
      appendAudit(req, 'marketing', 'BULK_BROADCAST', `Queued ${recipients.length} ${channel} broadcast messages (Stage: ${targetStage})`);
      saveDatabase();
      res.json({ sentCount: recipients.length });
    }
  );

  // Purchase Orders & Goods Received Notes (GRN)
  app.post(
    '/api/purchase-orders',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      if (!['owner', 'manager', 'supervisor', 'storekeeper'].includes(req.effectiveRole!)) {
        res.status(403).json({ error: 'Forbidden: Storekeeper or manager role required.' });
        return;
      }
      const b = req.body || {};
      const qty = Math.max(1, Math.round(Number(b.qty) || 0));
      const unitCost = Math.max(1, Math.round(Number(b.unitCost) || 0));
      const supplier = db.suppliers.find((s) => s.id === b.supplierId);
      if (!supplier) {
        res.status(400).json({ error: 'Valid supplier is required.' });
        return;
      }
      const itemType: 'Raw Material' | 'Inventory' = b.itemType === 'Inventory' ? 'Inventory' : 'Raw Material';
      const item =
        itemType === 'Inventory'
          ? db.inventoryItems.find((i) => i.id === b.itemId)
          : db.rawMaterials.find((m) => m.id === b.itemId);
      if (!item) {
        res.status(400).json({ error: 'Valid stock item or raw material is required.' });
        return;
      }
      const totalAmount = calculatePurchaseOrderTotal(qty, unitCost);
      const po = {
        id: `po-${crypto.randomUUID().slice(0, 6)}`,
        poNo: `PO-2026-${102 + (db.purchaseOrders?.length || 0)}`,
        businessUnitId: item.businessUnitId,
        supplierId: supplier.id,
        supplierName: supplier.name,
        itemType,
        itemId: item.id,
        itemName: item.name,
        qty,
        unitCost,
        totalAmount,
        status: 'Ordered' as const,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      if (!Array.isArray(db.purchaseOrders)) db.purchaseOrders = [];
      db.purchaseOrders.unshift(po);
      appendAudit(req, 'bag_factory', 'CREATE_PO', `${po.poNo}: ${qty} × ${item.name} (${supplier.name})`);
      saveDatabase();
      res.json({ purchaseOrder: po });
    }
  );

  app.patch(
    '/api/purchase-orders/:id/receive',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      if (!['owner', 'manager', 'supervisor', 'storekeeper'].includes(req.effectiveRole!)) {
        res.status(403).json({ error: 'Forbidden: Storekeeper or manager role required.' });
        return;
      }
      const po = (db.purchaseOrders || []).find((p) => p.id === req.params.id);
      if (!po) {
        res.status(404).json({ error: 'Purchase order not found.' });
        return;
      }
      if (po.status !== 'Ordered') {
        res.status(400).json({ error: `Purchase order already ${po.status}.` });
        return;
      }
      const today = new Date().toISOString().slice(0, 10);
      po.status = 'Received';
      po.grnNo = `GRN-2026-${100 + (db.purchaseOrders || []).filter((p) => p.status === 'Received').length}`;
      po.receivedAt = today;

      if (po.itemType === 'Inventory') {
        const inv = db.inventoryItems.find((i) => i.id === po.itemId);
        if (inv) {
          inv.stockQty += po.qty;
          inv.updatedAt = today;
        }
      } else {
        const rm = db.rawMaterials.find((m) => m.id === po.itemId);
        if (rm) {
          rm.stockQty += po.qty;
          rm.lastRestockedAt = today;
        }
      }
      const supplier = db.suppliers.find((s) => s.id === po.supplierId);
      if (supplier) {
        supplier.payableBalance += po.totalAmount;
      }

      db.journals.unshift({
        id: `jr-${crypto.randomUUID().slice(0, 6)}`,
        entryNo: `JV-2026-${String(db.journals.length + 1).padStart(4, '0')}`,
        businessUnitId: po.businessUnitId,
        date: today,
        description: `GRN ${po.grnNo} · ${po.qty} × ${po.itemName} (${po.supplierName})`,
        reference: po.poNo,
        isInterBusiness: false,
        lines: [
          { accountId: 'acc-1002', accountName: 'Raw Material & WIP Inventory', debit: po.totalAmount, credit: 0 },
          { accountId: 'acc-2001', accountName: 'Accounts Payable (Suppliers)', debit: 0, credit: po.totalAmount },
        ],
        createdBy: req.authUser!.name,
      });

      appendAudit(req, 'bag_factory', 'RECEIVE_GRN', `${po.grnNo} received for ${po.poNo} (PKR ${po.totalAmount})`);
      saveDatabase();
      res.json({ purchaseOrder: po });
    }
  );

  app.post(
    '/api/carpenter/partner-entries',
    requireAuth,
    requirePermission('carpenter', 'create'),
    (req: AuthenticatedRequest, res) => {
      const { type, partnerName, amount, notes } = req.body || {};
      const amt = Math.round(Number(amount) || 0);
      if (amt <= 0 || !partnerName) {
        res.status(400).json({ error: 'Partner name and positive amount are required.' });
        return;
      }
      const entry = {
        id: `ps-${crypto.randomUUID().slice(0, 8)}`,
        businessUnitId: 'unit-carp',
        date: new Date().toISOString().slice(0, 10),
        type: (['Capital Injection', 'Partner Drawing', 'Profit Distribution', 'Shared Expense'].includes(type)
          ? type
          : 'Partner Drawing') as 'Capital Injection' | 'Partner Drawing' | 'Profit Distribution' | 'Shared Expense',
        partnerName:
          partnerName === 'Owner (50%)'
            ? ('Owner (50%)' as const)
            : ('Tariq Mahmood (50% Partner)' as const),
        amount: amt,
        notes: String(notes || 'Partnership entry'),
        verifiedByPartner: req.authUser!.role === 'partner',
      };
      db.partnerShares.unshift(entry);
      appendAudit(req, 'carpenter', 'PARTNER_ENTRY', `${entry.type} · ${entry.partnerName} · PKR ${amt}`);
      saveDatabase();
      res.json({ entry });
    }
  );

  app.patch(
    '/api/carpenter/partner-entries/:id/verify',
    requireAuth,
    requirePermission('carpenter', 'view'),
    (req: AuthenticatedRequest, res) => {
      if (!['owner', 'partner'].includes(req.effectiveRole!)) {
        res.status(403).json({ error: 'Only Owner or 50% Partner can sign off partnership entries.' });
        return;
      }
      const entry = db.partnerShares.find((p) => p.id === req.params.id);
      if (!entry) {
        res.status(404).json({ error: 'Partnership entry not found.' });
        return;
      }
      entry.verifiedByPartner = true;
      appendAudit(req, 'carpenter', 'VERIFY_PARTNER_ENTRY', `Verified ${entry.type} (PKR ${entry.amount})`);
      saveDatabase();
      res.json({ entry });
    }
  );

  // Admin: Add, Edit, Archive/Delete Business Units (Multi-business organizer)
  app.post(
    '/api/admin/businesses',
    requireAuth,
    requirePermission('admin', 'create'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body || {};
      const cleanName = String(b.name || '').trim();
      if (!cleanName) {
        res.status(400).json({ error: 'Business unit name is required.' });
        return;
      }
      const validTypes = ['real_estate', 'marketing', 'bag_factory', 'carpenter', 'custom'] as const;
      const unitType = validTypes.includes(b.type) ? b.type : 'custom';
      const cleanCode = String(b.code || `BU-0${db.businessUnits.length + 1}`)
        .trim()
        .toUpperCase()
        .slice(0, 16);

      const unit = {
        id: `unit-${crypto.randomUUID().slice(0, 6)}`,
        code: cleanCode || `BU-0${db.businessUnits.length + 1}`,
        name: cleanName.slice(0, 80),
        nameUr: String(b.nameUr || cleanName).trim().slice(0, 80),
        type: unitType,
        ownershipPercent: Math.min(100, Math.max(1, Number(b.ownershipPercent) || 100)),
        partnerName: b.partnerName ? String(b.partnerName).trim().slice(0, 80) : undefined,
        health: (['nominal', 'attention', 'critical'].includes(b.health) ? b.health : 'nominal') as
          | 'nominal'
          | 'attention'
          | 'critical',
        healthReason: String(b.healthReason || 'Active business unit').trim().slice(0, 140),
        cashInHand: Math.max(0, Math.round(Number(b.cashInHand) || 0)),
        bankBalance: Math.max(0, Math.round(Number(b.bankBalance) || 0)),
        monthlyTarget: Math.max(0, Math.round(Number(b.monthlyTarget) || 2000000)),
        active: b.active !== false,
        categoryLabel: b.categoryLabel ? String(b.categoryLabel).trim().slice(0, 60) : undefined,
        location: b.location ? String(b.location).trim().slice(0, 100) : undefined,
        phone: b.phone ? String(b.phone).trim().slice(0, 40) : undefined,
        notes: b.notes ? String(b.notes).trim().slice(0, 240) : undefined,
      };
      db.businessUnits.push(unit);
      appendAudit(req, 'admin', 'ADD_BUSINESS_UNIT', `Added unit ${unit.name} (${unit.code})`);
      saveDatabase();
      res.json({ unit });
    }
  );

  app.patch(
    '/api/admin/businesses/:id',
    requireAuth,
    requirePermission('admin', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const unit = db.businessUnits.find((u) => u.id === req.params.id);
      if (!unit) {
        res.status(404).json({ error: 'Business unit not found.' });
        return;
      }
      const b = req.body || {};
      const validTypes = ['real_estate', 'marketing', 'bag_factory', 'carpenter', 'custom'] as const;
      if (typeof b.name === 'string' && b.name.trim()) unit.name = b.name.trim().slice(0, 80);
      if (typeof b.nameUr === 'string' && b.nameUr.trim()) unit.nameUr = b.nameUr.trim().slice(0, 80);
      if (typeof b.code === 'string' && b.code.trim()) unit.code = b.code.trim().toUpperCase().slice(0, 16);
      if (validTypes.includes(b.type)) unit.type = b.type;
      if (b.ownershipPercent !== undefined) {
        unit.ownershipPercent = Math.min(100, Math.max(1, Number(b.ownershipPercent) || 100));
      }
      if (typeof b.partnerName === 'string') unit.partnerName = b.partnerName.trim().slice(0, 80) || undefined;
      if (['nominal', 'attention', 'critical'].includes(b.health)) unit.health = b.health;
      if (typeof b.healthReason === 'string') unit.healthReason = b.healthReason.trim().slice(0, 140);
      if (b.cashInHand !== undefined) unit.cashInHand = Math.max(0, Math.round(Number(b.cashInHand) || 0));
      if (b.bankBalance !== undefined) unit.bankBalance = Math.max(0, Math.round(Number(b.bankBalance) || 0));
      if (b.monthlyTarget !== undefined) unit.monthlyTarget = Math.max(0, Math.round(Number(b.monthlyTarget) || 0));
      if (typeof b.active === 'boolean') unit.active = b.active;
      if (typeof b.categoryLabel === 'string') unit.categoryLabel = b.categoryLabel.trim().slice(0, 60) || undefined;
      if (typeof b.location === 'string') unit.location = b.location.trim().slice(0, 100) || undefined;
      if (typeof b.phone === 'string') unit.phone = b.phone.trim().slice(0, 40) || undefined;
      if (typeof b.notes === 'string') unit.notes = b.notes.trim().slice(0, 240) || undefined;

      appendAudit(req, 'admin', 'EDIT_BUSINESS_UNIT', `Updated ${unit.code} · ${unit.name}`);
      saveDatabase();
      res.json({ unit });
    }
  );

  app.delete(
    '/api/admin/businesses/:id',
    requireAuth,
    requirePermission('admin', 'delete'),
    (req: AuthenticatedRequest, res) => {
      const idx = db.businessUnits.findIndex((u) => u.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Business unit not found.' });
        return;
      }
      const unit = db.businessUnits[idx];
      const hasLinkedRecords =
        db.bookings.some((x) => x.businessUnitId === unit.id) ||
        db.bagOrders.some((x) => x.businessUnitId === unit.id) ||
        db.carpenterOrders.some((x) => x.businessUnitId === unit.id) ||
        db.expenses.some((x) => x.businessUnitId === unit.id);
      if (hasLinkedRecords) {
        res.status(400).json({
          error: 'This business unit has linked bookings, orders, or expenses. Pause it instead of deleting.',
        });
        return;
      }
      db.businessUnits.splice(idx, 1);
      appendAudit(req, 'admin', 'DELETE_BUSINESS_UNIT', `Deleted unit ${unit.code} · ${unit.name}`);
      saveDatabase();
      res.json({ ok: true });
    }
  );

  // Admin: Revoke Active Session remotely
  app.post(
    '/api/admin/sessions/:id/revoke',
    requireAuth,
    requirePermission('admin', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const ses = db.sessions.find((s) => s.id === req.params.id);
      if (!ses) {
        res.status(404).json({ error: 'Session not found.' });
        return;
      }
      ses.revoked = true;
      appendAudit(req, 'admin', 'REVOKE_SESSION', `Revoked session ${ses.id} (${ses.userName})`);
      saveDatabase();
      res.json({ ok: true });
    }
  );

  // Admin: Full Database Backup Export (Owner ownership guarantee)
  app.get(
    '/api/admin/backup',
    requireAuth,
    requirePermission('admin', 'export'),
    (req: AuthenticatedRequest, res) => {
      appendAudit(req, 'admin', 'EXPORT_BACKUP', 'Exported full group JSON backup');
      saveDatabase();
      const backupPayload = {
        ...db,
        ownerAuth: { claimed: db.ownerAuth.claimed, passcodeHash: '[REDACTED]', claimedAt: db.ownerAuth.claimedAt },
        users: db.users.map((u) => ({ ...u, passcodeHash: undefined })),
      };
      res.setHeader('Content-Disposition', 'attachment; filename="markaz-group-backup.json"');
      res.json(backupPayload);
    }
  );

  // Admin: Create / Edit / Toggle / Delete Staff, Partner & Client User Accounts
  app.post(
    '/api/admin/users',
    requireAuth,
    requirePermission('admin', 'create'),
    (req: AuthenticatedRequest, res) => {
      const b = req.body || {};
      const name = String(b.name || '').trim();
      const email = String(b.email || '').trim().toLowerCase();
      const phone = String(b.phone || '').trim();
      const validRoles: UserRole[] = [
        'manager',
        'agent',
        'accountant',
        'supervisor',
        'storekeeper',
        'partner',
        'client',
      ];
      const role: UserRole = validRoles.includes(b.role) ? b.role : 'agent';
      const passcode = typeof b.passcode === 'string' ? b.passcode.trim() : '';

      if (!name || !email) {
        res.status(400).json({ error: 'Name and email are required.' });
        return;
      }
      if (passcode.length < 4) {
        res.status(400).json({
          error: 'An initial passcode of at least 4 characters is required for cross-device sign-in.',
        });
        return;
      }
      if (db.users.some((u) => u.email.toLowerCase() === email)) {
        res.status(400).json({ error: 'A user with this email already exists.' });
        return;
      }
      const newUser = {
        id: `u-${crypto.randomUUID().slice(0, 6)}`,
        name: name.slice(0, 80),
        email: email.slice(0, 100),
        phone: (phone || '+92-300-0000000').slice(0, 40),
        role,
        businessUnitIds: Array.isArray(b.businessUnitIds)
          ? b.businessUnitIds.filter((id: unknown) => typeof id === 'string')
          : [],
        active: true,
        passcodeHash: hashPasscode(passcode),
      };
      db.users.push(newUser);
      appendAudit(req, 'admin', 'CREATE_USER', `Created ${role} account for ${name} (${email})`);
      saveDatabase();
      res.json({ user: { ...newUser, passcodeHash: undefined } });
    }
  );

  app.patch(
    '/api/admin/users/:id',
    requireAuth,
    requirePermission('admin', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const user = db.users.find((u) => u.id === req.params.id);
      if (!user) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const b = req.body || {};
      if (typeof b.name === 'string' && b.name.trim()) {
        user.name = b.name.trim().slice(0, 80);
      }
      if (typeof b.email === 'string' && b.email.trim()) {
        const nextEmail = b.email.trim().toLowerCase().slice(0, 100);
        if (db.users.some((u) => u.id !== user.id && u.email.toLowerCase() === nextEmail)) {
          res.status(400).json({ error: 'Another user already uses this email.' });
          return;
        }
        user.email = nextEmail;
      }
      if (typeof b.phone === 'string' && b.phone.trim()) {
        user.phone = b.phone.trim().slice(0, 40);
      }
      const validRoles: UserRole[] = [
        'manager',
        'agent',
        'accountant',
        'supervisor',
        'storekeeper',
        'partner',
        'client',
      ];
      if (user.role !== 'owner' && validRoles.includes(b.role)) {
        user.role = b.role;
      }
      if (Array.isArray(b.businessUnitIds)) {
        user.businessUnitIds = b.businessUnitIds.filter((id: unknown) => typeof id === 'string');
      }
      if (user.role !== 'owner' && typeof b.active === 'boolean') {
        user.active = b.active;
      }
      if (typeof b.passcode === 'string' && b.passcode.trim().length > 0) {
        const nextPin = b.passcode.trim();
        if (nextPin.length < 4 || nextPin.length > 64) {
          res.status(400).json({ error: 'Passcode must be between 4 and 64 characters.' });
          return;
        }
        const hashed = hashPasscode(nextPin);
        if (user.role === 'owner') {
          db.ownerAuth = {
            claimed: true,
            passcodeHash: hashed,
            claimedAt: db.ownerAuth.claimedAt || new Date().toISOString(),
          };
        } else {
          user.passcodeHash = hashed;
        }
      }
      appendAudit(req, 'admin', 'EDIT_USER', `Updated user ${user.name} (${user.email})`);
      saveDatabase();
      res.json({ user: { ...user, passcodeHash: undefined } });
    }
  );

  app.delete(
    '/api/admin/users/:id',
    requireAuth,
    requirePermission('admin', 'delete'),
    (req: AuthenticatedRequest, res) => {
      const idx = db.users.findIndex((u) => u.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const target = db.users[idx];
      if (target.role === 'owner' || target.id === req.authUser?.id) {
        res.status(400).json({ error: 'Owner or currently signed-in account cannot be deleted.' });
        return;
      }
      db.users.splice(idx, 1);
      db.sessions.forEach((s) => {
        if (s.userId === target.id) s.revoked = true;
      });
      appendAudit(req, 'admin', 'DELETE_USER', `Deleted user ${target.name} (${target.email})`);
      saveDatabase();
      res.json({ ok: true });
    }
  );

  app.patch(
    '/api/admin/users/:id/toggle',
    requireAuth,
    requirePermission('admin', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const user = db.users.find((u) => u.id === req.params.id);
      if (!user) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      if (user.role === 'owner') {
        res.status(400).json({ error: 'Owner account cannot be deactivated.' });
        return;
      }
      user.active = !user.active;
      if (!user.active) {
        db.sessions.forEach((s) => {
          if (s.userId === user.id) s.revoked = true;
        });
      }
      appendAudit(req, 'admin', 'TOGGLE_USER', `${user.name} set to ${user.active ? 'Active' : 'Suspended'}`);
      saveDatabase();
      res.json({ user: { ...user, passcodeHash: undefined } });
    }
  );

  // Admin: Verified Server Backup Snapshots (List, Create, Restore with Path Confinement)
  app.get(
    '/api/admin/backups',
    requireAuth,
    requirePermission('admin', 'view'),
    (_req: AuthenticatedRequest, res) => {
      res.json({ snapshots: db.backupSnapshots || [] });
    }
  );

  app.post(
    '/api/admin/backups/create',
    requireAuth,
    requirePermission('admin', 'create'),
    (req: AuthenticatedRequest, res) => {
      try {
        const meta = createBackupSnapshotRecord('Manual', req.authUser!.name);
        appendAudit(req, 'admin', 'CREATE_SNAPSHOT', `Verified snapshot ${meta.fileName} (${meta.sizeBytes} bytes)`);
        saveDatabase();
        res.json({ snapshot: meta });
      } catch (err) {
        res.status(500).json({ error: (err as Error).message || 'Failed to create backup snapshot.' });
      }
    }
  );

  app.post(
    '/api/admin/backups/:id/restore',
    requireAuth,
    requirePermission('admin', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const meta = (db.backupSnapshots || []).find((s) => s.id === req.params.id);
      if (!meta) {
        res.status(404).json({ error: 'Backup snapshot not found.' });
        return;
      }
      const targetPath = path.resolve(BACKUP_DIR, meta.fileName);
      if (!targetPath.startsWith(BACKUP_DIR + path.sep) || !fs.existsSync(targetPath)) {
        res.status(404).json({ error: 'Snapshot file missing on disk.' });
        return;
      }
      const raw = fs.readFileSync(targetPath, 'utf8');
      const actualHash = crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
      if (actualHash !== meta.checksumSha256) {
        res.status(400).json({ error: 'Backup snapshot checksum verification failed.' });
        return;
      }
      // Save safety pre-restore snapshot first
      createBackupSnapshotRecord('Pre-Restore', req.authUser!.name);
      const parsed = JSON.parse(raw) as GroupDatabase;
      const check = validateDatabaseRestorePayload(parsed);
      if (!check.valid) {
        res.status(400).json({ error: check.error || 'Corrupt snapshot payload.' });
        return;
      }
      const preservedOwnerAuth = db.ownerAuth;
      const preservedSessions = db.sessions;
      const preservedSnapshots = db.backupSnapshots;
      const preservedPasscodes = new Map(db.users.map((u) => [u.id, u.passcodeHash]));

      db = hydrateDatabaseCollections({
        ...parsed,
        ownerAuth: preservedOwnerAuth,
        sessions: preservedSessions,
        backupSnapshots: preservedSnapshots,
        users: (parsed.users || db.users).map((u) => ({
          ...u,
          passcodeHash: u.passcodeHash || preservedPasscodes.get(u.id),
        })),
      });
      appendAudit(req, 'admin', 'RESTORE_SNAPSHOT', `Restored verified snapshot ${meta.fileName}`);
      saveDatabase();
      res.json({ ok: true, stats: check.stats });
    }
  );

  // Admin: Validate & Restore Full Database Backup (JSON)
  app.post(
    '/api/admin/restore',
    requireAuth,
    requirePermission('admin', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const payload = req.body?.backup;
      const check = validateDatabaseRestorePayload(payload);
      if (!check.valid) {
        res.status(400).json({ error: check.error || 'Invalid backup file.' });
        return;
      }
      const incoming = payload as GroupDatabase;
      const preservedOwnerAuth = db.ownerAuth;
      const preservedSessions = db.sessions;
      const preservedSnapshots = db.backupSnapshots;
      const preservedPasscodes = new Map(db.users.map((u) => [u.id, u.passcodeHash]));

      const defaults = createInitialDatabase();
      db = hydrateDatabaseCollections({
        ...defaults,
        ...incoming,
        ownerAuth: preservedOwnerAuth,
        sessions: preservedSessions,
        backupSnapshots: preservedSnapshots,
        users: (incoming.users || defaults.users).map((u) => ({
          ...u,
          passcodeHash: u.passcodeHash || preservedPasscodes.get(u.id),
        })),
      });
      appendAudit(
        req,
        'admin',
        'RESTORE_BACKUP',
        `Restored full database backup (${check.stats?.units} units, ${check.stats?.bookings} bookings)`
      );
      saveDatabase();
      res.json({ ok: true, stats: check.stats });
    }
  );

  // Settings & Brand Identity + Categories Manager
  app.patch(
    '/api/settings',
    requireAuth,
    requirePermission('settings', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const body = req.body || {};
      if (typeof body.logoDataUrl === 'string' && body.logoDataUrl.length > 0) {
        const isSafeRaster = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(
          body.logoDataUrl
        );
        if (!isSafeRaster || body.logoDataUrl.length > 750_000) {
          res.status(400).json({
            error: 'Logo must be a valid PNG, JPEG, or WebP image under 500 KB.',
          });
          return;
        }
        db.settings.logoDataUrl = body.logoDataUrl;
      } else if (body.logoDataUrl === '') {
        db.settings.logoDataUrl = '';
      }

      if (typeof body.brandName === 'string' && body.brandName.trim()) {
        db.settings.brandName = body.brandName.trim().slice(0, 60);
      }
      if (typeof body.brandTagline === 'string') {
        db.settings.brandTagline = body.brandTagline.trim().slice(0, 90);
      }
      if (['emerald', 'slate', 'blue', 'amber'].includes(body.primaryAccent)) {
        db.settings.primaryAccent = body.primaryAccent;
      }
      if (typeof body.currencyLabel === 'string' && body.currencyLabel.trim()) {
        db.settings.currencyLabel = body.currencyLabel.trim().slice(0, 12);
      }
      if (body.taxRatePct !== undefined) {
        db.settings.taxRatePct = Math.max(0, Math.min(35, Number(body.taxRatePct) || 0));
      }
      if (body.approvalThresholdPkr !== undefined) {
        db.settings.approvalThresholdPkr = Math.max(
          1000,
          Math.round(Number(body.approvalThresholdPkr) || 50000)
        );
      }
      if (body.defaultLanguage === 'en' || body.defaultLanguage === 'ur') {
        db.settings.defaultLanguage = body.defaultLanguage;
      }
      if (typeof body.defaultHijriCalendar === 'boolean') {
        db.settings.defaultHijriCalendar = body.defaultHijriCalendar;
      }
      if (typeof body.invoiceFooterNote === 'string') {
        db.settings.invoiceFooterNote = body.invoiceFooterNote.trim().slice(0, 220);
      }
      if (typeof body.allowOverlappingCncSessions === 'boolean') {
        db.settings.allowOverlappingCncSessions = body.allowOverlappingCncSessions;
      }

      appendAudit(req, 'settings', 'UPDATE_SETTINGS', `Updated group settings (${db.settings.brandName})`);
      saveDatabase();
      res.json({ settings: db.settings });
    }
  );

  app.post(
    '/api/settings/categories',
    requireAuth,
    requirePermission('settings', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const { scope, name } = req.body || {};
      const validScopes: CategoryScope[] = [
        'Expense',
        'Income',
        'Bag Product',
        'Carpenter Design',
        'Inventory',
      ];
      const cleanName = String(name || '').trim();
      if (!validScopes.includes(scope) || !cleanName) {
        res.status(400).json({ error: 'Valid category scope and name are required.' });
        return;
      }
      const exists = db.settings.categories.some(
        (c) => c.scope === scope && c.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (exists) {
        res.status(409).json({ error: 'Category already exists in this scope.' });
        return;
      }
      const category = {
        id: `cat-${crypto.randomUUID().slice(0, 8)}`,
        scope: scope as CategoryScope,
        name: cleanName,
        active: true,
      };
      db.settings.categories.push(category);
      appendAudit(req, 'settings', 'ADD_CATEGORY', `Added ${category.scope} category: ${category.name}`);
      saveDatabase();
      res.json({ category });
    }
  );

  app.patch(
    '/api/settings/categories/:id',
    requireAuth,
    requirePermission('settings', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const cat = db.settings.categories.find((c) => c.id === req.params.id);
      if (!cat) {
        res.status(404).json({ error: 'Category not found.' });
        return;
      }
      if (typeof req.body?.name === 'string' && req.body.name.trim()) {
        const nextName = req.body.name.trim().slice(0, 60);
        const conflict = db.settings.categories.some(
          (c) => c.id !== cat.id && c.scope === cat.scope && c.name.toLowerCase() === nextName.toLowerCase()
        );
        if (conflict) {
          res.status(409).json({ error: 'Another category with this name exists in this scope.' });
          return;
        }
        cat.name = nextName;
      }
      if (typeof req.body?.active === 'boolean') {
        cat.active = req.body.active;
      }
      appendAudit(
        req,
        'settings',
        'UPDATE_CATEGORY',
        `Updated ${cat.scope} category ${cat.name} (active=${cat.active !== false})`
      );
      saveDatabase();
      res.json({ category: cat });
    }
  );

  app.delete(
    '/api/settings/categories/:id',
    requireAuth,
    requirePermission('settings', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const idx = db.settings.categories.findIndex((c) => c.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Category not found.' });
        return;
      }
      const [removed] = db.settings.categories.splice(idx, 1);
      appendAudit(req, 'settings', 'DELETE_CATEGORY', `Removed ${removed.scope} category: ${removed.name}`);
      saveDatabase();
      res.json({ ok: true });
    }
  );

  // Group Directory: Customers & Suppliers
  app.post('/api/customers', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!['owner', 'manager', 'agent', 'supervisor', 'accountant'].includes(req.effectiveRole!)) {
      res.status(403).json({ error: 'Permission denied for adding customers.' });
      return;
    }
    const { businessUnitId, name, phone, email, cnic, address, notes, nomineeName, nomineeRelation } =
      req.body || {};
    const cleanName = String(name || '').trim();
    const cleanPhone = String(phone || '').trim();
    if (!cleanName || !cleanPhone) {
      res.status(400).json({ error: 'Customer name and phone are required.' });
      return;
    }
    const unitId = String(businessUnitId || 'unit-re');
    const todayIso = new Date().toISOString().slice(0, 10);
    const customer = {
      id: `cust-${crypto.randomUUID().slice(0, 8)}`,
      customerCode: `CUST-${String(db.customers.length + 1).padStart(4, '0')}`,
      businessUnitId: unitId,
      name: cleanName,
      phone: cleanPhone,
      email: String(email || '').trim(),
      cnic: String(cnic || '').trim(),
      address: String(address || 'Lahore').trim(),
      notes: String(notes || '').trim(),
      creditBalance: 0,
      createdAt: todayIso,
    };
    db.customers.unshift(customer);

    let createdClient = null;
    if (unitId === 'unit-re') {
      createdClient = {
        id: `cli-${crypto.randomUUID().slice(0, 8)}`,
        businessUnitId: 'unit-re',
        name: cleanName,
        cnic: customer.cnic || '35202-0000000-0',
        phone: cleanPhone,
        nomineeName: String(nomineeName || 'Next of Kin').trim(),
        nomineeRelation: String(nomineeRelation || 'Family').trim(),
        address: customer.address,
        assignedAgentId: req.authUser?.id,
      };
      db.clients.unshift(createdClient);
    }

    appendAudit(req, 'customers', 'ADD_CUSTOMER', `${customer.customerCode} ${customer.name} (${unitId})`);
    saveDatabase();
    res.json({ customer, client: createdClient });
  });

  app.patch('/api/customers/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!['owner', 'manager', 'agent', 'supervisor', 'accountant'].includes(req.effectiveRole!)) {
      res.status(403).json({ error: 'Permission denied for editing customers.' });
      return;
    }
    const customer = db.customers.find((c) => c.id === req.params.id);
    if (!customer) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    const b = req.body || {};
    if (typeof b.name === 'string' && b.name.trim()) customer.name = b.name.trim().slice(0, 120);
    if (typeof b.phone === 'string' && b.phone.trim()) customer.phone = b.phone.trim().slice(0, 40);
    if (typeof b.address === 'string') customer.address = b.address.trim().slice(0, 220);
    if (typeof b.email === 'string') customer.email = b.email.trim().slice(0, 100);
    if (typeof b.cnic === 'string') customer.cnic = b.cnic.trim().slice(0, 30);
    if (typeof b.notes === 'string') customer.notes = b.notes.trim().slice(0, 300);
    customer.updatedAt = new Date().toISOString();
    appendAudit(req, 'customers', 'EDIT_CUSTOMER', `${customer.customerCode || customer.id} ${customer.name}`);
    saveDatabase();
    res.json({ customer });
  });

  app.delete('/api/customers/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!['owner', 'manager', 'supervisor', 'accountant', 'agent'].includes(req.effectiveRole!)) {
      res.status(403).json({ error: 'Permission denied for deleting customers.' });
      return;
    }
    const idx = db.customers.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    const [removed] = db.customers.splice(idx, 1);
    appendAudit(
      req,
      'customers',
      'DELETE_CUSTOMER',
      `${removed.customerCode || removed.id} ${removed.name} (${removed.businessUnitId})`
    );
    saveDatabase();
    res.json({ ok: true });
  });

  app.post('/api/suppliers', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!['owner', 'manager', 'accountant', 'supervisor', 'storekeeper'].includes(req.effectiveRole!)) {
      res.status(403).json({ error: 'Permission denied for adding suppliers.' });
      return;
    }
    const { businessUnitId, name, contactPerson, phone, category, paymentTerms, payableBalance } =
      req.body || {};
    const cleanName = String(name || '').trim();
    if (!cleanName) {
      res.status(400).json({ error: 'Supplier name is required.' });
      return;
    }
    const supplier = {
      id: `sup-${crypto.randomUUID().slice(0, 8)}`,
      businessUnitId: String(businessUnitId || 'unit-bag'),
      name: cleanName,
      contactPerson: String(contactPerson || cleanName).trim(),
      phone: String(phone || '+92-300-0000000').trim(),
      category: String(category || 'General Supplies').trim(),
      paymentTerms: String(paymentTerms || '15 Days Credit').trim(),
      payableBalance: Math.max(0, Math.round(Number(payableBalance) || 0)),
      createdAt: new Date().toISOString().slice(0, 10),
    };
    db.suppliers.unshift(supplier);
    appendAudit(req, 'suppliers', 'ADD_SUPPLIER', `${supplier.name} (${supplier.category})`);
    saveDatabase();
    res.json({ supplier });
  });

  // Supplier Bills & Supplier Payments (Accruals without double-counting OpEx)
  app.post('/api/suppliers/bills', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!['owner', 'manager', 'accountant', 'supervisor', 'storekeeper'].includes(req.effectiveRole!)) {
      res.status(403).json({ error: 'Permission denied for recording supplier bills.' });
      return;
    }
    const b = req.body || {};
    const supplier = db.suppliers.find((s) => s.id === b.supplierId);
    if (!supplier) {
      res.status(404).json({ error: 'Supplier not found.' });
      return;
    }
    const rawItems = Array.isArray(b.items) ? b.items : [];
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'At least one supplier bill line item is required.' });
      return;
    }
    const billDate = typeof b.date === 'string' && b.date ? b.date : new Date().toISOString().slice(0, 10);
    if (!Array.isArray(db.supplierBills)) db.supplierBills = [];
    if (!Array.isArray(db.stockMovements)) db.stockMovements = [];

    const items = rawItems.map((it: Record<string, unknown>, idx: number) => {
      const qty = Math.max(1, Number(it.qty) || 1);
      const unitCost = Math.max(0, Math.round(Number(it.unitCost) || 0));
      return {
        id: `sbi-${crypto.randomUUID().slice(0, 6)}-${idx}`,
        itemKind: it.itemKind === 'Inventory' ? ('Inventory' as const) : ('Raw Material' as const),
        itemId: typeof it.itemId === 'string' && it.itemId ? it.itemId : undefined,
        description: String(it.description || 'Material supply').trim(),
        specs: typeof it.specs === 'string' ? it.specs.trim() : undefined,
        qty,
        unit: String(it.unit || 'Pcs').trim(),
        unitCost,
        lineTotal: Math.round(qty * unitCost),
      };
    });

    const totalAmount = items.reduce((s: number, i: { lineTotal: number }) => s + i.lineTotal, 0);
    if (totalAmount <= 0) {
      res.status(400).json({ error: 'Supplier bill total must be greater than zero.' });
      return;
    }

    const bill = {
      id: `sbill-${crypto.randomUUID().slice(0, 8)}`,
      billNo: `SB-${supplier.businessUnitId === 'unit-carp' ? 'QACNC' : 'GRP'}-${String(db.supplierBills.length + 1).padStart(3, '0')}`,
      businessUnitId: supplier.businessUnitId,
      supplierId: supplier.id,
      supplierName: supplier.name,
      date: billDate,
      dueDate: typeof b.dueDate === 'string' && b.dueDate ? b.dueDate : undefined,
      items,
      totalAmount,
      paidAmount: 0,
      notes: typeof b.notes === 'string' ? b.notes.trim() : undefined,
      createdBy: req.authUser!.name,
      createdAt: new Date().toISOString(),
    };
    db.supplierBills.unshift(bill);
    supplier.payableBalance += totalAmount;

    // Receive stock into linked inventory / raw materials (no OpEx double-count)
    for (const item of items) {
      if (!item.itemId) continue;
      if (item.itemKind === 'Raw Material') {
        const mat = db.rawMaterials.find((m) => m.id === item.itemId);
        if (mat) {
          const prev = mat.stockQty;
          mat.stockQty = Number((mat.stockQty + item.qty).toFixed(3));
          if (item.unitCost > 0) mat.unitCost = item.unitCost;
          mat.lastRestockedAt = billDate;
          db.stockMovements.unshift({
            id: `smov-${crypto.randomUUID().slice(0, 8)}`,
            movementNo: `STK-${billDate.slice(0, 4)}-${String(db.stockMovements.length + 1).padStart(3, '0')}`,
            businessUnitId: supplier.businessUnitId,
            itemKind: 'Raw Material',
            itemId: mat.id,
            itemName: mat.name,
            unit: mat.unit,
            movementType: 'Purchase',
            qtyDelta: item.qty,
            previousQty: prev,
            newQty: mat.stockQty,
            unitCost: item.unitCost,
            totalValue: item.lineTotal,
            date: billDate,
            supplierId: supplier.id,
            supplierName: supplier.name,
            billId: bill.id,
            reason: `Purchase bill ${bill.billNo}`,
            performedBy: req.authUser!.name,
            createdAt: new Date().toISOString(),
          });
        }
      } else {
        const inv = db.inventoryItems.find((i) => i.id === item.itemId);
        if (inv) {
          const prev = inv.stockQty;
          inv.stockQty = Number((inv.stockQty + item.qty).toFixed(3));
          inv.updatedAt = billDate;
          db.stockMovements.unshift({
            id: `smov-${crypto.randomUUID().slice(0, 8)}`,
            movementNo: `STK-${billDate.slice(0, 4)}-${String(db.stockMovements.length + 1).padStart(3, '0')}`,
            businessUnitId: supplier.businessUnitId,
            itemKind: 'Inventory',
            itemId: inv.id,
            itemName: inv.name,
            unit: inv.unit,
            movementType: 'Purchase',
            qtyDelta: item.qty,
            previousQty: prev,
            newQty: inv.stockQty,
            unitCost: item.unitCost,
            totalValue: item.lineTotal,
            date: billDate,
            supplierId: supplier.id,
            supplierName: supplier.name,
            billId: bill.id,
            reason: `Purchase bill ${bill.billNo}`,
            performedBy: req.authUser!.name,
            createdAt: new Date().toISOString(),
          });
        }
      }
    }

    const payAcc = db.accounts.find((a) => a.id === 'acc-2001');
    if (payAcc) payAcc.balance += totalAmount;

    appendAudit(req, 'suppliers', 'RECORD_SUPPLIER_BILL', `${bill.billNo} (${supplier.name}) · PKR ${totalAmount}`);
    saveDatabase();
    res.json({ bill, supplier });
  });

  app.post('/api/suppliers/payments', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!['owner', 'manager', 'accountant'].includes(req.effectiveRole!)) {
      res.status(403).json({ error: 'Only Owner, Manager, or Accountant can post supplier payments.' });
      return;
    }
    const b = req.body || {};
    const supplier = db.suppliers.find((s) => s.id === b.supplierId);
    if (!supplier) {
      res.status(404).json({ error: 'Supplier not found.' });
      return;
    }
    const amt = Math.round(Number(b.amount) || 0);
    if (amt <= 0) {
      res.status(400).json({ error: 'Supplier payment amount must be positive.' });
      return;
    }
    const method = resolveCncMethod(b.method);
    const payDate = typeof b.date === 'string' && b.date ? b.date : new Date().toISOString().slice(0, 10);
    if (!Array.isArray(db.supplierPayments)) db.supplierPayments = [];

    const payment = {
      id: `spay-${crypto.randomUUID().slice(0, 8)}`,
      voucherNo: `SPV-${payDate.slice(0, 4)}-${String(db.supplierPayments.length + 1).padStart(3, '0')}`,
      businessUnitId: supplier.businessUnitId,
      supplierId: supplier.id,
      supplierName: supplier.name,
      billId: typeof b.billId === 'string' && b.billId ? b.billId : undefined,
      date: payDate,
      amount: amt,
      method,
      referenceNo: typeof b.referenceNo === 'string' ? b.referenceNo.trim() : undefined,
      notes: typeof b.notes === 'string' ? b.notes.trim() : undefined,
      paidBy: req.authUser!.name,
      createdAt: new Date().toISOString(),
    };
    db.supplierPayments.unshift(payment);
    supplier.payableBalance = Math.max(0, supplier.payableBalance - amt);
    if (payment.billId && Array.isArray(db.supplierBills)) {
      const bill = db.supplierBills.find((bl) => bl.id === payment.billId);
      if (bill) bill.paidAmount = Math.min(bill.totalAmount, bill.paidAmount + amt);
    }

    const unit = db.businessUnits.find((u) => u.id === supplier.businessUnitId);
    if (unit) {
      if (method === 'Cash') unit.cashInHand = Math.max(0, unit.cashInHand - amt);
      else unit.bankBalance = Math.max(0, unit.bankBalance - amt);
    }
    const cashAcc = db.accounts.find((a) => a.id === (method === 'Cash' ? 'acc-1001' : 'acc-1002'));
    const payAcc = db.accounts.find((a) => a.id === 'acc-2001');
    if (cashAcc) cashAcc.balance = Math.max(0, cashAcc.balance - amt);
    if (payAcc) payAcc.balance = Math.max(0, payAcc.balance - amt);

    appendAudit(req, 'suppliers', 'PAY_SUPPLIER', `${payment.voucherNo} -> ${supplier.name} (PKR ${amt})`);
    saveDatabase();
    res.json({ payment, supplier });
  });

  // Inventory Items, Raw Materials & Audited Stock Movements Ledger
  app.post('/api/inventory/movements', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!['owner', 'manager', 'supervisor', 'storekeeper'].includes(req.effectiveRole!)) {
      res.status(403).json({ error: 'Permission denied for stock movements.' });
      return;
    }
    const b = req.body || {};
    const validTypes = ['Purchase', 'Order Usage', 'Return', 'Wastage', 'Adjustment'] as const;
    const movementType = validTypes.includes(b.movementType) ? b.movementType : 'Order Usage';
    const itemKind = b.itemKind === 'Inventory' ? ('Inventory' as const) : ('Raw Material' as const);
    const rawQty = Number(b.qty) || 0;
    if (rawQty <= 0 && movementType !== 'Adjustment') {
      res.status(400).json({ error: 'Movement quantity must be greater than zero.' });
      return;
    }
    const signedDelta =
      movementType === 'Purchase' || movementType === 'Return'
        ? Math.abs(rawQty)
        : movementType === 'Adjustment'
          ? rawQty
          : -Math.abs(rawQty);
    if (signedDelta === 0) {
      res.status(400).json({ error: 'Non-zero adjustment quantity required.' });
      return;
    }

    const mat =
      itemKind === 'Raw Material'
        ? db.rawMaterials.find((m) => m.id === b.itemId)
        : undefined;
    const inv =
      itemKind === 'Inventory'
        ? db.inventoryItems.find((i) => i.id === b.itemId)
        : undefined;
    const target = mat || inv;
    if (!target) {
      res.status(404).json({ error: 'Selected material or inventory item not found.' });
      return;
    }

    const reason = typeof b.reason === 'string' ? b.reason.trim() : '';
    const check = validateStockMovement({
      currentQty: target.stockQty,
      movementType,
      qtyDelta: signedDelta,
      authorizedOverride: Boolean(b.authorizedOverride),
      role: req.effectiveRole,
      reason,
    });
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }

    const prevQty = target.stockQty;
    target.stockQty = check.newQty;
    const movDate = typeof b.date === 'string' && b.date ? b.date : new Date().toISOString().slice(0, 10);
    if (mat) mat.lastRestockedAt = movDate;
    if (inv) inv.updatedAt = movDate;

    const order = b.orderId ? db.carpenterOrders.find((o) => o.id === b.orderId) : undefined;
    if (order && movementType === 'Order Usage') {
      order.materialCost = Math.max(0, order.materialCost + Math.round(Math.abs(signedDelta) * target.unitCost));
    }

    if (!Array.isArray(db.stockMovements)) db.stockMovements = [];
    const movement = {
      id: `smov-${crypto.randomUUID().slice(0, 8)}`,
      movementNo: `STK-${movDate.slice(0, 4)}-${String(db.stockMovements.length + 1).padStart(3, '0')}`,
      businessUnitId: target.businessUnitId,
      itemKind,
      itemId: target.id,
      itemName: target.name,
      unit: target.unit,
      movementType,
      qtyDelta: signedDelta,
      previousQty: prevQty,
      newQty: target.stockQty,
      unitCost: target.unitCost,
      totalValue: Math.round(Math.abs(signedDelta) * target.unitCost),
      date: movDate,
      orderId: order?.id,
      orderNo: order?.orderNo,
      reason: reason || `${movementType}${order ? ` for ${order.orderNo}` : ''}`,
      authorizedOverride: Boolean(b.authorizedOverride && check.newQty < 0),
      performedBy: req.authUser!.name,
      createdAt: new Date().toISOString(),
    };
    db.stockMovements.unshift(movement);

    appendAudit(
      req,
      'inventory',
      'STOCK_MOVEMENT',
      `${movement.movementNo} ${movementType} ${target.name} (${signedDelta >= 0 ? `+${signedDelta}` : signedDelta} -> ${target.stockQty})`
    );
    saveDatabase();
    res.json({ movement, item: target });
  });

  app.post('/api/inventory/items', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!['owner', 'manager', 'supervisor', 'storekeeper'].includes(req.effectiveRole!)) {
      res.status(403).json({ error: 'Permission denied for inventory management.' });
      return;
    }
    const { businessUnitId, sku, name, category, unit, stockQty, reorderLevel, unitCost, salePrice } =
      req.body || {};
    if (!name || !sku) {
      res.status(400).json({ error: 'SKU and inventory item name are required.' });
      return;
    }
    const item = {
      id: `inv-${crypto.randomUUID().slice(0, 8)}`,
      businessUnitId: String(businessUnitId || 'unit-bag'),
      sku: String(sku).trim().toUpperCase(),
      name: String(name).trim(),
      category: String(category || 'Finished Bags Stock').trim(),
      unit: String(unit || 'Pcs').trim(),
      stockQty: Math.max(0, Math.round(Number(stockQty) || 0)),
      reorderLevel: Math.max(0, Math.round(Number(reorderLevel) || 100)),
      unitCost: Math.max(0, Math.round(Number(unitCost) || 0)),
      salePrice: Math.max(0, Math.round(Number(salePrice) || 0)),
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    db.inventoryItems.unshift(item);
    appendAudit(req, 'inventory', 'ADD_INVENTORY_ITEM', `${item.sku} · ${item.name} (${item.stockQty} ${item.unit})`);
    saveDatabase();
    res.json({ item });
  });

  app.patch('/api/inventory/items/:id/adjust', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!['owner', 'manager', 'supervisor', 'storekeeper'].includes(req.effectiveRole!)) {
      res.status(403).json({ error: 'Permission denied for inventory adjustment.' });
      return;
    }
    const item = db.inventoryItems.find((i) => i.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Inventory item not found.' });
      return;
    }
    const delta = Math.round(Number(req.body?.delta) || 0);
    item.stockQty = Math.max(0, item.stockQty + delta);
    item.updatedAt = new Date().toISOString().slice(0, 10);
    appendAudit(req, 'inventory', 'ADJUST_INVENTORY', `${item.sku} (${delta >= 0 ? `+${delta}` : delta}) -> ${item.stockQty}`);
    saveDatabase();
    res.json({ item });
  });

  app.post('/api/raw-materials', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!['owner', 'manager', 'supervisor', 'storekeeper'].includes(req.effectiveRole!)) {
      res.status(403).json({ error: 'Permission denied for adding raw materials.' });
      return;
    }
    const { businessUnitId, sku, name, category, materialSpecs, unit, stockQty, reorderLevel, unitCost, supplierName } =
      req.body || {};
    if (!sku || !name) {
      res.status(400).json({ error: 'SKU and raw material name are required.' });
      return;
    }
    const validCats = ['MDF Sheet', 'Wood', 'Tool / Bit', 'Consumable', 'Fabric / Paper', 'Other'] as const;
    const matCategory = validCats.includes(category) ? category : 'Other';
    const material = {
      id: `rm-${crypto.randomUUID().slice(0, 8)}`,
      businessUnitId: String(businessUnitId || 'unit-bag'),
      sku: String(sku).trim().toUpperCase(),
      name: String(name).trim(),
      category: matCategory,
      materialSpecs:
        materialSpecs && typeof materialSpecs === 'object'
          ? {
              thicknessMm: Number(materialSpecs.thicknessMm) || undefined,
              sheetSize: typeof materialSpecs.sheetSize === 'string' ? materialSpecs.sheetSize.trim() : undefined,
              boardType: typeof materialSpecs.boardType === 'string' ? materialSpecs.boardType.trim() : undefined,
              bitSize: typeof materialSpecs.bitSize === 'string' ? materialSpecs.bitSize.trim() : undefined,
            }
          : undefined,
      unit: String(unit || 'Kg').trim(),
      stockQty: Math.max(0, Math.round(Number(stockQty) || 0)),
      reorderLevel: Math.max(0, Math.round(Number(reorderLevel) || 100)),
      unitCost: Math.max(0, Math.round(Number(unitCost) || 0)),
      supplierName: String(supplierName || 'Local Supplier').trim(),
      lastRestockedAt: new Date().toISOString().slice(0, 10),
    };
    db.rawMaterials.unshift(material);
    appendAudit(req, 'inventory', 'ADD_RAW_MATERIAL', `${material.sku} · ${material.name}`);
    saveDatabase();
    res.json({ material });
  });

  // Accounting: Record Income Voucher (preserves Trial Balance equality)
  app.post(
    '/api/accounting/incomes',
    requireAuth,
    requirePermission('accounting', 'create'),
    (req: AuthenticatedRequest, res) => {
      const { businessUnitId, category, payer, amount, paymentMode, referenceNo, notes } =
        req.body || {};
      const amt = Math.round(Number(amount) || 0);
      if (!category || !payer || amt <= 0) {
        res.status(400).json({ error: 'Category, payer name, and positive amount are required.' });
        return;
      }
      const unitId = String(businessUnitId || 'unit-re');
      const mode = resolveCncMethod(paymentMode);
      const income = {
        id: `inc-${crypto.randomUUID().slice(0, 8)}`,
        businessUnitId: unitId,
        date: new Date().toISOString().slice(0, 10),
        category: String(category).trim(),
        payer: String(payer).trim(),
        amount: amt,
        paymentMode: mode,
        referenceNo: String(referenceNo || `INC-${100 + db.incomes.length}`).trim(),
        notes: String(notes || 'Recorded income voucher').trim(),
      };
      db.incomes.unshift(income);

      const unit = db.businessUnits.find((u) => u.id === unitId);
      if (unit) {
        if (mode === 'Cash') unit.cashInHand += amt;
        else unit.bankBalance += amt;
      }
      const assetAcc = db.accounts.find((a) => a.id === (mode === 'Cash' ? 'acc-1001' : 'acc-1002'));
      const revAcc = db.accounts.find((a) => a.id === 'acc-4001');
      if (assetAcc) assetAcc.balance += amt;
      if (revAcc) revAcc.balance += amt;

      appendAudit(req, 'accounting', 'RECORD_INCOME', `${income.category} (${income.payer}) · PKR ${amt}`);
      saveDatabase();
      res.json({ income });
    }
  );

  // Website CMS (Content Management Center - CMC)
  app.patch(
    '/api/cms',
    requireAuth,
    requirePermission('cms', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const cur = db.cms;

      const str = (v: unknown, fallback: string, maxLen = 240) =>
        typeof v === 'string' ? v.trim().slice(0, maxLen) : fallback;

      const allowedDivisions: CmsShowcaseItem['division'][] = [
        'Real Estate',
        'Property Marketing',
        'Bag Factory',
        'Carpenter CNC',
      ];

      const nextMetrics: CmsMetric[] = Array.isArray(body.metrics)
        ? body.metrics.slice(0, 6).map((m: Record<string, unknown>, i: number) => ({
            id: typeof m?.id === 'string' && m.id ? m.id : `met-${i + 1}`,
            value: str(m?.value, '0', 30),
            label: str(m?.label, 'Metric', 60),
            detail: str(m?.detail, '', 140),
          }))
        : cur.metrics;

      const nextDivisions: CmsDivisionCard[] = Array.isArray(body.divisions)
        ? body.divisions.slice(0, 10).map((d: Record<string, unknown>, i: number) => ({
            id: typeof d?.id === 'string' && d.id ? d.id : `div-${i + 1}`,
            businessUnitId: str(d?.businessUnitId, `unit-${i + 1}`, 30),
            numberLabel: str(d?.numberLabel, String(i + 1).padStart(2, '0'), 6),
            title: str(d?.title, 'Division', 80),
            subtitle: str(d?.subtitle, '', 110),
            summary: str(d?.summary, '', 420),
            highlights: Array.isArray(d?.highlights)
              ? d.highlights
                  .slice(0, 5)
                  .map((h) => String(h || '').trim().slice(0, 140))
                  .filter(Boolean)
              : [],
            imageUrl: sanitizePublicAssetUrl(d?.imageUrl, DEFAULT_SITE_ASSETS.hero),
            ctaLabel: str(d?.ctaLabel, 'Request Quote', 45),
            visible: d?.visible !== false,
          }))
        : cur.divisions;

      const nextShowcase: CmsShowcaseItem[] = Array.isArray(body.showcaseItems)
        ? body.showcaseItems.slice(0, 20).map((s: Record<string, unknown>, i: number) => ({
            id: typeof s?.id === 'string' && s.id ? s.id : `shw-${i + 1}`,
            division: allowedDivisions.includes(s?.division as CmsShowcaseItem['division'])
              ? (s.division as CmsShowcaseItem['division'])
              : 'Real Estate',
            title: str(s?.title, 'Featured Offering', 110),
            specSummary: str(s?.specSummary, '', 180),
            priceLabel: str(s?.priceLabel, 'On Request', 50),
            imageUrl: sanitizePublicAssetUrl(s?.imageUrl, DEFAULT_SITE_ASSETS.realEstate),
            featured: Boolean(s?.featured),
            visible: s?.visible !== false,
          }))
        : cur.showcaseItems;

      const nextTestimonials: CmsTestimonial[] = Array.isArray(body.testimonials)
        ? body.testimonials.slice(0, 12).map((t: Record<string, unknown>, i: number) => ({
            id: typeof t?.id === 'string' && t.id ? t.id : `tst-${i + 1}`,
            quote: str(t?.quote, '', 420),
            authorName: str(t?.authorName, 'Client', 80),
            authorTitle: str(t?.authorTitle, '', 80),
            companyOrCity: str(t?.companyOrCity, '', 80),
            visible: t?.visible !== false,
          }))
        : cur.testimonials;

      db.cms = {
        heroKicker: str(body.heroKicker, cur.heroKicker, 110),
        heroTitle: str(body.heroTitle, cur.heroTitle, 180) || cur.heroTitle,
        heroSubtitle: str(body.heroSubtitle, cur.heroSubtitle, 420),
        heroPrimaryCtaLabel: str(body.heroPrimaryCtaLabel, cur.heroPrimaryCtaLabel, 45) || cur.heroPrimaryCtaLabel,
        heroSecondaryCtaLabel: str(body.heroSecondaryCtaLabel, cur.heroSecondaryCtaLabel, 45) || cur.heroSecondaryCtaLabel,
        heroImageUrl: sanitizePublicAssetUrl(body.heroImageUrl ?? cur.heroImageUrl, DEFAULT_SITE_ASSETS.hero),
        aboutHeadline: str(body.aboutHeadline, cur.aboutHeadline, 140),
        aboutSummary: str(body.aboutSummary, cur.aboutSummary, 500),
        showDivisions: typeof body.showDivisions === 'boolean' ? body.showDivisions : cur.showDivisions,
        showShowcase: typeof body.showShowcase === 'boolean' ? body.showShowcase : cur.showShowcase,
        showTestimonials: typeof body.showTestimonials === 'boolean' ? body.showTestimonials : cur.showTestimonials,
        showLiveInventoryStats:
          typeof body.showLiveInventoryStats === 'boolean'
            ? body.showLiveInventoryStats
            : cur.showLiveInventoryStats,
        inquiriesEnabled:
          typeof body.inquiriesEnabled === 'boolean' ? body.inquiriesEnabled : cur.inquiriesEnabled,
        contactPhone: str(body.contactPhone, cur.contactPhone, 40),
        contactWhatsApp: str(body.contactWhatsApp, cur.contactWhatsApp, 40),
        contactEmail: str(body.contactEmail, cur.contactEmail, 100),
        officeAddress: str(body.officeAddress, cur.officeAddress, 220),
        businessHours: str(body.businessHours, cur.businessHours, 120),
        footerNote: str(body.footerNote, cur.footerNote, 220),
        metrics: nextMetrics,
        divisions: nextDivisions,
        showcaseItems: nextShowcase,
        testimonials: nextTestimonials,
      };

      appendAudit(req, 'cms', 'UPDATE_CMS', `Published website CMS updates (${db.cms.heroTitle.slice(0, 48)})`);
      saveDatabase();
      res.json({ cms: db.cms });
    }
  );

  app.patch(
    '/api/cms/inquiries/:id',
    requireAuth,
    requirePermission('cms', 'edit'),
    (req: AuthenticatedRequest, res) => {
      const inq = db.websiteInquiries.find((item) => item.id === req.params.id);
      if (!inq) {
        res.status(404).json({ error: 'Website inquiry not found.' });
        return;
      }
      const nextStatus = req.body?.status;
      if (!['New', 'Contacted', 'Converted'].includes(nextStatus)) {
        res.status(400).json({ error: 'Invalid inquiry status.' });
        return;
      }
      inq.status = nextStatus;
      appendAudit(req, 'cms', 'UPDATE_INQUIRY_STATUS', `${inq.name} (${inq.division}) -> ${nextStatus}`);
      saveDatabase();
      res.json({ inquiry: inq });
    }
  );

  if (!IS_NETLIFY) {
    // Vite dev middleware or production static build
    if (process.env.NODE_ENV !== 'production') {
      // Variable specifier keeps Netlify's function bundler from pulling in vite.
      const vitePkg: string = 'vite';
      const { createServer: createViteServer } = (await import(vitePkg)) as any;
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }

    const PORT = Number(process.env.PORT) || 3000;
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Markaz Group OS running on http://0.0.0.0:${PORT}`);
    });
  }

  return app;
}

export const appPromise = startServer();
if (!IS_NETLIFY) {
  appPromise.catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
