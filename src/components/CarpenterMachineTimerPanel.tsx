import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cpu,
  Pause,
  Play,
  Square,
  Timer,
  Wrench,
} from 'lucide-react';
import type {
  CncMachine,
  CncProductionSession,
  GroupDatabase,
  UserRole,
} from '../types/erp';
import {
  computeCarpenterMonthlyReport,
  computeSessionActiveMinutes,
  formatDateLocalized,
  formatPKR,
} from '../utils/finance';

interface CarpenterMachineTimerPanelProps {
  db: GroupDatabase;
  hijri: boolean;
  role: UserRole;
  canCreate: boolean;
  canEdit: boolean;
  defaultOperator: string;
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
  onUpdateMachine: (machineId: string, status: CncMachine['status'], reason?: string) => Promise<void>;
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
}

const TODAY_ISO = new Date().toISOString().slice(0, 10);

function formatDurationClock(activeMinutes: number): string {
  const totalSec = Math.max(0, Math.round(activeMinutes * 60));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const CarpenterMachineTimerPanel: React.FC<CarpenterMachineTimerPanelProps> = ({
  db,
  hijri,
  canCreate,
  canEdit,
  defaultOperator,
  onStartSession,
  onPauseSession,
  onResumeSession,
  onStopSession,
  onUpdateMachine,
  onCreateMachineLog,
}) => {
  const [nowIso, setNowIso] = useState(() => new Date().toISOString());

  // Start Session state
  const [startMachineId, setStartMachineId] = useState(db.cncMachines[0]?.id || '');
  const [startOrderId, setStartOrderId] = useState(db.carpenterOrders[0]?.id || '');
  const [startOperator, setStartOperator] = useState(defaultOperator || 'Ustad Akram');
  const [startOutputUnit, setStartOutputUnit] = useState<'Sq.ft' | 'Pcs'>('Sq.ft');
  const [startBit, setStartBit] = useState('6mm Ball Nose Carbide');
  const [startNotes, setStartNotes] = useState('');
  const [sessionError, setSessionError] = useState('');
  const [busy, setBusy] = useState(false);

  // Stop Session Modal
  const [stopTarget, setStopTarget] = useState<CncProductionSession | null>(null);
  const [stopOutputQty, setStopOutputQty] = useState('32');
  const [stopOutputUnit, setStopOutputUnit] = useState<'Sq.ft' | 'Pcs'>('Sq.ft');
  const [stopElectricity, setStopElectricity] = useState('1500');
  const [stopDowntimeMins, setStopDowntimeMins] = useState('0');
  const [stopDowntimeReason, setStopDowntimeReason] = useState('');
  const [stopBit, setStopBit] = useState('');
  const [stopRepairCost, setStopRepairCost] = useState('0');
  const [stopNotes, setStopNotes] = useState('');

  // Manual Log Modal & Downtime Modal
  const [showManualModal, setShowManualModal] = useState(false);
  const [logMachineId, setLogMachineId] = useState(db.cncMachines[0]?.id || '');
  const [logDate, setLogDate] = useState(TODAY_ISO);
  const [logOrderId, setLogOrderId] = useState(db.carpenterOrders[0]?.id || '');
  const [logType, setLogType] = useState<'Production Run' | 'Tool Bit Change' | 'Machine Repair' | 'Downtime'>(
    'Production Run'
  );
  const [logHoursRun, setLogHoursRun] = useState('3.5');
  const [logDowntimeHrs, setLogDowntimeHrs] = useState('0');
  const [logElectricity, setLogElectricity] = useState('2200');
  const [logToolBit, setLogToolBit] = useState('6mm V-Carve Carbide');
  const [logOutputSqFt, setLogOutputSqFt] = useState('48');
  const [logNotes, setLogNotes] = useState('');

  const [downtimeTarget, setDowntimeTarget] = useState<CncMachine | null>(null);
  const [downtimeReason, setDowntimeReason] = useState('');

  const sessions = useMemo(() => db.cncProductionSessions || [], [db.cncProductionSessions]);
  const activeSessions = useMemo(
    () => sessions.filter((s) => s.status === 'Running' || s.status === 'Paused'),
    [sessions]
  );

  // Tick live timer every 1s while any session is active
  useEffect(() => {
    if (activeSessions.length === 0) return;
    const timer = window.setInterval(() => {
      setNowIso(new Date().toISOString());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeSessions.length]);

  const machineLogs = useMemo(() => db.cncMachineLogs || [], [db.cncMachineLogs]);
  const allTimeStats = useMemo(
    () => computeCarpenterMonthlyReport(db, 'all', TODAY_ISO).machineStats,
    [db]
  );

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setSessionError('');
    setBusy(true);
    try {
      await onStartSession({
        machineId: startMachineId,
        orderId: startOrderId || undefined,
        operator: startOperator.trim() || defaultOperator || 'CNC Operator',
        outputUnit: startOutputUnit,
        toolBitReplacement: startBit.trim() || undefined,
        notes: startNotes.trim() || undefined,
      });
      setStartNotes('');
    } catch (err) {
      setSessionError((err as Error).message || 'Could not start CNC session.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenStopModal = (ses: CncProductionSession) => {
    setStopTarget(ses);
    setStopOutputQty('24');
    setStopOutputUnit(ses.outputUnit || 'Sq.ft');
    setStopElectricity('1200');
    setStopDowntimeMins(String(ses.downtimeMinutes || 0));
    setStopDowntimeReason('');
    setStopBit(ses.toolBitReplacement || '');
    setStopRepairCost('0');
    setStopNotes(ses.notes || '');
  };

  const handleConfirmStop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stopTarget) return;
    setBusy(true);
    try {
      await onStopSession(stopTarget.id, {
        outputQty: Number(stopOutputQty) || 0,
        outputUnit: stopOutputUnit,
        electricityCost: Number(stopElectricity) || 0,
        downtimeMinutes: Number(stopDowntimeMins) || 0,
        downtimeReason: stopDowntimeReason.trim() || undefined,
        toolBitReplacement: stopBit.trim() || undefined,
        repairCost: Number(stopRepairCost) || 0,
        notes: stopNotes.trim() || undefined,
      });
      setStopTarget(null);
    } catch (err) {
      setSessionError((err as Error).message || 'Failed to stop session.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* KPI Summary Strip + Manual Log trigger */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 flex-1">
          <div className="crystal-card rounded-xl p-3">
            <p className="text-[11px] font-bold text-slate-500">Total Run Hours</p>
            <p className="mt-0.5 text-base font-bold font-mono">{allTimeStats.totalRuntimeHours}h</p>
          </div>
          <div className="crystal-card rounded-xl p-3">
            <p className="text-[11px] font-bold text-slate-500">Downtime Hours</p>
            <p className="mt-0.5 text-base font-bold font-mono text-amber-700 dark:text-amber-400">
              {allTimeStats.totalDowntimeHours}h
            </p>
          </div>
          <div className="crystal-card rounded-xl p-3">
            <p className="text-[11px] font-bold text-slate-500">Electricity Cost</p>
            <p className="mt-0.5 text-base font-bold font-mono">
              {formatPKR(allTimeStats.totalElectricityCost)}
            </p>
          </div>
          <div className="crystal-card rounded-xl p-3">
            <p className="text-[11px] font-bold text-slate-500">Bit Changes / Repairs</p>
            <p className="mt-0.5 text-base font-bold font-mono">
              {allTimeStats.toolChangesCount} bits · {allTimeStats.repairsCount} rep
            </p>
          </div>
          <div className="crystal-card rounded-xl p-3">
            <p className="text-[11px] font-bold text-slate-500">Output Tracked</p>
            <p className="mt-0.5 text-base font-bold font-mono text-[#047857] dark:text-emerald-400">
              {allTimeStats.totalOutputSqFt} sq.ft
            </p>
          </div>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => setShowManualModal(true)}
            className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/85 dark:bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap"
          >
            <Wrench className="h-3.5 w-3.5 text-[#4F46E5] dark:text-[#A5B4FC]" />
            + Manual Run / Bit / Repair
          </button>
        )}
      </div>

      {/* Live Session Launcher */}
      {canCreate && (
        <div className="crystal-card rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Timer className="h-4 w-4 text-[#4F46E5] dark:text-[#A5B4FC]" />
                Live CNC Production Session Timer
              </h3>
              <p className="text-xs font-normal text-slate-500">
                Server-timestamped timer persists across reloads. Overlapping runs on the same machine are{' '}
                <span className="font-bold">
                  {db.settings?.allowOverlappingCncSessions ? 'Allowed (Settings)' : 'Blocked (Protected)'}
                </span>
                .
              </p>
            </div>
          </div>

          {sessionError && (
            <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50/90 dark:bg-red-950/40 px-3 py-2 text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{sessionError}</span>
            </div>
          )}

          <form onSubmit={handleStart} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end text-xs">
            <div>
              <label htmlFor="cnc-ses-machine" className="block text-[11px] font-bold mb-1">
                CNC Machine
              </label>
              <select
                id="cnc-ses-machine"
                value={startMachineId}
                onChange={(e) => setStartMachineId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-bold"
              >
                {db.cncMachines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.status})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cnc-ses-order" className="block text-[11px] font-bold mb-1">
                Linked Order
              </label>
              <select
                id="cnc-ses-order"
                value={startOrderId}
                onChange={(e) => setStartOrderId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="">General Workshop Job</option>
                {db.carpenterOrders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderNo} — {o.customerName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cnc-ses-op" className="block text-[11px] font-bold mb-1">
                Operator
              </label>
              <input
                id="cnc-ses-op"
                type="text"
                required
                value={startOperator}
                onChange={(e) => setStartOperator(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="cnc-ses-bit" className="block text-[11px] font-bold mb-1">
                Tool Bit / Spec
              </label>
              <input
                id="cnc-ses-bit"
                type="text"
                value={startBit}
                onChange={(e) => setStartBit(e.target.value)}
                placeholder="e.g. 6mm End Mill"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="cnc-ses-notes" className="block text-[11px] font-bold mb-1">
                Run Notes / Unit
              </label>
              <div className="flex gap-1.5">
                <input
                  id="cnc-ses-notes"
                  type="text"
                  value={startNotes}
                  onChange={(e) => setStartNotes(e.target.value)}
                  placeholder="Optional sheet notes"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs"
                />
                <select
                  aria-label="Output unit"
                  value={startOutputUnit}
                  onChange={(e) => setStartOutputUnit(e.target.value as 'Sq.ft' | 'Pcs')}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-bold"
                >
                  <option value="Sq.ft">Sq.ft</option>
                  <option value="Pcs">Pcs</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy || !startMachineId}
              className="crystal-btn inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#047857] hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white disabled:opacity-60 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              {busy ? 'Starting...' : 'Start Live Session'}
            </button>
          </form>
        </div>
      )}

      {/* Active / Paused Live Timers */}
      {activeSessions.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {activeSessions.map((ses) => {
            const timing = computeSessionActiveMinutes(ses, nowIso);
            const isPaused = ses.status === 'Paused';
            return (
              <div
                key={ses.id}
                className={`crystal-card rounded-xl p-4 border-l-4 ${
                  isPaused ? 'border-l-amber-500' : 'border-l-[#047857]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#4F46E5] dark:text-[#A5B4FC]">{ses.sessionNo}</span>
                      <span
                        className={`text-[11px] font-bold ${
                          isPaused ? 'text-amber-700 dark:text-amber-400' : 'text-[#047857] dark:text-emerald-400'
                        }`}
                      >
                        {ses.status}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {ses.machineName}
                    </h4>
                    <p className="text-xs font-normal text-slate-500">
                      Order: <span className="font-bold font-mono">{ses.orderNo || 'General Job'}</span> · Operator:{' '}
                      <span className="font-bold">{ses.operator}</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Active Run Clock</p>
                    <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatDurationClock(timing.activeMinutes)}
                    </p>
                    <p className="text-[10px] font-mono text-slate-500">
                      Active {timing.activeMinutes}m · Paused {timing.pausedMinutes}m
                    </p>
                  </div>
                </div>

                {canEdit && (
                  <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center gap-2">
                    {!isPaused ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setSessionError('');
                          setBusy(true);
                          try {
                            await onPauseSession(ses.id, 'Operator pause / sheet change');
                          } catch (err) {
                            setSessionError((err as Error).message);
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="crystal-btn inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        Pause Timer
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setSessionError('');
                          setBusy(true);
                          try {
                            await onResumeSession(ses.id);
                          } catch (err) {
                            setSessionError((err as Error).message);
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="crystal-btn inline-flex items-center gap-1 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Resume Timer
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleOpenStopModal(ses)}
                      className="crystal-btn inline-flex items-center gap-1 rounded-lg bg-red-600 hover:bg-red-700 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <Square className="h-3 w-3" />
                      Stop &amp; Save Output
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Machine Fleet Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {db.cncMachines.map((m) => (
          <div key={m.id} className="crystal-card crystal-hover rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50/90 dark:bg-slate-800 text-[#4F46E5] dark:text-blue-400">
                  <Cpu className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{m.name}</h3>
                  <p className="text-xs font-normal text-slate-500">
                    {m.model} · {m.integrationMode}
                  </p>
                </div>
              </div>
              <span
                className={`text-xs font-bold ${
                  m.status === 'Running'
                    ? 'text-[#047857] dark:text-emerald-400'
                    : m.status === 'Downtime'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {m.status}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums border-y border-slate-200/70 dark:border-slate-800 py-3">
              <div>
                <span className="block font-sans font-normal text-slate-500">Runtime / Downtime</span>
                <span className="font-bold">
                  {m.runtimeHours}h / {m.downtimeHours || 0}h
                </span>
              </div>
              <div>
                <span className="block font-sans font-normal text-slate-500">Bit Changes / Repairs</span>
                <span className="font-bold">
                  {m.toolChangesCount || 0} / {m.repairsCount || 0}
                </span>
              </div>
              <div>
                <span className="block font-sans font-normal text-slate-500">Tool Life / Power</span>
                <span className="font-bold">
                  {m.toolLifePct}% · {formatPKR(m.electricityCostTotal || 0, true)}
                </span>
              </div>
            </div>

            {m.lastDowntimeReason && (
              <p className="text-xs font-normal text-amber-700 dark:text-amber-400">
                Last Note: {m.lastDowntimeReason}
              </p>
            )}

            {canEdit && (
              <div className="flex flex-wrap items-center gap-2">
                {(['Running', 'Idle', 'Maintenance'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onUpdateMachine(m.id, st)}
                    className={`crystal-btn px-3 py-1.5 rounded-lg text-xs font-bold border ${
                      m.status === st
                        ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    Set {st}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setDowntimeTarget(m);
                    setDowntimeReason('');
                  }}
                  className="crystal-btn px-3 py-1.5 rounded-lg text-xs font-bold border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  Log Downtime
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Session History + Order-Wise Hours + Machine Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="crystal-card overflow-x-auto rounded-xl">
          <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Timer className="h-4 w-4 text-[#047857]" />
            Timed Production Sessions ({sessions.length})
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 font-bold">
              <tr>
                <th className="px-3 py-2 font-bold">Session &amp; Machine</th>
                <th className="px-3 py-2 font-bold">Order / Operator</th>
                <th className="px-3 py-2 font-bold text-right">Active Mins</th>
                <th className="px-3 py-2 font-bold text-right">Output</th>
                <th className="px-3 py-2 font-bold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
              {sessions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                    No live timer sessions recorded yet.
                  </td>
                </tr>
              ) : (
                sessions.map((ses) => {
                  const timing = computeSessionActiveMinutes(ses, nowIso);
                  return (
                    <tr key={ses.id}>
                      <td className="px-3 py-2">
                        <span className="font-mono font-bold text-[#4F46E5] dark:text-[#A5B4FC]">{ses.sessionNo}</span>
                        <span className="block text-[11px] text-slate-500">{ses.machineName}</span>
                      </td>
                      <td className="px-3 py-2">
                        <span className="font-mono font-bold">{ses.orderNo || 'General'}</span>
                        <span className="block text-[11px] text-slate-500">{ses.operator}</span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold">
                        {timing.activeMinutes}m
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {ses.outputQty} {ses.outputUnit}
                      </td>
                      <td className="px-3 py-2 font-bold">{ses.status}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="crystal-card overflow-x-auto rounded-xl">
          <div className="crystal-card-header px-4 py-3 text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#4F46E5] dark:text-[#A5B4FC]" />
            Daily Machine Production &amp; Maintenance Logs ({machineLogs.length})
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 font-bold">
              <tr>
                <th className="px-3 py-2 font-bold">Date &amp; Machine</th>
                <th className="px-3 py-2 font-bold">Activity &amp; Order</th>
                <th className="px-3 py-2 font-bold text-right">Run / Down</th>
                <th className="px-3 py-2 font-bold text-right">Elec</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
              {machineLogs.map((log) => (
                <tr key={log.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30">
                  <td className="px-3 py-2">
                    <span className="font-bold text-slate-900 dark:text-white">{log.machineName}</span>
                    <span className="block text-[11px] text-slate-500">
                      {formatDateLocalized(log.date, hijri)}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span className="font-bold">{log.logType}</span>{' '}
                    <span className="font-mono text-[#4F46E5] dark:text-[#A5B4FC]">{log.orderNo || ''}</span>
                    <span className="block text-[11px] text-slate-500 truncate max-w-[200px]">
                      {log.toolBitType ? `Bit: ${log.toolBitType} · ` : ''}
                      {log.notes}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right font-mono">
                    {log.hoursRun}h / {log.downtimeHours}h
                  </td>
                  <td className="px-3 py-2 text-right font-mono">{formatPKR(log.electricityCost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Stop Session & Capture Output */}
      {stopTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Stop Session &amp; Save Output — {stopTarget.sessionNo}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {stopTarget.machineName} · {stopTarget.orderNo || 'General Job'}
            </p>
            <form onSubmit={handleConfirmStop} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block font-bold mb-1">Output Produced</label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    required
                    value={stopOutputQty}
                    onChange={(e) => setStopOutputQty(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Unit</label>
                  <select
                    value={stopOutputUnit}
                    onChange={(e) => setStopOutputUnit(e.target.value as 'Sq.ft' | 'Pcs')}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-bold"
                  >
                    <option value="Sq.ft">Sq.ft</option>
                    <option value="Pcs">Pcs</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold mb-1">Electricity (PKR)</label>
                  <input
                    type="number"
                    min={0}
                    value={stopElectricity}
                    onChange={(e) => setStopElectricity(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Downtime (Min)</label>
                  <input
                    type="number"
                    min={0}
                    value={stopDowntimeMins}
                    onChange={(e) => setStopDowntimeMins(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Repair (PKR)</label>
                  <input
                    type="number"
                    min={0}
                    value={stopRepairCost}
                    onChange={(e) => setStopRepairCost(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <input
                type="text"
                placeholder="Tool bit replacement if changed (optional)"
                value={stopBit}
                onChange={(e) => setStopBit(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Downtime reason (if any)"
                value={stopDowntimeReason}
                onChange={(e) => setStopDowntimeReason(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Session summary notes"
                value={stopNotes}
                onChange={(e) => setStopNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStopTarget(null)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#047857] hover:bg-emerald-700 text-xs font-bold text-white"
                >
                  {busy ? 'Saving...' : 'Complete Session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Manual Machine Log */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="crystal-card w-full max-w-lg rounded-xl p-6 shadow-2xl my-6">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Log CNC Machine Runtime, Tool Bit &amp; Repair
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await onCreateMachineLog({
                    machineId: logMachineId,
                    date: logDate,
                    orderId: logOrderId || undefined,
                    logType,
                    hoursRun: Number(logHoursRun) || 0,
                    downtimeHours: Number(logDowntimeHrs) || 0,
                    electricityCost: Number(logElectricity) || 0,
                    toolBitType: logToolBit,
                    outputSqFt: Number(logOutputSqFt) || 0,
                    notes: logNotes || `${logType} logged`,
                  });
                  setShowManualModal(false);
                  setLogNotes('');
                } finally {
                  setBusy(false);
                }
              }}
              className="mt-4 space-y-3 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">CNC Machine</label>
                  <select
                    value={logMachineId}
                    onChange={(e) => setLogMachineId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-bold"
                  >
                    {db.cncMachines.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Log Type</label>
                  <select
                    value={logType}
                    onChange={(e) => setLogType(e.target.value as typeof logType)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-bold"
                  >
                    <option value="Production Run">Production Run</option>
                    <option value="Tool Bit Change">Tool Bit Change</option>
                    <option value="Machine Repair">Machine Repair</option>
                    <option value="Downtime">Downtime</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Linked Order (optional)</label>
                  <select
                    value={logOrderId}
                    onChange={(e) => setLogOrderId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  >
                    <option value="">General Shop Activity</option>
                    {db.carpenterOrders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.orderNo} — {o.customerName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Date</label>
                  <input
                    type="date"
                    value={logDate}
                    onChange={(e) => setLogDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="block text-[11px] font-bold mb-1">Run Hrs</label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    value={logHoursRun}
                    onChange={(e) => setLogHoursRun(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Down Hrs</label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    value={logDowntimeHrs}
                    onChange={(e) => setLogDowntimeHrs(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Output Sq.ft</label>
                  <input
                    type="number"
                    min={0}
                    value={logOutputSqFt}
                    onChange={(e) => setLogOutputSqFt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Elec (PKR)</label>
                  <input
                    type="number"
                    min={0}
                    value={logElectricity}
                    onChange={(e) => setLogElectricity(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <input
                type="text"
                placeholder="Tool Bit Type (e.g. 6mm Ball Nose Carbide)"
                value={logToolBit}
                onChange={(e) => setLogToolBit(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Notes (e.g. Daily carving completed / Replaced collet)"
                value={logNotes}
                onChange={(e) => setLogNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] text-xs font-bold text-white"
                >
                  {busy ? 'Saving...' : 'Save Machine Log'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Downtime */}
      {downtimeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="crystal-card w-full max-w-sm rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Log Machine Downtime — {downtimeTarget.name}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onUpdateMachine(downtimeTarget.id, 'Downtime', downtimeReason || 'Spindle check');
                setDowntimeTarget(null);
              }}
              className="mt-4 space-y-3"
            >
              <input
                type="text"
                required
                placeholder="Downtime reason (e.g., Spindle bit replacement)"
                value={downtimeReason}
                onChange={(e) => setDowntimeReason(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDowntimeTarget(null)}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crystal-btn px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-bold text-white"
                >
                  Confirm Downtime
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
