import * as Print from 'expo-print';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type { PaymentMethod, PaymentRecord } from '@/services/charging-sessions';
import { formatMalaysiaDateTime } from '@/services/date-time';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] ?? character);
}

function dateText(value: string): string {
  return formatMalaysiaDateTime(value);
}

function methodText(method: PaymentMethod): string {
  const labels: Record<PaymentMethod, string> = { fpx: 'FPX Online Banking', card: 'Card', stripe_checkout: 'Stripe Checkout' };
  return labels[method];
}

async function sharePdf(html: string, dialogTitle: string): Promise<void> {
  const { uri, base64 } = await Print.printToFileAsync({ html, base64: Platform.OS === 'android' });
  let shareUri = uri;

  // Android Expo Go can reject the URI returned by expo-print as outside the
  // share module's readable paths. Re-save the PDF through expo-file-system's
  // app-scoped cache so the share sheet can receive it.
  if (Platform.OS === 'android') {
    if (!base64) throw new Error('Could not prepare the PDF for sharing. Please try again.');
    const sharedFile = new File(Paths.cache, `evcharging-report-${Date.now()}.pdf`);
    sharedFile.create();
    await sharedFile.write(base64, { encoding: 'base64' });
    shareUri = sharedFile.uri;
  }

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('PDF sharing is not available on this device.');
  }
  await Sharing.shareAsync(shareUri, { mimeType: 'application/pdf', UTI: '.pdf', dialogTitle });
}

export async function exportHtmlPdf(html: string, dialogTitle: string): Promise<void> {
  await sharePdf(html, dialogTitle);
}

export async function exportPaymentReceiptPdf(payment: PaymentRecord, refundStatus?: string): Promise<void> {
  const session = payment.session;
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      body{font-family:Arial,sans-serif;color:#17231D;padding:34px;max-width:700px;margin:auto}
      .brand{color:#168451;font-weight:bold;letter-spacing:2px}.tag{color:#718078;font-size:12px;margin-top:4px}
      h1{font-size:25px;margin:30px 0 6px}.status{color:#168451;background:#EAF7EF;border-radius:8px;padding:7px 10px;display:inline-block;font-size:12px;font-weight:bold;margin:14px 0}
      .box{background:#F4F7F4;border-radius:12px;padding:18px;margin-top:16px}.line{display:flex;justify-content:space-between;border-bottom:1px solid #DCE9DF;padding:11px 0;font-size:14px}
      .line:last-child{border:0}.amount{font-size:23px;color:#168451;font-weight:bold}.foot{color:#718078;font-size:11px;margin-top:30px;line-height:1.6}
    </style></head><body>
    <div class="brand">EV CHARGE</div><div class="tag">Charging Management System · Stripe test-mode receipt</div>
    <h1>Payment receipt</h1><div>Reference: ${escapeHtml(payment.reference)}</div>
    <div class="status">${refundStatus === 'pending' ? 'Refund pending' : refundStatus === 'processing' ? 'Refund processing in Stripe' : refundStatus === 'failed' ? 'Refund failed in Stripe test mode' : refundStatus === 'legacy_test' ? 'Old test refund record' : refundStatus === 'processed' ? 'Refund processed in Stripe test mode' : 'Paid in Stripe test mode'}</div>
    <div class="box">
      <div class="line"><span>Station</span><strong>${escapeHtml(session?.station_name ?? 'Unavailable')}</strong></div>
      <div class="line"><span>Charger</span><strong>${escapeHtml(session?.charger_code ?? 'Unavailable')}</strong></div>
      <div class="line"><span>Session</span><strong>CS-${session?.id ?? '—'}</strong></div>
      <div class="line"><span>Energy delivered</span><strong>${(session?.energy_kwh ?? 0).toFixed(2)} kWh</strong></div>
      <div class="line"><span>Tariff</span><strong>RM ${payment.rate_per_kwh.toFixed(2)} / kWh</strong></div>
      <div class="line"><span>Payment method</span><strong>${methodText(payment.payment_method)}</strong></div>
      <div class="line"><span>Payment date</span><strong>${escapeHtml(dateText(payment.created_at))}</strong></div>
      <div class="line"><span>Total</span><strong class="amount">RM ${payment.amount.toFixed(2)}</strong></div>
    </div>
    <div class="foot">Paid in Stripe test mode. No real money moved. This receipt does not represent a live bank or payment-provider settlement.</div>
    </body></html>`;
  await sharePdf(html, 'Share or save payment receipt');
}

export type RevenueReportPdfData = {
  periodLabel: string;
  netRevenue: number;
  transactionCount: number;
  refundedAmount: number;
  pendingRefundAmount: number;
  averageAmount: number;
  methodTotals: { label: string; total: number }[];
  stationTotals: { name: string; total: number }[];
};

export async function exportRevenueReportPdf(report: RevenueReportPdfData): Promise<void> {
  const methodRows = report.methodTotals.map((item) => `<tr><td>${escapeHtml(item.label)}</td><td>RM ${item.total.toFixed(2)}</td></tr>`).join('');
  const stationRows = report.stationTotals.map((item) => `<tr><td>${escapeHtml(item.name)}</td><td>RM ${item.total.toFixed(2)}</td></tr>`).join('');
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      body{font-family:Arial,sans-serif;color:#17231D;padding:34px;max-width:760px;margin:auto}
      .brand{color:#168451;font-weight:bold;letter-spacing:2px}.tag{color:#718078;font-size:12px;margin-top:4px}
      h1{font-size:25px;margin:28px 0 4px}.period{color:#718078;font-size:13px}.summary{background:#EAF7EF;border-radius:12px;padding:18px;margin:22px 0}
      .big{font-size:27px;color:#168451;font-weight:bold;margin-top:5px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.metric{background:#F4F7F4;border-radius:10px;padding:13px}.label{font-size:11px;color:#718078}.value{font-size:17px;font-weight:bold;margin-top:6px}
      h2{font-size:16px;margin-top:25px}table{width:100%;border-collapse:collapse}td{border-bottom:1px solid #DCE9DF;padding:10px 4px;font-size:13px}td:last-child{text-align:right;font-weight:bold}
      .foot{color:#718078;font-size:11px;margin-top:28px;line-height:1.6}
    </style></head><body>
    <div class="brand">EV CHARGE</div><div class="tag">Open Payment · Test report</div>
    <h1>Revenue report</h1><div class="period">Selected period: ${escapeHtml(report.periodLabel)}</div>
    <div class="summary"><div class="label">NET TEST REVENUE</div><div class="big">RM ${report.netRevenue.toFixed(2)}</div></div>
    <div class="grid">
      <div class="metric"><div class="label">Successful transactions</div><div class="value">${report.transactionCount}</div></div>
      <div class="metric"><div class="label">Processed refunds · test</div><div class="value">RM ${report.refundedAmount.toFixed(2)}</div></div>
      <div class="metric"><div class="label">Pending refund requests</div><div class="value">RM ${report.pendingRefundAmount.toFixed(2)}</div></div>
      <div class="metric"><div class="label">Average transaction</div><div class="value">RM ${report.averageAmount.toFixed(2)}</div></div>
    </div>
    <h2>Revenue by payment method</h2><table>${methodRows}</table>
    <h2>Revenue by station</h2><table>${stationRows || '<tr><td>No station revenue recorded</td><td>RM 0.00</td></tr>'}</table>
    <div class="foot">Stripe test-mode report. No real money moves; this report is not a live settlement statement.</div>
    </body></html>`;
  await sharePdf(html, 'Share or save revenue report');
}
