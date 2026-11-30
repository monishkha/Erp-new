import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  BedDouble,
  BookOpen,
  Bus,
  Edit3,
  GraduationCap,
  IndianRupee,
  Package,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  Utensils,
} from 'lucide-react';
import { createSchoolRecord, deleteSchoolRecord, listSchoolSubcollection, updateSchoolRecord } from '../../lib/erpDb';
import { PortalSession, SchoolEntityDoc } from '../../lib/types';
import { ConfirmDialog, DataTable, formatMoney, Modal, StatusBadge } from '../../components/UiPrimitives';

export function ExecutiveDeptSummariesView({
  session,
  authUser,
  mode,
  notify,
  onNavigate,
}: {
  session: PortalSession;
  authUser: User;
  mode: 'transport' | 'hostel' | 'academics' | 'inventory';
  notify: (msg: string, type?: 'success' | 'error') => void;
  onNavigate: (tab: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [staff, setStaff] = useState<Array<SchoolEntityDoc<any>>>([]);

  // Transport
  const [buses, setBuses] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [drivers, setDrivers] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [routes, setRoutes] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [riders, setRiders] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [maint, setMaint] = useState<Array<SchoolEntityDoc<any>>>([]);

  // Hostel & Mess
  const [rooms, setRooms] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [beds, setBeds] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [complaints, setComplaints] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [messPurchases, setMessPurchases] = useState<Array<SchoolEntityDoc<any>>>([]);

  // Academics & Library
  const [classes, setClasses] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [exams, setExams] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [examResults, setExamResults] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [homework, setHomework] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [books, setBooks] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [loans, setLoans] = useState<Array<SchoolEntityDoc<any>>>([]);

  // Inventory & Vendors
  const [items, setItems] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [vendors, setVendors] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [fundExpenses, setFundExpenses] = useState<Array<SchoolEntityDoc<any>>>([]);

  // Lightweight Class Creation / Edit modal (structural school master data)
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<SchoolEntityDoc<any> | null>(null);
  const [deleteClassTarget, setDeleteClassTarget] = useState<SchoolEntityDoc<any> | null>(null);
  const [classForm, setClassForm] = useState({ name: '', section: 'A', roomNo: '' });
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const sf = await listSchoolSubcollection(session.schoolId, 'staff', authUser);
      setStaff(sf);

      if (mode === 'transport') {
        const [b, dr, r, a, m] = await Promise.all([
          listSchoolSubcollection(session.schoolId, 'buses', authUser),
          listSchoolSubcollection(session.schoolId, 'drivers', authUser).catch(() => []),
          listSchoolSubcollection(session.schoolId, 'transport_routes', authUser),
          listSchoolSubcollection(session.schoolId, 'transport_assignments', authUser),
          listSchoolSubcollection(session.schoolId, 'transport_maintenance', authUser),
        ]);
        setBuses(b);
        setDrivers(dr);
        setRoutes(r);
        setRiders(a);
        setMaint(m);
      } else if (mode === 'hostel') {
        const [rm, bd, cp, ms] = await Promise.all([
          listSchoolSubcollection(session.schoolId, 'hostel_rooms', authUser),
          listSchoolSubcollection(session.schoolId, 'hostel_allocations', authUser),
          listSchoolSubcollection(session.schoolId, 'hostel_complaints', authUser),
          listSchoolSubcollection(session.schoolId, 'mess_purchases', authUser),
        ]);
        setRooms(rm);
        setBeds(bd);
        setComplaints(cp);
        setMessPurchases(ms);
      } else if (mode === 'academics') {
        const [cl, ex, er, hw, bk, ln] = await Promise.all([
          listSchoolSubcollection(session.schoolId, 'classes', authUser),
          listSchoolSubcollection(session.schoolId, 'exams', authUser),
          listSchoolSubcollection(session.schoolId, 'exam_results', authUser),
          listSchoolSubcollection(session.schoolId, 'homework', authUser),
          listSchoolSubcollection(session.schoolId, 'library_books', authUser),
          listSchoolSubcollection(session.schoolId, 'library_loans', authUser),
        ]);
        setClasses(cl);
        setExams(ex);
        setExamResults(er);
        setHomework(hw);
        setBooks(bk);
        setLoans(ln);
      } else if (mode === 'inventory') {
        const [it, vn, fe] = await Promise.all([
          listSchoolSubcollection(session.schoolId, 'inventory_items', authUser),
          listSchoolSubcollection(session.schoolId, 'vendors', authUser),
          listSchoolSubcollection(session.schoolId, 'fund_expenses', authUser),
        ]);
        setItems(it);
        setVendors(vn);
        setFundExpenses(fe);
      }
    } catch (err: any) {
      notify(err?.message || 'Unable to load department executive summary.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId, mode]);

  const incharges = useMemo(() => {
    const filterMap: Record<typeof mode, string[]> = {
      transport: ['transport_incharge', 'transport'],
      hostel: ['hostel_incharge', 'hostel', 'mess'],
      academics: ['teacher', 'principal', 'librarian'],
      inventory: ['inventory', 'store', 'department_manager'],
    };
    const keys = filterMap[mode];
    return staff.filter((s) =>
      keys.some(
        (k) =>
          String(s.payload?.roleKey || '').toLowerCase().includes(k) ||
          String(s.payload?.departmentName || '').toLowerCase().includes(k),
      ),
    );
  }, [staff, mode]);

  async function handleSaveClass(e: React.FormEvent) {
    e.preventDefault();
    if (!classForm.name.trim()) return;
    setBusy(true);
    try {
      const payload = {
        name: classForm.name.trim(),
        section: classForm.section.trim() || 'A',
        roomNo: classForm.roomNo.trim(),
      };
      if (editingClass) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'classes',
          docId: editingClass.id,
          payloadPatch: payload,
          authUser,
          auditAction: 'CLASS_UPDATED',
          actorName: session.name,
        });
        notify('Class updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'classes',
          recordType: 'class',
          status: 'ACTIVE',
          payload,
          authUser,
          auditAction: 'CLASS_CREATED',
          actorName: session.name,
        });
        notify('Class added to school structure.');
      }
      setEditingClass(null);
      setClassForm({ name: '', section: 'A', roomNo: '' });
      setClassModalOpen(false);
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save class.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteClass() {
    if (!deleteClassTarget) return;
    setBusy(true);
    try {
      await deleteSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'classes',
        docId: deleteClassTarget.id,
        authUser,
        actorName: session.name,
      });
      setDeleteClassTarget(null);
      await load();
      notify('Class removed.');
    } catch (err: any) {
      notify(err?.message || 'Unable to delete class.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const inchargeStrip = (roleHint: string) => (
    <div className="rounded-2xl border border-cyan-500/30 bg-[#081736]/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="space-y-1">
        <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5" /> Executive Summary View — Zero Clutter
        </p>
        <p className="text-xs text-slate-300">
          Daily entries &amp; operational CRUD are handled exclusively by the <b className="text-white">{roleHint}</b> in the Staff Portal.
          School Admin reviews money in, money out, utilization, and accountability here.
        </p>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {incharges.length === 0 ? (
            <span className="text-[11px] text-amber-300">No {roleHint} created yet — appoint one in Staff &amp; Teachers.</span>
          ) : (
            incharges.map((inc) => (
              <span key={inc.id} className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-[11px] text-cyan-200 font-semibold">
                {inc.payload?.name} ({inc.payload?.designation || inc.payload?.roleName || inc.payload?.roleKey})
              </span>
            ))
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={() => onNavigate('staff')}
        className="erp-btn-secondary text-xs shrink-0"
      >
        <UserCheck className="w-3.5 h-3.5" /> Appoint / Manage Incharge <ArrowUpRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  if (loading) {
    return (
      <div className="erp-glass rounded-2xl p-10 text-center text-sm text-slate-300">
        Loading department executive summary…
      </div>
    );
  }

  if (mode === 'transport') {
    const activeBuses = buses.filter((b) => b.status === 'ACTIVE');
    const totalSeats = activeBuses.reduce((s, b) => s + Number(b.payload?.capacity || 0), 0);
    const activeRiders = riders.filter((r) => r.status === 'ACTIVE');
    const maintSpend = maint.reduce((s, m) => s + Number(m.payload?.cost || 0), 0);
    const expectedMonthlyCollection = activeRiders.reduce((s, r) => s + Number(r.payload?.monthlyFee || 0), 0);

    return (
      <div className="space-y-5">
        {inchargeStrip('Transport Incharge')}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="erp-glass-cyan rounded-2xl p-4">
            <p className="text-xs text-cyan-300 font-semibold flex items-center gap-1.5"><Bus className="w-4 h-4" /> Fleet Strength</p>
            <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">{activeBuses.length} / {buses.length} Buses</p>
            <p className="text-[11px] text-slate-300 mt-0.5">{drivers.length} drivers · {routes.length} routes</p>
          </div>
          <div className="erp-glass-violet rounded-2xl p-4">
            <p className="text-xs text-violet-300 font-semibold flex items-center gap-1.5"><Users className="w-4 h-4" /> Boarded Students</p>
            <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">{activeRiders.length} / {totalSeats} Seats</p>
            <p className="text-[11px] text-slate-300 mt-0.5">{totalSeats > 0 ? Math.round((activeRiders.length / totalSeats) * 100) : 0}% fleet utilization</p>
          </div>
          <div className="erp-glass-emerald rounded-2xl p-4">
            <p className="text-xs text-emerald-300 font-semibold flex items-center gap-1.5"><IndianRupee className="w-4 h-4" /> Monthly Route Billing</p>
            <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">{formatMoney(expectedMonthlyCollection)}</p>
            <p className="text-[11px] text-slate-300 mt-0.5">Money coming in from transport riders</p>
          </div>
          <div className="erp-glass-amber rounded-2xl p-4">
            <p className="text-xs text-amber-300 font-semibold flex items-center gap-1.5"><IndianRupee className="w-4 h-4" /> Fuel &amp; Maintenance Spend</p>
            <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">{formatMoney(maintSpend)}</p>
            <p className="text-[11px] text-slate-300 mt-0.5">Money spent across {maint.length} service logs</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Fleet Utilization Overview</h3>
            <DataTable
              data={buses}
              rowKey={(b) => b.id}
              columns={[
                { key: 'bus', header: 'Bus #', render: (b) => <b>{b.payload?.busNumber}</b> },
                { key: 'drv', header: 'Driver', render: (b) => b.payload?.driverName || '—' },
                {
                  key: 'occ',
                  header: 'Occupancy',
                  render: (b) => {
                    const cnt = activeRiders.filter((r) => r.payload?.busId === b.id).length;
                    return `${cnt} / ${b.payload?.capacity || 40}`;
                  },
                },
                { key: 'st', header: 'Status', render: (b) => <StatusBadge status={b.status || 'ACTIVE'} /> },
              ]}
              emptyTitle="No buses added yet"
              emptyDescription="Transport Incharge adds buses & routes from their Staff Portal."
            />
          </div>

          <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Fuel &amp; Maintenance Spend Ledger</h3>
            <DataTable
              data={maint}
              rowKey={(m) => m.id}
              columns={[
                { key: 'bus', header: 'Bus', render: (m) => <b>{m.payload?.busNumber}</b> },
                { key: 'cat', header: 'Work / Fuel', render: (m) => m.payload?.category || m.payload?.description || '—' },
                { key: 'dt', header: 'Date', render: (m) => m.payload?.date },
                { key: 'amt', header: 'Amount', render: (m) => <span className="tabular-nums text-amber-300 font-bold">{formatMoney(m.payload?.cost)}</span> },
              ]}
              emptyTitle="No transport expenses yet"
              emptyDescription="Fuel and repair costs logged by Transport Incharge appear here."
            />
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'hostel') {
    const cap = rooms.reduce((s, r) => s + Number(r.payload?.capacity || 0), 0);
    const occ = beds.filter((b) => b.status === 'ACTIVE').length;
    const openComplaints = complaints.filter((c) => c.status !== 'RESOLVED').length;
    const messSpend = messPurchases.reduce((s, m) => s + Number(m.payload?.amount || 0), 0);

    return (
      <div className="space-y-5">
        {inchargeStrip('Hostel & Mess Incharge')}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="erp-glass-violet rounded-2xl p-4">
            <p className="text-xs text-violet-300 font-semibold flex items-center gap-1.5"><BedDouble className="w-4 h-4" /> Dormitory Capacity</p>
            <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">{occ} / {cap} Beds</p>
            <p className="text-[11px] text-slate-300 mt-0.5">{rooms.length} configured rooms</p>
          </div>
          <div className="erp-glass-amber rounded-2xl p-4">
            <p className="text-xs text-amber-300 font-semibold flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> Open Complaints</p>
            <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">{openComplaints}</p>
            <p className="text-[11px] text-slate-300 mt-0.5">of {complaints.length} total tickets</p>
          </div>
          <div className="erp-glass-emerald rounded-2xl p-4">
            <p className="text-xs text-emerald-300 font-semibold flex items-center gap-1.5"><Utensils className="w-4 h-4" /> Mess Procurement Spend</p>
            <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">{formatMoney(messSpend)}</p>
            <p className="text-[11px] text-slate-300 mt-0.5">Money spent on {messPurchases.length} mess entries</p>
          </div>
          <div className="erp-glass-cyan rounded-2xl p-4">
            <p className="text-xs text-cyan-300 font-semibold">Hostel Monthly Fee Est.</p>
            <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">
              {formatMoney(beds.filter((b) => b.status === 'ACTIVE').reduce((s, b) => s + Number(b.payload?.monthlyFee || 0), 0))}
            </p>
            <p className="text-[11px] text-slate-300 mt-0.5">Active hostel resident billing</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Recent Mess &amp; Canteen Spend</h3>
            <DataTable
              data={messPurchases}
              rowKey={(m) => m.id}
              columns={[
                { key: 'item', header: 'Item / Vendor', render: (m) => <b>{m.payload?.item || m.payload?.itemName || m.payload?.vendorName || '—'}</b> },
                { key: 'dt', header: 'Date', render: (m) => m.payload?.date },
                { key: 'amt', header: 'Amount', render: (m) => <span className="tabular-nums text-emerald-300 font-bold">{formatMoney(m.payload?.amount)}</span> },
              ]}
              emptyTitle="No mess spend recorded yet"
              emptyDescription="Mess purchases entered by Hostel/Mess Incharge appear here."
            />
          </div>

          <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Hostel Complaints Monitor</h3>
            <DataTable
              data={complaints}
              rowKey={(c) => c.id}
              columns={[
                {
                  key: 'stu',
                  header: 'Room / Reported By',
                  render: (c) => (
                    <b>{c.payload?.studentName || (c.payload?.roomNo ? `Room ${c.payload.roomNo}` : c.payload?.reportedBy || 'Hostel')}</b>
                  ),
                },
                { key: 'iss', header: 'Issue', render: (c) => c.payload?.issue || c.payload?.title || '—' },
                { key: 'st', header: 'Status', render: (c) => <StatusBadge status={c.status || 'OPEN'} /> },
              ]}
              emptyTitle="No hostel complaints"
              emptyDescription="Student maintenance & room issues appear here."
            />
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'academics') {
    const totalCopies = books.reduce((s, b) => s + Number(b.payload?.totalCopies || 1), 0);
    const activeLoans = loans.filter((l) => l.status === 'ISSUED').length;
    const finesCollected = loans.reduce((s, l) => s + Number(l.payload?.fineAmount ?? l.payload?.fine ?? 0), 0);

    return (
      <div className="space-y-5">
        {inchargeStrip('Subject Teachers & Librarian')}

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="erp-glass-cyan rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-cyan-300 font-semibold flex items-center gap-1.5"><GraduationCap className="w-4 h-4" /> Classes &amp; Sections</p>
              <button
                type="button"
                onClick={() => setClassModalOpen(true)}
                className="px-2 py-0.5 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-[10px] text-cyan-200 font-bold hover:bg-cyan-500/30"
              >
                <Plus className="w-3 h-3 inline" /> Class
              </button>
            </div>
            <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">{classes.length}</p>
            <p className="text-[11px] text-slate-300 mt-0.5">{homework.length} homework assignments issued</p>
          </div>
          <div className="erp-glass-violet rounded-2xl p-4">
            <p className="text-xs text-violet-300 font-semibold flex items-center gap-1.5"><Award className="w-4 h-4" /> Exams &amp; Marks</p>
            <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">{exams.length} Exams</p>
            <p className="text-[11px] text-slate-300 mt-0.5">{examResults.length} student mark entries</p>
          </div>
          <div className="erp-glass-emerald rounded-2xl p-4">
            <p className="text-xs text-emerald-300 font-semibold flex items-center gap-1.5"><BookOpen className="w-4 h-4" /> Library Catalog</p>
            <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">{books.length} Titles</p>
            <p className="text-[11px] text-slate-300 mt-0.5">{totalCopies} copies · {activeLoans} currently issued</p>
          </div>
          <div className="erp-glass-amber rounded-2xl p-4">
            <p className="text-xs text-amber-300 font-semibold flex items-center gap-1.5"><IndianRupee className="w-4 h-4" /> Library Fines</p>
            <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">{formatMoney(finesCollected)}</p>
            <p className="text-[11px] text-slate-300 mt-0.5">Late-return penalties recorded</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">School Classes Master List</h3>
              <button type="button" onClick={() => setClassModalOpen(true)} className="erp-btn-secondary text-xs !py-1 !px-2.5">
                <Plus className="w-3.5 h-3.5" /> Add Class
              </button>
            </div>
            <DataTable
              data={classes}
              rowKey={(c) => c.id}
              columns={[
                { key: 'name', header: 'Class', render: (c) => <b>{c.payload?.name}</b> },
                { key: 'sec', header: 'Section', render: (c) => c.payload?.section || 'A' },
                { key: 'rm', header: 'Room', render: (c) => c.payload?.roomNo || '—' },
                { key: 'st', header: 'Status', render: (c) => <StatusBadge status={c.status || 'ACTIVE'} /> },
                {
                  key: 'act',
                  header: 'Actions',
                  render: (c) => (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingClass(c);
                          setClassForm({ name: c.payload?.name || '', section: c.payload?.section || 'A', roomNo: c.payload?.roomNo || '' });
                          setClassModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg border border-[#2a528a] text-sky-300 hover:bg-[#122b57]"
                        title="Edit class"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteClassTarget(c)}
                        className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/20"
                        title="Delete class"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ),
                },
              ]}
              emptyTitle="No classes created yet"
              emptyDescription="Add school classes here so Teachers and Students can be mapped."
            />
          </div>

          <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Examinations Summary</h3>
            <DataTable
              data={exams}
              rowKey={(ex) => ex.id}
              columns={[
                { key: 'name', header: 'Exam Name', render: (ex) => <b>{ex.payload?.name}</b> },
                { key: 'term', header: 'Term', render: (ex) => ex.payload?.term || 'Term' },
                { key: 'dt', header: 'Date', render: (ex) => ex.payload?.examDate || '—' },
                {
                  key: 'cnt',
                  header: 'Marks Entered',
                  render: (ex) => examResults.filter((r) => r.payload?.examId === ex.id).length,
                },
              ]}
              emptyTitle="No exams scheduled yet"
              emptyDescription="Teachers create exams and enter subject marks from their Staff Portal."
            />
          </div>
        </div>

        <Modal
          open={classModalOpen}
          title={editingClass ? `Edit Class — ${editingClass.payload?.name}` : 'Add School Class'}
          subtitle="Master academic structure"
          onClose={() => {
            setClassModalOpen(false);
            setEditingClass(null);
            setClassForm({ name: '', section: 'A', roomNo: '' });
          }}
        >
          <form onSubmit={handleSaveClass} className="space-y-3">
            <label className="block text-xs text-slate-300 space-y-1">
              <span>Class Name *</span>
              <input required placeholder="e.g. Grade 10, Class 8" className="erp-input" value={classForm.name} onChange={(e) => setClassForm({ ...classForm, name: e.target.value })} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-slate-300 space-y-1">
                <span>Section</span>
                <input placeholder="A" className="erp-input" value={classForm.section} onChange={(e) => setClassForm({ ...classForm, section: e.target.value })} />
              </label>
              <label className="text-xs text-slate-300 space-y-1">
                <span>Room Number</span>
                <input placeholder="204" className="erp-input" value={classForm.roomNo} onChange={(e) => setClassForm({ ...classForm, roomNo: e.target.value })} />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setClassModalOpen(false);
                  setEditingClass(null);
                  setClassForm({ name: '', section: 'A', roomNo: '' });
                }}
                className="erp-btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" disabled={busy} className="erp-btn-primary">
                {busy ? 'Saving…' : editingClass ? 'Update Class' : 'Create Class'}
              </button>
            </div>
          </form>
        </Modal>

        <ConfirmDialog
          open={Boolean(deleteClassTarget)}
          title="Delete Class?"
          message={`Remove ${deleteClassTarget?.payload?.name} ${deleteClassTarget?.payload?.section || ''} from the master class list?`}
          confirmLabel="Delete"
          danger
          busy={busy}
          onConfirm={confirmDeleteClass}
          onCancel={() => setDeleteClassTarget(null)}
        />
      </div>
    );
  }

  // Inventory & Vendors Summary
  const lowStock = items.filter((i) => Number(i.payload?.currentStock || 0) <= Number(i.payload?.minStock || 5));
  const estStockValue = items.reduce((s, i) => s + Number(i.payload?.currentStock || 0) * Number(i.payload?.unitPrice ?? i.payload?.unitCost ?? 0), 0);
  const storeSpend = fundExpenses.reduce((s, e) => s + Number(e.payload?.amount || 0), 0);

  return (
    <div className="space-y-5">
      {inchargeStrip('Store / Department Manager')}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="erp-glass-cyan rounded-2xl p-4">
          <p className="text-xs text-cyan-300 font-semibold flex items-center gap-1.5"><Package className="w-4 h-4" /> Cataloged Items</p>
          <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">{items.length}</p>
          <p className="text-[11px] text-slate-300 mt-0.5">{vendors.length} registered vendors</p>
        </div>
        <div className="erp-glass-amber rounded-2xl p-4">
          <p className="text-xs text-amber-300 font-semibold flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> Low-Stock Alerts</p>
          <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">{lowStock.length}</p>
          <p className="text-[11px] text-slate-300 mt-0.5">Items at or below reorder level</p>
        </div>
        <div className="erp-glass-emerald rounded-2xl p-4">
          <p className="text-xs text-emerald-300 font-semibold flex items-center gap-1.5"><IndianRupee className="w-4 h-4" /> Est. Inventory Value</p>
          <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">{formatMoney(estStockValue)}</p>
          <p className="text-[11px] text-slate-300 mt-0.5">Current stock valuation</p>
        </div>
        <div className="erp-glass-violet rounded-2xl p-4">
          <p className="text-xs text-violet-300 font-semibold flex items-center gap-1.5"><IndianRupee className="w-4 h-4" /> Dept Fund Spend</p>
          <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">{formatMoney(storeSpend)}</p>
          <p className="text-[11px] text-slate-300 mt-0.5">Total recorded procurement spend</p>
        </div>
      </div>

      <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-white">Stock &amp; Reorder Watchlist</h3>
        <DataTable
          data={items}
          rowKey={(i) => i.id}
          columns={[
            { key: 'name', header: 'Item', render: (i) => <b>{i.payload?.name}</b> },
            { key: 'cat', header: 'Category', render: (i) => i.payload?.category || 'General' },
            { key: 'qty', header: 'Stock', render: (i) => `${i.payload?.currentStock || 0} ${i.payload?.unit || 'pcs'}` },
            { key: 'cost', header: 'Unit Cost', render: (i) => formatMoney(i.payload?.unitPrice ?? i.payload?.unitCost ?? 0) },
            {
              key: 'st',
              header: 'Alert',
              render: (i) =>
                Number(i.payload?.currentStock || 0) <= Number(i.payload?.minStock || 5) ? (
                  <StatusBadge status="LOW" />
                ) : (
                  <StatusBadge status="OK" />
                ),
            },
          ]}
          emptyTitle="No inventory items recorded yet"
          emptyDescription="Store / Department staff add stock & vendors from their Staff Portal."
        />
      </div>
    </div>
  );
}
