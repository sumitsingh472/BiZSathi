import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  BusinessProfile,
  InvoiceItemRecord,
  InvoiceRecord,
  PaymentRecord,
} from '../types/bizsaathi.ts';
import { formatDateIN, formatPaymentStatus } from './format.ts';

function formatPdfINR(amount: number | string): string {
  const num = typeof amount === 'string' ? Number(amount) : amount;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(num) ? num : 0);
  return `INR ${formatted}`;
}

export function downloadInvoicePdf(params: {
  invoice: InvoiceRecord;
  items: InvoiceItemRecord[];
  payments: PaymentRecord[];
  business: BusinessProfile;
}): void {
  const { invoice, items, payments, business } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(67, 56, 202); // Indigo-700
  doc.rect(0, 0, pageWidth, 88, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(business.name, 40, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const subParts = [business.category, business.city, business.phone].filter(Boolean);
  doc.text(subParts.join('  |  ') || 'BizSaathi Workspace', 40, 60);
  if (business.gstin) {
    doc.text(`GSTIN: ${business.gstin}`, 40, 74);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('INVOICE', pageWidth - 40, 42, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(invoice.invoiceNumber, pageWidth - 40, 60, { align: 'right' });
  doc.text(`Status: ${formatPaymentStatus(invoice.paymentStatus)}`, pageWidth - 40, 74, {
    align: 'right',
  });

  // Bill To & Metadata
  doc.setTextColor(15, 23, 42);
  let y = 118;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('BILLED TO', 40, y);
  doc.text('INVOICE DETAILS', pageWidth - 220, y);

  y += 16;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(invoice.customerName, 40, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Issue Date: ${formatDateIN(invoice.issueDate)}`, pageWidth - 220, y);

  y += 16;
  doc.text(`Mobile: +91 ${invoice.customerMobile}`, 40, y);
  doc.text(`Due Date: ${formatDateIN(invoice.dueDate || invoice.issueDate)}`, pageWidth - 220, y);

  y += 15;
  if (invoice.customerEmail) {
    doc.text(`Email: ${invoice.customerEmail}`, 40, y);
  }
  doc.text(`Primary Method: ${invoice.paymentMethod}`, pageWidth - 220, y);

  if (invoice.customerAddress) {
    y += 15;
    doc.text(`Address: ${invoice.customerAddress}`, 40, y);
  }

  // Items Table
  const tableStartY = Math.max(y + 26, 200);
  autoTable(doc, {
    startY: tableStartY,
    head: [['#', 'Item / Service Description', 'Type', 'Qty', 'Unit Price', 'Line Total']],
    body: items.map((item, idx) => [
      String(idx + 1),
      item.description,
      item.itemType === 'SERVICE' ? 'Service' : 'Product',
      String(item.quantity),
      formatPdfINR(item.unitPrice),
      formatPdfINR(item.lineTotal),
    ]),
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 9,
    },
    bodyStyles: {
      fontSize: 9.5,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: 28 },
      3: { halign: 'right', cellWidth: 42 },
      4: { halign: 'right', cellWidth: 96 },
      5: { halign: 'right', cellWidth: 96 },
    },
    margin: { left: 40, right: 40 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 360;

  // Totals box on right
  let summaryY = finalY + 24;
  const labelX = pageWidth - 230;
  const valueX = pageWidth - 40;

  const drawRow = (label: string, val: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 11 : 9.5);
    doc.setTextColor(bold ? 15 : 71, bold ? 23 : 85, bold ? 42 : 105);
    doc.text(label, labelX, summaryY);
    doc.text(val, valueX, summaryY, { align: 'right' });
    summaryY += bold ? 20 : 16;
  };

  drawRow('Subtotal', formatPdfINR(invoice.subtotal));
  if (Number(invoice.discountAmount) > 0) {
    const discLabel =
      invoice.discountType === 'PERCENT'
        ? `Discount (${Number(invoice.discountValue)}%)`
        : 'Discount';
    drawRow(discLabel, `- ${formatPdfINR(invoice.discountAmount)}`);
  }
  if (Number(invoice.taxRate) > 0) {
    drawRow(`${business.taxLabel || 'Tax'} (${Number(invoice.taxRate)}%)`, formatPdfINR(invoice.taxAmount));
  }
  doc.setDrawColor(226, 232, 240);
  doc.line(labelX, summaryY - 8, valueX, summaryY - 8);
  summaryY += 4;
  drawRow('Total Amount', formatPdfINR(invoice.totalAmount), true);
  drawRow('Amount Paid', formatPdfINR(invoice.amountPaid));
  drawRow('Balance Due', formatPdfINR(invoice.balanceDue), true);

  // Payment history section if any
  if (payments.length > 0) {
    const payY = summaryY + 18;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Recorded Payments', 40, payY);

    autoTable(doc, {
      startY: payY + 8,
      head: [['Date', 'Method', 'Reference', 'Amount']],
      body: payments.map((p) => [
        formatDateIN(p.paidAt),
        p.paymentMethod,
        p.referenceNumber || '—',
        formatPdfINR(p.amount),
      ]),
      headStyles: { fillColor: [248, 250, 252], textColor: [51, 65, 85], fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5 },
      margin: { left: 40, right: 40 },
    });
  }

  // Footer
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  if (invoice.notes) {
    doc.text(`Notes: ${invoice.notes}`, 40, pageHeight - 54);
  }
  const businessAddress = [business.address, business.city, business.state, business.pincode]
    .filter(Boolean)
    .join(', ');
  if (businessAddress) {
    doc.text(businessAddress, 40, pageHeight - 36);
  }
  doc.text('Generated with BizSaathi · Currency: INR · Timezone: Asia/Kolkata', 40, pageHeight - 22);

  doc.save(`${invoice.invoiceNumber}.pdf`);
}
