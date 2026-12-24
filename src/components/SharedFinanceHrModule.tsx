import React, { useMemo, useState } from 'react';
import { Banknote, Plus, Printer, RotateCcw, UserPlus, Wallet, X } from 'lucide-react';
import type { CarpenterPaymentMethod, EmployeeRecord, GroupDatabase, UserRole } from '../types/erp';
import {
  CNC_PAYMENT_METHODS,
  computeConsolidatedPnL,
  formatDateLocalized,
  formatPKR,
} from '../utils/finance';

interface SharedFinanceHrModuleProps {
  mode: 'accounting' | 'hr';
  db: GroupDatabase;
  hijri: boolean;
  role: UserRole;
  onPostJournal: (payload: {
    businessUnitId: string;
    description: string;
    reference: string;
    isInterBusiness: boolean;
    debitAccountId: string;
    creditAccountId: string;
    amount: number;
  }) => Promise<void>;
  onReverseJournal: (entryId: string) => Promise<void>;
  onCreateExpense: (payload: {
    businessUnitId: string;
    category: string;
    vendor: string;
    amount: number;
    paymentMode: CarpenterPaymentMethod;
    notes: string;
  }) => Promise<void>;
  onCreateIncome: (payload: {
    businessUnitId: string;
    category: string;
    payer: string;
    amount: number;
    paymentMode: CarpenterPaymentMethod;
    referenceNo: string;
    notes: string;
  }) => Promise<void>;
  onUpdateAttendance: (empId: string, status: EmployeeRecord['attendanceStatusToday']) => Promise<void>;
  onCreateEmployee: (payload: {
    name: string;
    designation: string;
    businessUnitId: string;
    role: UserRole;
    payType: EmployeeRecord['payType'];
    baseSalary: number;
  }) => Promise<void>;
  onManageAdvance: (
    empId: string,
    payload: { amount: number; mode: 'issue' | 'repay' }
  ) => Promise<void>;
}

export const SharedFinanceHrModule: React.FC<SharedFinanceHrModuleProps> = ({
  mode,
  db,
  hijri,
  role,
  onPostJournal,
  onReverseJournal,
  onCreateExpense,
  onCreateIncome,
  onUpdateAttendance,
  onCreateEmployee,
  onManageAdvance,
}) => {
  const expenseCategories = useMemo(
    () => (db.settings?.categories || []).filter((c) => c.scope === 'Expense').map((c) => c.name),
    [db.settings?.categories]
  );
  const incomeCategories = useMemo(
    () => (db.settings?.categories || []).filter((c) => c.scope === 'Income').map((c) => c.name),
    [db.settings?.categories]
  );

  // Accounting state
  const [acctTab, setAcctTab] = useState<'expenses' | 'incomes' | 'reports' | 'coa' | 'journals'>('expenses');
  const [reportUnit, setReportUnit] = useState<string>('all');
  const [showJournalModal, setShowJournalModal] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showIncomeModal, setShowIncomeModal] = useState(false);

  const [desc, setDesc] = useState('');
  const [ref, setRef] = useState('');
  const [unitId, setUnitId] = useState('unit-re');
  const [debitAcc, setDebitAcc] = useState(db.accounts[0]?.id || '');
  const [creditAcc, setCreditAcc] = useState(db.accounts[5]?.id || '');
  const [amount, setAmount] = useState('50000');
  const [isInterBusiness, setIsInterBusiness] = useState(false);

  const [expUnit, setExpUnit] = useState(db.businessUnits[0]?.id || 'unit-re');
  const [expCat, setExpCat] = useState(expenseCategories[0] || 'Office & Utilities');
  const [expVendor, setExpVendor] = useState('');
  const [expAmt, setExpAmt] = useState('15000');
  const [expPayMode, setExpPayMode] = useState<CarpenterPaymentMethod>('Cash');
  const [expNotes, setExpNotes] = useState('');

  const [incUnit, setIncUnit] = useState(db.businessUnits[0]?.id || 'unit-re');
  const [incCat, setIncCat] = useState(incomeCategories[0] || 'Consultancy & Commission');
  const [incPayer, setIncPayer] = useState('');
  const [incAmt, setIncAmt] = useState('35000');
  const [incPayMode, setIncPayMode] = useState<CarpenterPaymentMethod>('Bank');
  const [incRef, setIncRef] = useState('');
  const [incNotes, setIncNotes] = useState('');

  // HR state
  const [showAddEmpModal, setShowAddEmpModal] = useState(false);
  const [empName, setEmpName] = useState('');
  const [empDesignation, setEmpDesignation] = useState('');
  const [empUnit, setEmpUnit] = useState(db.businessUnits[0]?.id || 'unit-re');
  const [empRole, setEmpRole] = useState<UserRole>('agent');
  const [empPayType, setEmpPayType] = useState<EmployeeRecord['payType']>('Fixed Monthly');
  const [empSalary, setEmpSalary] = useState('45000');

  const [advanceTarget, setAdvanceTarget] = useState<EmployeeRecord | null>(null);
  const [advanceMode, setAdvanceMode] = useState<'issue' | 'repay'>('issue');
  const [advanceAmount, setAdvanceAmount] = useState('10000');
  const [payslipEmp, setPayslipEmp] = useState<EmployeeRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canPostFinance = ['owner', 'manager', 'accountant'].includes(role);
  const canEditHr = ['owner', 'manager', 'accountant'].includes(role);

  const pnl = useMemo(() => computeConsolidatedPnL(db, reportUnit), [db, reportUnit]);

  const handleSubmitJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onPostJournal({
        businessUnitId: unitId,
        description: desc,
        reference: ref || 'MANUAL-JV',
        isInterBusiness,
        debitAccountId: debitAcc,
        creditAccountId: creditAcc,
        amount: Number(amount) || 0,
      });
      setShowJournalModal(false);
      setDesc('');
      setRef('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onCreateExpense({
        businessUnitId: expUnit,
        category: expCat || expenseCategories[0] || 'Office & Utilities',
        vendor: expVendor,
        amount: Number(expAmt) || 0,
        paymentMode: expPayMode,
        notes: expNotes,
      });
      setShowExpenseModal(false);
      setExpVendor('');
      setExpNotes('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onCreateIncome({
        businessUnitId: incUnit,
        category: incCat || incomeCategories[0] || 'Consultancy & Commission',
        payer: incPayer,
        amount: Number(incAmt) || 0,
        paymentMode: incPayMode,
        referenceNo: incRef,
        notes: incNotes,
      });
      setShowIncomeModal(false);
      setIncPayer('');
      setIncRef('');
      setIncNotes('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onCreateEmployee({
        name: empName,
        designation: empDesignation,
        businessUnitId: empUnit,
        role: empRole,
        payType: empPayType,
        baseSalary: Number(empSalary) || 0,
      });
      setShowAddEmpModal(false);
      setEmpName('');
      setEmpDesignation('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdvanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advanceTarget) return;
    setSubmitting(true);
    try {
      await onManageAdvance(advanceTarget.id, {
        amount: Number(advanceAmount) || 0,
        mode: advanceMode,
      });
      setAdvanceTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  if (mode === 'hr') {
    const totalNetPayroll = db.employees.reduce(
      (sum, e) => sum + e.baseSalary + e.pieceOrCommissionEarned - e.advanceBalance,
      0
    );
    return (
      <div className="space-y-5">
        <div className="crystal-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="text-xs font-bold text-[#0F172A] dark:text-[#94A3B8] px-1">
            Group Workforce Attendance, Advances & Monthly Payroll Slips
          </div>
          {canEditHr && (
            <button
              type="button"
              onClick={() => setShowAddEmpModal(true)}
              className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap shadow-xs"
            >
              <UserPlus className="h-3.5 w-3.5" />
              + Add Employee
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 no-print">
          <div className="crystal-card crystal-hover rounded-xl p-4">
            <p className="text-xs font-normal text-slate-500">Active Workforce</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums">{db.employees.length}</p>
          </div>
          <div className="crystal-card crystal-hover rounded-xl p-4">
            <p className="text-xs font-normal text-slate-500">Present Today</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[#047857] dark:text-emerald-400">
              {db.employees.filter((e) => e.attendanceStatusToday === 'Present').length}
            </p>
          </div>
          <div className="crystal-card crystal-hover rounded-xl p-4">
            <p className="text-xs font-normal text-slate-500">Advances Outstanding</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
              {formatPKR(db.employees.reduce((s, e) => s + e.advanceBalance, 0))}
            </p>
          </div>
          <div className="crystal-card crystal-hover rounded-xl p-4">
            <p className="text-xs font-normal text-slate-500">Monthly Net Payroll</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums">
              {formatPKR(totalNetPayroll)}
            </p>
          </div>
        </div>

        <div className="crystal-card overflow-x-auto rounded-xl no-print">
          <table className="w-full text-left text-xs">
            <thead className="crystal-card-header text-slate-800 dark:text-slate-100 font-bold">
              <tr>
                <th className="px-4 py-3 font-bold">Employee & Unit</th>
                <th className="px-4 py-3 font-bold">Pay Model</th>
                <th className="px-4 py-3 font-bold text-right">Base + Piece/Comm</th>
                <th className="px-4 py-3 font-bold text-right">Advance</th>
                <th className="px-4 py-3 font-bold text-right">Net Payable</th>
                <th className="px-4 py-3 font-bold">Today Attendance</th>
                <th className="px-4 py-3 font-bold text-right">Payroll & Advance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
              {db.employees.map((emp) => {
                const unit = db.businessUnits.find((u) => u.id === emp.businessUnitId);
                const netPay = emp.baseSalary + emp.pieceOrCommissionEarned - emp.advanceBalance;
                return (
                  <tr key={emp.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                      {emp.name}
                      <span className="block text-[11px] font-normal text-slate-500">
                        {emp.designation} · {unit?.name}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{emp.payType}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold">
                      {formatPKR(emp.baseSalary + emp.pieceOrCommissionEarned)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-amber-700 dark:text-amber-400">
                      {formatPKR(emp.advanceBalance)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold">
                      {formatPKR(netPay)}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Attendance for ${emp.name}`}
                        value={emp.attendanceStatusToday}
                        disabled={!canEditHr}
                        onChange={(e) =>
                          onUpdateAttendance(
                            emp.id,
                            e.target.value as EmployeeRecord['attendanceStatusToday']
                          )
                        }
                        className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-bold"
                      >
                        <option value="Present">Present {emp.checkInTime ? `(${emp.checkInTime})` : ''}</option>
                        <option value="Late">Late</option>
                        <option value="Leave">Leave</option>
                        <option value="Absent">Absent</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      {canEditHr && (
                        <button
                          type="button"
                          onClick={() => {
                            setAdvanceTarget(emp);
                            setAdvanceMode('issue');
                            setAdvanceAmount('10000');
                          }}
                          className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Wallet className="h-3 w-3" />
                          Advance +/-
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPayslipEmp(emp)}
                        className="crystal-btn inline-flex items-center gap-1 rounded-md border border-emerald-600/40 text-[#047857] dark:text-emerald-400 px-2 py-1 text-[11px] font-bold hover:bg-emerald-600/10"
                      >
                        <Printer className="h-3 w-3" />
                        Payslip
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Add Employee Modal */}
        {showAddEmpModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 no-print">
            <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Onboard New Employee
                </h3>
                <button
                  type="button"
                  aria-label="Close employee modal"
                  onClick={() => setShowAddEmpModal(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form onSubmit={handleAddEmployee} className="mt-4 space-y-3">
                <div>
                  <label htmlFor="emp-name" className="block text-xs font-bold mb-1">
                    Full Name
                  </label>
                  <input
                    id="emp-name"
                    type="text"
                    required
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    placeholder="e.g. Kashif Mehmood"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="emp-desig" className="block text-xs font-bold mb-1">
                    Designation
                  </label>
                  <input
                    id="emp-desig"
                    type="text"
                    required
                    value={empDesignation}
                    onChange={(e) => setEmpDesignation(e.target.value)}
                    placeholder="e.g. CNC Operator / Recovery Officer"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="emp-unit" className="block text-xs font-bold mb-1">
                      Business Unit
                    </label>
                    <select
                      id="emp-unit"
                      value={empUnit}
                      onChange={(e) => setEmpUnit(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                    >
                      {db.businessUnits.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="emp-role" className="block text-xs font-bold mb-1">
                      Staff Role
                    </label>
                    <select
                      id="emp-role"
                      value={empRole}
                      onChange={(e) => setEmpRole(e.target.value as UserRole)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                    >
                      <option value="agent">Sales Agent</option>
                      <option value="supervisor">Factory Supervisor</option>
                      <option value="storekeeper">Storekeeper</option>
                      <option value="accountant">Accountant</option>
                      <option value="manager">Business Manager</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="emp-paytype" className="block text-xs font-bold mb-1">
                      Pay Model
                    </label>
                    <select
                      id="emp-paytype"
                      value={empPayType}
                      onChange={(e) => setEmpPayType(e.target.value as EmployeeRecord['payType'])}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                    >
                      <option value="Fixed Monthly">Fixed Monthly</option>
                      <option value="Piece Rate">Piece Rate</option>
                      <option value="Base + Commission">Base + Commission</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="emp-sal" className="block text-xs font-bold mb-1">
                      Base Salary (PKR)
                    </label>
                    <input
                      id="emp-sal"
                      type="number"
                      min={0}
                      required
                      value={empSalary}
                      onChange={(e) => setEmpSalary(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddEmpModal(false)}
                    className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white disabled:opacity-60 shadow-sm"
                  >
                    {submitting ? 'Saving...' : 'Save Employee'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Advance / Loan Modal */}
        {advanceTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 no-print">
            <div className="crystal-card w-full max-w-sm rounded-xl p-6 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Staff Advance Ledger · {advanceTarget.name}
                </h3>
                <button
                  type="button"
                  aria-label="Close advance modal"
                  onClick={() => setAdvanceTarget(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-xs font-normal text-slate-500">
                Current Outstanding Balance:{' '}
                <span className="font-mono font-bold text-amber-700 dark:text-amber-400">
                  {formatPKR(advanceTarget.advanceBalance)}
                </span>
              </p>
              <form onSubmit={handleAdvanceSubmit} className="mt-4 space-y-3">
                <div>
                  <label htmlFor="adv-mode" className="block text-xs font-bold mb-1">
                    Transaction Type
                  </label>
                  <select
                    id="adv-mode"
                    value={advanceMode}
                    onChange={(e) => setAdvanceMode(e.target.value as 'issue' | 'repay')}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  >
                    <option value="issue">Issue Cash Advance / Loan (+)</option>
                    <option value="repay">Record Repayment / Payroll Deduction (-)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="adv-amt" className="block text-xs font-bold mb-1">
                    Amount (PKR)
                  </label>
                  <input
                    id="adv-amt"
                    type="number"
                    min={1}
                    required
                    value={advanceAmount}
                    onChange={(e) => setAdvanceAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setAdvanceTarget(null)}
                    className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white disabled:opacity-60 shadow-sm"
                  >
                    {submitting ? 'Updating...' : 'Confirm Adjustment'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Printable Monthly Payslip Modal */}
        {payslipEmp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
            <div className="crystal-card w-full max-w-lg rounded-xl p-6 shadow-2xl space-y-4">
              <div className="flex items-start justify-between border-b border-slate-200/70 dark:border-slate-800/70 pb-3">
                <div>
                  <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#047857] dark:text-emerald-400">
                    {db.settings?.brandName || 'Markaz Group OS'} · Official Monthly Payslip
                  </p>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {payslipEmp.name}
                  </h3>
                  <p className="text-xs font-normal text-slate-500">
                    {payslipEmp.designation} ·{' '}
                    {db.businessUnits.find((u) => u.id === payslipEmp.businessUnitId)?.name}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close payslip"
                  onClick={() => setPayslipEmp(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white no-print"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50/70 dark:bg-slate-950/60 rounded-lg p-3">
                <div>
                  <span className="font-normal text-slate-500">Pay Model:</span>{' '}
                  <span className="font-bold">{payslipEmp.payType}</span>
                </div>
                <div>
                  <span className="font-normal text-slate-500">Generated:</span>{' '}
                  <span className="font-bold">{formatDateLocalized(new Date().toISOString().slice(0, 10), hijri)}</span>
                </div>
              </div>

              <div className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
                <div className="py-2 flex justify-between">
                  <span className="font-normal">Base Monthly Salary</span>
                  <span className="font-mono font-bold">{formatPKR(payslipEmp.baseSalary)}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="font-normal">Piece Rate / Sales Commission Earned</span>
                  <span className="font-mono font-bold text-[#047857] dark:text-emerald-400">
                    + {formatPKR(payslipEmp.pieceOrCommissionEarned)}
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="font-normal">Less: Advance / Loan Recovery Deduction</span>
                  <span className="font-mono font-bold text-amber-700 dark:text-amber-400">
                    - {formatPKR(payslipEmp.advanceBalance)}
                  </span>
                </div>
                <div className="py-3 flex justify-between text-sm font-bold text-slate-900 dark:text-white">
                  <span>Net Salary Payable</span>
                  <span className="font-mono">
                    {formatPKR(
                      payslipEmp.baseSalary +
                        payslipEmp.pieceOrCommissionEarned -
                        payslipEmp.advanceBalance
                    )}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 no-print">
                <button
                  type="button"
                  onClick={() => setPayslipEmp(null)}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] hover:bg-[#047857] px-4 py-2 text-xs font-bold text-white shadow-sm"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print Payslip (A4)
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Accounting & Double-Entry Finance View
  return (
    <div className="space-y-5">
      {/* Sub-navigation & Actions */}
      <div className="crystal-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0B1226] border border-[#E2E8F0] dark:border-white/10 p-1">
          {(
            [
              { id: 'expenses', label: 'Expenses & Vouchers' },
              { id: 'incomes', label: `Incomes (${(db.incomes || []).length})` },
              { id: 'reports', label: 'P&L & Trial Balance' },
              { id: 'coa', label: 'Chart of Accounts' },
              { id: 'journals', label: 'Journal Vouchers' },
            ] as const
          ).map((tItem) => (
            <button
              key={tItem.id}
              type="button"
              onClick={() => setAcctTab(tItem.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-all whitespace-nowrap ${
                acctTab === tItem.id
                  ? 'crystal-btn bg-[#4F46E5] text-white shadow-xs'
                  : 'text-[#0F172A] dark:text-slate-200 hover:bg-white dark:hover:bg-white/10'
              }`}
            >
              {tItem.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canPostFinance && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (!incomeCategories.includes(incCat) && incomeCategories[0]) {
                    setIncCat(incomeCategories[0]);
                  }
                  setShowIncomeModal(true);
                }}
                className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5 text-[#047857]" />
                Record Income
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!expenseCategories.includes(expCat) && expenseCategories[0]) {
                    setExpCat(expenseCategories[0]);
                  }
                  setShowExpenseModal(true);
                }}
                className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-emerald-600/50 bg-emerald-600/10 text-[#047857] dark:text-emerald-400 px-3 py-2 text-xs font-bold hover:bg-emerald-600/20 whitespace-nowrap"
              >
                <Banknote className="h-3.5 w-3.5" />
                Record Expense
              </button>
              <button
                type="button"
                onClick={() => setShowJournalModal(true)}
                className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap shadow-sm"
              >
                <Plus className="h-3.5 w-3.5" />
                Post Journal Voucher
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tab 1: Expenses & Vouchers */}
      {acctTab === 'expenses' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="crystal-card crystal-hover rounded-xl p-4">
              <p className="text-xs font-normal text-slate-500">Approved Operating Expenses</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums">
                {formatPKR(
                  db.expenses
                    .filter((e) => e.status === 'Approved')
                    .reduce((s, e) => s + e.amount, 0)
                )}
              </p>
            </div>
            <div className="crystal-card crystal-hover rounded-xl p-4">
              <p className="text-xs font-normal text-slate-500">Pending Owner Approval</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
                {formatPKR(
                  db.expenses
                    .filter((e) => e.status === 'Pending')
                    .reduce((s, e) => s + e.amount, 0)
                )}
              </p>
            </div>
            <div className="crystal-card crystal-hover rounded-xl p-4">
              <p className="text-xs font-normal text-slate-500">Total Vouchers Recorded</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums">{db.expenses.length}</p>
            </div>
          </div>

          <div className="crystal-card overflow-x-auto rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="crystal-card-header text-slate-800 dark:text-slate-100 font-bold">
                <tr>
                  <th className="px-4 py-3 font-bold">Date</th>
                  <th className="px-4 py-3 font-bold">Business Unit</th>
                  <th className="px-4 py-3 font-bold">Category & Notes</th>
                  <th className="px-4 py-3 font-bold">Vendor / Payee</th>
                  <th className="px-4 py-3 font-bold">Mode</th>
                  <th className="px-4 py-3 font-bold text-right">Amount</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
                {db.expenses.map((exp) => {
                  const unit = db.businessUnits.find((u) => u.id === exp.businessUnitId);
                  return (
                    <tr key={exp.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                        {formatDateLocalized(exp.date, hijri)}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                        {unit?.name || exp.businessUnitId}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-bold text-slate-800 dark:text-slate-200">{exp.category}</span>
                        {exp.notes && (
                          <span className="block text-[11px] font-normal text-slate-500">{exp.notes}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{exp.vendor}</td>
                      <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-400">
                        {exp.paymentMode}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold">
                        {formatPKR(exp.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded px-2 py-0.5 text-[11px] font-bold ${
                            exp.status === 'Approved'
                              ? 'bg-emerald-600/10 text-[#047857] dark:text-emerald-400'
                              : exp.status === 'Pending'
                                ? 'bg-amber-600/10 text-amber-700 dark:text-amber-400'
                                : 'bg-red-600/10 text-red-700 dark:text-red-400'
                          }`}
                        >
                          {exp.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 1b: Recorded Incomes */}
      {acctTab === 'incomes' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="crystal-card crystal-hover rounded-xl p-4">
              <p className="text-xs font-normal text-slate-500">Total Other Operating Incomes</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[#047857] dark:text-emerald-400">
                {formatPKR((db.incomes || []).reduce((s, i) => s + i.amount, 0))}
              </p>
            </div>
            <div className="crystal-card crystal-hover rounded-xl p-4">
              <p className="text-xs font-normal text-slate-500">Income Vouchers Logged</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums">
                {(db.incomes || []).length}
              </p>
            </div>
          </div>

          <div className="crystal-card overflow-x-auto rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="crystal-card-header text-slate-800 dark:text-slate-100 font-bold">
                <tr>
                  <th className="px-4 py-3 font-bold">Date</th>
                  <th className="px-4 py-3 font-bold">Business Unit</th>
                  <th className="px-4 py-3 font-bold">Category & Notes</th>
                  <th className="px-4 py-3 font-bold">Payer / Source</th>
                  <th className="px-4 py-3 font-bold">Mode / Ref</th>
                  <th className="px-4 py-3 font-bold text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
                {(db.incomes || []).map((inc) => {
                  const unit = db.businessUnits.find((u) => u.id === inc.businessUnitId);
                  return (
                    <tr key={inc.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                        {formatDateLocalized(inc.date, hijri)}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                        {unit?.name || inc.businessUnitId}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-bold text-slate-800 dark:text-slate-200">{inc.category}</span>
                        {inc.notes && <span className="block text-[11px] font-normal text-slate-500">{inc.notes}</span>}
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{inc.payer}</td>
                      <td className="px-4 py-3 font-mono text-slate-500">
                        {inc.paymentMode} · {inc.referenceNo}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#047857] dark:text-emerald-400">
                        + {formatPKR(inc.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: P&L & Trial Balance */}
      {acctTab === 'reports' && (
        <div className="space-y-5">
          <div className="crystal-card flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Consolidated & Unit-Wise Financial Statements
              </h3>
              <p className="text-xs font-normal text-slate-500">
                Inter-Business Eliminations Excluded:{' '}
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {formatPKR(pnl.interBusinessEliminations)}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2 no-print">
              <label htmlFor="pnl-unit-filter" className="sr-only">
                Filter report by business unit
              </label>
              <select
                id="pnl-unit-filter"
                value={reportUnit}
                onChange={(e) => setReportUnit(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
              >
                <option value="all">All Group Business Units</option>
                {db.businessUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => window.print()}
                className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Statement
              </button>
            </div>
          </div>

          {/* Per-Unit P&L Statement */}
          <div className="crystal-card overflow-x-auto rounded-xl">
            <div className="crystal-card-header px-4 py-3 font-bold text-xs text-slate-800 dark:text-slate-100">
              Profit & Loss Statement (By Business Unit)
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 text-slate-700 dark:text-slate-200 font-bold">
                <tr>
                  <th className="px-4 py-2.5 font-bold">Business Unit</th>
                  <th className="px-4 py-2.5 font-bold text-right">Gross Revenue</th>
                  <th className="px-4 py-2.5 font-bold text-right">Direct COGS / Comm.</th>
                  <th className="px-4 py-2.5 font-bold text-right">Approved OpEx</th>
                  <th className="px-4 py-2.5 font-bold text-right">Net Profit</th>
                  <th className="px-4 py-2.5 font-bold text-right">Margin %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
                {pnl.unitRows.map((row) => (
                  <tr key={row.unitId} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">{row.unitName}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold">{formatPKR(row.revenue)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {formatPKR(row.directCogs)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {formatPKR(row.approvedOpex)}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono tabular-nums font-bold ${
                        row.netProfit >= 0
                          ? 'text-[#047857] dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {formatPKR(row.netProfit)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold">{row.marginPct}%</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-200/80 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-950/70 font-bold">
                <tr>
                  <td className="px-4 py-3">Consolidated Total</td>
                  <td className="px-4 py-3 text-right font-mono">{formatPKR(pnl.totals.revenue)}</td>
                  <td className="px-4 py-3 text-right font-mono">{formatPKR(pnl.totals.directCogs)}</td>
                  <td className="px-4 py-3 text-right font-mono">{formatPKR(pnl.totals.approvedOpex)}</td>
                  <td className="px-4 py-3 text-right font-mono text-[#047857] dark:text-emerald-400">
                    {formatPKR(pnl.totals.netProfit)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono">
                    {pnl.totals.revenue > 0
                      ? `${Math.round((pnl.totals.netProfit / pnl.totals.revenue) * 1000) / 10}%`
                      : '0%'}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Trial Balance */}
          <div className="crystal-card overflow-x-auto rounded-xl">
            <div className="crystal-card-header px-4 py-3 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800 dark:text-slate-100">Group Trial Balance</span>
              <span className="font-mono font-bold text-slate-600 dark:text-slate-300">
                Dr: {formatPKR(pnl.totalDebits, true)} | Cr: {formatPKR(pnl.totalCredits, true)}
              </span>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 text-slate-700 dark:text-slate-200 font-bold">
                <tr>
                  <th className="px-4 py-2.5 font-bold">Code</th>
                  <th className="px-4 py-2.5 font-bold">Account Head</th>
                  <th className="px-4 py-2.5 font-bold">Type</th>
                  <th className="px-4 py-2.5 font-bold text-right">Debit (PKR)</th>
                  <th className="px-4 py-2.5 font-bold text-right">Credit (PKR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
                {pnl.trialBalance.map((tb) => (
                  <tr key={tb.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="px-4 py-2 font-mono text-slate-500">{tb.code}</td>
                    <td className="px-4 py-2 font-bold text-slate-900 dark:text-white">{tb.name}</td>
                    <td className="px-4 py-2 text-slate-500">{tb.type}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums font-bold">
                      {tb.debit > 0 ? formatPKR(tb.debit) : '-'}
                    </td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums font-bold">
                      {tb.credit > 0 ? formatPKR(tb.credit) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-200/80 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-950/70 font-bold">
                <tr>
                  <td colSpan={3} className="px-4 py-2.5">
                    Trial Balance Totals
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">{formatPKR(pnl.totalDebits)}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{formatPKR(pnl.totalCredits)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Chart of Accounts */}
      {acctTab === 'coa' && (
        <div className="crystal-card overflow-x-auto rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="crystal-card-header text-slate-800 dark:text-slate-100 font-bold">
              <tr>
                <th className="px-4 py-3 font-bold">Code</th>
                <th className="px-4 py-3 font-bold">Account Head</th>
                <th className="px-4 py-3 font-bold">Classification</th>
                <th className="px-4 py-3 font-bold text-right">Book Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
              {db.accounts.map((acc) => (
                <tr key={acc.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30 transition-colors">
                  <td className="px-4 py-2.5 font-mono text-slate-500">{acc.code}</td>
                  <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">{acc.name}</td>
                  <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">{acc.type}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold">
                    {formatPKR(acc.balance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 4: Immutable Journal Ledger */}
      {acctTab === 'journals' && (
        <div className="crystal-card rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
            Immutable Double-Entry Journal Vouchers
          </h3>
          <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
            {db.journals.map((j) => (
              <div key={j.id} className="py-3.5 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-mono font-bold text-slate-900 dark:text-white">
                      {j.entryNo}
                    </span>{' '}
                    <span className="text-xs font-normal text-slate-500">
                      · {formatDateLocalized(j.date, hijri)} · Ref: {j.reference}
                      {j.isInterBusiness ? ' · Inter-Business Elimination' : ''}
                    </span>
                    <p className="text-xs font-normal text-slate-700 dark:text-slate-300 mt-0.5">{j.description}</p>
                  </div>

                  {canPostFinance && !j.reversedByEntryId && (
                    <button
                      type="button"
                      onClick={() => onReverseJournal(j.id)}
                      className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reverse Entry
                    </button>
                  )}
                  {j.reversedByEntryId && (
                    <span className="text-[11px] font-mono font-bold text-amber-700 dark:text-amber-400">
                      Reversed
                    </span>
                  )}
                </div>

                <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono bg-slate-50/80 dark:bg-slate-950/60 rounded-lg p-2.5">
                  {j.lines.map((line, i) => (
                    <div key={i} className="flex justify-between">
                      <span className="font-normal text-slate-600 dark:text-slate-400">{line.accountName}</span>
                      <span className="font-bold">
                        {line.debit > 0 ? `Dr ${formatPKR(line.debit)}` : `Cr ${formatPKR(line.credit)}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Expense Voucher Modal */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Record Expense Voucher
              </h3>
              <button
                type="button"
                aria-label="Close expense modal"
                onClick={() => setShowExpenseModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Vouchers ≥ {formatPKR(db.settings?.approvalThresholdPkr || 50000)} submitted by non-owners route to Owner Approvals.
            </p>
            <form onSubmit={handleSubmitExpense} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="fin-exp-unit" className="block text-xs font-bold mb-1">
                    Business Unit
                  </label>
                  <select
                    id="fin-exp-unit"
                    value={expUnit}
                    onChange={(e) => setExpUnit(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  >
                    {db.businessUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="fin-exp-cat" className="block text-xs font-bold mb-1">
                    Category
                  </label>
                  <select
                    id="fin-exp-cat"
                    value={expCat}
                    onChange={(e) => setExpCat(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  >
                    {(expenseCategories.length > 0 ? expenseCategories : ['Office & Utilities']).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="fin-exp-vendor" className="block text-xs font-bold mb-1">
                  Payee / Vendor
                </label>
                <input
                  id="fin-exp-vendor"
                  type="text"
                  required
                  value={expVendor}
                  onChange={(e) => setExpVendor(e.target.value)}
                  placeholder="e.g. WAPDA / Bahria Maintenance"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="fin-exp-amt" className="block text-xs font-bold mb-1">
                    Amount (PKR)
                  </label>
                  <input
                    id="fin-exp-amt"
                    type="number"
                    min={1}
                    required
                    value={expAmt}
                    onChange={(e) => setExpAmt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="fin-exp-mode" className="block text-xs font-bold mb-1">
                    Payment Mode
                  </label>
                  <select
                    id="fin-exp-mode"
                    value={expPayMode}
                    onChange={(e) => setExpPayMode(e.target.value as CarpenterPaymentMethod)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  >
                    {CNC_PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="fin-exp-notes" className="block text-xs font-bold mb-1">
                  Notes
                </label>
                <input
                  id="fin-exp-notes"
                  type="text"
                  value={expNotes}
                  onChange={(e) => setExpNotes(e.target.value)}
                  placeholder="Bill # or details"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : 'Post Expense Voucher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Income Voucher Modal */}
      {showIncomeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Record Income Voucher
              </h3>
              <button
                type="button"
                aria-label="Close income modal"
                onClick={() => setShowIncomeModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitIncome} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="fin-inc-unit" className="block text-xs font-bold mb-1">
                    Business Unit
                  </label>
                  <select
                    id="fin-inc-unit"
                    value={incUnit}
                    onChange={(e) => setIncUnit(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  >
                    {db.businessUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="fin-inc-cat" className="block text-xs font-bold mb-1">
                    Category
                  </label>
                  <select
                    id="fin-inc-cat"
                    value={incCat}
                    onChange={(e) => setIncCat(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  >
                    {(incomeCategories.length > 0 ? incomeCategories : ['Consultancy & Commission']).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="fin-inc-payer" className="block text-xs font-bold mb-1">
                  Received From / Payer
                </label>
                <input
                  id="fin-inc-payer"
                  type="text"
                  required
                  value={incPayer}
                  onChange={(e) => setIncPayer(e.target.value)}
                  placeholder="Client, scrap buyer, or fee payer"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="fin-inc-amt" className="block text-xs font-bold mb-1">
                    Amount (PKR)
                  </label>
                  <input
                    id="fin-inc-amt"
                    type="number"
                    min={1}
                    required
                    value={incAmt}
                    onChange={(e) => setIncAmt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="fin-inc-mode" className="block text-xs font-bold mb-1">
                    Mode
                  </label>
                  <select
                    id="fin-inc-mode"
                    value={incPayMode}
                    onChange={(e) => setIncPayMode(e.target.value as CarpenterPaymentMethod)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs"
                  >
                    {CNC_PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="fin-inc-ref" className="block text-xs font-bold mb-1">
                    Ref #
                  </label>
                  <input
                    id="fin-inc-ref"
                    type="text"
                    value={incRef}
                    onChange={(e) => setIncRef(e.target.value)}
                    placeholder="IBFT / Slip"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>
              <input
                type="text"
                value={incNotes}
                onChange={(e) => setIncNotes(e.target.value)}
                placeholder="Notes (optional)"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowIncomeModal(false)}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : 'Post Income Voucher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Journal Voucher Modal */}
      {showJournalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-md p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Post Double-Entry Journal Voucher
            </h3>
            <form onSubmit={handleSubmitJournal} className="mt-4 space-y-3">
              <div>
                <label htmlFor="jv-unit" className="block text-xs font-bold mb-1">
                  Business Unit
                </label>
                <select
                  id="jv-unit"
                  value={unitId}
                  onChange={(e) => setUnitId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                >
                  {db.businessUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="jv-desc" className="block text-xs font-bold mb-1">
                  Narration / Description
                </label>
                <input
                  id="jv-desc"
                  type="text"
                  required
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="jv-dr" className="block text-xs font-bold mb-1">
                    Debit Account
                  </label>
                  <select
                    id="jv-dr"
                    value={debitAcc}
                    onChange={(e) => setDebitAcc(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs"
                  >
                    {db.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="jv-cr" className="block text-xs font-bold mb-1">
                    Credit Account
                  </label>
                  <select
                    id="jv-cr"
                    value={creditAcc}
                    onChange={(e) => setCreditAcc(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs"
                  >
                    {db.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="jv-amt" className="block text-xs font-bold mb-1">
                    Amount (PKR)
                  </label>
                  <input
                    id="jv-amt"
                    type="number"
                    min={1}
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="jv-ref" className="block text-xs font-bold mb-1">
                    Reference #
                  </label>
                  <input
                    id="jv-ref"
                    type="text"
                    value={ref}
                    onChange={(e) => setRef(e.target.value)}
                    placeholder="IBFT / Cheque #"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={isInterBusiness}
                  onChange={(e) => setIsInterBusiness(e.target.checked)}
                />
                Inter-business transfer (eliminate in consolidated P&L)
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowJournalModal(false)}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-xs font-bold text-white disabled:opacity-60"
                >
                  {submitting ? 'Posting...' : 'Post Balanced Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
