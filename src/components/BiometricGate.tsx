import React, { useEffect, useState } from 'react';
import { startAuthentication } from '@simplewebauthn/browser';
import {
  ChevronLeft,
  Eye,
  EyeOff,
  Fingerprint,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { apiRequest } from '../utils/api';
import type { UserAccount } from '../types/erp';

interface AuthStatusResponse {
  ownerClaimed: boolean;
  hasEnvPasscode: boolean;
  fingerprintCount: number;
  users: { id: string; name: string; role: string; hasFingerprint: boolean; hasPasscode?: boolean }[];
}

interface BiometricGateProps {
  onAuthenticated: (token: string, user: UserAccount) => void;
  onBackToSite?: () => void;
  brandName?: string;
  brandTagline?: string;
  logoDataUrl?: string;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
}

export const BiometricGate: React.FC<BiometricGateProps> = ({
  onAuthenticated,
  onBackToSite,
  brandName = 'Markaz Group OS',
  brandTagline = 'Multi-Business Executive Command · Biometric Vault',
  logoDataUrl,
  darkMode = false,
  onToggleDarkMode,
}) => {
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);
  const [selectedUserId, setSelectedUserId] = useState('u-owner');
  const [identifier, setIdentifier] = useState('');
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [showConfirmPasscode, setShowConfirmPasscode] = useState(false);
  const [keepLoggedIn, setKeepLoggedIn] = useState(true);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [biometricLoading, setBiometricLoading] = useState(false);

  const loadStatus = async () => {
    try {
      const data = await apiRequest<AuthStatusResponse>('/api/auth/status');
      setStatus(data);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleClaimOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (passcode.trim().length < 4) {
      setError('Please choose a master passcode of at least 4 characters.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setError('Passcodes do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserAccount }>('/api/auth/claim-owner', {
        method: 'POST',
        body: { passcode: passcode.trim() },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handlePasscodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!passcode.trim()) {
      setError('Enter your account passcode.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserAccount }>('/api/auth/login-passcode', {
        method: 'POST',
        body: {
          identifier: identifier.trim() || undefined,
          userId: identifier.trim() ? undefined : selectedUserId,
          passcode: passcode.trim(),
          keepLoggedIn,
        },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleFingerprintUnlock = async () => {
    setError('');
    setBiometricLoading(true);
    try {
      const { challengeId, options } = await apiRequest<{
        challengeId: string;
        options: Parameters<typeof startAuthentication>[0]['optionsJSON'];
      }>('/api/auth/webauthn/login-options', {
        method: 'POST',
        body: {},
      });

      const assertion = await startAuthentication({ optionsJSON: options });
      const verified = await apiRequest<{ token: string; user: UserAccount }>(
        '/api/auth/webauthn/login-verify',
        {
          method: 'POST',
          body: { challengeId, response: assertion },
        }
      );
      onAuthenticated(verified.token, verified.user);
    } catch (err) {
      setError(
        (err as Error).message ||
          'Biometric prompt cancelled or unsupported on this browser. Use passcode below.'
      );
    } finally {
      setBiometricLoading(false);
    }
  };

  const supportsWebAuthn =
    typeof window !== 'undefined' && typeof window.PublicKeyCredential !== 'undefined';

  const passcodeAccounts = status
    ? status.users.filter((u) => u.hasPasscode || u.role === 'owner')
    : [];

  return (
    <div className="relative min-h-screen w-full bg-white dark:bg-[#070B1E] text-[#0F172A] dark:text-white transition-colors overflow-x-hidden">
      {/* Horizon UI Split-Screen Container */}
      <div className="relative mx-auto flex min-h-screen w-full max-w-[1313px] flex-col justify-between px-6 sm:px-10 lg:px-[70px]">
        {/* Left Auth Column */}
        <div className="relative z-10 flex w-full lg:w-[46%] max-w-[440px] flex-col justify-between min-h-screen py-8 sm:py-10 mx-auto lg:mx-0">
          {/* Top Back Link */}
          <div>
            {onBackToSite ? (
              <button
                type="button"
                onClick={onBackToSite}
                className="inline-flex items-center gap-2 text-sm font-bold text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white transition-colors"
              >
                <ChevronLeft className="h-4 w-4 shrink-0" />
                <span>Back to Public Website</span>
              </button>
            ) : (
              <div className="h-5" />
            )}
          </div>

          {/* Center Form Block */}
          <main className="my-auto py-8">
            {/* Compact Mobile Brand Header (shown when right cover is hidden) */}
            <div className="mb-6 flex items-center gap-3 lg:hidden">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#818CF8] to-[#4338CA] text-white shadow-md overflow-hidden shrink-0">
                {logoDataUrl ? (
                  <img
                    src={logoDataUrl}
                    alt={`${brandName} logo`}
                    className="h-full w-full object-contain bg-white p-1"
                  />
                ) : (
                  <ShieldCheck className="h-6 w-6" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-[#0F172A] dark:text-white truncate">
                  <strong>{brandName}</strong>
                </p>
                <p className="text-xs font-normal text-[#475569] dark:text-[#94A3B8] truncate">
                  {brandTagline}
                </p>
              </div>
            </div>

            {!status ? (
              <div className="py-10">
                <h1 className="font-display text-4xl font-bold tracking-tight text-[#0F172A] dark:text-white">
                  <strong>Sign In</strong>
                </h1>
                <p className="mt-2.5 text-sm font-normal text-[#475569] dark:text-[#94A3B8]">
                  Checking terminal security status...
                </p>
              </div>
            ) : !status.ownerClaimed ? (
              <div>
                <h1 className="font-display text-[36px] leading-[1.15] font-bold tracking-tight text-[#0F172A] dark:text-white">
                  <strong>Owner Setup</strong>
                </h1>
                <p className="mt-2.5 mb-6 text-[15px] font-normal text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                  Create your master passcode to claim executive access, add team/client logins, and enable fingerprint unlock.
                </p>

                <form onSubmit={handleClaimOwner} className="space-y-5">
                  <div>
                    <label
                      htmlFor="claim-passcode"
                      className="flex items-center gap-0.5 text-sm font-bold text-[#0F172A] dark:text-white mb-2"
                    >
                      <span>Create Owner Passcode</span>
                      <span className="text-[#4F46E5] dark:text-[#6366F1]">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="claim-passcode"
                        type={showPasscode ? 'text' : 'password'}
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        placeholder="Min. 4 characters"
                        required
                        className="h-[50px] w-full rounded-[16px] border border-[#E2E8F0] dark:border-[rgba(135,140,189,0.3)] bg-transparent px-4 pr-11 text-sm font-bold text-[#0F172A] dark:text-white placeholder:font-normal placeholder:text-[#94A3B8] focus:border-[#4F46E5] dark:focus:border-[#6366F1] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasscode((s) => !s)}
                        aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white p-1"
                      >
                        {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="confirm-passcode"
                      className="flex items-center gap-0.5 text-sm font-bold text-[#0F172A] dark:text-white mb-2"
                    >
                      <span>Confirm Passcode</span>
                      <span className="text-[#4F46E5] dark:text-[#6366F1]">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="confirm-passcode"
                        type={showConfirmPasscode ? 'text' : 'password'}
                        value={confirmPasscode}
                        onChange={(e) => setConfirmPasscode(e.target.value)}
                        placeholder="Re-enter master passcode"
                        required
                        className="h-[50px] w-full rounded-[16px] border border-[#E2E8F0] dark:border-[rgba(135,140,189,0.3)] bg-transparent px-4 pr-11 text-sm font-bold text-[#0F172A] dark:text-white placeholder:font-normal placeholder:text-[#94A3B8] focus:border-[#4F46E5] dark:focus:border-[#6366F1] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPasscode((s) => !s)}
                        aria-label={showConfirmPasscode ? 'Hide confirm passcode' : 'Show confirm passcode'}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white p-1"
                      >
                        {showConfirmPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <p role="alert" className="text-xs font-bold text-[#E11D48]">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="h-[50px] w-full inline-flex items-center justify-center gap-2 rounded-[16px] bg-[#4F46E5] hover:bg-[#3730A3] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] text-sm font-bold text-white shadow-sm disabled:opacity-60 transition-colors"
                  >
                    <Lock className="h-4 w-4" />
                    <span>{loading ? 'Securing Terminal...' : 'Claim Owner Access'}</span>
                  </button>
                </form>
              </div>
            ) : (
              <div>
                <h1 className="font-display text-[36px] leading-[1.15] font-bold tracking-tight text-[#0F172A] dark:text-white">
                  <strong>Sign In</strong>
                </h1>
                <p className="mt-2.5 mb-6 text-[15px] font-normal text-[#475569] dark:text-[#94A3B8]">
                  Sign in with your Email, Phone, or Account + Passcode from any device, or unlock with fingerprint.
                </p>

                {/* Horizon Top Secondary Action Button (Biometric / Passkey) */}
                {status.fingerprintCount > 0 ? (
                  <button
                    type="button"
                    onClick={handleFingerprintUnlock}
                    disabled={biometricLoading || !supportsWebAuthn}
                    className="mb-5 flex h-[50px] w-full items-center justify-center gap-2.5 rounded-[16px] bg-[#F1F5F9] hover:bg-[#E2E8F0] dark:bg-white/10 dark:hover:bg-white/15 px-4 text-sm font-bold text-[#0F172A] dark:text-white disabled:opacity-60 transition-colors"
                  >
                    <Fingerprint className="h-5 w-5 text-[#4F46E5] dark:text-[#6366F1]" />
                    <span>
                      {biometricLoading
                        ? 'Waiting for Fingerprint Sensor...'
                        : `Sign in with Fingerprint (${status.fingerprintCount} enrolled)`}
                    </span>
                  </button>
                ) : (
                  <div className="mb-5 flex items-center gap-3 rounded-[16px] bg-[#F1F5F9] dark:bg-[#101736] px-4 py-3 text-xs font-normal text-[#475569] dark:text-[#94A3B8]">
                    <Fingerprint className="h-5 w-5 text-[#4F46E5] dark:text-[#6366F1] shrink-0" />
                    <span>
                      No device fingerprint enrolled yet. Sign in below, then tap{' '}
                      <strong className="font-bold text-[#0F172A] dark:text-white">
                        Enroll This Device Fingerprint
                      </strong>{' '}
                      in Security & Admin.
                    </span>
                  </div>
                )}

                {/* Horizon Divider */}
                <div className="mb-5 flex items-center">
                  <div className="h-px flex-1 bg-[#E2E8F0] dark:bg-white/15" />
                  <span className="mx-3.5 text-xs font-bold text-[#94A3B8]">or</span>
                  <div className="h-px flex-1 bg-[#E2E8F0] dark:bg-white/15" />
                </div>

                {/* Horizon Auth Form */}
                <form onSubmit={handlePasscodeLogin} className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-identifier"
                      className="flex items-center justify-between gap-2 text-sm font-bold text-[#0F172A] dark:text-white mb-2"
                    >
                      <span>
                        Email, Phone, or Account Name <span className="text-[#4F46E5] dark:text-[#6366F1]">*</span>
                      </span>
                    </label>
                    <input
                      id="login-identifier"
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="e.g. client@company.com or 0300-1234567"
                      autoComplete="username"
                      className="h-[50px] w-full rounded-[16px] border border-[#E2E8F0] dark:border-[rgba(135,140,189,0.3)] bg-transparent px-4 text-sm font-bold text-[#0F172A] dark:text-white placeholder:font-normal placeholder:text-[#94A3B8] focus:border-[#4F46E5] dark:focus:border-[#6366F1] focus:outline-none"
                    />
                  </div>

                  {passcodeAccounts.length > 0 && (
                    <div>
                      <label
                        htmlFor="login-account"
                        className="block text-xs font-bold text-[#475569] dark:text-[#94A3B8] mb-1.5"
                      >
                        Quick Select Account (optional)
                      </label>
                      <select
                        id="login-account"
                        value={identifier.trim() ? '' : selectedUserId}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) return;
                          setSelectedUserId(val);
                          const matched = passcodeAccounts.find((u) => u.id === val);
                          setIdentifier(matched ? matched.name : '');
                        }}
                        className="h-[44px] w-full rounded-[14px] border border-[#E2E8F0] dark:border-[rgba(135,140,189,0.3)] bg-transparent px-3.5 text-xs font-bold text-[#0F172A] dark:text-white focus:border-[#4F46E5] dark:focus:border-[#6366F1] focus:outline-none"
                      >
                        {identifier.trim() && (
                          <option value="" className="text-[#0F172A] bg-white dark:bg-[#101736] dark:text-white">
                            Custom credential ({identifier.trim()})
                          </option>
                        )}
                        {passcodeAccounts.map((u) => (
                          <option key={u.id} value={u.id} className="text-[#0F172A] bg-white dark:bg-[#101736] dark:text-white">
                            {u.name} ({u.role})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="owner-passcode"
                      className="flex items-center gap-0.5 text-sm font-bold text-[#0F172A] dark:text-white mb-2"
                    >
                      <span>Account Passcode</span>
                      <span className="text-[#4F46E5] dark:text-[#6366F1]">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="owner-passcode"
                        type={showPasscode ? 'text' : 'password'}
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        placeholder="Enter passcode"
                        autoComplete="current-password"
                        className="h-[50px] w-full rounded-[16px] border border-[#E2E8F0] dark:border-[rgba(135,140,189,0.3)] bg-transparent px-4 pr-11 text-sm font-bold text-[#0F172A] dark:text-white placeholder:font-normal placeholder:text-[#94A3B8] focus:border-[#4F46E5] dark:focus:border-[#6366F1] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasscode((s) => !s)}
                        aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white p-1"
                      >
                        {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Keep me logged in + Biometric helper row */}
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="keep-logged-in"
                      className="inline-flex items-center gap-2.5 text-sm font-normal text-[#0F172A] dark:text-white cursor-pointer select-none"
                    >
                      <input
                        id="keep-logged-in"
                        type="checkbox"
                        checked={keepLoggedIn}
                        onChange={(e) => setKeepLoggedIn(e.target.checked)}
                        className="h-4 w-4 rounded border-[#E2E8F0] text-[#4F46E5] focus:ring-[#4F46E5] accent-[#4F46E5]"
                      />
                      <span>Keep me logged in</span>
                    </label>

                    <span className="text-xs font-bold text-[#4F46E5] dark:text-[#6366F1]">
                      Cross-Device Vault
                    </span>
                  </div>

                  {error && (
                    <p role="alert" className="text-xs font-bold text-[#E11D48]">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="h-[50px] w-full inline-flex items-center justify-center gap-2 rounded-[16px] bg-[#4F46E5] hover:bg-[#3730A3] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] text-sm font-bold text-white shadow-sm disabled:opacity-60 transition-colors"
                  >
                    <span>{loading ? 'Verifying...' : 'Sign In'}</span>
                  </button>
                </form>
              </div>
            )}
          </main>

          {/* Left Column Footer */}
          <footer className="pt-4 text-xs font-normal text-[#94A3B8]">
            © {new Date().getFullYear()} <strong className="font-bold text-[#475569] dark:text-[#94A3B8]">{brandName}</strong>. All Rights Reserved.
          </footer>
        </div>
      </div>

      {/* Right Horizon UI Curved Cover Panel */}
      <aside
        aria-label={`${brandName} showcase`}
        className="hidden lg:flex fixed top-0 right-0 bottom-0 w-[48vw] xl:w-[46vw] overflow-hidden rounded-bl-[120px] xl:rounded-bl-[200px] items-center justify-center p-12 select-none"
        style={{
          background:
            'radial-gradient(circle at 20% 20%, #818CF8 0%, #4338CA 48%, #312E81 82%, #1E1B4B 100%)',
        }}
      >
        {/* Horizon Abstract Geometric Mesh Waves */}
        <svg
          aria-hidden="true"
          viewBox="0 0 800 900"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
        >
          <defs>
            <linearGradient id="horizonWaveA" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#818CF8" stopOpacity="0.05" />
            </linearGradient>
            <linearGradient id="horizonWaveB" x1="1" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#1E1B4B" stopOpacity="0.05" />
            </linearGradient>
          </defs>
          <path
            d="M0,180 C190,120 340,280 560,210 C690,168 760,90 800,70 L800,0 L0,0 Z"
            fill="url(#horizonWaveA)"
          />
          <path
            d="M0,690 C180,580 390,740 610,630 C710,580 770,510 800,480 L800,900 L0,900 Z"
            fill="url(#horizonWaveB)"
          />
          <circle cx="620" cy="240" r="190" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" />
          <circle cx="620" cy="240" r="270" fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="1.5" />
        </svg>

        {/* Centered Horizon Brand Showcase */}
        <div className="relative z-10 flex max-w-md flex-col items-center text-center text-white">
          <div className="mb-8 flex h-24 w-24 items-center justify-center rounded-full bg-white/15 backdrop-blur-md ring-1 ring-white/30 shadow-2xl overflow-hidden">
            {logoDataUrl ? (
              <img
                src={logoDataUrl}
                alt={`${brandName} logo`}
                className="h-full w-full object-contain bg-white p-2.5"
              />
            ) : (
              <ShieldCheck className="h-12 w-12 text-white" />
            )}
          </div>

          <h2 className="font-display text-4xl xl:text-5xl font-bold tracking-tight text-white">
            <strong>{brandName}</strong>
          </h2>
          <p className="mt-3 text-base font-normal text-white/85 max-w-sm leading-relaxed">
            {brandTagline}
          </p>

          <div className="mt-10 w-full rounded-2xl border border-white/25 bg-white/10 backdrop-blur-md px-6 py-4 text-center">
            <p className="text-xs font-bold tracking-[0.08em] uppercase text-white/80">
              Enterprise Operations Suite
            </p>
            <p className="mt-1.5 text-sm font-bold text-white">
              Real Estate · Property CRM · Bag Factory · Carpenter & CNC
            </p>
          </div>
        </div>
      </aside>

      {/* Horizon Floating Bottom-Right Theme Switcher */}
      {onToggleDarkMode && (
        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={darkMode ? 'Switch login to light theme' : 'Switch login to dark theme'}
          className="fixed bottom-7 right-7 z-30 flex h-14 w-14 items-center justify-center rounded-full border border-white/30 text-white shadow-xl transition-transform hover:scale-105"
          style={{
            background: 'linear-gradient(135deg, #818CF8 0%, #4338CA 100%)',
          }}
        >
          {darkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>
      )}
    </div>
  );
};
