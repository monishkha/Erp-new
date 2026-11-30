import { describe, expect, it } from 'vitest';
import {
  computePlatformMetrics,
  enforceUnlimitedPlanPolicy,
  normalizeToMonthlyPrice,
} from '../platformAnalytics';
import { PlatformPayment, SchoolRecord, SubscriptionPlan } from '../types';

function makeSchool(overrides: Partial<SchoolRecord> = {}): SchoolRecord {
  return {
    id: overrides.id || 'sch_1',
    registrationNo: 'REG-001',
    code: 'SCH001',
    name: 'Test Academy',
    status: 'ACTIVE',
    planName: 'Growth',
    billingCycle: 'Monthly',
    planPrice: 10000,
    discountPercent: 0,
    subscriptionStatus: 'ACTIVE',
    studentCount: 120,
    teacherCount: 15,
    primaryAdminEmail: 'admin1@school.test',
    accessEmails: ['admin1@school.test'],
    createdByUid: 'owner_1',
    ...overrides,
  };
}

function makePayment(overrides: Partial<PlatformPayment> = {}): PlatformPayment {
  return {
    id: overrides.id || 'pay_1',
    schoolId: 'sch_1',
    schoolName: 'Test Academy',
    amount: 5000,
    utr: 'UTR123456',
    paymentMode: 'UPI',
    status: 'VERIFIED',
    accessEmails: ['admin1@school.test'],
    createdByUid: 'owner_1',
    ...overrides,
  };
}

describe('platformAnalytics', () => {
  it('normalizes Monthly, Quarterly, and Yearly pricing with discounts and bounds', () => {
    expect(normalizeToMonthlyPrice(10000, 'Monthly', 0)).toBe(10000);
    expect(normalizeToMonthlyPrice(10000, 'Monthly', 20)).toBe(8000);
    expect(normalizeToMonthlyPrice(30000, 'Quarterly', 0)).toBe(10000);
    expect(normalizeToMonthlyPrice(120000, 'Yearly', 10)).toBe(9000);
    expect(normalizeToMonthlyPrice(-500, 'Monthly', 150)).toBe(0);
  });

  it('always enforces unlimited students and teachers (studentLimit: null) on plans', () => {
    const rawPlan = {
      id: 'plan_1',
      name: 'Enterprise',
      billingCycle: 'Yearly' as const,
      price: 99000,
      studentLimit: 500 as any,
      moduleAccess: ['admissions', 'payroll'],
      isActive: true,
    };
    const sanitized = enforceUnlimitedPlanPolicy(rawPlan) as SubscriptionPlan;
    expect(sanitized.studentLimit).toBeNull();
    expect(sanitized.name).toBe('Enterprise');
  });

  it('computes MRR/ARR excluding trialing, suspended, and expired schools, and strictly counts ONLY VERIFIED payments as collected revenue', () => {
    const now = Date.UTC(2026, 5, 1); // 2026-06-01
    const in10Days = new Date(now + 10 * 86_400_000).toISOString();
    const in5Days = new Date(now + 5 * 86_400_000).toISOString();
    const past2Days = new Date(now - 2 * 86_400_000).toISOString();

    const schools: SchoolRecord[] = [
      // Active paying school: 10000/mo
      makeSchool({
        id: 's1',
        primaryAdminEmail: 'a1@test.org',
        planPrice: 10000,
        billingCycle: 'Monthly',
        subscriptionStatus: 'ACTIVE',
        subscriptionEndsAt: in10Days,
        studentCount: 200,
        teacherCount: 20,
      }),
      // Active yearly with 25% discount: 120000 * 0.75 / 12 = 7500/mo
      makeSchool({
        id: 's2',
        primaryAdminEmail: 'a2@test.org',
        planPrice: 120000,
        billingCycle: 'Yearly',
        discountPercent: 25,
        subscriptionStatus: 'ACTIVE',
        subscriptionEndsAt: in5Days,
        studentCount: 100,
        teacherCount: 10,
      }),
      // Trial school: excluded from MRR
      makeSchool({
        id: 's3',
        primaryAdminEmail: 'a3@test.org',
        planPrice: 15000,
        subscriptionStatus: 'TRIALING',
        subscriptionEndsAt: in10Days,
        studentCount: 50,
        teacherCount: 5,
      }),
      // Suspended school: excluded from MRR
      makeSchool({
        id: 's4',
        primaryAdminEmail: 'a4@test.org',
        status: 'SUSPENDED',
        subscriptionStatus: 'SUSPENDED',
        planPrice: 20000,
        studentCount: 30,
        teacherCount: 4,
      }),
      // Expired active school: excluded from MRR, counted in expiredSubscriptions
      makeSchool({
        id: 's5',
        primaryAdminEmail: 'a5@test.org',
        status: 'ACTIVE',
        subscriptionStatus: 'ACTIVE',
        subscriptionEndsAt: past2Days,
        planPrice: 8000,
        studentCount: 20,
        teacherCount: 2,
      }),
    ];

    const payments: PlatformPayment[] = [
      makePayment({ id: 'p1', status: 'VERIFIED', amount: 10000, reconciledAt: '2026-05-20T00:00:00Z' }),
      makePayment({ id: 'p2', status: 'VERIFIED', amount: 90000 }),
      makePayment({ id: 'p3', status: 'PENDING', amount: 50000 }),
      makePayment({ id: 'p4', status: 'FAILED', amount: 25000 }),
      makePayment({ id: 'p5', status: 'REJECTED', amount: 15000 }),
      makePayment({ id: 'p6', status: 'REFUNDED', amount: 5000 }),
    ];

    const summary = computePlatformMetrics(schools, payments, now);

    expect(summary.totalSchools).toBe(5);
    expect(summary.activeSchools).toBe(4);
    expect(summary.suspendedSchools).toBe(1);
    expect(summary.trialSchools).toBe(1);
    expect(summary.expiredSubscriptions).toBe(1);
    expect(summary.expiringSoonSubscriptions).toBe(1);
    expect(summary.upcomingRenewalsCount).toBe(3); // s1 (10d), s2 (5d), s3 (10d)
    expect(summary.totalSchoolAdmins).toBe(5);
    expect(summary.totalStudents).toBe(400);
    expect(summary.totalTeachers).toBe(41);
    expect(summary.totalPlatformUsers).toBe(400 + 41 + 5 + 1);

    // MRR = 10000 + 7500 = 17500
    expect(summary.mrr).toBe(17500);
    expect(summary.arr).toBe(17500 * 12);

    // Collected revenue strictly VERIFIED only (10000 + 90000)
    expect(summary.collectedRevenue).toBe(100000);
    expect(summary.successfulPaymentsCount).toBe(2);
    expect(summary.reconciledPaymentsCount).toBe(1);
    expect(summary.pendingPaymentsAmount).toBe(50000);
    expect(summary.pendingPaymentsCount).toBe(1);
    expect(summary.failedPaymentsCount).toBe(1);
    expect(summary.rejectedPaymentsCount).toBe(1);
    expect(summary.refundedPaymentsAmount).toBe(5000);
    expect(summary.refundedPaymentsCount).toBe(1);
  });
});
