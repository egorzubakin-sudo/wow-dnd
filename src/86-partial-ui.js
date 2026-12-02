// Reuse mounted controls and rows for confirmed updates on the three busiest screens.
let atlasScreenUpdate;
const atlasInventoryCommands = new Set(["gather","craft","project","work","staffWork","cancelProject",
  "inventoryInstall","inventoryBatch","claimInventory","gold","tradeDonation","tradeDeal","transfer","withdraw","merge","grantCatalogItem","learnBlueprint","rest"]);
const atlasCatalogCommands = new Set(["catalogEdit","catalogRemove","import","contentImport","tradeRecipeEdit","matchMissingIcons"]);
function registerScreenUpdate(host, commands, update) {
  atlasScreenUpdate = {host,tab,commands,update};
}
function refreshCommandScreen(command) {
  const view = atlasScreenUpdate;
  if (!view?.host.isConnected || view.tab !== tab || !view.commands.has(command)) return false;
  if (view.update(command) === false) return false;
  updateKitOperationMenu($("atlasOperations"));
  $("kitNotifications")?.classList.toggle("kit-unread",uxNotifications().some((row) =>
    !uxReadSet()[1].has(row.notification)));
  return true;
}
function patchAtlasRows(list, rows, patch = (old,row) => old.isEqualNode(row)) {
  const old = new Map([...list.children].filter((el) => el.dataset.rowKey).map((el) => [el.dataset.rowKey,el]));
  let cursor = list.firstChild;
  for (const candidate of rows) {
    const key = candidate.dataset.rowKey;
    const existing = key && old.get(key);
    const element = existing && patch(existing,candidate) ? existing : candidate;
    if (element === cursor) cursor = cursor.nextSibling;
    else list.insertBefore(element,cursor);
  }
  while (cursor) {
    const next = cursor.nextSibling;
    cursor.remove();
    cursor = next;
  }
}
function refreshAtlasText(element, value) {
  if (element && element.textContent !== value) element.textContent = value;
}
