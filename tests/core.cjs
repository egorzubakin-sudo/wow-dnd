const { readFileSync, readdirSync } = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const icons = JSON.parse(readFileSync("icons.json", "utf8"));
const ctx = vm.createContext({
  structuredClone,
  crypto: require("node:crypto").webcrypto,
  assert,
  normalize: (state) => state,
  adventurePolishFixture: JSON.parse(readFileSync("content/examples/adventure-polish.json", "utf8")),
  companyProgressionFixture: JSON.parse(readFileSync("content/examples/company-progression.json", "utf8")),
  tradeLoopFixture: JSON.parse(readFileSync("content/examples/trade-loop.json", "utf8")),
  bookEquipmentFixture: JSON.parse(readFileSync("content/core/book-equipment.json", "utf8")),
});
for (const f of readdirSync("src")
  .filter((f) => f.includes("-domain") || ["01-core.js", "45-validation.js", "81-online-backup.js"].includes(f))
  .sort())
  vm.runInContext(
    readFileSync("src/" + f, "utf8")
      .replace("/*ATLAS_ICON_CATALOG*/ null", () => JSON.stringify({...icons.defaults,ids:icons.icons.map((row) => row.id)}))
      .replace("/*BUNDLED_RULES*/ null", () =>
        readFileSync("data/rules.json", "utf8"),
      )
      .replace("/*BUNDLED_DEMO*/ null", () =>
        readFileSync("data/demo.json", "utf8"),
      ),
    ctx,
  );
vm.runInContext(
  `const testState=migrate({company:{day:1,members:[],inventory:[]}});register('inc','master',s=>s.company.day++);const gm={nick:'g',role:'master'};const result=applyCommand(testState,gm,'inc',{},'once');assert.equal(result.company.day,2);assert.equal(testState.company.day,1);assert.throws(()=>applyCommand(result,gm,'inc',{},'once'));assert.throws(()=>applyCommand(testState,{role:'observer'},'inc',{},'x'));`,
  ctx,
);
for (const f of readdirSync("tests")
  .filter((f) => f.endsWith(".case.js"))
  .sort())
  vm.runInContext(readFileSync("tests/" + f, "utf8"), ctx);
console.log("Domain checks passed");
