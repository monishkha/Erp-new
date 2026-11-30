import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  BedDouble,
  Bell,
  BookOpen,
  Building2,
  Bus,
  CalendarCheck,
  CalendarDays,
  CheckCheck,
  Clock,
  ClipboardList,
  Download,
  FileText,
  GraduationCap,
  Home,
  IndianRupee,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Package,
  Paperclip,
  RefreshCw,
  Scale,
  Send,
  ShieldCheck,
  Sun,
  UserCheck,
  UserPlus,
  UserRound,
  Users,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import {
  createSchoolRecord,
  getSchoolModuleConfig,
  listPlatformNotifications,
  listSchoolSubcollection,
  markNotificationRead,
  tsToIso,
  updateSchoolRecord,
} from '../lib/erpDb';
import { generatePayslipPdf } from '../lib/exports';
import {
  AttachmentItem,
  hasModulePermission,
  OPTIONAL_PORTAL_MODULES,
  PlatformNotification,
  PortalSession,
  SchoolEntityDoc,
  SchoolRecord,
} from '../lib/types';
import {
  AttachmentGalleryModal,
  DataTable,
  FeedbackToast,
  formatMoney,
  StatusBadge,
} from '../components/UiPrimitives';
import { usePlatformTheme } from '../lib/useTheme';
import { AttendanceView } from './school-admin/AttendanceView';
import { AcademicsView, AdmissionsView, StudentsView } from './school-admin/AcademicsViews';
import { LeaveHrView, StaffView } from './school-admin/StaffHrViews';
import {
  ExpensesFundsView,
  FeesView,
  PayrollView,
  ReconciliationView,
} from './school-admin/FinanceViews';
import {
  CalendarView,
  DocumentsView,
  HostelView,
  InventoryVendorsView,
  LibraryView,
  MessView,
  ReportsAuditView,
  TransportView,
} from './school-admin/OperationsViews';
import { RoleDashboardView, StaffDashboardData } from './staff/RoleDashboardView';

interface StaffNavItem {
  id: string;
  label: string;
  group: 'PERSONAL' | 'TEACHING & CLASS' | 'OPERATIONS & DEPT';
  icon: React.ComponentType<{ className?: string }>;
  visible: boolean;
}

const EMPTY_DASH_DATA: StaffDashboardData = {
  students: [],
  admissions: [],
  classes: [],
  timetable: [],
  homework: [],
  exams: [],
  examResults: [],
  studentAttendance: [],
  fees: [],
  feeReceipts: [],
  feeRefunds: [],
  salaryRuns: [],
  ledger: [],
  fundRequests: [],
  fundExpenses: [],
  allLeaves: [],
  allOvertime: [],
  allStaff: [],
  staffAttendance: [],
  substitutions: [],
  drivers: [],
  fundDisbursements: [],
  restrictedClassIds: undefined,
  departments: [],
  buses: [],
  routes: [],
  transportAssignments: [],
  transportMaintenance: [],
  hostelRooms: [],
  hostelAllocations: [],
  hostelComplaints: [],
  messPurchases: [],
  libraryBooks: [],
  libraryLoans: [],
  inventoryItems: [],
};

export function StaffPortal({
  authUser,
  session,
  school,
  availableSessions,
  onSelectSession,
  onSwitchPortal,
  onLogout,
}: {
  authUser: User;
  session: PortalSession;
  school?: SchoolRecord;
  availableSessions: PortalSession[];
  onSelectSession: (next: PortalSession) => void;
  onSwitchPortal: () => void;
  onLogout: () => void;
}) {
  const [enabledModules, setEnabledModules] = useState<string[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    getSchoolModuleConfig(school || { id: session.schoolId }, authUser)
      .then((cfg) => {
        if (!cancelled) setEnabledModules(cfg.enabledModules);
      })
      .catch(() => {
        if (!cancelled) setEnabledModules(null);
      });
    return () => {
      cancelled = true;
    };
  }, [session.schoolId, school?.planName]);

  const isOptionalModuleEnabled = (modKey: string) =>
    !enabledModules || !OPTIONAL_PORTAL_MODULES.some((m) => m.key === modKey) || enabledModules.includes(modKey);

  const canAttendance = hasModulePermission(session, 'attendance', 'view');
  const canAcademics = hasModulePermission(session, 'academics', 'view');
  const canExams = hasModulePermission(session, 'exams', 'view') && isOptionalModuleEnabled('exams');
  const canStudents = hasModulePermission(session, 'students', 'view');
  const canAdmissions = hasModulePermission(session, 'admissions', 'view') && isOptionalModuleEnabled('admissions');
  const canStaff = hasModulePermission(session, 'staff', 'view') && session.roleKey !== 'teacher';
  const canDept = hasModulePermission(session, 'departments', 'view');
  const canLeaveHr = hasModulePermission(session, 'leave_hr', 'approve') || hasModulePermission(session, 'leave_hr', 'view');
  const canFunds = hasModulePermission(session, 'expenses', 'view');
  const canFees = hasModulePermission(session, 'fees', 'view');
  const canPayroll = hasModulePermission(session, 'payroll', 'view') && isOptionalModuleEnabled('payroll');
  const canReconciliation = hasModulePermission(session, 'reconciliation', 'view');
  const canTransport = hasModulePermission(session, 'transport', 'view') && isOptionalModuleEnabled('transport');
  const canHostel = hasModulePermission(session, 'hostel', 'view') && isOptionalModuleEnabled('hostel');
  const canLibrary = hasModulePermission(session, 'library', 'view') && isOptionalModuleEnabled('library');
  const canInventory = hasModulePermission(session, 'inventory', 'view') && isOptionalModuleEnabled('inventory');
  const canAudit = hasModulePermission(session, 'audit', 'view');

  const isOpsSpecialized = ['transport_incharge', 'hostel_incharge', 'librarian', 'inventory_manager'].includes(session.roleKey);

  const navItems: StaffNavItem[] = useMemo(
    () =>
      [
        { id: 'workspace', label: 'Role Dashboard', group: 'PERSONAL' as const, icon: Home, visible: true },
        { id: 'profile', label: 'My Profile', group: 'PERSONAL' as const, icon: UserRound, visible: true },
        { id: 'salary', label: 'My Salary', group: 'PERSONAL' as const, icon: Wallet, visible: true },
        { id: 'my_attendance', label: 'My Attendance', group: 'PERSONAL' as const, icon: CalendarCheck, visible: true },
        { id: 'leave', label: 'My Leave', group: 'PERSONAL' as const, icon: CalendarDays, visible: true },
        { id: 'overtime', label: 'My Overtime', group: 'PERSONAL' as const, icon: Clock, visible: true },
        { id: 'requests', label: 'Requests', group: 'PERSONAL' as const, icon: Send, visible: true },
        { id: 'notifications', label: 'Notifications', group: 'PERSONAL' as const, icon: Bell, visible: true },
        { id: 'documents', label: 'My Documents', group: 'PERSONAL' as const, icon: FileText, visible: true },
        { id: 'calendar', label: 'School Calendar', group: 'PERSONAL' as const, icon: CalendarDays, visible: true },

        {
          id: 'students_desk',
          label: session.roleKey === 'teacher' ? 'My Class Students' : 'Students Directory',
          group: 'TEACHING & CLASS' as const,
          icon: Users,
          visible: canStudents && (!isOpsSpecialized || hasModulePermission(session, 'students', 'create')),
        },
        { id: 'admissions_desk', label: 'Admissions', group: 'TEACHING & CLASS' as const, icon: UserPlus, visible: canAdmissions },
        { id: 'my_class', label: 'Class Attendance', group: 'TEACHING & CLASS' as const, icon: UserCheck, visible: canAttendance },
        { id: 'timetable', label: 'Classes & Timetable', group: 'TEACHING & CLASS' as const, icon: GraduationCap, visible: canAcademics },
        { id: 'homework', label: 'Homework', group: 'TEACHING & CLASS' as const, icon: BookOpen, visible: canExams },
        { id: 'marks', label: 'Exams & Marks Entry', group: 'TEACHING & CLASS' as const, icon: ClipboardList, visible: canExams },

        { id: 'staff_directory', label: 'Staff & Teachers', group: 'OPERATIONS & DEPT' as const, icon: UserPlus, visible: canStaff },
        { id: 'dept_team', label: 'Department Team', group: 'OPERATIONS & DEPT' as const, icon: Building2, visible: canDept },
        { id: 'leave_approvals', label: 'HR, Attendance & Subs', group: 'OPERATIONS & DEPT' as const, icon: CalendarCheck, visible: canLeaveHr && session.roleKey !== 'teacher' },
        { id: 'dept_funds', label: hasModulePermission(session, 'expenses', 'approve') ? 'Fund Approvals & Spend' : 'Department Fund Requests', group: 'OPERATIONS & DEPT' as const, icon: IndianRupee, visible: canFunds },
        { id: 'fees_desk', label: 'Fee Collection Desk', group: 'OPERATIONS & DEPT' as const, icon: IndianRupee, visible: canFees },
        { id: 'payroll_desk', label: 'Payroll Desk', group: 'OPERATIONS & DEPT' as const, icon: Wallet, visible: canPayroll },
        { id: 'reconciliation_desk', label: 'Reconciliation', group: 'OPERATIONS & DEPT' as const, icon: Scale, visible: canReconciliation },
        { id: 'transport_desk', label: 'Transport & Fleet', group: 'OPERATIONS & DEPT' as const, icon: Bus, visible: canTransport },
        { id: 'hostel_desk', label: 'Hostel Operations', group: 'OPERATIONS & DEPT' as const, icon: BedDouble, visible: canHostel },
        { id: 'mess_desk', label: 'Mess & Canteen', group: 'OPERATIONS & DEPT' as const, icon: Utensils, visible: canHostel },
        { id: 'library_desk', label: 'Library Circulation', group: 'OPERATIONS & DEPT' as const, icon: BookOpen, visible: canLibrary },
        { id: 'inventory_desk', label: 'Inventory & Vendors', group: 'OPERATIONS & DEPT' as const, icon: Package, visible: canInventory },
        { id: 'audit_desk', label: 'Reports & Audit', group: 'OPERATIONS & DEPT' as const, icon: LayoutGrid, visible: canAudit },
      ].filter((item) => item.visible),
    [
      canStudents,
      canAdmissions,
      canAttendance,
      canAcademics,
      canExams,
      canStaff,
      canDept,
      canLeaveHr,
      canFunds,
      canFees,
      canPayroll,
      canReconciliation,
      canTransport,
      canHostel,
      canLibrary,
      canInventory,
      canAudit,
      session.roleKey,
      isOpsSpecialized,
      enabledModules,
    ],
  );

  const [activeTab, setActiveTab] = useState('workspace');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [profileGalleryOpen, setProfileGalleryOpen] = useState(false);

  const [staffProfile, setStaffProfile] = useState<SchoolEntityDoc<any> | null>(null);
  const [allStaff, setAllStaff] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [payrollItems, setPayrollItems] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [myAttendance, setMyAttendance] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [myLeaves, setMyLeaves] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [myOvertime, setMyOvertime] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [myRequests, setMyRequests] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [notifications, setNotifications] = useState<PlatformNotification[]>([]);
  const [dashData, setDashData] = useState<StaffDashboardData>(EMPTY_DASH_DATA);

  const [leaveForm, setLeaveForm] = useState({
    leaveType: 'Casual Leave',
    fromDate: new Date().toISOString().slice(0, 10),
    toDate: new Date().toISOString().slice(0, 10),
    reason: '',
  });
  const [otForm, setOtForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    hours: '2',
    hourlyRate: '300',
    reason: '',
  });
  const [reqForm, setReqForm] = useState({
    category: 'Supply / Equipment',
    title: '',
    amount: '0',
    notes: '',
  });
  const [phoneEdit, setPhoneEdit] = useState('');
  const [busy, setBusy] = useState(false);

  function notify(msg: string, type: 'success' | 'error' = 'success') {
    setToast({ msg, type });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4500);
  }

  function matchesSelf(record: SchoolEntityDoc<any>, profileId?: string | null): boolean {
    const email = session.memberEmail.toLowerCase();
    const p = record.payload || {};
    return (
      String(record.userEmail || '').toLowerCase() === email ||
      String(p.staffEmail || p.email || '').toLowerCase() === email ||
      (Boolean(profileId) && p.staffId === profileId) ||
      p.staffName === session.name
    );
  }

  async function safeList(sub: string) {
    try {
      return await listSchoolSubcollection(session.schoolId, sub, authUser);
    } catch {
      return [];
    }
  }

  async function loadAll() {
    setLoading(true);
    try {
      const [
        sf,
        pay,
        att,
        lvs,
        ot,
        reqs,
        substitutions,
        drivers,
        fundDisbursements,
        notifs,
        students,
        admissions,
        classes,
        timetable,
        homework,
        exams,
        examResults,
        studentAttendance,
        fees,
        feeReceipts,
        feeRefunds,
        salaryRuns,
        ledger,
        fundRequests,
        fundExpenses,
        departments,
        buses,
        routes,
        transportAssignments,
        transportMaintenance,
        hostelRooms,
        hostelAllocations,
        hostelComplaints,
        messPurchases,
        libraryBooks,
        libraryLoans,
        inventoryItems,
      ] = await Promise.all([
        safeList('staff'),
        safeList('payroll_items'),
        safeList('staff_attendance'),
        safeList('leave_requests'),
        safeList('overtime_entries'),
        safeList('approvals'),
        safeList('substitutions'),
        safeList('drivers'),
        safeList('fund_disbursements'),
        listPlatformNotifications(authUser, session.schoolId).catch(() => []),
        safeList('students'),
        safeList('admissions'),
        safeList('classes'),
        safeList('timetable'),
        safeList('homework'),
        safeList('exams'),
        safeList('exam_results'),
        safeList('attendance'),
        safeList('fees'),
        safeList('fee_receipts'),
        safeList('fee_refunds'),
        safeList('salary_runs'),
        safeList('ledger_entries'),
        safeList('fund_requests'),
        safeList('fund_expenses'),
        safeList('departments'),
        safeList('buses'),
        safeList('transport_routes'),
        safeList('transport_assignments'),
        safeList('transport_maintenance'),
        safeList('hostel_rooms'),
        safeList('hostel_allocations'),
        safeList('hostel_complaints'),
        safeList('mess_purchases'),
        safeList('library_books'),
        safeList('library_loans'),
        safeList('inventory_items'),
      ]);

      setAllStaff(sf);
      const me =
        sf.find(
          (s) =>
            String(s.payload?.email || s.userEmail || '').toLowerCase() === session.memberEmail.toLowerCase() ||
            s.payload?.memberId === session.memberId,
        ) || null;
      setStaffProfile(me);
      setPhoneEdit(me?.payload?.phone || '');
      const pid = me?.id || null;

      // Compute teacher's assigned & substitute classes so student/attendance views stay strictly scoped
      let restrictedClassIds: string[] | undefined;
      if (session.roleKey === 'teacher') {
        const todayIso = new Date().toISOString().slice(0, 10);
        const classSet = new Set<string>([
          ...(session.assignedClassIds || []),
          ...(Array.isArray(me?.payload?.assignedClassIds) ? me.payload.assignedClassIds : []),
        ]);
        classes.forEach((c) => {
          if (
            (pid && c.payload?.classTeacherId === pid) ||
            (c.payload?.classTeacherName && c.payload.classTeacherName === session.name)
          ) {
            classSet.add(c.id);
          }
        });
        timetable.forEach((t) => {
          if (
            t.payload?.classId &&
            ((pid && t.payload?.teacherId === pid) || (t.payload?.teacherName && t.payload.teacherName === session.name))
          ) {
            classSet.add(t.payload.classId);
          }
        });
        substitutions.forEach((sub) => {
          const emailMatch =
            String(sub.payload?.substituteEmail || sub.payload?.substituteTeacherEmail || '').toLowerCase() ===
            session.memberEmail.toLowerCase();
          const idMatch = pid && sub.payload?.substituteTeacherId === pid;
          if (sub.payload?.date === todayIso && (idMatch || emailMatch) && sub.payload?.classId) {
            classSet.add(sub.payload.classId);
          }
        });
        restrictedClassIds = Array.from(classSet);
      }

      setPayrollItems(pay.filter((item) => matchesSelf(item, pid)));
      setMyAttendance(att.filter((item) => matchesSelf(item, pid)));
      setMyLeaves(lvs.filter((item) => matchesSelf(item, pid)));
      setMyOvertime(ot.filter((item) => matchesSelf(item, pid)));
      setMyRequests(
        reqs.filter(
          (item) =>
            String(item.userEmail || '').toLowerCase() === session.memberEmail.toLowerCase() ||
            item.payload?.requesterEmail === session.memberEmail,
        ),
      );
      setNotifications(notifs);
      setDashData({
        students,
        admissions,
        classes,
        timetable,
        homework,
        exams,
        examResults,
        studentAttendance,
        fees,
        feeReceipts,
        feeRefunds,
        salaryRuns,
        ledger,
        fundRequests,
        fundExpenses,
        allLeaves: lvs,
        allOvertime: ot,
        allStaff: sf,
        staffAttendance: att,
        substitutions,
        drivers,
        fundDisbursements,
        restrictedClassIds,
        departments,
        buses,
        routes,
        transportAssignments,
        transportMaintenance,
        hostelRooms,
        hostelAllocations,
        hostelComplaints,
        messPurchases,
        libraryBooks,
        libraryLoans,
        inventoryItems,
      });
    } catch (err: any) {
      notify(err?.message || 'Unable to load staff workspace.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [session.schoolId, session.memberId]);

  useEffect(() => {
    if (!navItems.some((n) => n.id === activeTab)) {
      setActiveTab('workspace');
    }
  }, [navItems, activeTab]);

  async function handleApplyLeave(e: React.FormEvent) {
    e.preventDefault();
    if (!leaveForm.fromDate || !leaveForm.toDate || leaveForm.toDate < leaveForm.fromDate) {
      notify('End date must be on or after the start date.', 'error');
      return;
    }
    const overlap = myLeaves.find(
      (l) =>
        (l.status === 'PENDING' || l.status === 'APPROVED') &&
        l.payload?.fromDate <= leaveForm.toDate &&
        l.payload?.toDate >= leaveForm.fromDate,
    );
    if (overlap) {
      notify(`Overlapping leave already exists (${overlap.payload?.fromDate} to ${overlap.payload?.toDate}).`, 'error');
      return;
    }
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'leave_requests',
        recordType: 'leave_request',
        status: 'PENDING',
        userEmail: session.memberEmail,
        payload: {
          staffId: staffProfile?.id || session.memberId,
          staffName: session.name,
          staffEmail: session.memberEmail,
          leaveType: leaveForm.leaveType,
          fromDate: leaveForm.fromDate,
          toDate: leaveForm.toDate,
          reason: leaveForm.reason.trim(),
        },
        authUser,
        auditAction: 'LEAVE_APPLIED',
        actorName: session.name,
      });
      setLeaveForm((f) => ({ ...f, reason: '' }));
      await loadAll();
      notify('Leave request submitted for HR approval.');
    } catch (err: any) {
      notify(err?.message || 'Unable to submit leave request.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleWithdrawLeave(leaveDoc: SchoolEntityDoc<any>) {
    setBusy(true);
    try {
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'leave_requests',
        docId: leaveDoc.id,
        status: 'WITHDRAWN',
        authUser,
        auditAction: 'LEAVE_WITHDRAWN',
        actorName: session.name,
      });
      await loadAll();
      notify('Pending leave request withdrawn.');
    } catch (err: any) {
      notify(err?.message || 'Unable to withdraw leave request.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitOvertime(e: React.FormEvent) {
    e.preventDefault();
    const hours = Number(otForm.hours || 0);
    const rate = Number(otForm.hourlyRate || 0);
    if (hours <= 0 || rate <= 0) {
      notify('Enter valid overtime hours and hourly rate.', 'error');
      return;
    }
    const amount = Math.round(hours * rate);
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'overtime_entries',
        recordType: 'overtime',
        status: 'PENDING',
        userEmail: session.memberEmail,
        payload: {
          staffId: staffProfile?.id || session.memberId,
          staffName: session.name,
          staffEmail: session.memberEmail,
          date: otForm.date,
          hours,
          hourlyRate: rate,
          amount,
          reason: otForm.reason.trim(),
        },
        authUser,
        auditAction: 'OVERTIME_SUBMITTED',
        actorName: session.name,
      });
      setOtForm((o) => ({ ...o, reason: '' }));
      await loadAll();
      notify(`Overtime claim (${hours}h · ${formatMoney(amount)}) submitted.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to submit overtime claim.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!reqForm.title.trim()) return;
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'approvals',
        recordType: 'staff_request',
        status: 'PENDING',
        userEmail: session.memberEmail,
        payload: {
          requesterName: session.name,
          requesterEmail: session.memberEmail,
          category: reqForm.category,
          title: reqForm.title.trim(),
          amount: Number(reqForm.amount || 0),
          notes: reqForm.notes.trim(),
        },
        authUser,
        auditAction: 'REQUEST_SUBMITTED',
        actorName: session.name,
      });
      setReqForm({ category: 'Supply / Equipment', title: '', amount: '0', notes: '' });
      await loadAll();
      notify('Request submitted to administration.');
    } catch (err: any) {
      notify(err?.message || 'Unable to submit request.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdatePhone(e: React.FormEvent) {
    e.preventDefault();
    if (!staffProfile) {
      notify('Staff record is managed by School Admin.', 'error');
      return;
    }
    if (!phoneEdit.trim()) {
      notify('Enter a valid contact phone number.', 'error');
      return;
    }
    setBusy(true);
    try {
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'staff',
        docId: staffProfile.id,
        payloadPatch: { phone: phoneEdit.trim() },
        authUser,
        auditAction: 'STAFF_PROFILE_UPDATED',
        actorName: session.name,
      });
      await loadAll();
      notify('Contact phone updated.');
    } catch (err: any) {
      notify(err?.message || 'Unable to update phone number.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const unreadCount = notifications.filter((n) => !n.readAt).length;
  const groups: Array<StaffNavItem['group']> = ['PERSONAL', 'TEACHING & CLASS', 'OPERATIONS & DEPT'];
  const myDeptIds = useMemo(
    () => Array.from(new Set([session.departmentId, ...(session.departmentIds || [])].filter(Boolean) as string[])),
    [session.departmentId, session.departmentIds],
  );
  const deptTeam = useMemo(() => {
    if (!myDeptIds.length) return allStaff;
    return allStaff.filter((s) => {
      const staffDepts = [
        s.payload?.departmentId,
        ...(Array.isArray(s.payload?.departmentIds) ? s.payload.departmentIds : []),
      ].filter(Boolean);
      return staffDepts.some((dId) => myDeptIds.includes(dId));
    });
  }, [allStaff, myDeptIds]);

  const sidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-4 py-4 border-b border-[#1c3869] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-600 flex items-center justify-center shadow-[0_0_18px_rgba(34,211,238,0.4)] shrink-0">
            <UserCheck className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-white truncate">{session.name}</p>
            <p className="text-[10px] text-cyan-300 font-semibold truncate">{session.roleName} · {session.schoolName}</p>
          </div>
        </div>
        <button type="button" onClick={() => setDrawerOpen(false)} className="lg:hidden p-1.5 text-slate-300" aria-label="Close drawer">
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {groups.map((grp) => {
          const items = navItems.filter((n) => n.group === grp);
          if (!items.length) return null;
          return (
            <div key={grp} className="space-y-1">
              <p className="px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">{grp}</p>
              {items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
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
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'notifications' && unreadCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-500 text-white font-bold">
                        {unreadCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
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

  const { theme, toggleTheme } = usePlatformTheme();
  const otCalculatedAmount = Math.round(Number(otForm.hours || 0) * Number(otForm.hourlyRate || 0));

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
        <header className="sticky top-0 z-30 border-b border-[#1c396b] bg-[#071432]/85 backdrop-blur-xl px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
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
              <p className="text-[10px] uppercase tracking-widest text-cyan-400 font-bold">
                {session.roleName} · {session.schoolName}
              </p>
              <h1 className="text-sm sm:text-base font-bold text-white">
                {navItems.find((n) => n.id === activeTab)?.label || 'Role Dashboard'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {availableSessions.length > 1 && (
              <select
                value={`${session.schoolId}::${session.memberId}`}
                onChange={(e) => {
                  const found = availableSessions.find((s) => `${s.schoolId}::${s.memberId}` === e.target.value);
                  if (found) onSelectSession(found);
                }}
                className="hidden md:block h-10 rounded-xl border border-[#264b80] bg-[#091839] px-3 text-xs text-white"
                aria-label="Switch staff role or school"
              >
                {availableSessions.map((s) => (
                  <option key={`${s.schoolId}::${s.memberId}`} value={`${s.schoolId}::${s.memberId}`}>
                    {s.schoolName} · {s.roleName}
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
              aria-label="Refresh workspace"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-cyan-400' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              className="relative p-2.5 rounded-xl border border-[#264b80] bg-[#0a1b3f] text-slate-200"
              aria-label="Open notifications"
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

        <main className="flex-1 p-4 sm:p-6 max-w-[1500px] w-full mx-auto space-y-5 overflow-x-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-5"
            >
              {activeTab === 'workspace' && (
                <RoleDashboardView
                  session={session}
                  data={dashData}
                  myAttendance={myAttendance}
                  myLeaves={myLeaves}
                  myOvertime={myOvertime}
                  payrollItems={payrollItems}
                  notifications={notifications}
                  onNavigate={(tab) => setActiveTab(tab)}
                />
              )}

              {activeTab === 'profile' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className="erp-glass rounded-2xl p-5 space-y-4">
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <UserRound className="w-5 h-5 text-cyan-400" /> Staff Profile & Employment Details
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-xl bg-[#081530] border border-[#1f3d70] p-3">
                        <p className="text-slate-400">Full Name</p>
                        <p className="text-white font-bold mt-0.5">{session.name}</p>
                      </div>
                      <div className="rounded-xl bg-[#081530] border border-[#1f3d70] p-3">
                        <p className="text-slate-400">Login Email</p>
                        <p className="text-white font-bold mt-0.5">{session.memberEmail}</p>
                      </div>
                      <div className="rounded-xl bg-[#081530] border border-[#1f3d70] p-3">
                        <p className="text-slate-400">Assigned Role</p>
                        <p className="text-cyan-300 font-bold mt-0.5">{session.roleName}</p>
                      </div>
                      <div className="rounded-xl bg-[#081530] border border-[#1f3d70] p-3">
                        <p className="text-slate-400">Department(s)</p>
                        <p className="text-white font-bold mt-0.5">
                          {(Array.isArray(staffProfile?.payload?.departmentNames) && staffProfile.payload.departmentNames.length
                            ? staffProfile.payload.departmentNames.join(', ')
                            : null) ||
                            (session.departmentNames?.length ? session.departmentNames.join(', ') : null) ||
                            staffProfile?.payload?.departmentName ||
                            session.departmentName ||
                            'General'}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#081530] border border-[#1f3d70] p-3">
                        <p className="text-slate-400">Staff Code / Designation</p>
                        <p className="text-white font-bold mt-0.5">{staffProfile?.payload?.employeeCode || '—'} · {staffProfile?.payload?.designation || session.roleName}</p>
                      </div>
                      <div className="rounded-xl bg-[#081530] border border-[#1f3d70] p-3">
                        <p className="text-slate-400">Basic + Allowances</p>
                        <p className="text-emerald-300 font-bold mt-0.5 tabular-nums">
                          {formatMoney((Number(staffProfile?.payload?.basicSalary || 0) + Number(staffProfile?.payload?.allowances || 0)) || 0)}
                        </p>
                      </div>
                      {(session.roleKey === 'teacher' || (session.assignedClassNames && session.assignedClassNames.length > 0)) && (
                        <div className="rounded-xl bg-[#081530] border border-[#1f3d70] p-3 sm:col-span-2">
                          <p className="text-slate-400">Assigned Classes / Sections</p>
                          <p className="text-cyan-200 font-bold mt-0.5">
                            {(Array.isArray(staffProfile?.payload?.assignedClassNames) && staffProfile.payload.assignedClassNames.length
                              ? staffProfile.payload.assignedClassNames.join(', ')
                              : null) ||
                              (session.assignedClassNames?.length ? session.assignedClassNames.join(', ') : 'Assigned via Class / Timetable')}
                          </p>
                        </div>
                      )}
                    </div>

                    {Array.isArray(staffProfile?.payload?.attachments) && staffProfile.payload.attachments.length > 0 && (
                      <div className="pt-1 flex items-center justify-between rounded-xl border border-cyan-500/30 bg-[#081633] px-3.5 py-2.5 text-xs">
                        <span className="text-slate-200 flex items-center gap-2">
                          <Paperclip className="w-4 h-4 text-cyan-400" />
                          <b>{staffProfile.payload.attachments.length}</b> Credential / Degree File(s) On Record
                        </span>
                        <button
                          type="button"
                          onClick={() => setProfileGalleryOpen(true)}
                          className="erp-btn-secondary !py-1 !px-2.5 text-xs"
                        >
                          View Files
                        </button>
                      </div>
                    )}

                    <form onSubmit={handleUpdatePhone} className="flex flex-col sm:flex-row gap-2 pt-2">
                      <input
                        value={phoneEdit}
                        onChange={(e) => setPhoneEdit(e.target.value)}
                        placeholder="Contact phone number"
                        className="erp-input flex-1"
                      />
                      <button type="submit" disabled={busy || !staffProfile} className="erp-btn-primary">
                        Update Phone
                      </button>
                    </form>
                  </div>

                  <div className="erp-glass rounded-2xl p-5 space-y-3">
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-violet-400" /> Granted Module Permissions
                    </h3>
                    <p className="text-xs text-slate-400">Your sidebar, dashboard, and module actions automatically mirror the permissions granted by your School Admin.</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {session.permissions.length === 0 ? (
                        <span className="text-xs text-slate-400">Personal Staff Workspace access only.</span>
                      ) : (
                        session.permissions.map((perm) => (
                          <span key={perm} className="px-2.5 py-1 rounded-lg bg-[#0d224a] border border-[#28508e] text-[11px] text-cyan-200 font-mono">
                            {perm}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'salary' && (
                <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-4">
                  <div>
                    <h3 className="text-base font-bold text-white">My Salary & Payslips</h3>
                    <p className="text-xs text-slate-400">Monthly salary runs, approved overtime payouts, deductions, UTR references, and official PDF payslips.</p>
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-[#1f3e6e]">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-[#0c2047] border-b border-[#1f3e6e] text-slate-300">
                          <th className="px-3.5 py-3 font-semibold text-[11px] uppercase tracking-wider whitespace-nowrap">Month</th>
                          <th className="px-3.5 py-3 font-semibold text-[11px] uppercase tracking-wider whitespace-nowrap">Basic+Allow</th>
                          <th className="px-3.5 py-3 font-semibold text-[11px] uppercase tracking-wider whitespace-nowrap">Overtime</th>
                          <th className="px-3.5 py-3 font-semibold text-[11px] uppercase tracking-wider whitespace-nowrap">Deductions</th>
                          <th className="px-3.5 py-3 font-semibold text-[11px] uppercase tracking-wider whitespace-nowrap">Net Salary</th>
                          <th className="px-3.5 py-3 font-semibold text-[11px] uppercase tracking-wider whitespace-nowrap">UTR</th>
                          <th className="px-3.5 py-3 font-semibold text-[11px] uppercase tracking-wider whitespace-nowrap">Status</th>
                          <th className="px-3.5 py-3 font-semibold text-[11px] uppercase tracking-wider whitespace-nowrap">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#173059] bg-[#07132b]/70">
                        {payrollItems.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-400">
                              No salary slips processed for {session.name} yet.
                            </td>
                          </tr>
                        ) : (
                          payrollItems.map((item) => {
                            const p = item.payload || {};
                            const basicAllow = Number(p.basicSalary || 0) + Number(p.allowances || 0);
                            return (
                              <tr key={item.id} className="hover:bg-[#0e2349]/70">
                                <td className="px-3.5 py-3 font-semibold text-white">{p.monthLabel}</td>
                                <td className="px-3.5 py-3 tabular-nums">{formatMoney(basicAllow)}</td>
                                <td className="px-3.5 py-3 tabular-nums text-cyan-300">{formatMoney(p.overtimePay || 0)}</td>
                                <td className="px-3.5 py-3 tabular-nums text-rose-300">{formatMoney(p.deductions || 0)}</td>
                                <td className="px-3.5 py-3 tabular-nums font-bold text-emerald-300">{formatMoney(p.netSalary || 0)}</td>
                                <td className="px-3.5 py-3 font-mono text-xs">{p.utr || 'Pending'}</td>
                                <td className="px-3.5 py-3"><StatusBadge status={item.status || 'DRAFT'} /></td>
                                <td className="px-3.5 py-3">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      generatePayslipPdf({
                                        schoolName: session.schoolName,
                                        monthLabel: p.monthLabel || 'Month',
                                        employeeName: p.staffName || session.name,
                                        employeeCode: p.employeeCode,
                                        designation: p.designation,
                                        department: p.departmentName,
                                        basicSalary: Number(p.basicSalary || 0),
                                        allowances: Number(p.allowances || 0),
                                        overtimePay: Number(p.overtimePay || 0),
                                        deductions: Number(p.deductions || 0),
                                        netSalary: Number(p.netSalary || 0),
                                        status: item.status || 'DRAFT',
                                        utr: p.utr,
                                        paidAt: p.paidAt ? new Date(p.paidAt).toLocaleDateString('en-IN') : undefined,
                                      })
                                    }
                                    className="erp-btn-secondary text-xs !py-1 !px-2.5"
                                  >
                                    <Download className="w-3.5 h-3.5" /> Payslip PDF
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === 'my_attendance' && (
                <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-4">
                  <h3 className="text-base font-bold text-white">My Daily Attendance History</h3>
                  <DataTable
                    data={myAttendance}
                    rowKey={(r) => r.id}
                    columns={[
                      { key: 'date', header: 'Date', sortValue: (r) => r.payload?.date || '', render: (r) => <b>{r.payload?.date}</b> },
                      { key: 'dept', header: 'Department', render: (r) => r.payload?.departmentName || 'General' },
                      { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.payload?.status || r.status || 'PRESENT'} /> },
                      { key: 'remarks', header: 'Remarks', render: (r) => r.payload?.remarks || '—' },
                      { key: 'by', header: 'Marked By', render: (r) => r.payload?.markedBy || 'Admin' },
                    ]}
                    emptyTitle="No attendance records yet"
                    emptyDescription="Your attendance logs appear here once marked by HR or School Admin."
                  />
                </div>
              )}

              {activeTab === 'leave' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <form onSubmit={handleApplyLeave} className="erp-glass rounded-2xl p-5 space-y-3 h-fit">
                    <h3 className="text-base font-bold text-white">Apply for Leave</h3>
                    <label className="block text-xs text-slate-300 space-y-1">
                      <span>Leave Type</span>
                      <select className="erp-input" value={leaveForm.leaveType} onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value })}>
                        <option value="Casual Leave">Casual Leave</option>
                        <option value="Sick Leave">Sick Leave</option>
                        <option value="Earned Leave">Earned Leave</option>
                        <option value="Maternity / Paternity">Maternity / Paternity</option>
                        <option value="Unpaid Leave">Unpaid Leave</option>
                      </select>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-xs text-slate-300 space-y-1">
                        <span>From Date *</span>
                        <input type="date" required className="erp-input" value={leaveForm.fromDate} onChange={(e) => setLeaveForm({ ...leaveForm, fromDate: e.target.value })} />
                      </label>
                      <label className="text-xs text-slate-300 space-y-1">
                        <span>To Date *</span>
                        <input type="date" required className="erp-input" value={leaveForm.toDate} onChange={(e) => setLeaveForm({ ...leaveForm, toDate: e.target.value })} />
                      </label>
                    </div>
                    <label className="block text-xs text-slate-300 space-y-1">
                      <span>Reason *</span>
                      <textarea
                        required
                        rows={3}
                        placeholder="Provide leave reason and handover notes…"
                        className="w-full rounded-xl border border-[#284f86] bg-[#081530] p-2.5 text-sm text-white"
                        value={leaveForm.reason}
                        onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                      />
                    </label>
                    <button type="submit" disabled={busy} className="w-full erp-btn-primary">
                      Submit Leave Application
                    </button>
                  </form>

                  <div className="lg:col-span-2 erp-glass rounded-2xl p-4 sm:p-5">
                    <h3 className="text-base font-bold text-white mb-3">My Leave History</h3>
                    <DataTable
                      data={myLeaves}
                      rowKey={(r) => r.id}
                      columns={[
                        { key: 'type', header: 'Type', render: (r) => <b>{r.payload?.leaveType}</b> },
                        { key: 'dates', header: 'Dates', render: (r) => `${r.payload?.fromDate} → ${r.payload?.toDate}` },
                        { key: 'reason', header: 'Reason', render: (r) => r.payload?.reason || '—' },
                        { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status || 'PENDING'} /> },
                        {
                          key: 'act',
                          header: 'Action',
                          render: (r) =>
                            r.status === 'PENDING' ? (
                              <button type="button" onClick={() => handleWithdrawLeave(r)} className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 text-xs">
                                Withdraw
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">{r.payload?.reviewedBy || '—'}</span>
                            ),
                        },
                      ]}
                    />
                  </div>
                </div>
              )}

              {activeTab === 'overtime' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <form onSubmit={handleSubmitOvertime} className="erp-glass rounded-2xl p-5 space-y-3 h-fit">
                    <h3 className="text-base font-bold text-white">Submit Overtime Claim</h3>
                    <p className="text-xs text-slate-400">Approved overtime automatically adds into your monthly Payroll run.</p>
                    <label className="block text-xs text-slate-300 space-y-1">
                      <span>Overtime Date *</span>
                      <input type="date" required className="erp-input" value={otForm.date} onChange={(e) => setOtForm({ ...otForm, date: e.target.value })} />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-xs text-slate-300 space-y-1">
                        <span>Hours *</span>
                        <input type="number" step="0.5" min="0.5" required className="erp-input" value={otForm.hours} onChange={(e) => setOtForm({ ...otForm, hours: e.target.value })} />
                      </label>
                      <label className="text-xs text-slate-300 space-y-1">
                        <span>Hourly Rate (₹) *</span>
                        <input type="number" min="50" required className="erp-input" value={otForm.hourlyRate} onChange={(e) => setOtForm({ ...otForm, hourlyRate: e.target.value })} />
                      </label>
                    </div>
                    <div className="rounded-xl bg-[#081530] border border-cyan-500/35 px-3 py-2.5 flex items-center justify-between text-xs">
                      <span className="text-slate-300">Calculated Pay</span>
                      <b className="text-cyan-300 text-sm tabular-nums">{formatMoney(otCalculatedAmount)}</b>
                    </div>
                    <label className="block text-xs text-slate-300 space-y-1">
                      <span>Work Summary / Reason *</span>
                      <textarea
                        required
                        rows={3}
                        placeholder="Exam invigilation, bus escort, evening lab supervision…"
                        className="w-full rounded-xl border border-[#284f86] bg-[#081530] p-2.5 text-sm text-white"
                        value={otForm.reason}
                        onChange={(e) => setOtForm({ ...otForm, reason: e.target.value })}
                      />
                    </label>
                    <button type="submit" disabled={busy} className="w-full erp-btn-primary">
                      Submit Overtime Entry
                    </button>
                  </form>

                  <div className="lg:col-span-2 erp-glass rounded-2xl p-4 sm:p-5">
                    <h3 className="text-base font-bold text-white mb-3">My Overtime History</h3>
                    <DataTable
                      data={myOvertime}
                      rowKey={(r) => r.id}
                      columns={[
                        { key: 'date', header: 'Date', render: (r) => <b>{r.payload?.date}</b> },
                        { key: 'hrs', header: 'Hours', render: (r) => `${r.payload?.hours} hrs` },
                        { key: 'amt', header: 'Claimed Pay', render: (r) => <span className="tabular-nums text-emerald-300">{formatMoney(r.payload?.amount)}</span> },
                        { key: 'reason', header: 'Work Details', render: (r) => r.payload?.reason || '—' },
                        { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status || 'PENDING'} /> },
                      ]}
                    />
                  </div>
                </div>
              )}

              {activeTab === 'requests' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <form onSubmit={handleSubmitRequest} className="erp-glass rounded-2xl p-5 space-y-3 h-fit">
                    <h3 className="text-base font-bold text-white">Submit Office Request</h3>
                    <label className="block text-xs text-slate-300 space-y-1">
                      <span>Category</span>
                      <select className="erp-input" value={reqForm.category} onChange={(e) => setReqForm({ ...reqForm, category: e.target.value })}>
                        <option value="Supply / Equipment">Supply / Equipment</option>
                        <option value="Salary Advance">Salary Advance</option>
                        <option value="IT / Infrastructure">IT / Infrastructure</option>
                        <option value="Event / Reimbursement">Event / Reimbursement</option>
                      </select>
                    </label>
                    <label className="block text-xs text-slate-300 space-y-1">
                      <span>Subject *</span>
                      <input required className="erp-input" placeholder="e.g. Science lab glassware" value={reqForm.title} onChange={(e) => setReqForm({ ...reqForm, title: e.target.value })} />
                    </label>
                    <label className="block text-xs text-slate-300 space-y-1">
                      <span>Estimated Amount (₹)</span>
                      <input type="number" className="erp-input" value={reqForm.amount} onChange={(e) => setReqForm({ ...reqForm, amount: e.target.value })} />
                    </label>
                    <label className="block text-xs text-slate-300 space-y-1">
                      <span>Notes</span>
                      <textarea rows={3} className="w-full rounded-xl border border-[#284f86] bg-[#081530] p-2.5 text-sm text-white" value={reqForm.notes} onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })} />
                    </label>
                    <button type="submit" disabled={busy} className="w-full erp-btn-primary">
                      Submit Request
                    </button>
                  </form>

                  <div className="lg:col-span-2 erp-glass rounded-2xl p-4 sm:p-5">
                    <h3 className="text-base font-bold text-white mb-3">Submitted Requests</h3>
                    <DataTable
                      data={myRequests}
                      rowKey={(r) => r.id}
                      columns={[
                        { key: 'title', header: 'Subject', render: (r) => <b>{r.payload?.title}</b> },
                        { key: 'cat', header: 'Category', render: (r) => r.payload?.category },
                        { key: 'amt', header: 'Amount', render: (r) => formatMoney(r.payload?.amount || 0) },
                        { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status || 'PENDING'} /> },
                      ]}
                    />
                  </div>
                </div>
              )}

              {activeTab === 'notifications' && (
                <div className="erp-glass rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-bold text-white">Staff Notifications</h3>
                      <p className="text-xs text-slate-400">{unreadCount} unread alert(s) for {session.schoolName}</p>
                    </div>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-sm text-slate-400 py-8 text-center">No notifications found.</p>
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
                                notify('Marked as read.');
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

              {activeTab === 'documents' && <DocumentsView session={session} authUser={authUser} notify={notify} ownerOnly />}
              {activeTab === 'calendar' && <CalendarView session={session} authUser={authUser} notify={notify} readOnly />}

              {/* Permission-Unlocked Teaching & Operations Modules */}
              {activeTab === 'students_desk' && (
                <StudentsView
                  session={session}
                  authUser={authUser}
                  notify={notify}
                  restrictedClassIds={dashData.restrictedClassIds}
                />
              )}
              {activeTab === 'admissions_desk' && <AdmissionsView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'my_class' && (
                <AttendanceView
                  session={session}
                  authUser={authUser}
                  notify={notify}
                  restrictedClassIds={dashData.restrictedClassIds}
                />
              )}
              {activeTab === 'timetable' && <AcademicsView session={session} authUser={authUser} notify={notify} initialSubTab="timetable" />}
              {activeTab === 'homework' && <AcademicsView session={session} authUser={authUser} notify={notify} initialSubTab="homework" />}
              {activeTab === 'marks' && <AcademicsView session={session} authUser={authUser} notify={notify} initialSubTab="exams" />}
              {activeTab === 'staff_directory' && <StaffView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'leave_approvals' && <LeaveHrView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'dept_team' && (
                <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-4">
                  <h3 className="text-base font-bold text-white">
                    Department Team ({(session.departmentNames?.length ? session.departmentNames.join(', ') : session.departmentName) || 'All Staff'})
                  </h3>
                  <DataTable
                    data={deptTeam}
                    rowKey={(r) => r.id}
                    columns={[
                      { key: 'name', header: 'Name', render: (r) => <b>{r.payload?.name}</b> },
                      { key: 'role', header: 'Designation', render: (r) => r.payload?.designation || r.payload?.roleKey },
                      {
                        key: 'dept',
                        header: 'Departments',
                        render: (r) =>
                          Array.isArray(r.payload?.departmentNames) && r.payload.departmentNames.length
                            ? r.payload.departmentNames.join(', ')
                            : r.payload?.departmentName || 'General',
                      },
                      { key: 'email', header: 'Email', render: (r) => r.payload?.email },
                      { key: 'phone', header: 'Phone', render: (r) => r.payload?.phone || '—' },
                      { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status || 'ACTIVE'} /> },
                    ]}
                  />
                </div>
              )}
              {activeTab === 'dept_funds' && (
                <ExpensesFundsView
                  session={session}
                  authUser={authUser}
                  notify={notify}
                  departmentScopeOnly={!hasModulePermission(session, 'expenses', 'approve')}
                />
              )}
              {activeTab === 'fees_desk' && <FeesView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'payroll_desk' && <PayrollView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'reconciliation_desk' && <ReconciliationView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'transport_desk' && <TransportView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'hostel_desk' && <HostelView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'mess_desk' && <MessView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'library_desk' && <LibraryView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'inventory_desk' && <InventoryVendorsView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'audit_desk' && <ReportsAuditView session={session} authUser={authUser} />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <AttachmentGalleryModal
        open={profileGalleryOpen}
        title={`${session.name} — Credential & Degree Files`}
        attachments={(staffProfile?.payload?.attachments || []) as AttachmentItem[]}
        onClose={() => setProfileGalleryOpen(false)}
      />

      {toast && <FeedbackToast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
}
