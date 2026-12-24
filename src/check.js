// データの点検ルール。編集ページ（edit.html）と公開前の自動点検（tools/check.mjs）で共用します。
export const KINDS = ["くるま", "みとおし", "せまい", "くらい", "こおる", "どうぶつ"];
export const WHEN = ["夜", "冬", "春", "登下校"];
export const CERTAINTY = ["地点", "おおよそ", "未確定"];
export const HELP_KINDS = ["たよれる場所", "公衆電話", "AED", "避難場所"];
const AREA = { south: 33.88, north: 34.08, west: 134.18, east: 134.47 };

const inArea = (lat, lng) => lat >= AREA.south && lat <= AREA.north && lng >= AREA.west && lng <= AREA.east;
const PERSONAL = [
  [/0[789]0-?\d{4}-?\d{4}/, "携帯電話の番号らしきものがあります"],
  [/[\w.+-]+@[\w-]+\.[\w.]+/, "メールアドレスらしきものがあります"],
  [/(さん|様)(宅|の家|方)/, "個人の家を示す表現があります"],
];

const checkPlace = (r, out) => {
  const hasPos = r.lat !== "" || r.lng !== "";
  const lat = Number(r.lat), lng = Number(r.lng);
  if (hasPos && !(r.lat !== "" && r.lng !== "" && Number.isFinite(lat) && Number.isFinite(lng))) out.push("lat と lng は、両方とも数字で入れてください");
  else if (hasPos && !inArea(lat, lng)) out.push("位置が神山町の外です（lat と lng が逆になっていないか確認）");
  if (!CERTAINTY.includes(r["位置の確かさ"])) out.push(`位置の確かさは「${CERTAINTY.join("・")}」のどれかにしてください`);
  else if (!hasPos && r["位置の確かさ"] !== "未確定") out.push("位置がないときは、位置の確かさを「未確定」にしてください");
  else if (hasPos && r["位置の確かさ"] === "未確定") out.push("位置があるときは、位置の確かさを「地点」か「おおよそ」にしてください");
  if (r["参考URL"] && !/^https?:\/\//.test(r["参考URL"])) out.push("参考URLは https:// から始めてください");
  if (!["未承認", "承認済み"].includes(r["承認"])) out.push("承認は「未承認」か「承認済み」にしてください");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r["更新日"] ?? "")) out.push("更新日は 2026-12-24 の形で入れてください");
  const all = Object.entries(r).filter(([k]) => k !== "参考URL").map(([, v]) => v).join(" ");
  for (const [re, msg] of PERSONAL) if (re.test(all)) out.push(msg);
};

const need = (r, keys, out) => keys.forEach((k) => { if (!r[k]) out.push(`「${k}」が空です`); });

export const checkHazard = (r) => {
  const out = [];
  need(r, ["id", "名称", "地区", "種類", "こども向け", "気をつけること", "情報源", "確認状況"], out);
  (r["種類"] || "").split("・").filter(Boolean).forEach((k) => { if (!KINDS.includes(k)) out.push(`種類「${k}」は使えません（${KINDS.join("・")}）`); });
  (r["とくに注意"] || "").split("・").filter(Boolean).forEach((k) => { if (!WHEN.includes(k)) out.push(`とくに注意「${k}」は使えません（${WHEN.join("・")}）`); });
  (r["区間"] || "").split(";").filter(Boolean).forEach((p) => {
    const [a, b] = p.trim().split(/\s+/).map(Number);
    if (!inArea(a, b)) out.push("区間の中に、神山町の外の点があります");
  });
  checkPlace(r, out);
  return out;
};
export const checkHelp = (r) => {
  const out = [];
  need(r, ["id", "名称", "種類", "地区", "情報源"], out);
  if (!HELP_KINDS.includes(r["種類"])) out.push(`種類は「${HELP_KINDS.join("・")}」のどれかにしてください`);
  checkPlace(r, out);
  return out;
};
export const checkAll = (records, check) => {
  const seen = new Set(), problems = [];
  records.forEach((r, i) => {
    const out = check(r);
    if (seen.has(r.id)) out.push(`id「${r.id}」が重なっています`);
    seen.add(r.id);
    if (out.length) problems.push({ line: i + 2, id: r.id, name: r["名称"], messages: out });
  });
  return problems;
};
