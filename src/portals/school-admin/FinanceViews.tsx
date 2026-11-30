import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  CreditCard,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  Paperclip,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import {
  createNotification,
  createSchoolRecord,
  deleteSchoolRecord,
  listSchoolSubcollection,
  makeId,
  tsToIso,
  updateSchoolRecord,
} from '../../lib/erpDb';
import {
  downloadCsv,
  downloadXlsx,
  generateFeeReceiptPdf,
  generatePayslipPdf,
  parseSpreadsheetFile,
} from '../../lib/exports';
import { AttachmentItem, hasModulePermission, PortalSession, SchoolEntityDoc } from '../../lib/types';
import { AttachmentGalleryModal, ConfirmDialog, DataTable, formatMoney, Modal, MultiAttachmentInput, StatusBadge } from '../../components/UiPrimitives';

export function FeesView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [subTab, setSubTab] = useState<'demands' | 'structures' | 'receipts' | 'refunds' | 'defaulters'>('demands');
  const [structures, setStructures] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [fees, setFees] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [receipts, setReceipts] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [refunds, setRefunds] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [students, setStudents] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [classes, setClasses] = useState<Array<SchoolEntityDoc<any>>>([]);

  const [editingStructure, setEditingStructure] = useState<SchoolEntityDoc<any> | null>(null);
  const [deleteFeeTarget, setDeleteFeeTarget] = useState<{ subcollection: 'fee_structures' | 'fees'; doc: SchoolEntityDoc<any>; label: string } | null>(null);
  const [structForm, setStructForm] = useState({ title: '', category: 'Tuition', classId: '', amount: '5000', frequency: 'Monthly' });
  const [demandForm, setDemandForm] = useState({ studentId: '', title: 'Tuition Fee', amount: '5000', discount: '0', dueDate: new Date().toISOString().slice(0, 10) });
  const [collectTarget, setCollectTarget] = useState<SchoolEntityDoc<any> | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('UPI');
  const [payRef, setPayRef] = useState('');
  const [refundModal, setRefundModal] = useState(false);
  const [refundForm, setRefundForm] = useState({ receiptId: '', amount: '', reason: '' });
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [st, fe, rc, rf, stu, cls] = await Promise.all([
        listSchoolSubcollection(session.schoolId, 'fee_structures', authUser),
        listSchoolSubcollection(session.schoolId, 'fees', authUser),
        listSchoolSubcollection(session.schoolId, 'fee_receipts', authUser),
        listSchoolSubcollection(session.schoolId, 'fee_refunds', authUser),
        listSchoolSubcollection(session.schoolId, 'students', authUser),
        listSchoolSubcollection(session.schoolId, 'classes', authUser),
      ]);
      setStructures(st);
      setFees(fe);
      setReceipts(rc);
      setRefunds(rf);
      setStudents(stu.filter((s) => s.status === 'ACTIVE'));
      setClasses(cls);
    } catch (err: any) {
      notify(err?.message || 'Unable to load fee management records.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  async function saveStructure(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(structForm.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('Fee structure amount must be greater than zero.', 'error');
      return;
    }
    setBusy(true);
    try {
      const cls = classes.find((c) => c.id === structForm.classId);
      const payload = {
        ...structForm,
        title: structForm.title.trim(),
        category: structForm.category.trim() || 'Tuition',
        amount: amt,
        className: cls ? `${cls.payload?.name} ${cls.payload?.section || ''}` : 'All Classes',
      };
      if (editingStructure) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'fee_structures',
          docId: editingStructure.id,
          fullPayload: payload,
          authUser,
          auditAction: 'FEE_STRUCTURE_UPDATED',
          actorName: session.name,
        });
        notify('Fee structure updated.');
      } else {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'fee_structures',
          recordType: 'fee_structure',
          payload,
          authUser,
          auditAction: 'FEE_STRUCTURE_CREATED',
          actorName: session.name,
        });
        notify('Fee structure saved.');
      }
      setEditingStructure(null);
      setStructForm({ title: '', category: 'Tuition', classId: '', amount: '5000', frequency: 'Monthly' });
      await load();
    } catch (err: any) {
      notify(err?.message || 'Unable to save fee structure.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function createDemand(e: React.FormEvent) {
    e.preventDefault();
    const stu = students.find((s) => s.id === demandForm.studentId);
    if (!stu) return;
    const gross = Number(demandForm.amount) || 0;
    const discountRaw = Number(demandForm.discount) || 0;
    if (gross <= 0) {
      notify('Fee demand amount must be greater than zero.', 'error');
      return;
    }
    if (discountRaw < 0 || discountRaw > gross) {
      notify('Concession must be between ₹0 and total demand amount.', 'error');
      return;
    }
    setBusy(true);
    try {
      const discount = Math.min(gross, discountRaw);
      const net = Math.max(0, gross - discount);
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'fees',
        recordType: 'fee',
        status: net === 0 ? 'PAID' : 'PENDING',
        userEmail: stu.payload?.guardianEmail || null,
        payload: {
          studentId: stu.id,
          studentName: stu.payload?.name,
          admissionNo: stu.payload?.admissionNo,
          className: stu.payload?.className || '',
          guardianEmail: stu.payload?.guardianEmail || '',
          title: demandForm.title.trim(),
          grossAmount: gross,
          discount,
          amount: net,
          paidAmount: 0,
          dueDate: demandForm.dueDate,
        },
        authUser,
        auditAction: 'FEE_DEMAND_CREATED',
        actorName: session.name,
      });
      await load();
      notify(`Fee demand created for ${stu.payload?.name}.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to assign fee demand.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteFeeEntity() {
    if (!deleteFeeTarget) return;
    setBusy(true);
    try {
      await deleteSchoolRecord({
        schoolId: session.schoolId,
        subcollection: deleteFeeTarget.subcollection,
        docId: deleteFeeTarget.doc.id,
        authUser,
        actorName: session.name,
      });
      setDeleteFeeTarget(null);
      await load();
      notify(`${deleteFeeTarget.label} deleted.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to delete record.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function collectPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!collectTarget) return;
    const due = Math.max(0, Number(collectTarget.payload?.amount || 0) - Number(collectTarget.payload?.paidAmount || 0));
    const amt = Number(payAmount) || 0;
    if (amt <= 0 || amt > due) {
      notify(`Enter an amount between ₹1 and ₹${due}.`, 'error');
      return;
    }
    setBusy(true);
    try {
      const nextPaid = Number(collectTarget.payload?.paidAmount || 0) + amt;
      const total = Number(collectTarget.payload?.amount || 0);
      const nextStatus = nextPaid >= total ? 'PAID' : 'PARTIAL';
      const receiptNumber = `REC-${Date.now().toString().slice(-6)}`;

      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'fees',
        docId: collectTarget.id,
        status: nextStatus,
        payloadPatch: { paidAmount: nextPaid, lastPaidAt: new Date().toISOString() },
        authUser,
        auditAction: 'FEE_COLLECTED',
        actorName: session.name,
      });

      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'fee_receipts',
        recordType: 'fee_receipt',
        status: 'ISSUED',
        userEmail: collectTarget.payload?.guardianEmail || null,
        payload: {
          receiptNumber,
          feeId: collectTarget.id,
          studentId: collectTarget.payload?.studentId,
          studentName: collectTarget.payload?.studentName,
          admissionNo: collectTarget.payload?.admissionNo,
          className: collectTarget.payload?.className,
          feeTitle: collectTarget.payload?.title,
          totalAmount: total,
          amountPaid: amt,
          balanceRemaining: Math.max(0, total - nextPaid),
          paymentMode: payMode,
          utrOrRef: payRef.trim() || 'Office Cash',
          paymentDate: new Date().toISOString().slice(0, 10),
          collectedBy: session.name,
        },
        authUser,
      });

      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'ledger_entries',
        recordType: 'ledger',
        status: 'POSTED',
        payload: {
          entryType: 'INCOME',
          category: 'Student Fees',
          reference: receiptNumber,
          amount: amt,
          description: `${collectTarget.payload?.title} — ${collectTarget.payload?.studentName}`,
          entryDate: new Date().toISOString().slice(0, 10),
        },
        authUser,
      });

      if (collectTarget.payload?.guardianEmail) {
        await createNotification(authUser, {
          schoolId: session.schoolId,
          schoolName: session.schoolName,
          userEmail: collectTarget.payload.guardianEmail,
          title: `Fee Receipt ${receiptNumber}`,
          body: `Payment of ${formatMoney(amt)} received for ${collectTarget.payload?.studentName} (${collectTarget.payload?.title}).`,
          category: 'FEE_RECEIPT',
          accessEmails: [collectTarget.payload.guardianEmail, session.authEmail],
        });
      }

      setCollectTarget(null);
      setPayAmount('');
      setPayRef('');
      await load();
      notify(`Payment collected · Receipt ${receiptNumber} generated.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to record fee payment.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function requestRefund(e: React.FormEvent) {
    e.preventDefault();
    const rec = receipts.find((r) => r.id === refundForm.receiptId);
    if (!rec) return;
    const amt = Number(refundForm.amount) || 0;
    if (amt <= 0 || amt > Number(rec.payload?.amountPaid || 0)) {
      notify('Refund amount cannot exceed receipt payment.', 'error');
      return;
    }
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'fee_refunds',
        recordType: 'fee_refund',
        status: 'PENDING',
        payload: {
          receiptId: rec.id,
          receiptNumber: rec.payload?.receiptNumber,
          studentName: rec.payload?.studentName,
          amount: amt,
          reason: refundForm.reason.trim(),
          requestedByEmail: session.memberEmail,
          requestedByName: session.name,
        },
        authUser,
        auditAction: 'FEE_REFUND_REQUESTED',
        actorName: session.name,
      });
      setRefundModal(false);
      setRefundForm({ receiptId: '', amount: '', reason: '' });
      await load();
      notify('Refund request submitted for approval.');
    } catch (err: any) {
      notify(err?.message || 'Unable to submit refund request.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function advanceRefund(rf: SchoolEntityDoc<any>, action: 'APPROVED' | 'REJECTED' | 'PAID') {
    if (action === 'APPROVED' && rf.payload?.requestedByEmail === session.memberEmail && !session.isPlatformOwner) {
      notify('Separation of duties: requester cannot approve their own refund.', 'error');
      return;
    }
    if (action === 'PAID' && (rf.payload?.requestedByEmail === session.memberEmail || rf.payload?.approvedByEmail === session.memberEmail) && !session.isPlatformOwner) {
      notify('Separation of duties: payer must be distinct from requester and approver.', 'error');
      return;
    }
    setBusy(true);
    try {
      const patch: Record<string, any> =
        action === 'PAID'
          ? { paidByEmail: session.memberEmail, paidByName: session.name, paidAt: new Date().toISOString() }
          : { approvedByEmail: session.memberEmail, approvedByName: session.name, reviewedAt: new Date().toISOString() };
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'fee_refunds',
        docId: rf.id,
        status: action,
        payloadPatch: patch,
        authUser,
        auditAction: `FEE_REFUND_${action}`,
        actorName: session.name,
      });
      if (action === 'PAID') {
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'ledger_entries',
          recordType: 'ledger',
          status: 'POSTED',
          payload: {
            entryType: 'EXPENSE',
            category: 'Fee Refund',
            reference: rf.payload?.receiptNumber,
            amount: Number(rf.payload?.amount || 0),
            description: `Refund for ${rf.payload?.studentName}`,
            entryDate: new Date().toISOString().slice(0, 10),
          },
          authUser,
        });
      }
      await load();
      notify(`Refund marked ${action.toLowerCase()}.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to update refund workflow.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const defaulters = useMemo(
    () => fees.filter((f) => Number(f.payload?.amount || 0) > Number(f.payload?.paidAmount || 0)),
    [fees],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[
          ['demands', 'Fee Demands & Collection'],
          ['structures', 'Fee Structures'],
          ['receipts', 'Receipts & PDF'],
          ['refunds', 'Refund Workflow'],
          ['defaulters', `Defaulters (${defaulters.length})`],
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setSubTab(k as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
              subTab === k
                ? 'bg-gradient-to-r from-[#0ba7ff] to-[#6f46f5] text-white'
                : 'border border-[#274d83] bg-[#081530] text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'demands' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form onSubmit={createDemand} className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-4 space-y-3 h-fit">
            <h3 className="text-base font-bold text-white">Assign Student Fee Demand</h3>
            <select className="erp-input" required value={demandForm.studentId} onChange={(e) => setDemandForm({ ...demandForm, studentId: e.target.value })}>
              <option value="">Select Student *</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.payload?.name} ({s.payload?.className || 'No Class'})</option>
              ))}
            </select>
            <input className="erp-input" required placeholder="Fee Title (e.g. Term 1 Tuition)" value={demandForm.title} onChange={(e) => setDemandForm({ ...demandForm, title: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" className="erp-input" required placeholder="Amount ₹" value={demandForm.amount} onChange={(e) => setDemandForm({ ...demandForm, amount: e.target.value })} />
              <input type="number" className="erp-input" placeholder="Concession ₹" value={demandForm.discount} onChange={(e) => setDemandForm({ ...demandForm, discount: e.target.value })} />
            </div>
            <input type="date" className="erp-input" value={demandForm.dueDate} onChange={(e) => setDemandForm({ ...demandForm, dueDate: e.target.value })} />
            <button type="submit" disabled={busy} className="erp-btn-primary w-full">Assign Fee Demand</button>
          </form>
          <div className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-8">
            <DataTable
              data={fees}
              rowKey={(r) => r.id}
              columns={[
                { key: 'stu', header: 'Student', render: (r) => <div><b>{r.payload?.studentName}</b><p className="text-[11px] text-slate-400">{r.payload?.className}</p></div> },
                { key: 'title', header: 'Fee', render: (r) => r.payload?.title },
                { key: 'net', header: 'Net Due', render: (r) => <span className="tabular-nums">{formatMoney(r.payload?.amount)}</span> },
                { key: 'paid', header: 'Paid', render: (r) => <span className="tabular-nums text-emerald-300">{formatMoney(r.payload?.paidAmount)}</span> },
                { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status || 'PENDING'} /> },
                {
                  key: 'act',
                  header: 'Action',
                  render: (r) => {
                    const paidAmt = Number(r.payload?.paidAmount || 0);
                    const rem = Math.max(0, Number(r.payload?.amount || 0) - paidAmt);
                    return (
                      <div className="flex items-center gap-1.5">
                        {rem > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setCollectTarget(r);
                              setPayAmount(String(rem));
                            }}
                            className="erp-btn-primary text-[11px] !py-1 !px-2.5"
                          >
                            Collect
                          </button>
                        ) : (
                          <span className="text-xs text-emerald-400">Settled</span>
                        )}
                        {paidAmt === 0 && (
                          <button
                            type="button"
                            onClick={() => setDeleteFeeTarget({ subcollection: 'fees', doc: r, label: `Fee demand for ${r.payload?.studentName}` })}
                            className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/20"
                            title="Delete unpaid fee demand"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  },
                },
              ]}
            />
          </div>
        </div>
      )}

      {subTab === 'structures' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form onSubmit={saveStructure} className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-4 space-y-3 h-fit">
            <h3 className="text-base font-bold text-white">{editingStructure ? 'Edit Fee Structure' : 'Create Fee Structure'}</h3>
            <input className="erp-input" required placeholder="Structure Name" value={structForm.title} onChange={(e) => setStructForm({ ...structForm, title: e.target.value })} />
            <input className="erp-input" placeholder="Category (Tuition, Lab, Exam)" value={structForm.category} onChange={(e) => setStructForm({ ...structForm, category: e.target.value })} />
            <select className="erp-input" value={structForm.classId} onChange={(e) => setStructForm({ ...structForm, classId: e.target.value })}>
              <option value="">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.payload?.name} {c.payload?.section}</option>
              ))}
            </select>
            <input type="number" min={1} className="erp-input" required placeholder="Amount ₹" value={structForm.amount} onChange={(e) => setStructForm({ ...structForm, amount: e.target.value })} />
            <select className="erp-input" value={structForm.frequency} onChange={(e) => setStructForm({ ...structForm, frequency: e.target.value })}>
              <option>Monthly</option>
              <option>Quarterly</option>
              <option>Annual</option>
              <option>One-Time</option>
            </select>
            <div className="flex gap-2">
              {editingStructure && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingStructure(null);
                    setStructForm({ title: '', category: 'Tuition', classId: '', amount: '5000', frequency: 'Monthly' });
                  }}
                  className="erp-btn-secondary flex-1"
                >
                  Cancel
                </button>
              )}
              <button type="submit" disabled={busy} className="erp-btn-primary flex-1">
                {editingStructure ? 'Update Structure' : 'Save Structure'}
              </button>
            </div>
          </form>
          <div className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-8">
            <DataTable
              data={structures}
              rowKey={(r) => r.id}
              columns={[
                { key: 'title', header: 'Structure', render: (r) => <b>{r.payload?.title}</b> },
                { key: 'cat', header: 'Category', render: (r) => r.payload?.category },
                { key: 'cls', header: 'Class', render: (r) => r.payload?.className },
                { key: 'freq', header: 'Frequency', render: (r) => r.payload?.frequency },
                { key: 'amt', header: 'Amount', render: (r) => <span className="tabular-nums">{formatMoney(r.payload?.amount)}</span> },
                {
                  key: 'act',
                  header: 'Actions',
                  render: (r) => (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStructure(r);
                          setStructForm({
                            title: r.payload?.title || '',
                            category: r.payload?.category || 'Tuition',
                            classId: r.payload?.classId || '',
                            amount: String(r.payload?.amount || ''),
                            frequency: r.payload?.frequency || 'Monthly',
                          });
                        }}
                        className="p-1.5 rounded-lg border border-[#2a528a] text-sky-300 hover:bg-[#122b57]"
                        title="Edit fee structure"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteFeeTarget({ subcollection: 'fee_structures', doc: r, label: `Structure ${r.payload?.title}` })}
                        className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/20"
                        title="Delete fee structure"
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

      {subTab === 'receipts' && (
        <div className="erp-glass rounded-2xl p-4 sm:p-5">
          <DataTable
            data={receipts}
            rowKey={(r) => r.id}
            actions={
              <button type="button" onClick={() => setRefundModal(true)} className="erp-btn-secondary text-xs">
                Request Refund
              </button>
            }
            columns={[
              { key: 'no', header: 'Receipt #', render: (r) => <span className="font-mono text-cyan-300">{r.payload?.receiptNumber}</span> },
              { key: 'stu', header: 'Student', render: (r) => <b>{r.payload?.studentName}</b> },
              { key: 'fee', header: 'Fee', render: (r) => r.payload?.feeTitle },
              { key: 'amt', header: 'Paid', render: (r) => <span className="tabular-nums text-emerald-300">{formatMoney(r.payload?.amountPaid)}</span> },
              { key: 'mode', header: 'Mode / Ref', render: (r) => `${r.payload?.paymentMode} · ${r.payload?.utrOrRef}` },
              {
                key: 'pdf',
                header: 'PDF',
                render: (r) => (
                  <button
                    type="button"
                    onClick={() =>
                      generateFeeReceiptPdf({
                        schoolName: session.schoolName,
                        receiptNumber: r.payload?.receiptNumber,
                        studentName: r.payload?.studentName,
                        admissionNo: r.payload?.admissionNo,
                        className: r.payload?.className,
                        feeTitle: r.payload?.feeTitle,
                        paymentDate: r.payload?.paymentDate,
                        paymentMode: r.payload?.paymentMode,
                        utrOrRef: r.payload?.utrOrRef,
                        totalAmount: r.payload?.totalAmount,
                        paidNow: r.payload?.amountPaid,
                        balanceRemaining: r.payload?.balanceRemaining,
                        collectedBy: r.payload?.collectedBy,
                      })
                    }
                    className="erp-btn-secondary text-[11px] !py-1 !px-2.5"
                  >
                    <FileText className="w-3.5 h-3.5" /> Receipt PDF
                  </button>
                ),
              },
            ]}
          />
        </div>
      )}

      {subTab === 'refunds' && (
        <div className="erp-glass rounded-2xl p-4 sm:p-5">
          <DataTable
            data={refunds}
            rowKey={(r) => r.id}
            actions={
              <button type="button" onClick={() => setRefundModal(true)} className="erp-btn-primary text-xs">
                <Plus className="w-4 h-4" /> New Refund Request
              </button>
            }
            columns={[
              { key: 'rc', header: 'Receipt #', render: (r) => <span className="font-mono text-cyan-300">{r.payload?.receiptNumber}</span> },
              { key: 'stu', header: 'Student', render: (r) => r.payload?.studentName },
              { key: 'amt', header: 'Amount', render: (r) => formatMoney(r.payload?.amount) },
              { key: 'reason', header: 'Reason', render: (r) => r.payload?.reason },
              { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status || 'PENDING'} /> },
              {
                key: 'act',
                header: 'Workflow',
                render: (r) => (
                  <div className="flex gap-1.5">
                    {r.status === 'PENDING' && (
                      <>
                        <button type="button" disabled={busy} onClick={() => advanceRefund(r, 'APPROVED')} className="erp-btn-primary text-[11px] !py-1 !px-2.5">Approve</button>
                        <button type="button" disabled={busy} onClick={() => advanceRefund(r, 'REJECTED')} className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 text-[11px]">Reject</button>
                      </>
                    )}
                    {r.status === 'APPROVED' && (
                      <button type="button" disabled={busy} onClick={() => advanceRefund(r, 'PAID')} className="erp-btn-primary text-[11px] !py-1 !px-2.5">Pay Refund</button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {subTab === 'defaulters' && (
        <div className="erp-glass rounded-2xl p-4 sm:p-5">
          <DataTable
            data={defaulters}
            rowKey={(r) => r.id}
            actions={
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    'fee-defaulters',
                    ['Student', 'Class', 'Fee Title', 'Due Amount', 'Paid', 'Balance', 'Due Date'],
                    defaulters.map((d) => [
                      d.payload?.studentName,
                      d.payload?.className,
                      d.payload?.title,
                      d.payload?.amount,
                      d.payload?.paidAmount,
                      Number(d.payload?.amount || 0) - Number(d.payload?.paidAmount || 0),
                      d.payload?.dueDate,
                    ]),
                  )
                }
                className="erp-btn-secondary text-xs"
              >
                <Download className="w-3.5 h-3.5" /> Export Defaulters CSV
              </button>
            }
            columns={[
              { key: 'stu', header: 'Student', render: (r) => <b>{r.payload?.studentName}</b> },
              { key: 'cls', header: 'Class', render: (r) => r.payload?.className },
              { key: 'title', header: 'Fee', render: (r) => r.payload?.title },
              {
                key: 'bal',
                header: 'Balance Due',
                render: (r) => (
                  <span className="text-rose-300 font-bold tabular-nums">
                    {formatMoney(Number(r.payload?.amount || 0) - Number(r.payload?.paidAmount || 0))}
                  </span>
                ),
              },
              { key: 'due', header: 'Due Date', render: (r) => r.payload?.dueDate },
            ]}
          />
        </div>
      )}

      <Modal open={Boolean(collectTarget)} title={`Collect Fee — ${collectTarget?.payload?.studentName}`} onClose={() => setCollectTarget(null)} maxWidth="max-w-md">
        <form onSubmit={collectPayment} className="space-y-3">
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Amount to Collect (₹) *</span>
            <input type="number" required className="erp-input" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
          </label>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Payment Mode</span>
            <select className="erp-input" value={payMode} onChange={(e) => setPayMode(e.target.value)}>
              <option>UPI</option>
              <option>Cash</option>
              <option>Bank Transfer</option>
              <option>Cheque</option>
            </select>
          </label>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>UTR / Reference</span>
            <input className="erp-input" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Optional for cash" />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCollectTarget(null)} className="erp-btn-secondary">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary">Confirm Collection</button>
          </div>
        </form>
      </Modal>

      <Modal open={refundModal} title="Request Fee Refund" onClose={() => setRefundModal(false)} maxWidth="max-w-md">
        <form onSubmit={requestRefund} className="space-y-3">
          <select className="erp-input" required value={refundForm.receiptId} onChange={(e) => setRefundForm({ ...refundForm, receiptId: e.target.value })}>
            <option value="">Select Receipt *</option>
            {receipts.map((r) => (
              <option key={r.id} value={r.id}>{r.payload?.receiptNumber} — {r.payload?.studentName} ({formatMoney(r.payload?.amountPaid)})</option>
            ))}
          </select>
          <input type="number" className="erp-input" required placeholder="Refund Amount ₹" value={refundForm.amount} onChange={(e) => setRefundForm({ ...refundForm, amount: e.target.value })} />
          <input className="erp-input" required placeholder="Reason for refund" value={refundForm.reason} onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRefundModal(false)} className="erp-btn-secondary">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary">Submit Request</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteFeeTarget)}
        title={`Delete ${deleteFeeTarget?.label}?`}
        message="This removes the selected fee record permanently."
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={confirmDeleteFeeEntity}
        onCancel={() => setDeleteFeeTarget(null)}
      />
    </div>
  );
}

export function PayrollView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [runs, setRuns] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [items, setItems] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [staff, setStaff] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [overtime, setOvertime] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [monthLabel, setMonthLabel] = useState(new Date().toISOString().slice(0, 7));
  const [payModal, setPayModal] = useState<SchoolEntityDoc<any> | null>(null);
  const [utr, setUtr] = useState('');
  const [deleteRunTarget, setDeleteRunTarget] = useState<SchoolEntityDoc<any> | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [rn, it, sf, ot] = await Promise.all([
        listSchoolSubcollection(session.schoolId, 'salary_runs', authUser),
        listSchoolSubcollection(session.schoolId, 'payroll_items', authUser),
        listSchoolSubcollection(session.schoolId, 'staff', authUser),
        listSchoolSubcollection(session.schoolId, 'overtime_entries', authUser),
      ]);
      setRuns(rn);
      setItems(it);
      setStaff(sf.filter((s) => s.status === 'ACTIVE'));
      setOvertime(ot);
    } catch (err: any) {
      notify(err?.message || 'Unable to load payroll data.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  async function generateRun() {
    if (!staff.length) {
      notify('Add active staff members before generating payroll.', 'error');
      return;
    }
    if (runs.some((r) => r.payload?.monthLabel === monthLabel)) {
      notify(`A payroll run already exists for ${monthLabel}.`, 'error');
      return;
    }
    setBusy(true);
    try {
      let totalNet = 0;
      const runDoc = await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'salary_runs',
        recordType: 'salary_run',
        status: 'DRAFT',
        payload: {
          monthLabel,
          staffCount: staff.length,
          totalNet: 0,
          createdByEmail: session.memberEmail,
          createdByName: session.name,
        },
        authUser,
        auditAction: 'PAYROLL_GENERATED',
        actorName: session.name,
      });

      for (const s of staff) {
        const basic = Number(s.payload?.basicSalary || 0);
        const allow = Number(s.payload?.allowances || 0);
        const approvedOt = overtime
          .filter((o) => o.status === 'APPROVED' && (o.payload?.staffEmail === s.payload?.email || o.payload?.staffId === s.id) && String(o.payload?.date || '').startsWith(monthLabel))
          .reduce((sum, o) => sum + Number(o.payload?.amount || 0), 0);
        const net = basic + allow + approvedOt;
        totalNet += net;
        await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'payroll_items',
          recordType: 'payroll_item',
          status: 'DRAFT',
          userEmail: s.payload?.email || null,
          payload: {
            runId: runDoc.id,
            monthLabel,
            staffId: s.id,
            staffName: s.payload?.name,
            staffEmail: s.payload?.email,
            employeeCode: s.payload?.employeeCode,
            designation: s.payload?.designation,
            departmentName: s.payload?.departmentName || 'General',
            basicSalary: basic,
            allowances: allow,
            overtimePay: approvedOt,
            deductions: 0,
            netSalary: net,
          },
          authUser,
        });
      }

      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'salary_runs',
        docId: runDoc.id,
        payloadPatch: { totalNet },
        authUser,
      });
      await load();
      notify(`Payroll run generated for ${monthLabel}.`);
    } catch (err: any) {
      notify(err?.message || 'Unable to generate payroll run.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function deleteDraftRun() {
    if (!deleteRunTarget || deleteRunTarget.status !== 'DRAFT') return;
    setBusy(true);
    try {
      const linked = items.filter((i) => i.payload?.runId === deleteRunTarget.id);
      for (const it of linked) {
        await deleteSchoolRecord({ schoolId: session.schoolId, subcollection: 'payroll_items', docId: it.id, authUser });
      }
      await deleteSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'salary_runs',
        docId: deleteRunTarget.id,
        authUser,
        actorName: session.name,
      });
      setDeleteRunTarget(null);
      await load();
      notify('Draft payroll run deleted.');
    } catch (err: any) {
      notify(err?.message || 'Unable to delete draft payroll run.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function approveRun(run: SchoolEntityDoc<any>) {
    if (run.payload?.createdByEmail === session.memberEmail && !session.isPlatformOwner) {
      notify('Separation of duties: payroll creator cannot approve their own run.', 'error');
      return;
    }
    setBusy(true);
    try {
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'salary_runs',
        docId: run.id,
        status: 'APPROVED',
        payloadPatch: { approvedByEmail: session.memberEmail, approvedByName: session.name },
        authUser,
        auditAction: 'PAYROLL_APPROVED',
        actorName: session.name,
      });
      for (const it of items.filter((i) => i.payload?.runId === run.id)) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'payroll_items',
          docId: it.id,
          status: 'APPROVED',
          authUser,
        });
      }
      await load();
      notify('Payroll run approved.');
    } catch (err: any) {
      notify(err?.message || 'Unable to approve payroll run.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function payRun(e: React.FormEvent) {
    e.preventDefault();
    if (!payModal || !utr.trim()) return;
    if (payModal.status === 'PAID') {
      notify('Duplicate payment prevented: run already paid.', 'error');
      return;
    }
    if ((payModal.payload?.createdByEmail === session.memberEmail || payModal.payload?.approvedByEmail === session.memberEmail) && !session.isPlatformOwner) {
      notify('Separation of duties: payer must differ from creator and approver.', 'error');
      return;
    }
    setBusy(true);
    try {
      const paidDate = new Date().toISOString().slice(0, 10);
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'salary_runs',
        docId: payModal.id,
        status: 'PAID',
        payloadPatch: { utr: utr.trim(), paidAt: paidDate, paidByName: session.name },
        authUser,
        auditAction: 'PAYROLL_PAID',
        actorName: session.name,
      });
      for (const it of items.filter((i) => i.payload?.runId === payModal.id)) {
        await updateSchoolRecord({
          schoolId: session.schoolId,
          subcollection: 'payroll_items',
          docId: it.id,
          status: 'PAID',
          payloadPatch: { utr: utr.trim(), paidAt: paidDate },
          authUser,
        });
      }
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'ledger_entries',
        recordType: 'ledger',
        status: 'POSTED',
        payload: {
          entryType: 'EXPENSE',
          category: 'Staff Payroll',
          reference: utr.trim(),
          amount: Number(payModal.payload?.totalNet || 0),
          description: `Payroll disbursement for ${payModal.payload?.monthLabel}`,
          entryDate: paidDate,
        },
        authUser,
      });
      setPayModal(null);
      setUtr('');
      await load();
      notify('Payroll disbursed and posted to ledger.');
    } catch (err: any) {
      notify(err?.message || 'Unable to disburse payroll.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="erp-glass rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-white">Monthly Payroll &amp; Payslips</h3>
          <p className="text-xs text-slate-400">Draft → Separate Approval → UTR Disbursement → Payslip PDF</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input type="month" value={monthLabel} onChange={(e) => setMonthLabel(e.target.value)} className="erp-input !w-auto" />
          <button type="button" disabled={busy} onClick={generateRun} className="erp-btn-primary">
            <Plus className="w-4 h-4" /> Generate Run
          </button>
        </div>
      </div>

      <div className="erp-glass rounded-2xl p-4 sm:p-5">
        <DataTable
          data={runs}
          rowKey={(r) => r.id}
          columns={[
            { key: 'month', header: 'Month', render: (r) => <b>{r.payload?.monthLabel}</b> },
            { key: 'cnt', header: 'Staff Count', render: (r) => r.payload?.staffCount },
            { key: 'tot', header: 'Total Net Pay', render: (r) => <b className="tabular-nums text-cyan-300">{formatMoney(r.payload?.totalNet)}</b> },
            { key: 'utr', header: 'UTR / Ref', render: (r) => r.payload?.utr || 'Pending' },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status || 'DRAFT'} /> },
            {
              key: 'act',
              header: 'Workflow',
              render: (r) => (
                <div className="flex gap-1.5">
                  {r.status === 'DRAFT' && (
                    <>
                      <button type="button" disabled={busy} onClick={() => approveRun(r)} className="erp-btn-primary text-[11px] !py-1 !px-2.5">
                        Approve Run
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setDeleteRunTarget(r)}
                        className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/20"
                        title="Delete draft payroll run"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  {r.status === 'APPROVED' && (
                    <button type="button" disabled={busy} onClick={() => setPayModal(r)} className="erp-btn-primary text-[11px] !py-1 !px-2.5">
                      Pay &amp; Post UTR
                    </button>
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>

      <div className="erp-glass rounded-2xl p-4 sm:p-5">
        <h3 className="text-base font-bold text-white mb-3">Employee Payslips</h3>
        <DataTable
          data={items}
          rowKey={(r) => r.id}
          columns={[
            { key: 'month', header: 'Month', render: (r) => r.payload?.monthLabel },
            { key: 'emp', header: 'Employee', render: (r) => <b>{r.payload?.staffName}</b> },
            { key: 'basic', header: 'Basic + Allow', render: (r) => formatMoney(Number(r.payload?.basicSalary || 0) + Number(r.payload?.allowances || 0)) },
            { key: 'ot', header: 'Overtime', render: (r) => formatMoney(r.payload?.overtimePay) },
            { key: 'net', header: 'Net Salary', render: (r) => <b className="text-emerald-300 tabular-nums">{formatMoney(r.payload?.netSalary)}</b> },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status || 'DRAFT'} /> },
            {
              key: 'pdf',
              header: 'Payslip',
              render: (r) => (
                <button
                  type="button"
                  onClick={() =>
                    generatePayslipPdf({
                      schoolName: session.schoolName,
                      monthLabel: r.payload?.monthLabel,
                      employeeName: r.payload?.staffName,
                      employeeCode: r.payload?.employeeCode,
                      designation: r.payload?.designation,
                      department: r.payload?.departmentName,
                      basicSalary: r.payload?.basicSalary,
                      allowances: r.payload?.allowances,
                      overtimePay: r.payload?.overtimePay,
                      deductions: r.payload?.deductions || 0,
                      netSalary: r.payload?.netSalary,
                      status: r.status || 'DRAFT',
                      utr: r.payload?.utr,
                      paidAt: r.payload?.paidAt,
                    })
                  }
                  className="erp-btn-secondary text-[11px] !py-1 !px-2.5"
                >
                  <FileText className="w-3.5 h-3.5" /> PDF
                </button>
              ),
            },
          ]}
        />
      </div>

      <Modal open={Boolean(payModal)} title={`Disburse Payroll — ${payModal?.payload?.monthLabel}`} onClose={() => setPayModal(null)} maxWidth="max-w-md">
        <form onSubmit={payRun} className="space-y-4">
          <p className="text-xs text-slate-300">Total Net Disbursement: <b className="text-white">{formatMoney(payModal?.payload?.totalNet)}</b></p>
          <input className="erp-input" required placeholder="Bank UTR / Batch Reference" value={utr} onChange={(e) => setUtr(e.target.value)} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPayModal(null)} className="erp-btn-secondary">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary">Confirm Disbursement</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteRunTarget)}
        title={`Delete Draft Payroll (${deleteRunTarget?.payload?.monthLabel})?`}
        message="This removes the draft payroll run and its employee payslip drafts so you can regenerate it."
        confirmLabel="Delete Draft"
        danger
        busy={busy}
        onConfirm={deleteDraftRun}
        onCancel={() => setDeleteRunTarget(null)}
      />
    </div>
  );
}

export function ExpensesFundsView({
  session,
  authUser,
  notify,
  departmentScopeOnly = false,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
  departmentScopeOnly?: boolean;
}) {
  const canApproveFunds = hasModulePermission(session, 'expenses', 'approve') && !departmentScopeOnly;
  const myDeptIds = useMemo(
    () =>
      Array.from(
        new Set(
          [session.departmentId, ...(session.departmentIds || [])].filter((x): x is string => Boolean(x)),
        ),
      ),
    [session.departmentId, session.departmentIds],
  );

  const [requests, setRequests] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [disbursements, setDisbursements] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [expenses, setExpenses] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [settlements, setSettlements] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [departments, setDepartments] = useState<Array<SchoolEntityDoc<any>>>([]);

  const [reqForm, setReqForm] = useState({ departmentId: session.departmentId || '', purpose: '', requestedAmount: '10000' });
  const [disbTarget, setDisbTarget] = useState<SchoolEntityDoc<any> | null>(null);
  const [disbForm, setDisbForm] = useState({ amount: '', utr: '' });
  const [expTarget, setExpTarget] = useState<SchoolEntityDoc<any> | null>(null);
  const [expForm, setExpForm] = useState<{ title: string; amount: string; billRef: string; attachments: AttachmentItem[] }>({
    title: '',
    amount: '',
    billRef: '',
    attachments: [],
  });
  const [galleryTarget, setGalleryTarget] = useState<{ title: string; items: AttachmentItem[] } | null>(null);
  const [settleTarget, setSettleTarget] = useState<SchoolEntityDoc<any> | null>(null);
  const [returnedCash, setReturnedCash] = useState('0');
  const [deleteFundTarget, setDeleteFundTarget] = useState<SchoolEntityDoc<any> | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [rq, db, ex, st, dep] = await Promise.all([
        listSchoolSubcollection(session.schoolId, 'fund_requests', authUser),
        listSchoolSubcollection(session.schoolId, 'fund_disbursements', authUser),
        listSchoolSubcollection(session.schoolId, 'fund_expenses', authUser),
        listSchoolSubcollection(session.schoolId, 'fund_settlements', authUser),
        listSchoolSubcollection(session.schoolId, 'departments', authUser),
      ]);
      const scopedReqs =
        departmentScopeOnly && myDeptIds.length > 0
          ? rq.filter((r) => myDeptIds.includes(r.payload?.departmentId) || r.payload?.requestedByEmail === session.memberEmail)
          : rq;
      const reqIds = new Set(scopedReqs.map((r) => r.id));
      setRequests(scopedReqs);
      setDisbursements(departmentScopeOnly && myDeptIds.length > 0 ? db.filter((d) => reqIds.has(d.payload?.requestId)) : db);
      setExpenses(departmentScopeOnly && myDeptIds.length > 0 ? ex.filter((x) => reqIds.has(x.payload?.requestId)) : ex);
      setSettlements(st);
      setDepartments(dep);
    } catch (err: any) {
      notify(err?.message || 'Unable to load fund management data.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  async function submitRequest(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(reqForm.requestedAmount) || 0;
    if (amt <= 0) {
      notify('Requested fund amount must be greater than zero.', 'error');
      return;
    }
    setBusy(true);
    try {
      const dept = departments.find((d) => d.id === (reqForm.departmentId || session.departmentId));
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'fund_requests',
        recordType: 'fund_request',
        status: 'PENDING',
        payload: {
          departmentId: dept?.id || session.departmentId || 'general',
          departmentName: dept?.payload?.name || session.departmentName || 'General',
          purpose: reqForm.purpose.trim(),
          requestedAmount: amt,
          approvedAmount: 0,
          requestedByName: session.name,
          requestedByEmail: session.memberEmail,
        },
        authUser,
        auditAction: 'FUND_REQUEST_CREATED',
        actorName: session.name,
      });
      setReqForm({ departmentId: session.departmentId || '', purpose: '', requestedAmount: '10000' });
      await load();
      notify('Department fund request submitted.');
    } catch (err: any) {
      notify(err?.message || 'Unable to submit fund request.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function deletePendingRequest() {
    if (!deleteFundTarget || deleteFundTarget.status !== 'PENDING') return;
    setBusy(true);
    try {
      await deleteSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'fund_requests',
        docId: deleteFundTarget.id,
        authUser,
        actorName: session.name,
      });
      setDeleteFundTarget(null);
      await load();
      notify('Pending fund request deleted.');
    } catch (err: any) {
      notify(err?.message || 'Unable to delete fund request.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function approveRequest(reqDoc: SchoolEntityDoc<any>) {
    setBusy(true);
    try {
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'fund_requests',
        docId: reqDoc.id,
        status: 'APPROVED',
        payloadPatch: { approvedAmount: Number(reqDoc.payload?.requestedAmount || 0), approvedBy: session.name },
        authUser,
        auditAction: 'FUND_REQUEST_APPROVED',
        actorName: session.name,
      });
      await load();
      notify('Fund request approved.');
    } catch (err: any) {
      notify(err?.message || 'Unable to approve fund request.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function disburseFunds(e: React.FormEvent) {
    e.preventDefault();
    if (!disbTarget) return;
    const amt = Number(disbForm.amount) || 0;
    const prevDisb = disbursements.filter((d) => d.payload?.requestId === disbTarget.id).reduce((s, d) => s + Number(d.payload?.amount || 0), 0);
    const approved = Number(disbTarget.payload?.approvedAmount || 0);
    if (amt <= 0 || prevDisb + amt > approved) {
      notify(`Disbursement exceeds approved amount (Remaining: ${formatMoney(approved - prevDisb)}).`, 'error');
      return;
    }
    if (disbursements.some((d) => d.payload?.utr === disbForm.utr.trim())) {
      notify('Duplicate UTR rejected: each transfer must have a unique UTR.', 'error');
      return;
    }
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'fund_disbursements',
        recordType: 'fund_disbursement',
        status: 'TRANSFERRED',
        payload: {
          requestId: disbTarget.id,
          amount: amt,
          utr: disbForm.utr.trim(),
          disbursedBy: session.name,
        },
        authUser,
        auditAction: 'FUND_DISBURSED',
        actorName: session.name,
      });
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'ledger_entries',
        recordType: 'ledger',
        status: 'POSTED',
        payload: {
          entryType: 'EXPENSE',
          category: 'Department Advance',
          reference: disbForm.utr.trim(),
          amount: amt,
          description: `${disbTarget.payload?.departmentName}: ${disbTarget.payload?.purpose}`,
          entryDate: new Date().toISOString().slice(0, 10),
        },
        authUser,
      });
      setDisbTarget(null);
      setDisbForm({ amount: '', utr: '' });
      await load();
      notify('Funds disbursed and posted to ledger.');
    } catch (err: any) {
      notify(err?.message || 'Unable to disburse funds.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function confirmReceipt(disb: SchoolEntityDoc<any>) {
    setBusy(true);
    try {
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'fund_disbursements',
        docId: disb.id,
        status: 'CONFIRMED',
        payloadPatch: { confirmedBy: session.name, confirmedAt: new Date().toISOString() },
        authUser,
      });
      await load();
      notify('Transfer receipt confirmed.');
    } catch (err: any) {
      notify(err?.message || 'Unable to confirm receipt.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function recordExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!expTarget) return;
    const confirmed = disbursements.filter((d) => d.payload?.requestId === expTarget.id && d.status === 'CONFIRMED').reduce((s, d) => s + Number(d.payload?.amount || 0), 0);
    const spent = expenses.filter((x) => x.payload?.requestId === expTarget.id).reduce((s, x) => s + Number(x.payload?.amount || 0), 0);
    const amt = Number(expForm.amount) || 0;
    if (amt <= 0 || spent + amt > confirmed) {
      notify(`Expense exceeds confirmed funds received (${formatMoney(confirmed - spent)} available).`, 'error');
      return;
    }
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'fund_expenses',
        recordType: 'fund_expense',
        status: 'RECORDED',
        payload: {
          requestId: expTarget.id,
          departmentId: expTarget.payload?.departmentId || '',
          departmentName: expTarget.payload?.departmentName || '',
          title: expForm.title.trim(),
          amount: amt,
          billRef: expForm.billRef.trim(),
          attachments: expForm.attachments,
          recordedBy: session.name,
        },
        authUser,
      });
      setExpTarget(null);
      setExpForm({ title: '', amount: '', billRef: '', attachments: [] });
      await load();
      notify('Department expense & bill receipts logged.');
    } catch (err: any) {
      notify(err?.message || 'Unable to record expense bill.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function submitSettlement(e: React.FormEvent) {
    e.preventDefault();
    if (!settleTarget) return;
    const reqDisb = disbursements.filter((d) => d.payload?.requestId === settleTarget.id);
    if (reqDisb.some((d) => d.status !== 'CONFIRMED')) {
      notify('All fund transfers must be confirmed before submitting settlement.', 'error');
      return;
    }
    const confirmed = reqDisb.reduce((s, d) => s + Number(d.payload?.amount || 0), 0);
    const spent = expenses.filter((x) => x.payload?.requestId === settleTarget.id).reduce((s, x) => s + Number(x.payload?.amount || 0), 0);
    const ret = Number(returnedCash) || 0;
    if (spent + ret !== confirmed) {
      notify(`Expenses (${formatMoney(spent)}) + Returned (${formatMoney(ret)}) must equal Confirmed Received (${formatMoney(confirmed)}).`, 'error');
      return;
    }
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'fund_settlements',
        recordType: 'fund_settlement',
        status: 'SUBMITTED',
        payload: {
          requestId: settleTarget.id,
          departmentName: settleTarget.payload?.departmentName,
          confirmedReceived: confirmed,
          expensesTotal: spent,
          returnedAmount: ret,
          submittedBy: session.name,
        },
        authUser,
      });
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'fund_requests',
        docId: settleTarget.id,
        status: 'SETTLED',
        authUser,
      });
      setSettleTarget(null);
      await load();
      notify('Fund settlement completed!');
    } catch (err: any) {
      notify(err?.message || 'Unable to submit settlement.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form onSubmit={submitRequest} className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-4 space-y-3 h-fit">
          <h3 className="text-base font-bold text-white">Request Department Fund</h3>
          {(!departmentScopeOnly || myDeptIds.length > 1) && (
            <select className="erp-input" value={reqForm.departmentId} onChange={(e) => setReqForm({ ...reqForm, departmentId: e.target.value })}>
              <option value="">{departmentScopeOnly ? 'Select Your Department' : 'General Office'}</option>
              {(departmentScopeOnly ? departments.filter((d) => myDeptIds.includes(d.id)) : departments).map((d) => (
                <option key={d.id} value={d.id}>{d.payload?.name}</option>
              ))}
            </select>
          )}
          <input className="erp-input" required placeholder="Purpose (e.g. Science Lab Consumables)" value={reqForm.purpose} onChange={(e) => setReqForm({ ...reqForm, purpose: e.target.value })} />
          <input type="number" className="erp-input" required placeholder="Amount ₹" value={reqForm.requestedAmount} onChange={(e) => setReqForm({ ...reqForm, requestedAmount: e.target.value })} />
          <button type="submit" disabled={busy} className="erp-btn-primary w-full">Submit Fund Request</button>
        </form>

        <div className="erp-glass rounded-2xl p-4 sm:p-5 lg:col-span-8">
          <DataTable
            data={requests}
            rowKey={(r) => r.id}
            columns={[
              { key: 'dept', header: 'Department', render: (r) => <b>{r.payload?.departmentName}</b> },
              { key: 'purp', header: 'Purpose', render: (r) => r.payload?.purpose },
              { key: 'req', header: 'Requested', render: (r) => formatMoney(r.payload?.requestedAmount) },
              { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status || 'PENDING'} /> },
              {
                key: 'act',
                header: 'Controls',
                render: (r) => (
                  <div className="flex flex-wrap gap-1.5">
                    {canApproveFunds && r.status === 'PENDING' && (
                      <button type="button" onClick={() => approveRequest(r)} className="erp-btn-primary text-[11px] !py-1 !px-2.5">Approve</button>
                    )}
                    {r.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => setDeleteFundTarget(r)}
                        className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/20"
                        title="Delete pending fund request"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {canApproveFunds && r.status === 'APPROVED' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDisbTarget(r);
                          setDisbForm({ amount: String(r.payload?.approvedAmount || ''), utr: '' });
                        }}
                        className="erp-btn-primary text-[11px] !py-1 !px-2.5"
                      >
                        Disburse
                      </button>
                    )}
                    {r.status === 'APPROVED' && (
                      <>
                        <button type="button" onClick={() => setExpTarget(r)} className="erp-btn-secondary text-[11px] !py-1 !px-2.5">Add Bill</button>
                        <button type="button" onClick={() => setSettleTarget(r)} className="erp-btn-secondary text-[11px] !py-1 !px-2.5">Settle</button>
                      </>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      </div>

      {disbursements.length > 0 && (
        <div className="erp-glass rounded-2xl p-4 sm:p-5">
          <h3 className="text-base font-bold text-white mb-3">Fund Transfers &amp; Confirmations</h3>
          <DataTable
            data={disbursements}
            rowKey={(r) => r.id}
            columns={[
              { key: 'utr', header: 'UTR', render: (r) => <span className="font-mono text-cyan-300">{r.payload?.utr}</span> },
              { key: 'amt', header: 'Amount', render: (r) => formatMoney(r.payload?.amount) },
              { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status || 'TRANSFERRED'} /> },
              {
                key: 'act',
                header: 'Confirm',
                render: (r) =>
                  r.status === 'TRANSFERRED' ? (
                    <button type="button" onClick={() => confirmReceipt(r)} className="erp-btn-primary text-[11px] !py-1 !px-2.5">
                      Confirm Receipt
                    </button>
                  ) : (
                    `Confirmed by ${r.payload?.confirmedBy}`
                  ),
              },
            ]}
          />
        </div>
      )}

      {expenses.length > 0 && (
        <div className="erp-glass rounded-2xl p-4 sm:p-5">
          <h3 className="text-base font-bold text-white mb-3">Recorded Expense Bills &amp; Receipts</h3>
          <DataTable
            data={expenses}
            rowKey={(r) => r.id}
            columns={[
              { key: 'dept', header: 'Department', render: (r) => r.payload?.departmentName || 'General' },
              { key: 'title', header: 'Expense / Vendor', render: (r) => <b>{r.payload?.title}</b> },
              { key: 'amt', header: 'Amount', render: (r) => <b className="tabular-nums text-amber-300">{formatMoney(r.payload?.amount)}</b> },
              { key: 'ref', header: 'Bill Ref', render: (r) => r.payload?.billRef || '—' },
              { key: 'by', header: 'Logged By', render: (r) => r.payload?.recordedBy || '—' },
              {
                key: 'bills',
                header: 'Bill Photos',
                render: (r) => {
                  const atts: AttachmentItem[] = Array.isArray(r.payload?.attachments) ? r.payload.attachments : [];
                  return atts.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setGalleryTarget({ title: `${r.payload?.title} — Bills`, items: atts })}
                      className="inline-flex items-center gap-1 text-xs text-cyan-300 underline"
                    >
                      <Paperclip className="w-3 h-3" /> {atts.length} file(s)
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500">—</span>
                  );
                },
              },
            ]}
          />
        </div>
      )}

      <Modal open={Boolean(disbTarget)} title={`Disburse Funds — ${disbTarget?.payload?.departmentName}`} onClose={() => setDisbTarget(null)} maxWidth="max-w-md">
        <form onSubmit={disburseFunds} className="space-y-3">
          <input type="number" required className="erp-input" placeholder="Amount ₹" value={disbForm.amount} onChange={(e) => setDisbForm({ ...disbForm, amount: e.target.value })} />
          <input required className="erp-input" placeholder="Unique Bank UTR" value={disbForm.utr} onChange={(e) => setDisbForm({ ...disbForm, utr: e.target.value })} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDisbTarget(null)} className="erp-btn-secondary">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary">Send Transfer</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(expTarget)} title="Record Department Expense Bill" onClose={() => setExpTarget(null)} maxWidth="max-w-lg">
        <form onSubmit={recordExpense} className="space-y-3">
          <input required className="erp-input" placeholder="Expense Item / Vendor" value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" required className="erp-input" placeholder="Amount ₹" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} />
            <input className="erp-input" placeholder="Bill / Invoice Reference" value={expForm.billRef} onChange={(e) => setExpForm({ ...expForm, billRef: e.target.value })} />
          </div>
          <MultiAttachmentInput
            attachments={expForm.attachments}
            onChange={(attachments) => setExpForm({ ...expForm, attachments })}
            presetCategories={['Bill / Invoice', 'Receipt', 'Voucher']}
            title="Upload Bill / Invoice Photos"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setExpTarget(null)} className="erp-btn-secondary">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary">Save Expense</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(settleTarget)} title="Submit Fund Settlement" onClose={() => setSettleTarget(null)} maxWidth="max-w-md">
        <form onSubmit={submitSettlement} className="space-y-3">
          <p className="text-xs text-slate-300">
            Expenses Logged:{' '}
            <b>{formatMoney(expenses.filter((x) => x.payload?.requestId === settleTarget?.id).reduce((s, x) => s + Number(x.payload?.amount || 0), 0))}</b>
          </p>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Unspent Cash Returned (₹)</span>
            <input type="number" required className="erp-input" value={returnedCash} onChange={(e) => setReturnedCash(e.target.value)} />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSettleTarget(null)} className="erp-btn-secondary">Cancel</button>
            <button type="submit" disabled={busy} className="erp-btn-primary">Finalize Settlement</button>
          </div>
        </form>
      </Modal>

      <AttachmentGalleryModal
        open={Boolean(galleryTarget)}
        title={galleryTarget?.title || 'Expense Bills'}
        attachments={galleryTarget?.items || []}
        onClose={() => setGalleryTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteFundTarget)}
        title="Delete Pending Fund Request?"
        message={`Remove fund request "${deleteFundTarget?.payload?.purpose}"?`}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={deletePendingRequest}
        onCancel={() => setDeleteFundTarget(null)}
      />
    </div>
  );
}

export function ReconciliationView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [ledger, setLedger] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [batches, setBatches] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [lg, bt] = await Promise.all([
        listSchoolSubcollection(session.schoolId, 'ledger_entries', authUser),
        listSchoolSubcollection(session.schoolId, 'reconciliations', authUser),
      ]);
      setLedger(lg);
      setBatches(bt);
    } catch (err: any) {
      notify(err?.message || 'Unable to load reconciliation batches.', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [session.schoolId]);

  const income = ledger.filter((l) => l.payload?.entryType === 'INCOME').reduce((s, l) => s + Number(l.payload?.amount || 0), 0);
  const expense = ledger.filter((l) => l.payload?.entryType === 'EXPENSE').reduce((s, l) => s + Number(l.payload?.amount || 0), 0);

  async function createBatch(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'reconciliations',
        recordType: 'reconciliation',
        status: 'OPEN',
        payload: {
          title: title.trim(),
          incomeTotal: income,
          expenseTotal: expense,
          netBalance: income - expense,
          createdByEmail: session.memberEmail,
          createdByName: session.name,
        },
        authUser,
        auditAction: 'RECONCILIATION_OPENED',
        actorName: session.name,
      });
      setTitle('');
      await load();
      notify('Reconciliation batch opened.');
    } catch (err: any) {
      notify(err?.message || 'Unable to open reconciliation batch.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function closeBatch(b: SchoolEntityDoc<any>) {
    if (b.payload?.createdByEmail === session.memberEmail && !session.isPlatformOwner) {
      notify('Separation of duties: a different reviewer must close this batch.', 'error');
      return;
    }
    setBusy(true);
    try {
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'reconciliations',
        docId: b.id,
        status: 'CLOSED',
        payloadPatch: { closedBy: session.name, closedAt: new Date().toISOString() },
        authUser,
        auditAction: 'RECONCILIATION_CLOSED',
        actorName: session.name,
      });
      await load();
      notify('Reconciliation batch closed.');
    } catch (err: any) {
      notify(err?.message || 'Unable to close reconciliation batch.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="erp-glass-emerald rounded-2xl p-4">
          <span className="text-xs text-emerald-300">Ledger Income</span>
          <p className="text-2xl font-bold text-white tabular-nums mt-1">{formatMoney(income)}</p>
        </div>
        <div className="erp-glass rounded-2xl p-4 border-rose-500/30">
          <span className="text-xs text-rose-300">Ledger Expenses</span>
          <p className="text-2xl font-bold text-white tabular-nums mt-1">{formatMoney(expense)}</p>
        </div>
        <div className="erp-glass-cyan rounded-2xl p-4">
          <span className="text-xs text-cyan-300">Net Cash Position</span>
          <p className="text-2xl font-bold text-white tabular-nums mt-1">{formatMoney(income - expense)}</p>
        </div>
      </div>

      <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-4">
        <form onSubmit={createBatch} className="flex flex-wrap gap-3 items-center justify-between">
          <input className="erp-input !max-w-sm" required placeholder="Reconciliation Batch Title (e.g. Nov 2026 Close)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="erp-btn-primary">Create Batch</button>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'school-ledger',
                  ['Date', 'Type', 'Category', 'Reference', 'Description', 'Amount'],
                  ledger.map((l) => [l.payload?.entryDate, l.payload?.entryType, l.payload?.category, l.payload?.reference, l.payload?.description, l.payload?.amount]),
                )
              }
              className="erp-btn-secondary"
            >
              <Download className="w-4 h-4" /> Export Ledger CSV
            </button>
          </div>
        </form>
        <DataTable
          data={batches}
          rowKey={(r) => r.id}
          columns={[
            { key: 'title', header: 'Batch', render: (r) => <b>{r.payload?.title}</b> },
            { key: 'inc', header: 'Income', render: (r) => formatMoney(r.payload?.incomeTotal) },
            { key: 'exp', header: 'Expense', render: (r) => formatMoney(r.payload?.expenseTotal) },
            { key: 'net', header: 'Net', render: (r) => formatMoney(r.payload?.netBalance) },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status || 'OPEN'} /> },
            {
              key: 'act',
              header: 'Action',
              render: (r) =>
                r.status === 'OPEN' ? (
                  <button type="button" onClick={() => closeBatch(r)} className="erp-btn-primary text-[11px] !py-1 !px-2.5">Close Batch</button>
                ) : (
                  `Closed by ${r.payload?.closedBy}`
                ),
            },
          ]}
        />
      </div>
    </div>
  );
}

export function ExcelImportView({
  session,
  authUser,
  notify,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [targetType, setTargetType] = useState<'students' | 'staff'>('students');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Array<Record<string, string>>>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({
    name: '',
    identifier: '',
    email: '',
    phone: '',
    secondary: '',
  });
  const [imports, setImports] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [busy, setBusy] = useState(false);

  async function loadImports() {
    try {
      setImports(await listSchoolSubcollection(session.schoolId, 'excel_imports', authUser));
    } catch (err: any) {
      notify(err?.message || 'Unable to load import history.', 'error');
    }
  }

  useEffect(() => {
    loadImports();
  }, [session.schoolId]);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    try {
      const parsed = await parseSpreadsheetFile(file);
      setHeaders(parsed.headers);
      setRows(parsed.rows);
      setMapping({
        name: parsed.headers.find((h) => h.toLowerCase().includes('name')) || parsed.headers[0] || '',
        identifier: parsed.headers.find((h) => /adm|roll|code|id/i.test(h)) || parsed.headers[1] || '',
        email: parsed.headers.find((h) => h.toLowerCase().includes('email')) || '',
        phone: parsed.headers.find((h) => /phone|mobile/i.test(h)) || '',
        secondary: parsed.headers.find((h) => /class|dept|role/i.test(h)) || '',
      });
      notify(`Parsed ${parsed.rows.length} rows from ${file.name}. Verify mapping before commit.`);
    } catch (e: any) {
      notify(e?.message || 'Unable to parse spreadsheet.', 'error');
    }
  }

  async function commitImport() {
    if (!rows.length || !mapping.name) return;
    setBusy(true);
    try {
      const createdIds: string[] = [];
      for (const r of rows) {
        const name = String(r[mapping.name] || '').trim();
        if (!name) continue;
        const payload =
          targetType === 'students'
            ? {
                name,
                admissionNo: r[mapping.identifier] || `ADM-${Date.now().toString().slice(-5)}`,
                guardianEmail: r[mapping.email] || '',
                guardianPhone: r[mapping.phone] || '',
                className: r[mapping.secondary] || '',
              }
            : {
                name,
                employeeCode: r[mapping.identifier] || `EMP-${Date.now().toString().slice(-4)}`,
                email: r[mapping.email] || '',
                phone: r[mapping.phone] || '',
                departmentName: r[mapping.secondary] || 'General',
                roleKey: 'teacher',
                basicSalary: 30000,
                allowances: 0,
              };
        const created = await createSchoolRecord({
          schoolId: session.schoolId,
          subcollection: targetType,
          recordType: targetType === 'students' ? 'student' : 'staff',
          payload,
          authUser,
        });
        createdIds.push(created.id);
      }

      await createSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'excel_imports',
        recordType: 'excel_import',
        status: 'COMMITTED',
        payload: {
          targetType,
          rowCount: createdIds.length,
          createdIds,
          importedBy: session.name,
        },
        authUser,
        auditAction: 'EXCEL_IMPORT_COMMITTED',
        actorName: session.name,
      });

      setRows([]);
      setHeaders([]);
      await loadImports();
      notify(`Imported ${createdIds.length} ${targetType} records successfully!`);
    } catch (err: any) {
      notify(err?.message || 'Bulk import failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function rollbackImport(job: SchoolEntityDoc<any>) {
    setBusy(true);
    try {
      const sub = job.payload?.targetType || 'students';
      for (const id of job.payload?.createdIds || []) {
        await deleteSchoolRecord({ schoolId: session.schoolId, subcollection: sub, docId: id, authUser }).catch(() => null);
      }
      await updateSchoolRecord({
        schoolId: session.schoolId,
        subcollection: 'excel_imports',
        docId: job.id,
        status: 'ROLLED_BACK',
        authUser,
        auditAction: 'EXCEL_IMPORT_ROLLED_BACK',
        actorName: session.name,
      });
      await loadImports();
      notify('Import batch rolled back.');
    } catch (err: any) {
      notify(err?.message || 'Unable to rollback import batch.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-cyan-400" /> Excel / CSV Bulk Import
            </h3>
            <p className="text-xs text-slate-400">Upload .xlsx or .csv, map columns, preview rows, commit or rollback.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select className="erp-input !w-auto" value={targetType} onChange={(e) => setTargetType(e.target.value as any)}>
              <option value="students">Students</option>
              <option value="staff">Staff</option>
            </select>
            <button
              type="button"
              onClick={() =>
                downloadXlsx(
                  `${targetType}-template`,
                  targetType,
                  targetType === 'students'
                    ? ['Name', 'AdmissionNo', 'GuardianEmail', 'Phone', 'Class']
                    : ['Name', 'EmployeeCode', 'Email', 'Phone', 'Department'],
                  [],
                )
              }
              className="erp-btn-secondary text-xs"
            >
              <Download className="w-3.5 h-3.5" /> Download Template
            </button>
            <label className="erp-btn-primary text-xs cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Upload XLSX / CSV
              <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
            </label>
          </div>
        </div>

        {headers.length > 0 && (
          <div className="space-y-4 pt-3 border-t border-[#1e3d70]">
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              {[
                ['name', 'Full Name *'],
                ['identifier', targetType === 'students' ? 'Admission No' : 'Staff Code'],
                ['email', 'Email'],
                ['phone', 'Phone'],
                ['secondary', targetType === 'students' ? 'Class' : 'Department'],
              ].map(([k, lbl]) => (
                <label key={k} className="text-xs text-slate-300 space-y-1">
                  <span>{lbl}</span>
                  <select className="erp-input" value={mapping[k]} onChange={(e) => setMapping({ ...mapping, [k]: e.target.value })}>
                    <option value="">— Skip —</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="flex items-center justify-between">
              <p className="text-xs text-cyan-300">{rows.length} rows ready for import</p>
              <button type="button" disabled={busy || !mapping.name} onClick={commitImport} className="erp-btn-primary">
                {busy ? 'Importing…' : `Commit ${rows.length} Records`}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="erp-glass rounded-2xl p-4 sm:p-5">
        <h3 className="text-base font-bold text-white mb-3">Import History &amp; Rollback</h3>
        <DataTable
          data={imports}
          rowKey={(r) => r.id}
          columns={[
            { key: 'type', header: 'Target', render: (r) => <b className="capitalize">{r.payload?.targetType}</b> },
            { key: 'cnt', header: 'Imported', render: (r) => `${r.payload?.rowCount} rows` },
            { key: 'by', header: 'By', render: (r) => r.payload?.importedBy },
            { key: 'date', header: 'Date', render: (r) => new Date(tsToIso(r.createdAt)).toLocaleString('en-IN') },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status || 'COMMITTED'} /> },
            {
              key: 'act',
              header: 'Rollback',
              render: (r) =>
                r.status === 'COMMITTED' ? (
                  <button type="button" disabled={busy} onClick={() => rollbackImport(r)} className="px-2.5 py-1 rounded-lg border border-rose-500/40 text-rose-300 text-xs">
                    <RotateCcw className="w-3 h-3 inline mr-1" /> Rollback
                  </button>
                ) : (
                  'Rolled Back'
                ),
            },
          ]}
        />
      </div>
    </div>
  );
}
