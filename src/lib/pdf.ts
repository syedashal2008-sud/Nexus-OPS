import type { Invoice, InvoiceItem, Payment, SystemSettings } from '../types.ts';
import { formatCurrency, formatDate } from './api.ts';

export async function generateInvoicePdf(params: {
  invoice: Invoice;
  items: InvoiceItem[];
  payments: Payment[];
  issuer: Partial<SystemSettings>;
}): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const { invoice, items, payments, issuer } = params;
  const currency = issuer.currency || 'USD';
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 48;
  let y = 52;

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 88, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(issuer.company_name || 'Nexus Operations Suite', margin, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(issuer.company_address || '548 Market Street, San Francisco, CA', margin, 60);
  if (issuer.tax_id) {
    doc.text(`Tax ID: ${issuer.tax_id}  ·  ${issuer.company_email || ''}`, margin, 74);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('INVOICE', pageWidth - margin, 42, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text(invoice.invoice_number, pageWidth - margin, 60, { align: 'right' });
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text(`STATUS: ${invoice.status.toUpperCase()}`, pageWidth - margin, 74, { align: 'right' });

  y = 122;
  doc.setTextColor(15, 23, 42);

  // Bill To & Metadata columns
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('BILL TO', margin, y);
  doc.text('INVOICE DETAILS', pageWidth - 220, y);

  y += 16;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(invoice.client_name || 'Client', margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  let billY = y + 15;
  if (invoice.client_contact) {
    doc.text(`Attn: ${invoice.client_contact}`, margin, billY);
    billY += 14;
  }
  if (invoice.client_email) {
    doc.text(invoice.client_email, margin, billY);
    billY += 14;
  }
  if (invoice.client_address) {
    const addrLines = doc.splitTextToSize(invoice.client_address, 250);
    doc.text(addrLines, margin, billY);
    billY += addrLines.length * 13;
  }
  if (invoice.client_tax_id) {
    doc.setTextColor(100, 116, 139);
    doc.text(`Tax ID: ${invoice.client_tax_id}`, margin, billY);
    billY += 14;
  }

  // Right column details
  doc.setTextColor(15, 23, 42);
  let metaY = y;
  const metaRows: Array<[string, string]> = [
    ['Issue Date', formatDate(invoice.issue_date)],
    ['Due Date', formatDate(invoice.due_date)],
    ['Project', invoice.project_code ? `${invoice.project_code}` : 'General Services'],
    ['Amount Paid', formatCurrency(invoice.amount_paid, currency)],
    ['Balance Due', formatCurrency(Math.max(0, invoice.total_amount - invoice.amount_paid), currency)],
  ];
  for (const [label, val] of metaRows) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(label, pageWidth - 220, metaY);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(val, pageWidth - margin, metaY, { align: 'right' });
    metaY += 16;
  }

  y = Math.max(billY, metaY) + 24;

  // Table header
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, pageWidth - margin * 2, 26, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('DESCRIPTION', margin + 10, y + 17);
  doc.text('QTY', pageWidth - 195, y + 17, { align: 'right' });
  doc.text('UNIT PRICE', pageWidth - 120, y + 17, { align: 'right' });
  doc.text('AMOUNT', pageWidth - margin - 10, y + 17, { align: 'right' });

  y += 34;

  // Line items
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);

  for (const item of items) {
    const descLines = doc.splitTextToSize(item.description, pageWidth - margin * 2 - 220);
    doc.text(descLines, margin + 10, y);
    doc.text(String(item.quantity), pageWidth - 195, y, { align: 'right' });
    doc.text(formatCurrency(item.unit_price, currency), pageWidth - 120, y, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(formatCurrency(item.line_total, currency), pageWidth - margin - 10, y, { align: 'right' });
    doc.setFont('helvetica', 'normal');

    const rowHeight = Math.max(22, descLines.length * 14 + 8);
    y += rowHeight;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y - 6, pageWidth - margin, y - 6);
  }

  y += 14;

  // Totals box
  const totalsX = pageWidth - 240;
  const summaryRows: Array<[string, string, boolean?]> = [
    ['Subtotal', formatCurrency(invoice.subtotal, currency)],
  ];
  if (invoice.discount_amount > 0) {
    summaryRows.push(['Discount', `-${formatCurrency(invoice.discount_amount, currency)}`]);
  }
  summaryRows.push([`Tax (${invoice.tax_rate}%)`, formatCurrency(invoice.tax_amount, currency)]);
  summaryRows.push(['Total Amount', formatCurrency(invoice.total_amount, currency), true]);
  summaryRows.push(['Amount Paid', formatCurrency(invoice.amount_paid, currency)]);
  summaryRows.push([
    'Balance Due',
    formatCurrency(Math.max(0, invoice.total_amount - invoice.amount_paid), currency),
    true,
  ]);

  for (const [label, value, bold] of summaryRows) {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 10.5 : 9.5);
    doc.setTextColor(bold ? 15 : 71, bold ? 23 : 85, bold ? 42 : 105);
    doc.text(label, totalsX, y);
    doc.setTextColor(15, 23, 42);
    doc.text(value, pageWidth - margin - 10, y, { align: 'right' });
    y += bold ? 20 : 16;
  }

  if (payments.length > 0) {
    y += 14;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('RECORDED PAYMENTS', margin, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    for (const p of payments) {
      doc.text(
        `${formatDate(p.payment_date)}  ·  ${p.method.toUpperCase()}  ·  Ref: ${p.reference || 'N/A'}`,
        margin,
        y
      );
      doc.text(formatCurrency(p.amount, currency), pageWidth - margin - 10, y, { align: 'right' });
      y += 14;
    }
  }

  if (invoice.notes) {
    y += 18;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('NOTES & REMITTANCE TERMS', margin, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    const noteLines = doc.splitTextToSize(invoice.notes, pageWidth - margin * 2);
    doc.text(noteLines, margin, y);
  }

  doc.save(`${invoice.invoice_number}.pdf`);
}
