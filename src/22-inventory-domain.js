const inventoryGroups = {gear:"Снаряжение",resources:"Ресурсы",consumables:"Расходники",plans:"Рецепты и чертежи",other:"Прочее"};
const inventoryKinds = ["bag","gear","wagon","trophy"];
const inventoryAvailable = (row) => !row.installed && !row.pending;
function inventoryGroup(row) {
  return row.inventory_group || (row.blueprint_recipe_id ? "plans" :
    ["Оружие","Броня","Снаряжение","Магические предметы","Инструменты"].includes(row.category) ? "gear" :
    ["Материалы","Реагенты","Торговые товары"].includes(row.category) ? "resources" :
    ["Припасы","Расходники"].includes(row.category) ? "consumables" : "other");
}
function inventoryRules(s) {
  return {personal:16,bags:4,company:100,wagons:4,supplyWagons:6,largeWagons:10,stack:20,...s.engine.progression?.inventory};
}
function inventoryDefinition(s,row) {
  return s.engine.items.find((item) => item.id === row.item_id) || row;
}
function inventorySlots(s,row,qty = row.qty) {
  const item = inventoryDefinition(s,row);
  return Math.ceil(qty/(row.properties || item.stackable === false ? 1 : item.max_stack || inventoryRules(s).stack));
}
function inventoryTotals(s,owner) {
  const r = inventoryRules(s), slots = s.company.inventory.filter((row) => (row.owner || "") === owner);
  const wagonSlots = s.company.talents?.["Обоз"] ? r.largeWagons :
    s.company.talents?.["Лазарет"] ? r.supplyWagons : r.wagons;
  const attachments = owner ? "bag" : "wagon";
  const capacity = effectValue(activeProgressionEffects(s,{hero:owner ? owner.slice(7) : undefined,activity:"capacity"},
    ["capacity"],{nonconsuming:true}),"capacity");
  return {
    used:slots.filter(inventoryAvailable).reduce((sum,row) => sum + inventorySlots(s,row),0),
    limit:Math.max(0,(owner ? r.personal : r.company) + capacity + slots.filter((row) => row.installed?.kind === attachments)
      .reduce((sum,row) => sum + (inventoryDefinition(s,row).capacity || 0),0)),
    attach:owner ? r.bags : wagonSlots,
  };
}
function assertInventoryCapacity(s,owner,before = 0) {
  const {used,limit} = inventoryTotals(s,owner);
  requireThat(used-limit <= Math.max(0,before),"Недостаточно места в хранилище");
}
function inventoryExcess(s,owner) {
  const {used,limit} = inventoryTotals(s,owner);
  return Math.max(0,used-limit);
}
function sharedEquipmentManager(actor) {
  return ["master","captain"].includes(actor?.role);
}
function inventoryOwnerFor(s,actor,hero) {
  if (hero) {
    heroOf(s,hero);
    requireThat(owned(actor,hero),"Чужие сумки");
    return "member:"+hero;
  }
  requireThat(sharedEquipmentManager(actor),"Нужны полномочия капитана или мастера");
  return "";
}
function compatibleInventoryStacks(a,b) {
  const values = ({id,owner,qty,hidden,pending,installed,...fields}) => fields;
  return !a.properties && !b.properties && a.item_id === b.item_id && !!a.hidden === !!b.hidden &&
    sameCatalogValue(values(a),values(b));
}
function storeInventoryStack(s,row,qty,owner,{allowPending = false, preserveId = false} = {}) {
  const next = {...row,owner,qty};
  delete next.installed;
  delete next.pending;
  const definition = inventoryDefinition(s,row), individual = row.properties || definition.stackable === false;
  const existing = !individual && !preserveId && s.company.inventory.find((x) =>
    (x.owner || "") === owner && inventoryAvailable(x) && compatibleInventoryStacks(x,next));
  const {used,limit} = inventoryTotals(s,owner);
  const increase = existing ? inventorySlots(s,existing,existing.qty+qty)-inventorySlots(s,existing) : inventorySlots(s,next);
  if (increase > 0 && used+increase > limit) {
    requireThat(allowPending,"Недостаточно места в хранилище");
    next.pending = true;
  }
  if (existing && !next.pending) existing.qty = integer(existing.qty+qty);
  else {
    if (individual && !next.pending) requireThat(qty <= 1000,"Слишком много индивидуальных экземпляров за операцию");
    const count = individual && !next.pending ? qty : 1;
    for (let i=0;i<count;i++) s.company.inventory.push({...next,id:preserveId && i === 0 ? row.id : crypto.randomUUID(),
      qty:individual && !next.pending ? 1 : qty});
  }
}
function moveInventoryStack(s,row,qty,owner) {
  requireThat(inventoryAvailable(row),"Снимите предмет или примите выдачу");
  integer(qty,1,row.qty);
  const same = (row.owner || "") === owner;
  requireThat(!same || row.qty > qty,"Для разделения укажите часть стопки");
  const originalOwner = row.owner || "", before = inventoryExcess(s,owner);
  const whole = qty === row.qty;
  row.qty -= qty;
  if (!row.qty) s.company.inventory = s.company.inventory.filter((x) => x !== row);
  if (same) {
    s.company.inventory.push({...row,id:crypto.randomUUID(),qty});
    assertInventoryCapacity(s,owner,before);
  } else storeInventoryStack(s,row,qty,owner,{preserveId:whole && (row.properties || inventoryDefinition(s,row).stackable === false)});
}
function inventoryPlacement(s,row,owner) {
  const item = inventoryDefinition(s,row);
  const kind = item.install_kind || (item.equip_slot ? "gear" : "");
  if (kind === "gear" && owner && item.equip_slot) return {kind,slot:item.equip_slot};
  if (kind === "bag" && owner || kind === "wagon" && !owner) {
    const used = new Set(s.company.inventory.filter((x) => (x.owner || "") === owner && x.installed?.kind === kind)
      .map((x) => x.installed.slot));
    const slots = Array.from({length:inventoryTotals(s,owner).attach},(_,i) => i+1);
    return {kind,slot:slots.find((n) => !used.has(n)) || slots[0]};
  }
  if (!owner && item.trophy && s.company.talents?.["Трофейная повозка"]) return {kind:"trophy",slot:row.id};
  return null;
}
register("inventoryInstall","memberOrCompany",(s,p,actor) => {
  requireThat(progressionEnabled(s),"Сначала включите развитие компании");
  const row = byId(s.company.inventory,p.stack), owner = inventoryOwnerFor(s,actor,p.hero);
  requireThat((row.owner || "") === owner && !row.pending && (!row.hidden || actor.role === "master"),"Предмет недоступен");
  const excess = inventoryExcess(s,owner);
  if (p.remove) {
    requireThat(row.installed,"Предмет ещё не установлен");
    delete row.installed;
  } else {
    requireThat(!row.installed,"Предмет уже установлен");
    const placement = inventoryPlacement(s,row,owner);
    requireThat(placement,"Предмет нельзя установить в это хранилище");
    if (p.slot != null && ["bag","wagon"].includes(placement.kind))
      placement.slot = integer(p.slot,1,inventoryTotals(s,owner).attach);
    const previous = s.company.inventory.find((x) => (x.owner || "") === owner &&
      x.installed?.kind === placement.kind && x.installed.slot === placement.slot);
    if (previous) delete previous.installed;
    if (row.qty > 1) {
      row.qty -= 1;
      s.company.inventory.push({...row,id:crypto.randomUUID(),qty:1,installed:placement});
    } else row.installed = placement;
  }
  if (actor.role !== "master" || !p.force) assertInventoryCapacity(s,owner,excess);
});
register("claimInventory","memberOrCompany",(s,p,actor) => {
  const row = byId(s.company.inventory,p.stack), owner = inventoryOwnerFor(s,actor,p.hero);
  requireThat(row.pending && (row.owner || "") === owner && (!row.hidden || actor.role === "master"),"Выдача недоступна");
  const qty = integer(p.qty,1,row.qty);
  row.qty -= qty;
  if (!row.qty) s.company.inventory = s.company.inventory.filter((x) => x !== row);
  storeInventoryStack(s,row,qty,owner);
});
register("inventoryBatch","hero",(s,p,actor) => {
  requireThat(progressionEnabled(s),"Сначала включите развитие компании");
  requireThat(Array.isArray(p.items) && p.items.length > 0 && p.items.length <= 100,"Выберите предметы");
  const owner = "member:"+p.hero, to = p.to ? "member:"+heroOf(s,p.to).id : "";
  requireThat(!p.fromCompany || sharedAccess(s,actor,p.hero),"Нет доступа к общему банку");
  for (const id of new Set(p.items)) {
    const row = byId(s.company.inventory,id);
    requireThat((row.owner || "") === (p.fromCompany ? "" : owner) && !row.hidden && inventoryGroup(row) === "resources","Недоступный ресурс");
    moveInventoryStack(s,row,row.qty,p.fromCompany ? owner : to);
  }
});
register("inventorySettings","master",(s,p) => {
  requireThat(progressionEnabled(s),"Сначала включите развитие компании");
  const keys = Object.keys(inventoryRules({engine:{}}));
  s.engine.progression.inventory = Object.fromEntries(keys.map((key) => [key,integer(p[key],1,10000)]));
});
function validateInventoryProgression(s) {
  if (!progressionEnabled(s)) return;
  const settings = s.engine.progression.inventory || {};
  for (const [key,value] of Object.entries(settings)) {
    requireThat(Object.hasOwn(inventoryRules({engine:{}}),key),"Неизвестный параметр вместимости");
    integer(value,1,10000);
  }
  const used = new Set();
  for (const row of s.company.inventory || []) {
    for (const count of Object.values(row.effectSpent || {})) integer(count,0,1000);
    if (row.pending != null) requireThat(typeof row.pending === "boolean","Некорректная выдача");
    if (!row.installed) continue;
    const {kind,slot} = row.installed, owner = row.owner || "";
    const key = JSON.stringify([owner,kind,slot]);
    requireThat(!row.pending && row.qty === 1 && inventoryKinds.includes(kind) && !used.has(key),"Повтор установки или неверный экземпляр");
    requireThat(owner ? owner.startsWith("member:") && ["gear","bag"].includes(kind) &&
      s.company.members.some((m) => m.id === owner.slice(7)) : ["wagon","trophy"].includes(kind),"Неверный владелец оборудования");
    if (["bag","wagon"].includes(kind)) integer(slot,1,10000);
    else requireThat(validId(slot),"Неверный слот экипировки");
    used.add(key);
  }
}
function validateInventoryItem(item) {
  requireThat(!item.inventory_group || Object.hasOwn(inventoryGroups,item.inventory_group),"Неизвестная группа инвентаря");
  requireThat(!item.install_kind || ["bag","gear","wagon"].includes(item.install_kind),"Неизвестное устанавливаемое оборудование");
  if (["bag","wagon"].includes(item.install_kind)) integer(item.capacity,1,10000);
  if (item.equip_slot) requireThat(validId(item.equip_slot),"Укажите ID слота экипировки");
  if (item.max_stack != null) integer(item.max_stack,1,10000);
}
