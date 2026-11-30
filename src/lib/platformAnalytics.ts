import { PlatformPayment, SchoolRecord } from './types';

export interface PlatformMetricsSummary {
  totalSchools: number;
  activeSchools: number;
  suspendedSchools: number;
  trialSchools: number;
  expiredSubscriptions: number;
  expiringSoonSubscriptions: number;
  upcomingRenewalsCount: number;
  totalSchoolAdmins: number;
  totalStudents: number;
  totalTeachers: number;
  totalPlatformUsers: number;
  mrr: number;
  arr: number;
  collectedRevenue: number;
  pendingPaymentsAmount: number;
  pendingPaymentsCount: number;
  successfulPaymentsCount: number;
  failedPaymentsCount: number;
  rejectedPaymentsCount: number;
  refundedPaymentsAmount: number;
  refundedPaymentsCount: number;
  reconciledPaymentsCount: number;
}

/**
 * Normalizes a subscription price to Monthly Recurring Revenue (MRR).
 * Applies any active school discount percentage.
 */
export function normalizeToMonthlyPrice(
  price: number,
  billingCycle?: string,
  discountPercent?: number,
): number {
  const base = Math.max(0, Number(price || 0));
  const discount = Math.min(100, Math.max(0, Number(discountPercent || 0)));
  const net = base * (1 - discount / 100);
  if (billingCycle === 'Yearly') return Math.round(net / 12);
  if (billingCycle === 'Quarterly') return Math.round(net / 3);
  return Math.round(net);
}

/**
 * Enforces the platform policy: students & teachers are ALWAYS unlimited in every plan.
 */
export function enforceUnlimitedPlanPolicy<T extends { studentLimit?: any }>(plan: T): T & { studentLimit: null } {
  return {
    ...plan,
    studentLimit: null,
  };
}

/**
 * Computes platform-wide metrics from live Firestore schools and payment ledger.
 * Strictly counts ONLY VERIFIED payments as collected revenue (never PENDING, FAILED, REJECTED, or REFUNDED).
 */
export function computePlatformMetrics(
  schools: SchoolRecord[],
  payments: PlatformPayment[],
  nowMs = Date.now(),
): PlatformMetricsSummary {
  let activeSchools = 0;
  let suspendedSchools = 0;
  let trialSchools = 0;
  let expiredSubscriptions = 0;
  let expiringSoonSubscriptions = 0;
  let upcomingRenewalsCount = 0;
  let totalStudents = 0;
  let totalTeachers = 0;
  let mrr = 0;

  const uniqueAdmins = new Set<string>();

  for (const s of schools) {
    totalStudents += Number(s.studentCount || 0);
    totalTeachers += Number(s.teacherCount || 0);
    if (s.primaryAdminEmail) uniqueAdmins.add(s.primaryAdminEmail.trim().toLowerCase());

    const endsAtMs = s.subscriptionEndsAt ? new Date(s.subscriptionEndsAt).getTime() : null;
    const daysLeft = endsAtMs != null && !Number.isNaN(endsAtMs) ? Math.ceil((endsAtMs - nowMs) / 86_400_000) : null;

    if (s.status === 'SUSPENDED') {
      suspendedSchools += 1;
    } else if (s.status === 'ACTIVE') {
      activeSchools += 1;
    }

    if (s.subscriptionStatus === 'TRIALING' && s.status === 'ACTIVE' && (daysLeft === null || daysLeft >= 0)) {
      trialSchools += 1;
    }

    if (s.subscriptionStatus === 'EXPIRED' || (daysLeft !== null && daysLeft < 0 && s.status === 'ACTIVE')) {
      expiredSubscriptions += 1;
    } else if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 7 && s.status === 'ACTIVE') {
      expiringSoonSubscriptions += 1;
    }

    if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 30 && s.status === 'ACTIVE') {
      upcomingRenewalsCount += 1;
    }

    // Active paying MRR excludes suspended/archived/expired/trialing schools
    if (
      s.status === 'ACTIVE' &&
      s.subscriptionStatus !== 'EXPIRED' &&
      s.subscriptionStatus !== 'SUSPENDED' &&
      s.subscriptionStatus !== 'TRIALING' &&
      (daysLeft === null || daysLeft >= 0)
    ) {
      mrr += normalizeToMonthlyPrice(Number(s.planPrice || 0), s.billingCycle, s.discountPercent);
    }
  }

  let collectedRevenue = 0;
  let pendingPaymentsAmount = 0;
  let pendingPaymentsCount = 0;
  let successfulPaymentsCount = 0;
  let failedPaymentsCount = 0;
  let rejectedPaymentsCount = 0;
  let refundedPaymentsAmount = 0;
  let refundedPaymentsCount = 0;
  let reconciledPaymentsCount = 0;

  for (const p of payments) {
    const amt = Math.max(0, Number(p.amount || 0));
    if (p.status === 'VERIFIED') {
      collectedRevenue += amt;
      successfulPaymentsCount += 1;
      if (p.reconciledAt) reconciledPaymentsCount += 1;
    } else if (p.status === 'PENDING') {
      pendingPaymentsAmount += amt;
      pendingPaymentsCount += 1;
    } else if (p.status === 'FAILED') {
      failedPaymentsCount += 1;
    } else if (p.status === 'REJECTED') {
      rejectedPaymentsCount += 1;
    } else if (p.status === 'REFUNDED') {
      refundedPaymentsAmount += amt;
      refundedPaymentsCount += 1;
    }
  }

  const totalSchoolAdmins = uniqueAdmins.size || schools.filter((s) => Boolean(s.primaryAdminEmail)).length;
  const totalPlatformUsers = totalStudents + totalTeachers + totalSchoolAdmins + 1;

  return {
    totalSchools: schools.length,
    activeSchools,
    suspendedSchools,
    trialSchools,
    expiredSubscriptions,
    expiringSoonSubscriptions,
    upcomingRenewalsCount,
    totalSchoolAdmins,
    totalStudents,
    totalTeachers,
    totalPlatformUsers,
    mrr,
    arr: mrr * 12,
    collectedRevenue,
    pendingPaymentsAmount,
    pendingPaymentsCount,
    successfulPaymentsCount,
    failedPaymentsCount,
    rejectedPaymentsCount,
    refundedPaymentsAmount,
    refundedPaymentsCount,
    reconciledPaymentsCount,
  };
}
