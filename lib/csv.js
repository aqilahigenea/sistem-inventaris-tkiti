// Pembuat CSV: BOM UTF-8 agar Excel membaca benar, pemisah titik-koma (default Excel Indonesia),
// dan penangkal "CSV injection" (sel yang diawali = + - @ diberi tanda petik).
const SEP = ';';
const cell = (v) => {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

exports.sendCsv = (res, filename, headers, rows) => {
  const lines = [headers, ...rows].map((r) => r.map(cell).join(SEP));
  res.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${filename}"`,
  });
  res.send('\ufeff' + 'sep=' + SEP + '\r\n' + lines.join('\r\n'));
};
