import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
  PLATFORM_OWNER_EMAIL,
  PLATFORM_OWNER_EMAILS,
} from './firebase';
import {
  DEFAULT_ROLE_TEMPLATES,
  ERP_MODULES,
  flattenPermissionMatrix,
  ModulePermissionMap,
  PlatformAnnouncement,
  PlatformAuditLog,
  PlatformNotification,
  PlatformPayment,
  PlatformSettings,
  PortalKind,
  PortalSession,
  SchoolEntityDoc,
  SchoolMember,
  SchoolRecord,
  ServerLoginHistoryEntry,
  ServerSessionRecord,
  SubscriptionHistoryEntry,
  SubscriptionPlan,
  SuperAdminSecurityConfig,
  SupportTicket,
  SystemDiagnosticsSnapshot,
  TicketInternalNote,
} from './types';
import { enforceUnlimitedPlanPolicy } from './platformAnalytics';

export function makeId(prefix = 'rec'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function tsToIso(value: any): string {
  if (!value) return new Date().toISOString();
  if (typeof value === 'string') return value;
  if (typeof value?.toDate === 'function') return value.toDate().toISOString();
  if (typeof value?.seconds === 'number') return new Date(value.seconds * 1000).toISOString();
  return new Date(value).toISOString();
}

function normalizeEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

function buildAccessEmails(base: Array<string | null | undefined>, extra?: string | null): string[] {
  const merged = [
    ...PLATFORM_OWNER_EMAILS,
    ...base.filter(Boolean).map((e) => normalizeEmail(String(e))),
    extra ? normalizeEmail(extra) : '',
  ].filter(Boolean);
  return Array.from(new Set(merged)).slice(0, 95);
}

export function cleanPayload<T>(val: T): T {
  if (Array.isArray(val)) {
    return val
      .filter((v) => v !== undefined)
      .map((v) => cleanPayload(v)) as unknown as T;
  }
  if (val && typeof val === 'object') {
    const proto = Object.getPrototypeOf(val);
    if (proto !== Object.prototype && proto !== null) {
      return val;
    }
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val as Record<string, any>)) {
      if (v !== undefined) {
        out[k] = cleanPayload(v);
      }
    }
    return out as T;
  }
  return val;
}

async function apiPost<T = any>(authUser: User, url: string, body: Record<string, any> = {}): Promise<T> {
  const send = async (forceRefresh: boolean) => {
    const idToken = await authUser.getIdToken(forceRefresh);
    return fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(body),
    });
  };
  let res = await send(false);
  if (res.status === 401) {
    res = await send(true);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

async function apiGet<T = any>(authUser: User, url: string): Promise<T> {
  const send = async (forceRefresh: boolean) => {
    const idToken = await authUser.getIdToken(forceRefresh);
    return fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
  };
  let res = await send(false);
  if (res.status === 401) {
    res = await send(true);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function generateTempPasswordFromServer(authUser: User): Promise<{
  tempPassword: string;
  salt: string;
  hash: string;
  algorithm: string;
}> {
  return apiPost(authUser, '/api/security/generate-temp-password', {});
}

export async function hashPasswordOnServer(
  authUser: User,
  password: string,
): Promise<{ salt: string; hash: string; algorithm: string }> {
  return apiPost(authUser, '/api/security/hash-password', { password });
}

// Legacy fallback SHA-256 hash helper (kept only for environments without authUser context)
export async function hashSecret(password: string, existingSalt?: string): Promise<{ salt: string; hash: string }> {
  const salt = existingSalt || makeId('slt');
  const data = new TextEncoder().encode(`${salt}::${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hash = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return { salt, hash };
}

export async function verifySecret(password: string, salt: string, expectedHash: string): Promise<boolean> {
  const { hash } = await hashSecret(password, salt);
  return hash === expectedHash;
}

export function isOwnerEmail(email: string | null | undefined): boolean {
  const norm = normalizeEmail(email || '');
  return Boolean(norm && (norm === PLATFORM_OWNER_EMAIL || PLATFORM_OWNER_EMAILS.includes(norm)));
}

// ============================================================================
// BOOTSTRAP & USER SYNC
// ============================================================================

export async function ensurePlatformInitialized(user: User): Promise<void> {
  const email = normalizeEmail(user.email || '');
  const uid = user.uid;

  try {
    // 1. User profile + private doc
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    const owner = isOwnerEmail(email);

    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid,
        displayName: (user.displayName || email.split('@')[0] || 'User').slice(0, 120),
        roleKeys: owner ? ['super_admin'] : [],
        status: 'ACTIVE',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const privRef = doc(db, 'users', uid, 'private', 'profile');
    const privSnap = await getDoc(privRef);
    if (!privSnap.exists()) {
      await setDoc(privRef, {
        uid,
        email,
        schoolIds: [],
        updatedAt: serverTimestamp(),
      });
    }

    if (!owner) return;

    // 2. Owner admin marker
    const adminRef = doc(db, 'admins', uid);
    const adminSnap = await getDoc(adminRef);
    if (!adminSnap.exists()) {
      await setDoc(adminRef, {
        uid,
        email,
        createdAt: serverTimestamp(),
      });
    }

    // 3. Default platform settings
    const settingsRef = doc(db, 'platform_settings', 'global');
    const settingsSnap = await getDoc(settingsRef);
    if (!settingsSnap.exists()) {
      await setDoc(settingsRef, {
        platformName: 'School Office Suite',
        supportEmail: email,
        maintenanceMode: false,
        maintenanceMessage: 'Scheduled platform maintenance is underway. Normal service will resume shortly.',
        defaultTimezone: 'Asia/Kolkata',
        currency: 'INR',
        receiptPrefix: 'REC',
        defaultPlan: 'Pro',
        trialDaysDefault: 14,
        allowSelfSignup: false,
        emailFromName: 'School Office Suite Billing',
        emailReplyTo: email,
        emailEnabled: true,
        notifyOnPayment: true,
        notifyOnRenewal: true,
        notifyOnTicket: true,
        require2faForSuperAdmin: false,
        sessionTimeoutMinutes: 480,
        forcePasswordChangeOnReset: true,
        passwordMinLength: 8,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
    }

    // 4. Default subscription plans (ALL plans guarantee unlimited students & teachers)
    const planSeeds: Array<Omit<SubscriptionPlan, 'createdAt'>> = [
      {
        id: 'plan_standard',
        name: 'Standard',
        description: 'Core academics, attendance, student profiles, and fee collection with unlimited students & teachers.',
        billingCycle: 'Monthly',
        price: 7500,
        trialDays: 14,
        discountPercent: 0,
        studentLimit: null,
        moduleAccess: ['students', 'staff', 'attendance', 'fees', 'academics'],
        isActive: true,
      },
      {
        id: 'plan_pro',
        name: 'Pro',
        description: 'Full campus ERP including payroll, transport, hostel, library, and inventory with unlimited students & teachers.',
        billingCycle: 'Monthly',
        price: 15000,
        trialDays: 14,
        discountPercent: 0,
        studentLimit: null,
        moduleAccess: ['students', 'staff', 'attendance', 'fees', 'academics', 'payroll', 'transport', 'hostel', 'library', 'inventory'],
        isActive: true,
      },
      {
        id: 'plan_enterprise',
        name: 'Enterprise',
        description: 'Complete unrestricted platform access with priority SLA and unlimited students & teachers.',
        billingCycle: 'Yearly',
        price: 150000,
        trialDays: 30,
        discountPercent: 0,
        studentLimit: null,
        moduleAccess: ['*'],
        isActive: true,
      },
    ];

    for (const plan of planSeeds) {
      const pRef = doc(db, 'subscription_plans', plan.id);
      const pSnap = await getDoc(pRef);
      if (!pSnap.exists()) {
        await setDoc(pRef, { ...enforceUnlimitedPlanPolicy(plan), createdAt: serverTimestamp() });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'bootstrap');
  }
}

// ============================================================================
// SUPER ADMIN OPERATIONS
// ============================================================================

export async function listSchools(authUser: User): Promise<SchoolRecord[]> {
  const email = normalizeEmail(authUser.email || '');
  try {
    const colRef = collection(db, 'schools');
    const q = isOwnerEmail(email)
      ? query(colRef)
      : query(colRef, where('accessEmails', 'array-contains', email));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SchoolRecord)
      .sort((a, b) => tsToIso(b.createdAt).localeCompare(tsToIso(a.createdAt)));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'schools');
  }
}

export async function createSchoolWithAdmin(
  authUser: User,
  input: {
    registrationNo: string;
    name: string;
    type: string;
    address: string;
    city: string;
    state: string;
    postalCode: string;
    phone: string;
    email: string;
    principalName?: string;
    studentCount?: number;
    teacherCount?: number;
    planName: string;
    billingCycle: 'Monthly' | 'Quarterly' | 'Yearly';
    planPrice: number;
    trialDays?: number;
    discountPercent?: number;
    adminName: string;
    adminEmail: string;
    adminPhone: string;
    adminPassword: string;
  },
): Promise<SchoolRecord> {
  const schoolId = makeId('sch');
  const memberId = makeId('mem');
  const credId = makeId('crd');
  const auditId = makeId('aud');
  const notifId = makeId('ntf');
  const subHistId = makeId('sub');
  const cleanedReg = input.registrationNo.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const code = (
    cleanedReg.length >= 2
      ? cleanedReg.slice(-8)
      : `${cleanedReg}SCH${makeId('').slice(-4)}`.toUpperCase()
  ).slice(0, 8);
  const adminEmail = normalizeEmail(input.adminEmail);
  const schoolEmail = normalizeEmail(input.email);
  const accessEmails = buildAccessEmails([adminEmail, schoolEmail, authUser.email]);

  const now = new Date();
  const trialDays = Math.max(0, Number(input.trialDays || 0));
  const endsAt = new Date(now);
  if (trialDays > 0) {
    endsAt.setDate(endsAt.getDate() + trialDays);
  } else {
    endsAt.setDate(endsAt.getDate() + (input.billingCycle === 'Yearly' ? 365 : input.billingCycle === 'Quarterly' ? 90 : 30));
  }

  const schoolDoc: SchoolRecord = cleanPayload({
    id: schoolId,
    registrationNo: input.registrationNo.trim(),
    code,
    name: input.name.trim(),
    type: input.type || 'CBSE',
    address: input.address.trim(),
    city: input.city.trim(),
    state: input.state.trim(),
    postalCode: input.postalCode.trim(),
    phone: input.phone.trim(),
    email: schoolEmail,
    principalName: (input.principalName || input.adminName).trim(),
    studentCount: Number(input.studentCount) || 0,
    teacherCount: Number(input.teacherCount) || 0,
    status: 'ACTIVE',
    planName: input.planName || 'Pro',
    billingCycle: input.billingCycle || 'Monthly',
    planPrice: Number(input.planPrice) || 15000,
    discountPercent: Math.min(100, Math.max(0, Number(input.discountPercent || 0))),
    subscriptionStatus: trialDays > 0 ? 'TRIALING' : 'ACTIVE',
    subscriptionStartsAt: now.toISOString(),
    subscriptionEndsAt: endsAt.toISOString(),
    trialEndsAt: trialDays > 0 ? endsAt.toISOString() : undefined,
    primaryAdminName: input.adminName.trim(),
    primaryAdminEmail: adminEmail,
    primaryAdminPhone: input.adminPhone.trim(),
    accessEmails,
    createdByUid: authUser.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const { salt, hash, algorithm } = await hashPasswordOnServer(authUser, input.adminPassword);

  const adminMatrix = DEFAULT_ROLE_TEMPLATES[0].matrix;
  const adminPerms = ['*', ...flattenPermissionMatrix(adminMatrix)];

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'schools', schoolId), schoolDoc);

    // Primary School Admin Member (requires password change on first sub-account login)
    batch.set(doc(db, 'schools', schoolId, 'members', memberId), {
      id: memberId,
      schoolId,
      recordType: 'member',
      status: 'ACTIVE',
      userEmail: adminEmail,
      accessEmails,
      payload: {
        id: memberId,
        schoolId,
        userEmail: adminEmail,
        name: input.adminName.trim(),
        phone: input.adminPhone.trim(),
        roleKey: 'school_admin',
        roleName: 'School Admin',
        departmentId: null,
        canCreateSubordinates: true,
        permissions: adminPerms,
        permissionMatrix: adminMatrix,
        active: true,
        mustChangePassword: true,
        lastLoginAt: null,
        linkedStudentIds: [],
      },
      createdByUid: authUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Credential verifier (never stores plaintext password)
    batch.set(doc(db, 'schools', schoolId, 'credentials', credId), {
      id: credId,
      schoolId,
      recordType: 'credential',
      status: 'ACTIVE',
      userEmail: adminEmail,
      accessEmails,
      payload: {
        email: adminEmail,
        salt,
        hash,
        algorithm,
        mustChangePassword: true,
        roleKey: 'school_admin',
        memberId,
        name: input.adminName.trim(),
        active: true,
      },
      createdByUid: authUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (adminEmail === normalizeEmail(authUser.email || '')) {
      batch.set(doc(db, 'schools', schoolId, 'uid_roles', authUser.uid), {
        uid: authUser.uid,
        schoolId,
        memberId,
        email: adminEmail,
        roleKey: 'school_admin',
        permissions: adminPerms.slice(0, 75),
        active: true,
        createdAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'subscription_history', subHistId), cleanPayload({
      id: subHistId,
      schoolId,
      schoolName: schoolDoc.name,
      action: trialDays > 0 ? 'TRIAL_CONFIGURED' : 'ASSIGNED',
      newPlan: schoolDoc.planName,
      billingCycle: schoolDoc.billingCycle,
      amount: schoolDoc.planPrice,
      discountPercent: schoolDoc.discountPercent || 0,
      trialDays,
      newEndsAt: endsAt.toISOString(),
      notes: trialDays > 0 ? `${trialDays}-day trial period initialized.` : 'Initial subscription provisioned.',
      actorUid: authUser.uid,
      actorName: authUser.displayName || authUser.email || 'Super Admin',
      accessEmails,
      createdAt: serverTimestamp(),
    }));

    batch.set(doc(db, 'platform_audit_logs', auditId), {
      id: auditId,
      schoolId,
      schoolName: schoolDoc.name,
      actorUid: authUser.uid,
      actorName: authUser.displayName || authUser.email || 'Super Admin',
      action: 'SCHOOL_CREATED',
      targetType: 'School',
      targetId: schoolDoc.registrationNo,
      details: { plan: schoolDoc.planName, adminEmail, trialDays },
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      schoolId,
      schoolName: schoolDoc.name,
      userEmail: adminEmail,
      title: `School Onboarded: ${schoolDoc.name}`,
      body: `Registration ${schoolDoc.registrationNo} activated on ${schoolDoc.planName} (${schoolDoc.billingCycle}). Primary Admin: ${input.adminName}.`,
      category: 'SCHOOL_ONBOARD',
      accessEmails,
      createdByUid: authUser.uid,
      createdAt: serverTimestamp(),
    });

    // Commit core school + primary admin + credential + history first (stays well under Firestore 20-access batch limit)
    await batch.commit();

    // Seed default role templates in a follow-up batch once parent school document exists
    const roleBatch = writeBatch(db);
    for (const tpl of DEFAULT_ROLE_TEMPLATES) {
      const roleId = `role_${tpl.key}`;
      roleBatch.set(doc(db, 'schools', schoolId, 'custom_roles', roleId), {
        id: roleId,
        schoolId,
        recordType: 'custom_role',
        status: 'ACTIVE',
        accessEmails,
        payload: {
          key: tpl.key,
          name: tpl.name,
          description: tpl.description,
          isSystem: true,
          matrix: tpl.matrix,
          permissions: flattenPermissionMatrix(tpl.matrix),
        },
        createdByUid: authUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await roleBatch.commit();

    return {
      ...schoolDoc,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `schools/${schoolId}`);
  }
}

export async function updateSchoolStatus(
  authUser: User,
  schoolId: string,
  status: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED',
  schoolName?: string,
  reason?: string,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'schools', schoolId), cleanPayload({
      status,
      suspendedAt: status === 'SUSPENDED' ? new Date().toISOString() : undefined,
      suspensionReason: status === 'SUSPENDED' ? reason || 'Suspended by Super Admin' : undefined,
      updatedAt: serverTimestamp(),
    }));
    const auditId = makeId('aud');
    batch.set(doc(db, 'platform_audit_logs', auditId), {
      id: auditId,
      schoolId,
      schoolName: schoolName || schoolId,
      actorUid: authUser.uid,
      actorName: authUser.displayName || authUser.email || 'Super Admin',
      action: status === 'ACTIVE' ? 'SCHOOL_REACTIVATED' : status === 'SUSPENDED' ? 'SCHOOL_SUSPENDED' : 'SCHOOL_ARCHIVED',
      targetType: 'School',
      targetId: schoolId,
      details: { status, reason: reason || null },
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `schools/${schoolId}`);
  }
}

export async function updateSchoolDetailsBySuperAdmin(
  authUser: User,
  school: SchoolRecord,
  patch: Partial<
    Pick<
      SchoolRecord,
      | 'name'
      | 'registrationNo'
      | 'type'
      | 'address'
      | 'city'
      | 'state'
      | 'postalCode'
      | 'phone'
      | 'email'
      | 'principalName'
      | 'studentCount'
      | 'teacherCount'
      | 'primaryAdminName'
      | 'primaryAdminEmail'
      | 'primaryAdminPhone'
    >
  >,
): Promise<void> {
  try {
    const nextAdminEmail = patch.primaryAdminEmail ? normalizeEmail(patch.primaryAdminEmail) : school.primaryAdminEmail;
    const nextSchoolEmail = patch.email ? normalizeEmail(patch.email) : school.email;
    const nextAccessEmails = buildAccessEmails([...(school.accessEmails || []), nextAdminEmail, nextSchoolEmail], authUser.email);

    const batch = writeBatch(db);
    batch.update(doc(db, 'schools', school.id), cleanPayload({
      ...patch,
      email: nextSchoolEmail,
      primaryAdminEmail: nextAdminEmail,
      studentCount: patch.studentCount !== undefined ? Number(patch.studentCount) : school.studentCount,
      teacherCount: patch.teacherCount !== undefined ? Number(patch.teacherCount) : school.teacherCount,
      accessEmails: nextAccessEmails,
      updatedAt: serverTimestamp(),
    }));

    const auditId = makeId('aud');
    batch.set(doc(db, 'platform_audit_logs', auditId), {
      id: auditId,
      schoolId: school.id,
      schoolName: patch.name || school.name,
      actorUid: authUser.uid,
      actorName: authUser.displayName || authUser.email || 'Super Admin',
      action: 'SCHOOL_DETAILS_UPDATED',
      targetType: 'School',
      targetId: school.id,
      details: { updatedFields: Object.keys(patch) },
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `schools/${school.id}`);
  }
}

export async function updateSchoolProfile(
  schoolId: string,
  patch: Partial<Pick<SchoolRecord, 'name' | 'phone' | 'email' | 'address' | 'city' | 'state' | 'postalCode' | 'principalName'>>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'schools', schoolId), {
      ...cleanPayload(patch),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `schools/${schoolId}`);
  }
}

export async function manageSchoolSubscription(
  authUser: User,
  school: SchoolRecord,
  input: {
    action: SubscriptionHistoryEntry['action'];
    planName?: string;
    billingCycle?: 'Monthly' | 'Quarterly' | 'Yearly';
    planPrice?: number;
    discountPercent?: number;
    extendDays?: number;
    trialDays?: number;
    notes?: string;
  },
): Promise<void> {
  const histId = makeId('sub');
  const auditId = makeId('aud');
  const notifId = makeId('ntf');

  const now = new Date();
  const baseEnd = school.subscriptionEndsAt && new Date(school.subscriptionEndsAt) > now
    ? new Date(school.subscriptionEndsAt)
    : new Date(now);

  let nextEnd = new Date(baseEnd);
  let nextSubStatus = school.subscriptionStatus || 'ACTIVE';
  let nextSchoolStatus = school.status;
  const nextCycle = input.billingCycle || school.billingCycle || 'Monthly';

  if (input.action === 'RENEWED' || input.action === 'ASSIGNED' || input.action === 'UPGRADED' || input.action === 'DOWNGRADED') {
    const startRef = input.action === 'RENEWED' ? baseEnd : now;
    nextEnd = new Date(startRef);
    nextEnd.setDate(nextEnd.getDate() + (nextCycle === 'Yearly' ? 365 : nextCycle === 'Quarterly' ? 90 : 30));
    nextSubStatus = 'ACTIVE';
    nextSchoolStatus = 'ACTIVE';
  } else if (input.action === 'EXTENDED') {
    nextEnd = new Date(baseEnd);
    nextEnd.setDate(nextEnd.getDate() + Math.max(1, Number(input.extendDays || 30)));
    nextSubStatus = 'ACTIVE';
    nextSchoolStatus = 'ACTIVE';
  } else if (input.action === 'TRIAL_CONFIGURED') {
    const days = Math.max(1, Number(input.trialDays || 14));
    nextEnd = new Date(now);
    nextEnd.setDate(nextEnd.getDate() + days);
    nextSubStatus = 'TRIALING';
    nextSchoolStatus = 'ACTIVE';
  } else if (input.action === 'SUSPENDED') {
    nextSubStatus = 'SUSPENDED';
  } else if (input.action === 'REACTIVATED') {
    nextSubStatus = 'ACTIVE';
    nextSchoolStatus = 'ACTIVE';
  }

  const nextPlan = input.planName || school.planName || 'Pro';
  const nextPrice = input.planPrice !== undefined ? Number(input.planPrice) : Number(school.planPrice || 0);
  const nextDiscount = input.discountPercent !== undefined ? Math.min(100, Math.max(0, Number(input.discountPercent))) : Number(school.discountPercent || 0);

  const schoolPatch: Record<string, any> = {
    planName: nextPlan,
    billingCycle: nextCycle,
    planPrice: nextPrice,
    discountPercent: nextDiscount,
    subscriptionStatus: nextSubStatus,
    subscriptionEndsAt: nextEnd.toISOString(),
    status: nextSchoolStatus,
    updatedAt: serverTimestamp(),
  };

  if (input.action === 'TRIAL_CONFIGURED') {
    schoolPatch.trialEndsAt = nextEnd.toISOString();
  }
  if (input.action === 'REMINDER_SENT') {
    schoolPatch.lastReminderAt = now.toISOString();
  }

  const accessEmails = buildAccessEmails(school.accessEmails || [], school.primaryAdminEmail);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'schools', school.id), cleanPayload(schoolPatch));

    batch.set(doc(db, 'subscription_history', histId), cleanPayload({
      id: histId,
      schoolId: school.id,
      schoolName: school.name,
      action: input.action,
      previousPlan: school.planName || 'Unassigned',
      newPlan: nextPlan,
      billingCycle: nextCycle,
      amount: nextPrice,
      discountPercent: nextDiscount,
      trialDays: input.trialDays,
      previousEndsAt: school.subscriptionEndsAt || '',
      newEndsAt: nextEnd.toISOString(),
      notes: input.notes || '',
      actorUid: authUser.uid,
      actorName: authUser.displayName || authUser.email || 'Super Admin',
      accessEmails,
      createdAt: serverTimestamp(),
    }));

    batch.set(doc(db, 'platform_audit_logs', auditId), {
      id: auditId,
      schoolId: school.id,
      schoolName: school.name,
      actorUid: authUser.uid,
      actorName: authUser.displayName || authUser.email || 'Super Admin',
      action: `SUBSCRIPTION_${input.action}`,
      targetType: 'Subscription',
      targetId: nextPlan,
      details: { billingCycle: nextCycle, discountPercent: nextDiscount, newEndsAt: nextEnd.toISOString() },
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'notifications', notifId), cleanPayload({
      id: notifId,
      schoolId: school.id,
      schoolName: school.name,
      userEmail: school.primaryAdminEmail || undefined,
      title:
        input.action === 'REMINDER_SENT'
          ? `Subscription Renewal Reminder — ${school.name}`
          : `Subscription Updated: ${nextPlan} (${input.action.replace(/_/g, ' ')})`,
      body:
        input.action === 'REMINDER_SENT'
          ? `Your ${nextPlan} subscription expires on ${nextEnd.toLocaleDateString('en-IN')}. Please submit renewal UTR to keep uninterrupted access.`
          : `${school.name} subscription updated to ${nextPlan} (${nextCycle}), valid until ${nextEnd.toLocaleDateString('en-IN')}. ${input.notes || ''}`.trim(),
      category: input.action === 'REMINDER_SENT' ? 'RENEWAL_REMINDER' : 'SUBSCRIPTION_UPDATE',
      readAt: null,
      accessEmails,
      createdByUid: authUser.uid,
      createdAt: serverTimestamp(),
    }));

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `schools/${school.id}`);
  }
}

export async function listSubscriptionHistory(authUser: User, schoolId?: string): Promise<SubscriptionHistoryEntry[]> {
  const email = normalizeEmail(authUser.email || '');
  try {
    const colRef = collection(db, 'subscription_history');
    const q = isOwnerEmail(email)
      ? query(colRef)
      : query(colRef, where('accessEmails', 'array-contains', email));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SubscriptionHistoryEntry)
      .filter((entry) => (!schoolId ? true : entry.schoolId === schoolId))
      .sort((a, b) => tsToIso(b.createdAt).localeCompare(tsToIso(a.createdAt)));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'subscription_history');
  }
}

export async function listPayments(authUser: User): Promise<PlatformPayment[]> {
  const email = normalizeEmail(authUser.email || '');
  try {
    const q = isOwnerEmail(email)
      ? query(collection(db, 'payments'))
      : query(collection(db, 'payments'), where('accessEmails', 'array-contains', email));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as PlatformPayment)
      .sort((a, b) => tsToIso(b.submittedAt).localeCompare(tsToIso(a.submittedAt)));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'payments');
  }
}

export async function submitPlatformPayment(
  authUser: User,
  school: SchoolRecord,
  payload: { amount: number; utr: string; paymentMode: string; planName: string; billingCycle: string; remarks?: string },
): Promise<PlatformPayment> {
  const paymentId = makeId('pay');
  const suffix = Date.now().toString().slice(-6);
  const receiptNumber = `SA-${suffix}`;
  const invoiceNumber = `INV-${suffix}`;
  const docData: PlatformPayment = cleanPayload({
    id: paymentId,
    schoolId: school.id,
    schoolName: school.name,
    planName: payload.planName,
    billingCycle: payload.billingCycle,
    amount: Number(payload.amount),
    utr: payload.utr.trim(),
    paymentMode: payload.paymentMode,
    status: 'PENDING',
    remarks: payload.remarks || '',
    receiptNumber,
    invoiceNumber,
    accessEmails: buildAccessEmails(school.accessEmails, authUser.email),
    createdByUid: authUser.uid,
    submittedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'payments', paymentId), docData);
    return { ...docData, submittedAt: new Date().toISOString() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `payments/${paymentId}`);
  }
}

export async function recordPlatformPaymentOrInvoice(
  authUser: User,
  school: SchoolRecord,
  payload: {
    planName: string;
    billingCycle: 'Monthly' | 'Quarterly' | 'Yearly';
    amount: number;
    discountAmount?: number;
    utr: string;
    paymentMode: string;
    status: 'PENDING' | 'VERIFIED' | 'FAILED';
    remarks?: string;
    failureReason?: string;
  },
): Promise<PlatformPayment> {
  const paymentId = makeId('pay');
  const suffix = Date.now().toString().slice(-6);
  const receiptNumber = `SA-${suffix}`;
  const invoiceNumber = `INV-${suffix}`;
  const nowIso = new Date().toISOString();

  const docData: PlatformPayment = cleanPayload({
    id: paymentId,
    schoolId: school.id,
    schoolName: school.name,
    planName: payload.planName,
    billingCycle: payload.billingCycle,
    amount: Number(payload.amount),
    discountAmount: Number(payload.discountAmount || 0),
    utr: payload.utr.trim(),
    paymentMode: payload.paymentMode,
    status: payload.status,
    remarks: payload.remarks || '',
    failureReason: payload.status === 'FAILED' ? payload.failureReason || 'Payment failed' : undefined,
    receiptNumber,
    invoiceNumber,
    verifiedAt: payload.status === 'VERIFIED' ? nowIso : undefined,
    verifiedByUid: payload.status === 'VERIFIED' ? authUser.uid : undefined,
    reconciledAt: payload.status === 'VERIFIED' ? nowIso : undefined,
    reconciledByUid: payload.status === 'VERIFIED' ? authUser.uid : undefined,
    accessEmails: buildAccessEmails(school.accessEmails, authUser.email),
    createdByUid: authUser.uid,
    submittedAt: serverTimestamp(),
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'payments', paymentId), docData);

    if (payload.status === 'VERIFIED') {
      const nextEnd = new Date();
      nextEnd.setDate(nextEnd.getDate() + (payload.billingCycle === 'Yearly' ? 365 : payload.billingCycle === 'Quarterly' ? 90 : 30));
      batch.update(doc(db, 'schools', school.id), {
        subscriptionStatus: 'ACTIVE',
        planName: payload.planName,
        billingCycle: payload.billingCycle,
        planPrice: Number(payload.amount),
        subscriptionEndsAt: nextEnd.toISOString(),
        status: 'ACTIVE',
        updatedAt: serverTimestamp(),
      });
    }

    const auditId = makeId('aud');
    batch.set(doc(db, 'platform_audit_logs', auditId), {
      id: auditId,
      schoolId: school.id,
      schoolName: school.name,
      actorUid: authUser.uid,
      actorName: authUser.displayName || authUser.email || 'Super Admin',
      action: `PAYMENT_RECORDED_${payload.status}`,
      targetType: 'Payment',
      targetId: payload.utr.trim(),
      details: { amount: payload.amount, invoiceNumber },
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { ...docData, submittedAt: nowIso };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `payments/${paymentId}`);
  }
}

export async function verifyPlatformPayment(
  authUser: User,
  payment: PlatformPayment,
  decision: 'VERIFIED' | 'REJECTED' | 'FAILED' | 'REFUNDED',
  reason?: string,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    const nowIso = new Date().toISOString();
    const updateData: Record<string, any> = {
      status: decision,
      verifiedAt: nowIso,
      verifiedByUid: authUser.uid,
    };
    if (decision === 'VERIFIED') {
      updateData.reconciledAt = nowIso;
      updateData.reconciledByUid = authUser.uid;
    }
    if (decision === 'REFUNDED') {
      updateData.refundReason = reason || 'Refund issued by Super Admin';
      updateData.refundedAt = nowIso;
    }
    if (decision === 'FAILED') {
      updateData.failureReason = reason || 'Bank settlement failed';
    }
    if (decision === 'REJECTED' && reason) {
      updateData.remarks = reason;
    }

    batch.update(doc(db, 'payments', payment.id), cleanPayload(updateData));

    if (decision === 'VERIFIED') {
      const nextEnd = new Date();
      nextEnd.setDate(nextEnd.getDate() + (payment.billingCycle === 'Yearly' ? 365 : payment.billingCycle === 'Quarterly' ? 90 : 30));
      batch.update(doc(db, 'schools', payment.schoolId), {
        subscriptionStatus: 'ACTIVE',
        planName: payment.planName || 'Pro',
        billingCycle: (payment.billingCycle as any) || 'Monthly',
        planPrice: Number(payment.amount),
        subscriptionEndsAt: nextEnd.toISOString(),
        status: 'ACTIVE',
        updatedAt: serverTimestamp(),
      });
    }

    const auditId = makeId('aud');
    batch.set(doc(db, 'platform_audit_logs', auditId), {
      id: auditId,
      schoolId: payment.schoolId,
      schoolName: payment.schoolName,
      actorUid: authUser.uid,
      actorName: authUser.displayName || authUser.email || 'Super Admin',
      action: `PAYMENT_${decision}`,
      targetType: 'Payment',
      targetId: payment.utr,
      details: { amount: payment.amount, paymentId: payment.id, reason: reason || null },
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payments/${payment.id}`);
  }
}

export async function reconcilePlatformPayment(authUser: User, payment: PlatformPayment): Promise<void> {
  try {
    const nowIso = new Date().toISOString();
    const batch = writeBatch(db);
    batch.update(doc(db, 'payments', payment.id), {
      reconciledAt: nowIso,
      reconciledByUid: authUser.uid,
    });
    const auditId = makeId('aud');
    batch.set(doc(db, 'platform_audit_logs', auditId), {
      id: auditId,
      schoolId: payment.schoolId,
      schoolName: payment.schoolName,
      actorUid: authUser.uid,
      actorName: authUser.displayName || authUser.email || 'Super Admin',
      action: 'PAYMENT_RECONCILED',
      targetType: 'Payment',
      targetId: payment.utr,
      details: { amount: payment.amount, paymentId: payment.id },
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payments/${payment.id}`);
  }
}

export async function listSubscriptionPlans(authUser: User): Promise<SubscriptionPlan[]> {
  const email = normalizeEmail(authUser.email || '');
  try {
    const q = isOwnerEmail(email)
      ? query(collection(db, 'subscription_plans'))
      : query(collection(db, 'subscription_plans'), where('isActive', '==', true));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => enforceUnlimitedPlanPolicy(d.data() as SubscriptionPlan))
      .sort((a, b) => a.price - b.price);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'subscription_plans');
  }
}

export async function saveSubscriptionPlan(
  plan: Omit<SubscriptionPlan, 'createdAt' | 'studentLimit'> & { studentLimit?: null; isNew?: boolean },
  authUser?: User,
): Promise<void> {
  const id = plan.id || makeId('plan');
  const payload = enforceUnlimitedPlanPolicy({
    name: plan.name.trim(),
    description: (plan.description || '').trim(),
    billingCycle: plan.billingCycle,
    price: Number(plan.price),
    trialDays: Math.max(0, Number(plan.trialDays || 0)),
    discountPercent: Math.min(100, Math.max(0, Number(plan.discountPercent || 0))),
    studentLimit: null,
    moduleAccess: plan.moduleAccess || ['*'],
    isActive: plan.isActive,
  });

  try {
    const batch = writeBatch(db);
    if (plan.isNew) {
      batch.set(doc(db, 'subscription_plans', id), cleanPayload({
        id,
        ...payload,
        createdAt: serverTimestamp(),
      }));
    } else {
      batch.update(doc(db, 'subscription_plans', id), cleanPayload(payload));
    }
    if (authUser) {
      const auditId = makeId('aud');
      batch.set(doc(db, 'platform_audit_logs', auditId), {
        id: auditId,
        actorUid: authUser.uid,
        actorName: authUser.displayName || authUser.email || 'Super Admin',
        action: plan.isNew ? 'PLAN_CREATED' : 'PLAN_UPDATED',
        targetType: 'SubscriptionPlan',
        targetId: id,
        details: { name: payload.name, price: payload.price, isActive: payload.isActive },
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `subscription_plans/${id}`);
  }
}

export async function listPlatformNotifications(authUser: User, schoolId?: string): Promise<PlatformNotification[]> {
  const email = normalizeEmail(authUser.email || '');
  try {
    const q = isOwnerEmail(email)
      ? query(collection(db, 'notifications'))
      : query(collection(db, 'notifications'), where('accessEmails', 'array-contains', email));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as PlatformNotification)
      .filter((n) => (!schoolId ? true : n.schoolId === schoolId || !n.schoolId))
      .sort((a, b) => tsToIso(b.createdAt).localeCompare(tsToIso(a.createdAt)));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function createNotification(
  authUser: User,
  input: {
    schoolId?: string;
    schoolName?: string;
    userEmail?: string;
    title: string;
    body: string;
    category: string;
    accessEmails: string[];
  },
): Promise<void> {
  const id = makeId('ntf');
  try {
    await setDoc(doc(db, 'notifications', id), cleanPayload({
      id,
      schoolId: input.schoolId || undefined,
      schoolName: input.schoolName || undefined,
      userEmail: input.userEmail ? normalizeEmail(input.userEmail) : undefined,
      title: input.title.slice(0, 180),
      body: input.body.slice(0, 2000),
      category: input.category || 'GENERAL',
      readAt: null,
      accessEmails: buildAccessEmails(input.accessEmails, input.userEmail),
      createdByUid: authUser.uid,
      createdAt: serverTimestamp(),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${id}`);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      readAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function listPlatformAuditLogs(): Promise<PlatformAuditLog[]> {
  try {
    const snap = await getDocs(collection(db, 'platform_audit_logs'));
    return snap.docs
      .map((d) => d.data() as PlatformAuditLog)
      .sort((a, b) => tsToIso(b.createdAt).localeCompare(tsToIso(a.createdAt)));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'platform_audit_logs');
  }
}

export async function getPlatformSettings(): Promise<PlatformSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'platform_settings', 'global'));
    return snap.exists() ? (snap.data() as PlatformSettings) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'platform_settings/global');
  }
}

export async function savePlatformSettings(authUser: User, settings: Partial<PlatformSettings>): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'platform_settings', 'global'), cleanPayload({
      platformName: settings.platformName || 'School Office Suite',
      supportEmail: settings.supportEmail || '',
      supportPhone: settings.supportPhone || '',
      maintenanceMode: Boolean(settings.maintenanceMode),
      maintenanceMessage: settings.maintenanceMessage || '',
      defaultTimezone: settings.defaultTimezone || 'Asia/Kolkata',
      currency: settings.currency || 'INR',
      receiptPrefix: settings.receiptPrefix || 'REC',
      defaultPlan: settings.defaultPlan || 'Pro',
      trialDaysDefault: Number(settings.trialDaysDefault ?? 14),
      allowSelfSignup: Boolean(settings.allowSelfSignup),
      emailFromName: settings.emailFromName || 'School Office Suite',
      emailReplyTo: settings.emailReplyTo || settings.supportEmail || '',
      emailEnabled: settings.emailEnabled !== undefined ? Boolean(settings.emailEnabled) : true,
      notifyOnPayment: settings.notifyOnPayment !== undefined ? Boolean(settings.notifyOnPayment) : true,
      notifyOnRenewal: settings.notifyOnRenewal !== undefined ? Boolean(settings.notifyOnRenewal) : true,
      notifyOnTicket: settings.notifyOnTicket !== undefined ? Boolean(settings.notifyOnTicket) : true,
      require2faForSuperAdmin: Boolean(settings.require2faForSuperAdmin),
      sessionTimeoutMinutes: Number(settings.sessionTimeoutMinutes || 480),
      forcePasswordChangeOnReset: settings.forcePasswordChangeOnReset !== undefined ? Boolean(settings.forcePasswordChangeOnReset) : true,
      passwordMinLength: Number(settings.passwordMinLength || 8),
      updatedByUid: authUser.uid,
      updatedAt: serverTimestamp(),
    }));

    const auditId = makeId('aud');
    batch.set(doc(db, 'platform_audit_logs', auditId), {
      id: auditId,
      actorUid: authUser.uid,
      actorName: authUser.displayName || authUser.email || 'Super Admin',
      action: 'PLATFORM_SETTINGS_UPDATED',
      targetType: 'PlatformSettings',
      targetId: 'global',
      details: { maintenanceMode: Boolean(settings.maintenanceMode) },
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'platform_settings/global');
  }
}

// ============================================================================
// SUPPORT TICKETS, ANNOUNCEMENTS & SUPER ADMIN SECURITY
// ============================================================================

export async function listSupportTickets(authUser: User, schoolId?: string): Promise<SupportTicket[]> {
  const email = normalizeEmail(authUser.email || '');
  try {
    const colRef = collection(db, 'support_tickets');
    const q = isOwnerEmail(email)
      ? query(colRef)
      : query(colRef, where('accessEmails', 'array-contains', email));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SupportTicket)
      .filter((t) => (!schoolId ? true : t.schoolId === schoolId))
      .sort((a, b) => tsToIso(b.createdAt).localeCompare(tsToIso(a.createdAt)));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'support_tickets');
  }
}

export async function createSupportTicket(
  authUser: User,
  school: Pick<SchoolRecord, 'id' | 'name' | 'accessEmails' | 'primaryAdminEmail'>,
  input: {
    subject: string;
    description: string;
    category?: string;
    priority: SupportTicket['priority'];
    requesterName?: string;
    requesterEmail?: string;
  },
): Promise<SupportTicket> {
  const id = makeId('tkt');
  const accessEmails = buildAccessEmails(school.accessEmails || [], authUser.email);
  const nowIso = new Date().toISOString();
  const ticketDoc: SupportTicket = cleanPayload({
    id,
    schoolId: school.id,
    schoolName: school.name,
    subject: input.subject.trim().slice(0, 200),
    description: input.description.trim().slice(0, 3000),
    category: input.category || 'General Support',
    priority: input.priority || 'MEDIUM',
    status: 'OPEN',
    requesterName: input.requesterName || authUser.displayName || 'School Admin',
    requesterEmail: normalizeEmail(input.requesterEmail || authUser.email || ''),
    accessEmails,
    createdByUid: authUser.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'support_tickets', id), ticketDoc);
    const notifId = makeId('ntf');
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      schoolId: school.id,
      schoolName: school.name,
      title: `New Support Ticket: ${ticketDoc.subject}`,
      body: `[${ticketDoc.priority}] ${ticketDoc.description.slice(0, 240)}`,
      category: 'SUPPORT_TICKET',
      readAt: null,
      accessEmails,
      createdByUid: authUser.uid,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { ...ticketDoc, createdAt: nowIso, updatedAt: nowIso };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `support_tickets/${id}`);
  }
}

export async function updateSupportTicket(
  authUser: User,
  ticket: SupportTicket,
  patch: {
    status?: SupportTicket['status'];
    priority?: SupportTicket['priority'];
    assignedTo?: string;
    resolutionSummary?: string;
  },
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'support_tickets', ticket.id), cleanPayload({
      status: patch.status ?? ticket.status,
      priority: patch.priority ?? ticket.priority,
      assignedTo: patch.assignedTo ?? ticket.assignedTo,
      resolutionSummary: patch.resolutionSummary ?? ticket.resolutionSummary,
      updatedAt: serverTimestamp(),
    }));

    const auditId = makeId('aud');
    batch.set(doc(db, 'platform_audit_logs', auditId), {
      id: auditId,
      schoolId: ticket.schoolId,
      schoolName: ticket.schoolName,
      actorUid: authUser.uid,
      actorName: authUser.displayName || authUser.email || 'Super Admin',
      action: 'SUPPORT_TICKET_UPDATED',
      targetType: 'SupportTicket',
      targetId: ticket.id,
      details: { status: patch.status ?? ticket.status, priority: patch.priority ?? ticket.priority },
      createdAt: serverTimestamp(),
    });

    if (patch.resolutionSummary || (patch.status && patch.status !== ticket.status)) {
      const notifId = makeId('ntf');
      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        schoolId: ticket.schoolId,
        schoolName: ticket.schoolName,
        userEmail: ticket.requesterEmail,
        title: `Ticket Update (${patch.status ?? ticket.status}): ${ticket.subject}`,
        body: patch.resolutionSummary || `Ticket status updated to ${patch.status ?? ticket.status}.`,
        category: 'SUPPORT_UPDATE',
        readAt: null,
        accessEmails: ticket.accessEmails,
        createdByUid: authUser.uid,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `support_tickets/${ticket.id}`);
  }
}

export async function listTicketInternalNotes(ticketId: string): Promise<TicketInternalNote[]> {
  try {
    const snap = await getDocs(collection(db, 'support_tickets', ticketId, 'internal_notes'));
    return snap.docs
      .map((d) => d.data() as TicketInternalNote)
      .sort((a, b) => tsToIso(a.createdAt).localeCompare(tsToIso(b.createdAt)));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `support_tickets/${ticketId}/internal_notes`);
  }
}

export async function addTicketInternalNote(
  authUser: User,
  ticketId: string,
  note: string,
): Promise<TicketInternalNote> {
  const id = makeId('note');
  const data: TicketInternalNote = {
    id,
    ticketId,
    authorUid: authUser.uid,
    authorName: authUser.displayName || authUser.email || 'Super Admin',
    note: note.trim().slice(0, 2000),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'support_tickets', ticketId, 'internal_notes', id), data);
    return { ...data, createdAt: new Date().toISOString() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `support_tickets/${ticketId}/internal_notes/${id}`);
  }
}

export async function listPlatformAnnouncements(): Promise<PlatformAnnouncement[]> {
  try {
    const snap = await getDocs(collection(db, 'platform_announcements'));
    return snap.docs
      .map((d) => d.data() as PlatformAnnouncement)
      .sort((a, b) => tsToIso(b.createdAt).localeCompare(tsToIso(a.createdAt)));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'platform_announcements');
  }
}

export async function publishPlatformAnnouncement(
  authUser: User,
  schools: SchoolRecord[],
  input: {
    title: string;
    body: string;
    severity: PlatformAnnouncement['severity'];
    targetScope: PlatformAnnouncement['targetScope'];
    targetSchoolId?: string;
  },
): Promise<void> {
  const id = makeId('ann');
  const targetSchool = input.targetSchoolId ? schools.find((s) => s.id === input.targetSchoolId) : undefined;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'platform_announcements', id), cleanPayload({
      id,
      title: input.title.trim().slice(0, 180),
      body: input.body.trim().slice(0, 2500),
      severity: input.severity,
      targetScope: input.targetScope,
      targetSchoolId: targetSchool?.id,
      targetSchoolName: targetSchool?.name,
      isActive: true,
      createdByUid: authUser.uid,
      createdByName: authUser.displayName || authUser.email || 'Super Admin',
      createdAt: serverTimestamp(),
    }));

    // Deliver targeted notification to matching schools
    const recipients = schools.filter((s) => {
      if (input.targetScope === 'SPECIFIC_SCHOOL') return s.id === input.targetSchoolId;
      if (input.targetScope === 'ACTIVE_ONLY') return s.status === 'ACTIVE';
      if (input.targetScope === 'TRIAL_ONLY') return s.subscriptionStatus === 'TRIALING';
      return true;
    });

    for (const s of recipients.slice(0, 25)) {
      const notifId = makeId('ntf');
      batch.set(doc(db, 'notifications', notifId), cleanPayload({
        id: notifId,
        schoolId: s.id,
        schoolName: s.name,
        userEmail: s.primaryAdminEmail || undefined,
        title: `[${input.severity}] ${input.title.trim()}`,
        body: input.body.trim(),
        category: 'PLATFORM_ANNOUNCEMENT',
        readAt: null,
        accessEmails: buildAccessEmails(s.accessEmails || [], s.primaryAdminEmail),
        createdByUid: authUser.uid,
        createdAt: serverTimestamp(),
      }));
    }

    const auditId = makeId('aud');
    batch.set(doc(db, 'platform_audit_logs', auditId), {
      id: auditId,
      schoolId: targetSchool?.id || null,
      schoolName: targetSchool?.name || null,
      actorUid: authUser.uid,
      actorName: authUser.displayName || authUser.email || 'Super Admin',
      action: 'ANNOUNCEMENT_PUBLISHED',
      targetType: 'PlatformAnnouncement',
      targetId: id,
      details: { targetScope: input.targetScope, severity: input.severity, recipients: recipients.length },
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `platform_announcements/${id}`);
  }
}

export async function togglePlatformAnnouncement(authUser: User, ann: PlatformAnnouncement, isActive: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'platform_announcements', ann.id), { isActive });
    const auditId = makeId('aud');
    await setDoc(doc(db, 'platform_audit_logs', auditId), {
      id: auditId,
      actorUid: authUser.uid,
      actorName: authUser.displayName || authUser.email || 'Super Admin',
      action: isActive ? 'ANNOUNCEMENT_ENABLED' : 'ANNOUNCEMENT_DISABLED',
      targetType: 'PlatformAnnouncement',
      targetId: ann.id,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `platform_announcements/${ann.id}`);
  }
}

export async function fetchSystemDiagnostics(authUser: User): Promise<SystemDiagnosticsSnapshot> {
  return apiGet<SystemDiagnosticsSnapshot>(authUser, '/api/system/diagnostics');
}

export async function fetchSecuritySessions(authUser: User): Promise<{
  sessions: ServerSessionRecord[];
  loginHistory: ServerLoginHistoryEntry[];
}> {
  return apiGet(authUser, '/api/security/sessions');
}

export async function revokeSecuritySession(authUser: User, target: { sessionId?: string; email?: string }): Promise<{ revokedCount: number }> {
  const res = await apiPost<{ revokedCount: number }>(authUser, '/api/security/sessions/revoke', target);
  const auditId = makeId('aud');
  await setDoc(doc(db, 'platform_audit_logs', auditId), {
    id: auditId,
    actorUid: authUser.uid,
    actorName: authUser.displayName || authUser.email || 'Super Admin',
    action: 'SESSION_REVOKED',
    targetType: 'Session',
    targetId: target.sessionId || target.email || 'session',
    details: { revokedCount: res.revokedCount },
    createdAt: serverTimestamp(),
  });
  return res;
}

export async function registerServerSession(
  authUser: User,
  info: { email?: string; schoolId?: string; roleKey?: string; portalKind?: string },
): Promise<{ sessionId: string; accessToken: string; expiresAt: string }> {
  return apiPost(authUser, '/api/security/sessions/register', info);
}

export async function setupSuperAdminTotp(authUser: User): Promise<{ secret: string; otpauthUrl: string }> {
  return apiPost(authUser, '/api/security/totp/setup', {});
}

export async function verifySuperAdminTotp(authUser: User, secret: string, code: string): Promise<{ valid: boolean }> {
  return apiPost(authUser, '/api/security/totp/verify', { secret, code });
}

export async function getSuperAdminSecurityConfig(uid: string): Promise<SuperAdminSecurityConfig | null> {
  try {
    const snap = await getDoc(doc(db, 'super_admin_security', uid));
    return snap.exists() ? (snap.data() as SuperAdminSecurityConfig) : null;
  } catch {
    return null;
  }
}

export async function saveSuperAdminSecurityConfig(
  authUser: User,
  config: { totpEnabled: boolean; totpSecret?: string | null; roleTitle?: string; permissions?: string[] },
): Promise<void> {
  try {
    await setDoc(doc(db, 'super_admin_security', authUser.uid), cleanPayload({
      uid: authUser.uid,
      email: normalizeEmail(authUser.email || ''),
      totpEnabled: Boolean(config.totpEnabled),
      totpSecret: config.totpSecret ?? null,
      roleTitle: config.roleTitle || 'Platform Owner',
      permissions: config.permissions || ['schools.manage', 'subscriptions.verify', 'payments.reconcile', 'security.manage', 'settings.platform'],
      updatedAt: serverTimestamp(),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `super_admin_security/${authUser.uid}`);
  }
}

// ============================================================================
// MULTI-TENANT SCHOOL SUBCOLLECTION ENGINE
// ============================================================================

async function getSchoolAccessEmails(schoolId: string): Promise<string[]> {
  const snap = await getDoc(doc(db, 'schools', schoolId));
  if (!snap.exists()) return [PLATFORM_OWNER_EMAIL];
  const data = snap.data() as SchoolRecord;
  return buildAccessEmails(data.accessEmails || [], data.primaryAdminEmail);
}

export async function listSchoolSubcollection<T = Record<string, any>>(
  schoolId: string,
  subcollection: string,
  authUser: User,
): Promise<Array<SchoolEntityDoc<T>>> {
  const email = normalizeEmail(authUser.email || '');
  const path = `schools/${schoolId}/${subcollection}`;
  try {
    const colRef = collection(db, 'schools', schoolId, subcollection);
    const q = isOwnerEmail(email)
      ? query(colRef)
      : query(colRef, where('accessEmails', 'array-contains', email));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SchoolEntityDoc<T>)
      .sort((a, b) => tsToIso(b.createdAt).localeCompare(tsToIso(a.createdAt)));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createSchoolRecord<T extends Record<string, any>>(params: {
  schoolId: string;
  subcollection: string;
  recordType: string;
  payload: T;
  status?: string;
  userEmail?: string | null;
  authUser: User;
  customId?: string;
  extraAccessEmails?: string[];
  auditAction?: string;
  actorName?: string;
}): Promise<SchoolEntityDoc<T>> {
  const id = params.customId || makeId(params.recordType.slice(0, 3));
  const schoolEmails = await getSchoolAccessEmails(params.schoolId);
  const accessEmails = buildAccessEmails(
    [...schoolEmails, ...(params.extraAccessEmails || []), params.userEmail || ''],
    params.authUser.email,
  );
  const record: SchoolEntityDoc<T> = {
    id,
    schoolId: params.schoolId,
    recordType: params.recordType,
    status: params.status || 'ACTIVE',
    userEmail: params.userEmail ? normalizeEmail(params.userEmail) : null,
    accessEmails,
    payload: cleanPayload(params.payload),
    createdByUid: params.authUser.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'schools', params.schoolId, params.subcollection, id), record);

    if (params.auditAction) {
      const audId = makeId('aud');
      batch.set(doc(db, 'schools', params.schoolId, 'school_audit_logs', audId), {
        id: audId,
        schoolId: params.schoolId,
        recordType: 'audit',
        status: 'RECORDED',
        userEmail: normalizeEmail(params.authUser.email || ''),
        accessEmails,
        payload: {
          actorUid: params.authUser.uid,
          actorName: params.actorName || params.authUser.displayName || params.authUser.email || 'User',
          action: params.auditAction,
          entityType: params.subcollection,
          entityId: id,
          summary: params.payload?.name || params.payload?.title || id,
        },
        createdByUid: params.authUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return {
      ...record,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `schools/${params.schoolId}/${params.subcollection}/${id}`);
  }
}

export async function updateSchoolRecord<T extends Record<string, any>>(params: {
  schoolId: string;
  subcollection: string;
  docId: string;
  payloadPatch?: Partial<T>;
  fullPayload?: T;
  status?: string;
  userEmail?: string | null;
  extraAccessEmails?: string[];
  authUser: User;
  auditAction?: string;
  actorName?: string;
}): Promise<void> {
  const ref = doc(db, 'schools', params.schoolId, params.subcollection, params.docId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      throw new Error(`Record ${params.docId} not found in ${params.subcollection}.`);
    }
    const current = snap.data() as SchoolEntityDoc<T>;
    if (current.schoolId !== params.schoolId) {
      throw new Error('Cross-school tenant violation blocked.');
    }

    const nextPayload = cleanPayload(
      params.fullPayload ?? {
        ...(current.payload || {}),
        ...(params.payloadPatch || {}),
      },
    );
    const updatePatch: Record<string, any> = {
      payload: nextPayload,
      updatedAt: serverTimestamp(),
    };
    if (params.status !== undefined && params.status !== current.status) {
      updatePatch.status = params.status;
    }
    if (params.userEmail !== undefined) {
      updatePatch.userEmail = params.userEmail ? normalizeEmail(params.userEmail) : null;
    }
    const existingEmails = current.accessEmails || [];
    const shouldUpdateAccessEmails =
      params.subcollection !== 'credentials' &&
      (Boolean(params.extraAccessEmails?.length) ||
        params.userEmail !== undefined ||
        (params.authUser.email && !existingEmails.includes(normalizeEmail(params.authUser.email))));
    const nextAccess = shouldUpdateAccessEmails
      ? buildAccessEmails(
          [...existingEmails, ...(params.extraAccessEmails || []), params.userEmail || ''],
          params.authUser.email,
        )
      : existingEmails;
    if (shouldUpdateAccessEmails) {
      updatePatch.accessEmails = nextAccess;
    }

    const batch = writeBatch(db);
    batch.update(ref, updatePatch);

    if (params.auditAction) {
      const audId = makeId('aud');
      batch.set(doc(db, 'schools', params.schoolId, 'school_audit_logs', audId), {
        id: audId,
        schoolId: params.schoolId,
        recordType: 'audit',
        status: 'RECORDED',
        userEmail: normalizeEmail(params.authUser.email || ''),
        accessEmails: nextAccess,
        payload: {
          actorUid: params.authUser.uid,
          actorName: params.actorName || params.authUser.displayName || params.authUser.email || 'User',
          action: params.auditAction,
          entityType: params.subcollection,
          entityId: params.docId,
        },
        createdByUid: params.authUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `schools/${params.schoolId}/${params.subcollection}/${params.docId}`);
  }
}

export async function deleteSchoolRecord(params: {
  schoolId: string;
  subcollection: string;
  docId: string;
  authUser: User;
  actorName?: string;
}): Promise<void> {
  const ref = doc(db, 'schools', params.schoolId, params.subcollection, params.docId);
  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `schools/${params.schoolId}/${params.subcollection}/${params.docId}`);
  }
}

// ============================================================================
// PORTAL ACCESS RESOLVER & SUB-ACCOUNT CREDENTIAL LOGIN
// ============================================================================

export async function resolvePortalMemberships(
  authUser: User,
  portalKind: PortalKind,
): Promise<{
  schools: SchoolRecord[];
  sessions: PortalSession[];
}> {
  const email = normalizeEmail(authUser.email || '');
  const owner = isOwnerEmail(email);
  const schools = await listSchools(authUser);
  const activeSchools = schools.filter((s) => s.status === 'ACTIVE');
  const sessions: PortalSession[] = [];

  for (const school of activeSchools) {
    const membersDocs = await listSchoolSubcollection<SchoolMember>(school.id, 'members', authUser);
    const matched = membersDocs.filter((m) => {
      const payload = m.payload;
      if (!payload?.active) return false;
      const mEmail = normalizeEmail(payload.userEmail || m.userEmail || '');
      const role = payload.roleKey;
      if (portalKind === 'school') {
        const isAdminRole = role === 'school_admin' || role === 'principal' || (payload.permissions || []).includes('*');
        return owner ? isAdminRole : mEmail === email && isAdminRole;
      }
      if (portalKind === 'parent') {
        return owner ? role === 'parent' : mEmail === email && role === 'parent';
      }
      if (portalKind === 'staff') {
        return owner ? role !== 'parent' : mEmail === email && role !== 'parent';
      }
      return owner || mEmail === email;
    });

    for (const m of matched) {
      const p = m.payload;
      const deptIds = Array.isArray(p.departmentIds) && p.departmentIds.length
        ? p.departmentIds
        : p.departmentId
        ? [p.departmentId]
        : [];
      const deptNames = Array.isArray(p.departmentNames) && p.departmentNames.length
        ? p.departmentNames
        : p.departmentName
        ? [p.departmentName]
        : [];
      sessions.push({
        portal: portalKind,
        authUid: authUser.uid,
        authEmail: email,
        memberEmail: normalizeEmail(p.userEmail || ''),
        memberId: m.id,
        name: p.name,
        roleKey: p.roleKey,
        roleName: p.roleName || p.roleKey.replace(/_/g, ' '),
        schoolId: school.id,
        schoolName: school.name,
        schoolCode: school.code,
        departmentId: deptIds[0] || p.departmentId || null,
        departmentName: deptNames[0] || p.departmentName || null,
        departmentIds: deptIds,
        departmentNames: deptNames,
        assignedClassIds: Array.isArray(p.assignedClassIds) ? p.assignedClassIds : [],
        assignedClassNames: Array.isArray(p.assignedClassNames) ? p.assignedClassNames : [],
        canCreateSubordinates: Boolean(p.canCreateSubordinates),
        permissions: p.permissions || [],
        permissionMatrix: p.permissionMatrix || {},
        linkedStudentIds: p.linkedStudentIds || [],
        isPlatformOwner: owner,
        isImpersonatedSubAccount: owner && normalizeEmail(p.userEmail) !== email,
      });
    }

    // If platform owner wants to enter School Admin even if primaryAdminEmail != owner email and no owner member exists
    if (owner && portalKind === 'school' && !matched.length) {
      sessions.push({
        portal: 'school',
        authUid: authUser.uid,
        authEmail: email,
        memberEmail: email,
        memberId: `owner_${school.id}`,
        name: authUser.displayName || 'Platform Owner',
        roleKey: 'school_admin',
        roleName: 'School Admin (Platform Owner)',
        schoolId: school.id,
        schoolName: school.name,
        schoolCode: school.code,
        departmentId: null,
        departmentName: null,
        departmentIds: [],
        departmentNames: [],
        assignedClassIds: [],
        assignedClassNames: [],
        canCreateSubordinates: true,
        permissions: ['*'],
        permissionMatrix: DEFAULT_ROLE_TEMPLATES[0].matrix,
        linkedStudentIds: [],
        isPlatformOwner: true,
        isImpersonatedSubAccount: false,
      });
    }
  }

  return { schools: activeSchools, sessions };
}

export async function loginSchoolSubAccount(params: {
  authUser: User;
  schoolId: string;
  email: string;
  password: string;
  portalKind: PortalKind;
}): Promise<PortalSession> {
  const targetEmail = normalizeEmail(params.email);
  const schoolSnap = await getDoc(doc(db, 'schools', params.schoolId));
  if (!schoolSnap.exists()) {
    throw new Error('Selected school could not be found.');
  }
  const school = schoolSnap.data() as SchoolRecord;
  if (school.status !== 'ACTIVE') {
    throw new Error(`This school account is currently ${school.status.toLowerCase()}. Contact Super Admin.`);
  }

  const creds = await listSchoolSubcollection<any>(params.schoolId, 'credentials', params.authUser);
  const credDoc = creds.find((c) => normalizeEmail(c.payload?.email || c.userEmail || '') === targetEmail);
  if (!credDoc || !credDoc.payload?.active) {
    throw new Error('Invalid email or account is inactive for this school.');
  }

  const verification = await apiPost<{
    valid: boolean;
    needsUpgrade?: boolean;
    upgradedCredential?: { salt: string; hash: string; algorithm: string } | null;
    sessionId: string;
    accessToken: string;
  }>(params.authUser, '/api/security/verify-password', {
    password: params.password,
    salt: credDoc.payload.salt,
    hash: credDoc.payload.hash,
    algorithm: credDoc.payload.algorithm,
    email: targetEmail,
    schoolId: params.schoolId,
    roleKey: credDoc.payload.roleKey || 'staff',
    portalKind: params.portalKind,
  });

  if (!verification.valid) {
    throw new Error('Incorrect password. Please try again or ask your School Admin to reset credentials.');
  }

  const memberSnap = await getDoc(doc(db, 'schools', params.schoolId, 'members', credDoc.payload.memberId));
  if (!memberSnap.exists()) {
    throw new Error('Member profile missing.');
  }
  const member = (memberSnap.data() as SchoolEntityDoc<SchoolMember>).payload;
  if (!member.active) {
    throw new Error('This account has been deactivated by your School Admin.');
  }

  if (params.portalKind === 'school' && member.roleKey !== 'school_admin' && member.roleKey !== 'principal' && !member.permissions?.includes('*')) {
    throw new Error('This account does not have School Admin portal access. Sign in via Staff Portal.');
  }
  if (params.portalKind === 'parent' && member.roleKey !== 'parent') {
    throw new Error('This account is not a Parent / Guardian account.');
  }
  if (params.portalKind === 'staff' && member.roleKey === 'parent') {
    throw new Error('Parent accounts should sign in via the Parent Portal.');
  }

  const nowIso = new Date().toISOString();

  // Opportunistically upgrade legacy SHA-256 credentials to scrypt and record lastLoginAt
  try {
    if (verification.needsUpgrade && verification.upgradedCredential) {
      await updateSchoolRecord({
        schoolId: params.schoolId,
        subcollection: 'credentials',
        docId: credDoc.id,
        payloadPatch: {
          salt: verification.upgradedCredential.salt,
          hash: verification.upgradedCredential.hash,
          algorithm: verification.upgradedCredential.algorithm,
        },
        authUser: params.authUser,
      });
    }
    await updateSchoolRecord({
      schoolId: params.schoolId,
      subcollection: 'members',
      docId: memberSnap.id,
      payloadPatch: { lastLoginAt: nowIso },
      authUser: params.authUser,
    });
  } catch {
    // Non-blocking if non-admin login doesn't have write access to another member doc
  }

  const deptIds = Array.isArray(member.departmentIds) && member.departmentIds.length
    ? member.departmentIds
    : member.departmentId
    ? [member.departmentId]
    : [];
  const deptNames = Array.isArray(member.departmentNames) && member.departmentNames.length
    ? member.departmentNames
    : member.departmentName
    ? [member.departmentName]
    : [];

  return {
    portal: params.portalKind,
    authUid: params.authUser.uid,
    authEmail: normalizeEmail(params.authUser.email || ''),
    memberEmail: targetEmail,
    memberId: memberSnap.id,
    name: member.name,
    roleKey: member.roleKey,
    roleName: member.roleName || member.roleKey.replace(/_/g, ' '),
    schoolId: school.id,
    schoolName: school.name,
    schoolCode: school.code,
    departmentId: deptIds[0] || member.departmentId || null,
    departmentName: deptNames[0] || member.departmentName || null,
    departmentIds: deptIds,
    departmentNames: deptNames,
    assignedClassIds: Array.isArray(member.assignedClassIds) ? member.assignedClassIds : [],
    assignedClassNames: Array.isArray(member.assignedClassNames) ? member.assignedClassNames : [],
    canCreateSubordinates: Boolean(member.canCreateSubordinates),
    permissions: member.permissions || [],
    permissionMatrix: member.permissionMatrix || {},
    linkedStudentIds: member.linkedStudentIds || [],
    isPlatformOwner: isOwnerEmail(params.authUser.email),
    isImpersonatedSubAccount: true,
    mustChangePassword: Boolean(credDoc.payload?.mustChangePassword || member.mustChangePassword),
    sessionId: verification.sessionId,
    accessToken: verification.accessToken,
  };
}

export async function completeFirstLoginPasswordChange(params: {
  authUser: User;
  schoolId: string;
  memberId: string;
  memberEmail: string;
  newPassword: string;
  actorName?: string;
}): Promise<void> {
  const creds = await listSchoolSubcollection<any>(params.schoolId, 'credentials', params.authUser);
  const match = creds.find(
    (c) =>
      c.payload?.memberId === params.memberId ||
      normalizeEmail(c.payload?.email || '') === normalizeEmail(params.memberEmail),
  );
  if (!match) {
    throw new Error('Credential record not found for this account.');
  }

  const { salt, hash, algorithm } = await hashPasswordOnServer(params.authUser, params.newPassword);
  await updateSchoolRecord({
    schoolId: params.schoolId,
    subcollection: 'credentials',
    docId: match.id,
    payloadPatch: { salt, hash, algorithm, mustChangePassword: false, active: true },
    authUser: params.authUser,
    auditAction: 'PASSWORD_CHANGED_FIRST_LOGIN',
    actorName: params.actorName,
  });

  try {
    await updateSchoolRecord({
      schoolId: params.schoolId,
      subcollection: 'members',
      docId: params.memberId,
      payloadPatch: { mustChangePassword: false, lastLoginAt: new Date().toISOString() },
      authUser: params.authUser,
    });
  } catch {
    // non-fatal if member profile update is restricted
  }
}

// ============================================================================
// MEMBER + CREDENTIAL PROVISIONING & ACCESS UPDATES
// ============================================================================

export async function provisionSchoolMember(params: {
  schoolId: string;
  authUser: User;
  name: string;
  email: string;
  phone?: string;
  password: string;
  roleKey: string;
  roleName: string;
  departmentId?: string | null;
  departmentName?: string | null;
  departmentIds?: string[];
  departmentNames?: string[];
  assignedClassIds?: string[];
  assignedClassNames?: string[];
  managerId?: string | null;
  managerName?: string | null;
  canCreateSubordinates?: boolean;
  permissions: string[];
  permissionMatrix: ModulePermissionMap;
  linkedStudentIds?: string[];
  mustChangePassword?: boolean;
  actorName?: string;
}): Promise<SchoolMember> {
  const memberEmail = normalizeEmail(params.email);
  const memberId = makeId('mem');
  const credId = makeId('crd');
  const schoolRef = doc(db, 'schools', params.schoolId);
  const schoolSnap = await getDoc(schoolRef);
  if (!schoolSnap.exists()) throw new Error('School not found');
  const school = schoolSnap.data() as SchoolRecord;
  const currentSchoolEmails = Array.isArray(school.accessEmails) ? school.accessEmails : [];
  const nextSchoolEmails = buildAccessEmails(currentSchoolEmails, memberEmail);

  const existingMembers = await listSchoolSubcollection<SchoolMember>(params.schoolId, 'members', params.authUser);
  const duplicate = existingMembers.find(
    (m) => normalizeEmail(m.payload?.userEmail || m.userEmail || '') === memberEmail,
  );
  if (duplicate) {
    throw new Error(`An account with email "${memberEmail}" already exists in this school (${duplicate.payload?.name || duplicate.id}). Edit the existing account or reset its password.`);
  }

  const deptIds = params.departmentIds?.length
    ? params.departmentIds
    : params.departmentId
    ? [params.departmentId]
    : [];
  const deptNames = params.departmentNames?.length
    ? params.departmentNames
    : params.departmentName
    ? [params.departmentName]
    : [];

  const { salt, hash, algorithm } = await hashPasswordOnServer(params.authUser, params.password);
  const requireChange = params.mustChangePassword !== undefined ? params.mustChangePassword : true;

  const payload: SchoolMember = cleanPayload({
    id: memberId,
    schoolId: params.schoolId,
    userEmail: memberEmail,
    name: params.name.trim(),
    phone: (params.phone || '').trim(),
    roleKey: params.roleKey,
    roleName: params.roleName,
    departmentId: deptIds[0] || params.departmentId || null,
    departmentName: deptNames[0] || params.departmentName || null,
    departmentIds: deptIds,
    departmentNames: deptNames,
    assignedClassIds: params.assignedClassIds || [],
    assignedClassNames: params.assignedClassNames || [],
    managerId: params.managerId || null,
    managerName: params.managerName || null,
    canCreateSubordinates: Boolean(params.canCreateSubordinates),
    permissions: params.permissions,
    permissionMatrix: params.permissionMatrix,
    active: true,
    mustChangePassword: requireChange,
    lastLoginAt: null,
    linkedStudentIds: params.linkedStudentIds || [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  try {
    const batch = writeBatch(db);
    if (nextSchoolEmails.length <= 100 && !currentSchoolEmails.includes(memberEmail)) {
      batch.update(schoolRef, { accessEmails: nextSchoolEmails, updatedAt: serverTimestamp() });
    }

    batch.set(doc(db, 'schools', params.schoolId, 'members', memberId), {
      id: memberId,
      schoolId: params.schoolId,
      recordType: 'member',
      status: 'ACTIVE',
      userEmail: memberEmail,
      accessEmails: nextSchoolEmails,
      payload,
      createdByUid: params.authUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'schools', params.schoolId, 'credentials', credId), {
      id: credId,
      schoolId: params.schoolId,
      recordType: 'credential',
      status: 'ACTIVE',
      userEmail: memberEmail,
      accessEmails: nextSchoolEmails,
      payload: {
        email: memberEmail,
        salt,
        hash,
        algorithm,
        mustChangePassword: requireChange,
        roleKey: params.roleKey,
        memberId,
        name: params.name.trim(),
        active: true,
      },
      createdByUid: params.authUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const audId = makeId('aud');
    batch.set(doc(db, 'schools', params.schoolId, 'school_audit_logs', audId), {
      id: audId,
      schoolId: params.schoolId,
      recordType: 'audit',
      status: 'RECORDED',
      userEmail: normalizeEmail(params.authUser.email || ''),
      accessEmails: nextSchoolEmails,
      payload: {
        actorUid: params.authUser.uid,
        actorName: params.actorName || params.authUser.email || 'Admin',
        action: 'MEMBER_CREATED',
        entityType: 'members',
        entityId: memberId,
        summary: `${params.name} (${params.roleName})`,
      },
      createdByUid: params.authUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `schools/${params.schoolId}/members/${memberId}`);
  }
}

export async function resetMemberCredentials(params: {
  schoolId: string;
  authUser: User;
  memberId: string;
  memberEmail: string;
  newPassword: string;
  actorName?: string;
}): Promise<void> {
  const creds = await listSchoolSubcollection<any>(params.schoolId, 'credentials', params.authUser);
  const match = creds.find((c) => c.payload?.memberId === params.memberId || normalizeEmail(c.payload?.email || '') === normalizeEmail(params.memberEmail));
  const { salt, hash, algorithm } = await hashPasswordOnServer(params.authUser, params.newPassword);

  if (match) {
    await updateSchoolRecord({
      schoolId: params.schoolId,
      subcollection: 'credentials',
      docId: match.id,
      payloadPatch: { salt, hash, algorithm, mustChangePassword: true, active: true },
      authUser: params.authUser,
      auditAction: 'CREDENTIALS_RESET',
      actorName: params.actorName,
    });
  } else {
    await createSchoolRecord({
      schoolId: params.schoolId,
      subcollection: 'credentials',
      recordType: 'credential',
      userEmail: params.memberEmail,
      payload: {
        email: normalizeEmail(params.memberEmail),
        salt,
        hash,
        algorithm,
        mustChangePassword: true,
        roleKey: 'staff',
        memberId: params.memberId,
        active: true,
      },
      authUser: params.authUser,
      auditAction: 'CREDENTIALS_RESET',
      actorName: params.actorName,
    });
  }

  try {
    await updateSchoolRecord({
      schoolId: params.schoolId,
      subcollection: 'members',
      docId: params.memberId,
      payloadPatch: { mustChangePassword: true },
      authUser: params.authUser,
    });
  } catch {
    // non-fatal
  }
}

export async function resetSchoolAdminCredentialsBySuperAdmin(
  authUser: User,
  school: SchoolRecord,
  options?: { newPassword?: string; memberId?: string; adminEmail?: string },
): Promise<{ tempPassword: string; email: string }> {
  const targetEmail = normalizeEmail(options?.adminEmail || school.primaryAdminEmail || '');
  if (!targetEmail) {
    throw new Error('No administrator email configured for this school.');
  }

  let tempPassword = options?.newPassword || '';
  let salt = '';
  let hash = '';
  let algorithm = 'scrypt';

  if (tempPassword) {
    const hashed = await hashPasswordOnServer(authUser, tempPassword);
    salt = hashed.salt;
    hash = hashed.hash;
    algorithm = hashed.algorithm;
  } else {
    const generated = await generateTempPasswordFromServer(authUser);
    tempPassword = generated.tempPassword;
    salt = generated.salt;
    hash = generated.hash;
    algorithm = generated.algorithm;
  }

  const members = await listSchoolSubcollection<SchoolMember>(school.id, 'members', authUser);
  const memberMatch =
    (options?.memberId && members.find((m) => m.id === options.memberId)) ||
    members.find((m) => normalizeEmail(m.payload?.userEmail || '') === targetEmail) ||
    members.find((m) => m.payload?.roleKey === 'school_admin');

  const creds = await listSchoolSubcollection<any>(school.id, 'credentials', authUser);
  const credMatch =
    (memberMatch && creds.find((c) => c.payload?.memberId === memberMatch.id)) ||
    creds.find((c) => normalizeEmail(c.payload?.email || '') === targetEmail);

  if (credMatch) {
    await updateSchoolRecord({
      schoolId: school.id,
      subcollection: 'credentials',
      docId: credMatch.id,
      payloadPatch: { salt, hash, algorithm, mustChangePassword: true, active: true },
      authUser,
      auditAction: 'SUPER_ADMIN_PASSWORD_RESET',
      actorName: authUser.displayName || authUser.email || 'Super Admin',
    });
  } else {
    await createSchoolRecord({
      schoolId: school.id,
      subcollection: 'credentials',
      recordType: 'credential',
      userEmail: targetEmail,
      payload: {
        email: targetEmail,
        salt,
        hash,
        algorithm,
        mustChangePassword: true,
        roleKey: 'school_admin',
        memberId: memberMatch?.id || makeId('mem'),
        name: school.primaryAdminName || 'School Admin',
        active: true,
      },
      authUser,
      auditAction: 'SUPER_ADMIN_PASSWORD_RESET',
      actorName: authUser.displayName || authUser.email || 'Super Admin',
    });
  }

  if (memberMatch) {
    await updateSchoolRecord({
      schoolId: school.id,
      subcollection: 'members',
      docId: memberMatch.id,
      payloadPatch: { mustChangePassword: true },
      authUser,
    });
  }

  const resetAuditId = makeId('aud');
  await setDoc(doc(db, 'platform_audit_logs', resetAuditId), {
    id: resetAuditId,
    schoolId: school.id,
    schoolName: school.name,
    actorUid: authUser.uid,
    actorName: authUser.displayName || authUser.email || 'Super Admin',
    action: 'SCHOOL_ADMIN_CREDENTIALS_RESET',
    targetType: 'SchoolAdmin',
    targetId: targetEmail,
    details: { forcePasswordChange: true },
    createdAt: serverTimestamp(),
  });

  // Revoke any prior sessions for this admin email so new temp password is required
  try {
    await revokeSecuritySession(authUser, { email: targetEmail });
  } catch {
    // non-fatal
  }

  return { tempPassword, email: targetEmail };
}

export async function updateSchoolAdminAccountStatus(
  authUser: User,
  params: { school: SchoolRecord; memberId: string; adminEmail: string; active: boolean },
): Promise<void> {
  const { school, memberId, adminEmail, active } = params;
  const nowIso = new Date().toISOString();

  await updateSchoolRecord({
    schoolId: school.id,
    subcollection: 'members',
    docId: memberId,
    status: active ? 'ACTIVE' : 'SUSPENDED',
    payloadPatch: { active, suspendedAt: active ? null : nowIso },
    authUser,
    auditAction: active ? 'ADMIN_REACTIVATED' : 'ADMIN_SUSPENDED',
    actorName: authUser.displayName || authUser.email || 'Super Admin',
  });

  const creds = await listSchoolSubcollection<any>(school.id, 'credentials', authUser);
  const credMatch = creds.find(
    (c) => c.payload?.memberId === memberId || normalizeEmail(c.payload?.email || '') === normalizeEmail(adminEmail),
  );
  if (credMatch) {
    await updateSchoolRecord({
      schoolId: school.id,
      subcollection: 'credentials',
      docId: credMatch.id,
      status: active ? 'ACTIVE' : 'SUSPENDED',
      payloadPatch: { active },
      authUser,
    });
  }

  const statusAuditId = makeId('aud');
  await setDoc(doc(db, 'platform_audit_logs', statusAuditId), {
    id: statusAuditId,
    schoolId: school.id,
    schoolName: school.name,
    actorUid: authUser.uid,
    actorName: authUser.displayName || authUser.email || 'Super Admin',
    action: active ? 'SCHOOL_ADMIN_REACTIVATED' : 'SCHOOL_ADMIN_SUSPENDED',
    targetType: 'SchoolAdmin',
    targetId: adminEmail,
    details: { memberId, active },
    createdAt: serverTimestamp(),
  });

  if (!active) {
    try {
      await revokeSecuritySession(authUser, { email: normalizeEmail(adminEmail) });
    } catch {
      // non-fatal
    }
  }
}

export async function listSchoolAdminRosterForSuperAdmin(
  authUser: User,
  schools: SchoolRecord[],
): Promise<
  Array<{
    school: SchoolRecord;
    memberId: string;
    name: string;
    email: string;
    phone: string;
    roleName: string;
    active: boolean;
    mustChangePassword: boolean;
    lastLoginAt: string | null;
    createdAt: string;
  }>
> {
  const rows: Array<{
    school: SchoolRecord;
    memberId: string;
    name: string;
    email: string;
    phone: string;
    roleName: string;
    active: boolean;
    mustChangePassword: boolean;
    lastLoginAt: string | null;
    createdAt: string;
  }> = [];

  await Promise.all(
    schools.map(async (school) => {
      try {
        const members = await listSchoolSubcollection<SchoolMember>(school.id, 'members', authUser);
        const admins = members.filter((m) => m.payload?.roleKey === 'school_admin' || m.payload?.roleKey === 'principal');
        if (admins.length === 0 && school.primaryAdminEmail) {
          rows.push({
            school,
            memberId: '',
            name: school.primaryAdminName || 'School Admin',
            email: school.primaryAdminEmail,
            phone: school.primaryAdminPhone || school.phone || '—',
            roleName: 'School Admin',
            active: school.status === 'ACTIVE',
            mustChangePassword: false,
            lastLoginAt: null,
            createdAt: tsToIso(school.createdAt),
          });
        } else {
          for (const m of admins) {
            rows.push({
              school,
              memberId: m.id,
              name: m.payload.name,
              email: m.payload.userEmail,
              phone: m.payload.phone || school.primaryAdminPhone || '—',
              roleName: m.payload.roleName || 'School Admin',
              active: Boolean(m.payload.active),
              mustChangePassword: Boolean(m.payload.mustChangePassword),
              lastLoginAt: m.payload.lastLoginAt || null,
              createdAt: m.payload.createdAt || tsToIso(m.createdAt),
            });
          }
        }
      } catch {
        if (school.primaryAdminEmail) {
          rows.push({
            school,
            memberId: '',
            name: school.primaryAdminName || 'School Admin',
            email: school.primaryAdminEmail,
            phone: school.primaryAdminPhone || '—',
            roleName: 'School Admin',
            active: school.status === 'ACTIVE',
            mustChangePassword: false,
            lastLoginAt: null,
            createdAt: tsToIso(school.createdAt),
          });
        }
      }
    }),
  );

  return rows.sort((a, b) => a.school.name.localeCompare(b.school.name));
}

// ============================================================================
// REAL SCHOOL DASHBOARD ANALYTICS & CASHFLOW (ZERO FAKE DATA)
// ============================================================================

export async function computeSchoolDashboard(schoolId: string, authUser: User) {
  const [
    students,
    staff,
    classes,
    departments,
    attendance,
    staffAttendance,
    fees,
    ledger,
    approvals,
    overtime,
    leaves,
    refunds,
    buses,
    transportAssignments,
    transportMaintenance,
    hostelRooms,
    hostelAllocations,
    messPurchases,
    libraryBooks,
    libraryLoans,
    inventory,
    salaryRuns,
    fundExpenses,
    tasks,
    exams,
    examResults,
    documents,
    audits,
  ] = await Promise.all([
    listSchoolSubcollection(schoolId, 'students', authUser),
    listSchoolSubcollection(schoolId, 'staff', authUser),
    listSchoolSubcollection(schoolId, 'classes', authUser),
    listSchoolSubcollection(schoolId, 'departments', authUser),
    listSchoolSubcollection(schoolId, 'attendance', authUser),
    listSchoolSubcollection(schoolId, 'staff_attendance', authUser),
    listSchoolSubcollection(schoolId, 'fees', authUser),
    listSchoolSubcollection(schoolId, 'ledger_entries', authUser),
    listSchoolSubcollection(schoolId, 'approvals', authUser),
    listSchoolSubcollection(schoolId, 'overtime_entries', authUser),
    listSchoolSubcollection(schoolId, 'leave_requests', authUser),
    listSchoolSubcollection(schoolId, 'fee_refunds', authUser),
    listSchoolSubcollection(schoolId, 'buses', authUser),
    listSchoolSubcollection(schoolId, 'transport_assignments', authUser),
    listSchoolSubcollection(schoolId, 'transport_maintenance', authUser),
    listSchoolSubcollection(schoolId, 'hostel_rooms', authUser),
    listSchoolSubcollection(schoolId, 'hostel_allocations', authUser),
    listSchoolSubcollection(schoolId, 'mess_purchases', authUser),
    listSchoolSubcollection(schoolId, 'library_books', authUser),
    listSchoolSubcollection(schoolId, 'library_loans', authUser),
    listSchoolSubcollection(schoolId, 'inventory_items', authUser),
    listSchoolSubcollection(schoolId, 'salary_runs', authUser),
    listSchoolSubcollection(schoolId, 'fund_expenses', authUser),
    listSchoolSubcollection(schoolId, 'tasks', authUser),
    listSchoolSubcollection(schoolId, 'exams', authUser),
    listSchoolSubcollection(schoolId, 'exam_results', authUser),
    listSchoolSubcollection(schoolId, 'documents', authUser),
    listSchoolSubcollection(schoolId, 'school_audit_logs', authUser),
  ]);

  const activeStudents = students.filter((s) => s.status !== 'ARCHIVED' && s.status !== 'TRANSFERRED');
  const activeStaff = staff.filter((s) => s.status === 'ACTIVE');
  const teachers = activeStaff.filter((s) => String(s.payload?.roleKey || s.payload?.category || '').toLowerCase().includes('teacher') || s.payload?.isTeacher);

  const today = new Date().toISOString().slice(0, 10);
  const todayAtt = attendance.filter((a) => a.payload?.date === today);
  const presentToday = todayAtt.filter((a) => a.payload?.status === 'present').length;
  const absentToday = todayAtt.filter((a) => a.payload?.status === 'absent').length;
  const lateToday = todayAtt.filter((a) => a.payload?.status === 'late').length;

  const todayStaffAtt = staffAttendance.filter((a) => a.payload?.date === today);
  const staffPresent = todayStaffAtt.filter((a) => a.payload?.status === 'present').length;
  const staffAbsent = todayStaffAtt.filter((a) => a.payload?.status === 'absent').length;
  const staffLate = todayStaffAtt.filter((a) => a.payload?.status === 'late').length;

  const feesCollected = fees.reduce((sum, f) => sum + Number(f.payload?.paidAmount || 0), 0);
  const totalFeesBilled = fees.reduce((sum, f) => sum + Number(f.payload?.amount || 0), 0);
  const pendingFees = Math.max(0, totalFeesBilled - feesCollected);

  const incomeTotal = ledger
    .filter((l) => l.payload?.entryType === 'INCOME')
    .reduce((sum, l) => sum + Number(l.payload?.amount || 0), 0);
  const ledgerExpenseTotal = ledger
    .filter((l) => l.payload?.entryType === 'EXPENSE')
    .reduce((sum, l) => sum + Number(l.payload?.amount || 0), 0);

  const transportSpend = transportMaintenance.reduce((sum, m) => sum + Number(m.payload?.cost || 0), 0);
  const messSpend = messPurchases.reduce((sum, m) => sum + Number(m.payload?.amount || 0), 0);
  const fundDisbursed = fundExpenses.reduce((sum, e) => sum + Number(e.payload?.amount || 0), 0);
  const payrollDisbursed = salaryRuns
    .filter((r) => r.status === 'PAID' || r.status === 'APPROVED')
    .reduce((sum, r) => sum + Number(r.payload?.totalNet || 0), 0);
  const libraryFines = libraryLoans.reduce((sum, l) => sum + Number(l.payload?.fineAmount ?? l.payload?.fine ?? 0), 0);

  const totalMoneyIn = (incomeTotal > 0 ? Math.max(feesCollected, incomeTotal) : feesCollected) + libraryFines;
  const totalMoneyOut = Math.max(ledgerExpenseTotal, payrollDisbursed + fundDisbursed + transportSpend + messSpend);

  const pendingApprovalCount =
    approvals.filter((a) => a.status === 'PENDING').length +
    overtime.filter((o) => o.status === 'PENDING').length +
    leaves.filter((l) => l.status === 'PENDING').length +
    refunds.filter((r) => r.status === 'PENDING').length;

  // Staff distribution by department (supports multi-department assignment)
  const deptCounts = new Map<string, number>();
  for (const s of activeStaff) {
    const names: string[] = Array.isArray(s.payload?.departmentNames) && s.payload.departmentNames.length
      ? s.payload.departmentNames
      : [s.payload?.departmentName || 'General'];
    for (const dName of names) {
      deptCounts.set(dName || 'General', (deptCounts.get(dName || 'General') || 0) + 1);
    }
  }
  const staffByDepartment = Array.from(deptCounts.entries()).map(([department, count]) => ({
    department,
    count,
  }));

  // Academic performance per exam
  const academicPerformance = exams.map((ex) => {
    const res = examResults.filter((r) => r.payload?.examId === ex.id);
    const pct = res.length
      ? Math.round(
          res.reduce((acc, r) => {
            const max = Number(r.payload?.maxMarks || 100);
            return acc + (max > 0 ? (Number(r.payload?.marksObtained || 0) / max) * 100 : 0);
          }, 0) / res.length,
        )
      : 0;
    return {
      id: ex.id,
      name: ex.payload?.name || 'Exam',
      studentsAssessed: res.length,
      averagePercentage: pct,
    };
  });

  // Monthly cashflow for last 12 months
  const monthBuckets = new Map<string, { monthKey: string; label: string; income: number; expenses: number }>();
  const now = new Date();
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'short' });
    monthBuckets.set(key, { monthKey: key, label, income: 0, expenses: 0 });
  }
  for (const entry of ledger) {
    const dateStr = String(entry.payload?.entryDate || tsToIso(entry.createdAt)).slice(0, 7);
    const bucket = monthBuckets.get(dateStr);
    if (!bucket) continue;
    if (entry.payload?.entryType === 'INCOME') bucket.income += Number(entry.payload?.amount || 0);
    if (entry.payload?.entryType === 'EXPENSE') bucket.expenses += Number(entry.payload?.amount || 0);
  }

  const activeBuses = buses.filter((b) => b.status === 'ACTIVE').length;
  const activeRooms = hostelRooms.filter((r) => r.status === 'ACTIVE');
  const bedCapacity = activeRooms.reduce((s, r) => s + Number(r.payload?.capacity || 0), 0);
  const occupiedBeds = hostelAllocations.filter((a) => a.status === 'ACTIVE').length;
  const lowStockItems = inventory.filter((item) => Number(item.payload?.currentStock || 0) <= Number(item.payload?.minStock || 5));

  const doneTasks = tasks.filter((t) => t.status === 'COMPLETED').length;
  const overdueTasks = tasks.filter((t) => t.status !== 'COMPLETED' && t.payload?.dueDate && t.payload.dueDate < today).length;

  return {
    studentsCount: activeStudents.length,
    staffCount: activeStaff.length,
    teachersCount: teachers.length,
    classesCount: classes.length,
    departmentsCount: departments.filter((d) => d.status === 'ACTIVE').length,
    departments: departments.filter((d) => d.status === 'ACTIVE'),
    attendance: {
      marked: todayAtt.length > 0,
      totalMarked: todayAtt.length,
      present: presentToday,
      absent: absentToday,
      late: lateToday,
      rate: todayAtt.length ? Math.round(((presentToday + lateToday) / todayAtt.length) * 100) : null,
    },
    staffAttendance: {
      present: staffPresent,
      absent: staffAbsent,
      late: staffLate,
    },
    feesCollected: totalMoneyIn,
    pendingFees,
    expenses: totalMoneyOut,
    financeBreakdown: {
      totalMoneyIn,
      totalMoneyOut,
      netSurplus: totalMoneyIn - totalMoneyOut,
      payrollDisbursed,
      transportSpend,
      messSpend,
      fundDisbursed,
      libraryFines,
    },
    pendingApprovals: pendingApprovalCount,
    staffByDepartment,
    academicPerformance,
    cashflowSeries: Array.from(monthBuckets.values()),
    transport: {
      activeBuses,
      totalBuses: buses.length,
      assignedStudents: transportAssignments.filter((t) => t.status === 'ACTIVE').length,
      maintenanceSpend: transportSpend,
    },
    hostel: {
      activeRooms: activeRooms.length,
      occupiedBeds,
      bedCapacity,
      messSpend,
    },
    library: {
      totalBooks: libraryBooks.length,
      activeLoans: libraryLoans.filter((l) => l.status === 'ISSUED').length,
      fines: libraryFines,
    },
    inventory: {
      totalItems: inventory.length,
      lowStockCount: lowStockItems.length,
    },
    tasks: {
      total: tasks.length,
      completed: doneTasks,
      overdue: overdueTasks,
      rate: tasks.length ? Math.round((doneTasks / tasks.length) * 100) : 0,
    },
    recentDocuments: documents.slice(0, 5),
    recentAudits: audits.slice(0, 8),
    pendingAlertItems: [
      ...overtime.filter((o) => o.status === 'PENDING').map((o) => ({ id: o.id, kind: 'Overtime', label: `${o.payload?.staffName || 'Staff'} · ${o.payload?.hours || 0}h`, createdAt: tsToIso(o.createdAt) })),
      ...leaves.filter((l) => l.status === 'PENDING').map((l) => ({ id: l.id, kind: 'Leave', label: `${l.payload?.staffName || 'Staff'} · ${l.payload?.fromDate}`, createdAt: tsToIso(l.createdAt) })),
      ...refunds.filter((r) => r.status === 'PENDING').map((r) => ({ id: r.id, kind: 'Fee Refund', label: `${r.payload?.studentName || 'Student'} · ₹${r.payload?.amount || 0}`, createdAt: tsToIso(r.createdAt) })),
    ].slice(0, 6),
  };
}

// ============================================================================
// SUPER ADMIN REAL SCHOOL DEEP INSPECTION (PRESERVES SCHOOL PROFILE TABS)
// ============================================================================

export async function getSchoolOverviewCounts(schoolId: string, authUser: User) {
  const summary = await computeSchoolDashboard(schoolId, authUser);
  const [students, staff, fees, transport, hostel, expenses, documents] = await Promise.all([
    listSchoolSubcollection(schoolId, 'students', authUser),
    listSchoolSubcollection(schoolId, 'staff', authUser),
    listSchoolSubcollection(schoolId, 'fees', authUser),
    listSchoolSubcollection(schoolId, 'buses', authUser),
    listSchoolSubcollection(schoolId, 'hostel_rooms', authUser),
    listSchoolSubcollection(schoolId, 'fund_expenses', authUser),
    listSchoolSubcollection(schoolId, 'documents', authUser),
  ]);
  return {
    summary,
    students,
    staff,
    fees,
    transport,
    hostel,
    expenses,
    documents,
  };
}

// ============================================================================
// SCHOOL MODULE ACCESS GOVERNANCE (SUBSCRIPTION PLAN + SCHOOL OVERRIDE)
// ============================================================================

const ALL_SCHOOL_MODULE_KEYS = [...ERP_MODULES.map((m) => m.key), 'parent'];

export async function getSchoolModuleConfig(
  school: Pick<SchoolRecord, 'id' | 'planName'>,
  authUser: User,
): Promise<{
  planAllowed: string[];
  enabledModules: string[];
  hasExplicitSettings: boolean;
}> {
  let planAllowed = [...ALL_SCHOOL_MODULE_KEYS];
  try {
    const plans = await listSubscriptionPlans(authUser);
    const matched = plans.find(
      (p) => p.name.trim().toLowerCase() === String(school.planName || '').trim().toLowerCase(),
    );
    if (matched) {
      if (matched.moduleAccess.includes('*')) {
        planAllowed = [...ALL_SCHOOL_MODULE_KEYS];
      } else {
        planAllowed = Array.from(
          new Set([
            'dashboard',
            'staff',
            'departments',
            'roles',
            'leave_hr',
            'documents',
            'imports',
            'custom_fields',
            'audit',
            'expenses',
            'reconciliation',
            ...(matched.moduleAccess || []),
          ]),
        );
      }
    }
  } catch {
    planAllowed = [...ALL_SCHOOL_MODULE_KEYS];
  }

  let enabledModules = [...planAllowed];
  let hasExplicitSettings = false;
  try {
    const settingsSnap = await getDoc(doc(db, 'schools', school.id, 'school_settings', 'modules'));
    if (settingsSnap.exists()) {
      const data = settingsSnap.data() as SchoolEntityDoc<{ enabledModules?: string[] }>;
      if (Array.isArray(data?.payload?.enabledModules)) {
        hasExplicitSettings = true;
        enabledModules = data.payload.enabledModules.filter((k) => planAllowed.includes(k));
      }
    }
  } catch {
    // fallback to planAllowed if subcollection hasn't been initialized
  }

  return { planAllowed, enabledModules, hasExplicitSettings };
}

export async function saveSchoolModuleConfig(
  schoolId: string,
  authUser: User,
  enabledModules: string[],
  actorName?: string,
): Promise<void> {
  const ref = doc(db, 'schools', schoolId, 'school_settings', 'modules');
  const existing = await getDoc(ref);
  if (existing.exists()) {
    await updateSchoolRecord({
      schoolId,
      subcollection: 'school_settings',
      docId: 'modules',
      payloadPatch: { enabledModules: Array.from(new Set(enabledModules)) },
      authUser,
      auditAction: 'MODULE_ACCESS_UPDATED',
      actorName,
    });
  } else {
    await createSchoolRecord({
      schoolId,
      subcollection: 'school_settings',
      recordType: 'school_setting',
      customId: 'modules',
      payload: { enabledModules: Array.from(new Set(enabledModules)) },
      authUser,
      auditAction: 'MODULE_ACCESS_UPDATED',
      actorName,
    });
  }
}

