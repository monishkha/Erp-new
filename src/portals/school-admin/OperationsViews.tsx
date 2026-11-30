import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  BedDouble,
  BookOpen,
  Bus,
  CalendarDays,
  Download,
  Edit3,
  FileText,
  IndianRupee,
  Package,
  Paperclip,
  Plus,
  Send,
  Sliders,
  Trash2,
  Upload,
  UserCheck,
  Utensils,
  Wallet,
} from 'lucide-react';
import {
  createSchoolRecord,
  deleteSchoolRecord,
  listSchoolSubcollection,
  tsToIso,
  updateSchoolRecord,
} from '../../lib/erpDb';
import { downloadCsv } from '../../lib/exports';
import { AttachmentItem, PortalSession, SchoolEntityDoc } from '../../lib/types';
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

export function TransportView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [buses, setBuses] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [drivers, setDrivers] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [routes, setRoutes] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [assignments, setAssignments] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [maintenance, setMaintenance] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [students, setStudents] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [customFields, setCustomFields] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [departments, setDepartments] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [fundRequests, setFundRequests] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [fundDisbursements, setFundDisbursements] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [fundExpenses, setFundExpenses] = useState<Array<SchoolEntityDoc<any>>>([]);

  const [driverForm, setDriverForm] = useState({ name: '', phone: '', licenseNo: '', licenseExpiry: '', experienceYears: '3' });
  const [editingDriver, setEditingDriver] = useState<SchoolEntityDoc<any> | null>(null);
  const [busForm, setBusForm] = useState({ busNumber: '', driverId: '', driverName: '', driverPhone: '', capacity: '40', routeId: '', custom: {} as Record<string, any> });
  const [editingBus, setEditingBus] = useState<SchoolEntityDoc<any> | null>(null);
  const [routeForm, setRouteForm] = useState({ name: '', stops: '', monthlyFee: '1500' });
  const [editingRoute, setEditingRoute] = useState<SchoolEntityDoc<any> | null>(null);
  const [assignForm, setAssignForm] = useState({ studentId: '', busId: '', stopName: '' });
  const [maintForm, setMaintForm] = useState<{ busId: string; description: string; cost: string; attachments: AttachmentItem[] }>({
    busId: '',
    description: '',
    cost: '2500',
    attachments: [],
  });
  const [galleryTarget, setGalleryTarget] = useState<{ title: string; items: AttachmentItem[] } | null>(null);
  const [delTarget, setDelTarget] = useState<{ subcollection: string; id: string; title: string; label: string } | null>(null);
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [moneyReqForm, setMoneyReqForm] = useState({ purpose: 'Diesel / Monthly Fleet Fuel & Service', requestedAmount: '15000' });
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [bs, dr, rt, as, mn, stu, cf, dep, fr, fd, fe] = await Promise.all([
        listSchoolSubcollection(session.schoolId, 'buses', authUser),
        listSchoolSubcollection(session.schoolId, 'drivers', authUser).catch(() => []),
        listSchoolSubcollection(session.schoolId, 'transport_routes', authUser),
        listSchoolSubcollection(session.schoolId, 'transport_assignments', authUser),
        listSchoolSubcollection(session.schoolId, 'transport_maintenance', authUser),
        listSchoolSubcollection(session.schoolId, 'students', authUser),
        listSchoolSubcollection(session.schoolId, 'custom_fields', authUser),
        listSchoolSubcollection(session.schoolId, 'departments', authUser).catch(() => []),
        listSchoolSubcollection(session.schoolId, 'fund_requests', authUser).catch(() => []),
        listSchoolSubcollection(session.schoolId, 'fund_disbursements', authUser).catch(() => []),
        listSchoolSubcollection(session.schoolId, 'fund_expenses', authUser).catch(() => []),
      ]);
      setBuses(bs);
      setDrivers(dr);
      setRoutes(rt);
      setAssignments(as);
      setMaintenance(mn);
      setStudents(stu.filter((s) => s.status === 'ACTIVE'));
      setCustomFields(cf);
      setDepartments(dep);
      setFundRequests(fr);
      setFundDisbursements(fd);
      setFundExpenses(fe);
    } catch (err: any) {
      notify(err?.message || 'Failed to load transport operations.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  const transportDept = departments.find((d) => /transport|bus|fleet/i.test(String(d.payload?.name || '')));
  const transportRequests = fundRequests.filter(
    (r) =>
      (transportDept && r.payload?.departmentId === transportDept.id) ||
      /transport|bus|fleet/i.test(String(r.payload?.departmentName || '')),
  );
  const transportReqIds = new Set(transportRequests.map((r) => r.id));
  const transportDisbursements = fundDisbursements.filter((d) => transportReqIds.has(d.payload?.requestId));
  const moneyReceived = transportDisbursements
    .filter((d) => d.status === 'CONFIRMED')
    .reduce((s, d) => s + Number(d.payload?.amount || 0), 0);
  const pendingConfirmCount = transportDisbursements.filter((d) => d.status === 'TRANSFERRED').length;
  const totalMaintSpend =
    maintenance.reduce((s, m) => s + Number(m.payload?.cost || 0), 0) +
    fundExpenses.filter((x) => transportReqIds.has(x.payload?.requestId)).reduce((s, x) => s + Number(x.payload?.amount || 0), 0);
  const transportBalance = moneyReceived - totalMaintSpend;

  async function saveDriver(e: React.FormEvent) {
    e.preventDefault();
    if (!driverForm.name.trim()) return;
    setBusy(true);
    try {
      const payload = {
        name: driverForm.name.trim(),
        phone: driverForm.phone.trim(),
        licenseNo: driverForm.licenseNo.trim(),
        licenseExpiry: driverForm.licenseExpiry,
        experienceYears: Math.max(0, Number(driverForm.experienceYears) || 0),
      };
      if (editingDriver) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'drivers',
          docId: editingDriver.id,
          payloadPatch: payload,
          authUser,
          auditAction: 'DRIVER_UPDATED',
          actorName: session.name,
        });
        notify('Driver details updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'drivers',
          recordType: 'driver',
          status: 'ACTIVE',
          payload,
          authUser,
          auditAction: 'DRIVER_ADDED',
          actorName: session.name,
        });
        notify('Bus driver registered.');
      }
      setEditingDriver(null);
      setDriverForm({ name: '', phone: '', licenseNo: '', licenseExpiry: '', experienceYears: '3' });
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save driver details.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function submitMoneyRequest(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(moneyReqForm.requestedAmount) || 0;
    if (amt <= 0) {
      notify('Enter a valid amount to request.', 'error');
      return;
    }
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'fund_requests',
        recordType: 'fund_request',
        status: 'PENDING',
        payload: {
          departmentId: transportDept?.id || session.departmentId || 'transport',
          departmentName: transportDept?.payload?.name || 'Transport',
          purpose: moneyReqForm.purpose.trim(),
          requestedAmount: amt,
          approvedAmount: 0,
          requestedByName: session.name,
          requestedByEmail: session.memberEmail,
        },
        authUser,
        auditAction: 'FUND_REQUEST_CREATED',
        actorName: session.name,
      });
      setReqModalOpen(false);
      setMoneyReqForm({ purpose: 'Diesel / Monthly Fleet Fuel & Service', requestedAmount: '15000' });
      await load();
      notify('Money request sent to Accounts & School Admin.');
    } catch (err: any) {
      notify(err?.message || 'Unable to send money request.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function saveRoute(e: React.FormEvent) {
    e.preventDefault();
    if (!routeForm.name.trim()) return;
    if ((Number(routeForm.monthlyFee) || 0) < 0) {
      notify('Monthly route fee cannot be negative.', 'error');
      return;
    }
    setBusy(true);
    try {
      const payload = { ...routeForm, name: routeForm.name.trim(), monthlyFee: Number(routeForm.monthlyFee) || 0 };
      if (editingRoute) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'transport_routes',
          docId: editingRoute.id,
          fullPayload: payload,
          authUser,
          auditAction: 'ROUTE_UPDATED',
          actorName: session.name,
        });
        notify('Transport route updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'transport_routes',
          recordType: 'route',
          payload,
          authUser,
        });
        notify('Transport route added.');
      }
      setEditingRoute(null);
      setRouteForm({ name: '', stops: '', monthlyFee: '1500' });
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save transport route.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function saveBus(e: React.FormEvent) {
    e.preventDefault();
    if (!busForm.busNumber.trim()) return;
    const cap = Number(busForm.capacity);
    if (!Number.isFinite(cap) || cap <= 0) {
      notify('Bus capacity must be at least 1 seat.', 'error');
      return;
    }
    setBusy(true);
    try {
      const rt = routes.find((r) => r.id === busForm.routeId);
      const drv = drivers.find((d) => d.id === busForm.driverId);
      const payload = {
        ...busForm,
        busNumber: busForm.busNumber.trim(),
        driverName: drv?.payload?.name || busForm.driverName.trim(),
        driverPhone: drv?.payload?.phone || busForm.driverPhone.trim(),
        capacity: cap,
        routeName: rt?.payload?.name || 'Unassigned',
      };
      if (editingBus) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'buses',
          docId: editingBus.id,
          fullPayload: payload,
          authUser,
          auditAction: 'BUS_UPDATED',
          actorName: session.name,
        });
        notify('Bus details updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'buses',
          recordType: 'bus',
          payload,
          authUser,
          auditAction: 'BUS_ADDED',
          actorName: session.name,
        });
        notify('Bus added to fleet.');
      }
      setEditingBus(null);
      setBusForm({ busNumber: '', driverId: '', driverName: '', driverPhone: '', capacity: '40', routeId: '', custom: {} });
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save bus.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function assignStudent(e: React.FormEvent) {
    e.preventDefault();
    const bus = buses.find((b) => b.id === assignForm.busId);
    const stu = students.find((s) => s.id === assignForm.studentId);
    if (!bus || !stu) return;
    const used = assignments.filter((a) => a.payload?.busId === bus.id && a.status === 'ACTIVE').length;
    if (used >= Number(bus.payload?.capacity || 0)) {
      notify(`Bus ${bus.payload?.busNumber} is at full capacity (${bus.payload?.capacity} seats).`, 'error');
      return;
    }
    const rt = routes.find((r) => r.id === bus.payload?.routeId);
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'transport_assignments',
        recordType: 'transport_assignment',
        payload: {
          studentId: stu.id,
          studentName: stu.payload?.name,
          busId: bus.id,
          busNumber: bus.payload?.busNumber,
          routeName: bus.payload?.routeName || rt?.payload?.name || '',
          monthlyFee: Number(rt?.payload?.monthlyFee || 0),
          stopName: assignForm.stopName.trim(),
        },
        authUser,
      });
      setAssignForm({ studentId: '', busId: '', stopName: '' });
      await load();
      notify(`${stu.payload?.name} assigned to ${bus.payload?.busNumber}.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to assign student to bus.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function addMaintenance(e: React.FormEvent) {
    e.preventDefault();
    const bus = buses.find((b) => b.id === maintForm.busId);
    if (!bus) return;
    const cost = Number(maintForm.cost);
    if (!Number.isFinite(cost) || cost <= 0) {
      notify('Maintenance / fuel cost must be greater than ₹0.', 'error');
      return;
    }
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'transport_maintenance',
        recordType: 'transport_maintenance',
        status: 'PENDING',
        payload: {
          busId: bus.id,
          busNumber: bus.payload?.busNumber,
          description: maintForm.description.trim(),
          category: maintForm.description.trim(),
          cost,
          attachments: maintForm.attachments,
          date: new Date().toISOString().slice(0, 10),
        },
        authUser,
      });
      setMaintForm({ busId: '', description: '', cost: '2500', attachments: [] });
      await load();
      notify('Maintenance / fuel expense logged with bills.');
    } catch (err: any) {
      notify(err?.message || 'Unable to log maintenance expense.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function completeMaintenance(m: SchoolEntityDoc<any>) {
    setBusy(true);
    try {
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'transport_maintenance',
        docId: m.id,
        status: 'PAID_COMPLETED',
        authUser,
      });
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'ledger_entries',
        recordType: 'ledger',
        status: 'POSTED',
        payload: {
          entryType: 'EXPENSE',
          category: 'Transport Maintenance',
          reference: m.payload?.busNumber,
          amount: Number(m.payload?.cost || 0),
          description: m.payload?.description,
          entryDate: m.payload?.date,
        },
        authUser,
      });
      await load();
      notify('Maintenance completed & posted to ledger.');
    } catch (err: any) {
      notify(err?.message || 'Unable to complete maintenance payment.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteTransportRecord() {
    if (!delTarget) return;
    setBusy(true);
    try {
      await deleteSchoolRecord({
        schoolId: session.schoolId,
        subcollection: delTarget.subcollection,
        docId: delTarget.id,
        authUser,
      });
      const label = delTarget.label;
      setDelTarget(null);
      await load();
      notify(`${label} deleted.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to delete record.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Transport Cashflow & Money Request Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="erp-glass-emerald rounded-2xl p-4">
          <span className="text-xs text-emerald-300 font-semibold flex items-center gap-1.5">
            <Wallet className="w-4 h-4" /> Money Received (Accounts)
          </span>
          <p className="text-2xl font-extrabold text-white tabular-nums mt-1">{formatMoney(moneyReceived)}</p>
          <p className="text-[11px] text-slate-300 mt-0.5">
            {pendingConfirmCount > 0 ? `${pendingConfirmCount} transfer awaiting confirmation` : `${drivers.length} drivers · ${buses.length} buses`}
          </p>
        </div>
        <div className="erp-glass-amber rounded-2xl p-4">
          <span className="text-xs text-amber-300 font-semibold flex items-center gap-1.5">
            <IndianRupee className="w-4 h-4" /> Fuel &amp; Repair Spend
          </span>
          <p className="text-2xl font-extrabold text-white tabular-nums mt-1">{formatMoney(totalMaintSpend)}</p>
          <p className="text-[11px] text-slate-300 mt-0.5">{maintenance.length} service &amp; fuel logs</p>
        </div>
        <div className="erp-glass-cyan rounded-2xl p-4">
          <span className="text-xs text-cyan-300 font-semibold">Department Cash Balance</span>
          <p className={`text-2xl font-extrabold tabular-nums mt-1 ${transportBalance >= 0 ? 'text-white' : 'text-rose-300'}`}>
            {formatMoney(transportBalance)}
          </p>
          <p className="text-[11px] text-slate-300 mt-0.5">Received minus logged fleet spend</p>
        </div>
        <div className="erp-glass rounded-2xl p-4 flex flex-col justify-between gap-2">
          <div>
            <p className="text-xs text-slate-300 font-semibold">Need Fuel or Repair Budget?</p>
            <p className="text-[11px] text-slate-400">Request goes directly to Accounts / Admin.</p>
          </div>
          <button type="button" onClick={() => setReqModalOpen(true)} className="erp-btn-primary text-xs w-full">
            <Send className="w-3.5 h-3.5" /> Request Money
          </button>
        </div>
      </div>

      {/* Pending Disbursement Confirmations for Transport */}
      {transportDisbursements.some((d) => d.status === 'TRANSFERRED') && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/35 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-emerald-300">Incoming Fund Transfer Ready to Confirm</p>
            <p className="text-xs text-slate-300">Confirm receipt so Accounts and Transport balances stay reconciled.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {transportDisbursements
              .filter((d) => d.status === 'TRANSFERRED')
              .map((d) => (
                <button
                  key={d.id}
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await updateSchoolRecord({
                        schoolId: session.schoolId,
                        subcollection: 'fund_disbursements',
                        docId: d.id,
                        status: 'CONFIRMED',
                        payloadPatch: { confirmedBy: session.name, confirmedAt: new Date().toISOString() },
                        authUser,
                      });
                      await load();
                      notify(`Confirmed receipt of ${formatMoney(d.payload?.amount)} (UTR: ${d.payload?.utr}).`);
                    } catch (err: any) {
                      notify(err?.message || 'Unable to confirm transfer.', 'error');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="erp-btn-primary text-xs"
                >
                  Confirm {formatMoney(d.payload?.amount)} ({d.payload?.utr})
                </button>
              ))}
          </div>
        </div>
      )}

      {/* Drivers Registry + Route + Bus + Assign Rider */}
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-4 gap-4">
        <form onSubmit={saveDriver} className="erp-glass rounded-2xl p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-400" /> {editingDriver ? 'Edit Driver' : 'Add Bus Driver'}
          </h3>
          <input className="erp-input" required placeholder="Driver Full Name *" value={driverForm.name} onChange={(e) => setDriverForm({ ...driverForm, name: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <input className="erp-input" required placeholder="Phone *" value={driverForm.phone} onChange={(e) => setDriverForm({ ...driverForm, phone: e.target.value })} />
            <input type="number" className="erp-input" placeholder="Exp (yrs)" value={driverForm.experienceYears} onChange={(e) => setDriverForm({ ...driverForm, experienceYears: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input className="erp-input" required placeholder="DL Number *" value={driverForm.licenseNo} onChange={(e) => setDriverForm({ ...driverForm, licenseNo: e.target.value })} />
            <input type="date" className="erp-input" title="License Expiry" value={driverForm.licenseExpiry} onChange={(e) => setDriverForm({ ...driverForm, licenseExpiry: e.target.value })} />
          </div>
          <div className="flex gap-2">
            {editingDriver && (
              <button
                type="button"
                onClick={() => {
                  setEditingDriver(null);
                  setDriverForm({ name: '', phone: '', licenseNo: '', licenseExpiry: '', experienceYears: '3' });
                }}
                className="erp-btn-secondary flex-1 text-xs"
              >
                Cancel
              </button>
            )}
            <button type="submit" disabled={busy} className="erp-btn-primary flex-1 text-xs">
              {editingDriver ? 'Update Driver' : 'Save Driver'}
            </button>
          </div>
        </form>

        <form onSubmit={saveRoute} className="erp-glass rounded-2xl p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Bus className="w-4 h-4 text-cyan-400" /> {editingRoute ? 'Edit Route' : 'Add Route'}
          </h3>
          <input className="erp-input" required placeholder="Route Name" value={routeForm.name} onChange={(e) => setRouteForm({ ...routeForm, name: e.target.value })} />
          <input className="erp-input" placeholder="Stops (comma separated)" value={routeForm.stops} onChange={(e) => setRouteForm({ ...routeForm, stops: e.target.value })} />
          <input type="number" min={0} className="erp-input" placeholder="Monthly Fee ₹" value={routeForm.monthlyFee} onChange={(e) => setRouteForm({ ...routeForm, monthlyFee: e.target.value })} />
          <div className="flex gap-2">
            {editingRoute && (
              <button
                type="button"
                onClick={() => {
                  setEditingRoute(null);
                  setRouteForm({ name: '', stops: '', monthlyFee: '1500' });
                }}
                className="erp-btn-secondary flex-1 text-xs"
              >
                Cancel
              </button>
            )}
            <button type="submit" disabled={busy} className="erp-btn-primary flex-1 text-xs">
              {editingRoute ? 'Update Route' : 'Save Route'}
            </button>
          </div>
        </form>

        <form onSubmit={saveBus} className="erp-glass rounded-2xl p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-white">{editingBus ? 'Edit Bus' : 'Register Bus & Assign Driver'}</h3>
          <input className="erp-input" required placeholder="Bus Number (e.g. RJ14-PB-1024)" value={busForm.busNumber} onChange={(e) => setBusForm({ ...busForm, busNumber: e.target.value })} />
          <select
            className="erp-input"
            value={busForm.driverId}
            onChange={(e) => {
              const id = e.target.value;
              const drv = drivers.find((d) => d.id === id);
              setBusForm({
                ...busForm,
                driverId: id,
                driverName: drv?.payload?.name || busForm.driverName,
                driverPhone: drv?.payload?.phone || busForm.driverPhone,
              });
            }}
          >
            <option value="">Select Registered Driver (or type below)</option>
            {drivers.filter((d) => d.status === 'ACTIVE').map((d) => (
              <option key={d.id} value={d.id}>{d.payload?.name} ({d.payload?.licenseNo})</option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input className="erp-input" required placeholder="Driver Name" value={busForm.driverName} onChange={(e) => setBusForm({ ...busForm, driverName: e.target.value })} />
            <input className="erp-input" placeholder="Driver Phone" value={busForm.driverPhone} onChange={(e) => setBusForm({ ...busForm, driverPhone: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="number" min={1} className="erp-input" placeholder="Seats" value={busForm.capacity} onChange={(e) => setBusForm({ ...busForm, capacity: e.target.value })} />
            <select className="erp-input" value={busForm.routeId} onChange={(e) => setBusForm({ ...busForm, routeId: e.target.value })}>
              <option value="">Route…</option>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>{r.payload?.name}</option>
              ))}
            </select>
          </div>
          <CustomFieldInputs fields={customFields} entityType="bus" values={busForm.custom} onChange={(custom) => setBusForm({ ...busForm, custom })} />
          <div className="flex gap-2">
            {editingBus && (
              <button
                type="button"
                onClick={() => {
                  setEditingBus(null);
                  setBusForm({ busNumber: '', driverId: '', driverName: '', driverPhone: '', capacity: '40', routeId: '', custom: {} });
                }}
                className="erp-btn-secondary flex-1 text-xs"
              >
                Cancel
              </button>
            )}
            <button type="submit" disabled={busy} className="erp-btn-primary flex-1 text-xs">
              {editingBus ? 'Update Bus' : 'Add Bus'}
            </button>
          </div>
        </form>

        <form onSubmit={assignStudent} className="erp-glass rounded-2xl p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-white">Assign Student to Bus</h3>
          <select className="erp-input" required value={assignForm.studentId} onChange={(e) => setAssignForm({ ...assignForm, studentId: e.target.value })}>
            <option value="">Select Student *</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>{s.payload?.name} ({s.payload?.className || ''})</option>
            ))}
          </select>
          <select className="erp-input" required value={assignForm.busId} onChange={(e) => setAssignForm({ ...assignForm, busId: e.target.value })}>
            <option value="">Select Bus *</option>
            {buses.map((b) => (
              <option key={b.id} value={b.id}>{b.payload?.busNumber} (Cap: {b.payload?.capacity})</option>
            ))}
          </select>
          <input className="erp-input" required placeholder="Pickup Stop" value={assignForm.stopName} onChange={(e) => setAssignForm({ ...assignForm, stopName: e.target.value })} />
          <button type="submit" disabled={busy} className="erp-btn-primary w-full text-xs">Assign Rider</button>
        </form>
      </div>

      {/* Drivers Table + Fleet Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="erp-glass rounded-2xl p-4">
          <h3 className="text-sm font-bold text-white mb-3">Driver Registry ({drivers.length})</h3>
          <DataTable
            data={drivers}
            rowKey={(r) => r.id}
            columns={[
              {
                key: 'drv',
                header: 'Driver',
                render: (r) => (
                  <div>
                    <b className="text-white">{r.payload?.name}</b>
                    <p className="text-[11px] text-slate-400">{r.payload?.phone} · {r.payload?.experienceYears || 0} yrs exp</p>
                  </div>
                ),
              },
              {
                key: 'dl',
                header: 'License #',
                render: (r) => (
                  <div>
                    <span className="font-mono text-xs text-cyan-300">{r.payload?.licenseNo || '—'}</span>
                    {r.payload?.licenseExpiry && <p className="text-[10px] text-slate-400">Exp: {r.payload.licenseExpiry}</p>}
                  </div>
                ),
              },
              {
                key: 'act',
                header: 'Actions',
                render: (r) => (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDriver(r);
                        setDriverForm({
                          name: r.payload?.name || '',
                          phone: r.payload?.phone || '',
                          licenseNo: r.payload?.licenseNo || '',
                          licenseExpiry: r.payload?.licenseExpiry || '',
                          experienceYears: String(r.payload?.experienceYears ?? 3),
                        });
                      }}
                      className="p-1.5 rounded-lg border border-[#2a528a] text-sky-300"
                      title="Edit Driver"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDelTarget({
                          subcollection: 'drivers',
                          id: r.id,
                          title: 'Delete Driver?',
                          label: `Driver "${r.payload?.name}"`,
                        })
                      }
                      className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                      title="Delete Driver"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ),
              },
            ]}
            emptyTitle="No drivers added yet"
            emptyDescription="Add bus drivers with phone and DL details to assign them to buses."
          />
        </div>

        <div className="erp-glass rounded-2xl p-4">
          <h3 className="text-sm font-bold text-white mb-3">Fleet &amp; Capacity ({buses.length})</h3>
          <DataTable
            data={buses}
            rowKey={(r) => r.id}
            columns={[
              { key: 'num', header: 'Bus', render: (r) => <b>{r.payload?.busNumber}</b> },
              { key: 'drv', header: 'Driver', render: (r) => `${r.payload?.driverName} (${r.payload?.driverPhone || ''})` },
              { key: 'rt', header: 'Route', render: (r) => r.payload?.routeName },
              {
                key: 'cap',
                header: 'Occupancy',
                render: (r) => `${assignments.filter((a) => a.payload?.busId === r.id && a.status === 'ACTIVE').length} / ${r.payload?.capacity}`,
              },
              {
                key: 'act',
                header: 'Actions',
                render: (r) => (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBus(r);
                        setBusForm({
                          busNumber: r.payload?.busNumber || '',
                          driverId: r.payload?.driverId || '',
                          driverName: r.payload?.driverName || '',
                          driverPhone: r.payload?.driverPhone || '',
                          capacity: String(r.payload?.capacity ?? 40),
                          routeId: r.payload?.routeId || '',
                          custom: r.payload?.custom || {},
                        });
                      }}
                      className="p-1.5 rounded-lg border border-[#2a528a] text-sky-300"
                      title="Edit Bus"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDelTarget({
                          subcollection: 'buses',
                          id: r.id,
                          title: 'Delete Bus?',
                          label: `Bus "${r.payload?.busNumber}"`,
                        })
                      }
                      className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                      title="Delete Bus"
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

      {/* Routes Directory & Student Bus Riders */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="erp-glass rounded-2xl p-4">
          <h3 className="text-sm font-bold text-white mb-3">Routes &amp; Tariffs ({routes.length})</h3>
          <DataTable
            data={routes}
            rowKey={(r) => r.id}
            columns={[
              { key: 'name', header: 'Route', render: (r) => <b>{r.payload?.name}</b> },
              { key: 'stops', header: 'Stops', render: (r) => <span className="text-xs text-slate-300">{r.payload?.stops || '—'}</span> },
              { key: 'fee', header: 'Monthly Fee', render: (r) => <span className="tabular-nums text-emerald-300">{formatMoney(r.payload?.monthlyFee)}</span> },
              {
                key: 'act',
                header: 'Actions',
                render: (r) => (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRoute(r);
                        setRouteForm({
                          name: r.payload?.name || '',
                          stops: r.payload?.stops || '',
                          monthlyFee: String(r.payload?.monthlyFee ?? 1500),
                        });
                      }}
                      className="p-1.5 rounded-lg border border-[#2a528a] text-sky-300"
                      title="Edit Route"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDelTarget({
                          subcollection: 'transport_routes',
                          id: r.id,
                          title: 'Delete Route?',
                          label: `Route "${r.payload?.name}"`,
                        })
                      }
                      className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                      title="Delete Route"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ),
              },
            ]}
          />
        </div>

        <div className="erp-glass rounded-2xl p-4">
          <h3 className="text-sm font-bold text-white mb-3">Assigned Student Riders ({assignments.length})</h3>
          <DataTable
            data={assignments}
            rowKey={(r) => r.id}
            columns={[
              { key: 'stu', header: 'Student', render: (r) => <b>{r.payload?.studentName}</b> },
              { key: 'bus', header: 'Bus / Route', render: (r) => `${r.payload?.busNumber} · ${r.payload?.routeName || ''}` },
              { key: 'stop', header: 'Pickup Stop', render: (r) => r.payload?.stopName || '—' },
              {
                key: 'act',
                header: '',
                render: (r) => (
                  <button
                    type="button"
                    onClick={() =>
                      setDelTarget({
                        subcollection: 'transport_assignments',
                        id: r.id,
                        title: 'Remove Bus Rider?',
                        label: `Bus assignment for "${r.payload?.studentName}"`,
                      })
                    }
                    className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                    title="Remove rider"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                ),
              },
            ]}
          />
        </div>
      </div>

      {/* Fuel / Repair Expense Form with Multi-Bill Upload + Maintenance Table */}
      <div className="erp-glass rounded-2xl p-4 space-y-4">
        <form onSubmit={addMaintenance} className="space-y-3">
          <h3 className="text-sm font-bold text-white">Log Fuel / Repair Expense with Bills</h3>
          <div className="flex flex-wrap gap-2">
            <select className="erp-input w-full sm:!w-44" required value={maintForm.busId} onChange={(e) => setMaintForm({ ...maintForm, busId: e.target.value })}>
              <option value="">Select Bus *</option>
              {buses.map((b) => (
                <option key={b.id} value={b.id}>{b.payload?.busNumber}</option>
              ))}
            </select>
            <input className="erp-input w-full sm:!flex-1 sm:min-w-[180px]" required placeholder="Fuel / Repair / Tyre Service Note *" value={maintForm.description} onChange={(e) => setMaintForm({ ...maintForm, description: e.target.value })} />
            <input type="number" min={1} className="erp-input w-full sm:!w-28" required placeholder="Cost ₹" value={maintForm.cost} onChange={(e) => setMaintForm({ ...maintForm, cost: e.target.value })} />
            <button type="submit" disabled={busy} className="erp-btn-primary text-xs w-full sm:w-auto">Log Expense</button>
          </div>
          <MultiAttachmentInput
            attachments={maintForm.attachments}
            onChange={(attachments) => setMaintForm({ ...maintForm, attachments })}
            presetCategories={['Fuel Bill', 'Repair Invoice', 'Toll / Permit', 'Receipt']}
            title="Attach Fuel / Repair Bills"
          />
        </form>

        <DataTable
          data={maintenance}
          rowKey={(r) => r.id}
          columns={[
            { key: 'bus', header: 'Bus', render: (r) => <b>{r.payload?.busNumber}</b> },
            { key: 'desc', header: 'Work / Fuel', render: (r) => r.payload?.description },
            { key: 'cost', header: 'Cost', render: (r) => <b className="tabular-nums text-amber-300">{formatMoney(r.payload?.cost)}</b> },
            {
              key: 'bills',
              header: 'Bills',
              render: (r) => {
                const atts: AttachmentItem[] = Array.isArray(r.payload?.attachments) ? r.payload.attachments : [];
                return atts.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setGalleryTarget({ title: `${r.payload?.busNumber} — Fuel / Repair Bills`, items: atts })}
                    className="inline-flex items-center gap-1 text-xs text-cyan-300 underline"
                  >
                    <Paperclip className="w-3 h-3" /> {atts.length} bill(s)
                  </button>
                ) : (
                  <span className="text-xs text-slate-500">—</span>
                );
              },
            },
            {
              key: 'act',
              header: 'Status & Actions',
              render: (r) => (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {r.status === 'PENDING' ? (
                    <button type="button" disabled={busy} onClick={() => completeMaintenance(r)} className="erp-btn-primary text-[11px] !py-1 !px-2">
                      Pay &amp; Complete
                    </button>
                  ) : (
                    <StatusBadge status={r.status || 'COMPLETED'} />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setDelTarget({
                        subcollection: 'transport_maintenance',
                        id: r.id,
                        title: 'Delete Maintenance Log?',
                        label: `Maintenance log "${r.payload?.description}"`,
                      })
                    }
                    className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                    title="Delete log"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ),
            },
          ]}
        />
      </div>

      <Modal open={reqModalOpen} title="Request Transport Funds" subtitle="Sent to Accounts & School Admin" onClose={() => setReqModalOpen(false)} maxWidth="max-w-md">
        <form onSubmit={submitMoneyRequest} className="space-y-3">
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Purpose / Requirement *</span>
            <input required className="erp-input" value={moneyReqForm.purpose} onChange={(e) => setMoneyReqForm({ ...moneyReqForm, purpose: e.target.value })} />
          </label>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Requested Amount (₹) *</span>
            <input type="number" required min={100} className="erp-input" value={moneyReqForm.requestedAmount} onChange={(e) => setMoneyReqForm({ ...moneyReqForm, requestedAmount: e.target.value })} />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setReqModalOpen(false)} className="erp-btn-secondary">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary">Send Request</button>
          </div>
        </form>
      </Modal>

      <AttachmentGalleryModal
        open={Boolean(galleryTarget)}
        title={galleryTarget?.title || 'Bills'}
        attachments={galleryTarget?.items || []}
        onClose={() => setGalleryTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(delTarget)}
        title={delTarget?.title || 'Confirm Delete'}
        message={`Permanently delete ${delTarget?.label}?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={confirmDeleteTransportRecord}
        onCancel={() => setDelTarget(null)}
      />
    </div>
  );
}

export function HostelView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [buildings, setBuildings] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [rooms, setRooms] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [allocations, setAllocations] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [complaints, setComplaints] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [students, setStudents] = useState<Array<SchoolEntityDoc<any>>>([]);

  const [bldName, setBldName] = useState('');
  const [roomForm, setRoomForm] = useState({ buildingId: '', roomNo: '', capacity: '4', monthlyFee: '4500' });
  const [editingRoom, setEditingRoom] = useState<SchoolEntityDoc<any> | null>(null);
  const [allocForm, setAllocForm] = useState({ studentId: '', roomId: '' });
  const [compForm, setCompForm] = useState({ title: '', roomNo: '' });
  const [delTarget, setDelTarget] = useState<{ subcollection: string; id: string; title: string; label: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [bl, rm, al, cm, stu] = await Promise.all([
        listSchoolSubcollection(session.schoolId, 'hostel_buildings', authUser),
        listSchoolSubcollection(session.schoolId, 'hostel_rooms', authUser),
        listSchoolSubcollection(session.schoolId, 'hostel_allocations', authUser),
        listSchoolSubcollection(session.schoolId, 'hostel_complaints', authUser),
        listSchoolSubcollection(session.schoolId, 'students', authUser),
      ]);
      setBuildings(bl);
      setRooms(rm);
      setAllocations(al);
      setComplaints(cm);
      setStudents(stu.filter((s) => s.status === 'ACTIVE'));
    } catch (err: any) {
      notify(err?.message || 'Failed to load hostel data.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  async function addBuilding(e: React.FormEvent) {
    e.preventDefault();
    if (!bldName.trim()) return;
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'hostel_buildings',
        recordType: 'hostel_building',
        payload: { name: bldName.trim() },
        authUser,
      });
      setBldName('');
      await load();
      notify('Hostel building added.');
    } catch (err: any) {
      notify(err?.message || 'Unable to add hostel building.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function saveRoom(e: React.FormEvent) {
    e.preventDefault();
    const cap = Number(roomForm.capacity);
    const fee = Number(roomForm.monthlyFee);
    if (!Number.isFinite(cap) || cap <= 0) {
      notify('Room bed capacity must be at least 1.', 'error');
      return;
    }
    if (!Number.isFinite(fee) || fee < 0) {
      notify('Monthly room fee cannot be negative.', 'error');
      return;
    }
    setBusy(true);
    try {
      const bld = buildings.find((b) => b.id === roomForm.buildingId);
      const payload = {
        ...roomForm,
        roomNo: roomForm.roomNo.trim(),
        buildingName: bld?.payload?.name || 'Main Block',
        capacity: cap,
        monthlyFee: fee,
      };
      if (editingRoom) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'hostel_rooms',
          docId: editingRoom.id,
          fullPayload: payload,
          authUser,
        });
        notify('Hostel room updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'hostel_rooms',
          recordType: 'hostel_room',
          payload,
          authUser,
        });
        notify('Hostel room added.');
      }
      setEditingRoom(null);
      setRoomForm({ buildingId: '', roomNo: '', capacity: '4', monthlyFee: '4500' });
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save hostel room.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function allocateBed(e: React.FormEvent) {
    e.preventDefault();
    const rm = rooms.find((r) => r.id === allocForm.roomId);
    const stu = students.find((s) => s.id === allocForm.studentId);
    if (!rm || !stu) return;
    const occupied = allocations.filter((a) => a.payload?.roomId === rm.id && a.status === 'ACTIVE').length;
    if (occupied >= Number(rm.payload?.capacity || 0)) {
      notify(`Room ${rm.payload?.roomNo} is full (${rm.payload?.capacity} beds).`, 'error');
      return;
    }
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'hostel_allocations',
        recordType: 'hostel_allocation',
        payload: {
          studentId: stu.id,
          studentName: stu.payload?.name,
          roomId: rm.id,
          roomNo: rm.payload?.roomNo,
          buildingName: rm.payload?.buildingName,
          monthlyFee: rm.payload?.monthlyFee,
          guardianEmail: stu.payload?.guardianEmail || '',
        },
        authUser,
      });
      setAllocForm({ studentId: '', roomId: '' });
      await load();
      notify(`${stu.payload?.name} allocated to Room ${rm.payload?.roomNo}.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to allocate hostel bed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function generateMonthlyCharges() {
    const active = allocations.filter((a) => a.status === 'ACTIVE');
    if (!active.length) {
      notify('No active hostel residents to charge.', 'error');
      return;
    }
    setBusy(true);
    try {
      const month = new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      for (const a of active) {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'fees',
          recordType: 'fee',
          status: 'PENDING',
          userEmail: a.payload?.guardianEmail || null,
          payload: {
            studentId: a.payload?.studentId,
            studentName: a.payload?.studentName,
            guardianEmail: a.payload?.guardianEmail || '',
            title: `Hostel Fee (${month}) — Room ${a.payload?.roomNo}`,
            amount: Number(a.payload?.monthlyFee || 0),
            paidAmount: 0,
            dueDate: new Date().toISOString().slice(0, 10),
          },
          authUser,
        });
      }
      notify(`Generated hostel fee demands for ${active.length} residents.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to generate hostel fee demands.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function addComplaint(e: React.FormEvent) {
    e.preventDefault();
    if (!compForm.title.trim()) return;
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'hostel_complaints',
        recordType: 'hostel_complaint',
        status: 'OPEN',
        payload: { ...compForm, title: compForm.title.trim(), reportedBy: session.name },
        authUser,
      });
      setCompForm({ title: '', roomNo: '' });
      await load();
      notify('Hostel complaint logged.');
    } catch (err: any) {
      notify(err?.message || 'Unable to log complaint.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteHostelRecord() {
    if (!delTarget) return;
    setBusy(true);
    try {
      await deleteSchoolRecord({
        schoolId: session.schoolId,
        subcollection: delTarget.subcollection,
        docId: delTarget.id,
        authUser,
      });
      const label = delTarget.label;
      setDelTarget(null);
      await load();
      notify(`${label} removed.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to remove record.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={addBuilding} className="erp-glass rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2"><BedDouble className="w-4 h-4 text-violet-400" /> Add Building</h3>
          <input className="erp-input" required placeholder="Building Name (e.g. Boys Block A)" value={bldName} onChange={(e) => setBldName(e.target.value)} />
          <button type="submit" disabled={busy} className="erp-btn-primary w-full">Save Building</button>
          <p className="text-xs text-slate-400">{buildings.length} buildings configured</p>
        </form>

        <form onSubmit={saveRoom} className="erp-glass rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-white">{editingRoom ? 'Edit Room & Beds' : 'Add Room & Beds'}</h3>
          <select className="erp-input" value={roomForm.buildingId} onChange={(e) => setRoomForm({ ...roomForm, buildingId: e.target.value })}>
            <option value="">Main Block</option>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>{b.payload?.name}</option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-2">
            <input className="erp-input" required placeholder="Room #" value={roomForm.roomNo} onChange={(e) => setRoomForm({ ...roomForm, roomNo: e.target.value })} />
            <input type="number" min={1} className="erp-input" placeholder="Beds" value={roomForm.capacity} onChange={(e) => setRoomForm({ ...roomForm, capacity: e.target.value })} />
            <input type="number" min={0} className="erp-input" placeholder="Fee ₹" value={roomForm.monthlyFee} onChange={(e) => setRoomForm({ ...roomForm, monthlyFee: e.target.value })} />
          </div>
          <div className="flex gap-2">
            {editingRoom && (
              <button
                type="button"
                onClick={() => {
                  setEditingRoom(null);
                  setRoomForm({ buildingId: '', roomNo: '', capacity: '4', monthlyFee: '4500' });
                }}
                className="erp-btn-secondary flex-1 text-xs"
              >
                Cancel
              </button>
            )}
            <button type="submit" disabled={busy} className="erp-btn-primary flex-1">{editingRoom ? 'Update Room' : 'Add Room'}</button>
          </div>
        </form>

        <form onSubmit={allocateBed} className="erp-glass rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-white">Allocate Bed</h3>
          <select className="erp-input" required value={allocForm.studentId} onChange={(e) => setAllocForm({ ...allocForm, studentId: e.target.value })}>
            <option value="">Select Student *</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>{s.payload?.name}</option>
            ))}
          </select>
          <select className="erp-input" required value={allocForm.roomId} onChange={(e) => setAllocForm({ ...allocForm, roomId: e.target.value })}>
            <option value="">Select Room *</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>{r.payload?.buildingName} — Room {r.payload?.roomNo} ({r.payload?.capacity} beds)</option>
            ))}
          </select>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="erp-btn-primary flex-1">Allocate</button>
            <button type="button" disabled={busy} onClick={generateMonthlyCharges} className="erp-btn-secondary text-xs">Bill All</button>
          </div>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="erp-glass rounded-2xl p-4">
          <h3 className="text-sm font-bold text-white mb-3">Hostel Rooms ({rooms.length})</h3>
          <DataTable
            data={rooms}
            rowKey={(r) => r.id}
            columns={[
              { key: 'bld', header: 'Building', render: (r) => r.payload?.buildingName },
              { key: 'rm', header: 'Room', render: (r) => <b>{r.payload?.roomNo}</b> },
              { key: 'fee', header: 'Monthly Fee', render: (r) => formatMoney(r.payload?.monthlyFee) },
              {
                key: 'occ',
                header: 'Beds Used',
                render: (r) => `${allocations.filter((a) => a.payload?.roomId === r.id && a.status === 'ACTIVE').length} / ${r.payload?.capacity}`,
              },
              {
                key: 'act',
                header: 'Actions',
                render: (r) => (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRoom(r);
                        setRoomForm({
                          buildingId: r.payload?.buildingId || '',
                          roomNo: r.payload?.roomNo || '',
                          capacity: String(r.payload?.capacity ?? 4),
                          monthlyFee: String(r.payload?.monthlyFee ?? 4500),
                        });
                      }}
                      className="p-1.5 rounded-lg border border-[#2a528a] text-sky-300"
                      title="Edit Room"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDelTarget({
                          subcollection: 'hostel_rooms',
                          id: r.id,
                          title: 'Delete Hostel Room?',
                          label: `Room ${r.payload?.roomNo}`,
                        })
                      }
                      className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                      title="Delete Room"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ),
              },
            ]}
          />
        </div>

        <div className="erp-glass rounded-2xl p-4">
          <h3 className="text-sm font-bold text-white mb-3">Hostel Residents ({allocations.length})</h3>
          <DataTable
            data={allocations}
            rowKey={(r) => r.id}
            columns={[
              { key: 'stu', header: 'Student', render: (r) => <b>{r.payload?.studentName}</b> },
              { key: 'rm', header: 'Room', render: (r) => `${r.payload?.buildingName || ''} · ${r.payload?.roomNo}` },
              { key: 'fee', header: 'Fee', render: (r) => <span className="tabular-nums">{formatMoney(r.payload?.monthlyFee)}</span> },
              {
                key: 'act',
                header: '',
                render: (r) => (
                  <button
                    type="button"
                    onClick={() =>
                      setDelTarget({
                        subcollection: 'hostel_allocations',
                        id: r.id,
                        title: 'Vacate Hostel Bed?',
                        label: `Bed allocation for "${r.payload?.studentName}"`,
                      })
                    }
                    className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                    title="Vacate bed"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                ),
              },
            ]}
          />
        </div>
      </div>

      <div className="erp-glass rounded-2xl p-4 space-y-3">
        <form onSubmit={addComplaint} className="flex flex-wrap sm:flex-nowrap gap-2">
          <input className="erp-input w-full sm:!w-28" placeholder="Room #" value={compForm.roomNo} onChange={(e) => setCompForm({ ...compForm, roomNo: e.target.value })} />
          <input className="erp-input w-full sm:flex-1" required placeholder="Maintenance / Hostel Complaint…" value={compForm.title} onChange={(e) => setCompForm({ ...compForm, title: e.target.value })} />
          <button type="submit" disabled={busy} className="erp-btn-primary text-xs w-full sm:w-auto">Log Complaint</button>
        </form>
        <DataTable
          data={complaints}
          rowKey={(r) => r.id}
          columns={[
            { key: 'rm', header: 'Room', render: (r) => r.payload?.roomNo || '—' },
            { key: 'title', header: 'Issue', render: (r) => r.payload?.title },
            {
              key: 'act',
              header: 'Status & Actions',
              render: (r) => (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {r.status === 'OPEN' ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await updateSchoolRecord({ schoolId: session.schoolId, subcollection: 'hostel_complaints', docId: r.id, status: 'RESOLVED', authUser });
                          await load();
                          notify('Complaint marked resolved.');
                        } catch (err: any) {
                          notify(err?.message || 'Unable to resolve complaint.', 'error');
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="erp-btn-primary text-[11px] !py-1 !px-2"
                    >
                      Resolve
                    </button>
                  ) : (
                    <StatusBadge status="RESOLVED" />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setDelTarget({
                        subcollection: 'hostel_complaints',
                        id: r.id,
                        title: 'Delete Complaint?',
                        label: `Complaint "${r.payload?.title}"`,
                      })
                    }
                    className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                    title="Delete complaint"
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
        open={Boolean(delTarget)}
        title={delTarget?.title || 'Confirm Remove'}
        message={`Permanently remove ${delTarget?.label}?`}
        confirmLabel="Remove"
        danger
        busy={busy}
        onConfirm={confirmDeleteHostelRecord}
        onCancel={() => setDelTarget(null)}
      />
    </div>
  );
}

export function LibraryView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [books, setBooks] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [loans, setLoans] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [students, setStudents] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [bookForm, setBookForm] = useState({ title: '', author: '', isbn: '', totalCopies: '5' });
  const [editingBook, setEditingBook] = useState<SchoolEntityDoc<any> | null>(null);
  const [delBook, setDelBook] = useState<SchoolEntityDoc<any> | null>(null);
  const [issueForm, setIssueForm] = useState({ bookId: '', studentId: '', dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10) });
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [bk, ln, st] = await Promise.all([
        listSchoolSubcollection(session.schoolId, 'library_books', authUser),
        listSchoolSubcollection(session.schoolId, 'library_loans', authUser),
        listSchoolSubcollection(session.schoolId, 'students', authUser),
      ]);
      setBooks(bk);
      setLoans(ln);
      setStudents(st.filter((s) => s.status === 'ACTIVE'));
    } catch (err: any) {
      notify(err?.message || 'Failed to load library catalog.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  async function saveBook(e: React.FormEvent) {
    e.preventDefault();
    const copies = Number(bookForm.totalCopies);
    if (!Number.isFinite(copies) || copies <= 0) {
      notify('Total copies must be at least 1.', 'error');
      return;
    }
    setBusy(true);
    try {
      if (editingBook) {
        const oldTotal = Number(editingBook.payload?.totalCopies || 0);
        const oldAvail = Number(editingBook.payload?.availableCopies || 0);
        const issuedCount = Math.max(0, oldTotal - oldAvail);
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'library_books',
          docId: editingBook.id,
          payloadPatch: {
            title: bookForm.title.trim(),
            author: bookForm.author.trim(),
            isbn: bookForm.isbn.trim(),
            totalCopies: copies,
            availableCopies: Math.max(0, copies - issuedCount),
          },
          authUser,
        });
        notify('Book details updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'library_books',
          recordType: 'library_book',
          payload: {
            title: bookForm.title.trim(),
            author: bookForm.author.trim(),
            isbn: bookForm.isbn.trim(),
            totalCopies: copies,
            availableCopies: copies,
          },
          authUser,
        });
        notify('Book added to catalog.');
      }
      setEditingBook(null);
      setBookForm({ title: '', author: '', isbn: '', totalCopies: '5' });
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save book.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function issueBook(e: React.FormEvent) {
    e.preventDefault();
    const bk = books.find((b) => b.id === issueForm.bookId);
    const stu = students.find((s) => s.id === issueForm.studentId);
    if (!bk || !stu) return;
    const avail = Number(bk.payload?.availableCopies || 0);
    if (avail <= 0) {
      notify('No copies available to issue.', 'error');
      return;
    }
    setBusy(true);
    try {
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'library_books',
        docId: bk.id,
        payloadPatch: { availableCopies: avail - 1 },
        authUser,
      });
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'library_loans',
        recordType: 'library_loan',
        status: 'ISSUED',
        payload: {
          bookId: bk.id,
          bookTitle: bk.payload?.title,
          studentId: stu.id,
          studentName: stu.payload?.name,
          dueDate: issueForm.dueDate,
          fine: 0,
        },
        authUser,
      });
      await load();
      notify(`Issued "${bk.payload?.title}" to ${stu.payload?.name}.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to issue book.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function returnBook(ln: SchoolEntityDoc<any>) {
    setBusy(true);
    try {
      const bk = books.find((b) => b.id === ln.payload?.bookId);
      const daysOverdue = Math.max(0, Math.floor((Date.now() - new Date(ln.payload?.dueDate).getTime()) / 86400000));
      const fine = daysOverdue * 10;
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'library_loans',
        docId: ln.id,
        status: 'RETURNED',
        payloadPatch: { returnedAt: new Date().toISOString().slice(0, 10), fine },
        authUser,
      });
      if (bk) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'library_books',
          docId: bk.id,
          payloadPatch: { availableCopies: Number(bk.payload?.availableCopies || 0) + 1 },
          authUser,
        });
      }
      await load();
      notify(fine > 0 ? `Book returned with ₹${fine} overdue fine.` : 'Book returned.');
    } catch (err: any) {
      notify(err?.message || 'Unable to process book return.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={saveBook} className="erp-glass rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-cyan-400" /> {editingBook ? 'Edit Book Details' : 'Add Book to Catalog'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input className="erp-input" required placeholder="Book Title" value={bookForm.title} onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })} />
            <input className="erp-input" required placeholder="Author" value={bookForm.author} onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })} />
            <input className="erp-input" placeholder="ISBN" value={bookForm.isbn} onChange={(e) => setBookForm({ ...bookForm, isbn: e.target.value })} />
            <input type="number" min={1} className="erp-input" placeholder="Copies" value={bookForm.totalCopies} onChange={(e) => setBookForm({ ...bookForm, totalCopies: e.target.value })} />
          </div>
          <div className="flex gap-2">
            {editingBook && (
              <button
                type="button"
                onClick={() => {
                  setEditingBook(null);
                  setBookForm({ title: '', author: '', isbn: '', totalCopies: '5' });
                }}
                className="erp-btn-secondary flex-1"
              >
                Cancel
              </button>
            )}
            <button type="submit" disabled={busy} className="erp-btn-primary flex-1">
              {editingBook ? 'Update Book' : 'Add Book'}
            </button>
          </div>
        </form>

        <form onSubmit={issueBook} className="erp-glass rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-white">Issue Book</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select className="erp-input" required value={issueForm.bookId} onChange={(e) => setIssueForm({ ...issueForm, bookId: e.target.value })}>
              <option value="">Select Book *</option>
              {books.map((b) => (
                <option key={b.id} value={b.id}>{b.payload?.title} ({b.payload?.availableCopies} avail)</option>
              ))}
            </select>
            <select className="erp-input" required value={issueForm.studentId} onChange={(e) => setIssueForm({ ...issueForm, studentId: e.target.value })}>
              <option value="">Student *</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.payload?.name}</option>
              ))}
            </select>
            <input type="date" className="erp-input" value={issueForm.dueDate} onChange={(e) => setIssueForm({ ...issueForm, dueDate: e.target.value })} />
          </div>
          <button type="submit" disabled={busy} className="erp-btn-primary w-full">Issue Copy</button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="erp-glass rounded-2xl p-4">
          <h3 className="text-sm font-bold text-white mb-3">Catalog ({books.length})</h3>
          <DataTable
            data={books}
            rowKey={(r) => r.id}
            columns={[
              { key: 't', header: 'Title', render: (r) => <b>{r.payload?.title}</b> },
              { key: 'a', header: 'Author', render: (r) => r.payload?.author },
              { key: 'c', header: 'Available', render: (r) => `${r.payload?.availableCopies} / ${r.payload?.totalCopies}` },
              {
                key: 'act',
                header: 'Actions',
                render: (r) => (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBook(r);
                        setBookForm({
                          title: r.payload?.title || '',
                          author: r.payload?.author || '',
                          isbn: r.payload?.isbn || '',
                          totalCopies: String(r.payload?.totalCopies ?? 5),
                        });
                      }}
                      className="p-1.5 rounded-lg border border-[#2a528a] text-sky-300"
                      title="Edit Book"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDelBook(r)}
                      className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                      title="Delete Book"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ),
              },
            ]}
          />
        </div>
        <div className="erp-glass rounded-2xl p-4">
          <h3 className="text-sm font-bold text-white mb-3">Circulation</h3>
          <DataTable
            data={loans}
            rowKey={(r) => r.id}
            columns={[
              { key: 'b', header: 'Book', render: (r) => r.payload?.bookTitle },
              { key: 's', header: 'Student', render: (r) => r.payload?.studentName },
              { key: 'd', header: 'Due', render: (r) => r.payload?.dueDate },
              {
                key: 'act',
                header: 'Action',
                render: (r) =>
                  r.status === 'ISSUED' ? (
                    <button type="button" disabled={busy} onClick={() => returnBook(r)} className="erp-btn-primary text-[11px] !py-1 !px-2">Return</button>
                  ) : (
                    <StatusBadge status="RETURNED" />
                  ),
              },
            ]}
          />
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(delBook)}
        title="Remove Book?"
        message={`Remove "${delBook?.payload?.title}" from the library catalog?`}
        confirmLabel="Remove"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!delBook) return;
          setBusy(true);
          try {
            await deleteSchoolRecord({ schoolId: session.schoolId, subcollection: 'library_books', docId: delBook.id, authUser });
            setDelBook(null);
            await load();
            notify('Book removed from catalog.');
          } catch (err: any) {
            notify(err?.message || 'Unable to delete book.', 'error');
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDelBook(null)}
      />
    </div>
  );
}

export function InventoryVendorsView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [items, setItems] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [vendors, setVendors] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [customFields, setCustomFields] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [itemForm, setItemForm] = useState({ name: '', sku: '', currentStock: '20', minStock: '5', unitPrice: '200', custom: {} as Record<string, any> });
  const [editingItem, setEditingItem] = useState<SchoolEntityDoc<any> | null>(null);
  const [txForm, setTxForm] = useState({ itemId: '', type: 'PURCHASE', qty: '5' });
  const [vendorForm, setVendorForm] = useState({ name: '', category: 'Supplies', phone: '', email: '', custom: {} as Record<string, any> });
  const [editingVendor, setEditingVendor] = useState<SchoolEntityDoc<any> | null>(null);
  const [delTarget, setDelTarget] = useState<{ subcollection: string; id: string; title: string; label: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [it, vn, cf] = await Promise.all([
        listSchoolSubcollection(session.schoolId, 'inventory_items', authUser),
        listSchoolSubcollection(session.schoolId, 'vendors', authUser),
        listSchoolSubcollection(session.schoolId, 'custom_fields', authUser),
      ]);
      setItems(it);
      setVendors(vn);
      setCustomFields(cf);
    } catch (err: any) {
      notify(err?.message || 'Failed to load inventory and vendors.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  async function saveItem(e: React.FormEvent) {
    e.preventDefault();
    const currentStock = Number(itemForm.currentStock) || 0;
    const minStock = Number(itemForm.minStock) || 0;
    const unitPrice = Number(itemForm.unitPrice) || 0;
    if (currentStock < 0 || minStock < 0 || unitPrice < 0) {
      notify('Stock quantities and unit price cannot be negative.', 'error');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        ...itemForm,
        name: itemForm.name.trim(),
        currentStock,
        minStock,
        unitPrice,
      };
      if (editingItem) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'inventory_items',
          docId: editingItem.id,
          fullPayload: payload,
          authUser,
        });
        notify('Inventory item updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'inventory_items',
          recordType: 'inventory_item',
          payload,
          authUser,
        });
        notify('Inventory item added.');
      }
      setEditingItem(null);
      setItemForm({ name: '', sku: '', currentStock: '20', minStock: '5', unitPrice: '200', custom: {} });
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save inventory item.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function runStockTx(e: React.FormEvent) {
    e.preventDefault();
    const item = items.find((i) => i.id === txForm.itemId);
    if (!item) return;
    const qty = Number(txForm.qty);
    if (!Number.isFinite(qty) || qty <= 0) {
      notify('Quantity must be greater than 0.', 'error');
      return;
    }
    const cur = Number(item.payload?.currentStock || 0);
    if (txForm.type === 'ISSUE' && qty > cur) {
      notify(`Cannot issue ${qty} units: only ${cur} in stock.`, 'error');
      return;
    }
    setBusy(true);
    try {
      const next = txForm.type === 'ISSUE' ? cur - qty : cur + qty;
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'inventory_items',
        docId: item.id,
        payloadPatch: { currentStock: next },
        authUser,
      });
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'inventory_transactions',
        recordType: 'inventory_tx',
        payload: { itemId: item.id, itemName: item.payload?.name, type: txForm.type, qty, by: session.name },
        authUser,
      });
      await load();
      notify(`Stock ${txForm.type.toLowerCase()} recorded.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to update stock movement.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function saveVendor(e: React.FormEvent) {
    e.preventDefault();
    if (!vendorForm.name.trim()) return;
    setBusy(true);
    try {
      const payload = { ...vendorForm, name: vendorForm.name.trim() };
      if (editingVendor) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'vendors',
          docId: editingVendor.id,
          fullPayload: payload,
          authUser,
        });
        notify('Vendor updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'vendors',
          recordType: 'vendor',
          payload,
          authUser,
        });
        notify('Vendor added.');
      }
      setEditingVendor(null);
      setVendorForm({ name: '', category: 'Supplies', phone: '', email: '', custom: {} });
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save vendor.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={saveItem} className="erp-glass rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Package className="w-4 h-4 text-cyan-400" /> {editingItem ? 'Edit Inventory Item' : 'Add Inventory Item'}
          </h3>
          <input className="erp-input" required placeholder="Item Name" value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} />
          <div className="grid grid-cols-3 gap-2">
            <input type="number" min={0} className="erp-input" placeholder="Qty" value={itemForm.currentStock} onChange={(e) => setItemForm({ ...itemForm, currentStock: e.target.value })} />
            <input type="number" min={0} className="erp-input" placeholder="Min" value={itemForm.minStock} onChange={(e) => setItemForm({ ...itemForm, minStock: e.target.value })} />
            <input type="number" min={0} className="erp-input" placeholder="Price ₹" value={itemForm.unitPrice} onChange={(e) => setItemForm({ ...itemForm, unitPrice: e.target.value })} />
          </div>
          <CustomFieldInputs fields={customFields} entityType="inventory" values={itemForm.custom} onChange={(custom) => setItemForm({ ...itemForm, custom })} />
          <div className="flex gap-2">
            {editingItem && (
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setItemForm({ name: '', sku: '', currentStock: '20', minStock: '5', unitPrice: '200', custom: {} });
                }}
                className="erp-btn-secondary flex-1"
              >
                Cancel
              </button>
            )}
            <button type="submit" disabled={busy} className="erp-btn-primary flex-1">{editingItem ? 'Update Item' : 'Save Item'}</button>
          </div>
        </form>

        <form onSubmit={runStockTx} className="erp-glass rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-white">Stock In / Issue</h3>
          <select className="erp-input" required value={txForm.itemId} onChange={(e) => setTxForm({ ...txForm, itemId: e.target.value })}>
            <option value="">Select Item *</option>
            {items.map((i) => (
              <option key={i.id} value={i.id}>{i.payload?.name} ({i.payload?.currentStock} avail)</option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select className="erp-input" value={txForm.type} onChange={(e) => setTxForm({ ...txForm, type: e.target.value })}>
              <option value="PURCHASE">Stock Purchase (+)</option>
              <option value="ISSUE">Issue Stock (-)</option>
              <option value="RETURN">Return (+)</option>
            </select>
            <input type="number" min={1} className="erp-input" value={txForm.qty} onChange={(e) => setTxForm({ ...txForm, qty: e.target.value })} />
          </div>
          <button type="submit" disabled={busy} className="erp-btn-primary w-full">Post Stock Movement</button>
        </form>

        <form onSubmit={saveVendor} className="erp-glass rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-white">{editingVendor ? 'Edit Vendor' : 'Add Vendor'}</h3>
          <input className="erp-input" required placeholder="Vendor Name" value={vendorForm.name} onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <input className="erp-input" placeholder="Category" value={vendorForm.category} onChange={(e) => setVendorForm({ ...vendorForm, category: e.target.value })} />
            <input className="erp-input" placeholder="Phone" value={vendorForm.phone} onChange={(e) => setVendorForm({ ...vendorForm, phone: e.target.value })} />
          </div>
          <CustomFieldInputs fields={customFields} entityType="vendor" values={vendorForm.custom} onChange={(custom) => setVendorForm({ ...vendorForm, custom })} />
          <div className="flex gap-2">
            {editingVendor && (
              <button
                type="button"
                onClick={() => {
                  setEditingVendor(null);
                  setVendorForm({ name: '', category: 'Supplies', phone: '', email: '', custom: {} });
                }}
                className="erp-btn-secondary flex-1"
              >
                Cancel
              </button>
            )}
            <button type="submit" disabled={busy} className="erp-btn-primary flex-1">{editingVendor ? 'Update Vendor' : 'Save Vendor'}</button>
          </div>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="erp-glass rounded-2xl p-4">
          <h3 className="text-sm font-bold text-white mb-3">Inventory &amp; Low-Stock Alerts</h3>
          <DataTable
            data={items}
            rowKey={(r) => r.id}
            columns={[
              { key: 'n', header: 'Item', render: (r) => <b>{r.payload?.name}</b> },
              { key: 'q', header: 'Stock', render: (r) => <b className="tabular-nums">{r.payload?.currentStock}</b> },
              {
                key: 'st',
                header: 'Alert',
                render: (r) =>
                  Number(r.payload?.currentStock || 0) <= Number(r.payload?.minStock || 5) ? (
                    <StatusBadge status="LOW STOCK" />
                  ) : (
                    <StatusBadge status="OK" />
                  ),
              },
              {
                key: 'act',
                header: 'Actions',
                render: (r) => (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(r);
                        setItemForm({
                          name: r.payload?.name || '',
                          sku: r.payload?.sku || '',
                          currentStock: String(r.payload?.currentStock ?? 0),
                          minStock: String(r.payload?.minStock ?? 5),
                          unitPrice: String(r.payload?.unitPrice ?? 0),
                          custom: r.payload?.custom || {},
                        });
                      }}
                      className="p-1.5 rounded-lg border border-[#2a528a] text-sky-300"
                      title="Edit Item"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDelTarget({
                          subcollection: 'inventory_items',
                          id: r.id,
                          title: 'Delete Inventory Item?',
                          label: `Item "${r.payload?.name}"`,
                        })
                      }
                      className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                      title="Delete Item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ),
              },
            ]}
          />
        </div>
        <div className="erp-glass rounded-2xl p-4">
          <h3 className="text-sm font-bold text-white mb-3">Vendors ({vendors.length})</h3>
          <DataTable
            data={vendors}
            rowKey={(r) => r.id}
            columns={[
              { key: 'n', header: 'Vendor', render: (r) => <b>{r.payload?.name}</b> },
              { key: 'c', header: 'Category', render: (r) => r.payload?.category },
              { key: 'p', header: 'Phone', render: (r) => r.payload?.phone || '—' },
              {
                key: 'act',
                header: 'Actions',
                render: (r) => (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingVendor(r);
                        setVendorForm({
                          name: r.payload?.name || '',
                          category: r.payload?.category || 'Supplies',
                          phone: r.payload?.phone || '',
                          email: r.payload?.email || '',
                          custom: r.payload?.custom || {},
                        });
                      }}
                      className="p-1.5 rounded-lg border border-[#2a528a] text-sky-300"
                      title="Edit Vendor"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDelTarget({
                          subcollection: 'vendors',
                          id: r.id,
                          title: 'Delete Vendor?',
                          label: `Vendor "${r.payload?.name}"`,
                        })
                      }
                      className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                      title="Delete Vendor"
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

      <ConfirmDialog
        open={Boolean(delTarget)}
        title={delTarget?.title || 'Confirm Delete'}
        message={`Permanently delete ${delTarget?.label}?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!delTarget) return;
          setBusy(true);
          try {
            await deleteSchoolRecord({ schoolId: session.schoolId, subcollection: delTarget.subcollection, docId: delTarget.id, authUser });
            const label = delTarget.label;
            setDelTarget(null);
            await load();
            notify(`${label} deleted.`);
          } catch (err: any) {
            notify(err?.message || 'Unable to delete record.', 'error');
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDelTarget(null)}
      />
    </div>
  );
}

export function MessView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [purchases, setPurchases] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [allocationsCount, setAllocationsCount] = useState(0);
  const [departments, setDepartments] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [fundRequests, setFundRequests] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [fundDisbursements, setFundDisbursements] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [fundExpenses, setFundExpenses] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [form, setForm] = useState<{ item: string; amount: string; date: string; attachments: AttachmentItem[] }>({
    item: '',
    amount: '1200',
    date: new Date().toISOString().slice(0, 10),
    attachments: [],
  });
  const [editingPurchase, setEditingPurchase] = useState<SchoolEntityDoc<any> | null>(null);
  const [delPurchase, setDelPurchase] = useState<SchoolEntityDoc<any> | null>(null);
  const [galleryTarget, setGalleryTarget] = useState<{ title: string; items: AttachmentItem[] } | null>(null);
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [moneyReqForm, setMoneyReqForm] = useState({ purpose: 'Weekly Kitchen Groceries & Milk Supply', requestedAmount: '12000' });
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [mp, al, dep, fr, fd, fe] = await Promise.all([
        listSchoolSubcollection(session.schoolId, 'mess_purchases', authUser),
        listSchoolSubcollection(session.schoolId, 'hostel_allocations', authUser),
        listSchoolSubcollection(session.schoolId, 'departments', authUser).catch(() => []),
        listSchoolSubcollection(session.schoolId, 'fund_requests', authUser).catch(() => []),
        listSchoolSubcollection(session.schoolId, 'fund_disbursements', authUser).catch(() => []),
        listSchoolSubcollection(session.schoolId, 'fund_expenses', authUser).catch(() => []),
      ]);
      setPurchases(mp);
      setAllocationsCount(al.filter((a) => a.status === 'ACTIVE').length);
      setDepartments(dep);
      setFundRequests(fr);
      setFundDisbursements(fd);
      setFundExpenses(fe);
    } catch (err: any) {
      notify(err?.message || 'Failed to load mess operations.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  const messDept = departments.find((d) => /hostel|mess|canteen/i.test(String(d.payload?.name || '')));
  const messRequests = fundRequests.filter(
    (r) =>
      (messDept && r.payload?.departmentId === messDept.id) ||
      /hostel|mess|canteen/i.test(String(r.payload?.departmentName || '')),
  );
  const messReqIds = new Set(messRequests.map((r) => r.id));
  const messDisbursements = fundDisbursements.filter((d) => messReqIds.has(d.payload?.requestId));
  const moneyReceived = messDisbursements
    .filter((d) => d.status === 'CONFIRMED')
    .reduce((s, d) => s + Number(d.payload?.amount || 0), 0);
  const totalCost =
    purchases.reduce((s, p) => s + Number(p.payload?.amount || 0), 0) +
    fundExpenses.filter((x) => messReqIds.has(x.payload?.requestId)).reduce((s, x) => s + Number(x.payload?.amount || 0), 0);
  const messBalance = moneyReceived - totalCost;
  const perStudent = allocationsCount > 0 ? Math.round(totalCost / allocationsCount) : totalCost;

  async function savePurchase(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(form.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('Purchase amount must be greater than ₹0.', 'error');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        item: form.item.trim(),
        amount: amt,
        date: form.date,
        attachments: form.attachments,
        recordedBy: session.name,
      };
      if (editingPurchase) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'mess_purchases',
          docId: editingPurchase.id,
          fullPayload: payload,
          authUser,
        });
        notify('Mess purchase updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'mess_purchases',
          recordType: 'mess_purchase',
          payload,
          authUser,
        });
        notify('Mess purchase & bills logged.');
      }
      setEditingPurchase(null);
      setForm({ item: '', amount: '1200', date: new Date().toISOString().slice(0, 10), attachments: [] });
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save mess purchase.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function submitMoneyRequest(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(moneyReqForm.requestedAmount) || 0;
    if (amt <= 0) {
      notify('Enter a valid amount to request.', 'error');
      return;
    }
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'fund_requests',
        recordType: 'fund_request',
        status: 'PENDING',
        payload: {
          departmentId: messDept?.id || session.departmentId || 'hostel_mess',
          departmentName: messDept?.payload?.name || 'Hostel & Mess',
          purpose: moneyReqForm.purpose.trim(),
          requestedAmount: amt,
          approvedAmount: 0,
          requestedByName: session.name,
          requestedByEmail: session.memberEmail,
        },
        authUser,
        auditAction: 'FUND_REQUEST_CREATED',
        actorName: session.name,
      });
      setReqModalOpen(false);
      setMoneyReqForm({ purpose: 'Weekly Kitchen Groceries & Milk Supply', requestedAmount: '12000' });
      await load();
      notify('Mess fund request sent to Accounts & Admin.');
    } catch (err: any) {
      notify(err?.message || 'Unable to send mess fund request.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="erp-glass-emerald rounded-2xl p-4">
          <span className="text-xs text-emerald-300 font-semibold">Money Received</span>
          <p className="text-2xl font-bold text-white tabular-nums mt-1">{formatMoney(moneyReceived)}</p>
          <p className="text-[11px] text-slate-300 mt-0.5">Confirmed from Accounts</p>
        </div>
        <div className="erp-glass-amber rounded-2xl p-4">
          <span className="text-xs text-amber-300 font-semibold">Total Mess Spend</span>
          <p className="text-2xl font-bold text-white tabular-nums mt-1">{formatMoney(totalCost)}</p>
          <p className="text-[11px] text-slate-300 mt-0.5">{allocationsCount} diners · {formatMoney(perStudent)}/student</p>
        </div>
        <div className="erp-glass-cyan rounded-2xl p-4">
          <span className="text-xs text-cyan-300 font-semibold">Mess Cash Balance</span>
          <p className={`text-2xl font-bold tabular-nums mt-1 ${messBalance >= 0 ? 'text-white' : 'text-rose-300'}`}>
            {formatMoney(messBalance)}
          </p>
          <p className="text-[11px] text-slate-300 mt-0.5">Received minus mess spend</p>
        </div>
        <div className="erp-glass rounded-2xl p-4 flex flex-col justify-between gap-2">
          <div>
            <p className="text-xs text-slate-300 font-semibold">Request Ration / Mess Budget</p>
            <p className="text-[11px] text-slate-400">Sent to Accountant / Admin for approval.</p>
          </div>
          <button type="button" onClick={() => setReqModalOpen(true)} className="erp-btn-primary text-xs w-full">
            <Send className="w-3.5 h-3.5" /> Request Money
          </button>
        </div>
      </div>

      {messDisbursements.some((d) => d.status === 'TRANSFERRED') && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/35 p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-bold text-emerald-300">Confirm Received Mess Funds</p>
          <div className="flex flex-wrap gap-2">
            {messDisbursements
              .filter((d) => d.status === 'TRANSFERRED')
              .map((d) => (
                <button
                  key={d.id}
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await updateSchoolRecord({
                        schoolId: session.schoolId,
                        subcollection: 'fund_disbursements',
                        docId: d.id,
                        status: 'CONFIRMED',
                        payloadPatch: { confirmedBy: session.name, confirmedAt: new Date().toISOString() },
                        authUser,
                      });
                      await load();
                      notify(`Confirmed receipt of ${formatMoney(d.payload?.amount)}.`);
                    } catch (err: any) {
                      notify(err?.message || 'Unable to confirm mess funds.', 'error');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="erp-btn-primary text-xs"
                >
                  Confirm {formatMoney(d.payload?.amount)} ({d.payload?.utr})
                </button>
              ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form onSubmit={savePurchase} className="erp-glass rounded-2xl p-4 lg:col-span-5 space-y-3 h-fit">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Utensils className="w-4 h-4 text-cyan-400" /> {editingPurchase ? 'Edit Mess Purchase' : 'Record Mess Purchase & Bills'}
          </h3>
          <input className="erp-input" required placeholder="Groceries / Gas / Milk / Vendor Item *" value={form.item} onChange={(e) => setForm({ ...form, item: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" min={1} className="erp-input" required placeholder="Amount ₹" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            <input type="date" className="erp-input" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </div>
          <MultiAttachmentInput
            attachments={form.attachments}
            onChange={(attachments) => setForm({ ...form, attachments })}
            presetCategories={['Grocery Bill', 'Gas / Milk Bill', 'Vendor Invoice']}
            title="Attach Purchase Bills"
          />
          <div className="flex gap-2">
            {editingPurchase && (
              <button
                type="button"
                onClick={() => {
                  setEditingPurchase(null);
                  setForm({ item: '', amount: '1200', date: new Date().toISOString().slice(0, 10), attachments: [] });
                }}
                className="erp-btn-secondary flex-1"
              >
                Cancel
              </button>
            )}
            <button type="submit" disabled={busy} className="erp-btn-primary flex-1">{editingPurchase ? 'Update Purchase' : 'Save Purchase'}</button>
          </div>
        </form>
        <div className="erp-glass rounded-2xl p-4 lg:col-span-7">
          <DataTable
            data={purchases}
            rowKey={(r) => r.id}
            columns={[
              { key: 'd', header: 'Date', render: (r) => r.payload?.date },
              { key: 'i', header: 'Item', render: (r) => <b>{r.payload?.item}</b> },
              { key: 'a', header: 'Amount', render: (r) => <b className="tabular-nums text-emerald-300">{formatMoney(r.payload?.amount)}</b> },
              {
                key: 'bills',
                header: 'Bills',
                render: (r) => {
                  const atts: AttachmentItem[] = Array.isArray(r.payload?.attachments) ? r.payload.attachments : [];
                  return atts.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setGalleryTarget({ title: `${r.payload?.item} — Bills`, items: atts })}
                      className="inline-flex items-center gap-1 text-xs text-cyan-300 underline"
                    >
                      <Paperclip className="w-3 h-3" /> {atts.length} bill(s)
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500">—</span>
                  );
                },
              },
              {
                key: 'act',
                header: 'Actions',
                render: (r) => (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPurchase(r);
                        setForm({
                          item: r.payload?.item || '',
                          amount: String(r.payload?.amount ?? 1200),
                          date: r.payload?.date || new Date().toISOString().slice(0, 10),
                          attachments: Array.isArray(r.payload?.attachments) ? r.payload.attachments : [],
                        });
                      }}
                      className="p-1.5 rounded-lg border border-[#2a528a] text-sky-300"
                      title="Edit purchase"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDelPurchase(r)}
                      className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                      title="Delete purchase"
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

      <Modal open={reqModalOpen} title="Request Mess / Kitchen Funds" subtitle="Sent to Accounts & School Admin" onClose={() => setReqModalOpen(false)} maxWidth="max-w-md">
        <form onSubmit={submitMoneyRequest} className="space-y-3">
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Purpose / Ration Details *</span>
            <input required className="erp-input" value={moneyReqForm.purpose} onChange={(e) => setMoneyReqForm({ ...moneyReqForm, purpose: e.target.value })} />
          </label>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Requested Amount (₹) *</span>
            <input type="number" required min={100} className="erp-input" value={moneyReqForm.requestedAmount} onChange={(e) => setMoneyReqForm({ ...moneyReqForm, requestedAmount: e.target.value })} />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setReqModalOpen(false)} className="erp-btn-secondary">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary">Send Request</button>
          </div>
        </form>
      </Modal>

      <AttachmentGalleryModal
        open={Boolean(galleryTarget)}
        title={galleryTarget?.title || 'Bills'}
        attachments={galleryTarget?.items || []}
        onClose={() => setGalleryTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(delPurchase)}
        title="Delete Mess Purchase?"
        message={`Delete purchase "${delPurchase?.payload?.item}" (${formatMoney(delPurchase?.payload?.amount)})?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!delPurchase) return;
          setBusy(true);
          try {
            await deleteSchoolRecord({ schoolId: session.schoolId, subcollection: 'mess_purchases', docId: delPurchase.id, authUser });
            setDelPurchase(null);
            await load();
            notify('Mess purchase deleted.');
          } catch (err: any) {
            notify(err?.message || 'Unable to delete mess purchase.', 'error');
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDelPurchase(null)}
      />
    </div>
  );
}

export function CustomFieldsView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [fields, setFields] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [editing, setEditing] = useState<SchoolEntityDoc<any> | null>(null);
  const [delTarget, setDelTarget] = useState<SchoolEntityDoc<any> | null>(null);
  const [form, setForm] = useState({ entityType: 'student', label: '', fieldType: 'text', options: '', required: false });
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      setFields(await listSchoolSubcollection(session.schoolId, 'custom_fields', authUser));
    } catch (err: any) {
      notify(err?.message || 'Failed to load custom fields.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.label.trim()) return;
    setBusy(true);
    try {
      const payload = {
        ...form,
        label: form.label.trim(),
        fieldKey: form.label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'),
      };
      if (editing) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'custom_fields',
          docId: editing.id,
          fullPayload: payload,
          authUser,
        });
        notify('Custom field updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'custom_fields',
          recordType: 'custom_field',
          status: 'ACTIVE',
          payload,
          authUser,
        });
        notify('Custom field created and wired into module forms.');
      }
      setEditing(null);
      setForm({ entityType: 'student', label: '', fieldType: 'text', options: '', required: false });
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save custom field.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <form onSubmit={save} className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-4 space-y-3 h-fit">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Sliders className="w-4 h-4 text-cyan-400" /> {editing ? 'Edit Custom Field' : 'Create Custom Field'}
        </h3>
        <select className="erp-input" value={form.entityType} onChange={(e) => setForm({ ...form, entityType: e.target.value })}>
          <option value="student">Students</option>
          <option value="staff">Staff</option>
          <option value="admission">Admissions</option>
          <option value="vendor">Vendors</option>
          <option value="inventory">Inventory</option>
          <option value="bus">Buses / Transport</option>
        </select>
        <input className="erp-input" required placeholder="Field Label (e.g. Blood Group)" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
        <select className="erp-input" value={form.fieldType} onChange={(e) => setForm({ ...form, fieldType: e.target.value })}>
          <option value="text">Text</option>
          <option value="number">Number</option>
          <option value="date">Date</option>
          <option value="select">Dropdown Select</option>
        </select>
        {form.fieldType === 'select' && (
          <input className="erp-input" placeholder="Options (comma separated, e.g. A+,B+,O+)" value={form.options} onChange={(e) => setForm({ ...form, options: e.target.value })} />
        )}
        <label className="flex items-center gap-2 text-xs text-slate-300">
          <input type="checkbox" checked={form.required} onChange={(e) => setForm({ ...form, required: e.target.checked })} />
          Required field
        </label>
        <div className="flex gap-2">
          {editing && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setForm({ entityType: 'student', label: '', fieldType: 'text', options: '', required: false });
              }}
              className="erp-btn-secondary flex-1"
            >
              Cancel
            </button>
          )}
          <button type="submit" disabled={busy} className="erp-btn-primary flex-1">
            {editing ? 'Update Field' : 'Add Field'}
          </button>
        </div>
      </form>

      <div className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-8">
        <DataTable
          data={fields}
          rowKey={(r) => r.id}
          columns={[
            { key: 'ent', header: 'Module', render: (r) => <span className="capitalize text-cyan-300 font-semibold">{r.payload?.entityType}</span> },
            { key: 'lbl', header: 'Label', render: (r) => <b>{r.payload?.label}</b> },
            { key: 'typ', header: 'Type', render: (r) => r.payload?.fieldType },
            { key: 'st', header: 'Status', render: (r) => <StatusBadge status={r.status || 'ACTIVE'} /> },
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
                        entityType: r.payload?.entityType || 'student',
                        label: r.payload?.label || '',
                        fieldType: r.payload?.fieldType || 'text',
                        options: r.payload?.options || '',
                        required: Boolean(r.payload?.required),
                      });
                    }}
                    className="p-1.5 rounded-lg border border-[#2a528a] text-sky-300"
                    title="Edit"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await updateSchoolRecord({
                          schoolId: session.schoolId,
                          subcollection: 'custom_fields',
                          docId: r.id,
                          status: r.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
                          authUser,
                        });
                        await load();
                      } catch (err: any) {
                        notify(err?.message || 'Unable to toggle custom field.', 'error');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="erp-btn-secondary text-[11px] !py-1 !px-2"
                  >
                    {r.status === 'ACTIVE' ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDelTarget(r)}
                    className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300"
                    title="Delete"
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
        open={Boolean(delTarget)}
        title="Delete Custom Field?"
        message={`Remove custom field "${delTarget?.payload?.label}" from ${delTarget?.payload?.entityType} forms?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!delTarget) return;
          setBusy(true);
          try {
            await deleteSchoolRecord({ schoolId: session.schoolId, subcollection: 'custom_fields', docId: delTarget.id, authUser });
            setDelTarget(null);
            await load();
            notify('Custom field deleted.');
          } catch (err: any) {
            notify(err?.message || 'Unable to delete custom field.', 'error');
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDelTarget(null)}
      />
    </div>
  );
}

export function DocumentsView({
  session,
  authUser,
  notify,
  ownerOnly = false,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
  ownerOnly?: boolean;
}) {
  const [docs, setDocs] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [ownerType, setOwnerType] = useState('school');
  const [delDoc, setDelDoc] = useState<SchoolEntityDoc<any> | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const all = await listSchoolSubcollection(session.schoolId, 'documents', authUser);
      setDocs(ownerOnly ? all.filter((d) => d.userEmail === session.memberEmail || d.createdByUid === authUser.uid) : all);
    } catch (err: any) {
      notify(err?.message || 'Failed to load documents.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  async function handleUpload(file: File | undefined) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      notify('File rejected: size must be 10 MB or smaller.', 'error');
      return;
    }
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) {
      notify('Invalid format: only PDF, JPG, and PNG files are allowed.', 'error');
      return;
    }
    setBusy(true);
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
          ownerType,
          sha256,
          dataUrl: dataUrl.length < 750_000 ? dataUrl : '',
          storedInline: dataUrl.length < 750_000,
          uploadedBy: session.name,
        },
        authUser,
        auditAction: 'DOCUMENT_UPLOADED',
        actorName: session.name,
      });
      await load();
      notify(`Document "${file.name}" verified (SHA-256) and stored.`);
    } catch (err: any) {
      notify(err?.message || 'Document upload failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  function downloadDoc(docItem: SchoolEntityDoc<any>) {
    if (!docItem.payload?.dataUrl) {
      notify('Large binary file metadata verified (SHA-256: ' + docItem.payload?.sha256?.slice(0, 12) + '…).', 'success');
      return;
    }
    const a = document.createElement('a');
    a.href = docItem.payload.dataUrl;
    a.download = docItem.payload.fileName || 'document';
    a.click();
  }

  return (
    <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2"><FileText className="w-5 h-5 text-cyan-400" /> Secure Document Center</h3>
          <p className="text-xs text-slate-400">Signature-verified PDF, JPEG, and PNG files (max 10 MB)</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <select className="erp-input w-full sm:!w-auto" value={ownerType} onChange={(e) => setOwnerType(e.target.value)}>
            <option value="school">School Record</option>
            <option value="student">Student Document</option>
            <option value="staff">Staff Document</option>
            <option value="expense">Expense / Bill</option>
          </select>
          <label className="erp-btn-primary cursor-pointer w-full sm:w-auto">
            <Upload className="w-4 h-4" /> {busy ? 'Validating…' : 'Upload Document'}
            <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" disabled={busy} onChange={(e) => handleUpload(e.target.files?.[0])} />
          </label>
        </div>
      </div>

      <DataTable
        data={docs}
        rowKey={(r) => r.id}
        columns={[
          { key: 'name', header: 'File Name', render: (r) => <b>{r.payload?.fileName}</b> },
          { key: 'cat', header: 'Category', render: (r) => <span className="capitalize">{r.payload?.ownerType}</span> },
          { key: 'sha', header: 'SHA-256', render: (r) => <span className="font-mono text-[11px] text-cyan-300">{String(r.payload?.sha256 || '').slice(0, 16)}…</span> },
          { key: 'by', header: 'Uploaded By', render: (r) => r.payload?.uploadedBy },
          {
            key: 'dl',
            header: 'Actions',
            render: (r) => (
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => downloadDoc(r)} className="erp-btn-secondary text-xs !py-1 !px-2.5">
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
                <button
                  type="button"
                  onClick={() => setDelDoc(r)}
                  className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                  title="Delete Document"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ),
          },
        ]}
      />

      <ConfirmDialog
        open={Boolean(delDoc)}
        title="Delete Document?"
        message={`Remove "${delDoc?.payload?.fileName}" from the document vault?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!delDoc) return;
          setBusy(true);
          try {
            await deleteSchoolRecord({ schoolId: session.schoolId, subcollection: 'documents', docId: delDoc.id, authUser });
            setDelDoc(null);
            await load();
            notify('Document removed.');
          } catch (err: any) {
            notify(err?.message || 'Unable to delete document.', 'error');
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDelDoc(null)}
      />
    </div>
  );
}

export function CalendarView({
  session,
  authUser,
  notify,
  readOnly = false,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
  readOnly?: boolean;
}) {
  const [events, setEvents] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [form, setForm] = useState({ title: '', eventDate: new Date().toISOString().slice(0, 10), category: 'Academic', description: '' });
  const [editing, setEditing] = useState<SchoolEntityDoc<any> | null>(null);
  const [delEvent, setDelEvent] = useState<SchoolEntityDoc<any> | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      setEvents(await listSchoolSubcollection(session.schoolId, 'calendar_events', authUser));
    } catch (err: any) {
      notify(err?.message || 'Failed to load calendar events.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  async function saveEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) return;
    setBusy(true);
    try {
      const payload = { ...form, title: form.title.trim() };
      if (editing) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'calendar_events',
          docId: editing.id,
          fullPayload: payload,
          authUser,
        });
        notify('Calendar event updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'calendar_events',
          recordType: 'calendar_event',
          payload,
          authUser,
        });
        notify('Calendar event published.');
      }
      setEditing(null);
      setForm({ title: '', eventDate: new Date().toISOString().slice(0, 10), category: 'Academic', description: '' });
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save calendar event.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {!readOnly && (
        <form onSubmit={saveEvent} className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-4 space-y-3 h-fit">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-cyan-400" /> {editing ? 'Edit School Event' : 'Add School Event'}
          </h3>
          <input className="erp-input" required placeholder="Event Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <input type="date" className="erp-input" required value={form.eventDate} onChange={(e) => setForm({ ...form, eventDate: e.target.value })} />
          <select className="erp-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            <option>Academic</option>
            <option>Holiday</option>
            <option>Exam</option>
            <option>Sports / Cultural</option>
          </select>
          <input className="erp-input" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div className="flex gap-2">
            {editing && (
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setForm({ title: '', eventDate: new Date().toISOString().slice(0, 10), category: 'Academic', description: '' });
                }}
                className="erp-btn-secondary flex-1"
              >
                Cancel
              </button>
            )}
            <button type="submit" disabled={busy} className="erp-btn-primary flex-1">
              {editing ? 'Update Event' : 'Publish Event'}
            </button>
          </div>
        </form>
      )}
      <div className={`erp-glass rounded-2xl p-4 sm:p-5 ${readOnly ? 'lg:col-span-12' : 'lg:col-span-8'}`}>
        <DataTable
          data={events}
          rowKey={(r) => r.id}
          columns={[
            { key: 'd', header: 'Date', render: (r) => <b className="text-cyan-300">{r.payload?.eventDate}</b> },
            { key: 't', header: 'Event', render: (r) => <b>{r.payload?.title}</b> },
            { key: 'c', header: 'Category', render: (r) => <StatusBadge status={r.payload?.category || 'EVENT'} /> },
            { key: 'desc', header: 'Details', render: (r) => r.payload?.description || '—' },
            ...(!readOnly
              ? [
                  {
                    key: 'act',
                    header: 'Actions',
                    render: (r: SchoolEntityDoc<any>) => (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(r);
                            setForm({
                              title: r.payload?.title || '',
                              eventDate: r.payload?.eventDate || new Date().toISOString().slice(0, 10),
                              category: r.payload?.category || 'Academic',
                              description: r.payload?.description || '',
                            });
                          }}
                          className="p-1.5 rounded-lg border border-[#2a528a] text-sky-300"
                          title="Edit Event"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDelEvent(r)}
                          className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                          title="Delete Event"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </div>

      <ConfirmDialog
        open={Boolean(delEvent)}
        title="Delete Calendar Event?"
        message={`Remove event "${delEvent?.payload?.title}" on ${delEvent?.payload?.eventDate}?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={async () => {
          if (!delEvent) return;
          setBusy(true);
          try {
            await deleteSchoolRecord({ schoolId: session.schoolId, subcollection: 'calendar_events', docId: delEvent.id, authUser });
            setDelEvent(null);
            await load();
            notify('Calendar event deleted.');
          } catch (err: any) {
            notify(err?.message || 'Unable to delete event.', 'error');
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDelEvent(null)}
      />
    </div>
  );
}

export function ReportsAuditView({
  session,
  authUser,
}: {
  session: PortalSession;
  authUser: User;
}) {
  const [audits, setAudits] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    listSchoolSubcollection(session.schoolId, 'school_audit_logs', authUser)
      .then((rows) => {
        setLoadError('');
        setAudits(rows);
      })
      .catch((err: any) => setLoadError(err?.message || 'Unable to load school audit logs.'));
  }, [session.schoolId]);

  return (
    <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3">
      {loadError && (
        <div className="rounded-xl border border-rose-500/45 bg-rose-950/70 px-3.5 py-2.5 text-xs text-rose-200">
          {loadError}
        </div>
      )}
      <DataTable
        data={audits}
        rowKey={(r) => r.id}
        actions={
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                'school-audit-logs',
                ['Time', 'Actor', 'Action', 'Entity', 'Record ID'],
                audits.map((a) => [tsToIso(a.createdAt), a.payload?.actorName, a.payload?.action, a.payload?.entityType, a.payload?.entityId]),
              )
            }
            className="erp-btn-secondary text-xs"
          >
            <Download className="w-3.5 h-3.5" /> Export Audit CSV
          </button>
        }
        columns={[
          { key: 'time', header: 'Timestamp', render: (r) => new Date(tsToIso(r.createdAt)).toLocaleString('en-IN') },
          { key: 'actor', header: 'Actor', render: (r) => <b>{r.payload?.actorName}</b> },
          { key: 'act', header: 'Action', render: (r) => <span className="text-cyan-300">{r.payload?.action}</span> },
          { key: 'ent', header: 'Module', render: (r) => r.payload?.entityType },
          { key: 'id', header: 'Record', render: (r) => <span className="font-mono text-xs">{r.payload?.entityId}</span> },
        ]}
      />
    </div>
  );
}
