const uid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

function escapeCSV(value) {
  const str = String(value ?? '');
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export function transactionsToCSV(transactions) {
  const header = ['Date', 'Type', 'Category', 'Amount', 'Note'];
  const rows = transactions.map((t) => [
    t.date,
    t.type,
    t.category,
    Number(t.amount).toFixed(2),
    t.note || '',
  ]);
  return [header, ...rows].map((row) => row.map(escapeCSV).join(',')).join('\r\n');
}

function isValidISODate(date) {
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
  return Boolean(parsed && !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date);
}

function parseCSVLine(line) {
  const cells = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += char;
    }
  }
  cells.push(cell.trim());
  return cells;
}

export function parseTransactionsCSV(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { transactions: [], skipped: 0 };
  const first = parseCSVLine(lines[0]).map((h) => h.toLowerCase());
  const hasHeader = first.includes('date') && first.includes('type');
  const idx = (name, fallback) => (hasHeader ? first.indexOf(name) : fallback);
  const iDate = idx('date', 0);
  const iType = idx('type', 1);
  const iCategory = idx('category', 2);
  const iAmount = idx('amount', 3);
  const iNote = idx('note', 4);

  const transactions = [];
  let skipped = 0;
  for (const line of lines.slice(hasHeader ? 1 : 0)) {
    const cells = parseCSVLine(line);
    const date = (cells[iDate] || '').slice(0, 10);
    const type = (cells[iType] || '').toLowerCase();
    const category = cells[iCategory] || '';
    const amount = Number(String(cells[iAmount] || '').replace(/[$,\s]/g, ''));
    const note = cells[iNote] || '';
    if (!isValidISODate(date) || !['income', 'expense'].includes(type) || !category || !Number.isFinite(amount) || amount <= 0) {
      skipped += 1;
      continue;
    }
    transactions.push({
      id: uid(),
      date,
      type,
      category,
      amount: Math.round(amount * 100) / 100,
      note,
      createdAt: new Date().toISOString(),
    });
  }
  return { transactions, skipped };
}

export function downloadFile(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
