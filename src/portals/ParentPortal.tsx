import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  Award,
  Bell,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CheckCheck,
  Download,
  FileText,
  GraduationCap,
  Home,
  IndianRupee,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Sun,
  Users,
  X,
} from 'lucide-react';
import {
  listPlatformNotifications,
  listSchoolSubcollection,
  markNotificationRead,
  tsToIso,
} from '../lib/erpDb';
import { generateFeeReceiptPdf, generateReportCardPdf } from '../lib/exports';
import { PlatformNotification, PortalSession, SchoolEntityDoc } from '../lib/types';
import {
  DataTable,
  FeedbackToast,
  formatMoney,
  StatusBadge,
} from '../components/UiPrimitives';
import { usePlatformTheme } from '../lib/useTheme';
import { CalendarView } from './school-admin/OperationsViews';

const PARENT_TABS = [
  { id: 'children', label: 'My Children', icon: Home },
  { id: 'timetable', label: 'Class Timetable', icon: CalendarClock },
  { id: 'attendance', label: 'Child Attendance', icon: CalendarCheck },
  { id: 'fees', label: 'Child Fees & Receipts', icon: IndianRupee },
  { id: 'results', label: 'Child Results & Report Cards', icon: Award },
  { id: 'homework', label: 'Homework & Study Tasks', icon: BookOpen },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'calendar', label: 'School Calendar', icon: CalendarDays },
];

export function ParentPortal({
  authUser,
  session,
  availableSessions,
  onSelectSession,
  onSwitchPortal,
  onLogout,
}: {
  authUser: User;
  session: PortalSession;
  availableSessions: PortalSession[];
  onSelectSession: (next: PortalSession) => void;
  onSwitchPortal: () => void;
  onLogout: () => void;
}) {
  const { theme, toggleTheme } = usePlatformTheme();
  const [activeTab, setActiveTab] = useState('children');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const [children, setChildren] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [selectedChildId, setSelectedChildId] = useState('');
  const [attendance, setAttendance] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [fees, setFees] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [receipts, setReceipts] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [exams, setExams] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [results, setResults] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [homework, setHomework] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [timetable, setTimetable] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [notifications, setNotifications] = useState<PlatformNotification[]>([]);

  function notify(msg: string, type: 'success' | 'error' = 'success') {
    setToast({ msg, type });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4500);
  }

  async function loadAll() {
    setLoading(true);
    try {
      const [stu, att, feeDocs, recDocs, exDocs, resDocs, hwDocs, ttDocs, notifs] = await Promise.all([
        listSchoolSubcollection(session.schoolId, 'students', authUser),
        listSchoolSubcollection(session.schoolId, 'attendance', authUser),
        listSchoolSubcollection(session.schoolId, 'fees', authUser),
        listSchoolSubcollection(session.schoolId, 'fee_receipts', authUser),
        listSchoolSubcollection(session.schoolId, 'exams', authUser),
        listSchoolSubcollection(session.schoolId, 'exam_results', authUser),
        listSchoolSubcollection(session.schoolId, 'homework', authUser),
        listSchoolSubcollection(session.schoolId, 'timetable', authUser).catch(() => []),
        listPlatformNotifications(authUser, session.schoolId),
      ]);

      const parentEmail = session.memberEmail.toLowerCase();
      const linked = stu.filter(
        (s) =>
          session.linkedStudentIds.includes(s.id) ||
          String(s.payload?.guardianEmail || '').toLowerCase() === parentEmail,
      );

      setChildren(linked);
      if (linked.length && !linked.some((c) => c.id === selectedChildId)) {
        setSelectedChildId(linked[0].id);
      }

      const linkedIds = new Set(linked.map((c) => c.id));
      const linkedClassIds = new Set(linked.map((c) => c.payload?.classId).filter(Boolean));
      setAttendance(att.filter((a) => linkedIds.has(a.payload?.studentId)));
      setFees(feeDocs.filter((f) => linkedIds.has(f.payload?.studentId)));
      setReceipts(recDocs.filter((r) => linkedIds.has(r.payload?.studentId)));
      setExams(exDocs);
      setResults(resDocs.filter((r) => linkedIds.has(r.payload?.studentId)));
      setHomework(
        hwDocs.filter((h) => !h.payload?.classId || linkedClassIds.has(h.payload.classId)),
      );
      setTimetable(ttDocs);
      setNotifications(
        notifs.filter(
          (n) =>
            !n.userEmail ||
            n.userEmail.toLowerCase() === parentEmail ||
            n.category === 'ANNOUNCEMENT' ||
            n.category === 'HOLIDAY' ||
            n.category === 'EXAM_ALERT',
        ),
      );
    } catch (err: any) {
      notify(err?.message || 'Unable to load parent portal data.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [session.schoolId, session.memberId]);

  const activeChild = useMemo(
    () => children.find((c) => c.id === selectedChildId) || children[0] || null,
    [children, selectedChildId],
  );

  const childAttendance = useMemo(
    () => (activeChild ? attendance.filter((a) => a.payload?.studentId === activeChild.id) : []),
    [attendance, activeChild],
  );
  const childFees = useMemo(
    () => (activeChild ? fees.filter((f) => f.payload?.studentId === activeChild.id) : []),
    [fees, activeChild],
  );
  const childReceipts = useMemo(
    () => (activeChild ? receipts.filter((r) => r.payload?.studentId === activeChild.id) : []),
    [receipts, activeChild],
  );
  const childResults = useMemo(
    () => (activeChild ? results.filter((r) => r.payload?.studentId === activeChild.id) : []),
    [results, activeChild],
  );
  const childHomework = useMemo(
    () =>
      activeChild
        ? homework.filter(
            (h) =>
              !h.payload?.classId ||
              h.payload?.classId === activeChild.payload?.classId ||
              h.payload?.className === activeChild.payload?.className,
          )
        : [],
    [homework, activeChild],
  );
  const childTimetable = useMemo(
    () =>
      activeChild
        ? timetable.filter(
            (t) =>
              !t.payload?.classId ||
              t.payload?.classId === activeChild.payload?.classId ||
              t.payload?.className === activeChild.payload?.className,
          )
        : [],
    [timetable, activeChild],
  );

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  const sidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-4 py-4 border-b border-[#1c3869] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 via-sky-500 to-violet-600 flex items-center justify-center shadow-[0_0_18px_rgba(34,211,238,0.4)] shrink-0">
            <Users className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-white truncate">{session.name}</p>
            <p className="text-[10px] text-cyan-300 font-semibold truncate">Parent · {session.schoolName}</p>
          </div>
        </div>
        <button type="button" onClick={() => setDrawerOpen(false)} className="lg:hidden p-1.5 text-slate-300" aria-label="Close menu">
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
        {PARENT_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setDrawerOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all text-left min-h-[40px] ${
                active
                  ? 'bg-gradient-to-r from-[#0ea5e9] via-[#3b82f6] to-[#7c3aed] text-white shadow-[0_6px_22px_rgba(59,130,246,0.45)]'
                  : 'text-slate-300 hover:text-white hover:bg-[#102652]/80'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-cyan-400/80'}`} />
                <span className="truncate">{tab.label}</span>
              </span>
              {tab.id === 'notifications' && unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-500 text-white font-bold">
                  {unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#1c3869] flex items-center gap-2">
        <button type="button" onClick={onSwitchPortal} className="flex-1 erp-btn-secondary !py-2 text-xs">
          <ArrowLeftRight className="w-3.5 h-3.5" /> Portals
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="px-3 py-2 rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-200 text-xs font-semibold"
          aria-label="Sign out"
        >
          <LogOut className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );

  const presentCount = childAttendance.filter((a) => ['present', 'late'].includes(String(a.payload?.status || '').toLowerCase())).length;
  const attRate = childAttendance.length ? Math.round((presentCount / childAttendance.length) * 100) : 0;
  const feeBalance = childFees.reduce((s, f) => s + Math.max(0, Number(f.payload?.netAmount ?? f.payload?.amount ?? 0) - Number(f.payload?.paidAmount || 0)), 0);

  return (
    <div className={`min-h-screen flex bg-[radial-gradient(ellipse_at_top,#102a63_0%,#061029_45%,#040917_90%)] text-slate-100 ${theme === 'light' ? 'erp-theme-scope' : ''}`}>
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-[#1a3464] bg-[#06112b]/90 backdrop-blur-xl sticky top-0 h-screen">
        {sidebarContent()}
      </aside>

      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
              onClick={() => setDrawerOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 340, damping: 32 }}
              className="relative z-10 w-72 max-w-[85vw] h-full bg-[#071432] border-r border-[#23487f] shadow-2xl"
            >
              {sidebarContent()}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-[#1c396b] bg-[#071432]/85 backdrop-blur-xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-[#264b80] bg-[#0a1a3d] text-slate-200 min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-cyan-400 font-bold">Parent / Guardian Portal</p>
              <h1 className="text-sm sm:text-base font-bold text-white">
                {PARENT_TABS.find((t) => t.id === activeTab)?.label || 'My Children'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {children.length > 0 && (
              <select
                value={activeChild?.id || ''}
                onChange={(e) => setSelectedChildId(e.target.value)}
                className="h-10 rounded-xl border border-[#264b80] bg-[#091839] px-3 text-xs text-white"
                aria-label="Select linked child"
              >
                {children.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.payload?.name} ({c.payload?.className || 'Class'})
                  </option>
                ))}
              </select>
            )}

            {availableSessions.length > 1 && (
              <select
                value={`${session.schoolId}::${session.memberId}`}
                onChange={(e) => {
                  const found = availableSessions.find((s) => `${s.schoolId}::${s.memberId}` === e.target.value);
                  if (found) onSelectSession(found);
                }}
                className="hidden md:block h-10 rounded-xl border border-[#264b80] bg-[#091839] px-3 text-xs text-white"
              >
                {availableSessions.map((s) => (
                  <option key={`${s.schoolId}::${s.memberId}`} value={`${s.schoolId}::${s.memberId}`}>
                    {s.schoolName}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2.5 rounded-xl border border-[#264b80] bg-[#0a1b3f] text-slate-300 hover:text-cyan-300"
              title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} theme`}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={loadAll}
              className="p-2.5 rounded-xl border border-[#264b80] bg-[#0a1b3f] text-slate-300 hover:text-cyan-300"
              aria-label="Refresh parent portal"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-cyan-400' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              className="relative p-2.5 rounded-xl border border-[#264b80] bg-[#0a1b3f] text-slate-200"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-5 overflow-x-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-5"
            >
          {children.length === 0 && activeTab !== 'notifications' && activeTab !== 'calendar' ? (
            <div className="erp-glass rounded-2xl p-8 text-center space-y-2">
              <GraduationCap className="w-10 h-10 text-cyan-400 mx-auto" />
              <h2 className="text-base font-bold text-white">No Linked Students Yet</h2>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Students whose guardian email matches <b className="text-cyan-300">{session.memberEmail}</b> appear here automatically. Ask your School Admin to verify the guardian email on the student record.
              </p>
            </div>
          ) : (
            <>
              {activeTab === 'children' && activeChild && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {children.map((c) => {
                      const cAtt = attendance.filter((a) => a.payload?.studentId === c.id);
                      const cPres = cAtt.filter((a) => ['present', 'late'].includes(String(a.payload?.status || '').toLowerCase())).length;
                      const cFees = fees.filter((f) => f.payload?.studentId === c.id);
                      const cBal = cFees.reduce((s, f) => s + Math.max(0, Number(f.payload?.netAmount ?? f.payload?.amount ?? 0) - Number(f.payload?.paidAmount || 0)), 0);
                      const isSel = c.id === activeChild.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedChildId(c.id)}
                          className={`text-left rounded-2xl p-5 transition-all ${
                            isSel ? 'erp-glass-cyan ring-1 ring-cyan-400/60' : 'erp-glass hover:border-cyan-500/40'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-base font-bold text-white">{c.payload?.name}</p>
                              <p className="text-xs text-cyan-300">
                                {c.payload?.className || 'Class'} {c.payload?.section ? `(${c.payload.section})` : ''} · Roll {c.payload?.rollNo || '—'}
                              </p>
                            </div>
                            <StatusBadge status={c.status || 'ACTIVE'} />
                          </div>
                          <div className="grid grid-cols-2 gap-3 mt-4 text-xs">
                            <div className="rounded-xl bg-[#07132c] border border-[#1d3a6b] p-2.5">
                              <p className="text-slate-400">Attendance</p>
                              <p className="text-sm font-bold text-emerald-300 mt-0.5 tabular-nums">
                                {cAtt.length ? `${Math.round((cPres / cAtt.length) * 100)}%` : 'No logs'}
                              </p>
                            </div>
                            <div className="rounded-xl bg-[#07132c] border border-[#1d3a6b] p-2.5">
                              <p className="text-slate-400">Fee Balance</p>
                              <p className="text-sm font-bold text-amber-300 mt-0.5 tabular-nums">{formatMoney(cBal)}</p>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="erp-glass rounded-2xl p-4">
                      <p className="text-xs text-slate-400">Selected Student</p>
                      <p className="text-lg font-bold text-white mt-1">{activeChild.payload?.name}</p>
                      <p className="text-xs text-cyan-300">Admission: {activeChild.payload?.admissionNo || activeChild.id}</p>
                    </div>
                    <div className="erp-glass rounded-2xl p-4">
                      <p className="text-xs text-slate-400">Attendance Rate</p>
                      <p className="text-lg font-bold text-emerald-300 mt-1 tabular-nums">{attRate}% ({presentCount}/{childAttendance.length})</p>
                    </div>
                    <div className="erp-glass rounded-2xl p-4">
                      <p className="text-xs text-slate-400">Pending Fee Balance</p>
                      <p className="text-lg font-bold text-amber-300 mt-1 tabular-nums">{formatMoney(feeBalance)}</p>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'timetable' && (
                <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3">
                  <h3 className="text-base font-bold text-white">Weekly Class Timetable — {activeChild?.payload?.className || 'Class'}</h3>
                  <DataTable
                    data={childTimetable}
                    rowKey={(r) => r.id}
                    columns={[
                      { key: 'day', header: 'Day', render: (r) => <b>{r.payload?.dayOfWeek}</b> },
                      {
                        key: 'slot',
                        header: 'Time / Period',
                        render: (r) => (
                          <span className="font-mono text-cyan-300">
                            {r.payload?.timeSlot || (r.payload?.startTime ? `${r.payload.startTime} – ${r.payload.endTime || ''}` : 'Period')}
                          </span>
                        ),
                      },
                      { key: 'sub', header: 'Subject', render: (r) => r.payload?.subjectName },
                      { key: 'teacher', header: 'Teacher', render: (r) => r.payload?.teacherName || 'Assigned Faculty' },
                    ]}
                    emptyTitle="No timetable published yet"
                    emptyDescription="Class periods appear here once configured in Academics."
                  />
                </div>
              )}

              {activeTab === 'attendance' && (
                <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h3 className="text-base font-bold text-white">Attendance History — {activeChild?.payload?.name}</h3>
                    <span className="text-xs text-emerald-300 font-semibold">{attRate}% overall attendance</span>
                  </div>
                  <DataTable
                    data={childAttendance}
                    rowKey={(r) => r.id}
                    columns={[
                      { key: 'date', header: 'Date', sortValue: (r) => r.payload?.date || '', render: (r) => <b>{r.payload?.date}</b> },
                      { key: 'cls', header: 'Class', render: (r) => r.payload?.className || activeChild?.payload?.className || '—' },
                      { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.payload?.status || r.status || 'PRESENT'} /> },
                      { key: 'rem', header: 'Remarks', render: (r) => r.payload?.remarks || '—' },
                    ]}
                  />
                </div>
              )}

              {activeTab === 'fees' && (
                <div className="space-y-5">
                  <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3">
                    <h3 className="text-base font-bold text-white">Fee Demands — {activeChild?.payload?.name}</h3>
                    <DataTable
                      data={childFees}
                      rowKey={(r) => r.id}
                      columns={[
                        { key: 'title', header: 'Fee Head', render: (r) => <b>{r.payload?.title}</b> },
                        { key: 'due', header: 'Due Date', render: (r) => r.payload?.dueDate || '—' },
                        { key: 'net', header: 'Payable', render: (r) => <span className="tabular-nums">{formatMoney(r.payload?.netAmount ?? r.payload?.amount ?? 0)}</span> },
                        { key: 'paid', header: 'Paid', render: (r) => <span className="tabular-nums text-emerald-300">{formatMoney(r.payload?.paidAmount || 0)}</span> },
                        { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status || 'PENDING'} /> },
                      ]}
                    />
                  </div>

                  <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3">
                    <h3 className="text-base font-bold text-white">Official Payment Receipts</h3>
                    <DataTable
                      data={childReceipts}
                      rowKey={(r) => r.id}
                      columns={[
                        { key: 'no', header: 'Receipt #', render: (r) => <span className="font-mono text-cyan-300">{r.payload?.receiptNumber}</span> },
                        { key: 'fee', header: 'Fee', render: (r) => r.payload?.feeTitle },
                        { key: 'amt', header: 'Amount Paid', render: (r) => <span className="tabular-nums text-emerald-300">{formatMoney(r.payload?.amountPaid)}</span> },
                        { key: 'date', header: 'Date', render: (r) => r.payload?.paymentDate },
                        {
                          key: 'pdf',
                          header: 'Download',
                          render: (r) => (
                            <button
                              type="button"
                              onClick={() =>
                                generateFeeReceiptPdf({
                                  schoolName: session.schoolName,
                                  receiptNumber: r.payload?.receiptNumber,
                                  studentName: r.payload?.studentName || activeChild?.payload?.name,
                                  admissionNo: r.payload?.admissionNo || activeChild?.payload?.admissionNo,
                                  className: r.payload?.className || activeChild?.payload?.className,
                                  feeTitle: r.payload?.feeTitle,
                                  paymentDate: r.payload?.paymentDate,
                                  paymentMode: r.payload?.paymentMode,
                                  utrOrRef: r.payload?.utrOrRef,
                                  totalAmount: Number(r.payload?.totalAmount || r.payload?.amountPaid || 0),
                                  paidNow: Number(r.payload?.amountPaid || 0),
                                  balanceRemaining: Number(r.payload?.balanceRemaining || 0),
                                  collectedBy: r.payload?.collectedBy,
                                })
                              }
                              className="erp-btn-secondary text-xs !py-1 !px-2.5"
                            >
                              <Download className="w-3.5 h-3.5" /> Receipt PDF
                            </button>
                          ),
                        },
                      ]}
                    />
                  </div>
                </div>
              )}

              {activeTab === 'results' && (
                <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-base font-bold text-white">Academic Results — {activeChild?.payload?.name}</h3>
                    <div className="flex flex-wrap gap-2">
                      {exams.map((ex) => {
                        const exRes = childResults.filter((r) => r.payload?.examId === ex.id);
                        if (!exRes.length || !activeChild) return null;
                        return (
                          <button
                            key={ex.id}
                            type="button"
                            onClick={() =>
                              generateReportCardPdf({
                                schoolName: session.schoolName,
                                studentName: activeChild.payload?.name,
                                admissionNo: activeChild.payload?.admissionNo,
                                className: activeChild.payload?.className,
                                examName: ex.payload?.name,
                                results: exRes.map((r) => r.payload),
                              })
                            }
                            className="erp-btn-primary text-xs"
                          >
                            <FileText className="w-3.5 h-3.5" /> Report Card ({ex.payload?.name})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <DataTable
                    data={childResults}
                    rowKey={(r) => r.id}
                    columns={[
                      { key: 'exam', header: 'Exam', render: (r) => <b>{r.payload?.examName || 'Exam'}</b> },
                      { key: 'sub', header: 'Subject', render: (r) => r.payload?.subjectName },
                      { key: 'marks', header: 'Marks', render: (r) => <span className="tabular-nums">{r.payload?.marksObtained} / {r.payload?.maxMarks}</span> },
                      { key: 'grade', header: 'Grade', render: (r) => <StatusBadge status={r.payload?.grade || 'A'} /> },
                      { key: 'rem', header: 'Remarks', render: (r) => r.payload?.remarks || '—' },
                    ]}
                  />
                </div>
              )}

              {activeTab === 'homework' && (
                <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3">
                  <h3 className="text-base font-bold text-white">Homework & Assignments — {activeChild?.payload?.className || 'Class'}</h3>
                  <DataTable
                    data={childHomework}
                    rowKey={(r) => r.id}
                    columns={[
                      { key: 'title', header: 'Title', render: (r) => <b>{r.payload?.title}</b> },
                      { key: 'sub', header: 'Subject', render: (r) => r.payload?.subjectName || 'General' },
                      { key: 'due', header: 'Due Date', render: (r) => r.payload?.dueDate || '—' },
                      { key: 'desc', header: 'Instructions', render: (r) => r.payload?.description || '—' },
                    ]}
                  />
                </div>
              )}
            </>
          )}

          {activeTab === 'notifications' && (
            <div className="erp-glass rounded-2xl p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-white">Parent Notifications & School Alerts</h3>
                <p className="text-xs text-slate-400">{unreadCount} unread notification(s)</p>
              </div>
              {notifications.length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center">No notifications or alerts yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        n.readAt ? 'border-[#1d3a6b] bg-[#08142e]/60' : 'border-cyan-500/45 bg-[#0c214d]/85'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-white">{n.title}</span>
                          <StatusBadge status={n.category} />
                          <StatusBadge status={n.readAt ? 'READ' : 'UNREAD'} />
                        </div>
                        <p className="text-xs text-slate-300">{n.body}</p>
                        <p className="text-[11px] text-slate-400">{new Date(tsToIso(n.createdAt)).toLocaleString('en-IN')}</p>
                      </div>
                      {!n.readAt && (
                        <button
                          type="button"
                          onClick={async () => {
                            await markNotificationRead(n.id);
                            setNotifications(await listPlatformNotifications(authUser, session.schoolId));
                            notify('Notification marked as read.');
                          }}
                          className="erp-btn-secondary text-xs shrink-0"
                        >
                          <CheckCheck className="w-3.5 h-3.5" /> Mark Read
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'calendar' && <CalendarView session={session} authUser={authUser} notify={notify} readOnly />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {toast && <FeedbackToast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
}
