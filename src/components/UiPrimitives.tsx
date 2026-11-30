import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  ImagePlus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AttachmentItem, SchoolEntityDoc } from '../lib/types';

export function MotionSection({
  children,
  className = '',
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function formatMoney(amount: number | string | null | undefined): string {
  if (amount == null || amount === '') return '—';
  const num = Number(amount);
  if (Number.isNaN(num)) return '—';
  return `₹${num.toLocaleString('en-IN')}`;
}

export function CampusGlowSvg({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 360 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="campusGlow" cx="50%" cy="62%" r="55%">
          <stop offset="0%" stopColor="#1de2ff" stopOpacity="0.45" />
          <stop offset="52%" stopColor="#3b63ff" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#050b1d" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="roofGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#20d9ff" />
          <stop offset="50%" stopColor="#5e64ff" />
          <stop offset="100%" stopColor="#a855f7" />
        </linearGradient>
        <linearGradient id="wallGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#16356b" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#081533" stopOpacity="0.98" />
        </linearGradient>
      </defs>
      <ellipse cx="180" cy="148" rx="158" ry="62" fill="url(#campusGlow)" />
      <ellipse cx="180" cy="176" rx="135" ry="18" stroke="#22c8ff" strokeOpacity="0.35" strokeWidth="1.2" />
      <ellipse cx="180" cy="176" rx="95" ry="11" stroke="#8b5cf6" strokeOpacity="0.4" strokeWidth="1" />
      {/* Left wing */}
      <rect x="44" y="106" width="76" height="62" rx="6" fill="url(#wallGrad)" stroke="#3b82f6" strokeOpacity="0.55" />
      <path d="M38 108L82 88L124 108Z" fill="#0d2350" stroke="url(#roofGrad)" strokeWidth="1.5" />
      {/* Right wing */}
      <rect x="240" y="106" width="76" height="62" rx="6" fill="url(#wallGrad)" stroke="#3b82f6" strokeOpacity="0.55" />
      <path d="M236 108L278 88L322 108Z" fill="#0d2350" stroke="url(#roofGrad)" strokeWidth="1.5" />
      {/* Main central campus hall */}
      <rect x="114" y="72" width="132" height="98" rx="8" fill="url(#wallGrad)" stroke="#38bdf8" strokeOpacity="0.7" strokeWidth="1.4" />
      <path d="M106 74L180 38L254 74Z" fill="#10295c" stroke="url(#roofGrad)" strokeWidth="2" />
      {/* Clock tower */}
      <rect x="163" y="24" width="34" height="30" rx="5" fill="#13316b" stroke="#38bdf8" strokeWidth="1.3" />
      <circle cx="180" cy="39" r="8" fill="#081533" stroke="#22d3ee" strokeWidth="1.5" />
      <path d="M180 35V39L183 41" stroke="#38bdf8" strokeWidth="1.5" strokeLinecap="round" />
      {/* Windows */}
      {[128, 152, 194, 218].map((x) => (
        <React.Fragment key={x}>
          <rect x={x} y="88" width="14" height="16" rx="3" fill="#22d3ee" fillOpacity="0.55" />
          <rect x={x} y="114" width="14" height="16" rx="3" fill="#818cf8" fillOpacity="0.45" />
        </React.Fragment>
      ))}
      {[56, 80, 254, 278].map((x) => (
        <React.Fragment key={x}>
          <rect x={x} y="118" width="14" height="14" rx="2.5" fill="#38bdf8" fillOpacity="0.48" />
          <rect x={x} y="140" width="14" height="14" rx="2.5" fill="#6366f1" fillOpacity="0.42" />
        </React.Fragment>
      ))}
      {/* Entrance arch */}
      <path d="M162 170V140C162 130.059 170.059 122 180 122C189.941 122 198 130.059 198 140V170H162Z" fill="#07122b" stroke="#22d3ee" strokeWidth="1.5" />
      <line x1="180" y1="122" x2="180" y2="170" stroke="#22d3ee" strokeOpacity="0.4" />
    </svg>
  );
}

export function TransportBusSvg({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 118" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="busBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1e56a0" />
          <stop offset="100%" stopColor="#0f2554" />
        </linearGradient>
        <linearGradient id="busStripe" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="100%" stopColor="#818cf8" />
        </linearGradient>
      </defs>
      <ellipse cx="110" cy="102" rx="92" ry="9" fill="#0ea5e9" fillOpacity="0.2" />
      <path d="M26 32C26 24.268 32.268 18 40 18H170C181.046 18 190.8 25.1 194 35.6L201 60C202.3 64.2 203 68.6 203 73V83C203 87.418 199.418 91 195 91H30C25.582 91 22 87.418 22 83V38C22 35 23.5 32 26 32Z" fill="url(#busBody)" stroke="#38bdf8" strokeWidth="1.6" />
      <rect x="34" y="28" width="28" height="24" rx="4" fill="#081533" stroke="#38bdf8" strokeOpacity="0.7" />
      <rect x="68" y="28" width="28" height="24" rx="4" fill="#081533" stroke="#38bdf8" strokeOpacity="0.7" />
      <rect x="102" y="28" width="28" height="24" rx="4" fill="#081533" stroke="#38bdf8" strokeOpacity="0.7" />
      <rect x="136" y="28" width="24" height="24" rx="4" fill="#081533" stroke="#38bdf8" strokeOpacity="0.7" />
      <path d="M166 28H182C186 28 189 31 190 35L195 52H166V28Z" fill="#0ea5e9" fillOpacity="0.28" stroke="#67e8f9" />
      <rect x="26" y="61" width="170" height="6" rx="3" fill="url(#busStripe)" />
      <circle cx="60" cy="91" r="14" fill="#07122b" stroke="#38bdf8" strokeWidth="2.5" />
      <circle cx="60" cy="91" r="6" fill="#22d3ee" />
      <circle cx="164" cy="91" r="14" fill="#07122b" stroke="#38bdf8" strokeWidth="2.5" />
      <circle cx="164" cy="91" r="6" fill="#818cf8" />
      <rect x="196" y="72" width="7" height="6" rx="2" fill="#fde047" />
    </svg>
  );
}

export function HostelBuildingSvg({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 118" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="hostelWall" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#372b7c" />
          <stop offset="100%" stopColor="#121840" />
        </linearGradient>
      </defs>
      <ellipse cx="110" cy="105" rx="92" ry="9" fill="#8b5cf6" fillOpacity="0.24" />
      <rect x="44" y="34" width="132" height="68" rx="6" fill="url(#hostelWall)" stroke="#8b5cf6" strokeWidth="1.6" />
      <path d="M36 36L110 10L184 36H36Z" fill="#1b2458" stroke="#a78bfa" strokeWidth="1.6" />
      {[58, 86, 120, 148].map((x) => (
        <React.Fragment key={x}>
          <rect x={x} y="46" width="14" height="14" rx="3" fill="#22d3ee" fillOpacity="0.58" />
          <rect x={x} y="68" width="14" height="14" rx="3" fill="#c084fc" fillOpacity="0.52" />
        </React.Fragment>
      ))}
      <rect x="98" y="74" width="24" height="28" rx="4" fill="#091330" stroke="#a78bfa" strokeWidth="1.4" />
    </svg>
  );
}

export function SparklineSvg({
  values,
  color = '#22d3ee',
  kind = 'line',
}: {
  values: number[];
  color?: string;
  kind?: 'line' | 'bars';
}) {
  const safe = values.length >= 2 ? values : [12, 18, 16, 24, 22, 30];
  const min = Math.min(...safe);
  const max = Math.max(...safe, min + 1);

  if (kind === 'bars') {
    return (
      <svg viewBox="0 0 88 34" className="w-20 h-8 shrink-0" aria-hidden="true">
        {safe.slice(-7).map((v, i) => {
          const h = Math.max(5, Math.round(((v - min) / (max - min)) * 26) + 4);
          return (
            <rect
              key={i}
              x={i * 12 + 3}
              y={32 - h}
              width="7"
              height={h}
              rx="2.5"
              fill={color}
              fillOpacity={0.45 + (i / 7) * 0.55}
            />
          );
        })}
      </svg>
    );
  }

  const pts = safe
    .map((v, i) => {
      const x = (i / Math.max(1, safe.length - 1)) * 84 + 2;
      const y = 30 - ((v - min) / (max - min)) * 24;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox="0 0 88 34" className="w-20 h-8 shrink-0" aria-hidden="true">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
        style={{ filter: `drop-shadow(0 0 6px ${color}88)` }}
      />
    </svg>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const s = String(status || 'ACTIVE').toUpperCase();
  let cls = 'bg-sky-500/15 text-sky-300 border-sky-400/30';
  if (['ACTIVE', 'VERIFIED', 'APPROVED', 'PAID', 'COMPLETED', 'PRESENT', 'SETTLED', 'RESOLVED', 'RETURNED'].includes(s)) {
    cls = 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35';
  } else if (['PENDING', 'UNDER_REVIEW', 'LATE', 'PARTIAL', 'OPEN', 'ISSUED', 'IN_PROGRESS', 'EXPIRING SOON'].includes(s)) {
    cls = 'bg-amber-500/15 text-amber-300 border-amber-400/35';
  } else if (['REJECTED', 'SUSPENDED', 'ARCHIVED', 'ABSENT', 'EXPIRED', 'OVERDUE', 'CANCELLED', 'WITHDRAWN'].includes(s)) {
    cls = 'bg-rose-500/15 text-rose-300 border-rose-400/35';
  }
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${cls}`}>
      {status}
    </span>
  );
}

export function FeedbackToast({
  message,
  type = 'success',
  onClose,
}: {
  message: string;
  type?: 'success' | 'error';
  onClose: () => void;
}) {
  if (!message) return null;
  const isError = type === 'error';
  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12, scale: 0.96 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      role={isError ? 'alert' : 'status'}
      aria-live="polite"
      className={`fixed bottom-5 right-5 z-50 max-w-md flex items-center gap-3 px-4 py-3 rounded-xl border shadow-2xl backdrop-blur-xl text-sm font-medium ${
        isError
          ? 'bg-rose-950/95 border-rose-500/50 text-rose-100'
          : 'bg-emerald-950/95 border-emerald-500/50 text-emerald-100'
      }`}
    >
      {isError ? <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
      <span className="flex-1">{message}</span>
      <button type="button" onClick={onClose} aria-label="Dismiss message" className="text-white/60 hover:text-white">
        <X className="w-4 h-4" />
      </button>
    </motion.div>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-3xl',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#020612]/80 backdrop-blur-md"
          onMouseDown={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-2xl border border-[#2c5a97] bg-gradient-to-br from-[#0e2249] to-[#08132d] p-5 sm:p-6 shadow-[0_24px_80px_rgba(0,0,0,0.65)]`}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-5 pb-3 border-b border-[#1c396b]">
              <div>
                {subtitle && <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">{subtitle}</p>}
                <h2 className="text-lg font-bold text-white mt-0.5">{title}</h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="p-2 rounded-lg border border-[#284e84] bg-[#0b1b3d] text-slate-300 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel} maxWidth="max-w-md">
      <p className="text-sm text-slate-300 leading-relaxed mb-6">{message}</p>
      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="px-4 py-2 rounded-xl border border-[#2a4f83] bg-[#0c1d40] text-slate-200 text-sm font-medium hover:bg-[#132a57]"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={`px-4 py-2 rounded-xl text-sm font-semibold text-white shadow-lg ${
            danger
              ? 'bg-gradient-to-r from-rose-600 to-pink-600'
              : 'bg-gradient-to-r from-[#0ba7ff] to-[#7347f5]'
          } disabled:opacity-50`}
        >
          {busy ? 'Processing…' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export interface DataColumn<T> {
  key: string;
  header: string;
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
  hideOnMobileCard?: boolean;
}

export function DataTable<T>({
  data,
  columns,
  rowKey,
  searchPlaceholder = 'Search records…',
  searchText,
  pageSize = 10,
  emptyTitle = 'No records found',
  emptyDescription = 'Add a new record or adjust your search filters.',
  actions,
}: {
  data: T[];
  columns: Array<DataColumn<T>>;
  rowKey: (row: T) => string;
  searchPlaceholder?: string;
  searchText?: (row: T) => string;
  pageSize?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  actions?: React.ReactNode;
}) {
  const [query, setQuery] = useState('');
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = !q
      ? data
      : data.filter((row) =>
          (searchText ? searchText(row) : JSON.stringify(row)).toLowerCase().includes(q),
        );
    if (sortCol) {
      const col = columns.find((c) => c.key === sortCol);
      if (col?.sortValue) {
        list = [...list].sort((a, b) => {
          const av = col.sortValue!(a);
          const bv = col.sortValue!(b);
          const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv));
          return sortDir === 'asc' ? cmp : -cmp;
        });
      }
    }
    return list;
  }, [data, query, sortCol, sortDir, columns, searchText]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={searchPlaceholder}
            className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#24497d] bg-[#081530] text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
          />
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>

      {pageRows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#24497d] bg-[#081530]/60 p-8 text-center">
          <p className="text-sm font-semibold text-white">{emptyTitle}</p>
          <p className="text-xs text-slate-400 mt-1">{emptyDescription}</p>
        </div>
      ) : (
        <>
          {/* Desktop / Tablet Table */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-[#1f3e6e]">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#0c2047] border-b border-[#1f3e6e] text-slate-300">
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      onClick={() => {
                        if (!col.sortValue) return;
                        if (sortCol === col.key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                        else {
                          setSortCol(col.key);
                          setSortDir('asc');
                        }
                      }}
                      className={`px-3.5 py-3 font-semibold text-[11px] uppercase tracking-wider whitespace-nowrap ${
                        col.sortValue ? 'cursor-pointer hover:text-cyan-300' : ''
                      }`}
                    >
                      {col.header} {sortCol === col.key ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#173059] bg-[#07132b]/70">
                {pageRows.map((row) => (
                  <tr key={rowKey(row)} className="hover:bg-[#0e2349]/70 transition-colors">
                    {columns.map((col) => (
                      <td key={col.key} className="px-3.5 py-3 text-slate-200 align-middle">
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Responsive Card View */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {pageRows.map((row) => (
              <div
                key={rowKey(row)}
                className="rounded-xl border border-[#22477c] bg-[#091838]/90 p-3.5 space-y-2"
              >
                {columns
                  .filter((c) => !c.hideOnMobileCard)
                  .map((col) => (
                    <div key={col.key} className="flex items-start justify-between gap-3 text-xs">
                      <span className="text-slate-400 font-medium shrink-0">{col.header}</span>
                      <div className="text-right text-slate-100">{col.render(row)}</div>
                    </div>
                  ))}
              </div>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
              <span>
                Showing {(safePage - 1) * pageSize + 1}–{Math.min(filtered.length, safePage * pageSize)} of{' '}
                {filtered.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-[#23487d] bg-[#091734] disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg border border-[#23487d] bg-[#091734] disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function CustomFieldInputs({
  fields,
  entityType,
  values,
  onChange,
}: {
  fields: Array<SchoolEntityDoc<any>>;
  entityType: string;
  values: Record<string, any>;
  onChange: (next: Record<string, any>) => void;
}) {
  const activeFields = fields.filter(
    (f) => f.status === 'ACTIVE' && String(f.payload?.entityType || '').toLowerCase() === entityType.toLowerCase(),
  );
  if (!activeFields.length) return null;

  return (
    <div className="col-span-full pt-3 mt-2 border-t border-[#1e3d72]">
      <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400 mb-3">Custom Fields</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {activeFields.map((field) => {
          const f = field.payload || {};
          const key = f.fieldKey || field.id;
          const val = values[key] ?? '';
          return (
            <label key={field.id} className="block text-xs text-slate-300 space-y-1">
              <span>
                {f.label} {f.required ? '*' : ''}
              </span>
              {f.fieldType === 'select' ? (
                <select
                  required={Boolean(f.required)}
                  value={val}
                  onChange={(e) => onChange({ ...values, [key]: e.target.value })}
                  className="w-full h-10 rounded-xl border border-[#2a4f83] bg-[#081530] px-3 text-sm text-white"
                >
                  <option value="">Select {f.label}</option>
                  {String(f.options || '')
                    .split(',')
                    .map((o) => o.trim())
                    .filter(Boolean)
                    .map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                </select>
              ) : (
                <input
                  type={f.fieldType === 'number' ? 'number' : f.fieldType === 'date' ? 'date' : 'text'}
                  required={Boolean(f.required)}
                  value={val}
                  onChange={(e) => onChange({ ...values, [key]: e.target.value })}
                  placeholder={f.placeholder || `Enter ${f.label}`}
                  className="w-full h-10 rounded-xl border border-[#2a4f83] bg-[#081530] px-3 text-sm text-white"
                />
              )}
            </label>
          );
        })}
      </div>
    </div>
  );
}

export async function compressAttachmentFile(file: File): Promise<{
  mimeType: string;
  dataUrl: string;
}> {
  if (file.type.startsWith('image/')) {
    const rawUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unsupported image format.'));
      el.src = rawUrl;
    });
    const maxDim = 720;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return {
        mimeType: 'image/jpeg',
        dataUrl: canvas.toDataURL('image/jpeg', 0.72),
      };
    }
    return { mimeType: file.type, dataUrl: rawUrl };
  }

  if (file.size > 200 * 1024) {
    throw new Error(`"${file.name}" exceeds 200 KB for non-image files. Upload an image or smaller PDF.`);
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
  return { mimeType: file.type || 'application/octet-stream', dataUrl };
}

export function MultiAttachmentInput({
  attachments,
  onChange,
  presetCategories = ['Passport Photo', 'ID Proof', 'Certificate', 'Bill / Receipt', 'Other'],
  title = 'Photos, Certificates & Bills',
  maxTotalBytes = 440000,
}: {
  attachments: AttachmentItem[];
  onChange: (next: AttachmentItem[]) => void;
  presetCategories?: string[];
  title?: string;
  maxTotalBytes?: number;
}) {
  const [category, setCategory] = useState(presetCategories[0] || 'Other');
  const [label, setLabel] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [previewItem, setPreviewItem] = useState<AttachmentItem | null>(null);
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setErr('');
    setBusy(true);
    try {
      const next = [...attachments];
      let runningBytes = next.reduce((sum, a) => sum + (a.dataUrl?.length || 0), 0);
      for (const file of Array.from(files)) {
        const compressed = await compressAttachmentFile(file);
        if (runningBytes + compressed.dataUrl.length > maxTotalBytes) {
          throw new Error('Total attachment size limit reached for this record (max ~450 KB). Remove an older file or upload fewer images.');
        }
        runningBytes += compressed.dataUrl.length;
        next.push({
          id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          category,
          label: label.trim() || category,
          fileName: file.name,
          mimeType: compressed.mimeType,
          dataUrl: compressed.dataUrl,
          uploadedAt: new Date().toISOString(),
        });
      }
      onChange(next);
      setLabel('');
      if (inputRef.current) inputRef.current.value = '';
    } catch (e: any) {
      setErr(e?.message || 'Could not attach file.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="col-span-full pt-3 mt-1 border-t border-[#1e3d72] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
            <ImagePlus className="w-3.5 h-3.5" /> {title}
          </p>
          <p className="text-[11px] text-slate-400">Add multiple photos, degrees, certificates or expense bills.</p>
        </div>
        <span className="text-[11px] text-slate-400 tabular-nums">{attachments.length} attached</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl border border-[#24497d] bg-[#07132c] p-2.5">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="sm:col-span-4 h-9 rounded-lg border border-[#284f84] bg-[#0a1a3a] px-2.5 text-xs text-white"
        >
          {presetCategories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Optional title (e.g. B.Ed Degree)"
          className="sm:col-span-5 h-9 rounded-lg border border-[#284f84] bg-[#0a1a3a] px-2.5 text-xs text-white placeholder:text-slate-500"
        />
        <label className="sm:col-span-3 h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-lg bg-gradient-to-r from-[#0ba7ff] to-[#6366f1] text-white text-xs font-semibold cursor-pointer hover:brightness-110 transition">
          <Plus className="w-3.5 h-3.5" />
          <span>{busy ? 'Adding…' : '+ Add Photo / Doc'}</span>
          <input
            ref={inputRef}
            type="file"
            accept="image/*,.pdf"
            multiple
            disabled={busy}
            onChange={(e) => handleFiles(e.target.files)}
            className="hidden"
          />
        </label>
      </div>

      {err && <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-1.5">{err}</p>}

      {attachments.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
          {attachments.map((att) => {
            const isImg = att.mimeType.startsWith('image/') || att.dataUrl.startsWith('data:image/');
            return (
              <div key={att.id} className="flex items-center gap-2.5 rounded-xl border border-[#23487d] bg-[#091736] p-2">
                {isImg ? (
                  <img
                    src={att.dataUrl}
                    alt={att.label}
                    onClick={() => setPreviewItem(att)}
                    className="w-11 h-11 rounded-lg object-cover border border-[#315f9e] cursor-pointer shrink-0"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setPreviewItem(att)}
                    className="w-11 h-11 rounded-lg bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shrink-0"
                  >
                    <FileText className="w-5 h-5" />
                  </button>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-white truncate">{att.label || att.category}</p>
                  <p className="text-[10px] text-cyan-300 truncate">{att.category}</p>
                  <p className="text-[10px] text-slate-400 truncate">{att.fileName}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPreviewItem(att)}
                    title="View"
                    className="p-1.5 rounded-lg bg-[#0d2149] text-cyan-300 hover:text-white"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange(attachments.filter((a) => a.id !== att.id))}
                    title="Remove"
                    className="p-1.5 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={Boolean(previewItem)} title={previewItem?.label || 'Attachment Preview'} subtitle={previewItem?.category} onClose={() => setPreviewItem(null)} maxWidth="max-w-2xl">
        {previewItem && (
          <div className="space-y-3">
            {previewItem.mimeType.startsWith('image/') || previewItem.dataUrl.startsWith('data:image/') ? (
              <img src={previewItem.dataUrl} alt={previewItem.label} className="w-full max-h-[65vh] object-contain rounded-xl border border-[#24497d] bg-[#061026]" />
            ) : (
              <iframe src={previewItem.dataUrl} title={previewItem.label} className="w-full h-[60vh] rounded-xl border border-[#24497d] bg-white" />
            )}
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{previewItem.fileName}</span>
              <a href={previewItem.dataUrl} download={previewItem.fileName} className="px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 font-semibold">
                Download File
              </a>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function AttachmentGalleryModal({
  open,
  title,
  attachments,
  onClose,
}: {
  open: boolean;
  title: string;
  attachments: AttachmentItem[];
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<AttachmentItem | null>(null);
  return (
    <Modal open={open} title={title} subtitle={`${attachments.length} uploaded file(s)`} onClose={onClose} maxWidth="max-w-3xl">
      {attachments.length === 0 ? (
        <p className="text-sm text-slate-400 py-6 text-center">No photos or documents attached yet.</p>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {attachments.map((att) => {
              const isImg = att.mimeType.startsWith('image/') || att.dataUrl.startsWith('data:image/');
              return (
                <div key={att.id} className="rounded-xl border border-[#23487d] bg-[#081634] p-2.5 space-y-2">
                  {isImg ? (
                    <img
                      src={att.dataUrl}
                      alt={att.label}
                      onClick={() => setSelected(att)}
                      className="w-full h-36 object-cover rounded-lg border border-[#2b548f] cursor-pointer"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelected(att)}
                      className="w-full h-36 rounded-lg bg-indigo-500/10 border border-indigo-400/30 flex flex-col items-center justify-center text-indigo-300 gap-2"
                    >
                      <FileText className="w-8 h-8" />
                      <span className="text-xs">Preview Document</span>
                    </button>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{att.label || att.category}</p>
                      <p className="text-[10px] text-cyan-300 truncate">{att.category}</p>
                    </div>
                    <a href={att.dataUrl} download={att.fileName} className="px-2 py-1 rounded bg-[#0e2249] text-[11px] text-cyan-200 border border-[#2a4f83]">
                      Save
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
          {selected && (
            <div className="pt-3 border-t border-[#1e3d72] space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-cyan-300">{selected.label} · {selected.fileName}</p>
                <button type="button" onClick={() => setSelected(null)} className="text-xs text-slate-400 hover:text-white">Close Preview</button>
              </div>
              {selected.mimeType.startsWith('image/') || selected.dataUrl.startsWith('data:image/') ? (
                <img src={selected.dataUrl} alt={selected.label} className="w-full max-h-[55vh] object-contain rounded-xl bg-[#050d20]" />
              ) : (
                <iframe src={selected.dataUrl} title={selected.label} className="w-full h-[50vh] rounded-xl bg-white" />
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
