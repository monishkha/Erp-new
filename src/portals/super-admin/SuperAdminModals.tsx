import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Check, Copy, CreditCard, KeyRound, Layers, School, ShieldAlert, X } from 'lucide-react';
import {
  manageSchoolSubscription,
  recordPlatformPaymentOrInvoice,
  updateSchoolDetailsBySuperAdmin,
  verifyPlatformPayment,
} from '../../lib/erpDb';
import {
  PlatformPayment,
  SchoolRecord,
  SubscriptionHistoryEntry,
  SubscriptionPlan,
} from '../../lib/types';

export function TempCredentialsModal({
  creds,
  onClose,
}: {
  creds: { schoolName: string; email: string; tempPassword: string; title?: string } | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  if (!creds) return null;

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(`Email: ${creds.email}\nTemporary Password: ${creds.tempPassword}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" style={{ width: 'min(540px, 100%)' }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <small>Secure Account Provisioning</small>
            <h2>{creds.title || 'One-Time Temporary Credentials'}</h2>
          </div>
          <button onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>

        <p className="muted" style={{ fontSize: 12, marginBottom: 12 }}>
          Copy and deliver these credentials securely to the administrator of <b>{creds.schoolName}</b>. For security, plaintext passwords are never saved in Firestore and cannot be viewed again. The user will be forced to set a new personal password on first login.
        </p>

        <div className="form-grid" style={{ gridTemplateColumns: '1fr' }}>
          <label>
            Admin Account Email
            <div className="code-box">{creds.email}</div>
          </label>
          <label>
            Temporary Password (One-Time View)
            <div className="code-box">
              <span>{creds.tempPassword}</span>
              <button type="button" className="mini primary" onClick={copyText}>
                {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </label>
        </div>

        <div className="modal-actions">
          <button className="btn primary" type="button" onClick={onClose}>
            Done &amp; Clear from Screen
          </button>
        </div>
      </div>
    </div>
  );
}

export function EditSchoolModal({
  authUser,
  school,
  states,
  onClose,
  onSaved,
  notify,
}: {
  authUser: User;
  school: SchoolRecord | null;
  states: string[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  notify: (msg: string) => void;
}) {
  const [form, setForm] = useState({
    name: '',
    registrationNo: '',
    type: 'CBSE',
    address: '',
    city: '',
    state: '',
    postalCode: '',
    phone: '',
    email: '',
    principalName: '',
    studentCount: '0',
    teacherCount: '0',
    primaryAdminName: '',
    primaryAdminEmail: '',
    primaryAdminPhone: '',
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!school) return;
    setForm({
      name: school.name || '',
      registrationNo: school.registrationNo || '',
      type: school.type || 'CBSE',
      address: school.address || '',
      city: school.city || '',
      state: school.state || '',
      postalCode: school.postalCode || '',
      phone: school.phone || '',
      email: school.email || '',
      principalName: school.principalName || '',
      studentCount: String(school.studentCount || 0),
      teacherCount: String(school.teacherCount || 0),
      primaryAdminName: school.primaryAdminName || '',
      primaryAdminEmail: school.primaryAdminEmail || '',
      primaryAdminPhone: school.primaryAdminPhone || '',
    });
  }, [school?.id]);

  if (!school) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!school) return;
    setBusy(true);
    try {
      await updateSchoolDetailsBySuperAdmin(authUser, school, {
        name: form.name.trim(),
        registrationNo: form.registrationNo.trim(),
        type: form.type,
        address: form.address.trim(),
        city: form.city.trim(),
        state: form.state,
        postalCode: form.postalCode.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        principalName: form.principalName.trim(),
        studentCount: Number(form.studentCount) || 0,
        teacherCount: Number(form.teacherCount) || 0,
        primaryAdminName: form.primaryAdminName.trim(),
        primaryAdminEmail: form.primaryAdminEmail.trim(),
        primaryAdminPhone: form.primaryAdminPhone.trim(),
      });
      await onSaved();
      notify(`Updated profile for ${form.name.trim()}.`);
      onClose();
    } catch (err: any) {
      notify(err?.message || 'Unable to update school details.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <small>{school.registrationNo}</small>
            <h2>Edit School Profile</h2>
          </div>
          <button onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label>
              School Name *
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label>
              Registration Number *
              <input required value={form.registrationNo} onChange={(e) => setForm({ ...form, registrationNo: e.target.value })} />
            </label>
            <label>
              Board / Type
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option>CBSE</option>
                <option>ICSE</option>
                <option>RBSE</option>
                <option>State Board</option>
                <option>Other</option>
              </select>
            </label>
            <label className="span2">
              Address
              <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </label>
            <label>
              City
              <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </label>
            <label>
              State
              <select value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })}>
                <option value="">Select State</option>
                {states.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
            <label>
              PIN Code
              <input value={form.postalCode} onChange={(e) => setForm({ ...form, postalCode: e.target.value })} />
            </label>
            <label>
              School Phone
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </label>
            <label>
              School Email
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </label>
            <label>
              Principal Name
              <input value={form.principalName} onChange={(e) => setForm({ ...form, principalName: e.target.value })} />
            </label>
            <label>
              Student Strength
              <input type="number" min={0} value={form.studentCount} onChange={(e) => setForm({ ...form, studentCount: e.target.value })} />
            </label>
            <label>
              Teacher Count
              <input type="number" min={0} value={form.teacherCount} onChange={(e) => setForm({ ...form, teacherCount: e.target.value })} />
            </label>
            <label>
              Primary Admin Name
              <input value={form.primaryAdminName} onChange={(e) => setForm({ ...form, primaryAdminName: e.target.value })} />
            </label>
            <label>
              Primary Admin Email
              <input type="email" value={form.primaryAdminEmail} onChange={(e) => setForm({ ...form, primaryAdminEmail: e.target.value })} />
            </label>
            <label>
              Primary Admin Phone
              <input value={form.primaryAdminPhone} onChange={(e) => setForm({ ...form, primaryAdminPhone: e.target.value })} />
            </label>
          </div>
          <div className="modal-actions">
            <button className="btn" type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="btn primary" type="submit" disabled={busy}>
              <School size={15} /> {busy ? 'Saving…' : 'Save School Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ManageSubscriptionModal({
  authUser,
  school,
  plans,
  onClose,
  onSaved,
  notify,
}: {
  authUser: User;
  school: SchoolRecord | null;
  plans: SubscriptionPlan[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  notify: (msg: string) => void;
}) {
  const [action, setAction] = useState<SubscriptionHistoryEntry['action']>('RENEWED');
  const [planName, setPlanName] = useState('Pro');
  const [billingCycle, setBillingCycle] = useState<'Monthly' | 'Quarterly' | 'Yearly'>('Monthly');
  const [planPrice, setPlanPrice] = useState('15000');
  const [discountPercent, setDiscountPercent] = useState('0');
  const [extendDays, setExtendDays] = useState('30');
  const [trialDays, setTrialDays] = useState('14');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!school) return;
    setPlanName(school.planName || plans[0]?.name || 'Pro');
    setBillingCycle(school.billingCycle || 'Monthly');
    setPlanPrice(String(school.planPrice || 15000));
    setDiscountPercent(String(school.discountPercent || 0));
    setNotes('');
  }, [school?.id]);

  if (!school) return null;

  const handlePlanChange = (nextPlanName: string) => {
    setPlanName(nextPlanName);
    const matched = plans.find((p) => p.name === nextPlanName);
    if (matched) {
      setPlanPrice(String(matched.price));
      setBillingCycle(matched.billingCycle);
    }
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!school) return;
    setBusy(true);
    try {
      await manageSchoolSubscription(authUser, school, {
        action,
        planName,
        billingCycle,
        planPrice: Number(planPrice) || 0,
        discountPercent: Number(discountPercent) || 0,
        extendDays: Number(extendDays) || 30,
        trialDays: Number(trialDays) || 14,
        notes: notes.trim(),
      });
      await onSaved();
      notify(`Subscription ${action.toLowerCase().replace(/_/g, ' ')} saved for ${school.name}.`);
      onClose();
    } catch (err: any) {
      notify(err?.message || 'Unable to update subscription.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" style={{ width: 'min(680px, 100%)' }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <small>{school.name} · Unlimited Students &amp; Teachers</small>
            <h2>Manage School Subscription</h2>
          </div>
          <button onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={submit}>
          <div className="form-grid form-grid-2">
            <label>
              Subscription Action *
              <select value={action} onChange={(e) => setAction(e.target.value as any)}>
                <option value="ASSIGNED">Assign Plan</option>
                <option value="UPGRADED">Upgrade Plan</option>
                <option value="DOWNGRADED">Downgrade Plan</option>
                <option value="RENEWED">Renew Subscription</option>
                <option value="EXTENDED">Extend Expiry Date</option>
                <option value="TRIAL_CONFIGURED">Configure Trial Period</option>
                <option value="DISCOUNT_APPLIED">Apply Discount</option>
                <option value="SUSPENDED">Suspend Subscription</option>
                <option value="REACTIVATED">Reactivate Subscription</option>
              </select>
            </label>

            <label>
              Subscription Plan
              <select value={planName} onChange={(e) => handlePlanChange(e.target.value)}>
                {plans.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name} ({p.billingCycle} · ₹{Number(p.price).toLocaleString('en-IN')})
                  </option>
                ))}
                {!plans.some((p) => p.name === planName) && <option value={planName}>{planName}</option>}
              </select>
            </label>

            <label>
              Billing Cycle
              <select value={billingCycle} onChange={(e) => setBillingCycle(e.target.value as any)}>
                <option value="Monthly">Monthly</option>
                <option value="Quarterly">Quarterly</option>
                <option value="Yearly">Yearly</option>
              </select>
            </label>

            <label>
              Plan Price (INR)
              <input type="number" min={0} value={planPrice} onChange={(e) => setPlanPrice(e.target.value)} />
            </label>

            <label>
              Discount (%)
              <input type="number" min={0} max={100} value={discountPercent} onChange={(e) => setDiscountPercent(e.target.value)} />
            </label>

            {action === 'EXTENDED' && (
              <label>
                Extend Expiry By (Days)
                <input type="number" min={1} max={730} value={extendDays} onChange={(e) => setExtendDays(e.target.value)} />
              </label>
            )}

            {action === 'TRIAL_CONFIGURED' && (
              <label>
                Trial Period (Days)
                <input type="number" min={1} max={180} value={trialDays} onChange={(e) => setTrialDays(e.target.value)} />
              </label>
            )}

            <label className="span2">
              Notes / Justification
              <input
                placeholder="Reason for upgrade, extension, discount, or suspension…"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
          </div>

          <div className="form-note">
            <Layers size={15} /> All plans support unlimited students &amp; teachers. Every change creates an immutable entry in subscription history &amp; audit logs.
          </div>

          <div className="modal-actions">
            <button className="btn" type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="btn primary" type="submit" disabled={busy}>
              {busy ? 'Applying…' : 'Apply Subscription Update'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function RecordPaymentModal({
  authUser,
  schools,
  plans,
  open,
  onClose,
  onSaved,
  notify,
}: {
  authUser: User;
  schools: SchoolRecord[];
  plans: SubscriptionPlan[];
  open: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
  notify: (msg: string) => void;
}) {
  const [schoolId, setSchoolId] = useState('');
  const [planName, setPlanName] = useState('Pro');
  const [billingCycle, setBillingCycle] = useState<'Monthly' | 'Quarterly' | 'Yearly'>('Monthly');
  const [amount, setAmount] = useState('15000');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [utr, setUtr] = useState('');
  const [paymentMode, setPaymentMode] = useState('NEFT');
  const [status, setStatus] = useState<'VERIFIED' | 'PENDING' | 'FAILED'>('VERIFIED');
  const [remarks, setRemarks] = useState('');
  const [failureReason, setFailureReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open && schools.length && !schoolId) {
      setSchoolId(schools[0].id);
      setPlanName(schools[0].planName || 'Pro');
      setBillingCycle(schools[0].billingCycle || 'Monthly');
      setAmount(String(schools[0].planPrice || 15000));
    }
  }, [open, schools]);

  if (!open) return null;

  const selectedSchool = schools.find((s) => s.id === schoolId);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSchool) {
      notify('Select a school first.');
      return;
    }
    if (!utr.trim()) {
      notify('UTR or Invoice reference is required.');
      return;
    }
    setBusy(true);
    try {
      await recordPlatformPaymentOrInvoice(authUser, selectedSchool, {
        planName,
        billingCycle,
        amount: Number(amount) || 0,
        discountAmount: Number(discountAmount) || 0,
        utr: utr.trim(),
        paymentMode,
        status,
        remarks: remarks.trim(),
        failureReason: status === 'FAILED' ? failureReason.trim() : undefined,
      });
      await onSaved();
      notify(`Payment ledger entry recorded (${status}).`);
      setUtr('');
      setRemarks('');
      setFailureReason('');
      onClose();
    } catch (err: any) {
      notify(err?.message || 'Unable to record payment.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" style={{ width: 'min(680px, 100%)' }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <small>Payment Ledger &amp; Invoicing</small>
            <h2>Record Payment or Subscription Invoice</h2>
          </div>
          <button onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={submit}>
          <div className="form-grid form-grid-2">
            <label className="span2">
              School *
              <select
                required
                value={schoolId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSchoolId(id);
                  const found = schools.find((s) => s.id === id);
                  if (found) {
                    setPlanName(found.planName || 'Pro');
                    setBillingCycle(found.billingCycle || 'Monthly');
                    setAmount(String(found.planPrice || 15000));
                  }
                }}
              >
                <option value="">Choose school</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.registrationNo})
                  </option>
                ))}
              </select>
            </label>

            <label>
              Plan
              <select value={planName} onChange={(e) => setPlanName(e.target.value)}>
                {plans.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
                {!plans.some((p) => p.name === planName) && <option value={planName}>{planName}</option>}
              </select>
            </label>

            <label>
              Billing Cycle
              <select value={billingCycle} onChange={(e) => setBillingCycle(e.target.value as any)}>
                <option value="Monthly">Monthly</option>
                <option value="Quarterly">Quarterly</option>
                <option value="Yearly">Yearly</option>
              </select>
            </label>

            <label>
              Net Amount (INR) *
              <input type="number" min={0} required value={amount} onChange={(e) => setAmount(e.target.value)} />
            </label>

            <label>
              Discount Applied (INR)
              <input type="number" min={0} value={discountAmount} onChange={(e) => setDiscountAmount(e.target.value)} />
            </label>

            <label>
              Payment Mode
              <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)}>
                <option value="UPI">UPI</option>
                <option value="NEFT">NEFT / RTGS</option>
                <option value="IMPS">IMPS</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Invoice">Manual Invoice</option>
              </select>
            </label>

            <label>
              Ledger Status *
              <select value={status} onChange={(e) => setStatus(e.target.value as any)}>
                <option value="VERIFIED">VERIFIED (Collected Revenue)</option>
                <option value="PENDING">PENDING (Uncollected Invoice)</option>
                <option value="FAILED">FAILED (Unsuccessful Settlement)</option>
              </select>
            </label>

            <label className="span2">
              UTR / Transaction Reference *
              <input required placeholder="e.g. UTR98234109823" value={utr} onChange={(e) => setUtr(e.target.value)} />
            </label>

            {status === 'FAILED' && (
              <label className="span2">
                Failure Reason
                <input placeholder="Bank declined / insufficient funds…" value={failureReason} onChange={(e) => setFailureReason(e.target.value)} />
              </label>
            )}

            <label className="span2">
              Remarks
              <input placeholder="Optional billing memo" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </label>
          </div>

          <div className="modal-actions">
            <button className="btn" type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="btn primary" type="submit" disabled={busy}>
              <CreditCard size={15} /> {busy ? 'Recording…' : 'Save Ledger Entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function PaymentDecisionModal({
  authUser,
  target,
  onClose,
  onSaved,
  notify,
}: {
  authUser: User;
  target: { payment: PlatformPayment; decision: 'REJECTED' | 'FAILED' | 'REFUNDED' } | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
  notify: (msg: string) => void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setReason('');
  }, [target?.payment?.id, target?.decision]);

  if (!target) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    setBusy(true);
    try {
      await verifyPlatformPayment(authUser, target.payment, target.decision, reason.trim() || undefined);
      await onSaved();
      notify(`Payment marked ${target.decision.toLowerCase()}.`);
      onClose();
    } catch (err: any) {
      notify(err?.message || 'Unable to update payment record.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" style={{ width: 'min(520px, 100%)' }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <small>{target.payment.schoolName} · {target.payment.utr}</small>
            <h2>
              {target.decision === 'REFUNDED'
                ? 'Issue Subscription Refund'
                : target.decision === 'FAILED'
                  ? 'Mark Payment Failed'
                  : 'Reject Payment Submission'}
            </h2>
          </div>
          <button onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>
        <form onSubmit={submit}>
          <div className="form-grid" style={{ gridTemplateColumns: '1fr' }}>
            <label>
              Reason / Audit Note *
              <textarea
                required
                rows={3}
                placeholder="Provide clear ledger reason for audit trail…"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          </div>
          <div className="form-note">
            <ShieldAlert size={15} /> Non-verified entries (Pending, Failed, Rejected, Refunded) are strictly excluded from collected revenue totals.
          </div>
          <div className="modal-actions">
            <button className="btn" type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="btn primary" type="submit" disabled={busy}>
              <KeyRound size={14} /> {busy ? 'Updating…' : `Confirm ${target.decision}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
