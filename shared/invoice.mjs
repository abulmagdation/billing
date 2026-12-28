// Calendar dates must stay on the selected day even west of UTC.
export function dateValue(value) {
  if (typeof value !== "string" || !value.trim()) return NaN;
  const day = value.match(/^(\d{4}-\d{2}-\d{2})(?:T|$)/)?.[1];
  if (day) {
    const time = Date.parse(day);
    if (
      !Number.isFinite(time) ||
      new Date(time).toISOString().slice(0, 10) !== day
    )
      return NaN;
    if (value === day) return time;
  }
  return Date.parse(value);
}

export function chronological(items) {
  const key = (item) => {
    const time = dateValue(item.date);
    return Number.isFinite(time) ? time : Infinity;
  };
  return [...items].sort((a, b) => key(a) - key(b));
}

// Keep first occurrence order, fold aliases and never deduplicate billed rows.
export function invoiceSections(invoice, defaultTitle = "") {
  const byId = new Map();
  const byTitle = new Map();
  const groups = [];
  function group(id, title) {
    const label = title?.trim().replace(/\s+/g, " ") || defaultTitle;
    const key = label.normalize("NFC").toLowerCase();
    if (key && byTitle.has(key)) return byTitle.get(key);
    const section = { id, title: label, services: [] };
    groups.push(section);
    if (key) byTitle.set(key, section);
    return section;
  }
  for (const entry of invoice.sections || []) {
    if (entry?.id == null || byId.has(entry.id)) continue;
    byId.set(entry.id, group(entry.id, entry.title));
  }
  let fallbackId = byId.size ? "legacy" : "general";
  while (byId.has(fallbackId)) fallbackId += "-";
  let fallback = byId.size ? null : group(fallbackId, defaultTitle);
  for (const item of invoice.services || []) {
    const section =
      byId.get(item.sectionId) ??
      (fallback ??= group(fallbackId, defaultTitle));
    section.services.push({ ...item, sectionId: section.id });
  }
  for (const section of groups)
    section.services = chronological(section.services);
  return groups;
}

export function cents(value) {
  return Math.round(Number(value) * 100);
}

export function serviceTotal(item) {
  const amount =
    item.total ?? (cents(item.price) * Number(item.quantity ?? 1)) / 100;
  return Number.isFinite(Number(amount)) ? cents(amount) / 100 : 0;
}

export function subtotal(items) {
  return items.reduce((sum, item) => sum + cents(serviceTotal(item)), 0) / 100;
}

export function displayDate(value, lang, compact = false) {
  const time = dateValue(value);
  if (!Number.isFinite(time)) return "—";
  return new Intl.DateTimeFormat(
    compact ? "en-GB" : lang === "ar" ? "ar-EG" : "en-GB",
    {
      day: "2-digit",
      month: compact ? "2-digit" : "short",
      year: "numeric",
      timeZone: "UTC",
    },
  ).format(time);
}
