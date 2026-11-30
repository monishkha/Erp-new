import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<unknown>>) {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export function downloadXlsx(filename: string, sheetName: string, headers: string[], rows: Array<Array<unknown>>) {
  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31) || 'Sheet1');
  const out = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export async function parseSpreadsheetFile(file: File): Promise<{
  headers: string[];
  rows: Array<Record<string, string>>;
}> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded spreadsheet contains no sheets.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<Array<unknown>>(sheet, { header: 1, defval: '' });
  if (!matrix.length) {
    throw new Error('The uploaded file is empty.');
  }
  const headers = (matrix[0] || []).map((cell, idx) => {
    const clean = String(cell ?? '').trim();
    return clean || `Column_${idx + 1}`;
  });
  const rows: Array<Record<string, string>> = [];
  for (let i = 1; i < matrix.length; i++) {
    const rawRow = matrix[i] || [];
    const hasData = rawRow.some((cell) => String(cell ?? '').trim() !== '');
    if (!hasData) continue;
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      record[header] = String(rawRow[idx] ?? '').trim();
    });
    rows.push(record);
  }
  return { headers, rows };
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeAscii(val: unknown): string {
  return String(val ?? '—').replace(/[^\x20-\x7E]/g, '?');
}

function drawPdfHeader(doc: jsPDF, schoolName: string, subtitle: string, refLabel: string) {
  doc.setFillColor(7, 19, 45);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(safeAscii(schoolName), 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(125, 211, 252);
  doc.text(safeAscii(subtitle), 14, 23);
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(9);
  doc.text(safeAscii(refLabel), 196, 18, { align: 'right' });
  doc.setTextColor(15, 23, 42);
}

export function generateFeeReceiptPdf(params: {
  schoolName: string;
  schoolAddress?: string;
  receiptNumber: string;
  studentName: string;
  admissionNo?: string;
  className?: string;
  feeTitle: string;
  paymentDate: string;
  paymentMode: string;
  utrOrRef?: string;
  totalAmount: number;
  paidNow: number;
  balanceRemaining: number;
  collectedBy?: string;
}) {
  const doc = new jsPDF();
  drawPdfHeader(doc, params.schoolName, 'OFFICIAL FEE PAYMENT RECEIPT', `Receipt: ${params.receiptNumber}`);
  let y = 46;
  if (params.schoolAddress) {
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(safeAscii(params.schoolAddress), 14, y);
    y += 8;
  }

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, y, 182, 42, 3, 3, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Student Details', 20, y + 9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Student Name: ${safeAscii(params.studentName)}`, 20, y + 18);
  doc.text(`Admission / Roll: ${safeAscii(params.admissionNo || '—')}`, 20, y + 26);
  doc.text(`Class & Section: ${safeAscii(params.className || '—')}`, 20, y + 34);
  doc.text(`Payment Date: ${safeAscii(params.paymentDate)}`, 120, y + 18);
  doc.text(`Payment Mode: ${safeAscii(params.paymentMode)}`, 120, y + 26);
  doc.text(`Reference / UTR: ${safeAscii(params.utrOrRef || 'Cash/Office')}`, 120, y + 34);

  y += 52;
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Particulars', 20, y + 7);
  doc.text('Amount (INR)', 190, y + 7, { align: 'right' });

  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.text(safeAscii(params.feeTitle), 20, y);
  doc.text(`INR ${Number(params.totalAmount || 0).toLocaleString('en-IN')}`, 190, y, { align: 'right' });

  y += 10;
  doc.line(14, y, 196, y);
  y += 9;
  doc.setFont('helvetica', 'bold');
  doc.text('Amount Paid Now', 20, y);
  doc.text(`INR ${Number(params.paidNow || 0).toLocaleString('en-IN')}`, 190, y, { align: 'right' });

  y += 8;
  doc.setFont('helvetica', 'normal');
  doc.text('Remaining Balance', 20, y);
  doc.text(`INR ${Math.max(0, Number(params.balanceRemaining || 0)).toLocaleString('en-IN')}`, 190, y, { align: 'right' });

  y += 22;
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Collected By: ${safeAscii(params.collectedBy || 'Accounts Office')}`, 14, y);
  doc.text('Authorized Signature', 196, y, { align: 'right' });

  doc.save(`${params.receiptNumber || 'fee-receipt'}.pdf`);
}

export function generatePayslipPdf(params: {
  schoolName: string;
  monthLabel: string;
  employeeName: string;
  employeeCode?: string;
  designation?: string;
  department?: string;
  basicSalary: number;
  allowances: number;
  overtimePay: number;
  deductions: number;
  netSalary: number;
  status: string;
  utr?: string;
  paidAt?: string;
}) {
  const doc = new jsPDF();
  drawPdfHeader(doc, params.schoolName, `SALARY PAYSLIP — ${params.monthLabel}`, `Status: ${params.status}`);
  let y = 48;

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, y, 182, 38, 3, 3, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Employee Name: ${safeAscii(params.employeeName)}`, 20, y + 10);
  doc.text(`Staff ID: ${safeAscii(params.employeeCode || '—')}`, 20, y + 19);
  doc.text(`Department: ${safeAscii(params.department || 'General')}`, 20, y + 28);
  doc.text(`Designation: ${safeAscii(params.designation || 'Staff')}`, 120, y + 10);
  doc.text(`Payment Ref / UTR: ${safeAscii(params.utr || 'Pending')}`, 120, y + 19);
  doc.text(`Paid Date: ${safeAscii(params.paidAt || '—')}`, 120, y + 28);

  y += 48;
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Salary Component', 20, y + 7);
  doc.text('Amount (INR)', 190, y + 7, { align: 'right' });

  const lines: Array<[string, number]> = [
    ['Basic Salary', params.basicSalary],
    ['Allowances & HRA', params.allowances],
    ['Approved Overtime Pay', params.overtimePay],
    ['Deductions / Advances / Leave Cut', -Math.abs(params.deductions)],
  ];
  y += 17;
  doc.setFont('helvetica', 'normal');
  for (const [label, amt] of lines) {
    doc.text(label, 20, y);
    doc.text(`${amt < 0 ? '-' : ''}INR ${Math.abs(amt).toLocaleString('en-IN')}`, 190, y, { align: 'right' });
    y += 9;
  }
  doc.line(14, y, 196, y);
  y += 9;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Net Payable Salary', 20, y);
  doc.text(`INR ${Number(params.netSalary || 0).toLocaleString('en-IN')}`, 190, y, { align: 'right' });

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('This is a computer-generated payslip from School Office Suite.', 14, y + 24);
  doc.save(`payslip-${safeAscii(params.employeeName).replace(/\s+/g, '_')}-${safeAscii(params.monthLabel).replace(/\s+/g, '_')}.pdf`);
}

export function generateReportCardPdf(params: {
  schoolName: string;
  studentName: string;
  admissionNo?: string;
  className?: string;
  examName: string;
  results: Array<{ subjectName: string; marksObtained: number; maxMarks: number; grade?: string; remarks?: string }>;
}) {
  const doc = new jsPDF();
  drawPdfHeader(doc, params.schoolName, `STUDENT REPORT CARD — ${params.examName}`, `Roll/ID: ${params.admissionNo || '—'}`);
  let y = 46;
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(`Student: ${safeAscii(params.studentName)}`, 14, y);
  doc.setFont('helvetica', 'normal');
  doc.text(`Class: ${safeAscii(params.className || '—')}`, 140, y);
  y += 12;

  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Subject', 18, y + 7);
  doc.text('Obtained', 105, y + 7, { align: 'right' });
  doc.text('Max', 135, y + 7, { align: 'right' });
  doc.text('Grade', 160, y + 7, { align: 'center' });
  doc.text('Remarks', 192, y + 7, { align: 'right' });

  y += 16;
  doc.setFont('helvetica', 'normal');
  let totalGot = 0;
  let totalMax = 0;
  for (const row of params.results) {
    totalGot += Number(row.marksObtained || 0);
    totalMax += Number(row.maxMarks || 0);
    doc.text(safeAscii(row.subjectName), 18, y);
    doc.text(String(row.marksObtained), 105, y, { align: 'right' });
    doc.text(String(row.maxMarks), 135, y, { align: 'right' });
    doc.text(safeAscii(row.grade || '—'), 160, y, { align: 'center' });
    doc.text(safeAscii(row.remarks || '—').slice(0, 18), 192, y, { align: 'right' });
    y += 8;
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
  }
  doc.line(14, y, 196, y);
  y += 9;
  const pct = totalMax > 0 ? ((totalGot / totalMax) * 100).toFixed(1) : '0.0';
  doc.setFont('helvetica', 'bold');
  doc.text(`Grand Total: ${totalGot} / ${totalMax} (${pct}%)`, 18, y);
  doc.save(`report-card-${safeAscii(params.studentName).replace(/\s+/g, '_')}.pdf`);
}

export function generateAttendanceRegisterPdf(params: {
  schoolName: string;
  className: string;
  date: string;
  rows: Array<{ studentName: string; rollNo?: string; status: string; remarks?: string }>;
}) {
  const doc = new jsPDF();
  drawPdfHeader(doc, params.schoolName, `ATTENDANCE REGISTER — ${params.className}`, `Date: ${params.date}`);
  let y = 46;
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Roll', 18, y + 7);
  doc.text('Student Name', 40, y + 7);
  doc.text('Status', 135, y + 7);
  doc.text('Remarks', 165, y + 7);
  y += 16;
  doc.setFont('helvetica', 'normal');
  for (const row of params.rows) {
    doc.text(safeAscii(row.rollNo || '—'), 18, y);
    doc.text(safeAscii(row.studentName), 40, y);
    doc.text(safeAscii(row.status.toUpperCase()), 135, y);
    doc.text(safeAscii(row.remarks || '—').slice(0, 22), 165, y);
    y += 8;
    if (y > 270) {
      doc.addPage();
      y = 20;
    }
  }
  doc.save(`attendance-${safeAscii(params.className).replace(/\s+/g, '_')}-${params.date}.pdf`);
}

export function generateSubscriptionInvoicePdf(params: {
  platformName?: string;
  invoiceNumber: string;
  receiptNumber?: string;
  schoolName: string;
  schoolCode?: string;
  planName: string;
  billingCycle: string;
  amount: number;
  discountAmount?: number;
  utr: string;
  paymentMode: string;
  status: string;
  submittedAt: string;
  verifiedAt?: string;
  remarks?: string;
}) {
  const doc = new jsPDF();
  const title = params.status === 'VERIFIED' ? 'OFFICIAL SUBSCRIPTION RECEIPT & INVOICE' : 'SUBSCRIPTION INVOICE STATEMENT';
  drawPdfHeader(
    doc,
    params.platformName || 'School Office Suite',
    title,
    `Invoice: ${params.invoiceNumber}`,
  );
  let y = 46;

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, y, 182, 42, 3, 3, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Billed School Tenant', 20, y + 9);
  doc.setFont('helvetica', 'normal');
  doc.text(`School: ${safeAscii(params.schoolName)}`, 20, y + 18);
  doc.text(`Tenant Code: ${safeAscii(params.schoolCode || '—')}`, 20, y + 26);
  doc.text(`Plan: ${safeAscii(params.planName)} (${safeAscii(params.billingCycle)})`, 20, y + 34);
  doc.text(`Receipt No: ${safeAscii(params.receiptNumber || '—')}`, 118, y + 18);
  doc.text(`Payment Mode: ${safeAscii(params.paymentMode)}`, 118, y + 26);
  doc.text(`Status: ${safeAscii(params.status)}`, 118, y + 34);

  y += 52;
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Subscription Description', 20, y + 7);
  doc.text('Amount (INR)', 190, y + 7, { align: 'right' });

  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.text(`${safeAscii(params.planName)} Plan — ${safeAscii(params.billingCycle)} (Unlimited Students & Teachers)`, 20, y);
  doc.text(`INR ${Number(params.amount || 0).toLocaleString('en-IN')}`, 190, y, { align: 'right' });

  if (Number(params.discountAmount || 0) > 0) {
    y += 9;
    doc.text('Promotional / Institutional Discount Applied', 20, y);
    doc.text(`-INR ${Number(params.discountAmount || 0).toLocaleString('en-IN')}`, 190, y, { align: 'right' });
  }

  y += 10;
  doc.line(14, y, 196, y);
  y += 9;
  doc.setFont('helvetica', 'bold');
  doc.text('Net Transaction Total', 20, y);
  doc.text(`INR ${Number(params.amount || 0).toLocaleString('en-IN')}`, 190, y, { align: 'right' });

  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`UTR / Reference: ${safeAscii(params.utr)}`, 14, y);
  doc.text(`Submitted: ${safeAscii(params.submittedAt)}`, 14, y + 7);
  if (params.verifiedAt) {
    doc.text(`Verified / Reconciled: ${safeAscii(params.verifiedAt)}`, 14, y + 14);
  }
  if (params.remarks) {
    doc.text(`Remarks: ${safeAscii(params.remarks).slice(0, 90)}`, 14, y + 21);
  }
  doc.text('Computer-generated platform billing document.', 196, y + 28, { align: 'right' });

  doc.save(`${safeAscii(params.invoiceNumber || params.receiptNumber || 'subscription-invoice')}.pdf`);
}
