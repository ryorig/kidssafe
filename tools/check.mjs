// 公開前の自動点検。 node tools/check.mjs
import { readFileSync } from "node:fs";
import { parseCSV } from "../src/csv.js";
import { checkAll, checkHazard, checkHelp } from "../src/check.js";

const root = new URL("../data/", import.meta.url);
let bad = 0;
const owner = new Map(); // 2つのファイルをまたいで同じ id があると、別の場所の説明が開いてしまう
for (const [file, check] of [["hazards.csv", checkHazard], ["helps.csv", checkHelp]]) {
  const { records } = parseCSV(readFileSync(new URL(file, root), "utf8"));
  const problems = checkAll(records, check);
  console.log(`${file}: ${records.length}件`);
  records.forEach((r, i) => { const o = owner.get(r.id); if (o && o !== file) { bad++; console.log(`  ${i + 2}行目 ${r.id} ${r["名称"]}\n    - id が ${o} と重なっています`); } owner.set(r.id, file); });
  for (const p of problems) { bad++; console.log(`  ${p.line}行目 ${p.id} ${p.name}\n    - ${p.messages.join("\n    - ")}`); }
}
if (bad) { console.error(`\n直すところが ${bad}件 あります。直すまで公開されません。`); process.exit(1); }
console.log("\n問題は見つかりませんでした。");
