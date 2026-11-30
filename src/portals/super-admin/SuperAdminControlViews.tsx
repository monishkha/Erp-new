import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  Eye,
  HelpCircle,
  KeyRound,
  LockKeyhole,
  Megaphone,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ScrollText,
  Send,
  ShieldCheck,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import {
  addTicketInternalNote,
  fetchSecuritySessions,
  fetchSystemDiagnostics,
  getSuperAdminSecurityConfig,
  listPlatformAnnouncements,
  listSchoolAdminRosterForSuperAdmin,
  listSupportTickets,
  listTicketInternalNotes,
  publishPlatformAnnouncement,
  resetSchoolAdminCredentialsBySuperAdmin,
  revokeSecuritySession,
  saveSuperAdminSecurityConfig,
  setupSuperAdminTotp,
  togglePlatformAnnouncement,
  tsToIso,
  updateSchoolAdminAccountStatus,
  updateSupportTicket,
  verifySuperAdminTotp,
} from '../../lib/erpDb';
import {
  PlatformAnnouncement,
  PlatformAuditLog,
  SchoolRecord,
  ServerLoginHistoryEntry,
  ServerSessionRecord,
  SuperAdminSecurityConfig,
  SupportTicket,
  SystemDiagnosticsSnapshot,
  TicketInternalNote,
} from '../../lib/types';

export function AdminRosterSection({
  authUser,
  schools,
  auditLogs,
  onRevealCreds,
  onRefresh,
  notify,
}: {
  authUser: User;
  schools: SchoolRecord[];
  auditLogs: PlatformAuditLog[];
  onRevealCreds: (creds: { schoolName: string; email: string; tempPassword: string; title?: string }) => void;
  onRefresh: () => Promise<void>;
  notify: (msg: string) => void;
}) {
  const [roster, setRoster] = useState<Awaited<ReturnType<typeof listSchoolAdminRosterForSuperAdmin>>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [busyEmail, setBusyEmail] = useState('');
  const [activityTarget, setActivityTarget] = useState<{ name: string; email: string; schoolId: string } | null>(null);

  const loadRoster = async () => {
    setLoading(true);
    try {
      const list = await listSchoolAdminRosterForSuperAdmin(authUser, schools);
      setRoster(list);
    } catch (err: any) {
      notify(err?.message || 'Unable to load School Admin accounts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoster();
  }, [schools.length]);

  const filtered = useMemo(
    () =>
      roster.filter((r) =>
        `${r.name} ${r.email} ${r.school.name} ${r.school.registrationNo}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      ),
    [roster, search],
  );

  const accountAudits = useMemo(() => {
    if (!activityTarget) return [];
    const targetEmail = activityTarget.email.toLowerCase();
    return auditLogs.filter(
      (a) =>
        a.targetId?.toLowerCase() === targetEmail ||
        (a.schoolId === activityTarget.schoolId &&
          (a.action.includes('ADMIN') || a.action.includes('PASSWORD') || a.action.includes('SESSION') || a.action.includes('SCHOOL'))),
    );
  }, [auditLogs, activityTarget]);

  return (
    <>
      <div className="page-toolbar">
        <div className="table-search">
          <Users size={15} />
          <input
            placeholder="Search School Admin by name, email, school…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button className="btn" type="button" onClick={loadRoster}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh Roster
        </button>
      </div>

      <section className="panel">
        <div className="panel-head">
          <Users size={19} />
          <h3>School Admin Accounts ({filtered.length})</h3>
        </div>
        <div className="table-scroll">
          <table className="wide-table">
            <thead>
              <tr>
                <th>Admin Name</th>
                <th>Account Email</th>
                <th>School</th>
                <th>Account Status</th>
                <th>Password Policy</th>
                <th>Last Login</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => {
                const key = `${row.school.id}:${row.email}`;
                const busy = busyEmail === key;
                return (
                  <tr key={`${row.school.id}:${row.memberId || row.email}`}>
                    <td>
                      <b>{row.name}</b>
                      <small className="cell-sub">{row.roleName} · {row.phone}</small>
                    </td>
                    <td>{row.email}</td>
                    <td>
                      <b>{row.school.name}</b>
                      <small className="cell-sub">{row.school.registrationNo}</small>
                    </td>
                    <td>
                      <span className={`badge ${row.active ? 'green' : 'red'}`}>
                        {row.active ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${row.mustChangePassword ? 'yellow' : 'cyan'}`}>
                        {row.mustChangePassword ? 'Must Change on Login' : 'Password Set'}
                      </span>
                    </td>
                    <td>{row.lastLoginAt ? new Date(row.lastLoginAt).toLocaleString('en-IN') : 'Never logged in'}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="mini primary"
                          disabled={busy}
                          onClick={async () => {
                            setBusyEmail(key);
                            try {
                              const res = await resetSchoolAdminCredentialsBySuperAdmin(authUser, row.school, {
                                memberId: row.memberId || undefined,
                                adminEmail: row.email,
                              });
                              await loadRoster();
                              await onRefresh();
                              onRevealCreds({
                                title: 'School Admin Credentials Reset',
                                schoolName: row.school.name,
                                email: res.email,
                                tempPassword: res.tempPassword,
                              });
                            } catch (err: any) {
                              notify(err?.message || 'Unable to reset credentials.');
                            } finally {
                              setBusyEmail('');
                            }
                          }}
                        >
                          <KeyRound size={12} /> Reset Password
                        </button>
                        {row.memberId && (
                          <button
                            type="button"
                            className={`mini ${row.active ? 'danger' : 'primary'}`}
                            disabled={busy}
                            onClick={async () => {
                              setBusyEmail(key);
                              try {
                                await updateSchoolAdminAccountStatus(authUser, {
                                  school: row.school,
                                  memberId: row.memberId,
                                  adminEmail: row.email,
                                  active: !row.active,
                                });
                                await loadRoster();
                                await onRefresh();
                                notify(`Admin ${row.email} is now ${row.active ? 'suspended' : 'active'}.`);
                              } catch (err: any) {
                                notify(err?.message || 'Unable to update admin status.');
                              } finally {
                                setBusyEmail('');
                              }
                            }}
                          >
                            {row.active ? <PauseCircle size={12} /> : <PlayCircle size={12} />}
                            {row.active ? 'Suspend' : 'Reactivate'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="mini"
                          disabled={busy}
                          onClick={async () => {
                            setBusyEmail(key);
                            try {
                              const res = await revokeSecuritySession(authUser, { email: row.email });
                              notify(`Revoked ${res.revokedCount} active session(s) for ${row.email}.`);
                            } catch (err: any) {
                              notify(err?.message || 'Unable to revoke sessions.');
                            } finally {
                              setBusyEmail('');
                            }
                          }}
                        >
                          <LockKeyhole size={12} /> Revoke Sessions
                        </button>
                        <button
                          type="button"
                          className="icon-action"
                          title="View account audit history"
                          onClick={() => setActivityTarget({ name: row.name, email: row.email, schoolId: row.school.id })}
                        >
                          <Eye size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!loading && filtered.length === 0 && (
            <div className="empty">No School Admin accounts match your search.</div>
          )}
        </div>
      </section>

      {activityTarget && (
        <div className="modal-backdrop" onMouseDown={() => setActivityTarget(null)}>
          <div className="modal" style={{ width: 'min(700px, 100%)' }} onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <small>{activityTarget.email}</small>
                <h2>Account Audit History — {activityTarget.name}</h2>
              </div>
              <button onClick={() => setActivityTarget(null)} aria-label="Close modal">
                <X size={16} />
              </button>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Actor</th>
                    <th>Target</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {accountAudits.map((a) => (
                    <tr key={a.id}>
                      <td>{a.action}</td>
                      <td>{a.actorName}</td>
                      <td>{a.targetId || a.targetType}</td>
                      <td>{new Date(tsToIso(a.createdAt)).toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {accountAudits.length === 0 && (
                <div className="empty">No account audit entries recorded yet.</div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function SupportTicketsSection({
  authUser,
  schools,
  notify,
  onCountChange,
}: {
  authUser: User;
  schools: SchoolRecord[];
  notify: (msg: string) => void;
  onCountChange?: (openCount: number) => void;
}) {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [schoolFilter, setSchoolFilter] = useState('ALL');
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [internalNotes, setInternalNotes] = useState<TicketInternalNote[]>([]);
  const [newNote, setNewNote] = useState('');
  const [editPatch, setEditPatch] = useState({
    status: 'OPEN' as SupportTicket['status'],
    priority: 'MEDIUM' as SupportTicket['priority'],
    assignedTo: '',
    resolutionSummary: '',
  });
  const [busy, setBusy] = useState(false);

  const loadTickets = async () => {
    try {
      const list = await listSupportTickets(authUser);
      setTickets(list);
      onCountChange?.(list.filter((t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS').length);
      if (selectedTicket) {
        const refreshed = list.find((t) => t.id === selectedTicket.id) || null;
        setSelectedTicket(refreshed);
      }
    } catch (err: any) {
      notify(err?.message || 'Unable to load support tickets.');
    }
  };

  useEffect(() => {
    loadTickets();
  }, [authUser.uid]);

  useEffect(() => {
    if (!selectedTicket) {
      setInternalNotes([]);
      return;
    }
    setEditPatch({
      status: selectedTicket.status,
      priority: selectedTicket.priority,
      assignedTo: selectedTicket.assignedTo || '',
      resolutionSummary: selectedTicket.resolutionSummary || '',
    });
    listTicketInternalNotes(selectedTicket.id)
      .then(setInternalNotes)
      .catch(() => setInternalNotes([]));
  }, [selectedTicket?.id]);

  const filtered = useMemo(
    () =>
      tickets.filter(
        (t) =>
          (statusFilter === 'ALL' || t.status === statusFilter) &&
          (priorityFilter === 'ALL' || t.priority === priorityFilter) &&
          (schoolFilter === 'ALL' || t.schoolId === schoolFilter),
      ),
    [tickets, statusFilter, priorityFilter, schoolFilter],
  );

  const handleSaveUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    setBusy(true);
    try {
      await updateSupportTicket(authUser, selectedTicket, {
        status: editPatch.status,
        priority: editPatch.priority,
        assignedTo: editPatch.assignedTo.trim(),
        resolutionSummary: editPatch.resolutionSummary.trim(),
      });
      await loadTickets();
      notify('Support ticket updated and school notified.');
    } catch (err: any) {
      notify(err?.message || 'Failed to update ticket.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddInternalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !newNote.trim()) return;
    setBusy(true);
    try {
      await addTicketInternalNote(authUser, selectedTicket.id, newNote);
      setNewNote('');
      setInternalNotes(await listTicketInternalNotes(selectedTicket.id));
      notify('Internal Super Admin note added.');
    } catch (err: any) {
      notify(err?.message || 'Failed to save internal note.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon"><HelpCircle size={22} /></div>
          <div className="stat-copy">
            <span>Total Tickets</span>
            <strong>{tickets.length}</strong>
          </div>
        </div>
        <div className="stat-card gold">
          <div className="stat-icon"><AlertTriangle size={22} /></div>
          <div className="stat-copy">
            <span>Open / Pending</span>
            <strong>{tickets.filter((t) => t.status === 'OPEN').length}</strong>
          </div>
        </div>
        <div className="stat-card cyan">
          <div className="stat-icon"><Activity size={22} /></div>
          <div className="stat-copy">
            <span>In Progress</span>
            <strong>{tickets.filter((t) => t.status === 'IN_PROGRESS').length}</strong>
          </div>
        </div>
        <div className="stat-card green">
          <div className="stat-icon"><CheckCircle2 size={22} /></div>
          <div className="stat-copy">
            <span>Resolved / Closed</span>
            <strong>{tickets.filter((t) => t.status === 'RESOLVED' || t.status === 'CLOSED').length}</strong>
          </div>
        </div>
      </div>

      <div className="page-toolbar">
        <div className="filter-tabs">
          {['ALL', 'OPEN', 'IN_PROGRESS', 'WAITING_SCHOOL', 'RESOLVED', 'CLOSED'].map((st) => (
            <button key={st} className={statusFilter === st ? 'selected' : ''} onClick={() => setStatusFilter(st)}>
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>
        <div className="toolbar-actions">
          <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} aria-label="Filter by priority">
            <option value="ALL">All Priorities</option>
            <option value="URGENT">URGENT</option>
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
          </select>
          <select value={schoolFilter} onChange={(e) => setSchoolFilter(e.target.value)} aria-label="Filter by school">
            <option value="ALL">All Schools</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <button type="button" className="btn" onClick={loadTickets}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      <div className="dashboard-grid lower-grid">
        <section className="panel">
          <div className="panel-head">
            <HelpCircle size={19} />
            <h3>School Support Queue ({filtered.length})</h3>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>School</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Assigned</th>
                  <th>Created</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <b>{t.subject}</b>
                      <small className="cell-sub">{t.category || 'General'} · {t.requesterEmail}</small>
                    </td>
                    <td>{t.schoolName}</td>
                    <td>
                      <span className={`badge ${t.priority === 'URGENT' || t.priority === 'HIGH' ? 'red' : t.priority === 'MEDIUM' ? 'yellow' : 'cyan'}`}>
                        {t.priority}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${t.status === 'RESOLVED' || t.status === 'CLOSED' ? 'green' : t.status === 'OPEN' ? 'yellow' : 'cyan'}`}>
                        {t.status}
                      </span>
                    </td>
                    <td>{t.assignedTo || 'Unassigned'}</td>
                    <td>{new Date(tsToIso(t.createdAt)).toLocaleDateString('en-IN')}</td>
                    <td>
                      <button type="button" className="mini primary" onClick={() => setSelectedTicket(t)}>
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtered.length === 0 && <div className="empty">No support tickets match the selected filters.</div>}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <ScrollText size={19} />
            <h3>{selectedTicket ? `Ticket: ${selectedTicket.subject}` : 'Select a Ticket'}</h3>
          </div>
          {!selectedTicket ? (
            <div className="empty">Choose a ticket on the left to assign owner, update status, reply to school, or add Super Admin internal notes.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="overview-line ticket-quote-box">
                <small className="ticket-meta">
                  {selectedTicket.schoolName} · {selectedTicket.requesterName} ({selectedTicket.requesterEmail})
                </small>
                <p className="ticket-body">{selectedTicket.description}</p>
              </div>

              <form onSubmit={handleSaveUpdate} className="form-grid form-grid-2">
                <label>
                  Status
                  <select value={editPatch.status} onChange={(e) => setEditPatch({ ...editPatch, status: e.target.value as any })}>
                    <option value="OPEN">OPEN</option>
                    <option value="IN_PROGRESS">IN_PROGRESS</option>
                    <option value="WAITING_SCHOOL">WAITING_SCHOOL</option>
                    <option value="RESOLVED">RESOLVED</option>
                    <option value="CLOSED">CLOSED</option>
                  </select>
                </label>
                <label>
                  Priority
                  <select value={editPatch.priority} onChange={(e) => setEditPatch({ ...editPatch, priority: e.target.value as any })}>
                    <option value="LOW">LOW</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH</option>
                    <option value="URGENT">URGENT</option>
                  </select>
                </label>
                <label className="span2">
                  Assigned To
                  <input
                    placeholder="e.g. Platform Support Lead"
                    value={editPatch.assignedTo}
                    onChange={(e) => setEditPatch({ ...editPatch, assignedTo: e.target.value })}
                  />
                </label>
                <label className="span2">
                  Resolution / Response Summary (Visible to School Admin)
                  <textarea
                    rows={2}
                    placeholder="Write official response or resolution notes…"
                    value={editPatch.resolutionSummary}
                    onChange={(e) => setEditPatch({ ...editPatch, resolutionSummary: e.target.value })}
                  />
                </label>
                <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" disabled={busy} className="btn primary">
                    Save Ticket Update
                  </button>
                </div>
              </form>

              <div className="ticket-internal-notes">
                <p className="ticket-internal-title">
                  Internal Super Admin Notes (Hidden from Schools)
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 150, overflowY: 'auto', marginBottom: 8 }}>
                  {internalNotes.map((n) => (
                    <div key={n.id} className="overview-line" style={{ margin: 0, padding: '8px 10px' }}>
                      <span>
                        <strong style={{ fontSize: 12 }}>{n.note}</strong>
                        <small>
                          {n.authorName} · {new Date(tsToIso(n.createdAt)).toLocaleString('en-IN')}
                        </small>
                      </span>
                    </div>
                  ))}
                  {internalNotes.length === 0 && <p className="muted">No internal notes recorded yet.</p>}
                </div>
                <form onSubmit={handleAddInternalNote} style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="input"
                    style={{ flex: 1 }}
                    placeholder="Add confidential internal note…"
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                  />
                  <button type="submit" disabled={busy} className="mini primary">
                    Add Note
                  </button>
                </form>
              </div>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

export function AnnouncementsSection({
  authUser,
  schools,
  notify,
}: {
  authUser: User;
  schools: SchoolRecord[];
  notify: (msg: string) => void;
}) {
  const [announcements, setAnnouncements] = useState<PlatformAnnouncement[]>([]);
  const [form, setForm] = useState({
    title: '',
    body: '',
    severity: 'INFO' as PlatformAnnouncement['severity'],
    targetScope: 'ALL_SCHOOLS' as PlatformAnnouncement['targetScope'],
    targetSchoolId: '',
  });
  const [busy, setBusy] = useState(false);

  const loadAnnouncements = async () => {
    try {
      setAnnouncements(await listPlatformAnnouncements());
    } catch {
      setAnnouncements([]);
    }
  };

  useEffect(() => {
    loadAnnouncements();
  }, []);

  async function publish(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || !form.body.trim()) return;
    setBusy(true);
    try {
      await publishPlatformAnnouncement(authUser, schools, {
        title: form.title,
        body: form.body,
        severity: form.severity,
        targetScope: form.targetScope,
        targetSchoolId: form.targetScope === 'SPECIFIC_SCHOOL' ? form.targetSchoolId : undefined,
      });
      setForm({ title: '', body: '', severity: 'INFO', targetScope: 'ALL_SCHOOLS', targetSchoolId: '' });
      await loadAnnouncements();
      notify('Platform announcement broadcast & notification dispatched.');
    } catch (err: any) {
      notify(err?.message || 'Unable to publish announcement.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" style={{ marginBottom: 18 }}>
      <div className="panel-head">
        <Megaphone size={19} />
        <h3>Platform-Wide Announcements &amp; Broadcasts</h3>
      </div>

      <form onSubmit={publish} className="form-grid" style={{ marginBottom: 16 }}>
        <label className="span2">
          Announcement Title *
          <input
            required
            placeholder="e.g. Scheduled Maintenance or New Academic Feature"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
        </label>
        <label>
          Severity
          <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value as any })}>
            <option value="INFO">INFO</option>
            <option value="WARNING">WARNING</option>
            <option value="CRITICAL">CRITICAL</option>
          </select>
        </label>
        <label>
          Target Audience
          <select value={form.targetScope} onChange={(e) => setForm({ ...form, targetScope: e.target.value as any })}>
            <option value="ALL_SCHOOLS">All Schools</option>
            <option value="ACTIVE_ONLY">Active Schools Only</option>
            <option value="TRIAL_ONLY">Trial Schools Only</option>
            <option value="SPECIFIC_SCHOOL">Specific School</option>
          </select>
        </label>
        {form.targetScope === 'SPECIFIC_SCHOOL' && (
          <label className="span2">
            Select Target School
            <select required value={form.targetSchoolId} onChange={(e) => setForm({ ...form, targetSchoolId: e.target.value })}>
              <option value="">Choose school</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.registrationNo})
                </option>
              ))}
            </select>
          </label>
        )}
        <label style={{ gridColumn: '1 / -1' }}>
          Broadcast Message *
          <textarea
            required
            rows={2}
            placeholder="Message shown in School Admin portals and dispatched to their notifications…"
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
          />
        </label>
        <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" disabled={busy} className="btn primary">
            <Send size={14} /> {busy ? 'Broadcasting…' : 'Broadcast Announcement'}
          </button>
        </div>
      </form>

      <div className="notification-list">
        {announcements.map((a) => (
          <div className="notification-row" key={a.id}>
            <div className="notice-icon">
              <Megaphone size={16} />
            </div>
            <div>
              <b>
                {a.title}{' '}
                <span className={`badge ${a.severity === 'CRITICAL' ? 'red' : a.severity === 'WARNING' ? 'yellow' : 'cyan'}`}>
                  {a.severity}
                </span>{' '}
                <span className="badge">{a.targetSchoolName || a.targetScope.replace(/_/g, ' ')}</span>
              </b>
              <p>{a.body}</p>
              <small>
                Published by {a.createdByName} · {new Date(tsToIso(a.createdAt)).toLocaleString('en-IN')}
              </small>
            </div>
            <button
              type="button"
              className={`mini ${a.isActive ? 'danger' : 'primary'}`}
              onClick={async () => {
                await togglePlatformAnnouncement(authUser, a, !a.isActive);
                await loadAnnouncements();
              }}
            >
              {a.isActive ? 'Disable' : 'Enable'}
            </button>
          </div>
        ))}
        {announcements.length === 0 && <div className="empty">No platform announcements published yet.</div>}
      </div>
    </section>
  );
}

export function DiagnosticsSection({
  authUser,
  notify,
}: {
  authUser: User;
  notify: (msg: string) => void;
}) {
  const [diag, setDiag] = useState<SystemDiagnosticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDiag = async () => {
    setLoading(true);
    try {
      setDiag(await fetchSystemDiagnostics(authUser));
    } catch (err: any) {
      notify(err?.message || 'Unable to load system diagnostics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDiag();
  }, [authUser.uid]);

  return (
    <>
      <div className="page-toolbar">
        <span className="muted">Live telemetry from Express API server, Cloud Firestore, and background worker loop.</span>
        <button type="button" className="btn" onClick={loadDiag}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Run Health Probe
        </button>
      </div>

      <div className="stats-grid">
        <div className="stat-card green">
          <div className="stat-icon"><Activity size={22} /></div>
          <div className="stat-copy">
            <span>API Health</span>
            <strong>{diag?.apiHealth.status || (loading ? 'Checking…' : 'OK')}</strong>
            <small>Uptime: {diag?.uptimeSeconds ?? 0}s</small>
          </div>
        </div>
        <div className="stat-card cyan">
          <div className="stat-icon"><Database size={22} /></div>
          <div className="stat-copy">
            <span>Database Health</span>
            <strong>{diag?.databaseHealth.status || 'CONNECTED'}</strong>
            <small>{diag?.databaseHealth.projectId || 'Cloud Firestore'}</small>
          </div>
        </div>
        <div className="stat-card purple">
          <div className="stat-icon"><Cpu size={22} /></div>
          <div className="stat-copy">
            <span>Background Worker</span>
            <strong>{diag?.workerHealth.status || 'ACTIVE'}</strong>
            <small>Cycles: {diag?.workerHealth.cyclesCompleted ?? 0}</small>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon"><ShieldCheck size={22} /></div>
          <div className="stat-copy">
            <span>Memory / Security</span>
            <strong>{diag ? `${diag.memoryMb.heapUsed} MB` : '—'}</strong>
            <small>
              RSS {diag?.memoryMb.rss ?? 0} MB · Active sessions: {diag?.security.activeSessionsCount ?? 0}
            </small>
          </div>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <AlertTriangle size={19} />
          <h3>Recent Server &amp; Auth Error Monitoring ({diag?.recentErrors.length || 0})</h3>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Endpoint</th>
                <th>Diagnostic Message</th>
              </tr>
            </thead>
            <tbody>
              {(diag?.recentErrors || []).map((err) => (
                <tr key={err.id}>
                  <td>{new Date(err.timestamp).toLocaleString('en-IN')}</td>
                  <td>{err.path}</td>
                  <td>{err.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {(!diag || diag.recentErrors.length === 0) && (
            <div className="empty">No server errors recorded since boot ({diag?.bootedAt ? new Date(diag.bootedAt).toLocaleString('en-IN') : 'just now'}).</div>
          )}
        </div>
      </section>
    </>
  );
}

export function SecurityCenterSection({
  authUser,
  notify,
}: {
  authUser: User;
  notify: (msg: string) => void;
}) {
  const [secConfig, setSecConfig] = useState<SuperAdminSecurityConfig | null>(null);
  const [totpSetup, setTotpSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [sessions, setSessions] = useState<ServerSessionRecord[]>([]);
  const [loginHistory, setLoginHistory] = useState<ServerLoginHistoryEntry[]>([]);
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    try {
      const [cfg, ses] = await Promise.all([
        getSuperAdminSecurityConfig(authUser.uid),
        fetchSecuritySessions(authUser),
      ]);
      setSecConfig(cfg);
      setSessions(ses.sessions);
      setLoginHistory(ses.loginHistory);
    } catch {
      // ignore initial error
    }
  };

  useEffect(() => {
    loadAll();
  }, [authUser.uid]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, marginTop: 18 }}>
      <div className="dashboard-grid lower-grid">
        <section className="panel">
          <div className="panel-head">
            <Smartphone size={19} />
            <h3>Super Admin Two-Factor Authentication (TOTP RFC 6238)</h3>
          </div>
          <p className="muted" style={{ fontSize: 11, marginBottom: 12 }}>
            Status:{' '}
            <span className={`badge ${secConfig?.totpEnabled ? 'green' : 'yellow'}`}>
              {secConfig?.totpEnabled ? '2FA Enabled' : '2FA Not Enrolled'}
            </span>
          </p>

          {!totpSetup ? (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn primary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const data = await setupSuperAdminTotp(authUser);
                    setTotpSetup(data);
                  } catch (err: any) {
                    notify(err?.message || 'Unable to initialize 2FA.');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <KeyRound size={14} /> {secConfig?.totpEnabled ? 'Rotate 2FA Secret' : 'Configure Authenticator 2FA'}
              </button>
              {secConfig?.totpEnabled && (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={async () => {
                    await saveSuperAdminSecurityConfig(authUser, { totpEnabled: false, totpSecret: null });
                    await loadAll();
                    notify('Two-Factor Authentication disabled.');
                  }}
                >
                  Disable 2FA
                </button>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="code-box">Secret Key: {totpSetup.secret}</div>
              <small className="muted">Enter the 6-digit code from Google Authenticator / Authy using this secret:</small>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  placeholder="6-digit OTP code"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
                <button
                  type="button"
                  className="btn primary"
                  disabled={busy || totpCode.length !== 6}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const res = await verifySuperAdminTotp(authUser, totpSetup.secret, totpCode);
                      if (res.valid) {
                        await saveSuperAdminSecurityConfig(authUser, {
                          totpEnabled: true,
                          totpSecret: totpSetup.secret,
                        });
                        setTotpSetup(null);
                        setTotpCode('');
                        await loadAll();
                        notify('Super Admin 2FA verified and enabled.');
                      }
                    } catch (err: any) {
                      notify(err?.message || 'Invalid 6-digit authenticator code.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Verify &amp; Activate
                </button>
                <button type="button" className="btn" onClick={() => setTotpSetup(null)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <LockKeyhole size={19} />
            <h3>Active Portal Sessions ({sessions.filter((s) => !s.revoked).length})</h3>
            <button type="button" className="mini" onClick={loadAll}>
              <RefreshCw size={12} /> Refresh
            </button>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>User Email</th>
                  <th>Portal</th>
                  <th>Issued</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {sessions.slice(0, 12).map((s) => (
                  <tr key={s.sessionId}>
                    <td>{s.email}</td>
                    <td>
                      <span className="badge">{s.portalKind}</span>
                    </td>
                    <td>{new Date(s.issuedAt).toLocaleTimeString('en-IN')}</td>
                    <td>
                      {s.revoked ? (
                        <span className="badge red">Revoked</span>
                      ) : (
                        <button
                          type="button"
                          className="mini danger"
                          onClick={async () => {
                            await revokeSecuritySession(authUser, { sessionId: s.sessionId });
                            await loadAll();
                            notify(`Session ${s.sessionId} revoked.`);
                          }}
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {sessions.length === 0 && <div className="empty">No active server sessions recorded since boot.</div>}
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <ScrollText size={19} />
          <h3>Recent Portal Login History ({loginHistory.length})</h3>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Email</th>
                <th>Portal</th>
                <th>Status</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {loginHistory.slice(0, 20).map((h) => (
                <tr key={h.id}>
                  <td>{h.email}</td>
                  <td>{h.portalKind}</td>
                  <td>
                    <span className={`badge ${h.status === 'SUCCESS' ? 'green' : 'red'}`}>{h.status}</span>
                  </td>
                  <td>{new Date(h.timestamp).toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {loginHistory.length === 0 && <div className="empty">No portal sign-in attempts logged yet.</div>}
        </div>
      </section>
    </div>
  );
}
