// データを直すページ。入力はすべて端末の中だけで行い、CSVファイルとして保存します。
import config from "../config.js";
import { loadCSV, toCSV } from "./csv.js";
import { CERTAINTY, checkAll, checkHazard, checkHelp, HELP_KINDS, KINDS, WHEN } from "./check.js";

const $ = (s) => document.querySelector(s);
const FILES = {
  hazards: { check: checkHazard, prefix: "K-", many: { 種類: KINDS, とくに注意: WHEN }, one: { 位置の確かさ: CERTAINTY, 承認: ["未承認", "承認済み"] }, long: ["こども向け", "気をつけること", "家で話すこと"],
    hint: { id: "ほかと重ならない番号", こども向け: "小学生が読んでわかる言葉で、2文まで", 気をつけること: "大人向け。何が危なくて、どうするか", 家で話すこと: "親子で話すきっかけになる質問を1つ", 情報源: "「地域住民」「町役場の聞き取り」など。名前は書かない", 確認状況: "「聞き取り（現地は未確認）」「現地で確認」など", 区間: "道の区間だけ使う欄。空のままで大丈夫です" } },
  helps: { check: checkHelp, prefix: "S-", many: {}, one: { 種類: HELP_KINDS, 位置の確かさ: CERTAINTY, 承認: ["未承認", "承認済み"] }, long: ["メモ"], hint: { 災害: "避難場所のときだけ。町の一覧どおりに書く", 情報源: "「神山町」「現地で確認」など" } },
};
const state = { file: "hazards", data: {}, at: null, changed: new Set() };
let map = null, marker = null;
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); Object.entries(props).forEach(([k, v]) => (k.startsWith("on") ? e.addEventListener(k.slice(2), v) : v === true ? e.setAttribute(k, "") : v !== false && v != null && e.setAttribute(k, v))); e.append(...kids.filter((k) => k != null)); return e; };
const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const cur = () => state.data[state.file];

const renderRows = () => {
  const bad = new Map(checkAll(cur().records, FILES[state.file].check).map((p) => [p.line - 2, p]));
  $("#rows").replaceChildren(...cur().records.map((r, i) => el("li", {}, el("button", { type: "button", class: "row", "aria-current": state.at === i ? "true" : null, onclick: () => open(i) },
    el("span", { class: "row-text" }, el("strong", {}, r["名称"] || "（名前がありません）"), el("span", {}, `${r.id}　${r["地区"]}　${r["種類"]}　${r["承認"]}`), bad.has(i) ? el("em", { class: "pending" }, `直すところ ${bad.get(i).messages.length}件`) : null)))));
  const n = bad.size, changed = state.changed.has(state.file);
  $("#save").disabled = !changed || n > 0;
  $("#save").textContent = `${state.file}.csv を保存する`;
  $("#status").textContent = n ? `直すところが${n}件あります。赤い字の場所を開いてください。` : changed ? "変更があります。保存したファイルを、手順書のとおりGitHubに上げると地図に反映されます。" : "変更はまだありません。";
};
const touch = (key, value) => { const r = cur().records[state.at]; r[key] = value; if (key !== "更新日") { r["更新日"] = today(); const u = $('[name="更新日"]'); if (u) u.value = r["更新日"]; } state.changed.add(state.file); renderRows(); showProblems(); };
const showProblems = () => { const p = FILES[state.file].check(cur().records[state.at]); const box = $("#problems"); if (box) box.replaceChildren(...p.map((m) => el("li", {}, m))); };

const field = (key, r) => {
  const f = FILES[state.file], hint = f.hint[key] ? el("small", {}, f.hint[key]) : null;
  if (f.many[key]) {
    const on = new Set(r[key].split("・").filter(Boolean));
    return el("fieldset", {}, el("legend", {}, key), ...f.many[key].map((k) => { const i = el("input", { type: "checkbox", checked: on.has(k), onchange: (e) => { e.target.checked ? on.add(k) : on.delete(k); touch(key, [...on].join("・")); } }); return el("label", { class: "check" }, i, k); }), key === "種類" ? el("small", {}, "はじめに選んだものが、地図の標識になります") : null);
  }
  if (f.one[key]) return el("label", {}, el("span", {}, key), el("select", { name: key, onchange: (e) => touch(key, e.target.value) }, ...f.one[key].map((k) => el("option", { value: k, selected: r[key] === k }, k))));
  if (f.long.includes(key)) { const t = el("textarea", { name: key, rows: 3, oninput: (e) => touch(key, e.target.value.replace(/\n/g, " ")) }); t.value = r[key]; return el("label", { class: "wide" }, el("span", {}, key), t, hint); }
  return el("label", {}, el("span", {}, key), el("input", { name: key, value: r[key], oninput: (e) => { touch(key, e.target.value.trim()); if (key === "lat" || key === "lng") place(); } }), hint);
};
const open = (i) => {
  state.at = i;
  const r = cur().records[i];
  $("#guide").hidden = true; $("#form").hidden = false; $("#pick").hidden = false;
  $("#form").replaceChildren(el("p", { class: "wide note" }, "上の地図を押すと、lat と lng が入ります。"), el("h2", { class: "wide" }, r["名称"] || "新しい場所"), el("ul", { id: "problems", class: "wide" }), ...cur().columns.map((c) => field(c, r)),
    el("button", { type: "button", class: "plain remove", onclick: () => { if (confirm(`「${r["名称"]}」を一覧から消しますか？`)) { cur().records.splice(i, 1); state.at = null; state.changed.add(state.file); $("#form").hidden = true; $("#pick").hidden = true; $("#guide").hidden = false; renderRows(); } } }, "この場所を消す"));
  renderRows(); showProblems(); openMap();
};
const place = (fly = true) => {
  const r = cur().records[state.at];
  if (!map || !marker) return;
  if (r.lat === "" || r.lng === "" || !Number.isFinite(Number(r.lat)) || !Number.isFinite(Number(r.lng))) { marker.remove(); return; }
  marker.setLngLat([Number(r.lng), Number(r.lat)]).addTo(map);
  if (fly) map.jumpTo({ center: [Number(r.lng), Number(r.lat)], zoom: Math.max(map.getZoom(), 15) });
};
const openMap = async () => {
  if (!map) {
    try {
      const m = await import("../vendor/maplibre/maplibre-gl.mjs");
      map = new m.Map({ container: "pick", center: config.center, zoom: config.zoom, maxZoom: 18, dragRotate: false, style: { version: 8, sources: { std: { type: "raster", tiles: ["https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png"], tileSize: 256, maxzoom: 18, attribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html">地理院タイル</a>' } }, layers: [{ id: "std", type: "raster", source: "std" }] } });
      map.addControl(new m.NavigationControl({ showCompass: false }));
      marker = new m.Marker({ color: "#c4161c" });
      map.on("click", (e) => {
        const r = cur().records[state.at];
        r.lat = e.lngLat.lat.toFixed(5); touch("lng", e.lngLat.lng.toFixed(5));
        if (r["位置の確かさ"] === "未確定") { touch("位置の確かさ", "おおよそ"); $('[name="位置の確かさ"]').value = "おおよそ"; }
        $('[name="lat"]').value = r.lat; $('[name="lng"]').value = r.lng; showProblems(); place(false);
      });
    } catch { $("#pick").hidden = true; return; }
  }
  map.resize(); place();
};
const show = async (file) => {
  state.file = file; state.at = null;
  document.querySelectorAll("[data-file]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.file === file)));
  if (!state.data[file]) state.data[file] = await loadCSV(`./data/${file}.csv`);
  $("#form").hidden = true; $("#pick").hidden = true; $("#guide").hidden = false;
  renderRows();
};
$("#add").addEventListener("click", () => {
  const f = FILES[state.file], used = new Set(cur().records.map((r) => r.id));
  let n = 1; while (used.has(`${f.prefix}${String(n).padStart(2, "0")}`)) n++;
  const r = Object.fromEntries(cur().columns.map((c) => [c, ""]));
  Object.assign(r, { id: `${f.prefix}${String(n).padStart(2, "0")}`, 承認: "未承認", 位置の確かさ: "未確定", 更新日: today() });
  if (state.file === "helps") r["種類"] = HELP_KINDS[0];
  cur().records.push(r); state.changed.add(state.file); open(cur().records.length - 1);
});
$("#save").addEventListener("click", () => {
  const a = el("a", { href: URL.createObjectURL(new Blob([toCSV(cur().columns, cur().records)], { type: "text/csv" })), download: `${state.file}.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  state.changed.delete(state.file); renderRows(); $("#status").textContent = `${state.file}.csv を保存しました。手順書のとおり、GitHubの data フォルダに上げてください。`;
});
document.querySelectorAll("[data-file]").forEach((b) => b.addEventListener("click", () => show(b.dataset.file)));
addEventListener("beforeunload", (e) => { if (state.changed.size) e.preventDefault(); });
show("hazards");
