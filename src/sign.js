import { ICONS } from "./icons.js";
// 標識の形。warn＝黄色いひし形（注意）、guide＝青い四角（案内）、exit＝緑の四角（避難）
export const signElement = (item, { size = "" } = {}) => {
  const el = document.createElement("span");
  el.className = `sign sign-${item.shape} ${size}`.trim();
  el.innerHTML = ICONS[item.icon];
  return el;
};
