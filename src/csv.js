// CSV を読み書きする小さな部品。引用符・改行・BOM に対応。
export const parseCSV = (text) => {
  const rows = [];
  let row = [], cell = "", quoted = false;
  const s = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((c) => c.trim() !== ""));
  if (!head) return { columns: [], records: [] };
  const columns = head.map((h) => h.trim());
  return {
    columns,
    records: body.map((r) => Object.fromEntries(columns.map((c, i) => [c, (r[i] ?? "").trim()]))),
  };
};

const esc = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const toCSV = (columns, records) =>
  "\uFEFF" + [columns, ...records.map((r) => columns.map((c) => r[c] ?? ""))].map((r) => r.map(esc).join(",")).join("\r\n") + "\r\n";

export const loadCSV = async (url) => {
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${url} を読み込めませんでした（${res.status}）`);
  return parseCSV(await res.text());
};
