// 公開前の自動点検。 node tools/check.mjs
import { readFileSync } from "node:fs";
import { parseCSV } from "../src/csv.js";
import { checkAll, checkHazard, checkHelp } from "../src/check.js";

const root = new URL("../data/", import.meta.url);
let bad = 0;
for (const [file, check] of [["hazards.csv", checkHazard], ["helps.csv", checkHelp]]) {
  const { records } = parseCSV(readFileSync(new URL(file, root), "utf8"));
  const problems = checkAll(records, check);
  console.log(`${file}: ${records.length}件`);
  for (const p of problems) { bad++; console.log(`  ${p.line}行目 ${p.id} ${p.name}\n    - ${p.messages.join("\n    - ")}`); }
}
if (bad) { console.error(`\n直すところが ${bad}件 あります。直すまで公開されません。`); process.exit(1); }
console.log("\n問題は見つかりませんでした。");
