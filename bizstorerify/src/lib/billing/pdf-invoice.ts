import { createMoney, formatMoney, isSupportedCurrency } from "@/lib/money";

export interface PdfInvoiceInput {
  invoiceNumber: string;
  issuedAt: string;
  status: string;
  providerReference: string;
  platformName: string;
  platformOwner: string;
  supportEmail: string;
  merchantName: string;
  merchantEmail: string | null;
  merchantAddress: string | null;
  planName: string;
  billingInterval: "monthly" | "annual";
  periodStart: string;
  periodEnd: string;
  amountMinor: string;
  currency: string;
}

function escapePdfText(raw: string): string {
  // Replace non-ASCII currency symbols cleanly for standard Helvetica WinAnsi PDF font
  const normalized = raw
    .replace(/₦/g, "NGN ")
    .replace(/₵/g, "GHS ")
    .replace(/€/g, "EUR ")
    .replace(/£/g, "GBP ")
    .replace(/[^\x20-\x7E]/g, " ");
  return normalized
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function formatAmountForPdf(amountMinor: string, currency: string): string {
  const amount = BigInt(amountMinor);
  if (isSupportedCurrency(currency)) {
    const formatted = formatMoney(createMoney(amount, currency));
    return escapePdfText(formatted);
  }
  return `${currency} ${amountMinor}`;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toISOString().slice(0, 10);
  } catch {
    return iso;
  }
}

/**
 * Generates a valid, self-contained single-page PDF 1.4 invoice buffer
 * using built-in Helvetica fonts (zero external native dependencies).
 */
export function generateInvoicePdfBuffer(input: PdfInvoiceInput): Buffer {
  const amountText = formatAmountForPdf(input.amountMinor, input.currency);
  const statusText = input.status.toUpperCase();
  const lines: Array<{ text: string; x: number; y: number; size: number; bold?: boolean }> = [
    { text: input.platformName, x: 50, y: 775, size: 22, bold: true },
    { text: `Operated by ${input.platformOwner}`, x: 50, y: 755, size: 10 },
    { text: `Support: ${input.supportEmail}`, x: 50, y: 740, size: 9 },

    { text: "SUBSCRIPTION INVOICE", x: 365, y: 775, size: 14, bold: true },
    { text: `Invoice #: ${input.invoiceNumber}`, x: 365, y: 755, size: 10 },
    { text: `Issued: ${formatDate(input.issuedAt)}`, x: 365, y: 740, size: 10 },
    { text: `Status: ${statusText}`, x: 365, y: 725, size: 10, bold: true },

    { text: "BILLED TO", x: 50, y: 685, size: 9, bold: true },
    { text: input.merchantName, x: 50, y: 668, size: 12, bold: true },
    ...(input.merchantEmail ? [{ text: input.merchantEmail, x: 50, y: 652, size: 10 }] : []),
    ...(input.merchantAddress
      ? [{ text: input.merchantAddress.slice(0, 80), x: 50, y: 636, size: 9 }]
      : []),

    { text: "PAYMENT REFERENCE", x: 365, y: 685, size: 9, bold: true },
    { text: input.providerReference, x: 365, y: 668, size: 9 },
    { text: `Currency: ${input.currency}`, x: 365, y: 652, size: 9 },

    { text: "DESCRIPTION", x: 55, y: 580, size: 9, bold: true },
    { text: "BILLING PERIOD", x: 255, y: 580, size: 9, bold: true },
    { text: "INTERVAL", x: 400, y: 580, size: 9, bold: true },
    { text: "AMOUNT", x: 485, y: 580, size: 9, bold: true },

    { text: `${input.platformName} - ${input.planName} Plan`, x: 55, y: 550, size: 10, bold: true },
    {
      text: `${formatDate(input.periodStart)} to ${formatDate(input.periodEnd)}`,
      x: 255,
      y: 550,
      size: 9,
    },
    { text: input.billingInterval.toUpperCase(), x: 400, y: 550, size: 9 },
    { text: amountText, x: 485, y: 550, size: 10, bold: true },

    { text: "TOTAL PAID", x: 380, y: 495, size: 11, bold: true },
    { text: amountText, x: 485, y: 495, size: 12, bold: true },

    {
      text: "This invoice is issued for Bizstorerify platform subscription services only and is separate from merchant store sales.",
      x: 50,
      y: 120,
      size: 8,
    },
    {
      text: `Thank you for building your business with ${input.platformName} (${input.platformOwner}).`,
      x: 50,
      y: 105,
      size: 8,
    },
  ];

  const streamOps: string[] = [
    // Deep forest header accent bar (#13382C)
    "0.074 0.220 0.172 rg",
    "0 812 595 30 re f",
    // Table header tint
    "0.933 0.957 0.945 rg",
    "50 570 495 26 re f",
    // Divider lines
    "0.80 0.84 0.82 RG 0.8 w",
    "50 710 m 545 710 l S",
    "50 532 m 545 532 l S",
    "370 482 m 545 482 l S",
    // Reset fill color to dark slate
    "0.063 0.141 0.114 rg",
  ];

  for (const line of lines) {
    const fontKey = line.bold ? "/F2" : "/F1";
    streamOps.push("BT");
    streamOps.push(`${fontKey} ${line.size} Tf`);
    streamOps.push(`1 0 0 1 ${line.x} ${line.y} Tm`);
    streamOps.push(`(${escapePdfText(line.text)}) Tj`);
    streamOps.push("ET");
  }

  const contentStream = streamOps.join("\n");
  const contentLength = Buffer.byteLength(contentStream, "utf8");

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
    `6 0 obj\n<< /Length ${contentLength} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}
