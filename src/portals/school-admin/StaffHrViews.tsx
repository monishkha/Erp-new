import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Building2,
  CalendarClock,
  Check,
  CheckSquare,
  Clock3,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Network,
  Plus,
  Shield,
  Sparkles,
  Trash2,
  TrendingUp,
  UserCheck,
  UserMinus,
  X,
} from 'lucide-react';
import {
  createNotification,
  createSchoolRecord,
  deleteSchoolRecord,
  listSchoolSubcollection,
  provisionSchoolMember,
  resetMemberCredentials,
  updateSchoolRecord,
} from '../../lib/erpDb';
import {
  AttachmentItem,
  DEFAULT_ROLE_TEMPLATES,
  ERP_MODULES,
  flattenPermissionMatrix,
  ModulePermissionMap,
  PermissionAction,
  PortalSession,
  SchoolEntityDoc,
  SchoolMember,
} from '../../lib/types';
import {
  AttachmentGalleryModal,
  ConfirmDialog,
  CustomFieldInputs,
  DataTable,
  formatMoney,
  Modal,
  MultiAttachmentInput,
  StatusBadge,
} from '../../components/UiPrimitives';

export function StaffView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [staff, setStaff] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [members, setMembers] = useState<Array<SchoolEntityDoc<SchoolMember>>>([]);
  const [departments, setDepartments] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [classes, setClasses] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [customRoles, setCustomRoles] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [customFields, setCustomFields] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [staffFilter, setStaffFilter] = useState<'all' | 'teachers' | 'non_teaching'>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SchoolEntityDoc<any> | null>(null);
  const [galleryTarget, setGalleryTarget] = useState<{ title: string; items: AttachmentItem[] } | null>(null);
  const [resetTarget, setResetTarget] = useState<SchoolEntityDoc<any> | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [formError, setFormError] = useState('');
  const [salaryTarget, setSalaryTarget] = useState<SchoolEntityDoc<any> | null>(null);
  const [newSalary, setNewSalary] = useState('');
  const [salaryReason, setSalaryReason] = useState('');
  const [delStaff, setDelStaff] = useState<SchoolEntityDoc<any> | null>(null);
  const [busy, setBusy] = useState(false);

  const emptyForm = {
    name: '',
    email: '',
    phone: '',
    employeeCode: '',
    roleKey: 'teacher',
    departmentIds: [] as string[],
    assignedClassIds: [] as string[],
    managerId: '',
    designation: 'Teacher',
    subjects: '',
    basicSalary: '35000',
    allowances: '5000',
    password: '',
    attachments: [] as AttachmentItem[],
    custom: {} as Record<string, any>,
  };
  const [form, setForm] = useState(emptyForm);

  function extractErrorMsg(err: any, fallback: string): string {
    const raw = err?.message || fallback;
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.error) return `${parsed.error}${parsed.path ? ` (${parsed.path})` : ''}`;
    } catch {
      // plain string
    }
    return raw;
  }

  async function load() {
    try {
      const [sf, mem, dep, cls, rol, cf] = await Promise.all([
        listSchoolSubcollection(session.schoolId, 'staff', authUser),
        listSchoolSubcollection<SchoolMember>(session.schoolId, 'members', authUser),
        listSchoolSubcollection(session.schoolId, 'departments', authUser),
        listSchoolSubcollection(session.schoolId, 'classes', authUser),
        listSchoolSubcollection(session.schoolId, 'custom_roles', authUser),
        listSchoolSubcollection(session.schoolId, 'custom_fields', authUser),
      ]);
      setStaff(sf);
      setMembers(mem);
      setDepartments(dep);
      setClasses(cls);
      setCustomRoles(rol);
      setCustomFields(cf);
    } catch (err: any) {
      notify(extractErrorMsg(err, 'Failed to load staff directory.'), 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  const roleChoices = useMemo(() => {
    const fromDb = customRoles
      .map((r) => ({
        key: r.payload?.key || r.id,
        name: r.payload?.name || r.id,
        matrix: r.payload?.matrix || {},
      }))
      .filter((r) => r.key !== 'parent');
    return fromDb.length ? fromDb : DEFAULT_ROLE_TEMPLATES.filter((r) => r.key !== 'parent');
  }, [customRoles]);

  const filteredStaff = useMemo(() => {
    if (staffFilter === 'teachers') {
      return staff.filter((s) => s.payload?.roleKey === 'teacher' || s.payload?.isTeacher);
    }
    if (staffFilter === 'non_teaching') {
      return staff.filter((s) => s.payload?.roleKey !== 'teacher' && !s.payload?.isTeacher);
    }
    return staff;
  }, [staff, staffFilter]);

  function openEdit(st: SchoolEntityDoc<any>) {
    setEditing(st);
    setFormError('');
    setShowPass(false);
    const linkedMember = members.find((m) => m.id === st.payload?.memberId || m.userEmail === st.payload?.email);
    const existingDeptIds = Array.isArray(st.payload?.departmentIds) && st.payload.departmentIds.length
      ? st.payload.departmentIds
      : st.payload?.departmentId
      ? [st.payload.departmentId]
      : [];
    const existingClassIds = Array.isArray(st.payload?.assignedClassIds)
      ? st.payload.assignedClassIds
      : Array.isArray(linkedMember?.payload?.assignedClassIds)
      ? linkedMember.payload.assignedClassIds
      : [];
    setForm({
      name: st.payload?.name || '',
      email: st.payload?.email || '',
      phone: st.payload?.phone || '',
      employeeCode: st.payload?.employeeCode || '',
      roleKey: st.payload?.roleKey || 'teacher',
      departmentIds: existingDeptIds,
      assignedClassIds: existingClassIds,
      managerId: linkedMember?.payload?.managerId || st.payload?.managerId || '',
      designation: st.payload?.designation || '',
      subjects: st.payload?.subjects || '',
      basicSalary: String(st.payload?.basicSalary || 0),
      allowances: String(st.payload?.allowances || 0),
      password: '',
      attachments: Array.isArray(st.payload?.attachments) ? st.payload.attachments : [],
      custom: st.payload?.custom || {},
    });
    setFormOpen(true);
  }

  function generateStrongPass() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#';
    let pass = '';
    for (let i = 0; i < 10; i++) pass += chars[Math.floor(Math.random() * chars.length)];
    setForm((prev) => ({ ...prev, password: pass }));
    setShowPass(true);
  }

  async function saveStaff(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!form.name.trim() || !form.email.trim()) {
      setFormError('Full name and work email are required.');
      return;
    }
    if ((Number(form.basicSalary) || 0) < 0 || (Number(form.allowances) || 0) < 0) {
      setFormError('Basic salary and allowances cannot be negative.');
      return;
    }
    setBusy(true);
    try {
      const selectedDepts = departments.filter((d) => form.departmentIds.includes(d.id));
      const deptIds = selectedDepts.map((d) => d.id);
      const deptNames = selectedDepts.map((d) => d.payload?.name || 'Department');
      const selectedClasses = classes.filter((c) => form.assignedClassIds.includes(c.id));
      const assignedClassIds = selectedClasses.map((c) => c.id);
      const assignedClassNames = selectedClasses.map((c) => `${c.payload?.name} ${c.payload?.section || ''}`.trim());

      const roleDef = roleChoices.find((r) => r.key === form.roleKey) || roleChoices[0];
      const matrix = roleDef?.matrix || {};
      const permissions =
        form.roleKey === 'school_admin'
          ? ['*', ...flattenPermissionMatrix(matrix)]
          : flattenPermissionMatrix(matrix);
      const mgrMember = members.find((m) => m.id === form.managerId);

      const payload = {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        employeeCode: form.employeeCode.trim() || `EMP-${Date.now().toString().slice(-4)}`,
        roleKey: form.roleKey,
        roleName: roleDef?.name || form.roleKey,
        departmentId: deptIds[0] || null,
        departmentName: deptNames.length ? deptNames.join(', ') : 'General',
        departmentIds: deptIds,
        departmentNames: deptNames,
        assignedClassIds,
        assignedClassNames,
        managerId: mgrMember?.id || null,
        managerName: mgrMember?.payload?.name || null,
        designation: form.designation.trim() || roleDef?.name || 'Staff',
        subjects: form.subjects.trim(),
        basicSalary: Number(form.basicSalary) || 0,
        allowances: Number(form.allowances) || 0,
        isTeacher: form.roleKey === 'teacher',
        canCreateSubordinates: false,
        attachments: form.attachments,
        custom: form.custom,
      };

      if (editing) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'staff',
          docId: editing.id,
          fullPayload: { ...editing.payload, ...payload },
          userEmail: payload.email,
          authUser,
          auditAction: 'STAFF_UPDATED',
          actorName: session.name,
        });
        const linkedMember = members.find((m) => m.id === editing.payload?.memberId || m.userEmail === payload.email);
        if (linkedMember) {
          await updateSchoolRecord({
            schoolId: session.schoolId,
            subcollection: 'members',
            docId: linkedMember.id,
            payloadPatch: {
              name: payload.name,
              phone: payload.phone,
              roleKey: payload.roleKey,
              roleName: payload.roleName,
              departmentId: payload.departmentId,
              departmentName: payload.departmentName,
              departmentIds: payload.departmentIds,
              departmentNames: payload.departmentNames,
              assignedClassIds: payload.assignedClassIds,
              assignedClassNames: payload.assignedClassNames,
              managerId: payload.managerId,
              managerName: payload.managerName,
              canCreateSubordinates: false,
              permissions,
              permissionMatrix: matrix,
            },
            authUser,
          });
        }
        notify(`Staff "${payload.name}" updated.`);
      } else {
        if (form.password.length < 6) {
          setFormError('Portal password must be at least 6 characters.');
          notify('Password must be at least 6 characters for new staff account.', 'error');
          setBusy(false);
          return;
        }
        const member = await provisionSchoolMember({
          schoolId: session.schoolId,
          authUser,
          name: payload.name,
          email: payload.email,
          phone: payload.phone,
          password: form.password,
          roleKey: payload.roleKey,
          roleName: payload.roleName,
          departmentId: payload.departmentId,
          departmentName: payload.departmentName,
          departmentIds: payload.departmentIds,
          departmentNames: payload.departmentNames,
          assignedClassIds: payload.assignedClassIds,
          assignedClassNames: payload.assignedClassNames,
          managerId: payload.managerId,
          managerName: payload.managerName,
          canCreateSubordinates: false,
          permissions,
          permissionMatrix: matrix,
          actorName: session.name,
        });
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'staff',
          recordType: 'staff',
          userEmail: payload.email,
          payload: { ...payload, memberId: member.id },
          authUser,
          auditAction: 'STAFF_CREATED',
          actorName: session.name,
        });
        notify(`Staff "${payload.name}" & portal credentials created.`);
      }
      setFormOpen(false);
      await load();
    } catch (err: any) {
      const msg = extractErrorMsg(err, 'Unable to save staff account.');
      setFormError(msg);
      notify(msg, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(st: SchoolEntityDoc<any>) {
    const nextStatus = st.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const nextActive = nextStatus === 'ACTIVE';
    setBusy(true);
    try {
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'staff',
        docId: st.id,
        status: nextStatus,
        authUser,
        auditAction: nextActive ? 'STAFF_ACTIVATED' : 'STAFF_DEACTIVATED',
        actorName: session.name,
      });
      const linkedMember = members.find((m) => m.id === st.payload?.memberId || m.userEmail === st.payload?.email);
      if (linkedMember) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'members',
          docId: linkedMember.id,
          status: nextStatus,
          payloadPatch: { active: nextActive },
          authUser,
        });
      }
      await load();
      notify(`Staff member marked ${nextStatus.toLowerCase()}.`);
    } catch (err: any) {
      notify(extractErrorMsg(err, 'Unable to update staff status.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteStaff() {
    if (!delStaff) return;
    setBusy(true);
    try {
      await deleteSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'staff',
        docId: delStaff.id,
        authUser,
      });
      const linkedMember = members.find((m) => m.id === delStaff.payload?.memberId || m.userEmail === delStaff.payload?.email);
      if (linkedMember) {
        await deleteSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'members',
          docId: linkedMember.id,
          authUser,
        }).catch(() => undefined);
      }
      setDelStaff(null);
      await load();
      notify(`Staff member "${delStaff.payload?.name}" removed.`);
    } catch (err: any) {
      notify(extractErrorMsg(err, 'Unable to delete staff member.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function submitResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    if (newPassword.length < 6) {
      notify('Password must be at least 6 characters.', 'error');
      return;
    }
    setBusy(true);
    try {
      await resetMemberCredentials({
        schoolId: session.schoolId,
        authUser,
        memberId: resetTarget.payload?.memberId || resetTarget.id,
        memberEmail: resetTarget.payload?.email,
        newPassword,
        actorName: session.name,
      });
      setResetTarget(null);
      setNewPassword('');
      notify('Staff portal password updated.');
    } catch (err: any) {
      notify(extractErrorMsg(err, 'Unable to update staff password.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function submitSalaryIncrement(e: React.FormEvent) {
    e.preventDefault();
    if (!salaryTarget) return;
    const nextBasic = Number(newSalary);
    if (!Number.isFinite(nextBasic) || nextBasic < 0) {
      notify('Enter a valid non-negative basic salary.', 'error');
      return;
    }
    setBusy(true);
    try {
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'staff',
        docId: salaryTarget.id,
        payloadPatch: { basicSalary: nextBasic },
        authUser,
        auditAction: 'SALARY_UPDATED',
        actorName: session.name,
      });
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'salary_history',
        recordType: 'salary_history',
        userEmail: salaryTarget.payload?.email || null,
        payload: {
          staffId: salaryTarget.id,
          staffName: salaryTarget.payload?.name,
          previousBasic: salaryTarget.payload?.basicSalary || 0,
          newBasic: nextBasic,
          reason: salaryReason || 'Annual revision',
          effectiveDate: new Date().toISOString().slice(0, 10),
        },
        authUser,
      });
      setSalaryTarget(null);
      setNewSalary('');
      setSalaryReason('');
      await load();
      notify('Salary revised and history logged.');
    } catch (err: any) {
      notify(extractErrorMsg(err, 'Unable to save salary revision.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="erp-glass rounded-2xl p-4 sm:p-5">
      <DataTable
        data={filteredStaff}
        rowKey={(r) => r.id}
        searchPlaceholder="Search staff name, email, code, department…"
        actions={
          <>
            <div className="inline-flex rounded-xl border border-[#24497d] bg-[#081530] p-0.5 text-xs">
              {(['all', 'teachers', 'non_teaching'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setStaffFilter(k)}
                  className={`px-2.5 py-1 rounded-lg font-medium transition ${
                    staffFilter === k ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {k === 'all' ? 'All Staff' : k === 'teachers' ? 'Teachers' : 'Non-Teaching'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setFormError('');
                setShowPass(false);
                setForm(emptyForm);
                setFormOpen(true);
              }}
              className="erp-btn-primary text-xs"
            >
              <Plus className="w-4 h-4" /> Add Staff / Teacher
            </button>
          </>
        }
        columns={[
          {
            key: 'name',
            header: 'Staff Member',
            sortValue: (r) => r.payload?.name || '',
            render: (r) => {
              const atts: AttachmentItem[] = Array.isArray(r.payload?.attachments) ? r.payload.attachments : [];
              const photo = atts.find((a) => a.category === 'Passport Photo' || a.mimeType?.startsWith('image/'));
              return (
                <div className="flex items-center gap-2.5">
                  {photo ? (
                    <img src={photo.dataUrl} alt={r.payload?.name} className="w-8 h-8 rounded-full object-cover border border-cyan-400/40 shrink-0" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-[#102652] border border-[#284e84] flex items-center justify-center text-[10px] font-bold text-cyan-300 shrink-0">
                      {String(r.payload?.name || 'S').slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <b className="text-white">{r.payload?.name}</b>
                    <p className="text-[11px] text-slate-400">
                      {r.payload?.email} · {r.payload?.employeeCode}
                      {atts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setGalleryTarget({ title: `${r.payload?.name} — Credentials & Docs`, items: atts })}
                          className="ml-2 text-cyan-300 underline"
                        >
                          {atts.length} doc(s)
                        </button>
                      )}
                    </p>
                  </div>
                </div>
              );
            },
          },
          {
            key: 'role',
            header: 'Role, Depts & Classes',
            render: (r) => (
              <div>
                <span className="text-cyan-300 font-medium">{r.payload?.roleName || r.payload?.roleKey}</span>
                <p className="text-[11px] text-slate-400">
                  {Array.isArray(r.payload?.departmentNames) && r.payload.departmentNames.length
                    ? r.payload.departmentNames.join(', ')
                    : r.payload?.departmentName || 'General'}
                </p>
                {Array.isArray(r.payload?.assignedClassNames) && r.payload.assignedClassNames.length > 0 && (
                  <p className="text-[10px] text-indigo-300">Classes: {r.payload.assignedClassNames.join(', ')}</p>
                )}
              </div>
            ),
          },
          {
            key: 'salary',
            header: 'Monthly Pay',
            render: (r) => (
              <span className="tabular-nums">
                {formatMoney((Number(r.payload?.basicSalary || 0)) + Number(r.payload?.allowances || 0))}
              </span>
            ),
          },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status || 'ACTIVE'} /> },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) => (
              <div className="flex flex-wrap gap-1.5 justify-end md:justify-start">
                <button type="button" onClick={() => openEdit(r)} className="p-1.5 rounded-lg border border-[#2a528a] text-sky-300" title="Edit staff">
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSalaryTarget(r);
                    setNewSalary(String(r.payload?.basicSalary || 0));
                  }}
                  className="p-1.5 rounded-lg border border-[#2a528a] text-emerald-300"
                  title="Update salary"
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setResetTarget(r)}
                  className="p-1.5 rounded-lg border border-[#2a528a] text-amber-300"
                  title="Reset credentials"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => toggleActive(r)}
                  className="p-1.5 rounded-lg border border-[#2a528a] text-violet-300"
                  title={r.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                >
                  {r.status === 'ACTIVE' ? <UserMinus className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setDelStaff(r)}
                  className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                  title="Delete staff"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ),
          },
        ]}
      />

      <Modal open={formOpen} title={editing ? `Edit Staff — ${editing.payload?.name}` : 'Create Staff Account'} subtitle="Staff Directory & Portal Access" onClose={() => setFormOpen(false)}>
        <form onSubmit={saveStaff} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {formError && (
            <div className="col-span-full rounded-xl border border-rose-500/45 bg-rose-950/70 px-3.5 py-2.5 text-xs text-rose-200">
              {formError}
            </div>
          )}
          <label className="text-xs text-slate-300 space-y-1">
            <span>Full Name *</span>
            <input className="erp-input" required placeholder="e.g. Priya Sharma" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label className="text-xs text-slate-300 space-y-1">
            <span>Work Email *</span>
            <input type="email" className="erp-input" required disabled={Boolean(editing)} placeholder="priya@school.edu" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </label>
          <label className="text-xs text-slate-300 space-y-1">
            <span>Phone</span>
            <input className="erp-input" placeholder="+91 9876543210" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </label>
          <label className="text-xs text-slate-300 space-y-1">
            <span>Employee Code</span>
            <input className="erp-input" placeholder="Auto-generated if blank" value={form.employeeCode} onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} />
          </label>
          <label className="text-xs text-slate-300 space-y-1">
            <span>Role *</span>
            <select className="erp-input" value={form.roleKey} onChange={(e) => setForm({ ...form, roleKey: e.target.value })}>
              {roleChoices.map((r) => (
                <option key={r.key} value={r.key}>{r.name}</option>
              ))}
            </select>
          </label>
          <label className="text-xs text-slate-300 space-y-1">
            <span>Reporting Manager</span>
            <select className="erp-input" value={form.managerId} onChange={(e) => setForm({ ...form, managerId: e.target.value })}>
              <option value="">Top Level / No Manager</option>
              {members
                .filter((m) => m.payload?.active && m.id !== editing?.payload?.memberId && m.payload?.roleKey !== 'parent')
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.payload?.name} ({m.payload?.roleName || m.payload?.roleKey})
                  </option>
                ))}
            </select>
          </label>
          <div className="col-span-full text-xs text-slate-300 space-y-1.5">
            <span>Assigned Departments (one staff can oversee multiple departments)</span>
            <div className="flex flex-wrap gap-2 rounded-xl border border-[#24497d] bg-[#07132c] p-2.5">
              {departments.length === 0 ? (
                <span className="text-slate-400">No departments created yet (defaults to General).</span>
              ) : (
                departments.map((d) => {
                  const checked = form.departmentIds.includes(d.id);
                  return (
                    <label
                      key={d.id}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition ${
                        checked ? 'border-cyan-400 bg-cyan-500/15 text-white' : 'border-[#23487d] bg-[#0b1b3c] text-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setForm((prev) => ({
                            ...prev,
                            departmentIds: checked
                              ? prev.departmentIds.filter((id) => id !== d.id)
                              : [...prev.departmentIds, d.id],
                          }))
                        }
                        className="w-3.5 h-3.5 accent-cyan-400"
                      />
                      {d.payload?.name}
                    </label>
                  );
                })
              )}
            </div>
          </div>
          {(form.roleKey === 'teacher' || classes.length > 0) && (
            <div className="col-span-full text-xs text-slate-300 space-y-1.5">
              <span>Assigned Classes &amp; Sections (Teachers only see students from checked classes + substitute cover)</span>
              <div className="flex flex-wrap gap-2 rounded-xl border border-[#24497d] bg-[#07132c] p-2.5">
                {classes.length === 0 ? (
                  <span className="text-slate-400">Create Classes &amp; Sections in Academics first.</span>
                ) : (
                  classes.map((c) => {
                    const checked = form.assignedClassIds.includes(c.id);
                    const clsLabel = `${c.payload?.name} ${c.payload?.section || ''}`.trim();
                    return (
                      <label
                        key={c.id}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition ${
                          checked ? 'border-indigo-400 bg-indigo-500/20 text-white' : 'border-[#23487d] bg-[#0b1b3c] text-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setForm((prev) => ({
                              ...prev,
                              assignedClassIds: checked
                                ? prev.assignedClassIds.filter((id) => id !== c.id)
                                : [...prev.assignedClassIds, c.id],
                            }))
                          }
                          className="w-3.5 h-3.5 accent-indigo-400"
                        />
                        {clsLabel}
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          )}
          <label className="text-xs text-slate-300 space-y-1">
            <span>Designation / Job Title</span>
            <input className="erp-input" placeholder="e.g. Senior PGT Mathematics" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
          </label>
          <label className="text-xs text-slate-300 space-y-1">
            <span>Subjects Taught</span>
            <input className="erp-input" placeholder="e.g. Mathematics, Physics" value={form.subjects} onChange={(e) => setForm({ ...form, subjects: e.target.value })} />
          </label>
          <label className="text-xs text-slate-300 space-y-1">
            <span>Basic Salary (₹)</span>
            <input type="number" className="erp-input" value={form.basicSalary} onChange={(e) => setForm({ ...form, basicSalary: e.target.value })} />
          </label>
          <label className="text-xs text-slate-300 space-y-1">
            <span>Allowances (₹)</span>
            <input type="number" className="erp-input" value={form.allowances} onChange={(e) => setForm({ ...form, allowances: e.target.value })} />
          </label>
          {!editing && (
            <div className="text-xs text-slate-300 space-y-1 sm:col-span-2">
              <div className="flex items-center justify-between">
                <span>Portal Password *</span>
                <button type="button" onClick={generateStrongPass} className="text-[11px] text-cyan-300 hover:text-cyan-200 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> Auto-generate
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  minLength={6}
                  required
                  placeholder="Min 6 characters"
                  className="erp-input pr-10"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  aria-label="Toggle password visibility"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}
          <MultiAttachmentInput
            attachments={form.attachments}
            onChange={(attachments) => setForm({ ...form, attachments })}
            presetCategories={['Passport Photo', 'Degree Certificate', 'Experience Letter', 'ID Proof', 'Appointment Letter']}
            title="Staff Photos, Degrees & Experience Letters"
          />
          <CustomFieldInputs fields={customFields} entityType="staff" values={form.custom} onChange={(custom) => setForm({ ...form, custom })} />
          <div className="col-span-full flex items-center justify-between gap-2 pt-3 border-t border-[#1e3d70]">
            <span className="text-xs text-slate-400">
              Gross Monthly Pay: <b className="text-emerald-300 tabular-nums">{formatMoney((Number(form.basicSalary) || 0) + (Number(form.allowances) || 0))}</b>
            </span>
            <div className="flex gap-2">
              <button type="button" onClick={() => setFormOpen(false)} className="erp-btn-secondary">Cancel</button>
              <button type="submit" disabled={busy} className="erp-btn-primary">{busy ? 'Saving…' : editing ? 'Update Staff' : 'Create Staff Account'}</button>
            </div>
          </div>
        </form>
      </Modal>

      <AttachmentGalleryModal
        open={Boolean(galleryTarget)}
        title={galleryTarget?.title || 'Staff Documents'}
        attachments={galleryTarget?.items || []}
        onClose={() => setGalleryTarget(null)}
      />

      <Modal open={Boolean(resetTarget)} title={`Reset Password — ${resetTarget?.payload?.name}`} onClose={() => setResetTarget(null)} maxWidth="max-w-md">
        <form onSubmit={submitResetPassword} className="space-y-4">
          <input type="password" minLength={6} required className="erp-input" placeholder="Enter new password (min 6 chars)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setResetTarget(null)} className="erp-btn-secondary">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary">Update Password</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(salaryTarget)} title={`Salary Revision — ${salaryTarget?.payload?.name}`} onClose={() => setSalaryTarget(null)} maxWidth="max-w-md">
        <form onSubmit={submitSalaryIncrement} className="space-y-3">
          <label className="block text-xs text-slate-300 space-y-1">
            <span>New Basic Salary (₹)</span>
            <input type="number" required className="erp-input" value={newSalary} onChange={(e) => setNewSalary(e.target.value)} />
          </label>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Reason / Note</span>
            <input className="erp-input" value={salaryReason} onChange={(e) => setSalaryReason(e.target.value)} placeholder="e.g. Annual Increment 2026" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSalaryTarget(null)} className="erp-btn-secondary">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary">Save Revision</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(delStaff)}
        title="Delete Staff Member?"
        message={`Remove "${delStaff?.payload?.name}" and revoke their portal login access?`}
        confirmLabel="Delete Staff"
        danger
        busy={busy}
        onConfirm={confirmDeleteStaff}
        onCancel={() => setDelStaff(null)}
      />
    </div>
  );
}

export function RolesMatrixView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [roles, setRoles] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [members, setMembers] = useState<Array<SchoolEntityDoc<SchoolMember>>>([]);
  const [selectedRole, setSelectedRole] = useState<SchoolEntityDoc<any> | null>(null);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [matrix, setMatrix] = useState<ModulePermissionMap>({});
  const [busy, setBusy] = useState(false);
  const [delRole, setDelRole] = useState<SchoolEntityDoc<any> | null>(null);

  // Dedicated Create Role Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [newRoleMatrix, setNewRoleMatrix] = useState<ModulePermissionMap>({});
  const [createError, setCreateError] = useState('');

  function extractErrorMsg(err: any, fallback: string): string {
    const raw = err?.message || fallback;
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.error) return `${parsed.error}${parsed.path ? ` (${parsed.path})` : ''}`;
    } catch {
      // plain string
    }
    return raw;
  }

  async function load(preserveId?: string) {
    try {
      const [rList, mList] = await Promise.all([
        listSchoolSubcollection(session.schoolId, 'custom_roles', authUser),
        listSchoolSubcollection<SchoolMember>(session.schoolId, 'members', authUser),
      ]);
      setRoles(rList);
      setMembers(mList);
      const target =
        (preserveId && rList.find((r) => r.id === preserveId)) ||
        (selectedRole && rList.find((r) => r.id === selectedRole.id)) ||
        rList[0] ||
        null;
      if (target) {
        selectRole(target);
      }
    } catch (err: any) {
      notify(extractErrorMsg(err, 'Failed to load school roles.'), 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  function selectRole(roleDoc: SchoolEntityDoc<any>) {
    setSelectedRole(roleDoc);
    setRoleName(roleDoc.payload?.name || '');
    setRoleDesc(roleDoc.payload?.description || '');
    setMatrix(JSON.parse(JSON.stringify(roleDoc.payload?.matrix || {})));
  }

  function openCreateRoleModal() {
    setCreateError('');
    setNewRoleName('');
    setNewRoleDesc('');
    setNewRoleMatrix({
      dashboard: { view: true },
    });
    setCreateOpen(true);
  }

  function applyTemplateToNew(tplKey: string) {
    if (!tplKey) {
      setNewRoleMatrix({});
      return;
    }
    const tpl = DEFAULT_ROLE_TEMPLATES.find((t) => t.key === tplKey);
    if (tpl) {
      setNewRoleMatrix(JSON.parse(JSON.stringify(tpl.matrix)));
    }
  }

  function togglePerm(
    setter: React.Dispatch<React.SetStateAction<ModulePermissionMap>>,
    modKey: string,
    action: PermissionAction,
  ) {
    setter((prev) => ({
      ...prev,
      [modKey]: {
        ...(prev[modKey] || {}),
        [action]: !prev[modKey]?.[action],
      },
    }));
  }

  function toggleModuleAll(
    setter: React.Dispatch<React.SetStateAction<ModulePermissionMap>>,
    modKey: string,
    actions: PermissionAction[],
  ) {
    setter((prev) => {
      const currentMod = prev[modKey] || {};
      const allChecked = actions.every((a) => Boolean(currentMod[a]));
      const nextMod: Partial<Record<PermissionAction, boolean>> = {};
      for (const a of actions) nextMod[a] = !allChecked;
      return { ...prev, [modKey]: nextMod };
    });
  }

  function bulkSetMatrix(
    setter: React.Dispatch<React.SetStateAction<ModulePermissionMap>>,
    mode: 'all' | 'view_only' | 'clear',
  ) {
    if (mode === 'clear') {
      setter({});
      return;
    }
    const next: ModulePermissionMap = {};
    for (const mod of ERP_MODULES) {
      next[mod.key] = {};
      for (const act of mod.actions) {
        next[mod.key][act] = mode === 'all' ? true : act === 'view';
      }
    }
    setter(next);
  }

  async function handleCreateRole(e: React.FormEvent) {
    e.preventDefault();
    setCreateError('');
    const trimmedName = newRoleName.trim();
    if (!trimmedName) {
      setCreateError('Please enter a Role Name.');
      return;
    }
    setBusy(true);
    try {
      const baseKey =
        trimmedName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '') || `role_${Date.now().toString(36)}`;
      const existingKeys = new Set(roles.map((r) => String(r.payload?.key || '').toLowerCase()));
      const roleKey = existingKeys.has(baseKey) ? `${baseKey}_${Date.now().toString(36).slice(-3)}` : baseKey;
      const permissions = flattenPermissionMatrix(newRoleMatrix);

      const created = await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'custom_roles',
        recordType: 'custom_role',
        customId: `role_${roleKey}`.replace(/[^a-zA-Z0-9_-]/g, '_'),
        payload: {
          key: roleKey,
          name: trimmedName,
          description: newRoleDesc.trim() || 'Custom role permission profile',
          isSystem: false,
          matrix: newRoleMatrix,
          permissions,
        },
        authUser,
        auditAction: 'CUSTOM_ROLE_CREATED',
        actorName: session.name,
      });

      setCreateOpen(false);
      await load(created.id);
      notify(`Custom role "${trimmedName}" created with ${permissions.length} permission(s).`);
    } catch (err: any) {
      const msg = extractErrorMsg(err, 'Unable to create custom role.');
      setCreateError(msg);
      notify(msg, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function saveSelectedRole(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRole || !roleName.trim()) return;
    setBusy(true);
    try {
      const permissions = flattenPermissionMatrix(matrix);
      const roleKey = selectedRole.payload?.key || roleName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');

      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'custom_roles',
        docId: selectedRole.id,
        payloadPatch: {
          name: roleName.trim(),
          description: roleDesc.trim(),
          matrix,
          permissions,
        },
        authUser,
        auditAction: 'CUSTOM_ROLE_UPDATED',
        actorName: session.name,
      });

      for (const mem of members.filter((m) => m.payload?.roleKey === roleKey)) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'members',
          docId: mem.id,
          payloadPatch: {
            roleName: roleName.trim(),
            permissionMatrix: matrix,
            permissions: roleKey === 'school_admin' ? ['*', ...permissions] : permissions,
          },
          authUser,
        });
      }
      await load(selectedRole.id);
      notify(`Role "${roleName}" saved & synced to assigned staff.`);
    } catch (err: any) {
      notify(extractErrorMsg(err, 'Unable to update role permissions.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteRole() {
    if (!delRole) return;
    setBusy(true);
    try {
      await deleteSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'custom_roles',
        docId: delRole.id,
        authUser,
      });
      setDelRole(null);
      setSelectedRole(null);
      await load();
      notify('Custom role deleted.');
    } catch (err: any) {
      notify(extractErrorMsg(err, 'Unable to delete role.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="erp-glass rounded-2xl p-4 lg:col-span-4 space-y-3 h-fit">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-cyan-400" /> School Roles ({roles.length})
          </h3>
          <button type="button" onClick={openCreateRoleModal} className="erp-btn-primary text-xs !py-1.5 !px-3">
            <Plus className="w-3.5 h-3.5" /> New Role
          </button>
        </div>
        <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
          {roles.map((r) => {
            const active = selectedRole?.id === r.id;
            const userCount = members.filter((m) => m.payload?.roleKey === r.payload?.key).length;
            const permCount = (r.payload?.permissions || []).length;
            return (
              <div
                key={r.id}
                onClick={() => selectRole(r)}
                className={`cursor-pointer rounded-xl border p-3 transition-all ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/15 shadow-[0_0_18px_rgba(34,211,238,0.16)]'
                    : 'border-[#1f3e70] bg-[#081530]/80 hover:border-sky-400/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <b className="text-sm text-white">{r.payload?.name}</b>
                  <span className="text-[11px] text-cyan-300 tabular-nums">{userCount} users</span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">{r.payload?.description || 'Custom permission profile'}</p>
                <div className="flex items-center justify-between mt-1.5 text-[10px] text-slate-400">
                  <span className="font-mono">{r.payload?.key}</span>
                  <span>{permCount} permissions</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <form onSubmit={saveSelectedRole} className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#1e3d70]">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">Permission Matrix</p>
            <h3 className="text-base font-bold text-white">{roleName || 'Select a role'}</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => bulkSetMatrix(setMatrix, 'view_only')} className="erp-btn-secondary text-[11px] !py-1.5 !px-2.5">
              View All
            </button>
            <button type="button" onClick={() => bulkSetMatrix(setMatrix, 'all')} className="erp-btn-secondary text-[11px] !py-1.5 !px-2.5">
              <CheckSquare className="w-3.5 h-3.5" /> Grant All
            </button>
            <button type="button" onClick={() => bulkSetMatrix(setMatrix, 'clear')} className="erp-btn-secondary text-[11px] !py-1.5 !px-2.5">
              Clear
            </button>
            {selectedRole && !selectedRole.payload?.isSystem && (
              <button
                type="button"
                onClick={() => setDelRole(selectedRole)}
                className="px-3 py-1.5 rounded-xl border border-rose-500/40 text-rose-300 text-xs hover:bg-rose-500/20"
              >
                <Trash2 className="w-3.5 h-3.5 inline mr-1" /> Delete
              </button>
            )}
            <button type="submit" disabled={busy || !selectedRole} className="erp-btn-primary text-xs">
              <Check className="w-4 h-4" /> {busy ? 'Saving…' : 'Save Matrix'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-xs text-slate-300 space-y-1">
            <span>Role Name *</span>
            <input className="erp-input" required value={roleName} onChange={(e) => setRoleName(e.target.value)} />
          </label>
          <label className="text-xs text-slate-300 space-y-1">
            <span>Description</span>
            <input className="erp-input" placeholder="Role scope & responsibilities" value={roleDesc} onChange={(e) => setRoleDesc(e.target.value)} />
          </label>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#1f3e70]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#0c2047] text-slate-300 border-b border-[#1f3e70]">
                <th className="px-3 py-2.5">Module</th>
                <th className="px-2 py-2.5 text-center">All</th>
                {(['view', 'create', 'edit', 'delete', 'approve', 'export'] as PermissionAction[]).map((act) => (
                  <th key={act} className="px-2 py-2.5 text-center capitalize">{act}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#173059] bg-[#07132b]/70">
              {ERP_MODULES.map((mod) => {
                const rowAllChecked = mod.actions.every((a) => Boolean(matrix[mod.key]?.[a]));
                return (
                  <tr key={mod.key} className="hover:bg-[#0e2349]/60">
                    <td className="px-3 py-2.5">
                      <b className="text-slate-100">{mod.label}</b>
                      <span className="block text-[10px] text-slate-400">{mod.category}</span>
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={rowAllChecked}
                        onChange={() => toggleModuleAll(setMatrix, mod.key, mod.actions)}
                        className="w-4 h-4 accent-violet-400 cursor-pointer"
                        aria-label={`Toggle all ${mod.label}`}
                      />
                    </td>
                    {(['view', 'create', 'edit', 'delete', 'approve', 'export'] as PermissionAction[]).map((act) => (
                      <td key={act} className="px-2 py-2.5 text-center">
                        {mod.actions.includes(act) ? (
                          <input
                            type="checkbox"
                            checked={Boolean(matrix[mod.key]?.[act])}
                            onChange={() => togglePerm(setMatrix, mod.key, act)}
                            className="w-4 h-4 accent-cyan-400 cursor-pointer"
                            aria-label={`${mod.label} ${act}`}
                          />
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </form>

      {/* Dedicated Create Custom Role Modal */}
      <Modal
        open={createOpen}
        title="Create Custom Role"
        subtitle="Unlimited Role & Permission Builder"
        onClose={() => setCreateOpen(false)}
        maxWidth="max-w-4xl"
      >
        <form onSubmit={handleCreateRole} className="space-y-4">
          {createError && (
            <div className="rounded-xl border border-rose-500/45 bg-rose-950/70 px-3.5 py-2.5 text-xs text-rose-200">
              {createError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="text-xs text-slate-300 space-y-1">
              <span>Role Name *</span>
              <input
                className="erp-input"
                required
                placeholder="e.g. Exam Controller, Bus Incharge"
                value={newRoleName}
                onChange={(e) => setNewRoleName(e.target.value)}
              />
            </label>
            <label className="text-xs text-slate-300 space-y-1">
              <span>Clone Template (Optional)</span>
              <select
                className="erp-input"
                defaultValue=""
                onChange={(e) => applyTemplateToNew(e.target.value)}
              >
                <option value="">Start Minimal (Dashboard View)</option>
                {DEFAULT_ROLE_TEMPLATES.filter((t) => t.key !== 'parent').map((t) => (
                  <option key={t.key} value={t.key}>{t.name}</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-slate-300 space-y-1">
              <span>Description</span>
              <input
                className="erp-input"
                placeholder="Responsibilities & scope"
                value={newRoleDesc}
                onChange={(e) => setNewRoleDesc(e.target.value)}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-cyan-300 font-semibold">
              {flattenPermissionMatrix(newRoleMatrix).length} permissions selected
            </span>
            <div className="flex gap-2">
              <button type="button" onClick={() => bulkSetMatrix(setNewRoleMatrix, 'view_only')} className="erp-btn-secondary text-[11px] !py-1 !px-2.5">
                View All
              </button>
              <button type="button" onClick={() => bulkSetMatrix(setNewRoleMatrix, 'all')} className="erp-btn-secondary text-[11px] !py-1 !px-2.5">
                Select All
              </button>
              <button type="button" onClick={() => bulkSetMatrix(setNewRoleMatrix, 'clear')} className="erp-btn-secondary text-[11px] !py-1 !px-2.5">
                Clear All
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#1f3e70] max-h-[42vh] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#0c2047] text-slate-300 border-b border-[#1f3e70]">
                  <th className="px-3 py-2.5">Module</th>
                  <th className="px-2 py-2.5 text-center">All</th>
                  {(['view', 'create', 'edit', 'delete', 'approve', 'export'] as PermissionAction[]).map((act) => (
                    <th key={act} className="px-2 py-2.5 text-center capitalize">{act}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#173059] bg-[#07132b]/85">
                {ERP_MODULES.map((mod) => {
                  const rowAllChecked = mod.actions.every((a) => Boolean(newRoleMatrix[mod.key]?.[a]));
                  return (
                    <tr key={mod.key} className="hover:bg-[#0e2349]/60">
                      <td className="px-3 py-2">
                        <b className="text-slate-100">{mod.label}</b>
                        <span className="block text-[10px] text-slate-400">{mod.category}</span>
                      </td>
                      <td className="px-2 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={rowAllChecked}
                          onChange={() => toggleModuleAll(setNewRoleMatrix, mod.key, mod.actions)}
                          className="w-4 h-4 accent-violet-400 cursor-pointer"
                        />
                      </td>
                      {(['view', 'create', 'edit', 'delete', 'approve', 'export'] as PermissionAction[]).map((act) => (
                        <td key={act} className="px-2 py-2 text-center">
                          {mod.actions.includes(act) ? (
                            <input
                              type="checkbox"
                              checked={Boolean(newRoleMatrix[mod.key]?.[act])}
                              onChange={() => togglePerm(setNewRoleMatrix, mod.key, act)}
                              className="w-4 h-4 accent-cyan-400 cursor-pointer"
                            />
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#1e3d70]">
            <button type="button" onClick={() => setCreateOpen(false)} className="erp-btn-secondary">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary">
              <Plus className="w-4 h-4" /> {busy ? 'Creating…' : 'Create Role'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(delRole)}
        title="Delete Custom Role?"
        message={`Delete role "${delRole?.payload?.name}"? Staff currently assigned to it should be reassigned to another role.`}
        confirmLabel="Delete Role"
        danger
        busy={busy}
        onConfirm={confirmDeleteRole}
        onCancel={() => setDelRole(null)}
      />
    </div>
  );
}

export function DepartmentsView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [departments, setDepartments] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [staff, setStaff] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [editing, setEditing] = useState<SchoolEntityDoc<any> | null>(null);
  const [delDept, setDelDept] = useState<SchoolEntityDoc<any> | null>(null);
  const [form, setForm] = useState({ name: '', code: '', budget: '50000', headStaffId: '' });
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [dep, sf] = await Promise.all([
        listSchoolSubcollection(session.schoolId, 'departments', authUser),
        listSchoolSubcollection(session.schoolId, 'staff', authUser),
      ]);
      setDepartments(dep);
      setStaff(sf.filter((s) => s.status === 'ACTIVE'));
    } catch (err: any) {
      notify(err?.message || 'Failed to load departments.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;
    if ((Number(form.budget) || 0) < 0) {
      notify('Annual budget cannot be negative.', 'error');
      return;
    }
    setBusy(true);
    try {
      const head = staff.find((s) => s.id === form.headStaffId);
      const payload = {
        name: form.name.trim(),
        code: form.code.trim() || form.name.trim().slice(0, 4).toUpperCase(),
        budget: Number(form.budget) || 0,
        headStaffId: form.headStaffId,
        headName: head?.payload?.name || 'Unassigned',
      };
      if (editing) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'departments',
          docId: editing.id,
          fullPayload: payload,
          authUser,
          auditAction: 'DEPARTMENT_UPDATED',
          actorName: session.name,
        });
        notify('Department updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'departments',
          recordType: 'department',
          payload,
          authUser,
          auditAction: 'DEPARTMENT_CREATED',
          actorName: session.name,
        });
        notify('Department added.');
      }
      setEditing(null);
      setForm({ name: '', code: '', budget: '50000', headStaffId: '' });
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save department.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteDept() {
    if (!delDept) return;
    setBusy(true);
    try {
      await deleteSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'departments',
        docId: delDept.id,
        authUser,
      });
      setDelDept(null);
      await load();
      notify('Department deleted.');
    } catch (err: any) {
      notify(err?.message || 'Unable to delete department.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <form onSubmit={save} className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-4 space-y-3 h-fit">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Building2 className="w-4 h-4 text-cyan-400" /> {editing ? 'Edit Department' : 'Add Department'}
        </h3>
        <input className="erp-input" required placeholder="Department Name (e.g. Science, Transport)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input className="erp-input" placeholder="Code (e.g. SCI)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
        <input type="number" min={0} className="erp-input" placeholder="Annual Budget (₹)" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
        <select className="erp-input" value={form.headStaffId} onChange={(e) => setForm({ ...form, headStaffId: e.target.value })}>
          <option value="">Department Head (Optional)</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>{s.payload?.name}</option>
          ))}
        </select>
        <div className="flex gap-2">
          {editing && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setForm({ name: '', code: '', budget: '50000', headStaffId: '' });
              }}
              className="erp-btn-secondary flex-1"
            >
              Cancel
            </button>
          )}
          <button type="submit" disabled={busy} className="erp-btn-primary flex-1">
            {busy ? 'Saving…' : editing ? 'Update Department' : 'Create Department'}
          </button>
        </div>
      </form>
      <div className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-8">
        <DataTable
          data={departments}
          rowKey={(r) => r.id}
          columns={[
            { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-cyan-300">{r.payload?.code}</span> },
            { key: 'name', header: 'Department', render: (r) => <b>{r.payload?.name}</b> },
            { key: 'head', header: 'Head', render: (r) => r.payload?.headName || '—' },
            { key: 'budget', header: 'Budget', render: (r) => <span className="tabular-nums">{formatMoney(r.payload?.budget)}</span> },
            {
              key: 'staff',
              header: 'Members',
              render: (r) =>
                staff.filter(
                  (s) => s.payload?.departmentId === r.id || (Array.isArray(s.payload?.departmentIds) && s.payload.departmentIds.includes(r.id)),
                ).length,
            },
            {
              key: 'act',
              header: 'Actions',
              render: (r) => (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(r);
                      setForm({
                        name: r.payload?.name || '',
                        code: r.payload?.code || '',
                        budget: String(r.payload?.budget ?? 50000),
                        headStaffId: r.payload?.headStaffId || '',
                      });
                    }}
                    className="p-1.5 rounded-lg border border-[#2a528a] text-sky-300"
                    title="Edit Department"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDelDept(r)}
                    className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                    title="Delete Department"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ),
            },
          ]}
        />
      </div>

      <ConfirmDialog
        open={Boolean(delDept)}
        title="Delete Department?"
        message={`Delete department "${delDept?.payload?.name}"? Existing staff assignments will remain intact.`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={confirmDeleteDept}
        onCancel={() => setDelDept(null)}
      />
    </div>
  );
}

export function LeaveHrView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<'leaves' | 'checkin' | 'substitutes' | 'overtime'>('leaves');
  const [leaves, setLeaves] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [overtime, setOvertime] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [staff, setStaff] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [classes, setClasses] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [staffAtt, setStaffAtt] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [substitutions, setSubstitutions] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [checkinModal, setCheckinModal] = useState<SchoolEntityDoc<any> | null>(null);
  const [attForm, setAttForm] = useState({ status: 'present', checkInTime: '08:30', checkOutTime: '15:30', overtimeHours: '0', remarks: '' });
  const [subForm, setSubForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    absentTeacherId: '',
    classId: '',
    substituteTeacherId: '',
    subjectName: '',
    periods: 'Periods 1–4',
    notes: '',
  });
  const [otForm, setOtForm] = useState({ staffId: '', date: new Date().toISOString().slice(0, 10), hours: '2', amount: '600', reason: '' });
  const [delSub, setDelSub] = useState<SchoolEntityDoc<any> | null>(null);
  const [delOt, setDelOt] = useState<SchoolEntityDoc<any> | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [lv, ot, sf, cls, sa, subs] = await Promise.all([
        listSchoolSubcollection(session.schoolId, 'leave_requests', authUser),
        listSchoolSubcollection(session.schoolId, 'overtime_entries', authUser),
        listSchoolSubcollection(session.schoolId, 'staff', authUser),
        listSchoolSubcollection(session.schoolId, 'classes', authUser),
        listSchoolSubcollection(session.schoolId, 'staff_attendance', authUser),
        listSchoolSubcollection(session.schoolId, 'substitutions', authUser),
      ]);
      setLeaves(lv);
      setOvertime(ot);
      setStaff(sf.filter((s) => s.status === 'ACTIVE'));
      setClasses(cls);
      setStaffAtt(sa);
      setSubstitutions(subs);
    } catch (err: any) {
      notify(err?.message || 'Failed to load Leave & HR attendance data.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  const teachers = useMemo(() => staff.filter((s) => s.payload?.roleKey === 'teacher' || s.payload?.isTeacher), [staff]);

  async function reviewLeave(docItem: SchoolEntityDoc<any>, status: 'APPROVED' | 'REJECTED') {
    setBusy(true);
    try {
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'leave_requests',
        docId: docItem.id,
        status,
        payloadPatch: { reviewedBy: session.name, reviewedAt: new Date().toISOString() },
        authUser,
        auditAction: `LEAVE_${status}`,
        actorName: session.name,
      });
      await load();
      notify(`Leave request ${status.toLowerCase()}.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to update leave request.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function saveStaffCheckin(e: React.FormEvent) {
    e.preventDefault();
    if (!checkinModal) return;
    if ((Number(attForm.overtimeHours) || 0) < 0) {
      notify('Overtime hours cannot be negative.', 'error');
      return;
    }
    setBusy(true);
    try {
      const existing = staffAtt.find((a) => a.payload?.staffId === checkinModal.id && a.payload?.date === attDate);
      const payload = {
        staffId: checkinModal.id,
        staffName: checkinModal.payload?.name,
        departmentName: checkinModal.payload?.departmentName || 'General',
        roleKey: checkinModal.payload?.roleKey || 'staff',
        date: attDate,
        status: attForm.status,
        checkInTime: attForm.checkInTime,
        checkOutTime: attForm.checkOutTime,
        overtimeHours: Number(attForm.overtimeHours) || 0,
        remarks: attForm.remarks,
        markedBy: session.name,
      };
      if (existing) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'staff_attendance',
          docId: existing.id,
          fullPayload: payload,
          status: attForm.status.toUpperCase(),
          userEmail: checkinModal.payload?.email || null,
          authUser,
          auditAction: 'STAFF_CHECKIN_UPDATED',
          actorName: session.name,
        });
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'staff_attendance',
          recordType: 'staff_attendance',
          status: attForm.status.toUpperCase(),
          userEmail: checkinModal.payload?.email || null,
          payload,
          authUser,
          auditAction: 'STAFF_CHECKIN_MARKED',
          actorName: session.name,
        });
      }
      const otHrs = Number(attForm.overtimeHours) || 0;
      const existingOt = overtime.find((o) => o.payload?.staffId === checkinModal.id && o.payload?.date === attDate && o.payload?.source === 'checkin');
      if (otHrs > 0) {
        const otPayload = {
          staffId: checkinModal.id,
          staffName: checkinModal.payload?.name,
          date: attDate,
          hours: otHrs,
          amount: otHrs * 250,
          reason: attForm.remarks || 'HR Daily Extra Work Log',
          reviewedBy: session.name,
          source: 'checkin',
        };
        if (existingOt) {
          await updateSchoolRecord({
            schoolId: session.schoolId,
            subcollection: 'overtime_entries',
            docId: existingOt.id,
            fullPayload: otPayload,
            status: 'APPROVED',
            authUser,
          });
        } else {
          await createSchoolRecord({
            schoolId: session.schoolId,
            subcollection: 'overtime_entries',
            recordType: 'overtime',
            status: 'APPROVED',
            userEmail: checkinModal.payload?.email || null,
            payload: otPayload,
            authUser,
          });
        }
      } else if (existingOt) {
        await deleteSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'overtime_entries',
          docId: existingOt.id,
          authUser,
        }).catch(() => undefined);
      }
      setCheckinModal(null);
      await load();
      notify(`Check-in/out saved for ${checkinModal.payload?.name}.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to save daily check-in log.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function assignSubstitute(e: React.FormEvent) {
    e.preventDefault();
    if (!subForm.absentTeacherId || !subForm.substituteTeacherId || !subForm.classId) return;
    if (subForm.absentTeacherId === subForm.substituteTeacherId) {
      notify('Absent teacher and substitute teacher cannot be the same person.', 'error');
      return;
    }
    setBusy(true);
    try {
      const absentT = staff.find((s) => s.id === subForm.absentTeacherId);
      const subT = staff.find((s) => s.id === subForm.substituteTeacherId);
      const cls = classes.find((c) => c.id === subForm.classId);
      const className = cls ? `${cls.payload?.name} ${cls.payload?.section || ''}`.trim() : 'Class';
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'substitutions',
        recordType: 'substitution',
        status: 'ACTIVE',
        userEmail: subT?.payload?.email || null,
        payload: {
          date: subForm.date,
          absentTeacherId: subForm.absentTeacherId,
          absentTeacherName: absentT?.payload?.name || 'Teacher',
          substituteTeacherId: subForm.substituteTeacherId,
          substituteTeacherName: subT?.payload?.name || 'Substitute',
          substituteEmail: subT?.payload?.email || null,
          classId: subForm.classId,
          className,
          subjectName: subForm.subjectName || 'All Class Periods',
          periods: subForm.periods,
          notes: subForm.notes,
          assignedBy: session.name,
        },
        authUser,
        auditAction: 'SUBSTITUTE_ASSIGNED',
        actorName: session.name,
      });
      if (subT?.payload?.email) {
        await createNotification(authUser, {
          schoolId: session.schoolId,
          schoolName: session.schoolName,
          userEmail: subT.payload.email,
          title: `Substitute Duty Assigned: ${className}`,
          body: `You are assigned as substitute teacher for ${absentT?.payload?.name} in ${className} on ${subForm.date} (${subForm.periods}).`,
          category: 'SUBSTITUTE_ASSIGNMENT',
          accessEmails: [subT.payload.email, session.authEmail],
        });
      }
      setSubForm({ ...subForm, subjectName: '', notes: '' });
      await load();
      notify(`Substitute ${subT?.payload?.name} assigned to ${className} for ${subForm.date}.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to assign substitute teacher.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function logExtraWork(e: React.FormEvent) {
    e.preventDefault();
    const target = staff.find((s) => s.id === otForm.staffId);
    if (!target) return;
    const hours = Number(otForm.hours);
    const amount = Number(otForm.amount);
    if (!Number.isFinite(hours) || hours <= 0) {
      notify('Overtime hours must be greater than 0.', 'error');
      return;
    }
    if (!Number.isFinite(amount) || amount < 0) {
      notify('Overtime allowance cannot be negative.', 'error');
      return;
    }
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'overtime_entries',
        recordType: 'overtime',
        status: 'APPROVED',
        userEmail: target.payload?.email || null,
        payload: {
          staffId: target.id,
          staffName: target.payload?.name,
          date: otForm.date,
          hours,
          amount,
          reason: otForm.reason || 'Extra work / overtime duty',
          reviewedBy: session.name,
          source: 'manual',
        },
        authUser,
        auditAction: 'OVERTIME_LOGGED',
        actorName: session.name,
      });
      setOtForm({ staffId: '', date: new Date().toISOString().slice(0, 10), hours: '2', amount: '600', reason: '' });
      await load();
      notify(`Extra work / overtime logged for ${target.payload?.name}.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to log overtime entry.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function reviewOvertime(docItem: SchoolEntityDoc<any>, status: 'APPROVED' | 'REJECTED') {
    setBusy(true);
    try {
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'overtime_entries',
        docId: docItem.id,
        status,
        payloadPatch: { reviewedBy: session.name, reviewedAt: new Date().toISOString() },
        authUser,
        auditAction: `OVERTIME_${status}`,
        actorName: session.name,
      });
      await load();
      notify(`Overtime entry ${status.toLowerCase()}.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to update overtime entry.', 'error');
    } finally {
      setBusy(false);
    }
  }

  function prefillSubstituteForTeacher(teacherStaffId: string, teacherName?: string, dateStr?: string) {
    const tDoc = staff.find((s) => s.id === teacherStaffId || s.payload?.name === teacherName);
    const defaultClassId = tDoc?.payload?.assignedClassIds?.[0] || classes[0]?.id || '';
    setSubForm((p) => ({
      ...p,
      date: dateStr || attDate,
      absentTeacherId: tDoc?.id || '',
      classId: defaultClassId,
    }));
    setTab('substitutes');
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[
          ['leaves', `Leave Requests (${leaves.filter((l) => l.status === 'PENDING').length})`, CalendarClock],
          ['checkin', 'Daily Check-In / Out', Clock3],
          ['substitutes', `Substitute Teachers (${substitutions.length})`, UserCheck],
          ['overtime', `Extra Work / Overtime (${overtime.length})`, TrendingUp],
        ].map(([k, label, Icon]: any) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
              tab === k
                ? 'bg-gradient-to-r from-[#0ba7ff] to-[#6d45f5] text-white'
                : 'border border-[#274d83] bg-[#081530] text-slate-300 hover:border-cyan-400'
            }`}
          >
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </div>

      {tab === 'leaves' && (
        <div className="erp-glass rounded-2xl p-4 sm:p-5">
          <h3 className="text-base font-bold text-white mb-3">Staff Leave Requests &amp; Reason Review</h3>
          <DataTable
            data={leaves}
            rowKey={(r) => r.id}
            columns={[
              { key: 'staff', header: 'Staff / Teacher', render: (r) => <b>{r.payload?.staffName}</b> },
              { key: 'type', header: 'Type', render: (r) => r.payload?.leaveType },
              { key: 'dates', header: 'Dates', render: (r) => `${r.payload?.fromDate} → ${r.payload?.toDate}` },
              {
                key: 'reason',
                header: 'Reason Submitted',
                render: (r) => <span className="text-slate-200 max-w-xs block">{r.payload?.reason || '—'}</span>,
              },
              { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status || 'PENDING'} /> },
              {
                key: 'act',
                header: 'Actions',
                render: (r) => (
                  <div className="flex flex-wrap gap-1.5">
                    {r.status === 'PENDING' ? (
                      <>
                        <button type="button" disabled={busy} onClick={() => reviewLeave(r, 'APPROVED')} className="erp-btn-primary text-[11px] !py-1 !px-2.5">
                          Approve
                        </button>
                        <button type="button" disabled={busy} onClick={() => reviewLeave(r, 'REJECTED')} className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 text-[11px]">
                          Reject
                        </button>
                      </>
                    ) : (
                      <span className="text-xs text-slate-400">By {r.payload?.reviewedBy || 'HR'}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => prefillSubstituteForTeacher(r.payload?.staffId || '', r.payload?.staffName, r.payload?.fromDate)}
                      className="erp-btn-secondary text-[11px] !py-1 !px-2"
                    >
                      Assign Sub
                    </button>
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {tab === 'checkin' && (
        <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">Staff &amp; Teacher Daily Check-In / Check-Out</h3>
              <p className="text-xs text-slate-400">Record check-in/out times, attendance status, and extra work hours.</p>
            </div>
            <input type="date" className="erp-input w-full sm:!w-auto" value={attDate} onChange={(e) => setAttDate(e.target.value)} />
          </div>
          <DataTable
            data={staff}
            rowKey={(r) => r.id}
            searchPlaceholder="Search staff or teacher…"
            columns={[
              {
                key: 'name',
                header: 'Staff Member',
                render: (r) => (
                  <div>
                    <b className="text-white">{r.payload?.name}</b>
                    <p className="text-[11px] text-slate-400">{r.payload?.roleName || r.payload?.roleKey} · {r.payload?.departmentName || 'General'}</p>
                  </div>
                ),
              },
              {
                key: 'log',
                header: `Status (${attDate})`,
                render: (r) => {
                  const rec = staffAtt.find((a) => a.payload?.staffId === r.id && a.payload?.date === attDate);
                  return rec ? (
                    <div className="flex items-center gap-2">
                      <StatusBadge status={rec.status || rec.payload?.status || 'PRESENT'} />
                      <span className="text-[11px] text-slate-300 tabular-nums">
                        {rec.payload?.checkInTime || '—'} → {rec.payload?.checkOutTime || '—'}
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-500">Not marked</span>
                  );
                },
              },
              {
                key: 'ot',
                header: 'Extra Hrs',
                render: (r) => {
                  const rec = staffAtt.find((a) => a.payload?.staffId === r.id && a.payload?.date === attDate);
                  return rec?.payload?.overtimeHours ? `${rec.payload.overtimeHours} hrs` : '0 hrs';
                },
              },
              {
                key: 'act',
                header: 'Actions',
                render: (r) => {
                  const rec = staffAtt.find((a) => a.payload?.staffId === r.id && a.payload?.date === attDate);
                  const isAbsentOrLeave = rec && ['absent', 'leave'].includes(String(rec.payload?.status || '').toLowerCase());
                  const isTeacher = r.payload?.roleKey === 'teacher' || r.payload?.isTeacher;
                  return (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCheckinModal(r);
                          setAttForm({
                            status: rec?.payload?.status || 'present',
                            checkInTime: rec?.payload?.checkInTime || '08:30',
                            checkOutTime: rec?.payload?.checkOutTime || '15:30',
                            overtimeHours: String(rec?.payload?.overtimeHours || 0),
                            remarks: rec?.payload?.remarks || '',
                          });
                        }}
                        className="erp-btn-primary text-[11px] !py-1 !px-2.5"
                      >
                        Check-In / Out
                      </button>
                      {isTeacher && isAbsentOrLeave && (
                        <button
                          type="button"
                          onClick={() => prefillSubstituteForTeacher(r.id, r.payload?.name, attDate)}
                          className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px]"
                        >
                          Assign Substitute
                        </button>
                      )}
                    </div>
                  );
                },
              },
            ]}
          />
        </div>
      )}

      {tab === 'substitutes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form onSubmit={assignSubstitute} className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-4 space-y-3 h-fit">
            <h3 className="text-base font-bold text-white">Assign Substitute Teacher</h3>
            <p className="text-xs text-slate-400">When a teacher is absent or on leave, assign a cover teacher to handle their class attendance &amp; periods.</p>
            <input type="date" className="erp-input" required value={subForm.date} onChange={(e) => setSubForm({ ...subForm, date: e.target.value })} />
            <select className="erp-input" required value={subForm.absentTeacherId} onChange={(e) => setSubForm({ ...subForm, absentTeacherId: e.target.value })}>
              <option value="">Absent Teacher *</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>{t.payload?.name}</option>
              ))}
            </select>
            <select className="erp-input" required value={subForm.classId} onChange={(e) => setSubForm({ ...subForm, classId: e.target.value })}>
              <option value="">Class &amp; Section *</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.payload?.name} {c.payload?.section || ''}</option>
              ))}
            </select>
            <select className="erp-input" required value={subForm.substituteTeacherId} onChange={(e) => setSubForm({ ...subForm, substituteTeacherId: e.target.value })}>
              <option value="">Substitute Teacher *</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>{t.payload?.name}</option>
              ))}
            </select>
            <input className="erp-input" placeholder="Subject (e.g. Mathematics)" value={subForm.subjectName} onChange={(e) => setSubForm({ ...subForm, subjectName: e.target.value })} />
            <input className="erp-input" placeholder="Periods (e.g. Periods 1–4)" value={subForm.periods} onChange={(e) => setSubForm({ ...subForm, periods: e.target.value })} />
            <input className="erp-input" placeholder="Notes / Instructions" value={subForm.notes} onChange={(e) => setSubForm({ ...subForm, notes: e.target.value })} />
            <button type="submit" disabled={busy} className="erp-btn-primary w-full">Assign Substitute</button>
          </form>
          <div className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-8">
            <DataTable
              data={substitutions}
              rowKey={(r) => r.id}
              columns={[
                { key: 'date', header: 'Date', render: (r) => <span className="font-mono text-cyan-300">{r.payload?.date}</span> },
                { key: 'cls', header: 'Class', render: (r) => <b>{r.payload?.className}</b> },
                { key: 'abs', header: 'Absent Teacher', render: (r) => r.payload?.absentTeacherName },
                { key: 'sub', header: 'Substitute Teacher', render: (r) => <span className="text-emerald-300 font-semibold">{r.payload?.substituteTeacherName}</span> },
                { key: 'periods', header: 'Periods / Subject', render: (r) => `${r.payload?.periods || ''} · ${r.payload?.subjectName || ''}` },
                {
                  key: 'del',
                  header: '',
                  render: (r) => (
                    <button
                      type="button"
                      onClick={() => setDelSub(r)}
                      className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                      title="Delete substitution"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ),
                },
              ]}
            />
          </div>
        </div>
      )}

      {tab === 'overtime' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form onSubmit={logExtraWork} className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-4 space-y-3 h-fit">
            <h3 className="text-base font-bold text-white">Log Staff Extra Work / OT</h3>
            <select className="erp-input" required value={otForm.staffId} onChange={(e) => setOtForm({ ...otForm, staffId: e.target.value })}>
              <option value="">Select Staff / Teacher *</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.payload?.name} ({s.payload?.roleKey})</option>
              ))}
            </select>
            <input type="date" className="erp-input" required value={otForm.date} onChange={(e) => setOtForm({ ...otForm, date: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" step="0.5" min="0.5" className="erp-input" required placeholder="Hours" value={otForm.hours} onChange={(e) => setOtForm({ ...otForm, hours: e.target.value })} />
              <input type="number" min="0" className="erp-input" required placeholder="Allowance ₹" value={otForm.amount} onChange={(e) => setOtForm({ ...otForm, amount: e.target.value })} />
            </div>
            <input className="erp-input" required placeholder="Work description / reason" value={otForm.reason} onChange={(e) => setOtForm({ ...otForm, reason: e.target.value })} />
            <button type="submit" disabled={busy} className="erp-btn-primary w-full">Log Extra Work</button>
          </form>
          <div className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-8">
            <h3 className="text-base font-bold text-white mb-3">Overtime &amp; Extra Work Ledger</h3>
            <DataTable
              data={overtime}
              rowKey={(r) => r.id}
              columns={[
                { key: 'staff', header: 'Staff', render: (r) => <b>{r.payload?.staffName}</b> },
                { key: 'date', header: 'Date', render: (r) => r.payload?.date },
                { key: 'hrs', header: 'Hours', render: (r) => `${r.payload?.hours} hrs` },
                { key: 'amt', header: 'Pay', render: (r) => <span className="tabular-nums">{formatMoney(r.payload?.amount)}</span> },
                { key: 'reason', header: 'Reason', render: (r) => r.payload?.reason || '—' },
                { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status || 'PENDING'} /> },
                {
                  key: 'act',
                  header: 'Decision',
                  render: (r) => (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {r.status === 'PENDING' ? (
                        <>
                          <button type="button" disabled={busy} onClick={() => reviewOvertime(r, 'APPROVED')} className="erp-btn-primary text-[11px] !py-1 !px-2.5">
                            Approve
                          </button>
                          <button type="button" disabled={busy} onClick={() => reviewOvertime(r, 'REJECTED')} className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 text-[11px]">
                            Reject
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-slate-400">By {r.payload?.reviewedBy || 'HR'}</span>
                      )}
                      <button
                        type="button"
                        onClick={() => setDelOt(r)}
                        className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                        title="Delete overtime entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(delSub)}
        title="Remove Substitute Assignment?"
        message={`Remove substitute duty for ${delSub?.payload?.className} on ${delSub?.payload?.date}?`}
        confirmLabel="Remove"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!delSub) return;
          setBusy(true);
          try {
            await deleteSchoolRecord({ schoolId: session.schoolId, subcollection: 'substitutions', docId: delSub.id, authUser });
            setDelSub(null);
            await load();
            notify('Substitute assignment deleted.');
          } catch (err: any) {
            notify(err?.message || 'Unable to delete substitute assignment.', 'error');
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDelSub(null)}
      />

      <ConfirmDialog
        open={Boolean(delOt)}
        title="Delete Overtime Entry?"
        message={`Remove ${delOt?.payload?.hours} hrs overtime record for ${delOt?.payload?.staffName}?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!delOt) return;
          setBusy(true);
          try {
            await deleteSchoolRecord({ schoolId: session.schoolId, subcollection: 'overtime_entries', docId: delOt.id, authUser });
            setDelOt(null);
            await load();
            notify('Overtime entry deleted.');
          } catch (err: any) {
            notify(err?.message || 'Unable to delete overtime entry.', 'error');
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDelOt(null)}
      />

      <Modal open={Boolean(checkinModal)} title={`Daily Log — ${checkinModal?.payload?.name}`} subtitle={attDate} onClose={() => setCheckinModal(null)} maxWidth="max-w-md">
        <form onSubmit={saveStaffCheckin} className="space-y-3">
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Status</span>
            <select className="erp-input" value={attForm.status} onChange={(e) => setAttForm({ ...attForm, status: e.target.value })}>
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="half_day">Half Day</option>
              <option value="absent">Absent</option>
              <option value="leave">Leave</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-slate-300 space-y-1">
              <span>Check-In Time</span>
              <input type="time" className="erp-input" value={attForm.checkInTime} onChange={(e) => setAttForm({ ...attForm, checkInTime: e.target.value })} />
            </label>
            <label className="block text-xs text-slate-300 space-y-1">
              <span>Check-Out Time</span>
              <input type="time" className="erp-input" value={attForm.checkOutTime} onChange={(e) => setAttForm({ ...attForm, checkOutTime: e.target.value })} />
            </label>
          </div>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Extra Work / Overtime Hours</span>
            <input type="number" step="0.5" min="0" className="erp-input" value={attForm.overtimeHours} onChange={(e) => setAttForm({ ...attForm, overtimeHours: e.target.value })} />
          </label>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Remarks</span>
            <input className="erp-input" placeholder="Notes…" value={attForm.remarks} onChange={(e) => setAttForm({ ...attForm, remarks: e.target.value })} />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCheckinModal(null)} className="erp-btn-secondary">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary">Save Daily Log</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function OrgChainView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [members, setMembers] = useState<Array<SchoolEntityDoc<SchoolMember>>>([]);
  const [history, setHistory] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [reassignTarget, setReassignTarget] = useState<SchoolEntityDoc<SchoolMember> | null>(null);
  const [nextManagerId, setNextManagerId] = useState('');
  const [historyMember, setHistoryMember] = useState<SchoolEntityDoc<SchoolMember> | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [mem, hist] = await Promise.all([
        listSchoolSubcollection<SchoolMember>(session.schoolId, 'members', authUser),
        listSchoolSubcollection(session.schoolId, 'reporting_lines', authUser),
      ]);
      setMembers(mem.filter((m) => m.payload?.roleKey !== 'parent'));
      setHistory(hist);
    } catch (err: any) {
      notify(err?.message || 'Failed to load reporting chain.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  const filtered = useMemo(() => {
    return members.filter((m) => {
      if (roleFilter && m.payload?.roleKey !== roleFilter) return false;
      if (statusFilter === 'ACTIVE' && !m.payload?.active) return false;
      if (statusFilter === 'INACTIVE' && m.payload?.active) return false;
      return true;
    });
  }, [members, roleFilter, statusFilter]);

  function createsCycle(memberId: string, candidateManagerId: string): boolean {
    if (!candidateManagerId) return false;
    if (candidateManagerId === memberId) return true;
    let curId: string | null | undefined = candidateManagerId;
    const seen = new Set<string>([memberId]);
    while (curId) {
      if (seen.has(curId)) return true;
      seen.add(curId);
      const cur = members.find((m) => m.id === curId);
      curId = cur?.payload?.managerId;
    }
    return false;
  }

  async function saveReassign(e: React.FormEvent) {
    e.preventDefault();
    if (!reassignTarget) return;
    if (createsCycle(reassignTarget.id, nextManagerId)) {
      notify('Cycle prevented: a member cannot report to themselves or their subordinate.', 'error');
      return;
    }
    setBusy(true);
    try {
      const mgr = members.find((m) => m.id === nextManagerId);
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'members',
        docId: reassignTarget.id,
        payloadPatch: {
          managerId: nextManagerId || null,
          managerName: mgr?.payload?.name || 'Top Level (School Admin)',
        },
        authUser,
        auditAction: 'REPORTING_MANAGER_REASSIGNED',
        actorName: session.name,
      });
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'reporting_lines',
        recordType: 'reporting_line',
        payload: {
          memberId: reassignTarget.id,
          memberName: reassignTarget.payload?.name,
          previousManagerName: reassignTarget.payload?.managerName || 'Top Level',
          newManagerName: mgr?.payload?.name || 'Top Level',
          changedBy: session.name,
          changedAt: new Date().toISOString(),
        },
        authUser,
      });
      setReassignTarget(null);
      setNextManagerId('');
      await load();
      notify('Reporting manager updated and audit logged.');
    } catch (err: any) {
      notify(err?.message || 'Unable to reassign reporting manager.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(m: SchoolEntityDoc<SchoolMember>) {
    setBusy(true);
    try {
      const next = !m.payload?.active;
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'members',
        docId: m.id,
        status: next ? 'ACTIVE' : 'INACTIVE',
        payloadPatch: { active: next },
        authUser,
        auditAction: next ? 'MEMBER_ACTIVATED' : 'MEMBER_DEACTIVATED',
        actorName: session.name,
      });
      await load();
      notify(`${m.payload?.name} marked ${next ? 'active' : 'inactive'}.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to update member status.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="erp-glass rounded-2xl p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-3">
          <Network className="w-5 h-5 text-cyan-400" />
          <h3 className="text-base font-bold text-white">Organization Reporting Chain</h3>
        </div>
        <DataTable
          data={filtered}
          rowKey={(r) => r.id}
          pageSize={8}
          searchPlaceholder="Search member name, email, manager…"
          actions={
            <>
              <select className="erp-input w-full sm:!w-auto !h-9 text-xs" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                <option value="">All Roles</option>
                {Array.from(new Set(members.map((m) => m.payload?.roleKey))).map((rk) => (
                  <option key={rk} value={rk}>{rk}</option>
                ))}
              </select>
              <select className="erp-input w-full sm:!w-auto !h-9 text-xs" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All Status</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </>
          }
          columns={[
            {
              key: 'name',
              header: 'Member',
              render: (r) => (
                <div>
                  <b className="text-white">{r.payload?.name}</b>
                  <p className="text-[11px] text-slate-400">{r.payload?.userEmail}</p>
                </div>
              ),
            },
            { key: 'role', header: 'Role', render: (r) => r.payload?.roleName || r.payload?.roleKey },
            { key: 'dept', header: 'Department', render: (r) => r.payload?.departmentName || 'General' },
            { key: 'mgr', header: 'Reports To', render: (r) => r.payload?.managerName || 'School Admin (Root)' },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.payload?.active ? 'ACTIVE' : 'INACTIVE'} /> },
            {
              key: 'act',
              header: 'Controls',
              render: (r) => (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setReassignTarget(r);
                      setNextManagerId(r.payload?.managerId || '');
                    }}
                    className="erp-btn-secondary text-[11px] !py-1 !px-2.5"
                  >
                    Reassign
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryMember(r)}
                    className="erp-btn-secondary text-[11px] !py-1 !px-2.5"
                  >
                    History
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => toggleStatus(r)}
                    className="px-2.5 py-1 rounded-lg border border-amber-500/40 text-amber-300 text-[11px]"
                  >
                    {r.payload?.active ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              ),
            },
          ]}
        />
      </div>

      <Modal open={Boolean(reassignTarget)} title={`Reassign Manager — ${reassignTarget?.payload?.name}`} onClose={() => setReassignTarget(null)} maxWidth="max-w-md">
        <form onSubmit={saveReassign} className="space-y-4">
          <select className="erp-input" value={nextManagerId} onChange={(e) => setNextManagerId(e.target.value)}>
            <option value="">Top Level (School Admin)</option>
            {members
              .filter((m) => m.id !== reassignTarget?.id && m.payload?.active)
              .map((m) => (
                <option key={m.id} value={m.id}>{m.payload?.name} ({m.payload?.roleKey})</option>
              ))}
          </select>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReassignTarget(null)} className="erp-btn-secondary">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary">Save Reporting Line</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(historyMember)} title={`Reporting History — ${historyMember?.payload?.name}`} onClose={() => setHistoryMember(null)}>
        <div className="space-y-2">
          {history
            .filter((h) => h.payload?.memberId === historyMember?.id)
            .map((h) => (
              <div key={h.id} className="rounded-xl border border-[#1f3e70] bg-[#081530] p-3 text-xs">
                <p className="text-white font-semibold">
                  {h.payload?.previousManagerName} → {h.payload?.newManagerName}
                </p>
                <p className="text-slate-400">Changed by {h.payload?.changedBy} · {new Date(h.payload?.changedAt).toLocaleString('en-IN')}</p>
              </div>
            ))}
          {history.filter((h) => h.payload?.memberId === historyMember?.id).length === 0 && (
            <p className="text-xs text-slate-400">No reporting line changes recorded for this member.</p>
          )}
        </div>
      </Modal>
    </div>
  );
}
