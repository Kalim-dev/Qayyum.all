import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
type TransportType = 'ble' | 'cable' | 'hybrid' | 'internal' | 'nfc' | 'smart-card' | 'usb';
import type { AppModule, GroupDatabase, PermissionAction, UserAccount, UserRole } from '../src/types/erp';
import { hasPermission } from '../src/utils/rbac';

const SESSION_SIGNING_KEY = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface PendingChallenge {
  challenge: string;
  userId: string;
  expiresAt: number;
}

const challengeStore = new Map<string, PendingChallenge>();

export function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasscodeHash(passcode: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derivedBuf = crypto.scryptSync(passcode, salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derivedBuf.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, originalBuf);
}

export function verifyOwnerPasscode(passcode: string, db: GroupDatabase): boolean {
  const envPasscode = (process.env.OWNER_PASSCODE || '').trim();
  if (envPasscode.length > 0) {
    const a = crypto.createHash('sha256').update(passcode).digest();
    const b = crypto.createHash('sha256').update(envPasscode).digest();
    return crypto.timingSafeEqual(a, b);
  }
  if (db.ownerAuth.claimed && db.ownerAuth.passcodeHash) {
    return verifyPasscodeHash(passcode, db.ownerAuth.passcodeHash);
  }
  return false;
}

export function isOwnerClaimedOrConfigured(db: GroupDatabase): boolean {
  const envPasscode = (process.env.OWNER_PASSCODE || '').trim();
  return envPasscode.length > 0 || (db.ownerAuth.claimed && Boolean(db.ownerAuth.passcodeHash));
}

export function issueSessionToken(sessionId: string, userId: string): string {
  const payload = Buffer.from(JSON.stringify({ sid: sessionId, uid: userId, iat: Date.now() })).toString(
    'base64url'
  );
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): { sid: string; uid: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof parsed.sid === 'string' && typeof parsed.uid === 'string') {
      return { sid: parsed.sid, uid: parsed.uid };
    }
    return null;
  } catch {
    return null;
  }
}

export function resolveRpContext(req: Request): { rpID: string; origin: string } {
  const forwardedHost = (req.headers['x-forwarded-host'] as string) || req.headers.host || 'localhost:3000';
  const hostNoPort = forwardedHost.split(',')[0].trim().split(':')[0];
  const originHeader = req.headers.origin;
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0].trim() || req.protocol || 'http';
  const origin = originHeader || `${proto}://${forwardedHost.split(',')[0].trim()}`;
  return {
    rpID: hostNoPort || 'localhost',
    origin,
  };
}

export async function createWebAuthnRegistration(
  req: Request,
  user: UserAccount,
  db: GroupDatabase
) {
  const { rpID } = resolveRpContext(req);
  const existing = db.webauthnCredentials.filter((c) => c.userId === user.id);

  const options = await generateRegistrationOptions({
    rpName: 'Markaz Group OS',
    rpID,
    userName: user.email,
    userDisplayName: user.name,
    attestationType: 'none',
    authenticatorSelection: {
      authenticatorAttachment: 'platform',
      userVerification: 'required',
      residentKey: 'preferred',
    },
    excludeCredentials: existing.map((c) => ({
      id: c.credentialId,
      transports: (c.transports || ['internal']) as TransportType[],
    })),
  });

  const challengeId = crypto.randomUUID();
  challengeStore.set(challengeId, {
    challenge: options.challenge,
    userId: user.id,
    expiresAt: Date.now() + 5 * 60 * 1000,
  });

  return { challengeId, options };
}

export async function verifyWebAuthnRegistration(params: {
  req: Request;
  challengeId: string;
  response: unknown;
  deviceName: string;
  db: GroupDatabase;
}) {
  const pending = challengeStore.get(params.challengeId);
  challengeStore.delete(params.challengeId);
  if (!pending || pending.expiresAt < Date.now()) {
    throw new Error('Biometric registration challenge expired. Please try again.');
  }

  const { rpID, origin } = resolveRpContext(params.req);
  const verification = await verifyRegistrationResponse({
    response: params.response as Parameters<typeof verifyRegistrationResponse>[0]['response'],
    expectedChallenge: pending.challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: false,
  });

  if (!verification.verified || !verification.registrationInfo) {
    throw new Error('Fingerprint credential could not be verified.');
  }

  const { credential } = verification.registrationInfo;
  const record = {
    id: `wa-${crypto.randomUUID().slice(0, 8)}`,
    userId: pending.userId,
    credentialId: credential.id,
    publicKey: Buffer.from(credential.publicKey).toString('base64url'),
    counter: credential.counter,
    transports: credential.transports || ['internal'],
    deviceName: params.deviceName || 'Biometric Device',
    createdAt: new Date().toISOString(),
  };

  params.db.webauthnCredentials.push(record);
  return record;
}

export async function createWebAuthnLoginOptions(req: Request, db: GroupDatabase, userId?: string) {
  const { rpID } = resolveRpContext(req);
  const creds = userId
    ? db.webauthnCredentials.filter((c) => c.userId === userId)
    : db.webauthnCredentials;

  if (creds.length === 0) {
    throw new Error('No fingerprint passkeys enrolled yet.');
  }

  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: 'preferred',
    allowCredentials: creds.map((c) => ({
      id: c.credentialId,
      transports: (c.transports || ['internal']) as TransportType[],
    })),
  });

  const challengeId = crypto.randomUUID();
  challengeStore.set(challengeId, {
    challenge: options.challenge,
    userId: userId || creds[0].userId,
    expiresAt: Date.now() + 5 * 60 * 1000,
  });

  return { challengeId, options };
}

export async function verifyWebAuthnLogin(params: {
  req: Request;
  challengeId: string;
  response: { id: string } & Record<string, unknown>;
  db: GroupDatabase;
}) {
  const pending = challengeStore.get(params.challengeId);
  challengeStore.delete(params.challengeId);
  if (!pending || pending.expiresAt < Date.now()) {
    throw new Error('Biometric challenge expired. Please tap Unlock again.');
  }

  const cred = params.db.webauthnCredentials.find((c) => c.credentialId === params.response.id);
  if (!cred) {
    throw new Error('Unrecognized fingerprint passkey.');
  }

  const { rpID, origin } = resolveRpContext(params.req);
  const verification = await verifyAuthenticationResponse({
    response: params.response as unknown as Parameters<typeof verifyAuthenticationResponse>[0]['response'],
    expectedChallenge: pending.challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    credential: {
      id: cred.credentialId,
      publicKey: new Uint8Array(Buffer.from(cred.publicKey, 'base64url')),
      counter: cred.counter,
      transports: (cred.transports || ['internal']) as TransportType[],
    },
    requireUserVerification: false,
  });

  if (!verification.verified) {
    throw new Error('Fingerprint verification failed.');
  }

  cred.counter = verification.authenticationInfo.newCounter;
  cred.lastUsedAt = new Date().toISOString();

  const user = params.db.users.find((u) => u.id === cred.userId && u.active);
  if (!user) throw new Error('Account is inactive.');
  return { user, credential: cred };
}

export function findUserByLoginIdentifier(
  users: UserAccount[],
  identifierOrId?: string
): UserAccount | undefined {
  const raw = (identifierOrId || '').trim();
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  const digits = raw.replace(/\D/g, '').slice(-10);

  return (
    users.find((u) => u.id === raw) ||
    users.find((u) => u.email.trim().toLowerCase() === lower) ||
    (digits.length >= 7
      ? users.find((u) => (u.phone || '').replace(/\D/g, '').slice(-10) === digits)
      : undefined) ||
    users.find((u) => u.name.trim().toLowerCase() === lower)
  );
}

export interface AuthenticatedRequest extends Request {
  authUser?: UserAccount;
  effectiveRole?: UserRole;
  sessionId?: string;
}

export function buildAuthMiddleware(getDb: () => GroupDatabase) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const verified = verifySessionToken(token);
    if (!verified) {
      res.status(401).json({ error: 'Invalid or expired session token' });
      return;
    }

    const db = getDb();
    const session = db.sessions.find((s) => s.id === verified.sid && !s.revoked);
    if (!session) {
      res.status(401).json({ error: 'Session has been revoked or locked' });
      return;
    }
    if (session.expiresAt && new Date(session.expiresAt).getTime() < Date.now()) {
      session.revoked = true;
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }

    const user = db.users.find((u) => u.id === verified.uid && u.active);
    if (!user) {
      res.status(401).json({ error: 'User account not found or inactive' });
      return;
    }

    session.lastSeenAt = new Date().toISOString();
    req.authUser = user;
    req.sessionId = session.id;

    // Allow authenticated owner to preview staff views cleanly
    const previewHeader = req.headers['x-preview-role'] as UserRole | undefined;
    const validRoles: UserRole[] = [
      'owner',
      'manager',
      'agent',
      'accountant',
      'supervisor',
      'storekeeper',
      'partner',
      'client',
    ];
    req.effectiveRole =
      user.role === 'owner' && previewHeader && validRoles.includes(previewHeader)
        ? previewHeader
        : user.role;

    next();
  };
}

export function requirePermission(module: AppModule, action: PermissionAction) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const role = req.effectiveRole;
    if (!role || !hasPermission(role, module, action)) {
      res.status(403).json({
        error: `Access denied: role '${role ?? 'none'}' lacks '${action}' permission for '${module}'.`,
      });
      return;
    }
    next();
  };
}
