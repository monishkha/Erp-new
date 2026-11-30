import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  BedDouble,
  Bell,
  Building2,
  Bus,
  CalendarCheck,
  CalendarDays,
  CheckCheck,
  CreditCard,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  HelpCircle,
  Home,
  IndianRupee,
  Layers,
  LayoutGrid,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Network,
  Package,
  Receipt,
  RefreshCw,
  Scale,
  Search,
  Send,
  Settings,
  Shield,
  Sliders,
  Sun,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
  AlertTriangle,
} from 'lucide-react';
import {
  computeSchoolDashboard,
  createNotification,
  createSchoolRecord,
  createSupportTicket,
  getSchoolModuleConfig,
  listPlatformAnnouncements,
  listPlatformNotifications,
  listSupportTickets,
  markNotificationRead,
  saveSchoolModuleConfig,
  submitPlatformPayment,
  tsToIso,
  updateSchoolProfile,
} from '../lib/erpDb';
import {
  hasModulePermission,
  OPTIONAL_PORTAL_MODULES,
  PlatformAnnouncement,
  PlatformNotification,
  PortalSession,
  SchoolRecord,
  SupportTicket,
} from '../lib/types';
import { FeedbackToast, Modal, StatusBadge } from '../components/UiPrimitives';
import { usePlatformTheme } from '../lib/useTheme';
import { SchoolDashboardView } from './school-admin/SchoolDashboardView';
import { AttendanceView } from './school-admin/AttendanceView';
import { AdmissionsView, StudentsView } from './school-admin/AcademicsViews';
import {
  DepartmentsView,
  LeaveHrView,
  OrgChainView,
  RolesMatrixView,
  StaffView,
} from './school-admin/StaffHrViews';
import {
  ExcelImportView,
  ExpensesFundsView,
  FeesView,
  PayrollView,
  ReconciliationView,
} from './school-admin/FinanceViews';
import {
  CalendarView,
  CustomFieldsView,
  DocumentsView,
  ReportsAuditView,
} from './school-admin/OperationsViews';
import { ExecutiveDeptSummariesView } from './school-admin/ExecutiveDeptSummariesView';

interface NavItem {
  id: string;
  label: string;
  group: 'EXECUTIVE' | 'PEOPLE & ORG' | 'DEPT SUMMARIES' | 'GOVERNANCE';
  moduleKey: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Executive Dashboard', group: 'EXECUTIVE', moduleKey: 'dashboard', icon: Home },
  { id: 'fees', label: 'Fees & Income Summary', group: 'EXECUTIVE', moduleKey: 'fees', icon: IndianRupee },
  { id: 'payroll', label: 'Payroll & Salaries', group: 'EXECUTIVE', moduleKey: 'payroll', icon: Wallet },
  { id: 'expenses', label: 'Fund & Expense Approvals', group: 'EXECUTIVE', moduleKey: 'expenses', icon: Receipt },
  { id: 'reconciliation', label: 'Reconciliation', group: 'EXECUTIVE', moduleKey: 'reconciliation', icon: Scale },

  { id: 'staff', label: 'Staff, Teachers & Incharges', group: 'PEOPLE & ORG', moduleKey: 'staff', icon: UserCheck },
  { id: 'roles', label: 'Roles & Permissions', group: 'PEOPLE & ORG', moduleKey: 'roles', icon: Shield },
  { id: 'departments', label: 'Departments & Budgets', group: 'PEOPLE & ORG', moduleKey: 'departments', icon: Building2 },
  { id: 'org_chain', label: 'Organization Chain', group: 'PEOPLE & ORG', moduleKey: 'departments', icon: Network },
  { id: 'leave_hr', label: 'Leave & HR Approvals', group: 'PEOPLE & ORG', moduleKey: 'leave_hr', icon: Layers },
  { id: 'students', label: 'Students Directory', group: 'PEOPLE & ORG', moduleKey: 'students', icon: Users },
  { id: 'admissions', label: 'Admissions', group: 'PEOPLE & ORG', moduleKey: 'admissions', icon: UserPlus },
  { id: 'attendance', label: 'Attendance Monitor', group: 'PEOPLE & ORG', moduleKey: 'attendance', icon: CalendarCheck },

  { id: 'dept_transport', label: 'Transport Summary', group: 'DEPT SUMMARIES', moduleKey: 'transport', icon: Bus },
  { id: 'dept_hostel', label: 'Hostel & Mess Summary', group: 'DEPT SUMMARIES', moduleKey: 'hostel', icon: BedDouble },
  { id: 'dept_academics', label: 'Academics & Library', group: 'DEPT SUMMARIES', moduleKey: 'academics', icon: GraduationCap },
  { id: 'dept_inventory', label: 'Inventory Spend Summary', group: 'DEPT SUMMARIES', moduleKey: 'inventory', icon: Package },

  { id: 'calendar', label: 'School Calendar', group: 'GOVERNANCE', moduleKey: 'dashboard', icon: CalendarDays },
  { id: 'documents', label: 'Document Center', group: 'GOVERNANCE', moduleKey: 'documents', icon: FileText },
  { id: 'excel_import', label: 'Excel Data Import', group: 'GOVERNANCE', moduleKey: 'imports', icon: FileSpreadsheet },
  { id: 'custom_fields', label: 'Custom Fields', group: 'GOVERNANCE', moduleKey: 'custom_fields', icon: Sliders },
  { id: 'reports', label: 'Reports & Audit Logs', group: 'GOVERNANCE', moduleKey: 'audit', icon: LayoutGrid },
];

export function SchoolAdminPortal({
  authUser,
  session,
  availableSessions,
  schools,
  onSelectSession,
  onSwitchPortal,
  onLogout,
}: {
  authUser: User;
  session: PortalSession;
  availableSessions: PortalSession[];
  schools: SchoolRecord[];
  onSelectSession: (next: PortalSession) => void;
  onSwitchPortal: () => void;
  onLogout: () => void;
}) {
  const [moduleConfig, setModuleConfig] = useState<{ planAllowed: string[]; enabledModules: string[] } | null>(null);
  const [enabledModulesDraft, setEnabledModulesDraft] = useState<string[]>([]);

  const isOptionalEnabled = (key: string) =>
    !moduleConfig || !OPTIONAL_PORTAL_MODULES.some((m) => m.key === key) || moduleConfig.enabledModules.includes(key);

  const visibleNav = useMemo(
    () =>
      NAV_ITEMS.filter((item) => {
        if (item.id === 'calendar') return true;
        if (item.id === 'dept_academics') {
          return (
            hasModulePermission(session, 'academics', 'view') ||
            (isOptionalEnabled('exams') && hasModulePermission(session, 'exams', 'view')) ||
            (isOptionalEnabled('library') && hasModulePermission(session, 'library', 'view'))
          );
        }
        if (OPTIONAL_PORTAL_MODULES.some((m) => m.key === item.moduleKey) && !isOptionalEnabled(item.moduleKey)) {
          return false;
        }
        return hasModulePermission(session, item.moduleKey, 'view');
      }),
    [session, moduleConfig],
  );

  const { theme, toggleTheme } = usePlatformTheme();
  const [activeTab, setActiveTab] = useState<string>(visibleNav[0]?.id || 'overview');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [summary, setSummary] = useState<any>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [notifications, setNotifications] = useState<PlatformNotification[]>([]);
  const [announcements, setAnnouncements] = useState<PlatformAnnouncement[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportBusy, setSupportBusy] = useState(false);
  const [ticketForm, setTicketForm] = useState({
    subject: '',
    category: 'Billing & Subscription',
    priority: 'MEDIUM' as SupportTicket['priority'],
    description: '',
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [schoolOverride, setSchoolOverride] = useState<Partial<SchoolRecord> | null>(null);
  const [schoolForm, setSchoolForm] = useState({
    name: '',
    phone: '',
    email: '',
    principalName: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
  });
  const [announceForm, setAnnounceForm] = useState({ title: '', body: '', category: 'ANNOUNCEMENT' });
  const [subPayForm, setSubPayForm] = useState({
    amount: '15000',
    utr: '',
    paymentMode: 'UPI',
    planName: 'Pro',
    billingCycle: 'Monthly',
    remarks: '',
  });
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const currentSchool = useMemo(() => {
    const found = schools.find((s) => s.id === session.schoolId);
    return found ? { ...found, ...(schoolOverride || {}) } : undefined;
  }, [schools, session.schoolId, schoolOverride]);

  function notify(msg: string, type: 'success' | 'error' = 'success') {
    setToast({ msg, type });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4500);
  }

  async function loadDashboardAndAlerts() {
    setLoadingDashboard(true);
    try {
      const [dash, notifs, allAnn, schoolTickets] = await Promise.all([
        computeSchoolDashboard(session.schoolId, authUser),
        listPlatformNotifications(authUser, session.schoolId),
        listPlatformAnnouncements().catch(() => []),
        listSupportTickets(authUser, session.schoolId).catch(() => []),
      ]);
      setSummary(dash);
      setNotifications(notifs);
      setAnnouncements(allAnn.filter((a) => a.isActive));
      setTickets(schoolTickets);
    } catch (err: any) {
      notify(err?.message || 'Failed to load school metrics', 'error');
    } finally {
      setLoadingDashboard(false);
    }
  }

  useEffect(() => {
    if (!visibleNav.some((n) => n.id === activeTab)) {
      setActiveTab(visibleNav[0]?.id || 'overview');
    }
  }, [visibleNav, activeTab]);

  useEffect(() => {
    loadDashboardAndAlerts();
  }, [session.schoolId]);

  useEffect(() => {
    if (currentSchool) {
      setSubPayForm((p) => ({
        ...p,
        amount: String(currentSchool.planPrice || 15000),
        planName: currentSchool.planName || 'Pro',
        billingCycle: currentSchool.billingCycle || 'Monthly',
      }));
      setSchoolForm({
        name: currentSchool.name || '',
        phone: currentSchool.phone || '',
        email: currentSchool.email || '',
        principalName: currentSchool.principalName || '',
        address: currentSchool.address || '',
        city: currentSchool.city || '',
        state: currentSchool.state || '',
        postalCode: currentSchool.postalCode || '',
      });
    }
  }, [currentSchool?.id]);

  useEffect(() => {
    let cancelled = false;
    getSchoolModuleConfig(currentSchool || { id: session.schoolId }, authUser)
      .then((cfg) => {
        if (!cancelled) {
          setModuleConfig({ planAllowed: cfg.planAllowed, enabledModules: cfg.enabledModules });
          setEnabledModulesDraft(cfg.enabledModules);
        }
      })
      .catch(() => {
        if (!cancelled) setModuleConfig(null);
      });
    return () => {
      cancelled = true;
    };
  }, [session.schoolId, currentSchool?.planName]);

  async function handleSaveSchoolProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!schoolForm.name.trim()) return;
    setSavingSettings(true);
    try {
      const patch = {
        name: schoolForm.name.trim(),
        phone: schoolForm.phone.trim(),
        email: schoolForm.email.trim(),
        principalName: schoolForm.principalName.trim(),
        address: schoolForm.address.trim(),
        city: schoolForm.city.trim(),
        state: schoolForm.state.trim(),
        postalCode: schoolForm.postalCode.trim(),
      };
      await updateSchoolProfile(session.schoolId, patch);
      if (moduleConfig) {
        const coreKeys = moduleConfig.planAllowed.filter((k) => !OPTIONAL_PORTAL_MODULES.some((m) => m.key === k));
        const nextEnabled = Array.from(new Set([...coreKeys, ...enabledModulesDraft.filter((k) => moduleConfig.planAllowed.includes(k))]));
        await saveSchoolModuleConfig(session.schoolId, authUser, nextEnabled, session.name);
        setModuleConfig({ ...moduleConfig, enabledModules: nextEnabled });
      }
      setSchoolOverride(patch);
      setSettingsOpen(false);
      notify('School profile & active department modules updated.');
    } catch (err: any) {
      notify(err?.message || 'Unable to update school settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleQuickDocUpload(file: File) {
    if (file.size > 10 * 1024 * 1024) {
      notify('File rejected: size must be 10 MB or smaller.', 'error');
      return;
    }
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) {
      notify('Invalid format: only PDF, JPG, and PNG files are allowed.', 'error');
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const isPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
      const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
      const isJpg = bytes[0] === 0xff && bytes[1] === 0xd8;
      if ((file.type === 'application/pdf' && !isPdf) || (file.type === 'image/png' && !isPng) || (file.type === 'image/jpeg' && !isJpg)) {
        notify('Security check failed: file content does not match its extension signature.', 'error');
        return;
      }
      const hashBuf = await crypto.subtle.digest('SHA-256', buf);
      const sha256 = Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Read failed'));
        reader.readAsDataURL(file);
      });
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'documents',
        recordType: 'document',
        userEmail: session.memberEmail,
        payload: {
          fileName: file.name,
          contentType: file.type,
          sizeBytes: file.size,
          ownerType: 'school',
          sha256,
          dataUrl: dataUrl.length < 750_000 ? dataUrl : '',
          storedInline: dataUrl.length < 750_000,
          uploadedBy: session.name,
        },
        authUser,
        auditAction: 'DOCUMENT_UPLOADED',
        actorName: session.name,
      });
      await loadDashboardAndAlerts();
      notify(`Document "${file.name}" verified & stored.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to upload document.', 'error');
    }
  }

  function handleDownloadQuickDoc(docItem: any) {
    if (!docItem?.payload?.dataUrl) {
      notify('Verified document metadata (SHA-256: ' + String(docItem?.payload?.sha256 || '').slice(0, 12) + '…).');
      return;
    }
    const a = document.createElement('a');
    a.href = docItem.payload.dataUrl;
    a.download = docItem.payload.fileName || 'document';
    a.click();
  }

  async function handlePublishAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!announceForm.title.trim() || !announceForm.body.trim()) return;
    try {
      await createNotification(authUser, {
        schoolId: session.schoolId,
        schoolName: session.schoolName,
        title: announceForm.title.trim(),
        body: announceForm.body.trim(),
        category: announceForm.category,
        accessEmails: currentSchool?.accessEmails || [session.memberEmail],
      });
      setAnnounceForm({ title: '', body: '', category: 'ANNOUNCEMENT' });
      setNotifications(await listPlatformNotifications(authUser, session.schoolId));
      notify('School announcement sent to members & parents.');
    } catch (err: any) {
      notify(err?.message || 'Unable to publish announcement.', 'error');
    }
  }

  async function handleSubmitSubscriptionPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!currentSchool) return;
    if (!subPayForm.utr.trim()) {
      notify('UTR / Bank Reference number is required.', 'error');
      return;
    }
    if (Number(subPayForm.amount || 0) <= 0) {
      notify('Payment amount must be greater than zero.', 'error');
      return;
    }
    try {
      await submitPlatformPayment(authUser, currentSchool, {
        amount: Number(subPayForm.amount || 0),
        utr: subPayForm.utr.trim(),
        paymentMode: subPayForm.paymentMode,
        planName: subPayForm.planName,
        billingCycle: subPayForm.billingCycle,
        remarks: subPayForm.remarks.trim(),
      });
      setPaymentModalOpen(false);
      setSubPayForm((p) => ({ ...p, utr: '', remarks: '' }));
      notify('Subscription payment UTR submitted for Super Admin verification.');
    } catch (err: any) {
      notify(err?.message || 'Unable to submit subscription payment.', 'error');
    }
  }

  async function handleSubmitSupportTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!ticketForm.subject.trim() || !ticketForm.description.trim()) return;
    setSupportBusy(true);
    try {
      await createSupportTicket(
        authUser,
        currentSchool || {
          id: session.schoolId,
          name: session.schoolName,
          accessEmails: [session.memberEmail, authUser.email || ''].filter(Boolean),
          primaryAdminEmail: session.memberEmail,
        },
        {
          subject: ticketForm.subject.trim(),
          description: ticketForm.description.trim(),
          category: ticketForm.category,
          priority: ticketForm.priority,
          requesterName: session.name,
          requesterEmail: session.memberEmail || authUser.email || '',
        },
      );
      setTicketForm({ subject: '', category: 'Billing & Subscription', priority: 'MEDIUM', description: '' });
      setTickets(await listSupportTickets(authUser, session.schoolId));
      notify('Support ticket submitted to Platform Super Admin.');
    } catch (err: any) {
      notify(err?.message || 'Could not create support ticket.', 'error');
    } finally {
      setSupportBusy(false);
    }
  }

  const relevantAnnouncements = useMemo(
    () =>
      announcements.filter((a) => {
        if (a.targetScope === 'SPECIFIC_SCHOOL') return a.targetSchoolId === session.schoolId;
        if (a.targetScope === 'ACTIVE_ONLY') return currentSchool?.status === 'ACTIVE';
        if (a.targetScope === 'TRIAL_ONLY') return currentSchool?.subscriptionStatus === 'TRIALING';
        return true;
      }),
    [announcements, session.schoolId, currentSchool?.status, currentSchool?.subscriptionStatus],
  );

  const unreadCount = notifications.filter((n) => !n.readAt).length;
  const searchMatches = globalQuery.trim()
    ? visibleNav.filter((n) => n.label.toLowerCase().includes(globalQuery.trim().toLowerCase()))
    : [];

  const groups: Array<NavItem['group']> = ['EXECUTIVE', 'PEOPLE & ORG', 'DEPT SUMMARIES', 'GOVERNANCE'];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Brand header */}
      <div className="px-4 py-4 border-b border-[#1c3869] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 via-blue-500 to-violet-600 flex items-center justify-center shadow-[0_0_20px_rgba(34,211,238,0.45)] shrink-0">
            <GraduationCap className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-extrabold tracking-tight text-white truncate">{currentSchool?.name || session.schoolName}</p>
            <p className="text-[10px] text-cyan-300 font-semibold truncate">{session.roleName} · {session.schoolCode}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:text-white"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Nav Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {groups.map((grp) => {
          const items = visibleNav.filter((n) => n.group === grp);
          if (!items.length) return null;
          return (
            <div key={grp} className="space-y-1">
              <p className="px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">{grp}</p>
              {items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setDrawerOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all text-left min-h-[40px] ${
                      isActive
                        ? 'bg-gradient-to-r from-[#0ea5e9] via-[#3b82f6] to-[#7c3aed] text-white shadow-[0_6px_22px_rgba(59,130,246,0.45)]'
                        : 'text-slate-300 hover:text-white hover:bg-[#102652]/80'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-cyan-400/80'}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Footer Info */}
      <div className="p-3 border-t border-[#1c3869] space-y-2">
        {currentSchool && (
          <div className="rounded-xl bg-[#091838]/90 border border-[#22457a] p-2.5 text-[11px] flex items-center justify-between gap-2">
            <div>
              <p className="text-slate-400">Plan: <b className="text-cyan-300">{currentSchool.planName || 'Pro'}</b></p>
              <p className="text-[10px] text-slate-400">{currentSchool.billingCycle || 'Monthly'}</p>
            </div>
            <button
              type="button"
              onClick={() => setPaymentModalOpen(true)}
              className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 font-semibold hover:bg-cyan-500/25"
            >
              Pay UTR
            </button>
          </div>
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSupportOpen(true)}
            className="px-2.5 py-2 rounded-xl border border-[#264b80] bg-[#0a1b3f] text-cyan-200 text-xs font-semibold hover:border-cyan-400/50"
            title="Platform Support Tickets"
            aria-label="Platform Support Tickets"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="px-2.5 py-2 rounded-xl border border-[#264b80] bg-[#0a1b3f] text-slate-200 text-xs font-semibold hover:border-cyan-400/50"
            title="School Profile Settings"
            aria-label="School Profile Settings"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onSwitchPortal}
            className="flex-1 erp-btn-secondary !py-2 text-xs"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" /> Portals
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="px-3 py-2 rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-200 text-xs font-semibold hover:bg-rose-500/25"
            aria-label="Sign out"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  const activeNavMeta = visibleNav.find((n) => n.id === activeTab);

  return (
    <div className={`min-h-screen flex bg-[radial-gradient(ellipse_at_top,#102a63_0%,#061029_45%,#040917_90%)] text-slate-100 ${theme === 'light' ? 'erp-theme-scope' : ''}`}>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-[#1a3464] bg-[#06112b]/90 backdrop-blur-xl sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Collapsible Drawer */}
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
              {renderSidebarContent()}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 border-b border-[#1c396b] bg-[#071432]/85 backdrop-blur-xl px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-[#264b80] bg-[#0a1a3d] text-slate-200 min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="hidden sm:block shrink-0">
              <p className="text-[10px] uppercase tracking-widest text-cyan-400 font-bold">School Admin Workspace</p>
              <h1 className="text-sm sm:text-base font-bold text-white leading-tight">{activeNavMeta?.label || 'Overview'}</h1>
            </div>

            {/* Module Quick Jump Search */}
            <div className="relative flex-1 max-w-md ml-0 sm:ml-4">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Jump to module (Students, Fees, Payroll, Transport…)"
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#24497d] bg-[#081633] text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
              />
              {searchMatches.length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-[#2b548f] bg-[#081737] shadow-2xl overflow-hidden z-40">
                  {searchMatches.slice(0, 6).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(m.id);
                        setGlobalQuery('');
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs text-slate-200 hover:bg-[#122b5e] flex items-center justify-between"
                    >
                      <span>{m.label}</span>
                      <span className="text-[10px] text-cyan-400">{m.group}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {availableSessions.length > 1 && (
              <select
                value={`${session.schoolId}::${session.memberId}`}
                onChange={(e) => {
                  const found = availableSessions.find((s) => `${s.schoolId}::${s.memberId}` === e.target.value);
                  if (found) onSelectSession(found);
                }}
                aria-label="Switch active school"
                className="hidden md:block h-10 rounded-xl border border-[#264b80] bg-[#091839] px-3 text-xs text-white max-w-[200px]"
              >
                {availableSessions.map((s) => (
                  <option key={`${s.schoolId}::${s.memberId}`} value={`${s.schoolId}::${s.memberId}`}>
                    {s.schoolName} ({s.roleName})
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
              onClick={loadDashboardAndAlerts}
              className="p-2.5 rounded-xl border border-[#264b80] bg-[#0a1b3f] text-slate-300 hover:text-cyan-300"
              title="Refresh data"
              aria-label="Refresh school data"
            >
              <RefreshCw className={`w-4 h-4 ${loadingDashboard ? 'animate-spin text-cyan-400' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              className="relative p-2.5 rounded-xl border border-[#264b80] bg-[#0a1b3f] text-slate-200 hover:text-cyan-300"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-[#1f3d70]">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-400 to-violet-600 flex items-center justify-center text-xs font-bold text-white">
                {session.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="leading-tight hidden xl:block">
                <p className="text-xs font-semibold text-white">{session.name}</p>
                <p className="text-[10px] text-slate-400">{session.memberEmail}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Main Workspace Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto space-y-5 overflow-x-hidden">
          {currentSchool && (currentSchool.subscriptionStatus === 'EXPIRED' || currentSchool.subscriptionStatus === 'SUSPENDED') && (
            <div className="rounded-xl border border-amber-500/45 bg-amber-950/60 px-4 py-3 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  <b>Subscription {currentSchool.subscriptionStatus}:</b> Submit your renewal UTR or contact Platform Support to keep uninterrupted service.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/45 text-amber-100 font-semibold hover:bg-amber-500/30"
              >
                Renew via UTR
              </button>
            </div>
          )}

          {relevantAnnouncements.slice(0, 2).map((ann) => (
            <div
              key={ann.id}
              className={`rounded-xl border px-4 py-3 text-xs flex items-start gap-2.5 ${
                ann.severity === 'CRITICAL'
                  ? 'border-rose-500/45 bg-rose-950/60 text-rose-100'
                  : ann.severity === 'WARNING'
                  ? 'border-amber-500/45 bg-amber-950/60 text-amber-100'
                  : 'border-cyan-500/40 bg-cyan-950/50 text-cyan-100'
              }`}
            >
              <Megaphone className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold">{ann.title}</p>
                <p className="opacity-90">{ann.body}</p>
              </div>
            </div>
          ))}

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-5"
            >
              {activeTab === 'overview' && (
                loadingDashboard && !summary ? (
                  <div className="erp-glass rounded-2xl p-12 text-center text-sm text-slate-300">
                    Loading live school analytics from Firestore…
                  </div>
                ) : (
                  <SchoolDashboardView
                    summary={summary}
                    school={currentSchool}
                    onNavigate={(tab) => setActiveTab(tab)}
                    onUploadQuickDocument={handleQuickDocUpload}
                    onDownloadDocument={handleDownloadQuickDoc}
                    onOpenPaymentModal={() => setPaymentModalOpen(true)}
                  />
                )
              )}
              {activeTab === 'students' && <StudentsView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'admissions' && <AdmissionsView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'attendance' && <AttendanceView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'staff' && <StaffView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'roles' && <RolesMatrixView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'departments' && <DepartmentsView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'leave_hr' && <LeaveHrView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'org_chain' && <OrgChainView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'fees' && <FeesView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'payroll' && <PayrollView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'expenses' && <ExpensesFundsView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'reconciliation' && <ReconciliationView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'excel_import' && <ExcelImportView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'dept_transport' && (
                <ExecutiveDeptSummariesView session={session} authUser={authUser} mode="transport" notify={notify} onNavigate={(t) => setActiveTab(t)} />
              )}
              {activeTab === 'dept_hostel' && (
                <ExecutiveDeptSummariesView session={session} authUser={authUser} mode="hostel" notify={notify} onNavigate={(t) => setActiveTab(t)} />
              )}
              {activeTab === 'dept_academics' && (
                <ExecutiveDeptSummariesView session={session} authUser={authUser} mode="academics" notify={notify} onNavigate={(t) => setActiveTab(t)} />
              )}
              {activeTab === 'dept_inventory' && (
                <ExecutiveDeptSummariesView session={session} authUser={authUser} mode="inventory" notify={notify} onNavigate={(t) => setActiveTab(t)} />
              )}
              {activeTab === 'custom_fields' && <CustomFieldsView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'documents' && <DocumentsView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'calendar' && <CalendarView session={session} authUser={authUser} notify={notify} />}
              {activeTab === 'reports' && <ReportsAuditView session={session} authUser={authUser} />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Notifications & Announcements Modal */}
      <Modal
        open={notifOpen}
        title="School Notifications & Announcements"
        subtitle={session.schoolName}
        onClose={() => setNotifOpen(false)}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <form onSubmit={handlePublishAnnouncement} className="rounded-xl border border-[#244a82] bg-[#081530] p-3.5 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-400">Broadcast School Announcement</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                required
                placeholder="Announcement Title"
                value={announceForm.title}
                onChange={(e) => setAnnounceForm({ ...announceForm, title: e.target.value })}
                className="erp-input sm:col-span-2"
              />
              <select
                value={announceForm.category}
                onChange={(e) => setAnnounceForm({ ...announceForm, category: e.target.value })}
                className="erp-input"
              >
                <option value="ANNOUNCEMENT">General</option>
                <option value="FEE_REMINDER">Fee Reminder</option>
                <option value="EXAM_ALERT">Exam Alert</option>
                <option value="HOLIDAY">Holiday</option>
              </select>
            </div>
            <textarea
              required
              rows={2}
              placeholder="Write message for staff and parents…"
              value={announceForm.body}
              onChange={(e) => setAnnounceForm({ ...announceForm, body: e.target.value })}
              className="w-full rounded-xl border border-[#284f86] bg-[#061128] p-2.5 text-sm text-white"
            />
            <div className="flex justify-end">
              <button type="submit" className="erp-btn-primary">
                <Send className="w-3.5 h-3.5" /> Send Notification
              </button>
            </div>
          </form>

          <div className="space-y-2.5 max-h-[340px] overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">No notifications recorded for this school yet.</p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${
                    n.readAt ? 'border-[#1d3a6b] bg-[#08142e]/60' : 'border-cyan-500/40 bg-[#0b1f48]/90'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-white">{n.title}</span>
                      <StatusBadge status={n.category} />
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
                      }}
                      className="erp-btn-secondary text-xs !py-1 !px-2.5 shrink-0"
                    >
                      <CheckCheck className="w-3.5 h-3.5" /> Mark Read
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      {/* Subscription Payment Modal */}
      <Modal
        open={paymentModalOpen}
        title="Submit School Subscription Payment"
        subtitle="Verified by Super Admin"
        onClose={() => setPaymentModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmitSubscriptionPayment} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs text-slate-300 space-y-1">
              <span>Plan</span>
              <input className="erp-input" value={subPayForm.planName} onChange={(e) => setSubPayForm({ ...subPayForm, planName: e.target.value })} />
            </label>
            <label className="text-xs text-slate-300 space-y-1">
              <span>Billing Cycle</span>
              <select className="erp-input" value={subPayForm.billingCycle} onChange={(e) => setSubPayForm({ ...subPayForm, billingCycle: e.target.value })}>
                <option value="Monthly">Monthly</option>
                <option value="Quarterly">Quarterly</option>
                <option value="Yearly">Yearly</option>
              </select>
            </label>
            <label className="text-xs text-slate-300 space-y-1">
              <span>Amount (INR) *</span>
              <input required type="number" className="erp-input" value={subPayForm.amount} onChange={(e) => setSubPayForm({ ...subPayForm, amount: e.target.value })} />
            </label>
            <label className="text-xs text-slate-300 space-y-1">
              <span>Payment Mode</span>
              <select className="erp-input" value={subPayForm.paymentMode} onChange={(e) => setSubPayForm({ ...subPayForm, paymentMode: e.target.value })}>
                <option value="UPI">UPI</option>
                <option value="NEFT">NEFT / RTGS</option>
                <option value="IMPS">IMPS</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </label>
          </div>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>UTR / Transaction Reference *</span>
            <input required placeholder="Enter bank UTR number" className="erp-input" value={subPayForm.utr} onChange={(e) => setSubPayForm({ ...subPayForm, utr: e.target.value })} />
          </label>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Remarks</span>
            <input placeholder="Optional note for platform billing team" className="erp-input" value={subPayForm.remarks} onChange={(e) => setSubPayForm({ ...subPayForm, remarks: e.target.value })} />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPaymentModalOpen(false)} className="erp-btn-secondary">Cancel</button>
            <button type="submit" className="erp-btn-primary">
              <CreditCard className="w-4 h-4" /> Submit Payment Proof
            </button>
          </div>
        </form>
      </Modal>

      {/* School Profile & Settings Modal */}
      <Modal
        open={settingsOpen}
        title="School Profile & Institutional Settings"
        subtitle={`${session.schoolCode} · Verified Tenant`}
        onClose={() => setSettingsOpen(false)}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveSchoolProfile} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs text-slate-300 space-y-1 sm:col-span-2">
              <span>School Name *</span>
              <input required className="erp-input" value={schoolForm.name} onChange={(e) => setSchoolForm({ ...schoolForm, name: e.target.value })} />
            </label>
            <label className="text-xs text-slate-300 space-y-1">
              <span>Principal Name</span>
              <input className="erp-input" value={schoolForm.principalName} onChange={(e) => setSchoolForm({ ...schoolForm, principalName: e.target.value })} />
            </label>
            <label className="text-xs text-slate-300 space-y-1">
              <span>Contact Phone</span>
              <input className="erp-input" value={schoolForm.phone} onChange={(e) => setSchoolForm({ ...schoolForm, phone: e.target.value })} />
            </label>
            <label className="text-xs text-slate-300 space-y-1 sm:col-span-2">
              <span>Official School Email</span>
              <input type="email" className="erp-input" value={schoolForm.email} onChange={(e) => setSchoolForm({ ...schoolForm, email: e.target.value })} />
            </label>
            <label className="text-xs text-slate-300 space-y-1 sm:col-span-2">
              <span>Street Address</span>
              <input className="erp-input" value={schoolForm.address} onChange={(e) => setSchoolForm({ ...schoolForm, address: e.target.value })} />
            </label>
            <label className="text-xs text-slate-300 space-y-1">
              <span>City</span>
              <input className="erp-input" value={schoolForm.city} onChange={(e) => setSchoolForm({ ...schoolForm, city: e.target.value })} />
            </label>
            <label className="text-xs text-slate-300 space-y-1">
              <span>State & PIN</span>
              <div className="grid grid-cols-2 gap-2">
                <input className="erp-input" placeholder="State" value={schoolForm.state} onChange={(e) => setSchoolForm({ ...schoolForm, state: e.target.value })} />
                <input className="erp-input" placeholder="PIN" value={schoolForm.postalCode} onChange={(e) => setSchoolForm({ ...schoolForm, postalCode: e.target.value })} />
              </div>
            </label>
          </div>

          {moduleConfig && (
            <div className="rounded-xl border border-[#244a82] bg-[#081530] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-xs font-bold uppercase tracking-wider text-cyan-400">
                  Enabled Optional Modules & Portals
                </p>
                <span className="text-[11px] text-slate-400">
                  Plan: <b className="text-white">{currentSchool?.planName || 'Standard'}</b>
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                {OPTIONAL_PORTAL_MODULES.map((mod) => {
                  const allowedByPlan = moduleConfig.planAllowed.includes(mod.key);
                  const checked = enabledModulesDraft.includes(mod.key) && allowedByPlan;
                  return (
                    <label
                      key={mod.key}
                      className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-xs ${
                        allowedByPlan
                          ? 'border-[#1f4276] bg-[#061128] cursor-pointer hover:border-cyan-400/50'
                          : 'border-[#182f57] bg-[#050d1e] opacity-60 cursor-not-allowed'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!allowedByPlan}
                        checked={checked}
                        onChange={(e) => {
                          if (!allowedByPlan) return;
                          setEnabledModulesDraft((prev) =>
                            e.target.checked ? Array.from(new Set([...prev, mod.key])) : prev.filter((k) => k !== mod.key),
                          );
                        }}
                        className="mt-0.5 rounded border-[#315d99] bg-[#071530] text-cyan-400"
                      />
                      <span className="space-y-0.5">
                        <span className="block font-semibold text-white">
                          {mod.label}
                          {!allowedByPlan && (
                            <span className="ml-1.5 text-[10px] text-amber-300 font-normal">(Included in higher plan)</span>
                          )}
                        </span>
                        <span className="block text-[10px] text-slate-400 leading-snug">{mod.description}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSettingsOpen(false)} className="erp-btn-secondary">Cancel</button>
            <button type="submit" disabled={savingSettings} className="erp-btn-primary">
              {savingSettings ? 'Saving…' : 'Save School Settings'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Platform Support Tickets Modal */}
      <Modal
        open={supportOpen}
        title="Platform Support & Helpdesk"
        subtitle={`${session.schoolName} · Direct to Super Admin`}
        onClose={() => setSupportOpen(false)}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <form onSubmit={handleSubmitSupportTicket} className="rounded-xl border border-[#244a82] bg-[#081530] p-3.5 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-400">Raise New Support Ticket</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                required
                placeholder="Subject (e.g. Plan upgrade, UTR check)"
                value={ticketForm.subject}
                onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
                className="erp-input sm:col-span-3"
              />
              <select
                value={ticketForm.category}
                onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}
                className="erp-input sm:col-span-2"
              >
                <option>Billing & Subscription</option>
                <option>Account & Credentials</option>
                <option>Module Configuration</option>
                <option>Technical Issue</option>
              </select>
              <select
                value={ticketForm.priority}
                onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value as SupportTicket['priority'] })}
                className="erp-input"
              >
                <option value="LOW">Low Priority</option>
                <option value="MEDIUM">Medium Priority</option>
                <option value="HIGH">High Priority</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
            <textarea
              required
              rows={3}
              placeholder="Describe your request or issue…"
              value={ticketForm.description}
              onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
              className="w-full rounded-xl border border-[#284f86] bg-[#061128] p-2.5 text-sm text-white"
            />
            <div className="flex justify-end">
              <button type="submit" disabled={supportBusy} className="erp-btn-primary">
                <Send className="w-3.5 h-3.5" /> {supportBusy ? 'Submitting…' : 'Submit Ticket'}
              </button>
            </div>
          </form>

          <div className="space-y-2.5 max-h-[300px] overflow-y-auto">
            {tickets.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-5">No support tickets submitted by this school yet.</p>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="rounded-xl border border-[#1f4276] bg-[#08142e]/85 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white">{t.subject}</span>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={t.priority} />
                      <StatusBadge status={t.status} />
                    </div>
                  </div>
                  <p className="text-xs text-slate-300">{t.description}</p>
                  {t.resolutionSummary && (
                    <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/35 px-2.5 py-1.5 text-xs text-emerald-200">
                      <b>Platform Response:</b> {t.resolutionSummary}
                    </div>
                  )}
                  <p className="text-[10px] text-slate-400">
                    {t.category} · {new Date(tsToIso(t.createdAt)).toLocaleString('en-IN')}
                    {t.assignedTo ? ` · Assigned: ${t.assignedTo}` : ''}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      {toast && <FeedbackToast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
}
