// 地図の基本設定。ほかの地域で使うときは、このファイルと data/ の中身を差し替えます。
export default {
  title: "神山町こども安全マップ",
  area: "神山町",
  center: [134.3625, 33.984], // [経度, 緯度]
  zoom: 11.6,
  bounds: [[134.02, 33.78], [134.68, 34.20]], // 地図を動かせる範囲（西南, 東北）
  // デモ版のあいだは true。正式版にするときに false にすると「デモ版」の表示がすべて消えます。
  demo: true,
  // 「いまいる場所を送る」を使うかどうか。false にするとボタンが消えます。
  shareLocation: true,
  updated: "2026年12月28日",
  repository: "https://github.com/ryorig/kidssafe",
  publicPhoneSearch: "https://www.ntt-west.co.jp/ptd/map/search/addrlist/36342/",
  publicPhoneHowto: "https://www.ntt-west.co.jp/ptd/mag_public/kind.html",
  shelterList: "https://www.town.kamiyama.lg.jp/docs/2025111200239/",
};
