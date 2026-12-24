import * as maplibregl from "../vendor/maplibre/maplibre-gl.mjs";
import { signElement } from "./sign.js";

const GSI = "https://cyberjapandata.gsi.go.jp/xyz";
const credit = '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>｜位置の一部 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>';
const NEAR = 44; // この画素数より近い標識は、まとめて1つにする

const circle = (lng, lat, m) => {
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const t = (i / 40) * 2 * Math.PI;
    pts.push([lng + (m * Math.cos(t)) / (111320 * Math.cos((lat * Math.PI) / 180)), lat + (m * Math.sin(t)) / 110940]);
  }
  return pts;
};
const fc = (features) => ({ type: "FeatureCollection", features });

export const createMap = (container, config, { onSelect, onCluster, onDrag }) => {
  const map = new maplibregl.Map({
    container, center: config.center, zoom: config.zoom, minZoom: 9.5, maxZoom: 18, maxBounds: config.bounds,
    attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false,
    locale: { "NavigationControl.ZoomIn": "大きくする", "NavigationControl.ZoomOut": "小さくする", "AttributionControl.ToggleAttribution": "出典を見る" },
    style: {
      version: 8,
      sources: {
        pale: { type: "raster", tiles: [`${GSI}/pale/{z}/{x}/{y}.png`], tileSize: 256, minzoom: 5, maxzoom: 18, attribution: credit },
        photo: { type: "raster", tiles: [`${GSI}/seamlessphoto/{z}/{x}/{y}.jpg`], tileSize: 256, minzoom: 5, maxzoom: 18, attribution: credit },
      },
      layers: [
        { id: "ground", type: "background", paint: { "background-color": "#e9ecea" } },
        { id: "pale", type: "raster", source: "pale" },
        { id: "photo", type: "raster", source: "photo", layout: { visibility: "none" } },
      ],
    },
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");

  let items = [], selected = null, ready = false, frame = 0, me = null, meAt = null;
  const drawn = new Map();
  const mapHeight = () => map.getContainer().clientHeight;

  const ends = (item) => item.path?.length > 1;
  const drawShapes = () => {
    if (!ready) return;
    const on = items.filter((i) => i.shape === "warn");
    map.getSource("sections").setData(fc(on.filter(ends).map((i) => ({ type: "Feature", properties: { id: i.id }, geometry: { type: "LineString", coordinates: i.path } }))));
    map.getSource("rough").setData(fc(on.filter((i) => i.certainty === "おおよそ" && !ends(i)).map((i) => ({ type: "Feature", properties: { id: i.id }, geometry: { type: "Polygon", coordinates: [circle(...i.pos, 60)] } }))));
  };

  // 現在地のまわりに、位置のずれの大きさを薄い円で出す
  const drawMe = () => { if (ready) map.getSource("me").setData(fc(meAt && meAt.accuracy > 15 ? [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [circle(...meAt.pos, Math.min(meAt.accuracy, 3000))] } }] : [])); };

  const markerFor = (group) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "pin";
    const [first] = group;
    if (group.length === 1) {
      el.append(signElement(first));
      el.setAttribute("aria-label", `${first.kinds.join("、")}：${first.name}`);
      el.addEventListener("click", (e) => { e.stopPropagation(); onSelect(first); });
    } else {
      const s = document.createElement("span");
      s.className = `sign sign-${first.shape} sign-count`;
      s.innerHTML = `<b>${group.length}</b>`;
      el.append(s);
      el.setAttribute("aria-label", `${group.length}か所。押すと近づきます`);
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const b = new maplibregl.LngLatBounds();
        group.forEach((i) => b.extend(i.pos));
        const ne = map.project(b.getNorthEast()), sw = map.project(b.getSouthWest());
        const spread = Math.hypot(ne.x - sw.x, ne.y - sw.y);
        const room = 2 ** (17.5 - map.getZoom());
        if (map.getZoom() < 17 && spread * room > NEAR * 1.4) map.fitBounds(b, { padding: { top: 190, bottom: 110, left: 70, right: 70 }, maxZoom: 17.5 });
        else onCluster(group);
      });
    }
    return el;
  };

  const layout = () => {
    frame = 0;
    const next = new Map();
    for (const shape of ["guide", "exit", "warn"]) {
      const left = items.filter((i) => i.shape === shape && i.pos).map((i) => ({ i, p: map.project(i.pos) }));
      left.sort((a, b) => (b.i.id === selected) - (a.i.id === selected));
      while (left.length) {
        const seed = left.shift();
        const group = [seed.i];
        if (seed.i.id !== selected) for (let k = left.length - 1; k >= 0; k--) {
          if (Math.hypot(left[k].p.x - seed.p.x, left[k].p.y - seed.p.y) < NEAR) group.push(left.splice(k, 1)[0].i);
        }
        next.set(group.map((g) => g.id).sort().join(" "), group);
      }
    }
    for (const [key, m] of drawn) if (!next.has(key)) { m.remove(); drawn.delete(key); }
    for (const [key, group] of next) {
      if (!drawn.has(key)) {
        const lng = group.reduce((s, g) => s + g.pos[0], 0) / group.length, lat = group.reduce((s, g) => s + g.pos[1], 0) / group.length;
        drawn.set(key, new maplibregl.Marker({ element: markerFor(group) }).setLngLat([lng, lat]).addTo(map));
      }
      const el = drawn.get(key).getElement();
      el.classList.toggle("is-selected", group.length === 1 && group[0].id === selected);
      el.classList.toggle("is-now", group.some((g) => g.now));
      el.style.zIndex = group[0].id === selected ? 5 : group[0].shape === "warn" ? 3 : 2;
    }
  };
  const queue = () => { if (!frame) frame = requestAnimationFrame(layout); };

  map.on("load", () => {
    map.addSource("me", { type: "geojson", data: fc([]) });
    map.addLayer({ id: "me", type: "fill", source: "me", paint: { "fill-color": "#0a4a9e", "fill-opacity": 0.14, "fill-outline-color": "#0a4a9e" } });
    map.addSource("rough", { type: "geojson", data: fc([]) });
    map.addSource("sections", { type: "geojson", data: fc([]) });
    map.addLayer({ id: "rough", type: "fill", source: "rough", minzoom: 13, paint: { "fill-color": "#ffc60a", "fill-opacity": 0.28 } });
    map.addLayer({ id: "rough-line", type: "line", source: "rough", minzoom: 13, paint: { "line-color": "#000", "line-width": 1.5, "line-dasharray": [3, 2] } });
    const width = (k) => ["interpolate", ["linear"], ["zoom"], 11, 3 * k, 14, 6 * k, 17, 11 * k];
    map.addLayer({ id: "sections-case", type: "line", source: "sections", layout: { "line-cap": "butt", "line-join": "round" }, paint: { "line-color": "#000", "line-width": width(1) } });
    map.addLayer({ id: "sections", type: "line", source: "sections", layout: { "line-join": "round" }, paint: { "line-color": "#ffc60a", "line-width": width(0.95), "line-dasharray": [1.6, 1.1] } });
    ready = true;
    drawShapes();
    drawMe();
    for (const id of ["sections-case", "rough"]) {
      map.on("click", id, (e) => { const it = items.find((i) => i.id === e.features[0].properties.id); if (it) onSelect(it); });
      map.on("mouseenter", id, () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", id, () => { map.getCanvas().style.cursor = ""; });
    }
  });
  map.on("dragstart", () => onDrag());
  map.on("zoom", queue);
  map.on("moveend", queue);
  map.on("resize", queue);

  // 説明のカードに隠れない位置へ寄せる
  const pad = () => {
    if (matchMedia("(min-width: 900px)").matches) return { top: 160, left: 480, right: 90, bottom: 70 };
    return { top: 16, left: 50, right: 50, bottom: document.querySelector("#card").offsetHeight + 16 };
  };
  const onScreen = (p) => { const { x, y } = map.project(p), c = map.getContainer(); return x > 20 && x < c.clientWidth - 20 && y > 170 && y < c.clientHeight - 40; };
  return {
    raw: map,
    setItems(list) { items = list; for (const [k, m] of drawn) { m.remove(); drawn.delete(k); } drawShapes(); queue(); },
    select(id, { move = true } = {}) {
      selected = id;
      const it = items.find((i) => i.id === id);
      if (it?.pos && move) {
        const p = pad();
        let zoom = Math.max(map.getZoom(), 15);
        if (ends(it)) { const b = new maplibregl.LngLatBounds(); it.path.forEach((q) => b.extend(q)); zoom = map.cameraForBounds(b, { padding: p, maxZoom: 16 })?.zoom ?? 15; } // 道の区間は、全体が入る大きさにする
        map.easeTo({ center: it.pos, zoom, offset: [(p.left - p.right) / 2, (p.top - p.bottom) / 2] });
      }
      queue();
    },
    // いま見えている範囲に1つもないときだけ、全部が入るように動かす。動かしたら true
    showItems() {
      const at = items.filter((i) => i.pos);
      if (!at.length || at.some((i) => onScreen(i.pos))) return false;
      const b = new maplibregl.LngLatBounds();
      at.forEach((i) => b.extend(i.pos));
      map.fitBounds(b, { padding: { top: 210, bottom: 90, left: 50, right: 80 }, maxZoom: 15 });
      return true;
    },
    fitAll() {
      const b = new maplibregl.LngLatBounds();
      items.filter((i) => i.pos && i.shape === "warn").forEach((i) => b.extend(i.pos));
      if (!b.isEmpty()) map.fitBounds(b, { padding: { top: 200, bottom: 90, left: 50, right: 50 }, duration: 0 });
    },
    setPhoto(on) { map.setLayoutProperty("photo", "visibility", on ? "visible" : "none"); map.setLayoutProperty("pale", "visibility", on ? "none" : "visible"); },
    setMe(at) {
      meAt = at;
      if (!at) { me?.remove(); me = null; drawMe(); return; }
      if (!me) {
        const el = document.createElement("span");
        el.className = "me"; el.setAttribute("role", "img"); el.setAttribute("aria-label", "いまいる場所");
        me = new maplibregl.Marker({ element: el, rotationAlignment: "map" }).setLngLat(at.pos).addTo(map);
      }
      const el = me.getElement();
      el.style.zIndex = 4;
      el.classList.remove("is-old");
      const facing = Number.isFinite(at.heading);
      el.classList.toggle("is-facing", facing);
      me.setLngLat(at.pos).setRotation(facing ? at.heading : 0);
      if (!at.inside) map.setMaxBounds(null); // 町の外にいるときは、そこまで地図を動かせるようにする
      drawMe();
    },
    markOld() { me?.getElement().classList.add("is-old"); },
    goToMe({ jump = false, zoomIn = false } = {}) {
      if (!meAt) return;
      const view = { center: meAt.pos, zoom: zoomIn ? Math.max(map.getZoom(), 15.5) : map.getZoom() };
      const c = map.getCenter(), away = Math.hypot(c.lng - meAt.pos[0], c.lat - meAt.pos[1]) > 0.3;
      jump || away ? map.jumpTo(view) : map.easeTo({ ...view, duration: 600 });
    },
    resize() { map.resize(); },
  };
};
