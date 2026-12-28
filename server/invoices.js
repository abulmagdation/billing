const { cents, chronological, dateValue, invoiceSections, subtotal } = require('../shared/invoice.mjs');

function validDate(value) {
  return (
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(T.+)?$/.test(value) && Number.isFinite(dateValue(value))
  );
}

function decimal(value) {
  if (typeof value === 'number') return value;
  return typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : NaN;
}

function validAmount(value) {
  return value >= 0 && Number.isSafeInteger(cents(value)) && cents(value) / 100 === value;
}

// Recompute all derived values. Clients may send historical or stale totals.
function prepareInvoice(input) {
  if (!validDate(input.date) || !Array.isArray(input.services) || !input.services.length)
    throw new TypeError('Invalid invoice date or missing items / تحقق من التاريخ والبنود');
  const ids = new Set();
  if (input.sections !== undefined) {
    if (!Array.isArray(input.sections) || !input.sections.length)
      throw new TypeError('Invalid sections / أقسام غير صحيحة');
    for (const section of input.sections) {
      if (
        typeof section?.id !== 'string' ||
        !section.id.trim() ||
        ids.has(section.id) ||
        typeof section.title !== 'string' ||
        !section.title.trim()
      )
        throw new TypeError('Invalid section / قسم غير صحيح');
      ids.add(section.id);
    }
  }
  const used = new Set();
  let services = input.services.map((item) => {
    const price = decimal(item?.price);
    const quantity = decimal(item?.quantity);
    if (
      typeof item?.name !== 'string' ||
      !item.name.trim() ||
      !validDate(item.date) ||
      !validAmount(price) ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      !Number.isSafeInteger(cents(price) * quantity) ||
      (ids.size && !ids.has(item.sectionId))
    )
      throw new TypeError(
        'Invalid service, price, quantity, date or section / راجع بيانات الخدمة وتاريخها وقسمها',
      );
    used.add(item.sectionId);
    return { ...item, name: item.name.trim(), price, quantity, total: (cents(price) * quantity) / 100 };
  });
  let sections;
  if (ids.size) {
    if (used.size !== ids.size) throw new TypeError('Empty section / قسم بدون بنود');
    const groups = invoiceSections({ sections: input.sections, services });
    sections = groups.map(({ id, title }) => ({ id, title }));
    services = groups.flatMap((group) => group.services);
  } else {
    services = chronological(services);
  }
  const total = subtotal(services);
  const paid = decimal(input.paid ?? 0);
  if (!validAmount(total) || !validAmount(paid) || paid > total)
    throw new TypeError('Invalid payment / المبلغ المسدد غير صحيح');
  return {
    patientId: input.patientId,
    date: input.date,
    sections,
    services,
    total,
    paid,
    remaining: (cents(total) - cents(paid)) / 100,
    notes: typeof input.notes === 'string' ? input.notes : '',
  };
}

module.exports = { prepareInvoice, validDate };
