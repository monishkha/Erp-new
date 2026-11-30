# Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. All writes and reads require an authenticated user with a verified email (`request.auth != null && request.auth.token.email_verified == true`).
2. Multi-school isolation is strict: every school record resides under `/schools/{schoolId}/...` with `data.schoolId == schoolId`, validated against parent existence via `exists(/databases/$(database)/documents/schools/$(schoolId))`.
3. Non-owner users (`request.auth.token.email != 'khanpariza15@gmail.com'`) can only list records where their verified email is in `resource.data.accessEmails` or equals `resource.data.userEmail`, and can only read/write school records if they are an active member or owner/admin.
4. No user can self-assign `admin`, `school_admin`, or elevated roles via `/users/{uid}` or `/admins/{uid}` or `/schools/{schoolId}/uid_roles/{uid}`.
5. Credentials (`/schools/{schoolId}/credentials/{credId}`) and private PII (`/users/{uid}/private/{docId}`) are isolated to owners/school admins only.
6. Audit logs (`/platform_audit_logs`, `/schools/{schoolId}/school_audit_logs`) are append-only (`allow update, delete: if false`).
7. Terminal payment/approval states cannot be mutated by non-platform owners once finalized.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/schools/{schoolId}` -> Denied (`request.auth == null`).
2. Unverified email (`email_verified: false`) attempting create on `/schools/{schoolId}/students/{id}` -> Denied.
3. Spoofed `createdByUid` on `/schools/{schoolId}` (`createdByUid != request.auth.uid`) -> Denied.
4. Shadow field injection (`{ ..., isSuperAdmin: true }`) on `/users/{uid}` or `/schools/{schoolId}/students/{id}` -> Denied (`keys().hasOnly(...)`).
5. Privilege escalation: teacher updating `/schools/{schoolId}/uid_roles/{uid}` to `roleKey: 'school_admin'` -> Denied.
6. Cross-school write: School A admin writing to `/schools/{schoolB}/students/{id}` with `schoolId: schoolA` -> Denied (`data.schoolId == schoolId`).
7. ID poisoning: 500-char or slash-containing document ID on `/schools/{invalidId}` -> Denied (`isValidId`).
8. Unbounded array poisoning: `accessEmails` with 50 items or non-string element -> Denied (`.size() <= 10`).
9. Client timestamp spoofing: `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> Denied.
10. PII leak: non-owner user reading `/users/{otherUid}/private/info` -> Denied.
11. Credential leak: teacher reading `/schools/{schoolId}/credentials/{credId}` -> Denied.
12. Audit log tampering: School Admin deleting `/schools/{schoolId}/school_audit_logs/{logId}` -> Denied.
