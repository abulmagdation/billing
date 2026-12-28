import { translations } from "../i18n/translations";
import logo from "./assets/logo.png";
import seal from "./assets/stamp.png";
import { printDesign } from "./print-design";
import { createPrintTemplates } from "../../../shared/print.mjs";

export const { invoiceHTML, reportHTML } = createPrintTemplates({
  translations,
  logo,
  seal,
  printDesign,
});

function print(html) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.title = "Print preview";
    frame.style.cssText =
      "position:fixed;left:-220mm;top:0;width:210mm;height:297mm;border:0;";
    frame.onload = async () => {
      try {
        const win = frame.contentWindow;
        await Promise.all([...win.document.images].map((img) => img.decode()));
        await win.document.fonts.ready;
        win.addEventListener(
          "afterprint",
          () => setTimeout(() => frame.remove(), 500),
          { once: true },
        );
        win.focus();
        win.print();
        resolve();
      } catch (error) {
        frame.remove();
        reject(error);
      }
    };
    frame.srcdoc = html;
    document.body.append(frame);
  });
}

export const printInvoice = (invoice, name, type, lang) =>
  print(invoiceHTML(invoice, name, type, lang));
export const printReport = (report, name, lang) =>
  print(reportHTML(report, name, lang));
