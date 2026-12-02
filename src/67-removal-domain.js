function planCatalogRemoval(state, request) {
  requireThat(request && typeof request === "object", "Укажите записи, справочник или пакет");
  requireThat(request.registrationOnly == null || typeof request.registrationOnly === "boolean","Некорректный режим удаления");
  const modes = ["packageId","tables","entries"].filter((key) => Object.hasOwn(request,key));
  requireThat(modes.length === 1 && (!request.registrationOnly || modes[0] === "packageId"), "Выберите один способ удаления");
  for (const key of ["tables","entries"]) if (Object.hasOwn(request,key))
    requireThat(Array.isArray(request[key]) && request[key].length, "Выберите записи или справочники");
  if (modes[0] === "packageId") requireThat(validId(request.packageId),"Некорректный ID пакета");
  if (request.entries) requireThat(request.entries.every((row) => row && typeof row === "object"),"Некорректный список записей");
  return planImport(state,{},"update",{removal:request});
}

function applyCatalogRemoval(s, request, changes, check) {
  const registry = s.engine.contentPackages || [];
  const pack = request.packageId ? byId(registry,request.packageId) : null;
  const targets = new Map(), byStorage = new Map();
  function select(table,id) {
    requireThat(Object.hasOwn(tables,table) && validId(id), "Некорректная запись для удаления");
    targets.set(catalogIdentity(table,id),{table,id});
  }
  for (const entry of request.entries || []) select(entry.table,entry.id);
  for (const table of request.tables || []) {
    requireThat(Object.hasOwn(tables,table), "Неизвестный справочник " + table);
    for (const row of records(s,table)) select(table,row.id);
  }
  if (pack) {
    if (!request.registrationOnly) for (const entry of pack.records) select(entry.table,entry.id);
    s.engine.contentPackages = registry.filter((row) => row.id !== pack.id);
    changes.push({table:"Пакеты контента",id:pack.id,change:"unregister"});
    check(() => checkPackageGraph(s.engine.contentPackages),"Зависимости пакетов");
  }
  const removed = new Map();
  for (const {table,id} of targets.values()) {
    const path = tables[table][1];
    if (!byStorage.has(path)) {
      const rows = arr(s,table);
      const index = new Map(rows.map((row) => [row.id,row]));
      if (path === "portal.news") for (const row of s.portal.rumors || []) if (!index.has(row.id)) index.set(row.id,row);
      byStorage.set(path,{rows,index,ids:new Set()});
    }
    const source = byStorage.get(path), row = source.index.get(id);
    if (!row || !pack && !subset(table,row)) continue;
    if (table === "maps" && id === overviewMap) {
      check(() => requireThat(false,"Обзорная карта обязательна"),"Карты");
      continue;
    }
    if (s.settings?.mapLocked && [...mapTables,"nodes","routes","regions"].includes(table)) {
      check(() => requireThat(false,"Редактирование карты заперто"),id);
      continue;
    }
    if (table === "regionBoundaries" && row.map_id === overviewMap) {
      const region = s.engine.regions.find((region) => region.id === row.region_id);
      if (region) delete region.points;
    }
    source.ids.add(id);
    const key = catalogIdentity(table,id);
    removed.set(key,row);
    changes.push({table,id,change:"remove"});
  }
  for (const [path,{rows,ids}] of byStorage) {
    let size = 0;
    for (const row of rows) if (!ids.has(row.id)) rows[size++] = row;
    rows.length = size;
    if (path === "portal.news") s.portal.rumors = (s.portal.rumors || []).filter((row) => !ids.has(row.id));
  }
  for (const entry of s.engine.contentPackages || [])
    entry.records = entry.records.filter((row) => !removed.has(catalogIdentity(row.table,row.id)));
  checkRemovalLinks(s,removed,check);
}

function checkRemovalLinks(s, removed, check) {
  const e = s.engine;
  function link(table, id, label) {
    if (!id || !removed.has(catalogIdentity(table,id))) return;
    check(() => { throw Error("Используется запись " + id); }, label);
  }
  const companionTables = {gather:"professions",scout:"professions",mentor:"professions",errand:"contracts",
    quest:"contracts",trade:"items",recipe:"recipes",craft:"recipes"};
  for (const [hero,h] of Object.entries(e.profiles)) {
    for (const id of h.contacts || []) link("people",id,"Контакты героя " + hero);
    for (const id of Object.keys(h.trained || {})) link("professions",id,"Обучение героя " + hero);
  }
  for (const hero of s.company.members) link("factions",hero.faction,"Фракция героя " + hero.name);
  for (const npc of s.portal.people || []) {
    for (const action of npc.participation?.actions || []) {
      if (companionTables[action.kind]) link(companionTables[action.kind],action.target,npc.title + " · " + action.name);
      for (const [key,table] of conditionCatalogs) link(table,action.conditions?.[key],action.name);
    }
    link("nodes",npc.participation?.companion?.location,"Местоположение спутника " + npc.title);
  }
  for (const [service,effect] of Object.entries(e.campEffects || {})) {
    link("professions",effect?.profession,"Улучшение лагеря · " + service);
    for (const recipe of effect?.recipes || []) link("recipes",recipe,"Улучшение лагеря · " + service);
  }
  for (const recipe of e.recipes) {
    for (const id of recipe.equipment || []) link("items",id,"Оборудование · " + recipe.name);
    for (const [key,table] of conditionCatalogs) link(table,recipe.conditions?.[key],recipe.name);
  }
  for (const q of s.contracts) for (const reward of q.rewards || []) {
    for (const [table,field] of [["items","item_id"],["recipes","recipe_id"],["people","npc"],["achievements","achievement"],["nodes","node"],["factions","faction"]])
      link(table,reward[field],"Награда · " + q.title);
  }
  for (const row of e.completions) {
    link("contracts",row.quest,"История выполнения задания");
    link("solutions",row.option,"История решения задания");
  }
  for (const row of e.companionRequests || []) if (row.status === "pending") {
    link("people",row.npc,"Заявка на рассмотрении");
    link("contracts",row.quest,"Поручение на рассмотрении");
    link("solutions",row.option,"Вариант на рассмотрении");
  }
  for (const project of companyProjects(s).filter(activeConstruction)) {
    for (const line of [...project.materials,...project.reserve]) link("items",line.item_id,"Резерв строительства · "+project.name);
    link("achievements",project.achievement,"Награда за строительство · "+project.name);
  }
  for (const row of e.companyEffects || []) if (!row.ended) link("items",row.item_id,"Эффект компании · "+row.name);
  for (const table of ["items","craftProperties","campUpgrades","facilities"]) for (const row of records(s,table))
    for (const [target,id] of progressionCatalogLinks(table,row)) link(target,id,row.name || row.id);
  for (const row of e.projects) if (row.status === "active") link("recipes",row.recipe.id,"Активный проект · " + row.name);
  for (const [key,row] of removed) {
    let reason;
    if (key.startsWith("portal.achievements / ") && (row.earned || row.grants?.length))
      reason = "Достижение уже получено";
    if (key.startsWith("contracts / ") && (row.rewardReceipt || row.status === "done"))
      reason = "Задание уже завершено";
    if (key.startsWith("portal.people / ") &&
        (row.participation?.specialist || ["traveling","away","settled"].includes(row.participation?.companion?.state)))
      reason = "Персонаж входит в состав компании";
    if (reason) check(() => { throw Error(reason); }, row.title);
  }
}

register("catalogRemove","master",(s,p) => {
  const plan = planCatalogRemoval(s,p);
  requireThat(!plan.count.errors,plan.issues.join("\n"));
  requireThat(plan.changes.length,"Выбранные записи уже отсутствуют");
  Object.assign(s,plan.next);
});
