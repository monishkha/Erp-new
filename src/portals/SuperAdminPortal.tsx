import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  BedDouble,
  Bell,
  BellRing,
  Building2,
  Bus,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  CreditCard,
  Crown,
  Database,
  Download,
  Eye,
  FileText,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Layers,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Mail,
  Menu,
  Moon,
  PauseCircle,
  Pencil,
  Phone,
  PlayCircle,
  Plus,
  Receipt,
  RefreshCw,
  School,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  TrendingUp,
  UserPlus,
  UserRound,
  Users,
  Wallet,
  Wand2,
  X,
  XCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import '../styles/super-admin.css';
import {
  createSchoolWithAdmin,
  generateTempPasswordFromServer,
  getPlatformSettings,
  getSchoolOverviewCounts,
  listPayments,
  listPlatformAuditLogs,
  listPlatformNotifications,
  listSchools,
  listSubscriptionHistory,
  listSubscriptionPlans,
  manageSchoolSubscription,
  markNotificationRead,
  reconcilePlatformPayment,
  resetSchoolAdminCredentialsBySuperAdmin,
  savePlatformSettings,
  saveSubscriptionPlan,
  tsToIso,
  updateSchoolStatus,
  verifyPlatformPayment,
} from '../lib/erpDb';
import {
  PlatformAuditLog,
  PlatformNotification,
  PlatformPayment,
  PlatformSettings,
  SchoolRecord,
  SubscriptionHistoryEntry,
  SubscriptionPlan,
} from '../lib/types';
import { computePlatformMetrics, enforceUnlimitedPlanPolicy, PlatformMetricsSummary } from '../lib/platformAnalytics';
import { downloadCsv, generateSubscriptionInvoicePdf } from '../lib/exports';
import { CampusGlowSvg, ConfirmDialog } from '../components/UiPrimitives';
import { usePlatformTheme } from '../lib/useTheme';
import {
  EditSchoolModal,
  ManageSubscriptionModal,
  PaymentDecisionModal,
  RecordPaymentModal,
  TempCredentialsModal,
} from './super-admin/SuperAdminModals';
import {
  AdminRosterSection,
  AnnouncementsSection,
  DiagnosticsSection,
  SecurityCenterSection,
  SupportTicketsSection,
} from './super-admin/SuperAdminControlViews';

const indiaCities: Record<string, string[]> = {
  'Andaman and Nicobar Islands': ['Port Blair'],
  'Andhra Pradesh': ['Amaravati', 'Visakhapatnam', 'Vijayawada', 'Tirupati'],
  'Arunachal Pradesh': ['Itanagar', 'Tawang', 'Pasighat'],
  Assam: ['Dispur', 'Guwahati', 'Dibrugarh', 'Silchar'],
  Bihar: ['Patna', 'Gaya', 'Bhagalpur', 'Muzaffarpur'],
  Chandigarh: ['Chandigarh'],
  Chhattisgarh: ['Raipur', 'Bilaspur', 'Durg'],
  'Dadra and Nagar Haveli and Daman and Diu': ['Daman', 'Silvassa'],
  Delhi: ['New Delhi', 'Delhi'],
  Goa: ['Panaji', 'Margao', 'Vasco da Gama'],
  Gujarat: ['Gandhinagar', 'Ahmedabad', 'Surat', 'Vadodara', 'Rajkot'],
  Haryana: ['Chandigarh', 'Gurugram', 'Faridabad', 'Panipat'],
  'Himachal Pradesh': ['Shimla', 'Dharamshala', 'Manali'],
  'Jammu and Kashmir': ['Srinagar', 'Jammu'],
  Jharkhand: ['Ranchi', 'Jamshedpur', 'Dhanbad'],
  Karnataka: ['Bengaluru', 'Mysuru', 'Mangaluru', 'Hubballi'],
  Kerala: ['Thiruvananthapuram', 'Kochi', 'Kozhikode', 'Thrissur'],
  Ladakh: ['Leh', 'Kargil'],
  Lakshadweep: ['Kavaratti'],
  'Madhya Pradesh': ['Bhopal', 'Indore', 'Jabalpur', 'Gwalior'],
  Maharashtra: ['Mumbai', 'Pune', 'Nagpur', 'Nashik', 'Chhatrapati Sambhajinagar'],
  Manipur: ['Imphal'],
  Meghalaya: ['Shillong'],
  Mizoram: ['Aizawl'],
  Nagaland: ['Kohima', 'Dimapur'],
  Odisha: ['Bhubaneswar', 'Cuttack', 'Rourkela'],
  Puducherry: ['Puducherry'],
  Punjab: ['Chandigarh', 'Ludhiana', 'Amritsar', 'Jalandhar'],
  Rajasthan: ['Jaipur', 'Jodhpur', 'Udaipur', 'Ajmer', 'Kota'],
  Sikkim: ['Gangtok'],
  'Tamil Nadu': ['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli'],
  Telangana: ['Hyderabad', 'Warangal', 'Nizamabad'],
  Tripura: ['Agartala'],
  'Uttar Pradesh': ['Lucknow', 'Kanpur', 'Varanasi', 'Agra', 'Prayagraj', 'Noida'],
  Uttarakhand: ['Dehradun', 'Haridwar', 'Haldwani'],
  'West Bengal': ['Kolkata', 'Siliguri', 'Asansol'],
};
const indiaStates = Object.keys(indiaCities);

const navGroups: Array<{
  section: string;
  items: Array<[string, React.ComponentType<{ size?: number }>, string?]>;
}> = [
  {
    section: 'PLATFORM',
    items: [
      ['Dashboard', LayoutDashboard],
      ['Schools', School],
      ['Subscriptions', Layers],
      ['Payments & UTR', CreditCard],
      ['Revenue & Reports', BarChart3],
      ['Users & Admins', Users],
      ['Permissions', ShieldCheck],
      ['Plans & Pricing', Crown],
    ],
  },
  {
    section: 'SYSTEM',
    items: [
      ['Notifications', BellRing],
      ['Support & Tickets', HelpCircle],
      ['Audit Logs', ScrollText],
      ['System Logs', Activity],
      ['Backup & Restore', Database],
      ['Settings', Settings],
    ],
  },
];

const money = (n: number | string | null | undefined) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

interface MappedSchool {
  id: string;
  recordId: string;
  name: string;
  city: string;
  students: number;
  teachers: number;
  plan: string;
  billing: string;
  renewal: string;
  status: string;
  rawStatus: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
  daysLeft: number | null;
  amount: number;
  admin: string;
  adminEmail: string;
  email: string;
  phone: string;
  type: string;
  createdAt: string;
  raw: SchoolRecord;
}

function mapSchool(s: SchoolRecord): MappedSchool {
  const endsAt = s.subscriptionEndsAt ? new Date(s.subscriptionEndsAt) : null;
  const daysLeft = endsAt ? Math.ceil((endsAt.getTime() - Date.now()) / 86_400_000) : Infinity;
  let status = 'Active';
  if (s.status === 'SUSPENDED') status = 'Suspended';
  else if (s.status === 'ARCHIVED') status = 'Archived';
  else if (s.subscriptionStatus === 'SUSPENDED') status = 'Suspended';
  else if (s.subscriptionStatus === 'EXPIRED' || (endsAt && daysLeft < 0)) status = 'Expired';
  else if (s.subscriptionStatus === 'TRIALING') status = 'Trial';
  else if (endsAt && daysLeft <= 7) status = 'Expiring Soon';
  return {
    id: s.registrationNo,
    recordId: s.id,
    name: s.name,
    city: `${s.city || ''}${s.city && s.state ? ', ' : ''}${s.state || ''}` || '—',
    students: s.studentCount || 0,
    teachers: s.teacherCount || 0,
    plan: s.planName || 'Unassigned',
    billing: s.billingCycle || '—',
    renewal: endsAt ? endsAt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—',
    status,
    rawStatus: s.status,
    daysLeft: endsAt ? daysLeft : null,
    amount: Number(s.planPrice || 0),
    admin: s.primaryAdminName || '—',
    adminEmail: s.primaryAdminEmail || '—',
    email: s.email || '—',
    phone: s.phone || '—',
    type: s.type || 'CBSE',
    createdAt: new Date(tsToIso(s.createdAt)).toLocaleDateString('en-IN'),
    raw: s,
  };
}

export function SuperAdminPortal({
  authUser,
  onLogout,
  onSwitchPortal,
}: {
  authUser: User;
  onLogout: () => Promise<void>;
  onSwitchPortal: (portal: 'launcher' | 'school' | 'staff' | 'parent', schoolId?: string) => void;
}) {
  const [page, setPage] = useState('Dashboard');
  const pageHistory = useRef<string[]>([]);
  const { theme, toggleTheme } = usePlatformTheme();
  const [rawSchools, setRawSchools] = useState<SchoolRecord[]>([]);
  const [payments, setPayments] = useState<PlatformPayment[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [subHistory, setSubHistory] = useState<SubscriptionHistoryEntry[]>([]);
  const [notifications, setNotifications] = useState<PlatformNotification[]>([]);
  const [auditLogs, setAuditLogs] = useState<PlatformAuditLog[]>([]);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings | null>(null);
  const [openTicketCount, setOpenTicketCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [planFilter, setPlanFilter] = useState('All Plans');
  const [stateFilter, setStateFilter] = useState('All States');
  const [modal, setModal] = useState('');
  const [selected, setSelected] = useState<MappedSchool | null>(null);
  const [mobile, setMobile] = useState(false);
  const [cycle, setCycle] = useState('Monthly');
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [schoolModalError, setSchoolModalError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<{ school: MappedSchool; nextStatus: 'ACTIVE' | 'SUSPENDED' } | null>(null);
  const [editSchoolModal, setEditSchoolModal] = useState<SchoolRecord | null>(null);
  const [manageSubModal, setManageSubModal] = useState<SchoolRecord | null>(null);
  const [recordPaymentOpen, setRecordPaymentOpen] = useState(false);
  const [paymentDecisionTarget, setPaymentDecisionTarget] = useState<{
    payment: PlatformPayment;
    decision: 'REJECTED' | 'FAILED' | 'REFUNDED';
  } | null>(null);
  const [tempCredsModal, setTempCredsModal] = useState<{
    schoolName: string;
    email: string;
    tempPassword: string;
    title?: string;
  } | null>(null);

  const emptySchoolForm = {
    name: '',
    reg: '',
    type: 'CBSE',
    address: '',
    city: '',
    state: '',
    pin: '',
    phone: '',
    email: '',
    principal: '',
    students: '',
    teachers: '',
    plan: 'Pro',
    billing: 'Monthly' as 'Monthly' | 'Quarterly' | 'Yearly',
    amount: '15000',
    trialDays: '14',
    discountPercent: '0',
    adminName: '',
    adminEmail: '',
    adminPhone: '',
    adminPassword: '',
  };
  const [schoolForm, setSchoolForm] = useState(emptySchoolForm);

  const notify = (t: string, type?: 'success' | 'error') => {
    const inferred: 'success' | 'error' =
      type ||
      (/\b(error|failed|unable|could not|missing|insufficient|permission|invalid|must be|required|denied|violation)\b/i.test(t)
        ? 'error'
        : 'success');
    setToast({ msg: t, type: inferred });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === t ? null : prev));
    }, 4200);
  };

  async function refreshAll() {
    setLoading(true);
    try {
      const [sList, pList, plList, hList, nList, aList, cfg] = await Promise.all([
        listSchools(authUser),
        listPayments(authUser),
        listSubscriptionPlans(authUser),
        listSubscriptionHistory(authUser).catch(() => []),
        listPlatformNotifications(authUser),
        listPlatformAuditLogs(),
        getPlatformSettings(),
      ]);
      setRawSchools(sList);
      setPayments(pList);
      setPlans(plList);
      setSubHistory(hList);
      setNotifications(nList);
      setAuditLogs(aList);
      setPlatformSettings(cfg);
      if (selected) {
        const refreshedSel = sList.find((s) => s.id === selected.recordId);
        if (refreshedSel) setSelected(mapSchool(refreshedSel));
      }
    } catch (e: any) {
      notify(e?.message || 'Unable to load platform data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshAll();
  }, [authUser.uid]);

  const schools = useMemo(() => rawSchools.map(mapSchool), [rawSchools]);
  const metrics = useMemo(() => computePlatformMetrics(rawSchools, payments), [rawSchools, payments]);

  const mappedPayments = useMemo(
    () =>
      payments.map((p) => ({
        raw: p,
        id: p.id,
        schoolId: p.schoolId,
        school: p.schoolName || '—',
        plan: p.planName || '—',
        amount: Number(p.amount || 0),
        utr: p.utr,
        invoiceNumber: p.invoiceNumber || p.receiptNumber || `INV-${p.id.slice(-6).toUpperCase()}`,
        method: p.paymentMode,
        submittedAt: tsToIso(p.submittedAt),
        submitted: new Date(tsToIso(p.submittedAt)).toLocaleString('en-IN'),
        status:
          p.status === 'PENDING'
            ? 'Pending'
            : p.status === 'VERIFIED'
              ? 'Verified'
              : p.status === 'REJECTED'
                ? 'Rejected'
                : p.status === 'FAILED'
                  ? 'Failed'
                  : p.status === 'REFUNDED'
                    ? 'Refunded'
                    : p.status,
        billing: p.billingCycle || '—',
        reconciled: Boolean(p.reconciledAt),
      })),
    [payments],
  );

  // Derived analytics directly from Firestore records (never fake)
  const revenueSeries = useMemo(() => {
    const months: Array<{ m: string; key: string; v: number }> = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        m: d.toLocaleDateString('en-US', { month: 'short' }),
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        v: 0,
      });
    }
    for (const p of payments) {
      if (p.status !== 'VERIFIED') continue;
      const k = tsToIso(p.submittedAt).slice(0, 7);
      const slot = months.find((m) => m.key === k);
      if (slot) slot.v += Number(p.amount || 0);
    }
    return months;
  }, [payments]);

  const schoolGrowthSeries = useMemo(() => {
    const months: Array<{ m: string; key: string; schools: number }> = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        m: d.toLocaleDateString('en-US', { month: 'short' }),
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        schools: 0,
      });
    }
    for (const s of rawSchools) {
      const k = tsToIso(s.createdAt).slice(0, 7);
      const slot = months.find((m) => m.key === k);
      if (slot) slot.schools += 1;
    }
    return months;
  }, [rawSchools]);

  const recentActivities = useMemo(
    () =>
      auditLogs.slice(0, 6).map((a) => ({
        id: a.id,
        text: `${a.action.replace(/_/g, ' ')} (${a.schoolName || a.targetType})`,
        actor: a.actorName || 'Super Admin',
        createdAt: tsToIso(a.createdAt),
      })),
    [auditLogs],
  );

  const revenueByPlan = useMemo(() => {
    return plans.map((plan) => {
      const rev = payments
        .filter((p) => p.status === 'VERIFIED' && p.planName === plan.name)
        .reduce((sum, p) => sum + Number(p.amount || 0), 0);
      return {
        id: plan.id,
        name: plan.name,
        billingCycle: plan.billingCycle,
        revenue: rev,
      };
    });
  }, [plans, payments]);

  const filtered = useMemo(
    () =>
      schools.filter(
        (s) =>
          (filter === 'All' || s.status === filter) &&
          (planFilter === 'All Plans' || s.plan === planFilter) &&
          (stateFilter === 'All States' || s.city.endsWith(`, ${stateFilter}`)) &&
          `${s.name} ${s.id} ${s.city} ${s.admin}`.toLowerCase().includes(query.toLowerCase()),
      ),
    [schools, filter, planFilter, stateFilter, query],
  );

  const go = (p: string) => {
    if (p !== page) pageHistory.current.push(page);
    setPage(p);
    setMobile(false);
    setQuery('');
  };

  const goBack = () => {
    const previous = pageHistory.current.pop();
    if (previous) {
      setPage(previous);
      setMobile(false);
      setQuery('');
    }
  };

  const addSchool = async () => {
    setSchoolModalError('');
    const missing: string[] = [];
    if (!schoolForm.name.trim()) missing.push('School Name');
    if (!schoolForm.reg.trim()) missing.push('Registration Number');
    if (!schoolForm.address.trim()) missing.push('Address');
    if (!schoolForm.city.trim()) missing.push('City');
    if (!schoolForm.state) missing.push('State');
    if (!schoolForm.email.trim()) missing.push('School Email');
    if (!schoolForm.adminName.trim()) missing.push('Admin Full Name');
    if (!schoolForm.adminEmail.trim()) missing.push('Admin Email');
    if (!schoolForm.adminPassword.trim()) missing.push('Temporary Password');

    if (missing.length > 0) {
      const msg = `Please complete required field(s): ${missing.join(', ')}.`;
      setSchoolModalError(msg);
      notify(msg);
      return;
    }
    if (!/^[0-9]{10}$/.test(schoolForm.phone) || !/^[0-9]{10}$/.test(schoolForm.adminPhone)) {
      const msg = 'School Phone and Admin Phone must each be valid 10-digit numbers.';
      setSchoolModalError(msg);
      notify(msg);
      return;
    }
    if (!/^[0-9]{6}$/.test(schoolForm.pin)) {
      const msg = 'PIN Code must be a valid 6-digit number.';
      setSchoolModalError(msg);
      notify(msg);
      return;
    }
    if (schoolForm.adminPassword.length < 10) {
      const msg = 'Temporary password must be at least 10 characters (or click "Generate Strong").';
      setSchoolModalError(msg);
      notify(msg);
      return;
    }
    setSaving(true);
    const provisionedAdminEmail = schoolForm.adminEmail.trim().toLowerCase();
    const provisionedTempPassword = schoolForm.adminPassword;
    try {
      const created = await createSchoolWithAdmin(authUser, {
        registrationNo: schoolForm.reg,
        name: schoolForm.name,
        type: schoolForm.type,
        address: schoolForm.address,
        city: schoolForm.city,
        state: schoolForm.state,
        postalCode: schoolForm.pin,
        phone: `+91${schoolForm.phone}`,
        email: schoolForm.email,
        principalName: schoolForm.principal || schoolForm.adminName,
        studentCount: Number(schoolForm.students) || 0,
        teacherCount: Number(schoolForm.teachers) || 0,
        planName: schoolForm.plan,
        billingCycle: schoolForm.billing,
        planPrice: Number(schoolForm.amount) || 0,
        trialDays: Number(schoolForm.trialDays) || 0,
        discountPercent: Number(schoolForm.discountPercent) || 0,
        adminName: schoolForm.adminName,
        adminEmail: provisionedAdminEmail,
        adminPhone: `+91${schoolForm.adminPhone}`,
        adminPassword: provisionedTempPassword,
      });
      await refreshAll();
      setSelected(mapSchool(created));
      setModal('');
      setSchoolModalError('');
      setSchoolForm(emptySchoolForm);
      go('Schools');
      setTempCredsModal({
        title: 'School & Primary Admin Provisioned',
        schoolName: created.name,
        email: provisionedAdminEmail,
        tempPassword: provisionedTempPassword,
      });
      notify('School, primary School Admin, and subscription saved.');
    } catch (error: any) {
      let friendly = error?.message || 'Could not save the school. Please try again.';
      try {
        const parsed = JSON.parse(friendly);
        if (parsed?.error) friendly = parsed.error;
      } catch {
        // use plain message
      }
      setSchoolModalError(friendly);
      notify(friendly);
    } finally {
      setSaving(false);
    }
  };

  const verify = async (paymentRow: (typeof mappedPayments)[number], status: 'Verified' | 'Rejected') => {
    try {
      await verifyPlatformPayment(authUser, paymentRow.raw, status === 'Verified' ? 'VERIFIED' : 'REJECTED');
      await refreshAll();
      notify(`Payment ${status.toLowerCase()} and audit record saved.`);
    } catch (error: any) {
      notify(error?.message || 'Payment verification failed.');
    }
  };

  const toggleSchoolStatus = async () => {
    if (!confirmTarget) return;
    setSaving(true);
    try {
      await updateSchoolStatus(authUser, confirmTarget.school.recordId, confirmTarget.nextStatus, confirmTarget.school.name);
      await refreshAll();
      if (selected?.recordId === confirmTarget.school.recordId) {
        setSelected((prev) =>
          prev
            ? {
                ...prev,
                rawStatus: confirmTarget.nextStatus,
                status: confirmTarget.nextStatus === 'ACTIVE' ? 'Active' : 'Suspended',
              }
            : null,
        );
      }
      notify(`School ${confirmTarget.school.name} is now ${confirmTarget.nextStatus.toLowerCase()}.`);
      setConfirmTarget(null);
    } catch (e: any) {
      notify(e?.message || 'Unable to change school status.');
    } finally {
      setSaving(false);
    }
  };

  const userName = authUser.displayName || 'Super Admin';
  const initials = userName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="sa-portal-root">
      <div className={`app-shell ${theme === 'light' ? 'theme-light' : ''}`}>
        <aside className={`sidebar ${mobile ? 'show' : ''}`}>
          <div className="brand">
            <div className="brand-mark">
              <GraduationCap size={26} />
            </div>
            <div>
              <b>School Office Suite</b>
              <small>Super Admin Platform</small>
            </div>
            <button className="mobile-close" onClick={() => setMobile(false)} aria-label="Close menu">
              <X />
            </button>
          </div>
          {navGroups.map((group) => (
            <div className="nav-group" key={group.section}>
              <label>{group.section}</label>
              {group.items.map(([name, Icon, badge]) => (
                <button
                  key={name}
                  className={`nav-item ${page === name ? 'active' : ''}`}
                  onClick={() => go(name)}
                >
                  <Icon size={18} />
                  <span>{name}</span>
                  {badge && <em>{badge}</em>}
                </button>
              ))}
            </div>
          ))}
          <div className="sidebar-art">
            <div className="orbit o1" />
            <CampusGlowSvg className="school-art-image" />
            <div className="art-caption">
              One platform
              <br />
              <b>Multiple Schools</b>
            </div>
          </div>
          <div className="side-version">v1.0.0 &nbsp; • &nbsp; Super Admin</div>
        </aside>

        <main className="main-area">
          <header className="topbar">
            <button className="hamb" onClick={() => setMobile(!mobile)} aria-label="Toggle navigation">
              <Menu />
            </button>
            <div className="page-heading">
              <button
                className="back-btn"
                type="button"
                onClick={goBack}
                disabled={!pageHistory.current.length}
                title={pageHistory.current.length ? `Back to ${pageHistory.current[pageHistory.current.length - 1]}` : 'No previous page'}
              >
                <ChevronLeft size={14} aria-hidden="true" />
                <span>Back</span>
              </button>
              <div className="crown">
                <Crown size={28} />
              </div>
              <div>
                <h1>{page === 'Dashboard' ? 'Super Admin Dashboard' : page}</h1>
                <p>{pageSubtitle(page)}</p>
              </div>
            </div>
            <div className="top-actions">
              <div className="global-search">
                <Search size={16} />
                <input
                  placeholder="Search schools, admins, UTR, payments..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <kbd>Ctrl K</kbd>
              </div>
              <button
                className="back-btn"
                type="button"
                onClick={() => onSwitchPortal('launcher')}
                title="Switch portal"
              >
                Portals
              </button>
              <button
                className="icon-btn theme-toggle"
                type="button"
                onClick={toggleTheme}
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              >
                {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
              </button>
              <button className="icon-btn" onClick={() => go('Notifications')} aria-label="Open notifications">
                <Bell size={19} />
                {notifications.some((n) => !n.readAt) && <i />}
              </button>
              <button className="icon-btn help-btn" type="button" onClick={() => refreshAll()} title="Refresh platform data">
                <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
              </button>
              <div className="profile">
                <span className="avatar">{initials || 'SA'}</span>
                <span>
                  <b>{userName}</b>
                  <small>{authUser.email || 'Platform Owner'}</small>
                </span>
                <ChevronDown size={15} />
              </div>
              <button className="logout-btn" type="button" onClick={onLogout} aria-label="Sign out" title="Sign out">
                <LogOut size={17} />
              </button>
            </div>
          </header>

          <div className="content">
            {page === 'Dashboard' && (
              <Dashboard
                schools={schools}
                metrics={metrics}
                payments={mappedPayments}
                revenueSeries={revenueSeries}
                recentActivities={recentActivities}
                schoolGrowthSeries={schoolGrowthSeries}
                openTicketCount={openTicketCount}
                cycle={cycle}
                setCycle={setCycle}
                theme={theme}
                go={go}
                setSelected={setSelected}
                setModal={setModal}
              />
            )}
            {page === 'Schools' && (
              <SchoolsPage
                schools={filtered}
                all={schools}
                query={query}
                setQuery={setQuery}
                filter={filter}
                setFilter={setFilter}
                planFilter={planFilter}
                setPlanFilter={setPlanFilter}
                stateFilter={stateFilter}
                setStateFilter={setStateFilter}
                setSelected={setSelected}
                setModal={setModal}
                go={go}
                onEdit={(s: MappedSchool) => setEditSchoolModal(s.raw)}
                onResetAdmin={async (s: MappedSchool) => {
                  try {
                    const res = await resetSchoolAdminCredentialsBySuperAdmin(authUser, s.raw);
                    await refreshAll();
                    setTempCredsModal({
                      title: 'Admin Credentials Reset',
                      schoolName: s.name,
                      email: res.email,
                      tempPassword: res.tempPassword,
                    });
                  } catch (err: any) {
                    notify(err?.message || 'Unable to reset School Admin credentials.', 'error');
                  }
                }}
                onToggleStatus={(s: MappedSchool) =>
                  setConfirmTarget({
                    school: s,
                    nextStatus: s.rawStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                  })
                }
              />
            )}
            {page === 'School Profile' && (
              <SchoolProfile
                school={selected}
                authUser={authUser}
                auditLogs={auditLogs}
                subHistory={subHistory}
                go={go}
                onEdit={(s) => setEditSchoolModal(s.raw)}
                onManageSubscription={(s) => setManageSubModal(s.raw)}
                onResetAdmin={async (s) => {
                  try {
                    const res = await resetSchoolAdminCredentialsBySuperAdmin(authUser, s.raw);
                    await refreshAll();
                    setTempCredsModal({
                      title: 'Admin Credentials Reset',
                      schoolName: s.name,
                      email: res.email,
                      tempPassword: res.tempPassword,
                    });
                  } catch (err: any) {
                    notify(err?.message || 'Unable to reset admin credentials.', 'error');
                  }
                }}
                onSendReminder={async (s) => {
                  try {
                    await manageSchoolSubscription(authUser, s.raw, { action: 'REMINDER_SENT', notes: 'Renewal reminder dispatched from school profile.' });
                    await refreshAll();
                    notify(`Renewal reminder dispatched to ${s.name}.`);
                  } catch (err: any) {
                    notify(err?.message || 'Unable to send renewal reminder.', 'error');
                  }
                }}
                onToggleStatus={(s: MappedSchool) =>
                  setConfirmTarget({
                    school: s,
                    nextStatus: s.rawStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                  })
                }
                onOpenSchoolPortal={(s) => onSwitchPortal('school', s.recordId)}
              />
            )}
            {page === 'Subscriptions' && (
              <Subscriptions
                schools={schools}
                plans={plans}
                payments={mappedPayments}
                subHistory={subHistory}
                metrics={metrics}
                revenueSeries={revenueSeries}
                theme={theme}
                go={go}
                onManage={(s: MappedSchool) => setManageSubModal(s.raw)}
                onRemind={async (s: MappedSchool) => {
                  try {
                    await manageSchoolSubscription(authUser, s.raw, { action: 'REMINDER_SENT', notes: 'Renewal reminder sent from Subscription Manager.' });
                    await refreshAll();
                    notify(`Renewal reminder sent to ${s.name}.`);
                  } catch (err: any) {
                    notify(err?.message || 'Unable to send renewal reminder.', 'error');
                  }
                }}
              />
            )}
            {page === 'Payments & UTR' && (
              <Payments
                payments={mappedPayments}
                schools={schools}
                metrics={metrics}
                verify={verify}
                onOpenRecordModal={() => setRecordPaymentOpen(true)}
                onOpenDecisionModal={(payment: PlatformPayment, decision: 'REJECTED' | 'FAILED' | 'REFUNDED') =>
                  setPaymentDecisionTarget({ payment, decision })
                }
                onReconcile={async (payment: PlatformPayment) => {
                  try {
                    await reconcilePlatformPayment(authUser, payment);
                    await refreshAll();
                    notify(`Payment ${payment.utr} reconciled.`);
                  } catch (err: any) {
                    notify(err?.message || 'Unable to reconcile payment.', 'error');
                  }
                }}
                onDownloadInvoice={(payment: PlatformPayment) =>
                  generateSubscriptionInvoicePdf({
                    platformName: platformSettings?.platformName || 'School Office Suite',
                    invoiceNumber: payment.invoiceNumber || payment.receiptNumber || payment.id,
                    receiptNumber: payment.receiptNumber,
                    schoolName: payment.schoolName,
                    planName: payment.planName || 'Standard',
                    billingCycle: payment.billingCycle || 'Monthly',
                    amount: payment.amount,
                    discountAmount: payment.discountAmount,
                    utr: payment.utr,
                    paymentMode: payment.paymentMode,
                    status: payment.status,
                    submittedAt: new Date(tsToIso(payment.submittedAt)).toLocaleString('en-IN'),
                    verifiedAt: payment.verifiedAt ? new Date(payment.verifiedAt).toLocaleString('en-IN') : undefined,
                    remarks: payment.remarks,
                  })
                }
                query={query}
                setQuery={setQuery}
              />
            )}
            {page === 'Revenue & Reports' && (
              <Reports
                schools={schools}
                payments={mappedPayments}
                metrics={metrics}
                revenueSeries={revenueSeries}
                revenueByPlan={revenueByPlan}
                theme={theme}
              />
            )}
            {page === 'Users & Admins' && (
              <AdminRosterSection
                authUser={authUser}
                schools={rawSchools}
                auditLogs={auditLogs}
                onRevealCreds={setTempCredsModal}
                onRefresh={refreshAll}
                notify={notify}
              />
            )}
            {page === 'Permissions' && (
              <>
                <Permissions schools={schools} />
                <SecurityCenterSection authUser={authUser} notify={notify} />
              </>
            )}
            {page === 'Plans & Pricing' && (
              <Plans authUser={authUser} plans={plans} schools={schools} onRefresh={refreshAll} notify={notify} />
            )}
            {page === 'Notifications' && (
              <>
                <AnnouncementsSection authUser={authUser} schools={rawSchools} notify={notify} />
                <Notifications
                  notifications={notifications}
                  markRead={async (id) => {
                    try {
                      await markNotificationRead(id);
                      await refreshAll();
                    } catch (error: any) {
                      notify(error?.message || 'Unable to update notification.');
                    }
                  }}
                />
              </>
            )}
            {page === 'Support & Tickets' && (
              <SupportTicketsSection
                authUser={authUser}
                schools={rawSchools}
                notify={notify}
                onCountChange={setOpenTicketCount}
              />
            )}
            {page === 'Audit Logs' && <Logs events={auditLogs} />}
            {page === 'System Logs' && <DiagnosticsSection authUser={authUser} notify={notify} />}
            {page === 'Backup & Restore' && <Backup schools={rawSchools} payments={payments} plans={plans} />}
            {page === 'Settings' && (
              <SettingsPage
                authUser={authUser}
                settings={platformSettings}
                onSaved={refreshAll}
                notify={notify}
              />
            )}
          </div>
        </main>

        {modal === 'school' && (
          <CreateSchoolModal
            close={() => {
              setSchoolModalError('');
              setModal('');
            }}
            authUser={authUser}
            plans={plans}
            schoolForm={schoolForm}
            setSchoolForm={setSchoolForm}
            addSchool={addSchool}
            saving={saving}
            errorMessage={schoolModalError}
            notify={notify}
          />
        )}

        <EditSchoolModal
          authUser={authUser}
          school={editSchoolModal}
          states={indiaStates}
          onClose={() => setEditSchoolModal(null)}
          onSaved={refreshAll}
          notify={notify}
        />

        <ManageSubscriptionModal
          authUser={authUser}
          school={manageSubModal}
          plans={plans}
          onClose={() => setManageSubModal(null)}
          onSaved={refreshAll}
          notify={notify}
        />

        <RecordPaymentModal
          authUser={authUser}
          schools={rawSchools}
          plans={plans}
          open={recordPaymentOpen}
          onClose={() => setRecordPaymentOpen(false)}
          onSaved={refreshAll}
          notify={notify}
        />

        <PaymentDecisionModal
          authUser={authUser}
          target={paymentDecisionTarget}
          onClose={() => setPaymentDecisionTarget(null)}
          onSaved={refreshAll}
          notify={notify}
        />

        <TempCredentialsModal creds={tempCredsModal} onClose={() => setTempCredsModal(null)} />

        <ConfirmDialog
          open={Boolean(confirmTarget)}
          title={confirmTarget?.nextStatus === 'SUSPENDED' ? 'Suspend School Access?' : 'Activate School Access?'}
          message={
            confirmTarget?.nextStatus === 'SUSPENDED'
              ? `Suspending ${confirmTarget.school.name} will immediately block School Admin, Staff, and Parent logins for this school while keeping all data intact.`
              : `Activating ${confirmTarget?.school.name} restores portal access for its School Admin, Staff, and Parents.`
          }
          confirmLabel={confirmTarget?.nextStatus === 'SUSPENDED' ? 'Suspend School' : 'Activate School'}
          danger={confirmTarget?.nextStatus === 'SUSPENDED'}
          busy={saving}
          onConfirm={toggleSchoolStatus}
          onCancel={() => setConfirmTarget(null)}
        />

        {toast && (
          <div className={`toast ${toast.type === 'error' ? 'error' : ''}`} role={toast.type === 'error' ? 'alert' : 'status'}>
            {toast.type === 'error' ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
            <span>{toast.msg}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function pageSubtitle(p: string) {
  return (
    ({
      Dashboard: 'Manage schools, subscriptions, payments and platform operations',
      Schools: 'Register schools, manage status and inspect isolated records',
      Subscriptions: 'Review subscription plans, renewals, upgrades, and trial terms',
      'Payments & UTR': 'Review UTRs, invoices, refunds, and ledger reconciliation',
      'Revenue & Reports': 'MRR, ARR, collected revenue, and school-wise financial insights',
      'Users & Admins': 'Provision, reset credentials, suspend, and audit School Admin accounts',
      Permissions: 'Platform RBAC, Two-Factor Authentication (2FA), and session security',
      'Plans & Pricing': 'Manage subscription plans with unlimited students & teachers',
      Notifications: 'Platform-wide announcements and notification dispatch',
      'Support & Tickets': 'School support tickets, internal notes, and resolution tracking',
      'Audit Logs': 'Track sensitive actions across the platform',
      'System Logs': 'Live API, Firestore database, background worker, and error diagnostics',
      'Backup & Restore': 'Export JSON snapshot of platform records',
      Settings: 'Manage global, email, notification, security, and maintenance settings',
    } as Record<string, string>)[p] || 'School Office Suite platform management'
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  tone = 'blue',
  sub,
}: {
  icon: React.ComponentType<{ size?: number }>;
  label: string;
  value: string | number;
  tone?: string;
  sub?: string;
}) {
  return (
    <div className={`stat-card ${tone}`}>
      <div className="stat-icon">
        <Icon size={22} />
      </div>
      <div className="stat-copy">
        <span>{label}</span>
        <strong>{value}</strong>
        {sub && <small>{sub}</small>}
      </div>
    </div>
  );
}

function Panel({
  title,
  children,
  action,
  icon: Icon,
  className = '',
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  icon?: React.ComponentType<{ size?: number }>;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel-head">
        {Icon && <Icon size={19} />}
        <h3>{title}</h3>
        {action && <div className="panel-action">{action}</div>}
      </div>
      {children}
    </section>
  );
}

function Dashboard({
  schools,
  metrics,
  payments,
  revenueSeries,
  recentActivities,
  schoolGrowthSeries,
  openTicketCount,
  cycle,
  setCycle,
  theme,
  go,
  setSelected,
  setModal,
}: {
  schools: MappedSchool[];
  metrics: PlatformMetricsSummary;
  payments: any[];
  revenueSeries: any[];
  recentActivities: any[];
  schoolGrowthSeries: any[];
  openTicketCount: number | null;
  cycle: string;
  setCycle: (c: string) => void;
  theme: 'dark' | 'light';
  go: (p: string) => void;
  setSelected: (s: MappedSchool) => void;
  setModal: (m: string) => void;
}) {
  const chartGrid = theme === 'light' ? '#e2e8f0' : '#1b3159';
  const chartAxis = theme === 'light' ? '#64748b' : '#8194bd';
  const chartTooltip =
    theme === 'light'
      ? { background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: 10, color: '#0f172a' }
      : { background: '#0b1734', border: '1px solid #2865a9', borderRadius: 10, color: '#edf4ff' };
  const pending = payments.filter((p: any) => p.status === 'Pending');
  const now = new Date();
  const periodRevenue =
    cycle === 'Monthly'
      ? payments
          .filter((p: any) => p.status === 'Verified' && new Date(p.submittedAt).getMonth() === now.getMonth() && new Date(p.submittedAt).getFullYear() === now.getFullYear())
          .reduce((sum: number, p: any) => sum + p.amount, 0)
      : payments
          .filter((p: any) => p.status === 'Verified' && new Date(p.submittedAt).getFullYear() === now.getFullYear())
          .reduce((sum: number, p: any) => sum + p.amount, 0);

  return (
    <>
      <div className="stats-grid">
        <Stat
          icon={School}
          label="Total Registered Schools"
          value={metrics.totalSchools}
          sub={`${metrics.activeSchools} Active · ${metrics.trialSchools} Trial · ${metrics.suspendedSchools} Suspended`}
        />
        <Stat
          icon={CircleDollarSign}
          label="Monthly Recurring Revenue"
          value={money(metrics.mrr)}
          tone="cyan"
          sub={`ARR: ${money(metrics.arr)}`}
        />
        <Stat
          icon={Wallet}
          label="Collected Subscription Revenue"
          value={money(metrics.collectedRevenue)}
          tone="green"
          sub={`${metrics.successfulPaymentsCount} verified · ${metrics.pendingPaymentsCount} pending`}
        />
        <Stat
          icon={Users}
          label="Total Platform Users"
          value={metrics.totalPlatformUsers.toLocaleString('en-IN')}
          tone="violet"
          sub={`${metrics.totalSchoolAdmins} Admins · ${metrics.totalStudents.toLocaleString('en-IN')} Students · ${metrics.totalTeachers} Teachers`}
        />
      </div>

      <div className="kpi-mini-grid">
        <div className="kpi-mini-card">
          <span>Active / Trial Schools</span>
          <b>{metrics.activeSchools} / {metrics.trialSchools}</b>
          <small>Unlimited students &amp; teachers</small>
        </div>
        <div className="kpi-mini-card">
          <span>Suspended / Expired</span>
          <b>{metrics.suspendedSchools} / {metrics.expiredSubscriptions}</b>
          <small>{metrics.upcomingRenewalsCount} renewals in 30d</small>
        </div>
        <div className="kpi-mini-card">
          <span>Pending Payments (Uncollected)</span>
          <b>{money(metrics.pendingPaymentsAmount)}</b>
          <small>{metrics.pendingPaymentsCount} pending UTRs</small>
        </div>
        <div className="kpi-mini-card">
          <span>Failed / Rejected / Refunded</span>
          <b>{metrics.failedPaymentsCount} / {metrics.rejectedPaymentsCount} / {metrics.refundedPaymentsCount}</b>
          <small>Excluded from revenue</small>
        </div>
      </div>

      <div className="dashboard-grid top-grid">
        <Panel
          title="Subscription Revenue"
          icon={BarChart3}
          action={
            <div className="segmented">
              <button className={cycle === 'Monthly' ? 'selected' : ''} onClick={() => setCycle('Monthly')}>
                Monthly
              </button>
              <button className={cycle === 'Yearly' ? 'selected' : ''} onClick={() => setCycle('Yearly')}>
                Yearly
              </button>
            </div>
          }
        >
          <div className="revenue-number">
            {money(periodRevenue)} <span>Verified</span>
          </div>
          <p className="muted">verified payments this {cycle.toLowerCase()}</p>
          <div className="chart">
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={revenueSeries}>
                <defs>
                  <linearGradient id="saRevGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#16c8ff" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="#16c8ff" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={chartGrid} strokeDasharray="3 4" />
                <XAxis dataKey="m" stroke={chartAxis} tick={{ fontSize: 11 }} />
                <YAxis stroke={chartAxis} tick={{ fontSize: 10 }} />
                <Tooltip contentStyle={chartTooltip} />
                <Area type="monotone" dataKey="v" stroke="#22c8ff" strokeWidth={3} fill="url(#saRevGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Revenue & Ledger Overview" icon={Wallet}>
          <div className="overview-line">
            <TrendingUp />
            <span>
              MRR / ARR<strong>{money(metrics.mrr)} / {money(metrics.arr)}</strong>
            </span>
            <em>Recurring</em>
          </div>
          <div className="overview-line">
            <CalendarDays />
            <span>
              Verified Collected Revenue<strong>{money(metrics.collectedRevenue)}</strong>
            </span>
            <em>{metrics.successfulPaymentsCount} Paid</em>
          </div>
          <div className="overview-line">
            <Clock3 />
            <span>
              Pending UTRs / Failed<strong>{metrics.pendingPaymentsCount} / {metrics.failedPaymentsCount}</strong>
            </span>
            <em>{money(metrics.pendingPaymentsAmount)}</em>
          </div>
        </Panel>

        <Panel title="Subscription Status" icon={Layers}>
          <div className="donut-wrap">
            <ResponsiveContainer width="55%" height={190}>
              <PieChart>
                <Pie
                  data={[
                    { name: 'Active', value: Math.max(0, metrics.activeSchools - metrics.trialSchools - metrics.expiredSubscriptions) },
                    { name: 'Trial / Expiring', value: Math.max(0, metrics.trialSchools + metrics.expiringSoonSubscriptions) },
                    { name: 'Suspended / Expired', value: Math.max(0, metrics.suspendedSchools + metrics.expiredSubscriptions) },
                  ]}
                  dataKey="value"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={4}
                >
                  <Cell fill="#00d6a0" />
                  <Cell fill="#ffbd36" />
                  <Cell fill="#ff5475" />
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="donut-center">
              <b>{metrics.totalSchools}</b>
              <small>Schools</small>
            </div>
            <div className="legend">
              <p>
                <i className="green" />Active Paid <b>{Math.max(0, metrics.activeSchools - metrics.trialSchools - metrics.expiredSubscriptions)}</b>
              </p>
              <p>
                <i className="yellow" />Trial / Expiring <b>{metrics.trialSchools + metrics.expiringSoonSubscriptions}</b>
              </p>
              <p>
                <i className="red" />Suspended / Expired <b>{metrics.suspendedSchools + metrics.expiredSubscriptions}</b>
              </p>
            </div>
          </div>
        </Panel>
      </div>

      <div className="dashboard-grid lower-grid">
        <Panel
          title="Pending UTR Confirmations"
          icon={FileText}
          action={
            <button className="text-link" onClick={() => go('Payments & UTR')}>
              View All <ArrowUpRight size={14} />
            </button>
          }
        >
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>School Name</th>
                  <th>Plan</th>
                  <th>Amount</th>
                  <th>UTR No.</th>
                  <th>Submitted</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {pending.slice(0, 5).map((p: any) => (
                  <tr key={p.id}>
                    <td>{p.school}</td>
                    <td>
                      <span className="badge">{p.plan}</span>
                    </td>
                    <td>{money(p.amount)}</td>
                    <td>{p.utr}</td>
                    <td>{p.submitted}</td>
                    <td>
                      <button className="mini primary" onClick={() => go('Payments & UTR')}>
                        Verify
                      </button>
                    </td>
                  </tr>
                ))}
                {!pending.length && (
                  <tr>
                    <td colSpan={6} className="empty">
                      No pending UTR submissions right now.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel
          title="Recent Registrations & Renewals Watch"
          icon={BellRing}
          action={
            <button className="text-link" onClick={() => go('Subscriptions')}>
              View All <ArrowUpRight size={14} />
            </button>
          }
        >
          <div className="expiring-list">
            {schools
              .filter((s: MappedSchool) => s.status === 'Expiring Soon' || s.status === 'Expired' || s.status === 'Trial' || (s.daysLeft !== null && s.daysLeft <= 30))
              .slice(0, 6)
              .map((s: MappedSchool) => (
                <div
                  className="expiring-row"
                  key={s.recordId}
                  style={{ cursor: 'pointer' }}
                  onClick={() => {
                    setSelected(s);
                    go('School Profile');
                  }}
                >
                  <School size={18} />
                  <span>
                    {s.name}
                    <small className="cell-sub">{s.plan} · Reg {s.createdAt}</small>
                  </span>
                  <span className={`badge ${s.status === 'Expired' ? 'red' : s.status === 'Trial' ? 'cyan' : 'yellow'}`}>
                    {s.status === 'Expired' ? 'Expired' : s.daysLeft !== null ? `${s.daysLeft} days` : s.status}
                  </span>
                  <ChevronRight size={15} />
                </div>
              ))}
            {schools.length === 0 && (
              <p className="activity-empty">No schools onboarded yet.</p>
            )}
          </div>
        </Panel>
      </div>

      <div className="dashboard-grid bottom-grid">
        <Panel title="Platform Growth" icon={BarChart3}>
          <ResponsiveContainer width="100%" height={155}>
            <BarChart data={schoolGrowthSeries}>
              <CartesianGrid stroke={chartGrid} strokeDasharray="3 4" />
              <XAxis dataKey="m" stroke={chartAxis} tick={{ fontSize: 11 }} />
              <YAxis stroke={chartAxis} tick={{ fontSize: 10 }} allowDecimals={false} />
              <Tooltip contentStyle={chartTooltip} />
              <Bar dataKey="schools" fill="#7960ff" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="Recent Activities" icon={Activity}>
          <div className="activity-list">
            {recentActivities.length ? (
              recentActivities.map((act: any) => (
                <div className="activity-item" key={act.id}>
                  <i />
                  <span>
                    {act.text}
                    <small>
                      {act.actor} · {relativeTime(act.createdAt)}
                    </small>
                  </span>
                </div>
              ))
            ) : (
              <p className="activity-empty">No activity has been recorded yet.</p>
            )}
          </div>
        </Panel>

        <Panel title="Quick Actions" icon={TrendingUp} className="quick-actions-panel">
          <div className="quick-grid">
            <button onClick={() => setModal('school')}>
              <School />
              Add School
            </button>
            <button onClick={() => go('Subscriptions')}>
              <Layers />
              Subscriptions
            </button>
            <button onClick={() => go('Payments & UTR')}>
              <ShieldCheck />
              Payments &amp; UTR
            </button>
            <button onClick={() => go('Support & Tickets')}>
              <HelpCircle />
              Support Desk
            </button>
          </div>
        </Panel>
      </div>

      <div className="dashboard-pulse">
        <div className="pulse-heading">
          <div>
            <span>PLATFORM PULSE</span>
            <h3>Today at a glance</h3>
          </div>
          <p>Key items that may need your attention</p>
        </div>
        <div className="pulse-cards">
          <button onClick={() => go('Payments & UTR')}>
            <span className="pulse-icon cyan">
              <CreditCard />
            </span>
            <span>
              <small>Payments to review</small>
              <b>{metrics.pendingPaymentsCount} pending · {metrics.failedPaymentsCount} failed</b>
            </span>
            <ArrowUpRight />
          </button>
          <button onClick={() => go('Subscriptions')}>
            <span className="pulse-icon amber">
              <BellRing />
            </span>
            <span>
              <small>Renewal watch</small>
              <b>{metrics.upcomingRenewalsCount} upcoming · {metrics.expiredSubscriptions} expired</b>
            </span>
            <ArrowUpRight />
          </button>
          <button onClick={() => go('Support & Tickets')}>
            <span className="pulse-icon violet">
              <HelpCircle />
            </span>
            <span>
              <small>Schools &amp; Support</small>
              <b>
                {metrics.totalSchools} schools{openTicketCount !== null ? ` · ${openTicketCount} open tickets` : ''}
              </b>
            </span>
            <ArrowUpRight />
          </button>
        </div>
      </div>
    </>
  );
}

function relativeTime(value: string) {
  const elapsed = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  const units: Array<[number, Intl.RelativeTimeFormatUnit]> = [
    [31536000, 'year'],
    [2592000, 'month'],
    [604800, 'week'],
    [86400, 'day'],
    [3600, 'hour'],
    [60, 'minute'],
    [1, 'second'],
  ];
  const [seconds, unit] = units.find(([size]) => elapsed >= size) || units[units.length - 1];
  return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(-Math.floor(elapsed / seconds), unit);
}

function SchoolsPage({
  schools,
  all,
  query,
  setQuery,
  filter,
  setFilter,
  planFilter,
  setPlanFilter,
  stateFilter,
  setStateFilter,
  setSelected,
  setModal,
  go,
  onEdit,
  onResetAdmin,
  onToggleStatus,
}: any) {
  return (
    <>
      <div className="page-toolbar">
        <div className="filter-tabs">
          {['All', 'Active', 'Trial', 'Suspended', 'Expiring Soon', 'Expired'].map((f) => (
            <button className={filter === f ? 'selected' : ''} onClick={() => setFilter(f)} key={f}>
              {f} {f === 'All' ? `(${all.length})` : ''}
            </button>
          ))}
        </div>
        <div className="toolbar-actions">
          <div className="table-search">
            <Search size={15} />
            <input
              placeholder="Search by school name, ID, admin..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select aria-label="Filter by subscription plan" value={planFilter} onChange={(e) => setPlanFilter(e.target.value)}>
            <option>All Plans</option>
            <option>Pro</option>
            <option>Standard</option>
            <option>Enterprise</option>
            <option>Unassigned</option>
          </select>
          <select aria-label="Filter by state" value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}>
            <option>All States</option>
            {indiaStates.map((st) => (
              <option key={st}>{st}</option>
            ))}
          </select>
          <button className="btn primary" onClick={() => setModal('school')}>
            <Plus size={16} /> Onboard School
          </button>
        </div>
      </div>

      <Panel title={`All Schools (${schools.length})`} icon={School}>
        <div className="table-scroll">
          <table className="wide-table">
            <thead>
              <tr>
                <th>School ID</th>
                <th>School Name</th>
                <th>Location</th>
                <th>Students</th>
                <th>Teachers</th>
                <th>Plan</th>
                <th>Billing</th>
                <th>Next Renewal</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {schools.map((s: MappedSchool) => (
                <tr key={s.recordId}>
                  <td>{s.id}</td>
                  <td>
                    <b>{s.name}</b>
                    <small className="cell-sub">{s.admin} · {s.adminEmail}</small>
                  </td>
                  <td>{s.city}</td>
                  <td>{s.students.toLocaleString('en-IN')}</td>
                  <td>{s.teachers}</td>
                  <td>
                    <span className="badge">{s.plan}</span>
                  </td>
                  <td>{s.billing}</td>
                  <td>{s.renewal}</td>
                  <td>
                    <span className={`badge ${s.status === 'Active' ? 'green' : s.status === 'Trial' ? 'cyan' : s.status === 'Expired' || s.status === 'Suspended' ? 'red' : 'yellow'}`}>
                      {s.status}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        className="icon-action"
                        title={`View ${s.name}`}
                        aria-label={`View ${s.name}`}
                        onClick={() => {
                          setSelected(s);
                          go('School Profile');
                        }}
                      >
                        <Eye size={15} />
                      </button>
                      <button
                        className="icon-action"
                        title={`Edit ${s.name}`}
                        aria-label={`Edit ${s.name}`}
                        onClick={() => onEdit(s)}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        className="icon-action"
                        title={`Reset Admin Password for ${s.name}`}
                        aria-label={`Reset Admin Password for ${s.name}`}
                        onClick={() => onResetAdmin(s)}
                      >
                        <KeyRound size={14} />
                      </button>
                      <button
                        className={`mini ${s.rawStatus === 'ACTIVE' ? 'danger' : 'primary'}`}
                        onClick={() => onToggleStatus(s)}
                      >
                        {s.rawStatus === 'ACTIVE' ? (
                          <>
                            <PauseCircle size={13} /> Suspend
                          </>
                        ) : (
                          <>
                            <PlayCircle size={13} /> Activate
                          </>
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {schools.length === 0 && <div className="empty">No schools match your search or have been onboarded yet.</div>}
        </div>
      </Panel>
    </>
  );
}

function SchoolProfile({
  school,
  authUser,
  auditLogs,
  subHistory,
  go,
  onEdit,
  onManageSubscription,
  onResetAdmin,
  onSendReminder,
  onToggleStatus,
  onOpenSchoolPortal,
}: {
  school: MappedSchool | null;
  authUser: User;
  auditLogs: PlatformAuditLog[];
  subHistory: SubscriptionHistoryEntry[];
  go: (p: string) => void;
  onEdit: (s: MappedSchool) => void;
  onManageSubscription: (s: MappedSchool) => void;
  onResetAdmin: (s: MappedSchool) => void;
  onSendReminder: (s: MappedSchool) => void;
  onToggleStatus: (s: MappedSchool) => void;
  onOpenSchoolPortal: (s: MappedSchool) => void;
}) {
  const [activeTab, setActiveTab] = useState('Overview');
  const [details, setDetails] = useState<any>(null);

  useEffect(() => {
    if (!school) return;
    getSchoolOverviewCounts(school.recordId, authUser)
      .then(setDetails)
      .catch(() => setDetails(null));
  }, [school?.recordId]);

  if (!school) return <div className="panel">Select a school from the Schools list first.</div>;
  const summary = details?.summary;
  const schoolAudits = auditLogs.filter((a) => a.schoolId === school.recordId);
  const schoolSubHist = subHistory.filter((h) => h.schoolId === school.recordId);

  return (
    <>
      <div className="school-hero">
        <div className="school-photo" aria-hidden="true">
          <School size={42} />
        </div>
        <div className="school-identity">
          <h2>
            {school.name}{' '}
            <span className={`badge ${school.status === 'Active' ? 'green' : school.status === 'Trial' ? 'cyan' : 'red'}`}>{school.status}</span>
          </h2>
          <p>
            {school.id} &nbsp; | &nbsp; {school.city} &nbsp; | &nbsp; {school.type} &nbsp; | &nbsp; Registered {school.createdAt || '—'}
          </p>
          <div className="contact-chips">
            <span>
              <UserRound size={12} /> {school.admin} ({school.adminEmail})
            </span>
            <span>
              <Phone size={12} /> {school.phone}
            </span>
            <span>
              <Mail size={12} /> {school.email}
            </span>
          </div>
        </div>
        <div className="hero-plan">
          <Crown size={18} />
          <span>
            {school.plan} ({school.billing})
          </span>
          <b>
            {money(school.amount)} / {school.billing.toLowerCase()}
          </b>
          <small>
            Next renewal: {school.renewal}
            {school.raw.discountPercent ? ` · ${school.raw.discountPercent}% discount` : ''}
          </small>
          <div className="row-actions" style={{ marginTop: 6, flexWrap: 'wrap' }}>
            <button className="mini primary" onClick={() => onOpenSchoolPortal(school)}>
              Open Admin Portal
            </button>
            <button className="mini" onClick={() => onEdit(school)}>
              <Pencil size={12} /> Edit
            </button>
            <button className="mini" onClick={() => onManageSubscription(school)}>
              <Layers size={12} /> Subscription
            </button>
            <button className="mini" onClick={() => onResetAdmin(school)}>
              <KeyRound size={12} /> Reset Admin PW
            </button>
            <button
              className={`mini ${school.rawStatus === 'ACTIVE' ? 'danger' : 'primary'}`}
              onClick={() => onToggleStatus(school)}
            >
              {school.rawStatus === 'ACTIVE' ? 'Suspend' : 'Activate'}
            </button>
          </div>
        </div>
      </div>

      <div className="tabs-row" role="tablist" aria-label="School profile sections">
        {['Overview', 'Students', 'Teachers', 'Finance', 'Transport', 'Hostel', 'Expenses', 'Subscription', 'Activity', 'Documents'].map((t) => (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === t}
            className={activeTab === t ? 'selected' : ''}
            onClick={() => setActiveTab(t)}
            key={t}
          >
            {t}
          </button>
        ))}
      </div>

      {activeTab === 'Overview' ? (
        <>
          <div className="stats-grid">
            <Stat icon={Users} label="Live Students" value={(summary?.studentsCount ?? school.students).toLocaleString('en-IN')} sub="Unlimited student cap" />
            <Stat icon={GraduationCap} label="Live Staff" value={summary?.staffCount ?? school.teachers} tone="cyan" sub="Unlimited teacher cap" />
            <Stat icon={Wallet} label="Fees Collected" value={money(summary?.feesCollected ?? 0)} tone="green" />
            <Stat icon={CalendarDays} label="Registered" value={school.createdAt || '—'} tone="violet" />
          </div>
          <Panel title="School Financial Records" icon={Wallet}>
            <div className="overview-line">
              <Wallet />
              <span>
                Collected Fees<strong>{money(summary?.feesCollected ?? 0)}</strong>
              </span>
              <em>Pending: {money(summary?.pendingFees ?? 0)}</em>
            </div>
            <div className="overview-line">
              <CreditCard />
              <span>
                Recorded Expenses<strong>{money(summary?.expenses ?? 0)}</strong>
              </span>
              <em>Pending Approvals: {summary?.pendingApprovals ?? 0}</em>
            </div>
          </Panel>
        </>
      ) : (
        <Panel
          title={`${activeTab} — ${school.name}`}
          icon={
            activeTab === 'Students'
              ? Users
              : activeTab === 'Teachers'
                ? GraduationCap
                : activeTab === 'Transport'
                  ? Bus
                  : activeTab === 'Hostel'
                    ? BedDouble
                    : activeTab === 'Finance' || activeTab === 'Expenses'
                      ? Wallet
                      : activeTab === 'Subscription'
                        ? Layers
                        : activeTab === 'Activity'
                          ? Activity
                          : FileText
          }
          action={
            activeTab === 'Subscription' ? (
              <div className="row-actions">
                <button className="mini primary" onClick={() => onManageSubscription(school)}>
                  Update Subscription
                </button>
                <button className="mini" onClick={() => onSendReminder(school)}>
                  Send Renewal Reminder
                </button>
              </div>
            ) : undefined
          }
        >
          <div className="table-scroll">
            {activeTab === 'Students' && (
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Name</th>
                    <th>Class</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(details?.students || []).map((st: any) => (
                    <tr key={st.id}>
                      <td>{st.payload?.admissionNo || st.id}</td>
                      <td>{st.payload?.name}</td>
                      <td>{st.payload?.className || '—'}</td>
                      <td>{st.status}</td>
                    </tr>
                  ))}
                  {!details?.students?.length && (
                    <tr>
                      <td colSpan={4} className="empty">
                        No student records added inside this school yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
            {activeTab === 'Teachers' && (
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Department</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(details?.staff || []).map((st: any) => (
                    <tr key={st.id}>
                      <td>{st.payload?.name}</td>
                      <td>{st.payload?.email}</td>
                      <td>{st.payload?.roleKey}</td>
                      <td>{st.payload?.departmentName || 'General'}</td>
                      <td>{st.status}</td>
                    </tr>
                  ))}
                  {!details?.staff?.length && (
                    <tr>
                      <td colSpan={5} className="empty">
                        No staff records added inside this school yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
            {activeTab === 'Finance' && (
              <div>
                <p className="muted">
                  Collected: {money(summary?.feesCollected ?? 0)} · Pending: {money(summary?.pendingFees ?? 0)} · Expenses: {money(summary?.expenses ?? 0)}
                </p>
                <button className="btn" onClick={() => go('Revenue & Reports')}>
                  Open platform reports
                </button>
              </div>
            )}
            {activeTab === 'Transport' && (
              <p className="muted">
                Active Buses: {summary?.transport?.activeBuses ?? 0} / {summary?.transport?.totalBuses ?? 0} · Assigned Students: {summary?.transport?.assignedStudents ?? 0}
              </p>
            )}
            {activeTab === 'Hostel' && (
              <p className="muted">
                Active Rooms: {summary?.hostel?.activeRooms ?? 0} · Occupied Beds: {summary?.hostel?.occupiedBeds ?? 0} / {summary?.hostel?.bedCapacity ?? 0}
              </p>
            )}
            {activeTab === 'Expenses' && (
              <p className="muted">Total recorded fund/school expenses: {money(summary?.expenses ?? 0)} ({details?.expenses?.length || 0} bills).</p>
            )}
            {activeTab === 'Subscription' && (
              <div>
                <p className="muted" style={{ marginBottom: 12 }}>
                  Current plan: <b>{school.plan}</b> ({school.billing}) — {money(school.amount)} · Discount: {school.raw.discountPercent || 0}% · Renewal: {school.renewal} · Students &amp; Teachers: <b>Unlimited</b>
                </p>
                <table>
                  <thead>
                    <tr>
                      <th>Action</th>
                      <th>Previous Plan</th>
                      <th>New Plan</th>
                      <th>Cycle / Discount</th>
                      <th>Valid Until</th>
                      <th>Actor</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {schoolSubHist.map((h) => (
                      <tr key={h.id}>
                        <td><span className="badge">{h.action}</span></td>
                        <td>{h.previousPlan || '—'}</td>
                        <td>{h.newPlan || '—'}</td>
                        <td>{h.billingCycle || '—'} · {h.discountPercent || 0}% off</td>
                        <td>{h.newEndsAt ? new Date(h.newEndsAt).toLocaleDateString('en-IN') : '—'}</td>
                        <td>{h.actorName}</td>
                        <td>{new Date(tsToIso(h.createdAt)).toLocaleString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {schoolSubHist.length === 0 && <div className="empty">No subscription changes recorded yet.</div>}
              </div>
            )}
            {activeTab === 'Activity' && (
              <table>
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Actor</th>
                    <th>Target</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {schoolAudits.map((ev) => (
                    <tr key={ev.id}>
                      <td>{ev.action}</td>
                      <td>{ev.actorName || 'System'}</td>
                      <td>{ev.targetType}{ev.targetId ? ` · ${ev.targetId}` : ''}</td>
                      <td>{new Date(tsToIso(ev.createdAt)).toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                  {schoolAudits.length === 0 && (
                    <tr>
                      <td colSpan={4} className="empty">
                        No platform activity logged for this school yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
            {activeTab === 'Documents' && (
              <p className="muted">{details?.documents?.length || 0} isolated documents stored for this school.</p>
            )}
          </div>
        </Panel>
      )}
    </>
  );
}

function Subscriptions({ schools, plans, subHistory, metrics, revenueSeries, theme, go, onManage, onRemind }: any) {
  return (
    <>
      <div className="stats-grid">
        <Stat icon={School} label="Total Schools" value={metrics.totalSchools} />
        <Stat icon={Layers} label="Active / Trial" value={`${metrics.activeSchools} / ${metrics.trialSchools}`} tone="cyan" />
        <Stat icon={AlertTriangle} label="Upcoming Renewals (30d)" value={metrics.upcomingRenewalsCount} tone="gold" />
        <Stat icon={LockKeyhole} label="Expired / Suspended" value={metrics.expiredSubscriptions + metrics.suspendedSchools} tone="pink" />
      </div>
      <div className="dashboard-grid subscription-grid">
        <Panel title="School Subscriptions (Unlimited Students & Teachers)" icon={Layers}>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>School</th>
                  <th>Plan</th>
                  <th>Amount</th>
                  <th>Discount</th>
                  <th>Cycle</th>
                  <th>Expiry</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {schools.map((s: MappedSchool) => (
                  <tr key={s.recordId}>
                    <td>{s.name}</td>
                    <td>
                      <span className="badge">{s.plan}</span>
                    </td>
                    <td>{money(s.amount)}</td>
                    <td>{s.raw.discountPercent ? `${s.raw.discountPercent}%` : '0%'}</td>
                    <td>{s.billing}</td>
                    <td>{s.renewal}</td>
                    <td>
                      <span className={`badge ${s.status === 'Active' ? 'green' : s.status === 'Trial' ? 'cyan' : s.status === 'Expired' || s.status === 'Suspended' ? 'red' : 'yellow'}`}>
                        {s.status}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button type="button" className="mini primary" onClick={() => onManage(s)}>
                          Manage
                        </button>
                        <button type="button" className="mini" onClick={() => onRemind(s)} title="Send renewal reminder">
                          <BellRing size={12} /> Remind
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel title="Subscription Plans" icon={Crown}>
          <div className="plan-list">
            {plans.map((plan: SubscriptionPlan) => (
              <div className="plan-row" key={plan.id}>
                <CalendarDays size={18} />
                <span>
                  <b>
                    {plan.name} · {plan.billingCycle}
                  </b>
                  <small>{schools.filter((s: MappedSchool) => s.plan === plan.name).length} schools · Unlimited users</small>
                </span>
                <strong>{money(plan.price)}</strong>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <div className="dashboard-grid lower-grid">
        <Panel title="Subscription Status History Ledger" icon={ScrollText}>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>School</th>
                  <th>Action</th>
                  <th>Plan</th>
                  <th>Cycle</th>
                  <th>Discount</th>
                  <th>Ends At</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {subHistory.slice(0, 15).map((h: SubscriptionHistoryEntry) => (
                  <tr key={h.id}>
                    <td>{h.schoolName}</td>
                    <td><span className="badge">{h.action}</span></td>
                    <td>{h.newPlan || h.previousPlan || '—'}</td>
                    <td>{h.billingCycle || '—'}</td>
                    <td>{h.discountPercent || 0}%</td>
                    <td>{h.newEndsAt ? new Date(h.newEndsAt).toLocaleDateString('en-IN') : '—'}</td>
                    <td>{new Date(tsToIso(h.createdAt)).toLocaleString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {subHistory.length === 0 && <div className="empty">No subscription lifecycle events recorded yet.</div>}
          </div>
        </Panel>
        <Panel
          title="Verified Revenue Trend"
          icon={BarChart3}
          action={
            <button className="text-link" onClick={() => go('Payments & UTR')}>
              Payments →
            </button>
          }
        >
          <div className="revenue-number">
            {money(metrics.collectedRevenue)} <span>Verified</span>
          </div>
          {revenueSeries.some((item: any) => item.v > 0) ? (
            <ResponsiveContainer width="100%" height={160}>
              <AreaChart data={revenueSeries}>
                <Area dataKey="v" stroke="#20c9ff" fill="#20c9ff" fillOpacity={0.2} />
                <XAxis dataKey="m" stroke={theme === 'light' ? '#64748b' : '#8194bd'} />
                <Tooltip
                  contentStyle={
                    theme === 'light'
                      ? { background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: 10, color: '#0f172a' }
                      : { background: '#0b1734', border: '1px solid #2865a9', borderRadius: 10, color: '#edf4ff' }
                  }
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="empty">No verified revenue history is stored yet.</div>
          )}
        </Panel>
      </div>
    </>
  );
}

function Payments({
  payments,
  schools,
  metrics,
  verify,
  onOpenRecordModal,
  onOpenDecisionModal,
  onReconcile,
  onDownloadInvoice,
  query,
  setQuery,
}: any) {
  const [tab, setTab] = useState('All Payments');
  const [schoolFilter, setSchoolFilter] = useState('ALL');

  const filteredPayments = payments.filter(
    (p: any) =>
      (tab === 'All Payments' || p.status === tab) &&
      (schoolFilter === 'ALL' || p.schoolId === schoolFilter) &&
      `${p.school} ${p.utr} ${p.invoiceNumber}`.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <>
      <div className="stats-grid">
        <Stat icon={Wallet} label="Collected Revenue (Verified Only)" value={money(metrics.collectedRevenue)} sub={`${metrics.reconciledPaymentsCount} reconciled`} />
        <Stat icon={Clock3} label="Pending Payments (Uncollected)" value={money(metrics.pendingPaymentsAmount)} tone="gold" sub={`${metrics.pendingPaymentsCount} awaiting review`} />
        <Stat icon={CheckCircle2} label="Successful Payments" value={metrics.successfulPaymentsCount} tone="green" sub={`MRR: ${money(metrics.mrr)}`} />
        <Stat icon={XCircle} label="Failed / Refunded" value={`${metrics.failedPaymentsCount} / ${metrics.refundedPaymentsCount}`} tone="pink" sub={`Refunded: ${money(metrics.refundedPaymentsAmount)}`} />
      </div>
      <Panel
        title="Payment Ledger, UTR Verification & Invoices"
        icon={ShieldCheck}
        action={
          <button type="button" className="mini primary" onClick={onOpenRecordModal}>
            <Plus size={13} /> Record Payment / Invoice
          </button>
        }
      >
        <div className="page-toolbar inner">
          <div className="filter-tabs">
            {['All Payments', 'Pending', 'Verified', 'Failed', 'Rejected', 'Refunded'].map((t) => (
              <button className={tab === t ? 'selected' : ''} onClick={() => setTab(t)} key={t}>
                {t}
              </button>
            ))}
          </div>
          <div className="toolbar-actions">
            <select value={schoolFilter} onChange={(e) => setSchoolFilter(e.target.value)} aria-label="Filter payments by school">
              <option value="ALL">All Schools</option>
              {schools.map((s: MappedSchool) => (
                <option key={s.recordId} value={s.recordId}>
                  {s.name}
                </option>
              ))}
            </select>
            <div className="table-search">
              <Search size={15} />
              <input placeholder="Search school, UTR, invoice..." value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Invoice / UTR</th>
                <th>School Name</th>
                <th>Plan</th>
                <th>Amount</th>
                <th>Mode</th>
                <th>Submitted</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPayments.map((p: any) => (
                <tr key={p.id}>
                  <td>
                    <b>{p.invoiceNumber}</b>
                    <small className="cell-sub">UTR: {p.utr}</small>
                  </td>
                  <td>{p.school}</td>
                  <td>
                    <span className="badge">{p.plan}</span>
                  </td>
                  <td>{money(p.amount)}</td>
                  <td>{p.method}</td>
                  <td>{p.submitted}</td>
                  <td>
                    <span className={`badge ${p.status === 'Verified' ? 'green' : p.status === 'Pending' ? 'yellow' : 'red'}`}>
                      {p.status}
                    </span>
                    {p.reconciled && <small className="cell-sub">Reconciled</small>}
                  </td>
                  <td>
                    <div className="row-actions">
                      {p.status === 'Pending' && (
                        <>
                          <button className="mini primary" onClick={() => verify(p, 'Verified')}>
                            <Check size={12} /> Verify
                          </button>
                          <button className="mini danger" onClick={() => onOpenDecisionModal(p.raw, 'FAILED')}>
                            Failed
                          </button>
                          <button className="mini danger" onClick={() => onOpenDecisionModal(p.raw, 'REJECTED')}>
                            Reject
                          </button>
                        </>
                      )}
                      {p.status === 'Verified' && (
                        <>
                          {!p.reconciled && (
                            <button className="mini primary" onClick={() => onReconcile(p.raw)}>
                              Reconcile
                            </button>
                          )}
                          <button className="mini danger" onClick={() => onOpenDecisionModal(p.raw, 'REFUNDED')}>
                            Refund
                          </button>
                        </>
                      )}
                      <button
                        className="icon-action"
                        title="Download Invoice / Receipt PDF"
                        onClick={() => onDownloadInvoice(p.raw)}
                      >
                        <Receipt size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredPayments.length === 0 && <div className="empty">No matching subscription payments found.</div>}
        </div>
      </Panel>
      <div className="notice">
        <AlertTriangle size={16} /> Ledger Integrity Rule: Pending, Failed, Rejected, and Refunded records are strictly excluded from Collected Revenue and MRR/ARR totals.
      </div>
    </>
  );
}

function Reports({ schools, payments, metrics, revenueSeries, revenueByPlan, theme }: any) {
  const planTotal = revenueByPlan.reduce((s: number, p: any) => s + p.revenue, 0);
  const chartGrid = theme === 'light' ? '#e2e8f0' : '#1b3159';
  const chartAxis = theme === 'light' ? '#64748b' : '#8194bd';
  const chartTooltip =
    theme === 'light'
      ? { background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: 10, color: '#0f172a' }
      : { background: '#0b1734', border: '1px solid #2865a9', borderRadius: 10, color: '#edf4ff' };

  return (
    <>
      <div className="page-toolbar">
        <span className="muted">Report totals are calculated live from Cloud Firestore ledger records (verified payments only).</span>
        <button
          className="btn"
          onClick={() =>
            downloadCsv(
              'platform-schools-report',
              ['Registration No', 'School Name', 'Plan', 'Billing', 'Amount', 'Collected Paid', 'Status'],
              schools.map((s: MappedSchool) => {
                const paid = payments
                  .filter((p: any) => p.schoolId === s.recordId && p.status === 'Verified')
                  .reduce((sum: number, p: any) => sum + p.amount, 0);
                return [s.id, s.name, s.plan, s.billing, s.amount, paid, s.status];
              }),
            )
          }
        >
          <Download size={15} /> Export CSV
        </button>
      </div>
      <div className="stats-grid">
        <Stat icon={Wallet} label="Collected Revenue (Verified)" value={money(metrics.collectedRevenue)} sub={`${metrics.reconciledPaymentsCount} reconciled`} />
        <Stat icon={TrendingUp} label="MRR / ARR" value={`${money(metrics.mrr)} / ${money(metrics.arr)}`} tone="cyan" />
        <Stat icon={Users} label="Platform Users" value={metrics.totalPlatformUsers.toLocaleString('en-IN')} tone="purple" sub={`${metrics.totalStudents} students · ${metrics.totalTeachers} teachers`} />
        <Stat icon={XCircle} label="Refunded / Pending" value={money(metrics.refundedPaymentsAmount)} tone="violet" sub={`Pending: ${money(metrics.pendingPaymentsAmount)}`} />
      </div>
      <div className="dashboard-grid report-grid">
        <Panel title="Revenue Trend" icon={TrendingUp}>
          {revenueSeries.some((item: any) => item.v > 0) ? (
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={revenueSeries}>
                <CartesianGrid stroke={chartGrid} strokeDasharray="3 4" />
                <XAxis dataKey="m" stroke={chartAxis} />
                <YAxis stroke={chartAxis} />
                <Tooltip contentStyle={chartTooltip} />
                <Line dataKey="v" stroke="#20c9ff" strokeWidth={3} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="empty">No verified revenue history is stored yet.</div>
          )}
        </Panel>
        <Panel title="Verified Revenue by Plan" icon={Layers}>
          <div className="plan-revenue">
            {revenueByPlan.map((plan: any) => {
              const percent = planTotal ? `${Math.round((plan.revenue / planTotal) * 100)}%` : '0%';
              return (
                <div key={plan.id}>
                  <span>
                    {plan.name} · {plan.billingCycle}
                  </span>
                  <b>{money(plan.revenue)}</b>
                  <em>{percent}</em>
                  <div className="progress">
                    <i style={{ width: percent }} />
                  </div>
                </div>
              );
            })}
            {!revenueByPlan.length && <div className="empty">No verified payments recorded yet.</div>}
          </div>
        </Panel>
      </div>
      <Panel title="School-Wise Payment & Revenue Summary" icon={School}>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>School</th>
                <th>Plan &amp; Cycle</th>
                <th>Collected (Verified)</th>
                <th>Pending Amount</th>
                <th>Transactions</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {schools.map((s: MappedSchool) => {
                const schoolPays = payments.filter((p: any) => p.schoolId === s.recordId);
                const collected = schoolPays.filter((p: any) => p.status === 'Verified').reduce((sum: number, p: any) => sum + p.amount, 0);
                const pendingAmt = schoolPays.filter((p: any) => p.status === 'Pending').reduce((sum: number, p: any) => sum + p.amount, 0);
                return (
                  <tr key={s.recordId}>
                    <td>{s.name}</td>
                    <td>{s.plan} ({s.billing})</td>
                    <td><b>{money(collected)}</b></td>
                    <td>{money(pendingAmt)}</td>
                    <td>{schoolPays.length}</td>
                    <td>
                      <span className={`badge ${s.status === 'Active' ? 'green' : s.status === 'Trial' ? 'cyan' : 'red'}`}>{s.status}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {schools.length === 0 && <div className="empty">No schools registered yet.</div>}
        </div>
      </Panel>
    </>
  );
}

function Permissions({ schools }: { schools: MappedSchool[] }) {
  const permCols = ['schools.manage', 'subscriptions.verify', 'students.isolate', 'payroll.audit', 'settings.platform'];
  const roles = [
    { name: 'Super Admin', users: 1, perms: ['schools.manage', 'subscriptions.verify', 'students.isolate', 'payroll.audit', 'settings.platform'] },
    { name: 'School Admin', users: schools.length, perms: ['students.isolate', 'payroll.audit'] },
    { name: 'Staff / Teacher', users: 'Per school', perms: ['students.isolate'] },
    { name: 'Parent / Guardian', users: 'Per school', perms: ['students.isolate'] },
  ];
  return (
    <Panel title="Platform Roles & Tenant Isolation Policies" icon={ShieldCheck}>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Role</th>
              {permCols.map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {roles.map((r) => (
              <tr key={r.name}>
                <td>
                  <b>{r.name}</b>
                  <small className="cell-sub">{r.users} accounts</small>
                </td>
                {permCols.map((k) => (
                  <td key={k}>
                    <input type="checkbox" disabled checked={r.perms.includes(k)} aria-label={`${r.name}: ${k}`} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="notice">
        <ShieldCheck size={16} /> Custom granular role matrices inside each school are managed by that school's School Admin.
      </div>
    </Panel>
  );
}

function Plans({
  authUser,
  plans,
  schools,
  onRefresh,
  notify,
}: {
  authUser: User;
  plans: SubscriptionPlan[];
  schools: MappedSchool[];
  onRefresh: () => Promise<void>;
  notify: (msg: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [cycle, setCycle] = useState<'Monthly' | 'Quarterly' | 'Yearly'>('Monthly');
  const [price, setPrice] = useState('12000');
  const [trialDays, setTrialDays] = useState('14');
  const [discountPercent, setDiscountPercent] = useState('0');

  const active = plans.filter((p) => p.isActive).length;
  const average = plans.length ? plans.reduce((t, p) => t + Number(p.price), 0) / plans.length : 0;

  function startEdit(plan: SubscriptionPlan) {
    setEditingId(plan.id);
    setName(plan.name);
    setDescription(plan.description || '');
    setCycle(plan.billingCycle);
    setPrice(String(plan.price));
    setTrialDays(String(plan.trialDays ?? 14));
    setDiscountPercent(String(plan.discountPercent ?? 0));
    setCreating(true);
  }

  function resetForm() {
    setEditingId(null);
    setName('');
    setDescription('');
    setCycle('Monthly');
    setPrice('12000');
    setTrialDays('14');
    setDiscountPercent('0');
    setCreating(false);
  }

  async function savePlan(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const targetPlan = editingId ? plans.find((p) => p.id === editingId) : null;
      await saveSubscriptionPlan(
        enforceUnlimitedPlanPolicy({
          id: editingId || `plan_${Date.now().toString(36)}`,
          name: name.trim(),
          description: description.trim(),
          billingCycle: cycle,
          price: Number(price) || 0,
          trialDays: Number(trialDays) || 0,
          discountPercent: Number(discountPercent) || 0,
          studentLimit: null,
          moduleAccess: targetPlan?.moduleAccess || ['*'],
          isActive: targetPlan ? targetPlan.isActive : true,
          isNew: !editingId,
        }),
        authUser,
      );
      resetForm();
      await onRefresh();
      notify(editingId ? 'Subscription plan updated.' : 'Subscription plan created (Unlimited Students & Teachers).');
    } catch (err: any) {
      notify(err?.message || 'Unable to save subscription plan.');
    }
  }

  return (
    <>
      <div className="stats-grid">
        <Stat icon={Layers} label="Active Plans" value={active} />
        <Stat icon={Users} label="School Subscriptions" value={schools.length} tone="cyan" />
        <Stat icon={CircleDollarSign} label="Average Plan Value" value={money(average)} tone="purple" />
        <Stat icon={TrendingUp} label="Student & Teacher Policy" value="Unlimited" tone="green" sub="No cap in any plan" />
      </div>
      <Panel
        title="Subscription Plans (Students & Teachers Always Unlimited)"
        icon={Crown}
        action={
          <button
            className="mini primary"
            onClick={() => {
              if (creating) resetForm();
              else setCreating(true);
            }}
          >
            <Plus size={13} /> {creating ? 'Close' : 'Add Plan'}
          </button>
        }
      >
        {creating && (
          <form className="form-grid" style={{ marginBottom: 16 }} onSubmit={savePlan}>
            <label>
              Plan Name *
              <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. Growth" />
            </label>
            <label>
              Billing Cycle
              <select value={cycle} onChange={(e) => setCycle(e.target.value as any)}>
                <option value="Monthly">Monthly</option>
                <option value="Quarterly">Quarterly</option>
                <option value="Yearly">Yearly</option>
              </select>
            </label>
            <label>
              Price (₹) *
              <input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} required />
            </label>
            <label>
              Default Trial Days
              <input type="number" min={0} max={180} value={trialDays} onChange={(e) => setTrialDays(e.target.value)} />
            </label>
            <label>
              Default Discount (%)
              <input type="number" min={0} max={100} value={discountPercent} onChange={(e) => setDiscountPercent(e.target.value)} />
            </label>
            <label>
              Students &amp; Teachers
              <input value="Unlimited (Platform Policy)" disabled />
            </label>
            <label className="span2">
              Plan Description
              <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Included modules & SLA details…" />
            </label>
            <div style={{ display: 'flex', alignItems: 'end', gap: 8 }}>
              <button className="btn primary" type="submit">
                {editingId ? 'Update Plan' : 'Save Plan'}
              </button>
              {editingId && (
                <button className="btn" type="button" onClick={resetForm}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        )}
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Plan</th>
                <th>Billing Cycle</th>
                <th>Price</th>
                <th>Trial / Discount</th>
                <th>Students &amp; Teachers</th>
                <th>Schools</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {plans.map((p) => (
                <tr key={p.id}>
                  <td>
                    <b>{p.name}</b>
                    {p.description && <small className="cell-sub">{p.description}</small>}
                  </td>
                  <td>{p.billingCycle}</td>
                  <td>{money(p.price)}</td>
                  <td>{p.trialDays ?? 14}d trial · {p.discountPercent ?? 0}% off</td>
                  <td><span className="badge cyan">Unlimited</span></td>
                  <td>{schools.filter((s) => s.plan === p.name).length}</td>
                  <td>
                    <span className={`badge ${p.isActive ? 'green' : 'red'}`}>{p.isActive ? 'Active' : 'Inactive'}</span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="mini" onClick={() => startEdit(p)}>
                        <Pencil size={12} /> Edit
                      </button>
                      <button
                        type="button"
                        className={`mini ${p.isActive ? 'danger' : 'primary'}`}
                        onClick={async () => {
                          try {
                            await saveSubscriptionPlan(
                              enforceUnlimitedPlanPolicy({
                                ...p,
                                studentLimit: null,
                                isActive: !p.isActive,
                              }),
                              authUser,
                            );
                            await onRefresh();
                            notify(`Plan "${p.name}" ${p.isActive ? 'deactivated' : 'activated'}.`);
                          } catch (err: any) {
                            notify(err?.message || 'Unable to update plan status.');
                          }
                        }}
                      >
                        {p.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}

function Notifications({
  notifications,
  markRead,
}: {
  notifications: PlatformNotification[];
  markRead: (id: string) => void;
}) {
  return (
    <Panel title="Platform Notifications" icon={BellRing}>
      <div className="notification-list">
        {notifications.map((n) => (
          <div className="notification-row" key={n.id}>
            <div className="notice-icon">
              <BellRing size={17} />
            </div>
            <div>
              <b>{n.title}</b>
              <p>{n.body}</p>
              <small>
                {n.schoolName ? `${n.schoolName} · ` : ''}
                {new Date(tsToIso(n.createdAt)).toLocaleString('en-IN')}
              </small>
            </div>
            {!n.readAt && (
              <button className="mini" onClick={() => markRead(n.id)}>
                Mark read
              </button>
            )}
          </div>
        ))}
        {notifications.length === 0 && <div className="empty">No notifications have been recorded.</div>}
      </div>
    </Panel>
  );
}

function Logs({ events = [], system = false }: { events?: PlatformAuditLog[]; system?: boolean }) {
  if (system) {
    return (
      <Panel title="System Status" icon={Activity}>
        <div className="backup-card">
          <Activity size={34} />
          <h2>Cloud Firestore Multi-Tenant Rules Active</h2>
          <p className="muted">All school operations execute directly under tenant-isolated security rules and authenticated Firebase identities.</p>
        </div>
      </Panel>
    );
  }
  return (
    <Panel title="Audit Trail" icon={ScrollText}>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Event</th>
              <th>Actor</th>
              <th>School</th>
              <th>Target</th>
              <th>Time</th>
            </tr>
          </thead>
          <tbody>
            {events.map((ev) => (
              <tr key={ev.id}>
                <td>{ev.action}</td>
                <td>{ev.actorName || 'System'}</td>
                <td>{ev.schoolName || 'Platform'}</td>
                <td>
                  {ev.targetType}
                  {ev.targetId ? ` · ${ev.targetId}` : ''}
                </td>
                <td>{new Date(tsToIso(ev.createdAt)).toLocaleString('en-IN')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {events.length === 0 && <div className="empty">No audit events have been recorded yet.</div>}
      </div>
    </Panel>
  );
}

function Backup({ schools, payments, plans }: { schools: SchoolRecord[]; payments: PlatformPayment[]; plans: SubscriptionPlan[] }) {
  const exportSnapshot = () => {
    const payload = JSON.stringify({ exportedAt: new Date().toISOString(), schools, payments, plans }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `schooldesk-platform-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <Panel title="Platform Persistence & Export" icon={Database}>
      <div className="backup-card">
        <Database size={34} />
        <h2>Cloud Firestore Persistent Storage Active</h2>
        <p className="muted">
          {schools.length} schools, {payments.length} payment records, and {plans.length} subscription plans are stored safely in Cloud Firestore.
        </p>
        <button className="btn primary" style={{ marginTop: 12 }} onClick={exportSnapshot}>
          <Download size={15} /> Download JSON Snapshot
        </button>
      </div>
    </Panel>
  );
}

function SettingsPage({
  authUser,
  settings,
  onSaved,
  notify,
}: {
  authUser: User;
  settings: PlatformSettings | null;
  onSaved: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const [form, setForm] = useState({
    platformName: settings?.platformName || 'School Office Suite',
    supportEmail: settings?.supportEmail || '',
    supportPhone: settings?.supportPhone || '',
    defaultTimezone: settings?.defaultTimezone || 'Asia/Kolkata',
    currency: settings?.currency || 'INR',
    receiptPrefix: settings?.receiptPrefix || 'REC',
    trialDaysDefault: String(settings?.trialDaysDefault ?? 14),
    emailFromName: settings?.emailFromName || 'School Office Suite Billing',
    emailReplyTo: settings?.emailReplyTo || settings?.supportEmail || '',
    emailEnabled: settings?.emailEnabled !== undefined ? Boolean(settings.emailEnabled) : true,
    notifyOnPayment: settings?.notifyOnPayment !== undefined ? Boolean(settings.notifyOnPayment) : true,
    notifyOnRenewal: settings?.notifyOnRenewal !== undefined ? Boolean(settings.notifyOnRenewal) : true,
    notifyOnTicket: settings?.notifyOnTicket !== undefined ? Boolean(settings.notifyOnTicket) : true,
    require2faForSuperAdmin: Boolean(settings?.require2faForSuperAdmin),
    sessionTimeoutMinutes: String(settings?.sessionTimeoutMinutes ?? 480),
    forcePasswordChangeOnReset: settings?.forcePasswordChangeOnReset !== undefined ? Boolean(settings.forcePasswordChangeOnReset) : true,
    passwordMinLength: String(settings?.passwordMinLength ?? 8),
    maintenanceMode: Boolean(settings?.maintenanceMode),
    maintenanceMessage: settings?.maintenanceMessage || 'Scheduled platform maintenance is underway. Normal service will resume shortly.',
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (settings) {
      setForm({
        platformName: settings.platformName || 'School Office Suite',
        supportEmail: settings.supportEmail || '',
        supportPhone: settings.supportPhone || '',
        defaultTimezone: settings.defaultTimezone || 'Asia/Kolkata',
        currency: settings.currency || 'INR',
        receiptPrefix: settings.receiptPrefix || 'REC',
        trialDaysDefault: String(settings.trialDaysDefault ?? 14),
        emailFromName: settings.emailFromName || 'School Office Suite Billing',
        emailReplyTo: settings.emailReplyTo || settings.supportEmail || '',
        emailEnabled: settings.emailEnabled !== undefined ? Boolean(settings.emailEnabled) : true,
        notifyOnPayment: settings.notifyOnPayment !== undefined ? Boolean(settings.notifyOnPayment) : true,
        notifyOnRenewal: settings.notifyOnRenewal !== undefined ? Boolean(settings.notifyOnRenewal) : true,
        notifyOnTicket: settings.notifyOnTicket !== undefined ? Boolean(settings.notifyOnTicket) : true,
        require2faForSuperAdmin: Boolean(settings.require2faForSuperAdmin),
        sessionTimeoutMinutes: String(settings.sessionTimeoutMinutes ?? 480),
        forcePasswordChangeOnReset: settings.forcePasswordChangeOnReset !== undefined ? Boolean(settings.forcePasswordChangeOnReset) : true,
        passwordMinLength: String(settings.passwordMinLength ?? 8),
        maintenanceMode: Boolean(settings.maintenanceMode),
        maintenanceMessage: settings.maintenanceMessage || 'Scheduled platform maintenance is underway. Normal service will resume shortly.',
      });
    }
  }, [settings]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await savePlatformSettings(authUser, {
        ...form,
        trialDaysDefault: Number(form.trialDaysDefault) || 14,
        sessionTimeoutMinutes: Number(form.sessionTimeoutMinutes) || 480,
        passwordMinLength: Math.max(8, Number(form.passwordMinLength) || 8),
      });
      await onSaved();
      notify('Platform configuration saved to Cloud Firestore.');
    } catch (err: any) {
      notify(err?.message || 'Unable to save platform settings.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Platform Branding, Email, Notifications, Security & Maintenance" icon={Settings}>
      <form className="form-grid" onSubmit={save}>
        <label>
          Platform Name *
          <input value={form.platformName} onChange={(e) => setForm({ ...form, platformName: e.target.value })} required />
        </label>
        <label>
          Support Email
          <input type="email" value={form.supportEmail} onChange={(e) => setForm({ ...form, supportEmail: e.target.value })} />
        </label>
        <label>
          Support Phone
          <input value={form.supportPhone} onChange={(e) => setForm({ ...form, supportPhone: e.target.value })} />
        </label>
        <label>
          Default Timezone
          <input value={form.defaultTimezone} onChange={(e) => setForm({ ...form, defaultTimezone: e.target.value })} required />
        </label>
        <label>
          Currency
          <input value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} />
        </label>
        <label>
          Receipt Prefix
          <input value={form.receiptPrefix} onChange={(e) => setForm({ ...form, receiptPrefix: e.target.value })} />
        </label>
        <label>
          Default Trial Period (Days)
          <input type="number" min={0} value={form.trialDaysDefault} onChange={(e) => setForm({ ...form, trialDaysDefault: e.target.value })} />
        </label>
        <label>
          Email Sender Name
          <input value={form.emailFromName} onChange={(e) => setForm({ ...form, emailFromName: e.target.value })} />
        </label>
        <label>
          Email Reply-To
          <input type="email" value={form.emailReplyTo} onChange={(e) => setForm({ ...form, emailReplyTo: e.target.value })} />
        </label>
        <label>
          Session Timeout (Minutes)
          <input type="number" min={15} value={form.sessionTimeoutMinutes} onChange={(e) => setForm({ ...form, sessionTimeoutMinutes: e.target.value })} />
        </label>
        <label>
          Min Password Length
          <input type="number" min={8} max={64} value={form.passwordMinLength} onChange={(e) => setForm({ ...form, passwordMinLength: e.target.value })} />
        </label>
        <label className="span2">
          Maintenance Notice Message
          <input value={form.maintenanceMessage} onChange={(e) => setForm({ ...form, maintenanceMessage: e.target.value })} />
        </label>

        <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" style={{ width: 16, height: 16 }} checked={form.emailEnabled} onChange={(e) => setForm({ ...form, emailEnabled: e.target.checked })} />
          Enable Email Dispatch
        </label>
        <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" style={{ width: 16, height: 16 }} checked={form.notifyOnPayment} onChange={(e) => setForm({ ...form, notifyOnPayment: e.target.checked })} />
          Notify on Payment / UTR
        </label>
        <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" style={{ width: 16, height: 16 }} checked={form.notifyOnRenewal} onChange={(e) => setForm({ ...form, notifyOnRenewal: e.target.checked })} />
          Notify on Renewal Watch
        </label>
        <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" style={{ width: 16, height: 16 }} checked={form.notifyOnTicket} onChange={(e) => setForm({ ...form, notifyOnTicket: e.target.checked })} />
          Notify on Support Ticket
        </label>
        <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" style={{ width: 16, height: 16 }} checked={form.forcePasswordChangeOnReset} onChange={(e) => setForm({ ...form, forcePasswordChangeOnReset: e.target.checked })} />
          Force Password Change on First Login
        </label>
        <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" style={{ width: 16, height: 16 }} checked={form.require2faForSuperAdmin} onChange={(e) => setForm({ ...form, require2faForSuperAdmin: e.target.checked })} />
          Require 2FA Policy for Super Admin
        </label>
        <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" style={{ width: 16, height: 16 }} checked={form.maintenanceMode} onChange={(e) => setForm({ ...form, maintenanceMode: e.target.checked })} />
          Maintenance Mode (Pauses Non-Owner Portals)
        </label>
        <div className="modal-actions" style={{ gridColumn: '1 / -1' }}>
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save Platform Settings'}
          </button>
        </div>
      </form>
    </Panel>
  );
}

function CreateSchoolModal({ close, authUser, plans, schoolForm, setSchoolForm, addSchool, saving, errorMessage, notify }: any) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [stepError, setStepError] = useState('');
  const [generatingPw, setGeneratingPw] = useState(false);

  const set = (k: string, v: string) => {
    setStepError('');
    setSchoolForm({ ...schoolForm, [k]: v });
  };

  const handleGeneratePassword = async () => {
    setGeneratingPw(true);
    setStepError('');
    try {
      const res = await generateTempPasswordFromServer(authUser);
      set('adminPassword', res.tempPassword);
      notify('Strong 12-character temporary password generated.');
    } catch (err: any) {
      const msg = err?.message || 'Unable to generate temporary password.';
      setStepError(msg);
      notify(msg);
    } finally {
      setGeneratingPw(false);
    }
  };

  const validateStep1 = (): boolean => {
    const missing: string[] = [];
    if (!schoolForm.name.trim()) missing.push('School Name');
    if (!schoolForm.reg.trim()) missing.push('Registration Number');
    if (!schoolForm.address.trim()) missing.push('Address');
    if (!schoolForm.city.trim()) missing.push('City');
    if (!schoolForm.state) missing.push('State');
    if (!schoolForm.email.trim()) missing.push('School Email');
    if (missing.length > 0) {
      setStepError(`Please complete required field(s): ${missing.join(', ')}.`);
      return false;
    }
    if (!/^[0-9]{6}$/.test(schoolForm.pin)) {
      setStepError('PIN Code must be a valid 6-digit number.');
      return false;
    }
    if (!/^[0-9]{10}$/.test(schoolForm.phone)) {
      setStepError('School Phone Number must be a valid 10-digit number.');
      return false;
    }
    setStepError('');
    return true;
  };

  const validateStep2 = (): boolean => {
    const missing: string[] = [];
    if (!schoolForm.adminName.trim()) missing.push('Admin Full Name');
    if (!schoolForm.adminEmail.trim()) missing.push('Admin Email');
    if (!schoolForm.adminPassword.trim()) missing.push('Temporary Password');
    if (missing.length > 0) {
      setStepError(`Please complete required admin field(s): ${missing.join(', ')}.`);
      return false;
    }
    if (!/^[0-9]{10}$/.test(schoolForm.adminPhone)) {
      setStepError('Admin Phone Number must be a valid 10-digit number.');
      return false;
    }
    if (schoolForm.adminPassword.length < 10) {
      setStepError('Temporary password must be at least 10 characters (or click "Generate Strong").');
      return false;
    }
    setStepError('');
    return true;
  };

  const goNext = () => {
    if (step === 1 && validateStep1()) setStep(2);
    else if (step === 2 && validateStep2()) setStep(3);
  };

  const goPrev = () => {
    setStepError('');
    if (step === 2) setStep(1);
    else if (step === 3) setStep(2);
  };

  const activeError = stepError || errorMessage;

  return (
    <div className="modal-backdrop" onMouseDown={close}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <small>School Onboarding • Step {step} of 3</small>
            <h2>Onboard New School</h2>
          </div>
          <button onClick={close} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>

        <div className="stepper">
          <span className={step === 1 ? 'on' : ''}>1 &nbsp; School Details</span>
          <span className={step === 2 ? 'on' : ''}>2 &nbsp; Plan &amp; Admin</span>
          <span className={step === 3 ? 'on' : ''}>3 &nbsp; Review &amp; Onboard</span>
        </div>

        {activeError && (
          <div className="danger-banner" style={{ marginBottom: 14 }}>
            <AlertTriangle size={16} />
            <span>{activeError}</span>
          </div>
        )}

        {step === 1 && (
          <div className="form-grid">
            <label>
              School Name *
              <input value={schoolForm.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Green Valley International School" />
            </label>
            <label>
              Registration Number *
              <input value={schoolForm.reg} onChange={(e) => set('reg', e.target.value)} placeholder="SCH/REG/2026/001" />
            </label>
            <label>
              School Type *
              <select value={schoolForm.type} onChange={(e) => set('type', e.target.value)}>
                <option>CBSE</option>
                <option>ICSE</option>
                <option>RBSE</option>
                <option>State Board</option>
                <option>Other</option>
              </select>
            </label>
            <label className="span2">
              Address *
              <input value={schoolForm.address} onChange={(e) => set('address', e.target.value)} placeholder="Complete school address" />
            </label>
            <label>
              State *
              <select
                value={schoolForm.state}
                onChange={(e) => {
                  setStepError('');
                  setSchoolForm({ ...schoolForm, state: e.target.value, city: '' });
                }}
                required
              >
                <option value="">Choose a state</option>
                {indiaStates.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
            <label>
              City *
              <input
                list="school-cities"
                value={schoolForm.city}
                onChange={(e) => set('city', e.target.value)}
                placeholder="Start typing a city"
                required
              />
              <datalist id="school-cities">
                {(indiaCities[schoolForm.state] || []).map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
            <label>
              PIN Code *
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={schoolForm.pin}
                onChange={(e) => set('pin', e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="302001"
                required
              />
            </label>
            <label>
              Phone Number (10 digits) *
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={schoolForm.phone}
                onChange={(e) => set('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="9876543210"
                required
              />
            </label>
            <label>
              Email Address *
              <input type="email" value={schoolForm.email} onChange={(e) => set('email', e.target.value)} placeholder="school@example.com" required />
            </label>
            <label>
              Principal Name
              <input value={schoolForm.principal} onChange={(e) => set('principal', e.target.value)} placeholder="Principal name" />
            </label>
            <label>
              Initial Students (Unlimited)
              <input type="number" value={schoolForm.students} onChange={(e) => set('students', e.target.value)} placeholder="0" />
            </label>
            <label>
              Initial Teachers (Unlimited)
              <input type="number" value={schoolForm.teachers} onChange={(e) => set('teachers', e.target.value)} placeholder="0" />
            </label>
          </div>
        )}

        {step === 2 && (
          <>
            <div className="form-grid">
              <label>
                Subscription Plan
                <select
                  value={schoolForm.plan}
                  onChange={(e) => {
                    const chosen = plans.find((p: SubscriptionPlan) => p.name === e.target.value);
                    setStepError('');
                    setSchoolForm({
                      ...schoolForm,
                      plan: e.target.value,
                      billing: chosen?.billingCycle || schoolForm.billing,
                      amount: chosen ? String(chosen.price) : schoolForm.amount,
                      trialDays: chosen?.trialDays !== undefined ? String(chosen.trialDays) : schoolForm.trialDays,
                    });
                  }}
                >
                  {plans.length > 0 ? (
                    plans.filter((p: SubscriptionPlan) => p.isActive).map((p: SubscriptionPlan) => (
                      <option key={p.id} value={p.name}>
                        {p.name}
                      </option>
                    ))
                  ) : (
                    <>
                      <option>Standard</option>
                      <option>Pro</option>
                      <option>Enterprise</option>
                    </>
                  )}
                </select>
              </label>
              <label>
                Billing Cycle
                <select value={schoolForm.billing} onChange={(e) => set('billing', e.target.value)}>
                  <option>Monthly</option>
                  <option>Quarterly</option>
                  <option>Yearly</option>
                </select>
              </label>
              <label>
                Plan Amount (₹)
                <input type="number" value={schoolForm.amount} onChange={(e) => set('amount', e.target.value)} />
              </label>
              <label>
                Trial Days (0 = Active Paid)
                <input type="number" min={0} max={180} value={schoolForm.trialDays} onChange={(e) => set('trialDays', e.target.value)} />
              </label>
              <label>
                Discount (%)
                <input type="number" min={0} max={100} value={schoolForm.discountPercent} onChange={(e) => set('discountPercent', e.target.value)} />
              </label>
            </div>

            <div className="section-divider">
              <UserPlus size={16} /> Create Primary School Admin <span>Mandatory</span>
            </div>

            <div className="form-grid">
              <label>
                Admin Full Name *
                <input value={schoolForm.adminName} onChange={(e) => set('adminName', e.target.value)} placeholder="e.g. Rajesh Sharma" required />
              </label>
              <label>
                Admin Email *
                <input type="email" value={schoolForm.adminEmail} onChange={(e) => set('adminEmail', e.target.value)} placeholder="admin@school.edu" required />
              </label>
              <label>
                Admin Phone (10 digits) *
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={schoolForm.adminPhone}
                  onChange={(e) => set('adminPhone', e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="9876543210"
                  required
                />
              </label>
              <label className="span2">
                Temporary Password (Min 10 chars — Required change on first login) *
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    style={{ flex: 1, minWidth: 180 }}
                    value={schoolForm.adminPassword}
                    onChange={(e) => set('adminPassword', e.target.value)}
                    placeholder="Click Generate or enter 10+ chars"
                    required
                  />
                  <button type="button" className="btn" disabled={generatingPw} onClick={handleGeneratePassword}>
                    <Wand2 size={14} /> {generatingPw ? 'Generating…' : 'Generate Strong'}
                  </button>
                </div>
              </label>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="kpi-mini-grid">
              <div className="kpi-mini-card">
                <span>School Profile</span>
                <b>{schoolForm.name}</b>
                <small>
                  Reg: {schoolForm.reg} • {schoolForm.type}
                </small>
                <small>
                  {schoolForm.city}, {schoolForm.state} - {schoolForm.pin}
                </small>
                <small>
                  {schoolForm.email} • +91{schoolForm.phone}
                </small>
              </div>
              <div className="kpi-mini-card">
                <span>Subscription &amp; Policy</span>
                <b>
                  {schoolForm.plan} ({schoolForm.billing})
                </b>
                <small>
                  ₹{Number(schoolForm.amount || 0).toLocaleString('en-IN')} • Discount {Number(schoolForm.discountPercent || 0)}%
                </small>
                <small>
                  {Number(schoolForm.trialDays || 0) > 0
                    ? `${schoolForm.trialDays}-day Trial Period`
                    : 'Active Paid Subscription'}
                </small>
                <small>Students &amp; Teachers: Unlimited</small>
              </div>
              <div className="kpi-mini-card">
                <span>Primary School Admin</span>
                <b>{schoolForm.adminName}</b>
                <small>{schoolForm.adminEmail.trim().toLowerCase()}</small>
                <small>+91{schoolForm.adminPhone}</small>
                <small>Password reset required on first login</small>
              </div>
            </div>

            <div className="form-note">
              <ShieldCheck size={16} /> Passwords are hashed server-side with scrypt before saving. Students &amp; teachers remain unlimited on every plan.
            </div>
          </>
        )}

        <div className="modal-actions">
          <button className="btn" type="button" onClick={close}>
            Cancel
          </button>
          {step > 1 && (
            <button className="btn" type="button" disabled={saving} onClick={goPrev}>
              <ChevronLeft size={15} /> Previous
            </button>
          )}
          {step < 3 ? (
            <button className="btn primary" type="button" onClick={goNext}>
              Next <ChevronRight size={15} />
            </button>
          ) : (
            <button className="btn primary" type="button" disabled={saving} onClick={addSchool}>
              {saving ? 'Provisioning…' : 'Create School & Admin'} <ArrowUpRight size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}


