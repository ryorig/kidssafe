import config from "../config.js";
import { loadCSV } from "./csv.js";
import { ICONS } from "./icons.js";
import { conditionsAt, LABELS } from "./when.js";
import { signElement } from "./sign.js";
import { ADVICE, STEPS } from "./steps.js";
import qrcode from "../vendor/qrcode.mjs";

const $ = (s) => document.querySelector(s);
const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "icon") el.innerHTML = ICONS[v];
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return el;
};
const put = (el, ...kids) => el.replaceChildren(...kids.flat().filter(Boolean));
const icon = (name, cls = "ico") => { const e = h("span", { class: cls }); e.innerHTML = ICONS[name]; return e; };
const link = (href, text) => h("a", { href, target: "_blank", rel: "noopener" }, text);

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* 保存できない端末ではそのまま使う */ } },
};

const state = { view: "map", mode: "child", on: new Set(), only: null, items: [], layers: [], me: null, selected: null, now: [], back: null };
let map = null;
const desktop = matchMedia("(min-width: 900px)");

/* ---------- データ ---------- */
const point = (r) => (r.lat !== "" && r.lng !== "" && r.lat !== undefined ? [Number(r.lng), Number(r.lat)] : null);
const hazard = (r) => ({
  id: r.id, name: r["名称"], area: r["地区"], kinds: r["種類"].split("・"), when: r["とくに注意"].split("・").filter(Boolean),
  child: r["こども向け"], adult: r["気をつけること"], talk: r["家で話すこと"], pos: point(r),
  path: r["区間"] ? r["区間"].split(";").map((p) => p.trim().split(/\s+/).map(Number).reverse()) : null,
  certainty: r["位置の確かさ"], source: r["情報源"], checked: r["確認状況"], url: r["参考URL"], updated: r["更新日"], shape: "warn",
});
const help = (r) => ({
  id: r.id, name: r["名称"], area: r["地区"], kinds: [r["種類"]], when: [], address: r["住所"], hours: r["使える時間"], note: r["メモ"], disaster: r["災害"],
  pos: point(r), certainty: r["位置の確かさ"], source: r["情報源"], url: r["参考URL"], updated: r["更新日"], shape: r["種類"] === "避難場所" ? "exit" : "guide",
});
const meters = (a, b) => {
  const k = Math.cos((a[1] * Math.PI) / 180);
  return Math.hypot((a[0] - b[0]) * 111320 * k, (a[1] - b[1]) * 110940);
};
const far = (m) => (m >= 9950 ? `約${Math.round(m / 1000).toLocaleString("ja-JP")}km` : m < 950 ? `約${Math.max(10, Math.round(m / 10) * 10)}m` : `約${(m / 1000).toFixed(1)}km`);
const layerOf = (kind) => state.layers.find((l) => l["名称"] === kind);
const hazards = () => state.items.filter((i) => i.shape === "warn");
const visible = (i) => (state.only ? i.kinds.includes(state.only) : i.kinds.some((k) => state.on.has(k)));

/* ---------- 画面の切り替え ---------- */
const setView = (view) => {
  state.view = view;
  document.body.dataset.view = view;
  document.querySelectorAll("[data-tab]").forEach((b) => (b.dataset.tab === view ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
  if (view === "sos") renderSos();
  if (view === "list") $("#listview").scrollTop = state.back ?? 0;
  if (view !== "map") state.back = null;
  if (view === "map") map?.resize();
};
const setMode = (mode) => {
  state.mode = mode;
  document.body.dataset.mode = mode;
  store.set("kidssafe-mode", mode);
  document.querySelectorAll("[data-mode-button]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.modeButton === mode)));
  renderSigns(); renderNow(); renderList(); renderSos();
  $("[data-tab=sos] b").textContent = mode === "adult" ? "助けるとき" : "こまったとき";
  $("#sosview").setAttribute("aria-label", mode === "adult" ? "助けるとき" : "こまったとき");
  if (state.selected) renderCard(state.selected);
};
let toastTimer;
const toast = (text, ms = 4500) => { const t = $("#toast"); t.textContent = text; t.classList.add("is-on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("is-on"), ms); };

/* ---------- 記号の一覧（押すと、その記号だけを出す。もう一度押すと元にもどる） ---------- */
const signFor = (kind, size) => {
  const l = layerOf(kind);
  const shape = l["区分"] === "きけん" ? "warn" : kind === "避難場所" ? "exit" : "guide";
  return signElement({ shape, icon: l.icon }, { size });
};
const renderSigns = () => {
  const box = $("#signs"), x = box.scrollLeft;
  const make = (l) => h("button", {
    type: "button", class: "signkey", "aria-pressed": String(state.only === l["名称"]), onclick: () => showOnly(state.only === l["名称"] ? null : l["名称"]),
  }, signFor(l["名称"]), h("span", {}, kindName(l["名称"])));
  box.replaceChildren(...state.layers.map(make));
  box.classList.toggle("is-only", !!state.only);
  box.scrollLeft = x;
  const on = box.querySelector("[aria-pressed=true]"); // 選んだ記号が画面の外なら、見える所まで動かす
  if (on && (on.offsetLeft < box.scrollLeft || on.offsetLeft + on.offsetWidth > box.scrollLeft + box.clientWidth)) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
  const bar = $("#only");
  bar.hidden = !state.only;
  bar.replaceChildren(...(state.only ? onlyNote() : []));
};
const kindName = (kind) => (state.mode === "adult" ? layerOf(kind)["おとな向け名称"] : kind);
const onlyNote = () => {
  const list = state.items.filter(visible), off = list.filter((i) => !i.pos).length;
  return [h("span", {}, h("b", {}, `「${kindName(state.only)}」だけ`), `　地図に${list.length - off}か所${off ? `、リストに${list.length}か所` : ""}`), h("button", { type: "button", onclick: () => showOnly(null) }, "もとにもどす")];
};
const showOnly = (kind) => {
  state.only = kind;
  if (state.selected) closeCard();
  refresh();
  if (kind && map?.showItems() && track.mode === "follow") setTrack("show");
};
const renderNow = () => {
  const el = $("#now");
  const hits = hazards().filter((i) => i.now);
  if (!state.now.length || !hits.length) { el.hidden = true; return; }
  const words = state.now.filter((c) => hits.some((i) => i.when.includes(c))).map((c) => LABELS[c]).join("と");
  el.hidden = false;
  el.replaceChildren(h("strong", {}, `いまは${words}`), h("span", {}, `とくに気をつける場所が${hits.length}か所`));
};

/* ---------- 場所の説明 ---------- */
const fact = (k, v) => (v ? [h("dt", {}, k), h("dd", {}, v)] : []);
const mainIcon = (i) => layerOf(i.kinds[0]).icon;
const details = (i) => {
  if (i.shape !== "warn") {
    return [
      h("p", { class: "say" }, i.kinds[0] === "公衆電話" ? "スマホがなくても、電話をかけられる場所です。110番と119番は、お金がいりません。" : i.kinds[0] === "AED" ? "人がたおれていたら、大人をよんで、AEDを持ってきてもらおう。" : i.kinds[0] === "避難場所" ? "災害のとき、町が開くにげる場所です。" : "こまったときに、大人がいる場所です。"),
      h("dl", {}, fact("使える時間", i.hours), fact("住所", i.address), fact("対象の災害", i.disaster), fact("メモ", i.note), fact("情報源", i.source), fact("更新日", i.updated)),
      i.pos ? null : h("p", { class: "note" }, "正確な場所を確認中のため、地図には出していません。"),
      i.kinds[0] === "公衆電話" ? h("p", { class: "note" }, "公衆電話は、なくなることがあります。家の人と一度見に行って、確かめておこう。") : null,
      i.url ? h("p", {}, link(i.url, "もとの資料を見る")) : null,
      i.kinds[0] === "公衆電話" ? h("p", {}, link(config.publicPhoneSearch, "ほかの公衆電話をさがす（NTT西日本）")) : null,
    ];
  }
  const adult = state.mode === "adult";
  return [
    h("p", { class: "say" }, adult ? i.adult : i.child),
    i.talk ? h("div", { class: "talk" }, h("strong", {}, adult ? "お子さんに聞いてみる" : "家の人と話そう"), h("p", {}, i.talk)) : null,
    i.certainty !== "地点" ? h("p", { class: "note" }, i.certainty === "おおよそ" ? "地図の場所は、おおよその位置です。" : "正確な場所を確認中のため、地図には出していません。") : null,
    adult ? h("dl", {}, fact("種類", i.kinds.map((k) => layerOf(k)["おとな向け名称"]).join("、")), fact("とくに注意", i.when.map((c) => LABELS[c]).join("、")), fact("情報源", i.source), fact("確認状況", i.checked), fact("更新日", i.updated), fact("管理番号", i.id)) : null,
    adult && i.url ? h("p", {}, link(i.url, "関係する公的資料を見る")) : null,
  ];
};
const cardShell = (...kids) => {
  const c = $("#card");
  c.replaceChildren(h("button", { type: "button", class: "card-close", "aria-label": "閉じる", icon: "close", onclick: closeCard }), ...kids.filter(Boolean));
  c.hidden = false; c.scrollTop = 0;
  document.body.classList.add("has-card");
};
const renderCard = (i) => cardShell(
  state.back !== null ? h("button", { type: "button", class: "toback", onclick: () => { const y = state.back; closeCard(); state.back = y; setView("list"); } }, icon("back"), "リストにもどる") : null,
  h("header", { class: "card-head" }, h("div", { class: "card-signs" }, i.kinds.map((k) => signFor(k, "big"))), h("div", {}, h("h2", {}, i.name), h("p", {}, i.area + (state.me && i.pos ? `　いまいる場所から${far(meters(state.me, i.pos))}` : "")))),
  ...details(i),
);
const closeCard = () => {
  $("#card").hidden = true; document.body.classList.remove("has-card");
  state.selected = null; state.back = null; map?.select(null);
  history.replaceState(null, "", location.pathname + location.search);
};
const select = (i, opt) => {
  state.selected = i;
  if (!visible(i)) { state.only = null; if (!visible(i)) state.only = i.kinds[0]; refresh(); }
  if (state.view !== "map" && !desktop.matches) setView("map");
  renderCard(i);
  if (track.mode === "follow" && state.me) setTrack("show"); // 選んだ場所を見ている間は、追いかけない
  map?.select(i.id, opt);
  history.replaceState(null, "", `#${i.id}`);
};

/* ---------- リスト ---------- */
// 記号と名前だけを出す。説明は、押したときに地図の上に出る。hours は「こまったとき」で使える時間を添えるとき
const row = (i, { hours = false } = {}) => h("li", {}, h("button", { type: "button", class: "row", onclick: () => { const y = state.view === "list" && !desktop.matches ? $("#listview").scrollTop : null; select(i); state.back = y; if (y !== null) renderCard(i); } },
  signFor(i.kinds[0]),
  h("span", { class: "row-text" }, h("strong", {}, i.name), hours && i.hours ? h("span", {}, i.hours) : null, state.me && i.pos ? h("em", {}, far(meters(state.me, i.pos))) : null), icon("next")));
const group = (title, items) => (items.length ? h("section", { class: "group" }, h("h2", {}, title), h("ul", {}, items.map((i) => row(i)))) : null);
const renderList = () => {
  const list = state.items.filter(visible);
  const kids = [];
  const nowItems = list.filter((i) => i.now);
  if (state.me) {
    const near = list.filter((i) => i.pos).sort((a, b) => meters(state.me, a.pos) - meters(state.me, b.pos));
    kids.push(group("いまいる場所から近い順", near), group("場所を確認中", list.filter((i) => !i.pos)));
  } else {
    kids.push(group("いま、とくに気をつける場所", nowItems));
    const rest = list.filter((i) => !i.now);
    const areas = [...new Set(rest.map((i) => i.area))].sort((a, b) => AREA_ORDER.indexOf(a) - AREA_ORDER.indexOf(b));
    areas.forEach((a) => kids.push(group(a, rest.filter((i) => i.area === a))));
  }
  $("#listview").replaceChildren(
    h("div", { class: "panel-head" }, h("h2", {}, "場所のリスト"), h("button", { type: "button", class: "plain", onclick: () => (track.mode === "off" ? startTrack() : stopTrack()) }, icon("here"), track.mode === "off" ? "近い順にする" : "近い順をやめる")),
    state.only ? h("div", { class: "only" }, ...onlyNote()) : "",
    ...kids.filter(Boolean),
  );
};
const AREA_ORDER = ["神領", "広野", "阿野", "阿川", "鬼籠野", "下分", "上分"];

/* ---------- 現在地（端末の中だけで使う） ---------- */
const where = () => new Promise((ok, ng) => {
  if (!navigator.geolocation) return ng(new Error("この端末では、いまいる場所を調べられません。"));
  navigator.geolocation.getCurrentPosition(
    (p) => ok({ pos: [p.coords.longitude, p.coords.latitude], accuracy: p.coords.accuracy }),
    (e) => ng(new Error(e.code === 1 ? "位置情報がオフです。端末の設定で、位置情報を許可してください。" : "いまいる場所がわかりませんでした。空が見える所で、もう一度押してください。")),
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 },
  );
});
const inLine = /\bLine\//i.test(navigator.userAgent);
const LOCATION_ERROR = {
  1: inLine ? "LINEの中では現在地を使えないことがあります。右下や右上のメニューから、SafariやChromeで開いてください。" : "位置情報が許可されていません。ブラウザの設定で、このサイトの位置情報を「許可」にして、もう一度押してください。",
  2: "いまいる場所がわかりませんでした。端末の位置情報がオンか確かめて、もう一度押してください。",
  3: "いまいる場所を調べるのに時間がかかっています。空が見える所で、もう一度押してください。",
};
// track.mode … off：使わない / follow：地図が現在地を追いかける / show：印だけ動く
const track = { mode: "off", watch: null, inside: true, listed: null };
const insideMap = ([lng, lat]) => { const [[w, s], [e, n]] = config.bounds; return lng > w && lng < e && lat > s && lat < n; };
const setTrack = (mode) => {
  track.mode = mode;
  const b = $("#locate");
  if (b) { b.setAttribute("aria-pressed", String(mode === "follow")); b.classList.toggle("is-on", mode !== "off"); b.setAttribute("aria-label", mode === "off" ? "現在地を出す" : mode === "follow" ? "現在地を消す" : "現在地にもどる"); }
  $("#away").hidden = mode === "off" || !state.me || track.inside;
};
const onPosition = (p) => {
  const first = !state.me, before = state.me, wasInside = track.inside;
  state.me = [p.coords.longitude, p.coords.latitude];
  track.inside = insideMap(state.me);
  map?.setMe({ pos: state.me, accuracy: p.coords.accuracy, heading: p.coords.speed > 0.5 ? p.coords.heading : null, inside: track.inside });
  if (track.mode === "follow") map?.goToMe({ jump: first && !track.inside, zoomIn: first });
  setTrack(track.mode);
  if (first || (wasInside && !track.inside)) toast(!track.inside ? "現在地は神山町の外です" : p.coords.accuracy > 200 ? `現在地が${Math.round(p.coords.accuracy / 100) * 100}mくらいずれているかもしれません。空が見える所だと正確になります` : "現在地を出しました。歩くと印も動きます");
  // 30m以上動いたら、近い順を並べ直す（リストを操作しているときは待つ）
  if (first || !track.listed || (meters(track.listed, state.me) > 30 && !$("#listview").contains(document.activeElement))) { track.listed = state.me; renderList(); }
  if (state.selected && (first || meters(before, state.me) > 10)) { const c = $("#card"), y = c.scrollTop; renderCard(state.selected); c.scrollTop = y; }
};
const onPositionError = (e, retried) => {
  if (state.me && e.code !== 1) { map?.markOld(); return; } // 一度わかったあとは、最後の場所を薄く残す
  if (e.code === 3 && !retried) { startWatch(false); return; } // 正確な測位が無理なら、おおまかな測位でもう一度
  stopTrack();
  toast(LOCATION_ERROR[e.code] ?? LOCATION_ERROR[2], 9000);
};
const startWatch = (precise = true) => {
  if (track.watch !== null) navigator.geolocation.clearWatch(track.watch);
  track.watch = navigator.geolocation.watchPosition(onPosition, (e) => onPositionError(e, !precise), { enableHighAccuracy: precise, timeout: 15000, maximumAge: 5000 });
};
const startTrack = () => {
  if (!navigator.geolocation) { toast("この端末では、現在地を使えません。", 9000); return; }
  setTrack("follow");
  toast("現在地を調べています");
  startWatch();
};
const stopTrack = () => {
  if (track.watch !== null) navigator.geolocation.clearWatch(track.watch);
  track.watch = null; track.listed = null;
  const wasAway = state.me && !track.inside;
  state.me = null; track.inside = true;
  map?.setMe(null);
  if (wasAway) map?.fitAll();
  setTrack("off"); renderList();
  if (state.selected) renderCard(state.selected);
};
const locate = () => {
  if (track.mode === "off") return startTrack();
  if (track.mode === "follow") { if (!state.me) return; stopTrack(); toast("現在地を消しました"); return; }
  setTrack("follow"); map?.goToMe({ zoomIn: true });
};

/* ---------- こまったとき ---------- */
const landmark = (pos) => state.items.filter((i) => i.pos && i.kinds[0] !== "AED").map((i) => [meters(pos, i.pos), i]).sort((a, b) => a[0] - b[0])[0];
let sosPos = null, sortHelps = () => {};
const share = async (out) => {
  out.replaceChildren(h("p", {}, "いまいる場所を調べています。"));
  let got;
  try { got = await where(); } catch (err) { out.replaceChildren(h("p", { class: "warnline" }, err.message)); return; }
  const { pos, accuracy } = got;
  sosPos = pos;
  sortHelps();
  const near = landmark(pos);
  const time = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" }).format(new Date());
  const place = near && near[0] < 1500 ? `「${near[1].name}」から${far(near[0])}の所です。` : "";
  const url = `https://www.google.com/maps?q=${pos[1].toFixed(5)},${pos[0].toFixed(5)}`;
  const text = `いまここにいます（${time}）。${place}連絡をください。`;
  const send = async () => {
    try {
      if (navigator.share) await navigator.share({ text: `${text}\n${url}` });
      else { await navigator.clipboard.writeText(`${text}\n${url}`); toast("コピーしました。メッセージにはりつけて送ってください"); }
    } catch (e) { if (e.name !== "AbortError") toast("送る画面を開けませんでした。下の文を長押しでコピーしてください"); }
  };
  put(out,
    h("p", { class: "message" }, text, h("br"), url),
    accuracy > 100 ? h("p", { class: "note" }, `場所が${Math.round(accuracy)}mくらいずれているかもしれません。`) : null,
    h("button", { type: "button", class: "big-button", onclick: send }, icon("send"), "送る相手をえらぶ"),
    h("p", { class: "note" }, "まだ送られていません。相手をえらんで送ったあと、返事が来るか確かめよう。"),
  );
};
const adultSteps = () => [
  h("div", { class: "sos-lead" }, icon("stop"), h("div", {}, h("h2", {}, "子どもを助けるとき"), h("p", {}, "命があぶないと思ったら、まず電話してください。"))),
  callButtons(),
  h("section", { class: "block" }, h("h2", {}, "どうしましたか"), STEPS.map((s) => h("details", { class: "steps", name: "steps" },
    h("summary", {}, icon(s.icon), h("span", {}, s.title)),
    h("ol", {}, s.steps.map((t) => h("li", {}, t))),
    s.aed ? h("button", { type: "button", class: "plain", onclick: () => { setView("map"); showOnly("AED"); } }, icon("aed"), "AEDの場所を地図で見る") : null,
    s.note ? h("p", {}, s.note) : null,
    h("p", { class: "note" }, "もとの資料：", link(s.url, s.source))))),
  h("section", { class: "block" }, h("h2", {}, "病院に行くか迷ったら"),
    h("a", { class: "call advice", href: `tel:${encodeURIComponent(ADVICE.short)}` }, h("b", {}, ADVICE.short), h("span", {}, ADVICE.name, h("br"), ADVICE.hours)),
    h("p", { class: "note" }, `${ADVICE.who}つながらないときは `, h("a", { href: `tel:${ADVICE.tel}` }, ADVICE.tel), "。", link(ADVICE.url, "くわしく見る（徳島県）"))),
];
const callButtons = () => h("div", { class: "calls" },
  h("a", { href: "tel:110", class: "call" }, h("b", {}, "110"), h("span", {}, "けいさつ", h("br"), "こわい人・事故")),
  h("a", { href: "tel:119", class: "call" }, h("b", {}, "119"), h("span", {}, "消防・救急", h("br"), "けが・火事")));
const renderSos = () => {
  const adult = state.mode === "adult";
  const of = (kind) => state.items.filter((i) => i.kinds[0] === kind && i.pos);
  const helps = of("たよれる場所"), phones = of("公衆電話");
  const out = h("div", { class: "share-out" }), helpList = h("ul"), phoneList = h("ul");
  sortHelps = () => {
    const from = state.me ?? sosPos;
    if (from) [helps, phones].forEach((l) => l.sort((a, b) => meters(from, a.pos) - meters(from, b.pos)));
    helpList.replaceChildren(...helps.map((i) => row(i, { hours: true })));
    phoneList.replaceChildren(...phones.map((i) => row(i, { hours: true })));
  };
  sortHelps();
  put($("#sosview"),
    ...(adult ? adultSteps() : [
      h("div", { class: "sos-lead" }, icon("stop"), h("div", {}, h("h2", {}, "まず、近くの大人をよぼう"), h("p", {}, "お店や家の人でもだいじょうぶ。大きな声で「助けて」と言おう。"))),
      callButtons(),
      h("p", { class: "note" }, "「何があったか」と「どこにいるか」を伝えよう。場所は、近くの橋やお店の名前で伝わります。")]),
    config.shareLocation ? h("section", { class: "block" },
      h("h2", {}, adult ? "いまいる場所を伝える" : "家の人に、いまいる場所を送る"),
      h("p", {}, adult ? "電話で場所を聞かれたときに使えます。近くの目印と地図のリンクが出ます。" : "ボタンを押したときだけ場所を調べます。送る相手は自分でえらびます。"),
      h("button", { type: "button", class: "big-button", onclick: () => share(out) }, icon("here"), "いまいる場所を調べる"), out) : null,
    h("section", { class: "block" }, h("h2", {}, "大人がいる場所"), helpList),
    h("section", { class: "block" }, h("h2", {}, "公衆電話のかけ方"),
      h("p", {}, "スマホがなくても、公衆電話からかけられます。"),
      h("dl", { class: "phone" },
        h("dt", {}, "110番・119番"), h("dd", {}, "お金はいりません。受話器を上げて、赤いボタンがあれば押してから、110か119を押します。"),
        h("dt", {}, "家にかける"), h("dd", {}, "受話器を上げて、10円玉か100円玉を入れてから番号を押します。100円玉は、おつりが出ません。")),
      phones.length ? h("h3", {}, "公衆電話がある場所") : null, phoneList,
      h("p", {}, link(config.publicPhoneSearch, "ほかの公衆電話をさがす（NTT西日本）")),
      h("p", { class: "note" }, "公衆電話は、なくなっていることがあります。家の人と一度見に行って、場所を確かめておこう。")),
  );
};

/* ---------- この地図について ---------- */
const qrSvg = (url) => { const q = qrcode(0, "M"); q.addData(url); q.make(); const d = h("div", { class: "qr" }); d.innerHTML = q.createSvgTag({ cellSize: 4, margin: 8, scalable: true }); return d; };
const pageUrl = () => location.origin + location.pathname;
const fullTitle = () => config.title + (config.demo ? "（デモ版）" : "");
const renderAbout = () => {
  const hz = hazards(), onMap = hz.filter((i) => i.pos).length;
  const d = $("#about");
  d.replaceChildren(
    h("button", { type: "button", class: "card-close", "aria-label": "閉じる", icon: "close", onclick: () => d.close() }),
    h("h2", { id: "about-title" }, "この地図について"),
    config.demo ? h("p", {}, h("strong", {}, "この地図はデモ版です。"), "場所と内容は町の人への聞き取りをもとにしたもので、現地での確認はこれからです。") : null,
    h("p", {}, `${config.area}の子どもが、ふだん通る道で気をつける場所を集めた地図です。町の人、警察の人、高校生から聞いた話をもとに作りました。`),
    h("h3", {}, "だれが、いつ使う地図？"),
    h("ul", {}, h("li", {}, "子ども：出かける前に、通る道を確かめる"), h("li", {}, "家の人：通学路や遊び場を、子どもと一緒に話す"), h("li", {}, "学校・地域：見守りや安全の授業で使う")),
    h("h3", {}, "標識の見方"),
    h("p", { class: "legend" }, signElement({ shape: "warn", icon: "eye" }), "黄色いひし形は、気をつける場所"),
    h("p", { class: "legend" }, signElement({ shape: "guide", icon: "people" }), "青い四角は、助けてもらえる場所、公衆電話、AED"),
    h("p", { class: "legend" }, signElement({ shape: "exit", icon: "exit" }), "緑の四角は、災害のときの避難場所"),
    h("p", {}, "地図の上にならぶ記号を押すと、その記号だけが出ます。もう一度押すと、もとにもどります。AEDと避難場所は、記号を押したときに出ます。"),
    h("h3", {}, "のっている情報"),
    h("p", {}, `気をつける場所は${hz.length}件で、${onMap}件を地図に出しています。聞き取りをもとにしていて、現地での確認はこれからです。「おおよそ」の場所は、点線の円や、黄色と黒の線で示しています。`),
    h("p", {}, "この地図は安全を約束するものではありません。のっていない危険もあります。現地の標識や天気、交通の様子を優先してください。"),
    h("p", {}, "避難場所は、災害の種類によって使えないことがあります。くわしくは", link(config.shelterList, "町の避難施設一覧"), "を見てください。"),
    h("h3", {}, "いまいる場所の扱い"),
    h("p", {}, "「現在地」を押すと、青い丸で自分の場所が出て、歩くと一緒に動きます。もう一度押すと消えます。位置情報は端末の中だけで使い、この地図が記録したり、どこかへ送ったりすることはありません。"),
    h("h3", {}, "配る・印刷する"),
    h("div", { class: "share" }, qrSvg(pageUrl()), h("div", {}, h("p", {}, "このQRコードから地図を開けます。"), h("button", { type: "button", class: "plain", onclick: () => window.print() }, "一覧を印刷する"))),
    h("h3", {}, "地図を直す人へ"),
    h("p", {}, link("./edit.html", "データを直すページ"), "で場所を追加・変更できます。"),
    h("p", { class: "note" }, `更新：${config.updated}。もとになったプログラムは、Code for FUKUIの`, link("https://github.com/code4fukui/kidssafe-template", "KidsSafe"), "（MITライセンス）です。地図は国土地理院の地理院タイル、位置の一部は© OpenStreetMap contributors（ODbL）を使っています。"),
  );
};
const renderPrint = () => {
  $("#print").replaceChildren(
    h("header", {}, h("div", {}, h("h1", {}, fullTitle()), h("p", {}, "家の人と一緒に読んで、通る道に印をつけよう。")), qrSvg(pageUrl())),
    h("table", {}, h("thead", {}, h("tr", {}, ["通る", "場所", "気をつけること", "家で話すこと"].map((t) => h("th", {}, t)))),
      h("tbody", {}, [...hazards()].sort((a, b) => AREA_ORDER.indexOf(a.area) - AREA_ORDER.indexOf(b.area)).map((i) => h("tr", {}, h("td", {}, "□"), h("td", {}, h("b", {}, i.name), h("br"), `${i.area}　${i.kinds.join("・")}`), h("td", {}, i.child), h("td", {}, i.talk))))),
    h("p", {}, `${config.updated}時点。聞き取りをもとにしたもので、安全を約束するものではありません。こまったときは、近くの大人・110番・119番へ。`),
  );
};

/* ---------- はじめる ---------- */
const refresh = () => {
  renderSigns(); renderNow(); renderList();
  map?.setItems(state.items.filter(visible).map((i) => ({ ...i, icon: mainIcon(i) })));
  if (state.selected) map?.select(state.selected.id, { move: false });
};
const chooser = (list) => { state.selected = null; cardShell(h("h2", { class: "chooser" }, "この場所には、いくつか標識があります"), h("ul", {}, list.map((i) => row(state.items.find((x) => x.id === i.id))))); };

const start = async () => {
  document.title = fullTitle();
  $("#title").replaceChildren(h("span", {}, config.area), h("span", {}, config.title.replace(config.area, "")));
  $("#demo").hidden = !config.demo;
  $("#open-about").innerHTML = ICONS.info;
  [["map", "地図", "map"], ["list", "リスト", "list"], ["sos", "こまったとき", "stop"]].forEach(([k, t, i]) => $(`[data-tab=${k}]`).append(icon(i), h("b", {}, t), k === "sos" ? h("small", {}, "110番・119番") : ""));
  document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => setView(b.dataset.tab)));
  document.querySelectorAll("[data-mode-button]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.modeButton)));
  $("#open-about").addEventListener("click", () => { renderAbout(); $("#about").showModal(); });
  $("#about").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  $("#away button").addEventListener("click", () => { setTrack("show"); map?.fitAll(); });
  $("#now").addEventListener("click", () => { if (state.only) showOnly(null); setView("list"); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#card").hidden) closeCard(); });

  const [layers, hz, hp] = await Promise.all(["layers", "hazards", "helps"].map((f) => loadCSV(`./data/${f}.csv`)));
  state.layers = layers.records;
  state.layers.filter((l) => l["最初から表示"] === "はい").forEach((l) => state.on.add(l["名称"]));
  state.items = [...hz.records.map(hazard), ...hp.records.map(help)];
  const test = new URLSearchParams(location.search).get("at"); // ?at=2026-07-01T12:00+09:00 で時刻を変えて確認できる
  state.now = conditionsAt(test ? new Date(test.replace(" ", "+")) : new Date(), config.center[1], config.center[0]);
  state.items.forEach((i) => { i.now = i.when.some((c) => state.now.includes(c)); });

  try {
    const { createMap } = await import("./map.js");
    map = createMap("map", config, { onSelect: (i) => select(state.items.find((x) => x.id === i.id)), onCluster: chooser, onDrag: () => { if (track.mode === "follow" && state.me) setTrack("show"); } });
    $(".mapview").append(h("div", { class: "maptools" },
      h("button", { type: "button", id: "locate", class: "locate", onclick: locate, "aria-label": "現在地を出す", "aria-pressed": "false" }, icon("here"), h("span", {}, "現在地")),
      h("button", { type: "button", "aria-pressed": "false", onclick: (e) => { const b = e.currentTarget, on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(on)); map.setPhoto(on); } }, "写真")));
  } catch (err) { console.warn(err); $("#maperror").hidden = false; }

  setMode(store.get("kidssafe-mode") === "adult" ? "adult" : "child");
  refresh(); renderSos(); renderPrint();
  map?.fitAll();
  const first = state.items.find((i) => `#${i.id}` === decodeURIComponent(location.hash));
  if (first) select(first);
  document.body.classList.add("is-ready");
  if ("serviceWorker" in navigator && isSecureContext) navigator.serviceWorker.register("./sw.js").catch((err) => console.warn("オフライン用の保存を使えません", err));
};
start().catch((err) => {
  console.error(err);
  $("#listview").replaceChildren(h("p", { class: "empty" }, "データを読み込めませんでした。通信できる場所で、ページを開き直してください。"));
  setView("list");
});
