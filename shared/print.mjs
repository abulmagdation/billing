import {
  displayDate,
  invoiceSections,
  serviceTotal,
  subtotal,
  cents,
} from "./invoice.mjs";

export function createPrintTemplates({
  translations,
  logo,
  seal,
  printDesign,
}) {
  const escape = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const amount = new Intl.NumberFormat("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const money = (value) =>
    `<bdi dir="ltr">${amount.format(Number(value) || 0)}</bdi>`;
  const currency = (value, t) =>
    `${money(value)} <small>${escape(t.currency)}</small>`;
  const stamp = (t) => `<div class="stamp-container">
  <div class="signature-title">${escape(t.pdfApprovedStamp)}</div>
  <div class="stamp-viewport"><img src="${seal}" alt="RetalCare stamp"></div>
</div>`;

  function template({
    title,
    id,
    name,
    type,
    lang,
    date,
    status = "",
    content,
  }) {
    const t = translations[lang];
    const dir = lang === "ar" ? "rtl" : "ltr";
    const ref = id ? `#${id}` : "";
    const heading = [title, ref].filter(Boolean).join(" ");
    // Margin boxes use a CSS string, independent of HTML escaping.
    const running = JSON.stringify(
      [
        String(name || "").slice(0, 50),
        title,
        ref ? "\u2066" + ref.slice(0, 26) + "\u2069" : "",
      ]
        .filter(Boolean)
        .join("  |  ")
        .replace(/[\r\n\f]/g, " "),
    ).replace(/</g, "\\3c ");
    return `<!DOCTYPE html><html lang="${lang}" dir="${dir}">
  <head><meta charset="utf-8"><title>${escape(heading)}</title>
    <style>${printDesign}
      @page { @top-right { content:${running}; direction:${dir} } }
      @page :first { @top-left { content:none } @top-right { content:none } }
    </style>
  </head>
  <body>
    <header class="header">
      <img class="brand-logo" src="${logo}" alt="RetalCare">
      <div class="header-text">
        <h1>${escape(title)}</h1>
        ${ref ? `<bdi class="reference" dir="ltr">${escape(ref)}</bdi>` : `<span>${escape(t.pdfCompanySubtitle)}</span>`}
      </div>
    </header>
    <div class="patient-box">
      <div class="client"><span>${escape(type === "entity" ? t.pdfEntityInfo : t.pdfPatientInfo)}</span><strong><bdi>${escape(name || "—")}</bdi></strong></div>
      <div><span>${escape(status ? t.pdfInvoiceDate : t.reportDateLabel)}</span><strong>${escape(displayDate(date, lang))}</strong></div>
      ${status}
    </div>
    ${content}
  </body></html>`;
  }

  function sectionTable(section, index, t, lang) {
    const columns = [
      t.pdfColIndex,
      t.serviceDateLabel,
      t.pdfColServiceName,
      t.pdfColQuantity,
      t.pdfColPrice,
      t.pdfColTotal,
    ];
    const rows = section.services
      .map(
        (item, i) => `<tr>
    <td>${i + 1}</td>
    <td class="date" dir="ltr">${displayDate(item.date, lang, true)}</td>
    <td><bdi>${escape(item.name || item.serviceName || "—")}</bdi></td>
    <td>${escape(item.quantity ?? 1)}</td>
    <td>${money(item.price)}</td>
    <td>${money(serviceTotal(item))}</td>
  </tr>`,
      )
      .join("");
    // Only column labels belong to the repeating table header.
    return `<section class="invoice-section">
    <div class="section-heading">
      <span class="section-number">${String(index + 1).padStart(2, "0")}</span>
      <h2 class="section-label"><bdi>${escape(section.title)}</bdi></h2>
      <div class="subtotal">${escape(t.pdfSubtotal)} <strong>${currency(subtotal(section.services), t)}</strong></div>
    </div>
    <table>
      <colgroup><col style="width:6%"><col style="width:17%"><col style="width:35%"><col style="width:10%"><col style="width:15%"><col style="width:17%"></colgroup>
      <thead><tr>${columns.map((label) => `<th scope="col">${escape(label)}</th>`).join("")}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </section>`;
  }

  function invoiceHTML(invoice, name, type, lang) {
    const t = translations[lang];
    const total = invoice.total ?? subtotal(invoice.services || []);
    const paid = invoice.paid ?? 0;
    const remaining = invoice.remaining ?? (cents(total) - cents(paid)) / 100;
    const settled = Number(remaining) <= 0;
    const state = settled
      ? t.pdfPaid
      : Number(paid) > 0
        ? t.pdfPartial
        : t.pdfUnpaid;
    const tables = invoiceSections(invoice, t.pdfGeneral)
      .filter((section) => section.services.length)
      .map((section, i) => sectionTable(section, i, t, lang))
      .join("");
    const notes = invoice.notes
      ? `<aside class="invoice-notes"><h3>${escape(t.pdfNotesTitle)}</h3><div>${escape(invoice.notes)}</div></aside>`
      : "";
    const summary = `<div class="bottom-section">${stamp(t)}
    <div class="totals-box">
      <div><span>${escape(t.pdfTotalServices)}</span><strong>${currency(total, t)}</strong></div>
      <div><span>${escape(t.pdfTotalPaid)}</span><strong>${currency(paid, t)}</strong></div>
      <div class="balance"><span>${escape(t.pdfRemainingDue)}</span><strong>${currency(remaining, t)}</strong></div>
    </div>
  </div>`;
    return template({
      title: t.pdfDocTitle,
      id: invoice.invoiceId,
      date: invoice.date,
      name,
      type,
      lang,
      status: `<div><span>${escape(t.pdfStatus)}</span><strong class="status ${settled ? "settled" : ""}">${escape(state)}</strong></div>`,
      content: tables + notes + summary,
    });
  }

  function reportHTML(report, name, lang) {
    const t = translations[lang];
    return template({
      title: t.reportPdfTitle,
      date: report.date,
      name,
      type: "patient",
      lang,
      content: `<div class="report-content">${escape(report.content)}</div><div class="bottom-section">${stamp(t)}</div>`,
    });
  }

  return { invoiceHTML, reportHTML };
}
