import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Crown,
  GraduationCap,
  KeyRound,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  auth,
  googleAuthProvider,
  testConnection,
} from './lib/firebase';
import {
  completeFirstLoginPasswordChange,
  ensurePlatformInitialized,
  getPlatformSettings,
  getSchoolModuleConfig,
  isOwnerEmail,
  listSchools,
  loginSchoolSubAccount,
  registerServerSession,
  resolvePortalMemberships,
} from './lib/erpDb';
import { PlatformSettings, PortalKind, PortalSession, SchoolRecord } from './lib/types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CampusGlowSvg, Modal } from './components/UiPrimitives';
import { usePlatformTheme } from './lib/useTheme';
import { SuperAdminPortal } from './portals/SuperAdminPortal';
import { SchoolAdminPortal } from './portals/SchoolAdminPortal';
import { StaffPortal } from './portals/StaffPortal';
import { ParentPortal } from './portals/ParentPortal';

function parsePortalFromHash(): PortalKind {
  const h = (window.location.hash || '').toLowerCase();
  if (h.includes('super-admin')) return 'super';
  if (h.includes('school-admin')) return 'school';
  if (h.includes('staff')) return 'staff';
  if (h.includes('parent')) return 'parent';
  return 'launcher';
}

function setHashForPortal(portal: PortalKind) {
  const map: Record<PortalKind, string> = {
    launcher: '#/',
    super: '#/super-admin',
    school: '#/school-admin',
    staff: '#/staff',
    parent: '#/parent',
  };
  if (window.location.hash !== map[portal]) {
    window.location.hash = map[portal];
  }
}

function ErpRoot() {
  const { theme, toggleTheme } = usePlatformTheme();
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [bootBusy, setBootBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [connectionWarning, setConnectionWarning] = useState('');

  const [portal, setPortal] = useState<PortalKind>(() => parsePortalFromHash());
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings | null>(null);
  const [activeSession, setActiveSession] = useState<PortalSession | null>(null);
  const [availableSessions, setAvailableSessions] = useState<PortalSession[]>([]);

  // Sub-account credential modal for entering any School Admin / Staff / Parent account
  const [subLoginModal, setSubLoginModal] = useState<PortalKind | null>(null);
  const [subForm, setSubForm] = useState({ schoolId: '', email: '', password: '' });
  const [subBusy, setSubBusy] = useState(false);
  const [subError, setSubError] = useState('');

  // Mandatory First-Login Password Change enforcement
  const [pendingPasswordChange, setPendingPasswordChange] = useState<{
    session: PortalSession;
    targetPortal: PortalKind;
  } | null>(null);
  const [pwChangeForm, setPwChangeForm] = useState({ newPassword: '', confirmPassword: '' });
  const [pwChangeBusy, setPwChangeBusy] = useState(false);
  const [pwChangeError, setPwChangeError] = useState('');

  useEffect(() => {
    const onHash = () => setPortal(parsePortalFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (!user) {
        setSchools([]);
        setActiveSession(null);
        setAvailableSessions([]);
        setAuthReady(true);
        return;
      }

      setBootBusy(true);
      setAuthError('');
      try {
        await ensurePlatformInitialized(user);
        const conn = await testConnection();
        if (!conn.ok && conn.error) {
          setConnectionWarning(conn.error);
        } else {
          setConnectionWarning('');
        }
        const [loadedSchools, loadedSettings] = await Promise.all([
          listSchools(user),
          getPlatformSettings().catch(() => null),
        ]);
        setSchools(loadedSchools);
        setPlatformSettings(loadedSettings);
        if (loadedSchools.length && !subForm.schoolId) {
          setSubForm((f) => ({ ...f, schoolId: loadedSchools[0].id }));
        }
      } catch (err: any) {
        setAuthError(err?.message || 'Unable to initialize workspace.');
      } finally {
        setBootBusy(false);
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  // Automatically resolve membership if deep-linked via URL hash after reload
  useEffect(() => {
    if (!authUser || !authReady || bootBusy) return;
    if (portal === 'super') {
      if (!isOwnerEmail(authUser.email)) {
        setPortal('launcher');
        setHashForPortal('launcher');
      }
      return;
    }
    if ((portal === 'school' || portal === 'staff' || portal === 'parent') && !activeSession) {
      openPortal(portal);
    }
  }, [authUser, authReady, bootBusy, portal]);

  async function handleGoogleSignIn() {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err: any) {
      setAuthError(err?.message || 'Google sign-in was cancelled or blocked.');
    }
  }

  async function handleLogout() {
    await signOut(auth);
    setActiveSession(null);
    setAvailableSessions([]);
    setPortal('launcher');
    setHashForPortal('launcher');
  }

  async function openPortal(target: PortalKind, preferredSchoolId?: string) {
    if (!authUser) return;
    if (target === 'launcher') {
      setPortal('launcher');
      setHashForPortal('launcher');
      return;
    }
    if (target === 'super') {
      if (!isOwnerEmail(authUser.email)) {
        setAuthError('Super Admin portal is restricted to the platform owner.');
        return;
      }
      registerServerSession(authUser, {
        email: authUser.email || '',
        schoolId: 'platform',
        roleKey: 'super_admin',
        portalKind: 'super',
      }).catch(() => undefined);
      setPortal('super');
      setHashForPortal('super');
      return;
    }

    if (platformSettings?.maintenanceMode && !isOwnerEmail(authUser.email)) {
      setAuthError(
        platformSettings.maintenanceMessage ||
          'Platform maintenance mode is active. School portals are temporarily paused by Super Admin.',
      );
      setPortal('launcher');
      setHashForPortal('launcher');
      return;
    }

    setBootBusy(true);
    setAuthError('');
    try {
      const res = await resolvePortalMemberships(authUser, target);
      setSchools(res.schools);
      if (res.sessions.length > 0) {
        const picked =
          (preferredSchoolId && res.sessions.find((s) => s.schoolId === preferredSchoolId)) ||
          res.sessions[0];
        if (target === 'parent') {
          const pickedSchool = res.schools.find((s) => s.id === picked.schoolId) || { id: picked.schoolId };
          const cfg = await getSchoolModuleConfig(pickedSchool, authUser);
          if (!cfg.enabledModules.includes('parent')) {
            setAuthError(`Parent Portal is currently disabled for ${picked.schoolName}. Contact your School Admin.`);
            setPortal('launcher');
            setHashForPortal('launcher');
            return;
          }
        }
        registerServerSession(authUser, {
          email: picked.memberEmail || authUser.email || '',
          schoolId: picked.schoolId,
          roleKey: picked.roleKey,
          portalKind: target,
        })
          .then((reg) => {
            setActiveSession((prev) => (prev ? { ...prev, sessionId: reg.sessionId, accessToken: reg.accessToken } : prev));
          })
          .catch(() => undefined);

        if (picked.mustChangePassword) {
          setAvailableSessions(res.sessions);
          setPendingPasswordChange({ session: picked, targetPortal: target });
          setPwChangeForm({ newPassword: '', confirmPassword: '' });
          setPwChangeError('');
          return;
        }
        setAvailableSessions(res.sessions);
        setActiveSession(picked);
        setPortal(target);
        setHashForPortal(target);
      } else {
        // No direct Google-email membership found for this portal -> prompt sub-account login
        setSubError('');
        setSubForm((f) => ({
          ...f,
          schoolId: preferredSchoolId || res.schools[0]?.id || schools[0]?.id || '',
          email: '',
          password: '',
        }));
        setSubLoginModal(target);
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Could not resolve school membership.');
    } finally {
      setBootBusy(false);
    }
  }

  async function handleSubAccountSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!authUser || !subLoginModal) return;
    if (platformSettings?.maintenanceMode && !isOwnerEmail(authUser.email)) {
      setSubError(
        platformSettings.maintenanceMessage ||
          'Platform maintenance mode is active. School logins are temporarily paused.',
      );
      return;
    }
    setSubBusy(true);
    setSubError('');
    try {
      if (subLoginModal === 'parent' && subForm.schoolId) {
        const selectedSchool = schools.find((s) => s.id === subForm.schoolId) || { id: subForm.schoolId };
        const cfg = await getSchoolModuleConfig(selectedSchool, authUser);
        if (!cfg.enabledModules.includes('parent')) {
          setSubError(`Parent Portal is currently disabled for ${(selectedSchool as SchoolRecord).name || 'this school'}. Contact your School Admin.`);
          return;
        }
      }
      const session = await loginSchoolSubAccount({
        authUser,
        schoolId: subForm.schoolId,
        email: subForm.email,
        password: subForm.password,
        portalKind: subLoginModal,
      });
      if (session.mustChangePassword) {
        setAvailableSessions([session]);
        setPendingPasswordChange({ session, targetPortal: subLoginModal });
        setPwChangeForm({ newPassword: '', confirmPassword: '' });
        setPwChangeError('');
        setSubLoginModal(null);
        return;
      }
      setAvailableSessions([session]);
      setActiveSession(session);
      setPortal(subLoginModal);
      setHashForPortal(subLoginModal);
      setSubLoginModal(null);
    } catch (err: any) {
      setSubError(err?.message || 'Invalid credentials.');
    } finally {
      setSubBusy(false);
    }
  }

  async function handleMandatoryPasswordUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!authUser || !pendingPasswordChange) return;
    const minLen = Math.max(8, Number(platformSettings?.passwordMinLength || 8));
    if (pwChangeForm.newPassword.length < minLen) {
      setPwChangeError(`New password must be at least ${minLen} characters.`);
      return;
    }
    if (pwChangeForm.newPassword !== pwChangeForm.confirmPassword) {
      setPwChangeError('Passwords do not match.');
      return;
    }
    setPwChangeBusy(true);
    setPwChangeError('');
    try {
      const { session, targetPortal } = pendingPasswordChange;
      await completeFirstLoginPasswordChange({
        authUser,
        schoolId: session.schoolId,
        memberId: session.memberId,
        memberEmail: session.memberEmail,
        newPassword: pwChangeForm.newPassword,
        actorName: session.name,
      });
      const updatedSession: PortalSession = { ...session, mustChangePassword: false };
      setAvailableSessions((prev) =>
        prev.map((s) => (s.memberId === updatedSession.memberId ? updatedSession : s)),
      );
      setActiveSession(updatedSession);
      setPendingPasswordChange(null);
      setPortal(targetPortal);
      setHashForPortal(targetPortal);
    } catch (err: any) {
      setPwChangeError(err?.message || 'Could not update password. Please try again.');
    } finally {
      setPwChangeBusy(false);
    }
  }

  if (!authReady || (authUser && bootBusy && portal === 'launcher' && schools.length === 0)) {
    return (
      <div className={`min-h-screen flex items-center justify-center bg-[#050b1d] text-slate-200 p-6 ${theme === 'light' ? 'erp-theme-scope' : ''}`}>
        <div className="erp-glass rounded-2xl p-8 max-w-sm w-full text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-400 to-violet-600 mx-auto flex items-center justify-center animate-pulse">
            <GraduationCap className="w-6 h-6 text-white" />
          </div>
          <p className="text-sm font-bold text-white">Initializing School Office Suite…</p>
          <p className="text-xs text-slate-400">Connecting to multi-tenant cloud workspace</p>
        </div>
      </div>
    );
  }

  // Unauthenticated Sign-In Screen
  if (!authUser) {
    return (
      <div className={`min-h-screen flex items-center justify-center p-4 sm:p-6 bg-[radial-gradient(ellipse_at_top,#102a63_0%,#061029_45%,#040917_90%)] ${theme === 'light' ? 'erp-theme-scope' : ''}`}>
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-2 gap-6 erp-glass rounded-3xl p-6 sm:p-8"
        >
          <div className="flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-cyan-400/35 bg-cyan-500/10 text-cyan-300 text-xs font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" /> Multi-Tenant School ERP
                </div>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="erp-btn-secondary !px-2.5 !py-1.5 text-xs"
                  title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} theme`}
                  aria-label="Toggle theme"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-tight">
                School Office Suite
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                Unified multi-school ERP platform with isolated portals for Super Admin, School Admin, Teachers & Staff, and Parents.
              </p>
            </div>

            <div className="rounded-2xl border border-[#1f3e71] bg-[#07132c]/80 p-4 flex items-center justify-center">
              <CampusGlowSvg className="w-full max-w-[280px] h-auto" />
            </div>
          </div>

          <div className="flex flex-col justify-center space-y-5 rounded-2xl border border-[#22477d] bg-[#081533]/85 p-6">
            <div>
              <h2 className="text-lg font-bold text-white">Sign in to Workspace</h2>
              <p className="text-xs text-slate-400 mt-1">
                Authenticate with your Google account to unlock your authorized school portals.
              </p>
            </div>

            {authError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              className="w-full erp-btn-primary !py-3 text-sm justify-center"
            >
              Continue with Google <ArrowRight className="w-4 h-4" />
            </button>

            <div className="text-[11px] text-slate-400 space-y-1 pt-2 border-t border-[#1b3665]">
              <p>• Platform Owner unlocks Super Admin & multi-school oversight.</p>
              <p>• School Admins, Staff & Parents access their assigned school tenant.</p>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  // Active Portal Renderers
  if (portal === 'super' && isOwnerEmail(authUser.email)) {
    return (
      <SuperAdminPortal
        authUser={authUser}
        onLogout={handleLogout}
        onSwitchPortal={(target, schoolId) => openPortal(target, schoolId)}
      />
    );
  }

  if (portal === 'school' && activeSession) {
    return (
      <SchoolAdminPortal
        authUser={authUser}
        session={activeSession}
        availableSessions={availableSessions}
        schools={schools}
        onSelectSession={(next) => setActiveSession(next)}
        onSwitchPortal={() => {
          setActiveSession(null);
          openPortal('launcher');
        }}
        onLogout={handleLogout}
      />
    );
  }

  if (portal === 'staff' && activeSession) {
    return (
      <StaffPortal
        authUser={authUser}
        session={activeSession}
        school={schools.find((s) => s.id === activeSession.schoolId)}
        availableSessions={availableSessions}
        onSelectSession={(next) => setActiveSession(next)}
        onSwitchPortal={() => {
          setActiveSession(null);
          openPortal('launcher');
        }}
        onLogout={handleLogout}
      />
    );
  }

  if (portal === 'parent' && activeSession) {
    return (
      <ParentPortal
        authUser={authUser}
        session={activeSession}
        availableSessions={availableSessions}
        onSelectSession={(next) => setActiveSession(next)}
        onSwitchPortal={() => {
          setActiveSession(null);
          openPortal('launcher');
        }}
        onLogout={handleLogout}
      />
    );
  }

  // Portal Launcher
  const owner = isOwnerEmail(authUser.email);
  const activeSchools = schools.filter((s) => s.status === 'ACTIVE');

  return (
    <div className={`min-h-screen bg-[radial-gradient(ellipse_at_top,#102a63_0%,#061029_45%,#040917_90%)] text-slate-100 p-4 sm:p-8 ${theme === 'light' ? 'erp-theme-scope' : ''}`}>
      <div className="max-w-6xl mx-auto space-y-6">
        {platformSettings?.maintenanceMode && (
          <div className="rounded-xl border border-amber-500/50 bg-amber-950/75 px-4 py-3 text-xs text-amber-100 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <b>Platform Maintenance Mode:</b>{' '}
              {platformSettings.maintenanceMessage ||
                'Scheduled maintenance is active. Non-owner portal logins are temporarily paused.'}
            </span>
          </div>
        )}

        {connectionWarning && (
          <div className="rounded-xl border border-amber-500/45 bg-amber-950/70 px-4 py-3 text-xs text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{connectionWarning}</span>
          </div>
        )}

        {authError && (
          <div className="rounded-xl border border-rose-500/45 bg-rose-950/70 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{authError}</span>
          </div>
        )}

        <header className="erp-glass rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-400 via-blue-500 to-violet-600 flex items-center justify-center shadow-[0_0_20px_rgba(34,211,238,0.45)]">
              <GraduationCap className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-white">School Office Suite</h1>
              <p className="text-xs text-slate-300">
                Signed in as <b className="text-cyan-300">{authUser.email}</b> · {activeSchools.length} active school(s)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="erp-btn-secondary text-xs"
              title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} theme`}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="erp-btn-secondary text-xs"
            >
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
        </header>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className={`grid grid-cols-1 md:grid-cols-2 ${owner ? 'xl:grid-cols-4' : 'xl:grid-cols-3'} gap-5`}
        >
          {owner && (
            <div className="erp-glass-violet rounded-2xl p-5 flex flex-col justify-between space-y-5 hover:-translate-y-0.5 transition-transform">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-xl bg-violet-500/20 border border-violet-400/40 flex items-center justify-center text-violet-300">
                  <Crown className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">Super Admin Portal</h2>
                  <p className="text-xs text-slate-300 mt-1">
                    Platform-wide school onboarding, subscriptions, UTR payment verification, audit logs & settings.
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => openPortal('super')} className="w-full erp-btn-primary">
                Enter Super Admin <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="erp-glass-cyan rounded-2xl p-5 flex flex-col justify-between space-y-5 hover:-translate-y-0.5 transition-transform">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300">
                <Building2 className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">School Admin Portal</h2>
                <p className="text-xs text-slate-300 mt-1">
                  Complete school operations: students, staff, roles, fees, payroll, attendance, transport, hostel & reports.
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <button type="button" onClick={() => openPortal('school')} className="w-full erp-btn-primary">
                Open School Admin <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubError('');
                  setSubForm({ schoolId: activeSchools[0]?.id || schools[0]?.id || '', email: '', password: '' });
                  setSubLoginModal('school');
                }}
                className="w-full erp-btn-secondary text-xs"
              >
                <KeyRound className="w-3.5 h-3.5" /> Sign in with School Admin Email
              </button>
            </div>
          </div>

          <div className="erp-glass-emerald rounded-2xl p-5 flex flex-col justify-between space-y-5 hover:-translate-y-0.5 transition-transform">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
                <UserCheck className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">Staff & Department Portal</h2>
                <p className="text-xs text-slate-300 mt-1">
                  Role-scoped workspace for Teachers, Accountants, Dept Managers, Bus/Hostel Incharges & Librarians.
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <button type="button" onClick={() => openPortal('staff')} className="w-full erp-btn-primary">
                Open Staff Portal <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubError('');
                  setSubForm({ schoolId: activeSchools[0]?.id || schools[0]?.id || '', email: '', password: '' });
                  setSubLoginModal('staff');
                }}
                className="w-full erp-btn-secondary text-xs"
              >
                <KeyRound className="w-3.5 h-3.5" /> Sign in with Staff Credentials
              </button>
            </div>
          </div>

          <div className="erp-glass rounded-2xl p-5 flex flex-col justify-between space-y-5 hover:-translate-y-0.5 transition-transform">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">Parent / Guardian Portal</h2>
                <p className="text-xs text-slate-300 mt-1">
                  Child attendance, fee demands & official receipts, report cards, homework & school alerts.
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <button type="button" onClick={() => openPortal('parent')} className="w-full erp-btn-primary">
                Open Parent Portal <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubError('');
                  setSubForm({ schoolId: activeSchools[0]?.id || schools[0]?.id || '', email: '', password: '' });
                  setSubLoginModal('parent');
                }}
                className="w-full erp-btn-secondary text-xs"
              >
                <KeyRound className="w-3.5 h-3.5" /> Sign in with Parent Credentials
              </button>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Sub-Account Email + Password Login Modal */}
      <Modal
        open={Boolean(subLoginModal)}
        title={`Sign in to ${subLoginModal === 'school' ? 'School Admin' : subLoginModal === 'staff' ? 'Staff' : 'Parent'} Portal`}
        subtitle="School Sub-Account Verification"
        onClose={() => setSubLoginModal(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSubAccountSubmit} className="space-y-3.5">
          {subError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
              {subError}
            </div>
          )}

          <label className="block text-xs text-slate-300 space-y-1">
            <span>Select School *</span>
            <select
              required
              className="erp-input"
              value={subForm.schoolId}
              onChange={(e) => setSubForm({ ...subForm, schoolId: e.target.value })}
            >
              <option value="">Choose school</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code}) — {s.status}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs text-slate-300 space-y-1">
            <span>Account Email *</span>
            <input
              type="email"
              required
              placeholder="name@school.edu"
              className="erp-input"
              value={subForm.email}
              onChange={(e) => setSubForm({ ...subForm, email: e.target.value })}
            />
          </label>

          <label className="block text-xs text-slate-300 space-y-1">
            <span>Password *</span>
            <input
              type="password"
              required
              placeholder="Enter portal password"
              className="erp-input"
              value={subForm.password}
              onChange={(e) => setSubForm({ ...subForm, password: e.target.value })}
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSubLoginModal(null)} className="erp-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={subBusy} className="erp-btn-primary">
              {subBusy ? 'Verifying…' : 'Enter Portal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Mandatory First-Login / Reset Password Change Modal */}
      <Modal
        open={Boolean(pendingPasswordChange)}
        title="Password Update Required"
        subtitle={
          pendingPasswordChange
            ? `${pendingPasswordChange.session.schoolName} · ${pendingPasswordChange.session.memberEmail}`
            : ''
        }
        onClose={() => setPendingPasswordChange(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleMandatoryPasswordUpdate} className="space-y-3.5">
          <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/40 px-3.5 py-2.5 text-xs text-cyan-100">
            For account security, you must set a personal password before entering your portal for the first time (or after a credential reset).
          </div>

          {pwChangeError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
              {pwChangeError}
            </div>
          )}

          <label className="block text-xs text-slate-300 space-y-1">
            <span>New Password (min {Math.max(8, Number(platformSettings?.passwordMinLength || 8))} chars) *</span>
            <input
              type="password"
              required
              minLength={Math.max(8, Number(platformSettings?.passwordMinLength || 8))}
              placeholder="Choose a strong personal password"
              className="erp-input"
              value={pwChangeForm.newPassword}
              onChange={(e) => setPwChangeForm({ ...pwChangeForm, newPassword: e.target.value })}
            />
          </label>

          <label className="block text-xs text-slate-300 space-y-1">
            <span>Confirm New Password *</span>
            <input
              type="password"
              required
              minLength={Math.max(8, Number(platformSettings?.passwordMinLength || 8))}
              placeholder="Re-enter your new password"
              className="erp-input"
              value={pwChangeForm.confirmPassword}
              onChange={(e) => setPwChangeForm({ ...pwChangeForm, confirmPassword: e.target.value })}
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPendingPasswordChange(null)}
              className="erp-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={pwChangeBusy} className="erp-btn-primary">
              {pwChangeBusy ? 'Updating…' : 'Update Password & Enter Portal'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ErpRoot />
    </ErrorBoundary>
  );
}
