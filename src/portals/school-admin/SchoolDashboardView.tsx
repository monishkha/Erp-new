import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BedDouble,
  Building2,
  Bus,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  Download,
  FileText,
  GraduationCap,
  IndianRupee,
  Layers,
  Package,
  ShieldAlert,
  TrendingUp,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatMoney,
  HostelBuildingSvg,
  SparklineSvg,
  StatusBadge,
  TransportBusSvg,
} from '../../components/UiPrimitives';
import { tsToIso } from '../../lib/erpDb';
import { SchoolRecord } from '../../lib/types';

export function SchoolDashboardView({
  summary,
  school,
  onNavigate,
  onUploadQuickDocument,
  onDownloadDocument,
  onOpenPaymentModal,
}: {
  summary: any;
  school?: SchoolRecord;
  onNavigate: (tab: string) => void;
  onUploadQuickDocument: (file: File) => Promise<void>;
  onDownloadDocument: (doc: any) => void;
  onOpenPaymentModal?: () => void;
}) {
  const [trendRange, setTrendRange] = useState<6 | 12>(12);
  const [uploading, setUploading] = useState(false);

  const cashflow = (summary?.cashflowSeries || []).slice(-trendRange);
  const fees = Number(summary?.feesCollected || 0);
  const expenses = Number(summary?.expenses || 0);
  const pendingFees = Number(summary?.pendingFees || 0);
  const totalFinance = fees + expenses;
  const feeShare = totalFinance > 0 ? Math.round((fees / totalFinance) * 100) : 0;

  const attRate = summary?.attendance?.rate ?? 0;
  const attPresent = summary?.attendance?.present ?? 0;
  const attAbsent = summary?.attendance?.absent ?? 0;
  const attLate = summary?.attendance?.late ?? 0;

  async function handleFileDrop(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      await onUploadQuickDocument(file);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Row 1: 4 Neon Glass KPI Sparkline Cards matching reference */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('students')}
          className="erp-glass-cyan rounded-2xl p-4 text-left transition hover:-translate-y-0.5 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-cyan-300 text-xs font-medium">
              <Users className="w-4 h-4 shrink-0" />
              <span>Active Students</span>
            </div>
            <p className="text-2xl font-extrabold text-white mt-1.5 tabular-nums">
              {(summary?.studentsCount ?? 0).toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              {summary?.classesCount ?? 0} classes · {summary?.departmentsCount ?? 0} depts
            </p>
          </div>
          <SparklineSvg values={[12, 16, 15, 22, 26, Math.max(20, summary?.studentsCount || 28)]} color="#22d3ee" kind="line" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('staff')}
          className="erp-glass rounded-2xl p-4 text-left transition hover:-translate-y-0.5 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sky-300 text-xs font-medium">
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>Staff &amp; Teachers</span>
            </div>
            <p className="text-2xl font-extrabold text-white mt-1.5 tabular-nums">
              {(summary?.staffCount ?? 0).toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              {summary?.teachersCount ?? 0} teachers · {summary?.staffAttendance?.present ?? 0} present today
            </p>
          </div>
          <SparklineSvg values={[6, 10, 14, 12, 18, 22, Math.max(15, summary?.staffCount || 24)]} color="#38bdf8" kind="bars" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('attendance')}
          className="erp-glass-violet rounded-2xl p-4 text-left transition hover:-translate-y-0.5 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-violet-300 text-xs font-medium">
              <UserCheck className="w-4 h-4 shrink-0" />
              <span>Today&apos;s Attendance</span>
            </div>
            <p className="text-2xl font-extrabold text-white mt-1.5 tabular-nums">
              {summary?.attendance?.marked ? `${attRate}%` : 'Not Marked'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
              Present {attPresent} · Absent {attAbsent} · Late {attLate}
            </p>
          </div>
          <SparklineSvg values={[65, 72, 78, 74, 84, 88, Math.max(20, attRate)]} color="#a78bfa" kind="bars" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('fees')}
          className="erp-glass-emerald rounded-2xl p-4 text-left transition hover:-translate-y-0.5 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-emerald-300 text-xs font-medium">
              <IndianRupee className="w-4 h-4 shrink-0" />
              <span>Money In (Fees &amp; Income)</span>
            </div>
            <p className="text-2xl font-extrabold text-white mt-1.5 tabular-nums">
              {formatMoney(fees)}
            </p>
            <p className="text-[11px] text-amber-300/90 mt-1 tabular-nums">
              Pending Dues: {formatMoney(pendingFees)}
            </p>
          </div>
          <SparklineSvg values={[10, 18, 15, 27, 29, 38]} color="#34d399" kind="line" />
        </button>
      </div>

      {/* Row 2: Executive Money Out & Department Summaries Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('expenses')}
          className="erp-glass rounded-xl p-3 text-left hover:border-amber-400/50 transition"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Pending Approvals</span>
            <ShieldAlert className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-lg font-bold text-white mt-1 tabular-nums">{summary?.pendingApprovals ?? 0}</p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('expenses')}
          className="erp-glass rounded-xl p-3 text-left hover:border-rose-400/50 transition"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Money Out</span>
            <TrendingUp className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-lg font-bold text-white mt-1 tabular-nums">{formatMoney(expenses)}</p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('dept_transport')}
          className="erp-glass rounded-xl p-3 text-left hover:border-cyan-400/50 transition"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Transport Summary</span>
            <Bus className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-lg font-bold text-white mt-1 tabular-nums">
            {summary?.transport?.activeBuses ?? 0}/{summary?.transport?.totalBuses ?? 0} Buses
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('dept_hostel')}
          className="erp-glass rounded-xl p-3 text-left hover:border-violet-400/50 transition"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Hostel &amp; Mess</span>
            <BedDouble className="w-4 h-4 text-violet-400" />
          </div>
          <p className="text-lg font-bold text-white mt-1 tabular-nums">
            {summary?.hostel?.occupiedBeds ?? 0}/{summary?.hostel?.bedCapacity ?? 0} Beds
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('dept_inventory')}
          className="erp-glass rounded-xl p-3 text-left hover:border-orange-400/50 transition col-span-2 sm:col-span-1"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Store &amp; Inventory</span>
            <Package className="w-4 h-4 text-orange-400" />
          </div>
          <p className="text-lg font-bold text-white mt-1 tabular-nums">
            {summary?.inventory?.lowStockCount ?? 0} Low / {summary?.inventory?.totalItems ?? 0}
          </p>
        </button>
      </div>

      {/* Executive Money Flow Breakdown Bar */}
      <div className="erp-glass rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
        <div className="rounded-xl bg-[#081530]/80 border border-[#1f3e70] p-3">
          <p className="text-slate-400">Net Cash Balance</p>
          <p className={`text-base font-extrabold mt-0.5 tabular-nums ${(fees - expenses) >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
            {formatMoney(fees - expenses)}
          </p>
        </div>
        <button type="button" onClick={() => onNavigate('payroll')} className="text-left rounded-xl bg-[#081530]/80 border border-[#1f3e70] p-3 hover:border-cyan-400/50 transition">
          <p className="text-slate-400">Payroll Disbursed</p>
          <p className="text-base font-bold text-cyan-300 mt-0.5 tabular-nums">{formatMoney(summary?.financeBreakdown?.payrollDisbursed || 0)}</p>
        </button>
        <button type="button" onClick={() => onNavigate('expenses')} className="text-left rounded-xl bg-[#081530]/80 border border-[#1f3e70] p-3 hover:border-cyan-400/50 transition">
          <p className="text-slate-400">Dept Fund Spend</p>
          <p className="text-base font-bold text-violet-300 mt-0.5 tabular-nums">{formatMoney(summary?.financeBreakdown?.fundDisbursed || 0)}</p>
        </button>
        <button type="button" onClick={() => onNavigate('dept_transport')} className="text-left rounded-xl bg-[#081530]/80 border border-[#1f3e70] p-3 hover:border-cyan-400/50 transition">
          <p className="text-slate-400">Transport Spend</p>
          <p className="text-base font-bold text-amber-300 mt-0.5 tabular-nums">{formatMoney(summary?.financeBreakdown?.transportSpend || 0)}</p>
        </button>
        <button type="button" onClick={() => onNavigate('dept_hostel')} className="text-left rounded-xl bg-[#081530]/80 border border-[#1f3e70] p-3 hover:border-cyan-400/50 transition">
          <p className="text-slate-400">Mess Purchases</p>
          <p className="text-base font-bold text-rose-300 mt-0.5 tabular-nums">{formatMoney(summary?.financeBreakdown?.messSpend || 0)}</p>
        </button>
        <button type="button" onClick={() => onNavigate('dept_academics')} className="text-left rounded-xl bg-[#081530]/80 border border-[#1f3e70] p-3 hover:border-cyan-400/50 transition">
          <p className="text-slate-400">Library Fines In</p>
          <p className="text-base font-bold text-emerald-300 mt-0.5 tabular-nums">{formatMoney(summary?.financeBreakdown?.libraryFines || 0)}</p>
        </button>
      </div>

      {/* Row 3: Combo Income & Expense Chart + Fees vs Expenses Donut + Academic/Task Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">Financial Performance</p>
              <h3 className="text-base font-bold text-white">Monthly Income &amp; Expenses</h3>
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-[#254b82] bg-[#07132c] p-1">
              {([6, 12] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTrendRange(m)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                    trendRange === m
                      ? 'bg-gradient-to-r from-[#0ba7ff] to-[#6e46f5] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m}M
                </button>
              ))}
            </div>
          </div>
          {cashflow.some((c: any) => c.income > 0 || c.expenses > 0) ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={cashflow}>
                  <defs>
                    <linearGradient id="barInc" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38bdf8" />
                      <stop offset="100%" stopColor="#4f46e5" stopOpacity={0.7} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#1b3563" strokeDasharray="3 4" />
                  <XAxis dataKey="label" stroke="#8aa4d0" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#8aa4d0" tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{
                      background: '#081533',
                      border: '1px solid #2b5997',
                      borderRadius: 12,
                      color: '#fff',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="income" name="Income (₹)" fill="url(#barInc)" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses (₹)" fill="#8b5cf6" radius={[5, 5, 0, 0]} />
                  <Line type="monotone" dataKey="income" name="Trend" stroke="#22d3ee" strokeWidth={2.5} dot={{ r: 3, fill: '#22d3ee' }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex flex-col items-center justify-center text-center border border-dashed border-[#24497d] rounded-xl">
              <p className="text-sm font-semibold text-slate-300">No ledger entries recorded yet</p>
              <p className="text-xs text-slate-400 mt-1">Collect fees or approve expenses to view live monthly cashflow.</p>
              <button type="button" onClick={() => onNavigate('fees')} className="erp-btn-secondary mt-3">
                Collect First Fee
              </button>
            </div>
          )}
        </section>

        <section className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-3 flex flex-col justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">Finance Mix</p>
            <h3 className="text-base font-bold text-white">Fees vs Expenses</h3>
          </div>
          <div className="relative h-44 my-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={
                    totalFinance > 0
                      ? [
                          { name: 'Collected', value: fees },
                          { name: 'Expenses', value: expenses },
                          { name: 'Pending Fees', value: pendingFees },
                        ]
                      : [{ name: 'Empty', value: 1 }]
                  }
                  dataKey="value"
                  innerRadius={50}
                  outerRadius={72}
                  paddingAngle={4}
                >
                  {totalFinance > 0 ? (
                    <>
                      <Cell fill="#22d3ee" />
                      <Cell fill="#8b5cf6" />
                      <Cell fill="#f59e0b" />
                    </>
                  ) : (
                    <Cell fill="#1b3563" />
                  )}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-xl font-extrabold text-white tabular-nums">{feeShare}%</span>
              <span className="text-[10px] text-slate-400">Income Ratio</span>
            </div>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" /> Collected
              </span>
              <b className="text-white tabular-nums">{formatMoney(fees)}</b>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-violet-500" /> Expenses
              </span>
              <b className="text-white tabular-nums">{formatMoney(expenses)}</b>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Pending Fees
              </span>
              <b className="text-white tabular-nums">{formatMoney(pendingFees)}</b>
            </div>
          </div>
        </section>

        <section className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-3 flex flex-col justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-violet-400">Plan &amp; Academics</p>
            <h3 className="text-base font-bold text-white">Subscription &amp; Progress</h3>
          </div>
          <div className="space-y-3 my-3">
            {school && (() => {
              const endsAt = school.subscriptionEndsAt ? new Date(school.subscriptionEndsAt) : null;
              const daysLeft = endsAt && !isNaN(endsAt.getTime())
                ? Math.ceil((endsAt.getTime() - Date.now()) / 86400000)
                : null;
              const isExpiring = daysLeft !== null && daysLeft <= 14;
              return (
                <div className="rounded-xl border border-cyan-500/35 bg-[#081635]/90 p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-cyan-300 flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5" /> {school.planName || 'Pro'} ({school.billingCycle || 'Monthly'})
                    </span>
                    <StatusBadge status={school.subscriptionStatus || school.status || 'ACTIVE'} />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span>Plan Fee: <b className="text-white">{formatMoney(school.planPrice || 0)}</b></span>
                    {daysLeft !== null && (
                      <span className={`font-semibold ${isExpiring ? 'text-amber-300' : 'text-emerald-300'}`}>
                        {daysLeft > 0 ? `${daysLeft}d left` : 'Expired'}
                      </span>
                    )}
                  </div>
                  {(school.subscriptionStartsAt || school.subscriptionEndsAt) && (
                    <p className="text-[10px] text-slate-400">
                      {school.subscriptionStartsAt ? `Start: ${school.subscriptionStartsAt.slice(0, 10)}` : ''}{' '}
                      {school.subscriptionEndsAt ? `· Valid till: ${school.subscriptionEndsAt.slice(0, 10)}` : ''}
                    </p>
                  )}
                  {onOpenPaymentModal && (
                    <button
                      type="button"
                      onClick={onOpenPaymentModal}
                      className="w-full py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 font-semibold hover:bg-cyan-500/25 text-[11px]"
                    >
                      Pay / Renew Subscription UTR
                    </button>
                  )}
                </div>
              );
            })()}
            {(summary?.academicPerformance || []).slice(0, 2).map((ex: any) => (
              <div key={ex.id}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300 truncate">{ex.name}</span>
                  <span className="text-cyan-300 font-semibold tabular-nums">{ex.averagePercentage}%</span>
                </div>
                <div className="h-2 rounded-full bg-[#0f2552] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-500"
                    style={{ width: `${Math.min(100, ex.averagePercentage)}%` }}
                  />
                </div>
              </div>
            ))}
            {(!summary?.academicPerformance || summary.academicPerformance.length === 0) && (
              <p className="text-xs text-slate-400">Exam averages appear once Teachers record marks.</p>
            )}
          </div>
          <button type="button" onClick={() => onNavigate('dept_academics')} className="erp-btn-secondary w-full text-xs">
            View Academic &amp; Library Summary
          </button>
        </section>
      </div>

      {/* Row 4: Attendance Gauge + Stylized Transport Card + Stylized Hostel Card (matching reference screenshot!) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <section className="erp-glass rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">Attendance</p>
              <h3 className="text-base font-bold text-white">Daily Student Snapshot</h3>
            </div>
            <button type="button" onClick={() => onNavigate('attendance')} className="text-xs text-cyan-300 hover:underline flex items-center gap-1">
              Details <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-4">
            <div className="w-28 h-28 relative shrink-0 flex items-center justify-center rounded-full border-4 border-[#19386b] bg-[#07142e]">
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  background: `conic-gradient(#22d3ee ${attRate * 3.6}deg, rgba(30,58,108,0.35) 0deg)`,
                  WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 8px), #000 0)',
                  mask: 'radial-gradient(farthest-side, transparent calc(100% - 8px), #000 0)',
                }}
              />
              <div className="text-center">
                <span className="text-xl font-extrabold text-white tabular-nums">
                  {summary?.attendance?.marked ? `${attRate}%` : '—'}
                </span>
                <p className="text-[10px] text-slate-400">Present</p>
              </div>
            </div>
            <div className="flex-1 space-y-2 text-xs">
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                <span className="text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Present
                </span>
                <b className="text-white tabular-nums">{attPresent}</b>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20">
                <span className="text-amber-300 flex items-center gap-1.5">
                  <Clock3 className="w-3.5 h-3.5" /> Late
                </span>
                <b className="text-white tabular-nums">{attLate}</b>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20">
                <span className="text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" /> Absent
                </span>
                <b className="text-white tabular-nums">{attAbsent}</b>
              </div>
            </div>
          </div>
        </section>

        <section className="erp-glass rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-sky-400">Transport</p>
              <h3 className="text-base font-bold text-white">School Fleet Summary</h3>
            </div>
            <button type="button" onClick={() => onNavigate('dept_transport')} className="text-xs text-cyan-300 hover:underline flex items-center gap-1">
              Summary <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-3 my-2">
            <TransportBusSvg className="w-32 h-20 shrink-0" />
            <div className="space-y-1.5 text-xs flex-1">
              <div className="flex justify-between">
                <span className="text-slate-400">Active Buses</span>
                <b className="text-white tabular-nums">{summary?.transport?.activeBuses ?? 0}</b>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Assigned Riders</span>
                <b className="text-cyan-300 tabular-nums">{summary?.transport?.assignedStudents ?? 0}</b>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Fleet Spend</span>
                <b className="text-amber-300 tabular-nums">{formatMoney(summary?.transport?.maintenanceSpend || 0)}</b>
              </div>
            </div>
          </div>
        </section>

        <section className="erp-glass rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-violet-400">Hostel &amp; Mess</p>
              <h3 className="text-base font-bold text-white">Capacity &amp; Spend</h3>
            </div>
            <button type="button" onClick={() => onNavigate('dept_hostel')} className="text-xs text-violet-300 hover:underline flex items-center gap-1">
              Summary <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-3 my-2">
            <HostelBuildingSvg className="w-32 h-20 shrink-0" />
            <div className="space-y-1.5 text-xs flex-1">
              <div className="flex justify-between">
                <span className="text-slate-400">Active Rooms</span>
                <b className="text-white tabular-nums">{summary?.hostel?.activeRooms ?? 0}</b>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Occupied Beds</span>
                <b className="text-violet-300 tabular-nums">{summary?.hostel?.occupiedBeds ?? 0}/{summary?.hostel?.bedCapacity ?? 0}</b>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Mess Spend</span>
                <b className="text-rose-300 tabular-nums">{formatMoney(summary?.hostel?.messSpend || 0)}</b>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Row 5: Document Upload Dropzone + Recent Files + Activity & Approvals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-4 flex flex-col justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">Document Vault</p>
            <h3 className="text-base font-bold text-white">Quick Secure Upload</h3>
            <p className="text-xs text-slate-400 mt-0.5">PDF, JPG or PNG (max 10 MB, SHA-256 verified)</p>
          </div>
          <label className="mt-4 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#2b5ea3] bg-[#071530]/80 p-6 cursor-pointer hover:border-cyan-400 transition">
            <Upload className="w-7 h-7 text-cyan-400" />
            <span className="text-xs font-semibold text-white">
              {uploading ? 'Verifying & Encrypting…' : 'Click to upload school document'}
            </span>
            <span className="text-[11px] text-slate-400">Stored strictly inside your school tenant</span>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              className="hidden"
              disabled={uploading}
              onChange={(e) => {
                handleFileDrop(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
          <button type="button" onClick={() => onNavigate('documents')} className="erp-btn-primary w-full mt-3">
            Open Document Center
          </button>
        </section>

        <section className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-white">Recent Documents</h3>
            <button type="button" onClick={() => onNavigate('documents')} className="text-xs text-cyan-300 hover:underline">
              View All
            </button>
          </div>
          <div className="space-y-2">
            {(summary?.recentDocuments || []).map((doc: any) => (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#1f3e70] bg-[#081633] px-3 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-cyan-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{doc.payload?.fileName}</p>
                    <p className="text-[10px] text-slate-400">
                      {doc.payload?.ownerType} · {new Date(tsToIso(doc.createdAt)).toLocaleDateString('en-IN')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDownloadDocument(doc)}
                  className="p-1.5 rounded-lg border border-[#2a528a] text-cyan-300 hover:bg-[#112957]"
                  title="Download"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {(!summary?.recentDocuments || summary.recentDocuments.length === 0) && (
              <p className="text-xs text-slate-400 py-8 text-center">No documents uploaded yet.</p>
            )}
          </div>
        </section>

        <section className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-white">Recent Activity &amp; Alerts</h3>
            <button type="button" onClick={() => onNavigate('reports')} className="text-xs text-cyan-300 hover:underline">
              Audit Trail
            </button>
          </div>
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {(summary?.pendingAlertItems || []).map((al: any) => (
              <div
                key={al.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-amber-300">{al.kind}: </span>
                  <span className="text-slate-100 truncate">{al.label}</span>
                </div>
                <StatusBadge status="PENDING" />
              </div>
            ))}
            {(summary?.recentAudits || []).map((au: any) => (
              <div
                key={au.id}
                className="flex items-start gap-2.5 rounded-xl border border-[#1d3969] bg-[#081530]/80 px-3 py-2 text-xs"
              >
                <span className="w-2 h-2 rounded-full bg-cyan-400 mt-1.5 shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold text-slate-100 truncate">
                    {String(au.payload?.action || '').replace(/_/g, ' ')}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {au.payload?.actorName || 'System'} · {new Date(tsToIso(au.createdAt)).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            ))}
            {(!summary?.recentAudits?.length && !summary?.pendingAlertItems?.length) && (
              <p className="text-xs text-slate-400 py-8 text-center">No activity or alerts recorded yet.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
