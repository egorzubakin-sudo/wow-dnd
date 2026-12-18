const companyBranches = [
  ["Военное дело",["Арсенал","Оружейная","Укреплённый лагерь"]],
  ["Производство",["Мастерская","Лаборатория","Зачаровательная"]],
  ["Снабжение",["Полевая кухня","Лазарет","Обоз"]],
  ["Связи",["Писарь","Торговый агент","Сеть осведомителей"]],
  ["Благоустройство",["Общий стол","Удобные палатки","Офицерский шатёр"]],
  ["Наследие",["Штандарт компании","Походная библиотека","Трофейная повозка"]],
];
const campDefaultEffects = {
  "Оружейная": [{kind:"craft_time",value:25,conditions:{profession:"smithing"},description:"Кузнечное производство на 25% быстрее"}],
  "Торговый агент": [{kind:"trade_price",value:10,description:"Скидка на покупку 10%"}],
  "Удобные палатки": [{kind:"stay_hours",value:4,description:"+4 часа на новую стоянку"}],
  "Офицерский шатёр": [{kind:"construction_speed",value:25,description:"На 25% меньше времени строительства"}],
  "Штандарт компании": [{kind:"reputation",value:10,description:"На 10% больше положительной репутации за награду"}],
};
function companyUpgradeDefinitions(s) {
  const sources = (s.engine.campUpgrades || []).filter((row) => !row.archived), defaults = new Set();
  const ordinary = companyBranches.flatMap(([branch,names]) => names.map((talent,i) => {
    defaults.add(talent);
    const entry = sources.find((row) => (row.talent_id || row.service) === talent);
    const retainedSpeed = s.engine.campEffects?.[talent]?.speed || entry?.speed;
    const defaultsForTalent = (campDefaultEffects[talent] || []).filter((effect) => effect.kind !== "craft_time" || !retainedSpeed);
    return {branch,tier:i+1,name:talent === "Обоз" ? "Большой обоз" : talent,
      gold:[100,300,750][i],hours:[16,32,64][i],requires:i ? [names[i-1]] : [],effects:defaultsForTalent,
      ...entry,id:talent,talent,sourceRow:entry};
  }));
  return [...ordinary,...sources.filter((row) => row.branch && !defaults.has(row.talent_id || row.service)).map((row) => ({
    ...row,id:row.talent_id || row.service,talent:row.talent_id || row.service,name:row.name || row.service,sourceRow:row,
  }))];
}
function companyProjects(s) { return s.engine.companyProjects || []; }
const activeConstruction = (row) => ["active","paused"].includes(row.status);
function constructionProgress(s,project) {
  if (!project.left && project.materials.every((line) => (project.reserve || [])
    .filter((row) => row.item_id === line.item_id).reduce((sum,row) => sum + row.qty,0) >= line.quantity)) {
    if (project.facility) {
      requireThat(campTier(s,project.facility) === project.tier-1,"Ступень сооружения уже изменилась");
      (s.engine.facilityTiers ??= {})[project.facility] = project.tier;
    } else {
      requireThat(!s.company.talents[project.target],"Улучшение уже открыто");
      s.company.talents[project.target] = true;
    }
    project.status = "done";
    delete project.reserve;
    const achievement = (s.portal?.achievements || []).find((row) => row.id === project.achievement);
    if (achievement) grant(s,{type:"achievement",achievement:achievement.id});
    progressionLog(s,"Строительство завершено: " + project.name,"Улучшение открыто");
  }
}
function constructionNeed(project,itemId) {
  const total = project.materials.find((line) => line.item_id === itemId)?.quantity || 0;
  return total-project.reserve.filter((row) => row.item_id === itemId).reduce((sum,row) => sum+row.qty,0);
}
function reserveConstructionMaterial(s,project,row,qty) {
  const required = constructionNeed(project,row.item_id);
  integer(qty,1,Math.min(required,row.qty));
  requireThat(inventoryAvailable(row) && !row.hidden,"Этот предмет недоступен для строительства");
  project.reserve.push({...structuredClone(row),qty});
  row.qty -= qty;
  if (!row.qty) s.company.inventory = s.company.inventory.filter((item) => item !== row);
}
function supplyConstructionFromBank(s,project) {
  for (const row of s.company.inventory) if (!row.owner && inventoryAvailable(row) && !row.hidden) {
    const qty = Math.min(row.qty,constructionNeed(project,row.item_id));
    if (qty > 0) reserveConstructionMaterial(s,project,row,qty);
  }
  constructionProgress(s,project);
}
function validConstructionItem(s,line) {
  return byId(s.engine.items,line.item_id);
}
function validateCompanyUpgrade(row) {
  if (row.tier != null) integer(row.tier,1,3);
  if (row.gold != null) tradeMoney(row.gold);
  if (row.hours != null) integer(row.hours,1,87600);
  if (row.materials) {
    requireThat(Array.isArray(row.materials) && row.materials.length <= 60,"Нужен список строительных материалов");
    const seen = new Set();
    for (const line of row.materials) {
      requireThat(validId(line.item_id) && !seen.has(line.item_id),"Повтор или неверный ID материала");
      seen.add(line.item_id);
      integer(line.quantity,1,100000);
    }
  }
  if (row.requires) requireThat(Array.isArray(row.requires) && row.requires.every((id) => typeof id === "string" && id.trim().length && id.length <= 128),"Некорректные зависимости лагеря");
  if (row.specialist) requireThat(validId(row.specialist),"Укажите ID специалиста");
  if (row.achievement) requireThat(validId(row.achievement),"Укажите ID достижения");
  if (row.specialist_bonus != null) integer(row.specialist_bonus,0,100);
  validateEffects(row.effects);
}
function availableConstruction(s,projectId) {
  const project = byId(companyProjects(s),projectId);
  requireThat(project.status === "active" && !project.hidden,"Проект не доступен для работы");
  requireThat(currentStay(s) && s.engine.phase === "stay","Работа доступна на стоянке");
  return project;
}
register("campStart","company",(s,p,actor) => {
  requireThat(progressionEnabled(s) && currentStay(s) && s.engine.phase === "stay","Строительство начинается на стоянке");
  if (p.hero) inventoryOwnerFor(s,actor,p.hero);
  let row, target, tier;
  if (p.facility) {
    tier = integer(p.tier,2,3);
    requireThat(productionServices.includes(p.facility) && campTier(s,p.facility) === tier-1,"Откройте предыдущую ступень");
    target = p.facility + " · " + tier;
    const config = facilityPrices(s,p.facility);
    row = {name:target,gold:config["tier"+tier+"_gp"],hours:config["tier"+tier+"_hours"] || [0,0,32,64][tier],
      materials:config["tier"+tier+"_materials"] || []};
  } else {
    row = byId(companyUpgradeDefinitions(s),p.target);
    target = row.talent;
    requireThat(!row.hidden && !s.company.talents[target] &&
      (row.requires || []).every((id) => s.company.talents[id]),"Сначала откройте необходимые улучшения");
    if (row.conditions) requireThat(p.hero && meetsConditions(s,p.hero,row.conditions),"Не выполнены дополнительные условия");
  }
  requireThat(!companyProjects(s).some((j) => j.target === target && activeConstruction(j)),"Проект уже начат");
  if (row.specialist) requireThat(companySpecialists(s).some((person) => person.id === row.specialist && specialistAvailable(s,person)),
    "Для проекта нужен доступный специалист");
  const gold = tradeMoney(row.gold || 0), materials = structuredClone(row.materials || []);
  for (const line of materials) validConstructionItem(s,line);
  requireThat((s.company.gold || 0) >= gold,"Недостаточно золота в казне");
  const effects = activeProgressionEffects(s,{activity:"construction"},["construction_speed"]);
  const hours = Math.max(1,Math.ceil(integer(row.hours || 16,1,87600)*(100-effectPercent(effects,"construction_speed"))/100));
  consumeProgressionEffects(effects);
  s.company.gold = tradeMoney(s.company.gold-gold);
  const project = {id:crypto.randomUUID(),target,name:row.name,tier,facility:p.facility,status:"active",gold,
    hours,left:hours,materials,reserve:[],contributors:[],specialist:row.specialist,specialistBonus:row.specialist_bonus,
    achievement:row.achievement,started:s.company.day,effectSources:effectLabels(effects)};
  (s.engine.companyProjects ??= []).push(project);
  supplyConstructionFromBank(s,project);
  progressionLog(s,"Начато строительство: "+project.name);
});
register("campMaterials","hero",(s,p) => {
  const project = availableConstruction(s,p.project);
  const row = byId(s.company.inventory,p.stack);
  requireThat(row.owner === "member:"+p.hero,"Чужие сумки");
  reserveConstructionMaterial(s,project,row,p.qty);
  constructionProgress(s,project);
});
register("campFund","company",(s,p) => supplyConstructionFromBank(s,availableConstruction(s,p.project)));
register("campWork","hero",(s,p) => {
  const project = availableConstruction(s,p.project);
  validateHours(p.hours);
  const bonus = project.specialist && companySpecialists(s).some((row) => row.id === project.specialist && specialistAvailable(s,row))
    ? project.specialistBonus || 0 : 0;
  requireThat(project.left > 0 && p.hours <= Math.ceil(project.left*60/(1+bonus/100))/60,"Укажите часы в пределах остатка работ");
  spend(s,p.hero,p.hours,"Обустройство: "+project.name);
  project.left = roundedHours(Math.max(0,project.left - p.hours*(1+bonus/100)));
  project.contributors.push({hero:p.hero,hours:p.hours,stay:currentStay(s).id});
  constructionProgress(s,project);
});
register("campStatus","company",(s,p) => {
  const project = byId(companyProjects(s),p.project);
  requireThat(activeConstruction(project) && !project.hidden,"Проект закрыт");
  requireThat(["active","paused","cancelled"].includes(p.status),"Недопустимое состояние");
  if (p.status === "cancelled") {
    for (const row of project.reserve) storeInventoryStack(s,row,row.qty,row.owner || "",{allowPending:true});
    s.company.gold = tradeMoney(s.company.gold+project.gold);
    delete project.reserve;
  }
  project.status = p.status;
  progressionLog(s,(p.status === "cancelled" ? "Строительство отменено: " : p.status === "paused" ?
    "Строительство приостановлено: " : "Строительство возобновлено: ")+project.name);
});
register("campUnlock","master",(s,p) => {
  const row = byId(companyUpgradeDefinitions(s),p.target);
  requireThat(progressionEnabled(s) && !s.company.talents[row.talent] &&
    !companyProjects(s).some((project) => project.target === row.talent && activeConstruction(project)),"Отмените действующий проект или проверьте улучшение");
  s.company.talents[row.talent] = true;
  progressionLog(s,"Открыто мастером: "+row.name);
});
function validateCompanyProjects(s) {
  if (!progressionEnabled(s)) return;
  const active = new Set();
  for (const project of companyProjects(s)) {
    requireThat(["active","paused","done","cancelled"].includes(project.status),"Некорректное состояние строительства");
    requireThat(Number.isFinite(project.left) && project.left >= 0 && project.left <= project.hours,"Некорректный остаток работ");
    validateCompanyUpgrade(project);
    if (!activeConstruction(project)) continue;
    requireThat(!active.has(project.target) && Array.isArray(project.reserve),"Повтор проекта или отсутствует резерв");
    active.add(project.target);
    for (const line of project.materials) validConstructionItem(s,line);
    for (const row of project.reserve) {
      validConstructionItem(s,row);
      integer(row.qty,1);
    }
  }
}
function progressionCatalogLinks(table,row) {
  const materials = [row.materials,row.tier2_materials,row.tier3_materials].flatMap((lines) => Array.isArray(lines) ? lines : []);
  const links = materials.map((line) => ["items",line.item_id]);
  const effects = [row.effects,row.mechanics].flatMap((list) => Array.isArray(list) ? list : []);
  for (const effect of effects) {
    const target = {unlock_recipe:"recipes",unlock_option:"solutions"}[effect.kind];
    if (target) links.push([target,effect.target]);
    for (const [key,ref] of [["region","regions"],["location","nodes"],["equipment","items"],["profession","professions"],["faction","factions"]])
      if (effect.conditions?.[key]) links.push([ref,effect.conditions[key]]);
  }
  if (table === "campUpgrades") for (const [key,ref] of conditionCatalogs)
    if (row.conditions?.[key]) links.push([ref,row.conditions[key]]);
  return links;
}

function resourceAvailabilityReport(s) {
  const e = s.engine, available = new Set((e.loot || []).filter((row) => !row.archived).flatMap((row) =>
    [row.item_id,row.treasure_id].filter(Boolean)));
  for (const rows of [e.markets,e.rewards,...(s.contracts || []).map((q) => q.rewards)])
    for (const row of rows || []) if (row.item_id && !row.archived) available.add(row.item_id);
  const ingredients = new Map(), recipes = (e.recipes || []).filter((row) => !row.archived);
  for (const row of e.ingredients || []) if (!row.archived) {
    if (!ingredients.has(row.recipe_id)) ingredients.set(row.recipe_id,[]);
    ingredients.get(row.recipe_id).push(row.item_id);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const recipe of recipes) if (!available.has(recipe.item_id) &&
      (ingredients.get(recipe.id) || []).every((id) => available.has(id))) {
      available.add(recipe.item_id);
      changed = true;
    }
  }
  const names = new Map(e.items.map((row) => [row.id,row.name]));
  const missing = new Map();
  for (const recipe of recipes) for (const id of ingredients.get(recipe.id) || []) if (!available.has(id)) {
    if (!missing.has(id)) missing.set(id,{id,name:names.get(id) || id,recipes:[]});
    missing.get(id).recipes.push(recipe.name);
  }
  return [...missing.values()];
}

// Legacy campaign mail has no addresses and keeps its publication rules.
function letterVisible(row,actor) {
  return (!row.fromHero && !row.toHero) || !!actor && (owned(actor,row.fromHero) || owned(actor,row.toHero));
}
register("companyLetter","hero",(s,p,actor) => {
  const sender = heroOf(s,p.hero), recipient = heroOf(s,p.to);
  requireThat(sender !== recipient && !sender.hidden && !recipient.hidden,"Выберите видимого товарища");
  requireThat(actor.role==="master" || !playerLayout(s.settings?.playerLayout).hidden.includes("mail"),"Почта отключена");
  requireThat(typeof p.title==="string" && p.title.trim() && p.title.length<=100,"Введите тему до 100 символов");
  requireThat(typeof p.body==="string" && p.body.trim() && p.body.length<=4000,"Введите письмо до 4000 символов");
  requireThat(![p.title,p.body].some(text => /^(atlas-storage:|data:image\/)/i.test(text.trim())),"Отправьте письмо обычным текстом");
  const name = m => m.name || m.role || "Участник";
  s.portal ??= {};
  (s.portal.mail ??= []).unshift({
    id:crypto.randomUUID(),title:p.title.trim(),body:p.body.trim(),source:name(sender)+" → "+name(recipient),
    category:"Письмо героя",day:s.company.day,year:s.company.year,fromHero:sender.id,toHero:recipient.id,
  });
});
