const progressionVersion = 1;
const retiredProfessions = Object.freeze({skinning:"hunt",leather:"tailor",inscription:"enchanting",jewelry:"smithing"});
const jewelryProfessions = ["smithing","enchanting","engineering"];
const standardJewelry = Object.freeze({"make-ring":"smithing"});
const progressionEnabled = (s) => s.engine?.progression?.version === progressionVersion;
const currentProfession = (id) => Object.hasOwn(retiredProfessions,id) ? retiredProfessions[id] : id;

function migrateProfessionReference(row, ids, report, path, recipe = false) {
  if (!row || typeof row !== "object") return;
  for (const field of ["profession_id","profession"]) {
    const id = row[field];
    if (!Object.hasOwn(retiredProfessions,id)) continue;
    if (id === "jewelry" && recipe && !Object.hasOwn(ids,row.id)) {
      report.jewelry.push({id:row.id,name:row.name || row.id,path});
      continue;
    }
    const next = id === "jewelry" && recipe ? ids[row.id] : currentProfession(id);
    report.changes.push({path,id:row.id || path,from:id,to:next});
    row[field] = next;
  }
  if (row.conditions) migrateProfessionReference(row.conditions,ids,report,path+" · условия");
  for (const effect of [row.effects,row.mechanics].flatMap((list) => Array.isArray(list) ? list : []))
    if (effect.conditions) migrateProfessionReference(effect.conditions,ids,report,path+" · эффект");
  for (const reward of Array.isArray(row.rewards) ? row.rewards : [])
    migrateProfessionReference(reward,ids,report,path+" · награда");
}

function normalizeProgressionRows(s, table, rows, report = {changes:[],jewelry:[]}) {
  if (!progressionEnabled(s)) return rows;
  const path = tables[table]?.[1], ids = s.engine.progression.jewelry || standardJewelry;
  return rows.map((input) => {
    if (!input || typeof input !== "object" || Array.isArray(input)) return input;
    const row = {...input,...(input.conditions && typeof input.conditions === "object" ? {conditions:structuredClone(input.conditions)} : {})};
    if (typeof row.conditions === "string" && row.conditions) row.conditions = JSON.parse(row.conditions);
    for (const key of ["effects","mechanics"]) {
      if (typeof row[key] === "string" && row[key]) row[key] = JSON.parse(row[key]);
      else if (row[key]) row[key] = structuredClone(row[key]);
    }
    if (typeof row.rewards === "string" && row.rewards) row.rewards = JSON.parse(row.rewards);
    else if (row.rewards) row.rewards = structuredClone(row.rewards);
    if (path === "engine.professions" && Object.hasOwn(retiredProfessions,row.id)) row.archived = true;
    if (path === "engine.loot" && (row.item_id === "meat" || row.item_id === "hide")) row.harvest_kind ??= row.item_id;
    if (path === "engine.loot" && row.profession_id === "skinning") {
      row.id ||= [row.region_id,row.profession_id,row.item_id,row.min_margin].join(":");
      row.harvest_kind ??= "hide";
      row.activity = "carcass";
    }
    migrateProfessionReference(row,ids,report,table,path === "engine.recipes");
    if (path === "portal.people" && row.participation) {
      row.participation = structuredClone(row.participation);
      for (const action of row.participation.actions || []) {
        if (["gather","mentor","scout"].includes(action.kind)) {
          if (action.target === "skinning") action.target = "hunt";
          else if (action.target) action.target = currentProfession(action.target);
        }
        migrateProfessionReference(action,ids,report,table + " · " + row.id);
      }
    }
    return row;
  });
}
function progressionPlan(state, choices = {}) {
  requireThat(!progressionEnabled(state),"Развитие компании уже включено");
  requireThat(choices && typeof choices === "object" && !Array.isArray(choices),"Выберите распределение рецептов");
  for (const [id,profession] of Object.entries(choices))
    requireThat(validId(id) && jewelryProfessions.includes(profession),"Некорректное назначение ювелирного рецепта");
  const next = structuredClone(state), e = economy(next), report = {changes:[],jewelry:[]};
  const jewelry = {...standardJewelry,...choices};
  e.progression = {version:progressionVersion,jewelry};
  const legacyTradeRecipes = e.recipes.filter((row) => row.trade_product && Object.hasOwn(retiredProfessions,row.profession_id));
  const legacy = structuredClone(e.professions);
  const oldById = new Map(legacy.map((row) => [row.id,row]));
  const aliases = {tailor:["leather"],enchanting:["inscription"],smithing:["jewelry"]};
  const extraTools = {tailor:["Инструменты сапожника"],engineering:["Инструменты плотника"]};
  for (const p of rulebook.professions) if (!e.professions.some((row) => row.id === p.id))
    e.professions.push(structuredClone(p));
  for (const row of e.professions) {
    if (Object.hasOwn(retiredProfessions,row.id)) row.archived = true;
    if (aliases[row.id] || extraTools[row.id])
      row.tools = [...new Set([...(row.tools || []),...(aliases[row.id] || []).flatMap((id) =>
        oldById.get(id)?.tools || rulebook.professions.find((p) => p.id === id)?.tools || []),...(extraTools[row.id] || [])])];
  }
  for (const member of next.company.members) {
    const h = profile(next,member.id);
    const open = !h.professionsLimited ? legacy.filter((p) => !p.archived &&
      (!p.skill || h.skills[p.skill]) && (!p.tools?.length || p.tools.some((tool) => h.tools.includes(tool)))).map((row) => row.id) : [];
    h.professions = [...new Set([...h.professions,...open,...Object.keys(h.trained || {})].map(currentProfession))];
    h.professionSetup = true;
    h.professionsLimited = true;
    const trained = {};
    for (const [id,rank] of Object.entries(h.trained || {})) {
      const target = currentProfession(id);
      trained[target] = Math.max(trained[target] || 0,rank);
    }
    h.trained = trained;
  }
  for (const table of ["items","recipes","loot","services","campUpgrades","craftProperties","solutions","rewards"]) {
    const rows = arr(next,table);
    e[tables[table][1].split(".")[1]] = normalizeProgressionRows(next,table,rows,report);
  }
  const recipesById = new Map(e.recipes.map((row) => [row.id,row]));
  const tradeItemsById = new Map(e.items.filter((row) => row.trade_product).map((row) => [row.id,row]));
  for (const old of legacyTradeRecipes) {
    const recipe = recipesById.get(old.id);
    if (recipe.profession_id === old.profession_id) continue;
    const item = tradeItemsById.get(recipe.item_id);
    if (item) item.profession_id = recipe.profession_id;
    const service = TRADE_SERVICES[recipe.profession_id];
    if (service) {
      recipe.service = service;
      recipe.facility_rank = recipe.rank - 1;
    } else {
      delete recipe.service;
      delete recipe.facility_rank;
    }
  }
  for (const task of next.contracts || []) migrateProfessionReference(task,jewelry,report,"Задание");
  for (const record of next.portal?.achievements || []) migrateProfessionReference(record,jewelry,report,"Достижение");
  if (next.portal?.people) next.portal.people = normalizeProgressionRows(next,"people",next.portal.people,report);
  for (const project of e.projects.filter((row) => row.status === "active")) {
    const before = project.recipe.profession_id;
    migrateProfessionReference(project.recipe,jewelry,report,"Действующий проект",true);
    if (currentProfession(before) !== project.recipe.profession_id) project.legacyWorkerProfession = currentProfession(before);
  }
  for (const effect of Object.values(e.campEffects || {})) migrateProfessionReference(effect,jewelry,report,"Лагерь");
  for (const row of next.company.inventory || []) migrateProfessionReference(row,jewelry,report,"Инвентарь");
  report.jewelry = [...new Map(report.jewelry.map((row) => [row.id,row])).values()];
  return {next,report};
}
register("progressionMigrate","master",(s,p) => {
  const {next,report} = progressionPlan(s,p.jewelry);
  requireThat(!report.jewelry.length,"Назначьте профессии ювелирным рецептам: " + report.jewelry.map((row) => row.id).join(", "));
  validateTradeCatalog(next);
  Object.assign(s,next);
});
function professionTraining(s, hero, id, first, companion) {
  const h = profile(s,hero), profession = byId(economy(s).professions,id);
  const rank = first ? 2 : Math.min(6,bv(h));
  if (first) requireThat(progressionEnabled(s) && !profession.archived && !learnedProfession(h,id),"Профессия уже изучена или недоступна");
  const offer = trainingOffer(s,id,rank,!!companion,first);
  requireThat(offer && currentStay(s),"Нужна стоянка с наставником");
  requireThat(h.wallet >= offer.fee,"Недостаточно золота");
  spend(s,hero,offer.hours,"Обучение: " + profession.name);
  h.wallet = tradeMoney(h.wallet - offer.fee);
  if (first) {
    h.professions.push(id);
    h.professionSetup = true;
  }
  (h.trained ??= {})[id] = rank;
}
function grantProfession(s, hero, id) {
  requireThat(progressionEnabled(s),"Сначала включите развитие компании");
  requireThat(!byId(economy(s).professions,id).archived,"Эта профессия недоступна");
  const h = profile(s,hero);
  if (!h.professions.includes(id)) h.professions.push(id);
  h.professionSetup = true;
  h.professionsLimited = true;
}
register("studyProfession","hero",(s,p) => professionTraining(s,p.hero,p.profession,true,p.companion));
register("grantProfession","master",(s,p) => grantProfession(s,p.hero,p.profession));
function recipeStudyOffer(s,hero,recipe) {
  const h = profile(s,hero);
  return progressionEnabled(s) && recipe.acquisition === "mentor" && !recipe.hidden && !recipe.archived &&
    learnedProfession(h,recipe.profession_id) && !recipeKnown(s,h,recipe) ?
    trainingOffer(s,recipe.profession_id,recipe.rank || 2,false,true) : null;
}
register("studyRecipe","hero",(s,p) => {
  const recipe = byId(s.engine.recipes,p.recipe), offer = recipeStudyOffer(s,p.hero,recipe), h = profile(s,p.hero);
  requireThat(offer && h.wallet >= offer.fee,"Нужен наставник и достаточно золота");
  spend(s,p.hero,offer.hours,"Изучение рецепта: "+recipe.name);
  h.wallet = tradeMoney(h.wallet-offer.fee);
  learnRecipe(s,p.hero,p.recipe);
});
