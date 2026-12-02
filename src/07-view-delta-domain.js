const atlasDeltaCommands = new Set(["gather","craft","project","work","gold","tradeDonation","tradeDeal"]);
const atlasViewSections = ["company","engine","portal","settings"];
const atlasViewKey = (key) => /^[A-Za-z][A-Za-z0-9_]*$/.test(key) && !["constructor","prototype"].includes(key);
const atlasViewRecord = (value) => value && typeof value === "object" && !Array.isArray(value);
const atlasViewEqual = (a,b) => a === b || JSON.stringify(a) === JSON.stringify(b);
function differenceForAtlasView(before, after, ignored = []) {
  const values = {}, removed = [];
  for (const key of new Set([...Object.keys(before),...Object.keys(after)])) {
    if (ignored.includes(key) || atlasViewEqual(before[key],after[key])) continue;
    if (!atlasViewKey(key)) return null;
    // Serialization omits undefined in the full response, so represent it as a removal.
    if (!Object.hasOwn(after,key) || after[key] === undefined) removed.push(key);
    else values[key] = after[key];
  }
  return {values,removed};
}
function atlasViewDelta(before, after) {
  if (!before?.document || !after?.document || after.revision !== before.revision + 1 ||
      before.prefix !== after.prefix || before.shareMap !== after.shareMap || before.mapLayout !== after.mapLayout ||
      !atlasViewEqual(before.actor,after.actor)) return null;
  const sections = {}, nested = atlasViewSections.filter((name) =>
    atlasViewRecord(before.document[name]) && atlasViewRecord(after.document[name]));
  const top = differenceForAtlasView(before.document,after.document,nested);
  if (!top) return null;
  for (const name of nested) {
    const diff = differenceForAtlasView(before.document[name],after.document[name]);
    if (!diff) return null;
    if (Object.keys(diff.values).length || diff.removed.length) sections[name] = diff;
  }
  return {base:before.revision,top,sections};
}
function applyAtlasViewDelta(current, response) {
  const {delta,revision} = response;
  if (!delta || delta.base !== current.revision || revision !== delta.base + 1 || !current.document ||
      !atlasViewRecord(delta.sections)) return null;
  function merge(before, diff, excluded = []) {
    if (!atlasViewRecord(diff?.values) || !Array.isArray(diff.removed)) return null;
    const keys = [...Object.keys(diff.values),...diff.removed];
    if (!keys.every((key) => typeof key === "string" && atlasViewKey(key) && !excluded.includes(key))) return null;
    const result = {...before,...diff.values};
    for (const key of diff.removed) delete result[key];
    return result;
  }
  const names = Object.keys(delta.sections);
  if (!names.every((name) => atlasViewSections.includes(name) && atlasViewRecord(current.document[name]))) return null;
  const document = merge(current.document,delta.top,names);
  if (!document) return null;
  for (const name of names) {
    document[name] = merge(document[name],delta.sections[name]);
    if (!document[name]) return null;
  }
  // Delta responses carry the same authorisation metadata as the base.
  return {...current,revision,document};
}
