export const baseDesign = `
@page {
  size:A4; margin:17mm 14mm 18mm;
  font:8pt Cairo,sans-serif; color:#56707e;
  @top-left {content:'RetalCare';font-weight:700;color:#007e85}
  @top-right {color:#506b79}
  @bottom-left {content:'RetalCare';font-weight:700;color:#007e85;border-top:1px solid #ccdfdf}
  @bottom-right {content:counter(page) '  /  ' counter(pages);direction:ltr;border-top:1px solid #ccdfdf}
}
@page :first {margin-top:12mm}
* { box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact }
body {
  --ink:#123648; --muted:#506b79; --accent:#007b80; --edge:#d6e6e9;
  margin:0; background:white; color:var(--ink); font:13px/1.6 Cairo,sans-serif;
  font-variant-numeric:tabular-nums; overflow-wrap:anywhere;
}
h1,h2,h3 { margin:0 }
.header,.patient-box,.section-heading,.bottom-section,.totals-box>div {
  display:flex;align-items:center;justify-content:space-between;break-inside:avoid
}
.header {
  gap:24px; padding-bottom:16px; border-bottom:3px solid #079ea4;
  border-image:linear-gradient(90deg,#153e53 0 28%,#079ea4 28% 100%) 1;
}
.brand-logo { width:135px;height:auto;display:block }
.header-text { text-align:end; min-width:0; color:var(--accent);font-weight:700 }
h1 { font-size:26px;color:var(--ink);line-height:1.55 }
.reference { font-size:16px;letter-spacing:.8px;color:#1E3A8A }
.patient-box {
  margin-top:17px; padding:13px 0; background:#f1f7f8;
  border:1px solid var(--edge);border-radius:9px;
}
.patient-box>div { padding:0 20px;flex:1;min-width:0 }
.patient-box>div+div { border-inline-start:1px solid #c8dcdf }
.patient-box .client { flex:2 }
.patient-box span { display:block;color:var(--muted);font-size:11.5px;margin-bottom:4px }
.patient-box strong { font-size:14px }
.patient-box .client strong { font-size:16px }
.patient-box .status { display:inline-block; border-radius:5px; padding:1px 10px;background:#ffedcf;color:#89500c;font-size:13px }
.patient-box .settled { background:#d7f3e9;color:#09654b }
.invoice-section { margin-top:22px }
.section-heading { gap:10px;margin-bottom:9px;break-after:avoid }
.section-label { flex:1;font-size:17px }
.section-number {
  display:inline-block;text-align:center;background:#def3f2;color:#00676c;
  border-radius:6px;font-size:13px;font-weight:700;min-width:32px;padding:4px 6px;
}
.subtotal { font-size:11px;color:var(--muted);max-width:50% }
.subtotal strong { font-size:14px;color:var(--accent);margin-inline-start:7px }
small { font-size:11px;font-weight:400 }
table { width:100%;table-layout:fixed;border-spacing:0;border-collapse:separate }
thead { display:table-header-group;break-inside:avoid;break-after:avoid }
tr { break-inside:avoid }
th,td { text-align:center;padding:8px 7px }
th { background:#164354;color:white;font-size:12px }
th:first-child {border-start-start-radius:6px}
th:last-child {border-start-end-radius:6px;background:#086e75}
td { border-bottom:1px solid var(--edge);font-size:12.5px;line-height:1.55 }
table:has(tbody tr:nth-child(15)) td { padding-block:5px }
td:first-child,.date { color:var(--muted);font-size:11.5px }
th:nth-child(3),td:nth-child(3) { text-align:start }
td:last-child { font-weight:700;color:#006970;background:#f0f9f9 }
tbody tr:nth-child(even) td { background:#f5f8fa }
tbody tr:nth-child(even) td:last-child { background:#e6f4f4 }
.invoice-notes,.report-content { white-space:pre-wrap;orphans:3;widows:3 }
.invoice-notes { margin-top:20px; border-inline-start:3px solid #079ea4;padding:9px 14px;background:#f5f9fa;color:var(--muted);font-size:12px }
.invoice-notes h3 { font-size:13px;color:var(--ink);break-after:avoid;margin-bottom:2px }
.bottom-section { margin-top:22px;padding-top:16px;border-top:1px solid var(--edge);gap:24px }
.totals-box { width:53%;border-radius:9px; border:1px solid var(--edge);padding-top:5px }
.totals-box>div { gap:12px;padding:5px 16px;color:var(--muted) }
.totals-box strong { font-size:15px;color:var(--ink) }
.totals-box .balance { color:white;background:#086e75;font-weight:700;padding:10px 16px;border-radius:0 0 8px 8px;margin-top:6px;font-size:14px }
.balance strong { font-size:19px;color:inherit }
.stamp-container { width:40%;text-align:center }
.signature-title { color:var(--muted);font-size:12px;margin-bottom:8px }
.stamp-viewport { width:210px;max-width:100%;aspect-ratio:1056/380;overflow:hidden;position:relative;margin:auto;direction:ltr }
.stamp-viewport img { position:absolute;width:145.4545%;height:auto;left:-22.727%;top:-71.05% }
.report-content { font-size:15px;line-height:2.1;margin-top:22px;min-height:320px }
`;
