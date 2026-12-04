import toast from 'react-hot-toast';
import { API_URL } from './constants';

const safeFilePart = (value: any) =>
  String(value || 'Invoice').replace(/[^a-zA-Z0-9_-]/g, '-');

/**
 * Opens the backend-generated invoice PDF in a print-ready popup.
 * Falls back to downloading the PDF if the popup is blocked.
 */
export async function printInvoicePdf(invoice: any): Promise<void> {
  if (!invoice?.id) {
    toast.error('This row is not a valid invoice');
    return;
  }

  try {
    const token = localStorage.getItem('access_token');
    const res = await fetch(`${API_URL}/fees/invoices/${invoice.id}/pdf/`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error(`PDF unavailable (${res.status})`);

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const label = safeFilePart(invoice.invoice_no);
    const win = window.open('', '_blank');

    if (!win) {
      const a = document.createElement('a');
      a.href = url;
      a.download = `${label}.pdf`;
      a.click();
      toast.error('Popup blocked — PDF downloaded instead. Allow popups to print.');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return;
    }

    win.document.write(`<!doctype html>
<html>
<head>
  <title>${label}</title>
  <style>
    html, body { margin: 0; height: 100%; font-family: system-ui, sans-serif; background: #f1f5f9; }
    .toolbar { display: flex; align-items: center; gap: 12px; padding: 10px 14px; background: #fff; border-bottom: 1px solid #e2e8f0; }
    .toolbar b { font-size: 13px; color: #0f172a; }
    .toolbar button { margin-left: auto; padding: 8px 16px; border: 0; border-radius: 12px; background: linear-gradient(135deg,#0ea5e9,#6366f1); color: #fff; font-weight: 800; cursor: pointer; }
    iframe { width: 100vw; height: calc(100vh - 52px); border: 0; }
    @media print { .toolbar { display: none !important; } html, body, iframe { height: 100%; margin: 0; } }
  </style>
</head>
<body>
  <div class="toolbar">
    <b>🖨️ ${label}</b>
    <button type="button" onclick="window.print()">🖨️ Print / Save as PDF</button>
  </div>
  <iframe id="pdf" src="${url}" title="${label}"></iframe>
  <script>
    window.onload = function () {
      setTimeout(function () {
        try {
          var frame = document.getElementById('pdf');
          frame.contentWindow.focus();
          frame.contentWindow.print();
        } catch (e) { /* PDF viewers may block scripted print; use the button. */ }
      }, 800);
    };
  </script>
</body>
</html>`);
    win.document.close();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch {
    toast.error('Could not open this invoice PDF');
  }
}
