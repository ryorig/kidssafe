import L from "https://code4sabae.github.io/leaflet-mjs/leaflet.mjs";
import { Geo3x3 } from "https://geo3x3.com/Geo3x3.js";
import { CSV } from "https://js.sabae.cc/CSV.js";
import { QRCode } from "https://code4fukui.github.io/qr-code/qr-code.js";
import { fetchImage } from "https://js.sabae.cc/fetchImage.js";

const ICON_SIZE = 42;
const LAYER_CONFIG_URL = "./data/layers.csv";
const ICON_BASE_URL = "./assets/icons/";
const HIDDEN_FIELDS = new Set(["Geo3x3", "geo3x3", "lat", "lng", "icon", "marker"]);
const LAYER_COLORS = ["#9f1239", "#075985", "#166534", "#6d28d9", "#92400e", "#374151"];

const makeElement = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
};

const getPosition = (data) => {
  const geo3x3 = Geo3x3.decode(data.Geo3x3 || data.geo3x3);
  if (geo3x3) return [geo3x3.lat, geo3x3.lng];
  const lat = Number.parseFloat(data.lat);
  const lng = Number.parseFloat(data.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : null;
};

const sizeCache = {};
const getImageSize = async (url) => {
  if (sizeCache[url]) return sizeCache[url];
  const image = await fetchImage(url);
  const ratio = Math.min(ICON_SIZE / image.width, ICON_SIZE / image.height);
  const size = {
    width: Math.max(24, image.width * ratio),
    height: Math.max(24, image.height * ratio),
  };
  sizeCache[url] = size;
  return size;
};

const makePopup = (data) => {
  const card = makeElement("section", "place-card");
  const entries = Object.entries(data).filter(
    ([key, value]) => !HIDDEN_FIELDS.has(key) && value !== undefined && value !== "",
  );
  const titleEntry = entries.shift();
  if (titleEntry) card.appendChild(makeElement("h2", "place-card__title", titleEntry[1]));

  for (const [label, value] of entries) {
    const row = makeElement("div", "place-card__row");
    row.appendChild(makeElement("span", "place-card__label", label));
    const content = makeElement("span", "place-card__value");
    if (/^https?:\/\//.test(value)) {
      const link = makeElement("a", "place-card__link", "詳細を見る");
      link.href = value;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      content.appendChild(link);
    } else {
      content.textContent = value;
    }
    row.appendChild(content);
    card.appendChild(row);
  }
  return card;
};

const makeTextIcon = (text, label, color) =>
  L.divIcon({
    className: "map-text-marker",
    html: `<span aria-label="${label}" style="--marker-color:${color}">${text}</span>`,
    iconSize: [60, 36],
    iconAnchor: [30, 36],
    popupAnchor: [0, -28],
  });

const makeImageIcon = async (filename) => {
  const url = ICON_BASE_URL + filename;
  const size = await getImageSize(url);
  return L.icon({
    iconUrl: url,
    iconRetinaUrl: url,
    iconSize: [size.width, size.height],
    iconAnchor: [size.width / 2, size.height],
    popupAnchor: [0, -size.height],
  });
};

const addLink = (parent, text, url) => {
  const link = makeElement("a", "menu-link", text);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  parent.appendChild(link);
};

export const showKidsSafe = (city, area, githubLink, options = {}) => {
  const leafletStyle = document.createElement("link");
  leafletStyle.rel = "stylesheet";
  leafletStyle.href = "https://code4sabae.github.io/leaflet-mjs/leaflet.css";
  document.head.appendChild(leafletStyle);
  leafletStyle.onload = () => init(city, area, githubLink, options);
};

const init = async (city, area, githubLink, options) => {
  document.title = `${city} ${area} こども安全マップ`;
  document.body.replaceChildren();

  const app = makeElement("main", "app");
  document.body.appendChild(app);

  const header = makeElement("header", "app-header");
  const menuButton = makeElement("button", "icon-button menu-button");
  menuButton.type = "button";
  menuButton.setAttribute("aria-label", "メニューを開く");
  menuButton.textContent = "案内";
  const heading = makeElement("div", "app-heading");
  heading.appendChild(makeElement("strong", "app-title", "通学・外出の安全マップ"));
  heading.appendChild(makeElement("span", "app-subtitle", `${city} ${area}　出かける前に確認`));
  header.append(menuButton, heading);
  app.appendChild(header);

  const audiencePanel = makeElement("section", "audience-panel");
  audiencePanel.setAttribute("aria-label", "利用者に合わせた案内");
  const audienceButtons = makeElement("div", "audience-buttons");
  const childButton = makeElement("button", "audience-button is-active", "子ども");
  const guardianButton = makeElement("button", "audience-button", "保護者・地域");
  childButton.type = "button";
  guardianButton.type = "button";
  childButton.setAttribute("aria-pressed", "true");
  guardianButton.setAttribute("aria-pressed", "false");
  audienceButtons.append(childButton, guardianButton);
  const audienceMessage = makeElement(
    "p",
    "audience-message",
    "学校や遊びに行く前に、気をつける場所を家族と確認しよう。",
  );
  audiencePanel.append(audienceButtons, audienceMessage);
  app.appendChild(audiencePanel);

  const setAudience = (audience) => {
    const isChild = audience === "child";
    childButton.classList.toggle("is-active", isChild);
    guardianButton.classList.toggle("is-active", !isChild);
    childButton.setAttribute("aria-pressed", String(isChild));
    guardianButton.setAttribute("aria-pressed", String(!isChild));
    audienceMessage.textContent = isChild
      ? "学校や遊びに行く前に、気をつける場所を家族と確認しよう。"
      : "通学路の確認、外出前の声かけ、地域の見守りに使えます。";
  };
  childButton.addEventListener("click", () => setAudience("child"));
  guardianButton.addEventListener("click", () => setAudience("guardian"));

  const mapElement = makeElement("div", "map");
  mapElement.id = "map";
  app.appendChild(mapElement);
  const status = makeElement("div", "map-status", "安全情報を読み込んでいます…");
  status.setAttribute("role", "status");
  app.appendChild(status);
  const filters = makeElement("nav", "layer-filters");
  filters.setAttribute("aria-label", "地図に表示する情報");
  app.appendChild(filters);
  const locationButton = makeElement("button", "location-button", "現在地");
  locationButton.type = "button";
  audiencePanel.appendChild(locationButton);

  const backdrop = makeElement("div", "drawer-backdrop");
  const drawer = makeElement("aside", "drawer");
  drawer.setAttribute("aria-hidden", "true");
  const drawerHeader = makeElement("div", "drawer-header");
  const drawerHeading = makeElement("div");
  drawerHeading.appendChild(makeElement("strong", "drawer-title", "この地図について"));
  drawerHeading.appendChild(makeElement("p", "drawer-caption", "誰が、いつ、何のために使う地図かを説明します。"));
  const closeButton = makeElement("button", "icon-button close-button", "閉じる");
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "メニューを閉じる");
  drawerHeader.append(drawerHeading, closeButton);
  drawer.appendChild(drawerHeader);

  const drawerContent = makeElement("div", "drawer-content");
  const purpose = makeElement("section", "purpose-card");
  purpose.appendChild(makeElement("h2", "guide-title", "対象と使う場面"));
  purpose.appendChild(makeElement("p", "guide-text", "子どもは通学・遊び・外出の前に、保護者や地域の人は声かけや見守りの前に使います。"));
  const purposeList = makeElement("ul", "guide-list");
  [
    "子ども：危険な場所と安全な通り方を確認",
    "保護者：通学路や遊び場を子どもと確認",
    "地域・学校：見守りや安全教育で情報を共有",
  ].forEach((item) => purposeList.appendChild(makeElement("li", "", item)));
  purpose.appendChild(purposeList);
  drawerContent.appendChild(purpose);

  const guide = makeElement("section", "guide-card");
  guide.appendChild(makeElement("h2", "guide-title", "一般的な地図との違い"));
  guide.appendChild(makeElement("p", "guide-text", "災害情報だけでなく、警察官、子ども、保護者、住民の体験から集めた日常の危険と、気をつけ方を伝えます。"));
  const guideList = makeElement("ul", "guide-list");
  ["車や自転車が多い", "見通しが悪い", "暗い・歩道がない", "鹿の飛び出し", "冬の路面凍結", "意外と知らない公衆電話や安全拠点"].forEach(
    (item) => guideList.appendChild(makeElement("li", "", item)),
  );
  guide.appendChild(guideList);
  drawerContent.appendChild(guide);

  const dataState = makeElement("section", "drawer-section");
  dataState.appendChild(makeElement("h2", "drawer-section-title", "掲載データの状況"));
  const dataStateText = makeElement("p", "data-state-text", "地点情報を確認しています。未確認の情報は公開前に位置と内容を確認します。");
  dataState.appendChild(dataStateText);
  dataState.appendChild(makeElement("p", "data-state-note", "この地図は安全を保証するものではありません。現地の標識、交通状況、天候を優先してください。"));
  drawerContent.appendChild(dataState);

  const links = makeElement("section", "drawer-section");
  links.appendChild(makeElement("h2", "drawer-section-title", "データと共有"));
  addLink(links, "GitHubでデータを見る・編集する ↗", githubLink);
  const qr = new QRCode();
  qr.className = "share-qr";
  links.appendChild(qr);
  drawerContent.appendChild(links);
  drawer.appendChild(drawerContent);
  app.append(backdrop, drawer);

  const openDrawer = () => {
    drawer.classList.add("is-open");
    backdrop.classList.add("is-open");
    drawer.setAttribute("aria-hidden", "false");
    closeButton.focus();
  };
  const closeDrawer = () => {
    drawer.classList.remove("is-open");
    backdrop.classList.remove("is-open");
    drawer.setAttribute("aria-hidden", "true");
    menuButton.focus();
  };
  menuButton.addEventListener("click", openDrawer);
  closeButton.addEventListener("click", closeDrawer);
  backdrop.addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && drawer.classList.contains("is-open")) closeDrawer();
  });

  const map = L.map(mapElement, { zoomControl: false });
  L.control.zoom({ position: "topright" }).addTo(map);
  L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png", {
    attribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html">国土地理院</a>',
    maxZoom: 21,
    maxNativeZoom: 18,
  }).addTo(map);

  const positions = [];
  let totalMarkers = 0;
  let pendingLocations = 0;
  const config = CSV.toJSON(await CSV.fetch(LAYER_CONFIG_URL));
  for (const [layerIndex, layerConfig] of config.entries()) {
    const records = CSV.toJSON(await CSV.fetch(layerConfig.fn));
    const layer = L.layerGroup().addTo(map);
    let markerCount = 0;

    for (const record of records) {
      const position = getPosition(record);
      if (!position) {
        pendingLocations += 1;
        continue;
      }
      if (record["公開可否"] === "非公開") continue;
      let icon;
      const markerText = record.marker || layerConfig.marker;
      if (markerText) {
        icon = makeTextIcon(markerText, layerConfig.name, LAYER_COLORS[layerIndex % LAYER_COLORS.length]);
      } else if (record.icon || layerConfig.icon) {
        try {
          icon = await makeImageIcon(record.icon || layerConfig.icon);
        } catch (error) {
          console.warn("アイコンを読み込めませんでした", error);
        }
      }
      const marker = L.marker(position, icon ? { icon } : {});
      marker.bindPopup(makePopup(record), { maxWidth: 320 });
      marker.addTo(layer);
      positions.push(position);
      markerCount += 1;
      totalMarkers += 1;
    }

    const filterButton = makeElement("button", "filter-chip is-active");
    filterButton.type = "button";
    filterButton.style.setProperty("--layer-color", LAYER_COLORS[layerIndex % LAYER_COLORS.length]);
    filterButton.setAttribute("aria-pressed", "true");
    filterButton.innerHTML = `<span>${layerConfig.name}</span><small>${markerCount}</small>`;
    filterButton.addEventListener("click", () => {
      const isActive = filterButton.getAttribute("aria-pressed") === "true";
      filterButton.setAttribute("aria-pressed", String(!isActive));
      filterButton.classList.toggle("is-active", !isActive);
      if (isActive) map.removeLayer(layer);
      else map.addLayer(layer);
    });
    filters.appendChild(filterButton);
  }

  if (positions.length) map.fitBounds(positions, { padding: [56, 56], maxZoom: 16 });
  else map.setView(options.center || [33.967225, 134.350531], options.zoom || 13);
  status.textContent = `${totalMarkers}件の安全情報を表示しています`;
  dataStateText.textContent = `${totalMarkers}件を地図に表示中、${pendingLocations}件は位置を確認中です。情報はヒアリングをもとに更新します。`;
  window.setTimeout(() => status.classList.add("is-hidden"), 2400);

  let currentPositionMarker;
  locationButton.addEventListener("click", () => {
    if (!navigator.geolocation) {
      status.textContent = "この端末では現在地を利用できません";
      status.classList.remove("is-hidden");
      return;
    }
    locationButton.disabled = true;
    locationButton.textContent = "確認中…";
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const currentPosition = [position.coords.latitude, position.coords.longitude];
        if (currentPositionMarker) currentPositionMarker.removeFrom(map);
        currentPositionMarker = L.circleMarker(currentPosition, {
          radius: 9,
          color: "#ffffff",
          weight: 4,
          fillColor: "#2563eb",
          fillOpacity: 1,
        }).addTo(map).bindPopup("現在地");
        map.setView(currentPosition, 16);
        locationButton.disabled = false;
        locationButton.textContent = "現在地";
      },
      () => {
        status.textContent = "現在地を取得できませんでした。位置情報設定を確認してください。";
        status.classList.remove("is-hidden");
        locationButton.disabled = false;
        locationButton.textContent = "現在地";
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  });
};
