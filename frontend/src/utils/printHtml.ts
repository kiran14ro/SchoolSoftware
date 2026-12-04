/**
 * Send a generated print document to the browser.
 *
 * The reports carry their own auto-print script. A normal window is preferred
 * so the teacher/accountant keeps the report list open, but popups are blocked
 * in some embedded browsers and kiosk setups. In that case print into a hidden
 * iframe instead of failing silently — the document still reaches the printer.
 */
export function printHtml(html: string, title: string): void {
  const win = window.open('', '_blank');
  if (win?.document) {
    win.document.write(html);
    win.document.close();
    return;
  }

  let frame = document.getElementById('schoolsoftware-print-frame') as HTMLIFrameElement | null;
  if (!frame) {
    frame = document.createElement('iframe');
    frame.id = 'schoolsoftware-print-frame';
    frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:1px;height:1px;border:0;';
    document.body.appendChild(frame);
  }
  frame.title = title;
  const doc = frame.contentWindow?.document;
  if (!doc) return;
  doc.open();
  doc.write(html);
  doc.close();
}
