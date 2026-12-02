const atlasEffectKinds = ["check","advantage","disadvantage","loot","rare_chance","rare_quantity",
  "craft_time","craft_gold","trade_price","stay_hours","capacity","construction_speed","reputation","unlock_recipe","unlock_activity","unlock_option","manual"];
const atlasEffectExpiry = ["stay","travel","adventure","uses","manual"];
const effectContextKeys = ["region","location","phase","terrain","climate","profession","activity","faction","stat","skill","event","equipment"];
const percentEffects = ["craft_time","craft_gold","trade_price","construction_speed","rare_chance","reputation"];
function validateEffects(effects) {
  requireThat(effects == null || Array.isArray(effects) && effects.length <= 30,"Нужен список эффектов");
  for (const effect of effects || []) {
    requireThat(atlasEffectKinds.includes(effect?.kind),"Неизвестный тип эффекта");
    requireThat(typeof effect.description === "string" && effect.description.trim().length > 0,"Добавьте описание эффекта");
    if (effect.conditions) for (const [key,value] of Object.entries(effect.conditions))
      requireThat(effectContextKeys.includes(key) && typeof value === "string" && value.trim(),"Некорректное условие эффекта");
    for (const key of ["group","target"]) if (effect[key]) requireThat(validId(effect[key]),"Некорректный ID эффекта");
    if (effect.kind.startsWith("unlock")) requireThat(validId(effect.target),"Укажите открываемую запись");
    if (effect.value != null) integer(effect.value,-100,percentEffects.includes(effect.kind) ? 100 : 1000);
    if (effect.uses != null) integer(effect.uses,1,1000);
    if (effect.stack != null) requireThat(typeof effect.stack === "boolean","Укажите совместимость эффектов");
    if (effect.hidden != null) requireThat(typeof effect.hidden === "boolean","Некорректная видимость эффекта");
    if (effect.scope != null) requireThat(["company","hero"].includes(effect.scope),"Неизвестная область эффекта");
  }
}
function itemEffects(s,row) {
  const item = inventoryDefinition(s,row);
  const props = row.craftedTraits || (item.craft_properties || []).map((id) =>
    s.engine.craftProperties?.find((trait) => trait.id === id)).filter(Boolean);
  return [...(item.effects || []),...props.flatMap((trait) => trait.mechanics || [])];
}
function progressionContext(s,ctx = {}) {
  const stay = currentStay(s), location = ctx.location || stay?.location || s.company.location;
  const place = s.nodes?.find((row) => row.id === location);
  const region = s.engine.regions?.find((row) => row.id === stay?.region) || (place ? regionAt(s,place) : null);
  const equipment = (s.company.inventory || []).filter((row) => row.owner === "member:"+ctx.hero && row.installed?.kind === "gear")
    .map((row) => row.item_id);
  return {location,region:region?.id,phase:s.engine.phase,terrain:[region?.biome,...(region?.terrain_tags || [])],
    climate:region?.climate_tags || [],equipment,...ctx};
}
function activeProgressionEffects(s, ctx, kinds, options = {}) {
  if (!progressionEnabled(s)) return [];
  const context = progressionContext(s,ctx), candidates = [];
  function add(row, effects, label, runtime = false) {
    for (const [index,effect] of (effects || []).entries()) {
      if (!kinds.includes(effect.kind) || effect.manual || effect.scope === "hero" && !context.hero) continue;
      if (options.nonconsuming && (effect.uses || runtime && row.uses != null)) continue;
      if (effect.uses && (row.effectSpent?.[index] || 0) >= effect.uses) continue;
      if (Object.entries(effect.conditions || {}).some(([key,value]) => Array.isArray(context[key]) ?
        !context[key].includes(value) : context[key] !== value)) continue;
      candidates.push({...effect,row,index,label,runtime});
    }
  }
  for (const row of s.company.inventory) {
    const own = !!ctx.hero && row.owner === "member:"+ctx.hero;
    const item = inventoryDefinition(s,row);
    const tool = own && ctx.activity && inventoryAvailable(row) && item.tool_proficiency &&
      profile(s,ctx.hero).tools.includes(item.tool_proficiency);
    if (!row.hidden && (own && row.installed?.kind === "gear" || tool || !row.owner && ["wagon","trophy"].includes(row.installed?.kind)))
      add(row,itemEffects(s,row),row.name);
  }
  for (const upgrade of companyUpgradeDefinitions(s)) if (s.company.talents?.[upgrade.talent])
    add(upgrade.sourceRow || upgrade,upgrade.effects,upgrade.name);
  for (const row of s.engine.companyEffects || []) if (!row.ended && (row.uses == null || row.uses > 0))
    add(row,row.effects,row.name,true);
  const selected = new Map(), separate = [];
  for (const effect of candidates) {
    if (effect.stack) { separate.push(effect); continue; }
    const key = [effect.kind,effect.group || effect.kind,effect.target || "",Math.sign(effect.value || 0)].join(":");
    const previous = selected.get(key);
    if (!previous || Math.abs(effect.value || 0) > Math.abs(previous.value || 0)) selected.set(key,effect);
  }
  return [...selected.values(),...separate];
}
function effectValue(effects,kind) {
  return effects.filter((effect) => effect.kind === kind).reduce((sum,effect) => sum+(effect.value || 0),0);
}
function effectLabels(effects) {
  return [...new Set(effects.filter((effect) => !effect.row.hidden && !effect.hidden).map((effect) =>
    effect.label + " · " + effect.description))];
}
function consumeProgressionEffects(effects) {
  const used = new Set();
  for (const effect of effects) {
    if (effect.uses) {
      effect.row.effectSpent ??= {};
      effect.row.effectSpent[effect.index] = (effect.row.effectSpent[effect.index] || 0)+1;
    }
    if (effect.runtime && effect.row.uses != null && !used.has(effect.row)) {
      used.add(effect.row);
      if (--effect.row.uses === 0) effect.row.ended = true;
    }
  }
}
function effectPercent(effects,kind) {
  return Math.max(-100,Math.min(95,effectValue(effects,kind)));
}
function progressionCheck(profile,parameters,effects) {
  const advantages = ["adv","both"].includes(parameters.mode) || effects.some((e) => e.kind === "advantage");
  const disadvantages = ["dis","both"].includes(parameters.mode) || effects.some((e) => e.kind === "disadvantage");
  return {
    actor:{...profile,bonus:(profile.bonus || 0)+effectValue(effects,"check")},
    modifiers:{...parameters,mode:advantages && disadvantages ? "both" : advantages ? "adv" : disadvantages ? "dis" : "normal"},
  };
}
function startCompanyEffect(s,row) {
  requireThat(progressionEnabled(s),"Сначала включите развитие компании");
  const item = inventoryDefinition(s,row), use = item.collective_use;
  requireThat(!row.owner && !row.hidden && inventoryAvailable(row) && row.qty > 0 && use,"Расходник недоступен");
  const context = progressionContext(s,{activity:"consume"});
  requireThat(Object.entries(use.conditions || {}).every(([key,value]) => Array.isArray(context[key]) ?
    context[key].includes(value) : context[key] === value),"Условия применения расходника не выполнены");
  const stay = currentStay(s);
  requireThat(use.until !== "stay" || stay,"Нужна активная стоянка");
  const effects = itemEffects(s,row);
  requireThat(effects.length,"Расходник не содержит эффектов");
  if (!(--row.qty)) s.company.inventory = s.company.inventory.filter((item) => item !== row);
  (s.engine.companyEffects ??= []).push({id:crypto.randomUUID(),item_id:item.id,name:item.name,
    until:use.until,stay:stay?.id,effects:structuredClone(effects),uses:use.until === "uses" ? use.uses : undefined});
  progressionLog(s,"Использован расходник: "+item.name,effectLabels(effects.map((effect) => ({...effect,row,label:item.name}))).join(" · "));
}
register("useCompanyItem","company",(s,p) => startCompanyEffect(s,byId(s.company.inventory,p.stack)));
register("endCompanyEffect","master",(s,p) => {
  const row = byId(s.engine.companyEffects || [],p.id);
  requireThat(!row.ended,"Эффект уже завершён");
  row.ended = true;
});
function updateCompanyEffects(previous,s) {
  if (!progressionEnabled(s)) return;
  for (const row of s.engine.companyEffects || []) {
    if (row.ended) continue;
    if (row.until === "travel" && s.journey) row.travelStarted = true;
    if (row.until === "stay" && currentStay(s)?.id !== row.stay ||
      row.until === "travel" && (previous.journey || row.travelStarted) && !s.journey ||
      row.until === "adventure" && previous.engine.phase !== "adventure" && s.engine.phase === "adventure") row.ended = true;
  }
}
function validateCollectiveUse(use) {
  if (!use) return;
  requireThat(atlasEffectExpiry.includes(use.until),"Выберите окончание эффекта");
  if (use.until === "uses") integer(use.uses,1,1000);
  if (use.conditions) validateEffects([{kind:"manual",description:"Условия",conditions:use.conditions}]);
}
function progressionLog(s,title,text = "") {
  (s.journal ??= []).unshift({id:crypto.randomUUID(),kind:"company",title,text,day:s.company.day,year:s.company.year});
}
function recipeAccessEffect(s,hero,recipe) {
  return activeProgressionEffects(s,{hero,activity:"craft",profession:recipe.profession_id},["unlock_recipe"],
    {nonconsuming:true}).some((e) => e.target === recipe.id);
}
function hasProgressionUnlock(s,ctx,kind,id) {
  return activeProgressionEffects(s,ctx,[kind],{nonconsuming:true}).some((e) => e.target === id);
}
function rollProgressionCheck(s,hero,params,context) {
  const effects = activeProgressionEffects(s,{hero,stat:params.stat || skills[params.skill],skill:params.skill,...context},
    ["check","advantage","disadvantage"]);
  const modified = progressionCheck(profile(s,hero),params,effects);
  const roll = ability(modified.actor,modified.modifiers);
  consumeProgressionEffects(effects);
  return {...roll,effectSources:effectLabels(effects)};
}
