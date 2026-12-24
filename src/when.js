// いまの時刻と季節から「とくに注意」の条件を決めます。通信はしません。
const RAD = Math.PI / 180;
// 太陽の高さ（度）。日の入り後かどうかの判定に使う近似式。
export const sunAltitude = (date, lat, lng) => {
  const d = date.getTime() / 86400000 + 2440587.5 - 2451545;
  const g = (357.529 + 0.98560028 * d) * RAD;
  const q = 280.459 + 0.98564736 * d;
  const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const e = 23.439 * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
  const dec = Math.asin(Math.sin(e) * Math.sin(l));
  const gmst = (18.697374558 + 24.06570982441908 * d) * 15;
  const h = (gmst + lng) * RAD - ra;
  return Math.asin(Math.sin(lat * RAD) * Math.sin(dec) + Math.cos(lat * RAD) * Math.cos(dec) * Math.cos(h)) / RAD;
};
export const conditionsAt = (date, lat, lng) => {
  // 日本時間で判定（端末の時間帯が違っていてもずれないように）
  const jst = new Date(date.getTime() + 9 * 3600000);
  const month = jst.getUTCMonth() + 1, day = jst.getUTCDate(), hour = jst.getUTCHours() + jst.getUTCMinutes() / 60, week = jst.getUTCDay();
  const out = [];
  if (sunAltitude(date, lat, lng) < -0.8) out.push("夜");
  if (month === 12 || month <= 2) out.push("冬");
  if ((month === 3 && day >= 20) || (month === 4 && day <= 20)) out.push("春");
  if (week >= 1 && week <= 5 && ((hour >= 7 && hour < 8.5) || (hour >= 14.5 && hour < 17.5))) out.push("登下校");
  return out;
};
export const LABELS = { 夜: "夜", 冬: "冬", 春: "桜の時期", 登下校: "登下校の時間" };
