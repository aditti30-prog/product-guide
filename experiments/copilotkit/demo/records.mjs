// Synthetic shared records only. The real host must fetch authorized data server-side.
export const records = Object.freeze({
  '42': Object.freeze({ invoice: 'INV-001', customer: 'Example Co.', status: 'Overdue' }),
  '43': Object.freeze({ invoice: 'INV-002', customer: 'Sample Ltd.', status: 'Paid' }),
});
export function recordForPath(path) {
  const id = /^\/invoices\/(42|43)\/edit$/.exec(path ?? '')?.[1];
  return id ? { id, ...records[id] } : null;
}
