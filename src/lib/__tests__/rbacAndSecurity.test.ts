import { describe, expect, it } from 'vitest';
import { isOwnerEmail } from '../erpDb';
import { flattenPermissionMatrix, hasModulePermission, PortalSession } from '../types';

function makeSession(overrides: Partial<PortalSession> = {}): PortalSession {
  return {
    portal: 'staff',
    authUid: 'u1',
    authEmail: 'teacher@school.test',
    memberEmail: 'teacher@school.test',
    memberId: 'm1',
    name: 'Test Teacher',
    roleKey: 'teacher',
    roleName: 'Subject Teacher',
    schoolId: 'sch_1',
    schoolName: 'Test School',
    schoolCode: 'TS01',
    canCreateSubordinates: false,
    permissions: [],
    permissionMatrix: {},
    linkedStudentIds: [],
    isPlatformOwner: false,
    isImpersonatedSubAccount: false,
    ...overrides,
  };
}

describe('RBAC permissions & platform owner checks', () => {
  it('recognizes both designated platform owner emails case-insensitively and rejects others', () => {
    expect(isOwnerEmail('mohnish.imgglobal@gmail.com')).toBe(true);
    expect(isOwnerEmail('MOHNISH.IMGGLOBAL@GMAIL.COM')).toBe(true);
    expect(isOwnerEmail('khanpariza15@gmail.com')).toBe(true);
    expect(isOwnerEmail('  KhanPariza15@Gmail.com ')).toBe(true);

    expect(isOwnerEmail('schooladmin@example.com')).toBe(false);
    expect(isOwnerEmail('')).toBe(false);
    expect(isOwnerEmail(null)).toBe(false);
    expect(isOwnerEmail(undefined)).toBe(false);
  });

  it('flattens permission matrices cleanly into module.action keys', () => {
    const flattened = flattenPermissionMatrix({
      students: { view: true, create: true, delete: false },
      fees: { view: true, export: true },
    });
    expect(flattened).toEqual(['students.view', 'students.create', 'fees.view', 'fees.export']);
  });

  it('grants full access to school_admin and super_admin while scoping custom roles strictly', () => {
    const adminSession = makeSession({ roleKey: 'school_admin' });
    expect(hasModulePermission(adminSession, 'payroll', 'approve')).toBe(true);
    expect(hasModulePermission(adminSession, 'audit', 'export')).toBe(true);

    const teacherSession = makeSession({
      permissionMatrix: {
        attendance: { view: true, create: true },
        students: { view: true },
      },
      permissions: ['attendance.view', 'attendance.create', 'students.view'],
    });
    expect(hasModulePermission(teacherSession, 'attendance', 'create')).toBe(true);
    expect(hasModulePermission(teacherSession, 'students', 'view')).toBe(true);
    expect(hasModulePermission(teacherSession, 'students', 'delete')).toBe(false);
    expect(hasModulePermission(teacherSession, 'payroll', 'approve')).toBe(false);
    expect(hasModulePermission(null, 'students', 'view')).toBe(false);
  });
});
