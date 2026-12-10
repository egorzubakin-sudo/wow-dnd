const rulebook = /*BUNDLED_RULES*/ null;
const demoPack = /*BUNDLED_DEMO*/ null;
function economy(s) {
  const e = foundation(s);
  for (const k of ["items", "recipes", "ingredients", "loot", "projects"])
    e[k] ??= [];
  e.professions ??= structuredClone(rulebook.professions);
  const defaults = new Map(rulebook.professions.map((p) => [p.id, p]));
  for (const p of e.professions) {
    const standard = defaults.get(p.id);
    if (p.desc != null) p.description ??= p.desc;
    for (const field of [
      "description",
      "summary",
      "special",
      "kind",
      "icon",
      "tools",
      "skill",
      "source",
    ])
      if (p[field] == null && standard?.[field] != null)
        p[field] = structuredClone(standard[field]);
  }
  e.gathering ??= structuredClone(rulebook.gathering);
  for (const stack of s.company.inventory || []) {
    if (stack.item_id) continue;
    stack.item_id = "legacy-" + stack.id;
    e.items.push({
      id: stack.item_id,
      name: stack.name,
      category: stack.category,
      quality: stack.quality,
      icon: stack.icon,
      image: stack.image,
      desc: stack.desc,
      hidden: stack.hidden,
      value_gp: 0,
    });
  }
  return e;
}
function byId(rows, id) {
  const x = rows.find((r) => r.id === id);
  requireThat(x, "Не найдена запись " + id);
  return x;
}
function learnedProfession(profile, id) {
  return !profile.professionsLimited || profile.professions.includes(id);
}
function eligibleProfession(s, h, id) {
  const p = byId(economy(s).professions, id);
  return (
    !p.archived && learnedProfession(h, id) &&
    (!p.skill || !!h.skills[p.skill]) &&
    (!p.tools?.length || p.tools.some((t) => h.tools.includes(t)))
  );
}
function deposit(s, item_id, owner, qty, extra = {}, allowPending = false) {
  integer(qty, 1);
  const item = byId(economy(s).items, item_id),
    bag = s.company.inventory;
  requireThat(!item.original || !extra.properties, "Книжный предмет сохраняет исходные свойства");
  const existing = bag.find(
    (x) =>
      x.item_id === item_id &&
      x.owner === owner &&
      !x.properties &&
      !extra.properties &&
      !!x.hidden === !!(extra.hidden ?? item.hidden),
  );
  if (!progressionEnabled(s) && existing && item.stackable !== false) {
    existing.qty = integer(existing.qty + qty);
    return;
  }
  const base = item.base_item_id && byId(s.engine.items, item.base_item_id);
  const snapshot = base ? {
    rules: structuredClone(base.rules),
    craftedTraits: (item.craft_properties || []).map((id) => structuredClone(byId(s.engine.craftProperties, id))),
  } : {};
  if (progressionEnabled(s)) return storeInventoryStack(s,{...item,...snapshot,...extra,item_id},qty,owner,{allowPending});
  if (item.stackable === false || extra.properties) {
    requireThat(
      qty <= 1000,
      "Слишком много индивидуальных экземпляров за операцию",
    );
    for (let i = 0; i < qty; i++)
      bag.push({
        ...item,
        ...snapshot,
        ...extra,
        id: crypto.randomUUID(),
        owner,
        item_id,
        qty: 1,
      });
  } else
    bag.push({
      ...item,
      ...extra,
      id: crypto.randomUUID(),
      owner,
      item_id,
      qty,
    });
}
function take(s, item, owner, amount, visible = () => true) {
  integer(amount, 1);
  const rows = s.company.inventory.filter(
    (x) => x.item_id === item && x.owner === owner && inventoryAvailable(x) && !x.properties && visible(x),
  );
  requireThat(
    rows.reduce((n, x) => n + x.qty, 0) >= amount,
    "Недостаточно материалов",
  );
  for (const row of rows) {
    const use = Math.min(row.qty, amount);
    row.qty -= use;
    amount -= use;
  }
  s.company.inventory = s.company.inventory.filter((x) => x.qty > 0);
}
function grantCatalogItem(s, { item, hero, qty }) {
  requireThat(typeof hero === "string", "Выберите получателя");
  const entry = byId(economy(s).items, item);
  const recipient = hero ? heroOf(s, hero) : null;
  deposit(s, entry.id, recipient ? "member:" + recipient.id : "", qty,{},true);
  (s.journal ??= []).unshift({
    id: crypto.randomUUID(), kind: "item", title: "Выдача: " + entry.name,
    text: (recipient ? recipient.name || recipient.role || "Герой" : "Банк компании") + " · " + qty + " шт.",
    hidden: !!(recipient || entry.hidden), day: s.company.day, year: s.company.year,
  });
}
register("grantCatalogItem", "master", grantCatalogItem);
register("transfer", "hero", (s, p) => {
  const row = byId(s.company.inventory, p.stack),
    from = "member:" + p.hero;
  requireThat(row.owner === from, "Чужая сумка");
  integer(p.qty, 1, row.qty);
  if (p.to) heroOf(s, p.to);
  const owner = p.to ? "member:" + p.to : "";
  if (progressionEnabled(s)) return moveInventoryStack(s,row,p.qty,owner);
  if (owner === from) {
    requireThat(p.qty < row.qty, "Для разделения укажите часть стопки");
    s.company.inventory.push({ ...row, id: crypto.randomUUID(), qty: p.qty });
  } else if (
    p.qty === row.qty &&
    (row.properties || byId(s.engine.items, row.item_id).stackable === false)
  ) {
    row.owner = owner;
    return;
  } else
    deposit(s, row.item_id, owner, p.qty, {
      properties: row.properties,
      hidden: row.hidden,
    });
  row.qty -= p.qty;
  s.company.inventory = s.company.inventory.filter((x) => x.qty);
});
register("gold", "master", (s, p) => {
  const h = profile(s, p.hero);
  integer(p.amount, -1000000000);
  requireThat(
    h.wallet + p.amount >= 0 && s.company.gold >= p.amount,
    "Недостаточно золота",
  );
  h.wallet += p.amount;
  s.company.gold -= p.amount;
});
const gatherChecks = {
  mining:{stat:"str",skill:"Атлетика"}, herbalism:{stat:"wis",skill:"Выживание"},
  fishing:{stat:"dex",skill:"Выживание"}, hunt:{stat:"dex",skill:"Выживание"},
  skinning:{stat:"dex",skill:"Выживание"}, archaeology:{stat:"int",skill:"История"},
  forage:{stat:"wis",skill:"Выживание"},
};
const craftChecks = {
  smithing:"str", leather:"dex", tailor:"dex", jewelry:"dex", engineering:"int",
  alchemy:"int", enchanting:"int", inscription:"int", cooking:"wis",
};
const herbAndOreHarvest = [[1,2],[4,6],[6,8,1],[8,12,2]];
const harvestRanges = {
  mining: herbAndOreHarvest,
  forage: herbAndOreHarvest,
  herbalism: herbAndOreHarvest,
  fishing: [[0,1],[2,4],[4,6,1],[6,8]],
  hunt: [[0,2],[3,5],[5,8,1],[8,12,2]],
  skinning: [[0,1],[2,3],[3,5],[5,6]],
  archaeology: [[0,0],[1,6],[1,6],[1,6]],
};
const economy2014Ore = [[0,1],[2,3],[3,4,1],[4,5,1]];
const economy2014Harvest = {
  mining:economy2014Ore, herbalism:economy2014Ore,
  hunt:[[0,1],[2,4],[3,5,1],[5,7,1]],
  skinning:[[0,1],[2,3],[3,4],[4,5]],
  forage:[[0,0],[1,3],[1,3],[1,3]],
};
function economy2014Active(s) {
  return (s.engine.contentPackages || []).some((pack) =>
    pack.id === "core.economy2014" && pack.version === "3.0.0" && !pack.archived);
}
function gatheredResources(entry) {
  return entry?.loot || (entry?.item_id ? [{item_id:entry.item_id,qty:entry.qty}] : []);
}
function weightedLoot(rows, die) {
  let weight = die(rows.reduce((sum,row) => sum+row.weight,0));
  return rows.find((row) => (weight -= row.weight) <= 0);
}
function harvestTier(check, dc) {
  return check.natural === 20 ? 3 : check.total >= dc+5 ? 2 : check.success ? 1 : 0;
}
function lootQuantity(min, max, die) {
  return min === max ? min : min + die(max-min+1)-1;
}
function takeLoot(row, quantity, rare = false) {
  const qty = Math.min(quantity, row.stock ?? Infinity);
  if (row.stock != null) row.stock -= qty;
  return {item_id:row.item_id,qty,rare};
}
function bulkGather(rows, rule, check, dc, die, items = [], profession = rule.profession_id || "mining", specialHide = false, ranges = harvestRanges[profession], effects = [], isRare = (row) => row.min_margin > 0) {
  const margin = check.total-dc, tier = harvestTier(check,dc);
  const [min,max,extra = 0] = ranges[tier];
  const regular = rows.filter((row) => !isRare(row) &&
    (tier > 0 || row.min_margin === 0 || margin >= row.min_margin));
  const unique = new Set(items.filter((row) => row.stackable === false).map((row) => row.id));
  const rareCount = Math.max(0,(specialHide && tier > 0 ? 1 : extra) + (tier >= 2 ? Math.min(20,effectValue(effects,"rare_quantity")) : 0));
  const rareMargin = tier === 3 || specialHide ? Math.max(margin,5) : margin;
  const chance = effectValue(effects,"rare_chance");
  const rare = rareCount ? rows.filter((row) => isRare(row) && row.min_margin <= rareMargin &&
    (row.rare_chance == null && !chance || die(100) <= Math.max(0,Math.min(100,(row.rare_chance ?? 100)+chance)))) : [];
  const harvest = new Map();
  function pickUnits(pool, count, rare) {
    for (let i=0; i<count; i++) {
      const available = pool.filter((row) => (row.stock == null || row.stock > 0) &&
        (!(rare && (row.min_quantity !== 1 || row.max_quantity !== 1) || unique.has(row.item_id)) || !harvest.has(row.item_id)));
      if (!available.length) break;
      const fresh = available.filter((row) => !harvest.has(row.item_id));
      const row = weightedLoot(fresh.length ? fresh : available,die);
      const quantity = rare && !unique.has(row.item_id) ? lootQuantity(row.min_quantity,row.max_quantity,die) : 1;
      const line = takeLoot(row,quantity,rare);
      if (harvest.has(row.item_id)) {
        const current = harvest.get(row.item_id);
        current.qty += line.qty;
        current.rare ||= rare;
      } else harvest.set(row.item_id,line);
    }
  }
  if (tier > 0 || !rule.no_failure_loot) pickUnits(regular,Math.max(0,lootQuantity(min,max,die)+Math.min(100,effectValue(effects,"loot"))),false);
  pickUnits(rare,rareCount,true);
  return [...harvest.values()];
}
function individualGather(rows, rule, check, dc, die, specialHide, profession) {
  if (!check.success && check.natural !== 20 && rule.no_failure_loot) return [];
  let margin = check.total-dc;
  if (check.natural === 20 || specialHide && check.success) margin = Math.max(5,margin);
  const matches = rows.filter((row) => margin >= row.min_margin &&
    (row.min_margin <= 0 || row.rare_chance == null || die(100) <= row.rare_chance));
  if (!matches.length) return [];
  // Fishing keeps its authored ordinary catch alongside a natural-20 treasure.
  const ordinary = check.natural === 20 && profession === "fishing" ? matches.filter((row) => row.min_margin <= 0) : [];
  const candidates = ordinary.length ? ordinary : matches;
  const best = Math.max(...candidates.map((row) => row.min_margin));
  const row = weightedLoot(candidates.filter((row) => row.min_margin === best),die);
  return [takeLoot(row,lootQuantity(row.min_quantity,row.max_quantity,die),row.min_margin>0)];
}
function archaeologyLoot(e, rows, rule, region, check, dc, bulk, die, effects = []) {
  const tier = harvestTier(check,dc);
  if (!tier) return [];
  const ordinary = rows.filter((row) => row.min_margin <= 0);
  const fragments = ordinary.length ? ordinary : rows.filter((row) => row.min_margin <= check.total-dc &&
    (row.rare_chance == null || die(100) <= row.rare_chance));
  if (!fragments.length) return [];
  const row = weightedLoot(fragments,die);
  const [min,max] = bulk ? harvestRanges.archaeology[tier] : [row.min_quantity,row.max_quantity];
  const fragment = takeLoot(row,Math.max(0,lootQuantity(min,max,die)+Math.min(100,effectValue(effects,"loot"))));
  const origin = row.origin || rule.origin || region.name;
  const base = byId(e.items,fragment.item_id);
  fragment.item_id = base.id + "-" + region.id;
  if (!e.items.some((item) => item.id === fragment.item_id))
    e.items.push({...base,id:fragment.item_id,fragmentOrigin:origin});
  const loot = fragment.qty ? [fragment] : [];
  if (tier >= 2) {
    const magic = tier === 3, id = (magic ? "magic-fragment-" : "ancient-relic-") + region.id;
    if (!e.items.some((item) => item.id === id))
      e.items.push({
        id, name:(magic ? "Магический фрагмент · " : "Целая реликвия · ") + origin,
        quality:"rare", category:"Прочее",
        value_gp:magic ? 0 : e.gathering[(region.tier || 1)-1].rare_gp,
        source:{book:"wow",printed_page:96},
      });
    assignItemIcon(byId(e.items,id));
    loot.push({item_id:id,qty:1,rare:true});
  }
  return loot;
}
const forageActivity = {id:"forage",name:"Собирательство",
  summary:"Общедоступный сбор древесины, волокон и других материалов из региональной таблицы. Профессия не нужна."};
function gatheringRows(s, region, id) {
  return s.engine.loot.filter((row) => row.region_id === region && !row.archived && !row.hidden &&
    (progressionEnabled(s) ? id === "forage" ? row.activity === "forage" :
      id === "skinning" ? row.activity === "carcass" || row.profession_id === "skinning" :
        !row.activity && row.profession_id === id : row.profession_id === id));
}
function huntingHarvest(rows,rule,check,dc,die,items,effects) {
  const itemById = new Map(items.map((item) => [item.id,item]));
  const kind = (row) => row.harvest_kind || itemById.get(row.item_id)?.harvest_kind || (row.min_margin > 0 ? "trophy" : "part");
  const regular = [
    ["meat",[[0,1],[2,3],[3,5],[5,7]]],
    ["hide",[[0,0],[1,2],[2,3],[3,5]]],
    ["part",[[0,0],[1,1],[1,2],[1,2]]],
  ];
  const primary = regular.find(([group]) => rows.some((row) => kind(row) === group && row.min_margin <= 0))?.[0];
  const tier = harvestTier(check,dc);
  const catchAll = regular.flatMap(([group,ranges]) => {
    const pool = rows.filter((row) => kind(row) === group && row.min_margin <= 0);
    if (!pool.length || !tier && group !== "meat") return [];
    if (rule.gathering_profile === "single" || pool.some((row) => row.gathering_profile !== "bulk" &&
      (row.min_quantity !== 1 || row.max_quantity !== 1)))
      return individualGather(pool,rule,check,dc,die,false,"hunt");
    return bulkGather(pool,rule,check,dc,die,items,"hunt",false,ranges,group === primary ? effects.filter((e) => e.kind === "loot") : []);
  });
  return [...catchAll,...bulkGather(rows.filter((row) => kind(row) === "trophy" || row.min_margin > 0),rule,
    check,dc,die,items,"hunt",false,[[0,0],[0,0],[0,0,1],[0,0,2]],effects.filter((e) => e.kind !== "loot"),() => true)];
}
function gatherAttemptUsage(history, start) {
  const counts = new Map();
  for (const row of history) {
    const recorded = Number(row.gatherDay ?? row.day ?? start);
    const day = Number.isSafeInteger(recorded) && recorded > 0 ? recorded : start;
    const key = JSON.stringify([row.hero,row.activity,day]);
    const entry = counts.get(key) || {hero:row.hero,activity:row.activity,day,count:0};
    entry.count++;
    counts.set(key,entry);
  }
  return [...counts.values()];
}
function gatheringAttempts(stay, hero, activity, limit, currentDay, usage) {
  const start = stay.start || currentDay || 1;
  const last = start + stay.days - 1;
  const first = Math.max(start,currentDay ?? start);
  const counts = new Map((usage ?? gatherAttemptUsage(stay.history || [],start))
    .filter((row) => row.hero === hero && row.activity === activity).map((row) => [row.day,row.count]));
  const used = [...counts.values()].reduce((total,count) => total+count,0);
  let day = first, available = null;
  if (limit != null) {
    day = null;
    available = 0;
    for (let date=first; date<=last; date++) {
      const left = Math.max(0,limit-(counts.get(date) || 0));
      available += left;
      if (left && day == null) day = date;
    }
  }
  return {used,available,limit,day,dayUsed:counts.get(day) || 0};
}
function gatheringAvailability(s, p, usage) {
  const t = currentStay(s), e = economy(s), id = p.profession;
  if (!t || e.phase !== "stay") return {reason:"Нужна активная стоянка"};
  const time = remaining(s,p.hero);
  if (!t.region) return {time,reason:"Регион стоянки не определён"};
  const h = profile(s,p.hero), region = byId(e.regions,t.region);
  const carcassAction = progressionEnabled(s) && id === "skinning";
  const forage = progressionEnabled(s) && id === "forage";
  const prof = forage ? forageActivity : (e.professions.find((row) => row.id === id) ||
    (carcassAction ? byId(rulebook.professions,id) : null));
  if (!prof || prof.archived && !carcassAction) return {time,reason:"Профессия отсутствует или архивирована"};
  const table = gatheringRows(s,t.region,id);
  const unlocked = !table.some((row) => row.requires_unlock) ||
    hasProgressionUnlock(s,{hero:p.hero,activity:id,profession:id},"unlock_activity",id);
  const canOpen = table.filter((row) => !row.requires_unlock || unlocked);
  const supported = canOpen.filter((row) => !row.required_tool_id || s.company.inventory.some((item) =>
    item.item_id === row.required_tool_id && item.owner === "member:"+p.hero && item.qty > 0 && !item.hidden && !item.pending &&
    (!item.installed || item.installed.kind === "gear")));
  const pool = supported.length ? supported : table;
  const limits = pool.map((row) => row.attempts ?? (forage ? 2 : Infinity));
  const limit = limits.length ? Math.min(...limits) : (forage ? 2 : Infinity);
  const attempts = gatheringAttempts(t,p.hero,id,Number.isFinite(limit) ? limit : null,s.company.day,usage);
  const defaultHours = forage ? 2 : 1;
  const costs = pool.map((row) => row.hours || defaultHours);
  const hours = id === "skinning" ? 1/6 : costs.length ? Math.max(...costs) : defaultHours;
  const mixed = new Set(limits).size > 1 || id !== "skinning" && new Set(costs).size > 1;
  const status = {time,attempts,hours,mixed};
  const learnedId = carcassAction ? "hunt" : id;
  if (!forage && !learnedProfession(h,learnedId)) return {...status,reason:"Изучите профессию «"+
    (e.professions.find((row) => row.id === learnedId)?.name || prof.name)+"»"};
  if (!forage && !carcassAction && prof.skill && !h.skills[prof.skill])
    return {...status,reason:"Нужно владение навыком «"+prof.skill+"»"};
  if (!forage && (carcassAction || prof.tools?.length) && !prof.tools?.some((tool) => h.tools.includes(tool)))
    return {...status,reason:prof.tools?.length ? "Нужно владение инструментом: "+prof.tools.join(" или ") :
      "Мастер должен указать необходимый инструмент для разделки"};
  if (!table.length) return {...status,reason:"В регионе нет таблицы этого занятия"};
  if (!canOpen.length) return {...status,reason:"Нужен эффект, открывающий это занятие"};
  if (!supported.length) {
    const names = [...new Set(canOpen.map((row) => e.items.find((item) => item.id === row.required_tool_id && !item.hidden)?.name).filter(Boolean))];
    return {...status,reason:names.length ? "Нужно иметь в личных сумках или экипировать: "+names.join(" или ") : "Нужно подходящее снаряжение"};
  }
  const rows = supported.filter((row) => row.stock == null || row.stock > 0);
  if (!rows.length) return {...status,reason:"Запасы ресурсов исчерпаны"};
  if (attempts.day == null) return {...status,reason:"Попытки исчерпаны на оставшиеся дни стоянки"};
  let carcass, dc = supported[0].dc ?? region.dc;
  if (id === "skinning") {
    const choices = (t.carcasses || []).filter((row) => !row.used);
    if (!choices.length) return {...status,reason:"Туша недоступна. Мастер может зарегистрировать новую"};
    const rank = carcassAction ? recipeRank(s,h,"hunt") : bv(h);
    const carcasses = choices.filter((row) => rank >= (row.kind === "dragon" ? 5 : row.kind === "fiend" ? 3 : 2));
    if (!carcasses.length) return {...status,reason:"Для этих туш нужен ранг охоты "+Math.min(...choices.map((row) => row.kind === "dragon" ? 5 : row.kind === "fiend" ? 3 : 2))};
    carcass = p.carcass ? carcasses.find((row) => row.id === p.carcass) : carcasses[0];
    if (!carcass) return {...status,reason:"Выберите доступную тушу"};
    status.carcasses = carcasses;
    dc = e.gathering[carcass.cr > 20 ? 4 : carcass.cr >= 17 ? 3 : carcass.cr >= 11 ? 2 : carcass.cr >= 5 ? 1 : 0].dc;
  }
  if (time < roundedHours(hours)) return {...status,reason:"Недостаточно времени стоянки"};
  return {...status,t,e,h,region,prof,supported,rows,rule:supported[0],carcass,carcassAction,dc};
}
function gatheringDetails(s, p, usage) {
  const details = gatheringAvailability(s,p,usage);
  requireThat(!details.reason,details.reason);
  requireThat(p.profession !== "skinning" || p.carcass,"Выберите тушу");
  const {h,rule,prof,dc,carcassAction} = details, id = p.profession;
  const effects = activeEffects(s).filter((e) => e.profession === id);
  const heroProfile = {
    ...h,
    bonus:
      (h.bonus || 0) +
      effects.reduce((total, effect) => total + (effect.bonus || 0), 0),
  };
  const modifiers = {
    ...(gatherChecks[id] || { skill:rule.skill || "Выживание" }),
    ...(rule.check_stat ? { stat:rule.check_stat, skill:rule.skill || gatherChecks[id]?.skill } : {}),
    tool: prof.tools?.find((tool) => h.tools.includes(tool)),
    dc,
    mode: effects.some((effect) => effect.advantage) ? "adv" : "normal",
  };
  const bonuses = activeProgressionEffects(s,{hero:p.hero,activity:id,profession:carcassAction ? "hunt" : id,
    stat:modifiers.stat,skill:modifiers.skill},["check","advantage","disadvantage","loot","rare_chance","rare_quantity"]);
  const adjusted = progressionCheck(heroProfile,modifiers,bonuses);
  return {...details,bonuses,modifiers:adjusted.modifiers,heroProfile:adjusted.actor};
}
function gather(s, p, die = dice) {
  const id = p.profession;
  const {
    bonuses, t, attempts,
    e,
    rows,
    supported,
    rule,
    prof,
    region,
    hours,
    dc,
    carcass,
    modifiers,
    heroProfile,
  } = gatheringDetails(s, p);
  if (carcass) carcass.used = true;
  spend(s, p.hero, hours, id);
  const check = ability(heroProfile, modifiers, die);
  e.rolls.unshift({
    ...check,
    hero: p.hero,
    label: prof.name,
    showDC: t.showDC !== false,
    effectSources:effectLabels(bonuses),
  });
  const tier = harvestTier(check,dc);
  const bulk = Object.hasOwn(harvestRanges,id) && (rule.gathering_profile === "bulk" ||
    !rule.gathering_profile && supported.every((row) => row.min_margin > 0 ||
      row.min_quantity === 1 && row.max_quantity === 1));
  const specialHide = carcass && ["dragon","fiend"].includes(carcass.kind);
  const treasureRows = id === "fishing" && tier === 3 ? rows.filter((row) => row.treasure_id &&
    e.items.some((item) => item.id === row.treasure_id && !item.archived)) : [];
  const treasure = treasureRows.length ? weightedLoot(treasureRows,die).treasure_id : "";
  const updatedRanges = economy2014Active(s) && Object.hasOwn(economy2014Harvest,id) && economy2014Harvest[id];
  const modernHunt = updatedRanges && id === "hunt" && bulk;
  const resultIsRare = (row) => row.min_margin > 0 ||
    (modernHunt && (row.harvest_kind === "trophy" || e.items.some((item) => item.id === row.item_id && item.harvest_kind === "trophy")));
  const loot = id === "archaeology" ? archaeologyLoot(e,rows,rule,region,check,dc,bulk,die,bonuses) :
    modernHunt || updatedRanges && id === "forage" ?
      bulkGather(rows,rule,check,dc,die,e.items,id,false,updatedRanges,id === "forage" ? [] : bonuses,resultIsRare) :
    id === "hunt" && !updatedRanges && progressionEnabled(s) ? huntingHarvest(rows,rule,check,dc,die,e.items,bonuses) :
    bulk ? bulkGather(rows,rule,check,dc,die,e.items,id,specialHide,updatedRanges || undefined,bonuses) :
      individualGather(rows,rule,check,dc,die,specialHide,id);
  if (treasure && !loot.some((row) => row.item_id === treasure)) {
    // A separate table row for the treasure can limit its availability.
    const dedicated = supported.filter((row) => row.item_id === treasure);
    const available = dedicated.filter((row) => row.stock == null || row.stock > 0);
    if (available.length) loot.push(takeLoot(weightedLoot(available,die),1,true));
    else if (!dedicated.length) loot.push({item_id:treasure,qty:1,rare:true});
  }
  for (const row of loot) deposit(s,row.item_id,"member:"+p.hero,row.qty,{},true);
  consumeProgressionEffects(bonuses);
  Object.assign(t.history.at(-1),{gatherDay:attempts.day,loot,...(!loot.length && rule.fail_text ? {result:rule.fail_text} : {})});
}
register("gather", "hero", (s, p) => gather(s, p));
function facilities(s, r) {
  const stay = currentStay(s);
  return !!stay && (!r.service || facilityLevel(s, r.service) >= (r.facility_rank || 1)) &&
    (!r.locations?.length || r.locations.includes(stay.location));
}
function recipeKnown(s, h, r) {
  return h.recipes.includes(r.id) || activeEffects(s).some((effect) => effect.recipes?.includes(r.id)) ||
    (r.basic && learnedProfession(h, r.profession_id) && recipeRank(s, h, r.profession_id) >= (r.rank || 2));
}
function recipeRank(s, h, profession) {
  return s.engine.requireTrainer ? Math.min(bv(h), h.trained?.[profession] || 2) : bv(h);
}
function learnRecipe(s, hero, id) {
  const recipe = byId(economy(s).recipes, id), h = profile(s, hero);
  requireThat(!recipe.archived, "Рецепт в архиве");
  if (!h.recipes.includes(id)) h.recipes.push(id);
}
register("recipeKnowledge", "master", (s, p) => {
  const h = profile(s, p.hero);
  if (p.forget) {
    requireThat(h.recipes.includes(p.recipe), "Этот рецепт не изучен лично");
    h.recipes = h.recipes.filter((id) => id !== p.recipe);
  } else learnRecipe(s, p.hero, p.recipe);
});
register("learnBlueprint", "hero", (s, p) => {
  const stack = byId(s.company.inventory, p.stack);
  requireThat(stack.owner === "member:" + p.hero && stack.qty > 0 && !stack.hidden && inventoryAvailable(stack), "Чертёж должен быть в личных сумках");
  const item = byId(economy(s).items, stack.item_id);
  requireThat(item.blueprint_recipe_id && !item.archived && !item.hidden, "Чертёж недоступен");
  const recipe = byId(s.engine.recipes, item.blueprint_recipe_id);
  const output = byId(s.engine.items, recipe.item_id);
  requireThat(!recipe.hidden && !output.hidden && !output.archived, "Рецепт недоступен");
  requireThat(!recipeKnown(s, profile(s, p.hero), recipe), "Рецепт уже известен");
  learnRecipe(s, p.hero, recipe.id);
  if (--stack.qty === 0) s.company.inventory = s.company.inventory.filter((row) => row.id !== stack.id);
});
function canCraft(s, hero, r) {
  const h = profile(s, hero);
  if (r.conditionsUnavailable || !meetsConditions(s, hero, r.conditions)) return false;
  if (
    !(r.equipment || []).every((id) =>
      s.company.inventory.some(
        (x) => x.owner === "member:" + hero && x.item_id === id && x.qty > 0 && !x.pending &&
          (!x.installed || x.installed.kind === "gear"),
      ),
    )
  )
    return false;
  return (
    recipeRank(s, h, r.profession_id) >= (r.rank || 2) &&
    eligibleProfession(s, h, r.profession_id) &&
    (recipeKnown(s, h, r) || recipeAccessEffect(s,hero,r)) &&
    (r.tools || []).every((t) => h.tools.includes(t)) &&
    facilities(s, r)
  );
}
function projectQuote(s, p) {
  const e = economy(s),
    h = profile(s, p.hero),
    r = byId(e.recipes, p.recipe),
    owner = "member:" + p.hero;
  integer(p.qty, 1, 1000);
  const bonuses = activeProgressionEffects(s,{hero:p.hero,activity:"craft",profession:r.profession_id},["craft_time","craft_gold"]);
  const effect = campEffect(s, r),
    cost = tradeMoney(
      ((r.gold || 0) * p.qty * (100 - (effect.discount || 0)) * (100 - effectPercent(bonuses,"craft_gold"))) / 10000,
    ),
    work = Math.max(
      1,
      Math.ceil(
        (integer(r.hours * p.qty, 1) * (100 - (effect.speed || 0)) * (100 - effectPercent(bonuses,"craft_time"))) / 10000,
      ),
    );
  const credit = tradeMoney(p.credit ?? 0);
  requireThat(credit <= cost, "Избыток абстрактных ресурсов");
  const resource = credit ? byId(e.items, p.resource) : null;
  let resourceQty = 0;
  if (resource) {
    requireThat(
      resource.value_gp > 0 && resource.profession_id === r.profession_id,
      "Неподходящие абстрактные ресурсы",
    );
    const unit = Math.round(tradeMoney(resource.value_gp)*100);
    resourceQty = Math.round(credit*100)/unit;
    requireThat(Number.isInteger(resourceQty), "Нужны целые единицы ресурса");
  }
  const reserve = e.ingredients
    .filter((i) => i.recipe_id === r.id)
    .map((i) => ({ item: i.item_id, qty: i.quantity * p.qty }));
  if (resource)
    reserve.push({ item: resource.id, qty: resourceQty });
  const needed = new Map();
  for (const line of reserve)
    needed.set(line.item, (needed.get(line.item) || 0) + line.qty);
  const materials = [...needed].map(([item, qty]) => ({
    item,
    qty,
    have: s.company.inventory
      .filter((x) => x.owner === owner && x.item_id === item && inventoryAvailable(x) && !x.properties)
      .reduce((sum, x) => sum + x.qty, 0),
  }));
  return { r, cost: tradeMoney(cost-credit), work, reserve, materials, wallet: h.wallet, bonuses };
}
function qualifiedProjectWorker(s,hero,project) {
  const h = profile(s,hero);
  return eligibleProfession(s,h,project.recipe.profession_id) ||
    !!(project.legacyWorkerProfession && eligibleProfession(s,h,project.legacyWorkerProfession));
}
function startProject(s, p) {
  const { r, cost, work, reserve, materials, wallet, bonuses } = projectQuote(s, p);
  requireThat(
    canCraft(s, p.hero, r),
    "Проверьте рецепт, ранг, владения и инфраструктуру",
  );
  requireThat(
    wallet >= cost && remaining(s, p.hero) > 0,
    "Недостаточно золота или времени",
  );
  requireThat(
    materials.every((line) => line.have >= line.qty),
    "Недостаточно материалов",
  );
  for (const line of reserve) take(s, line.item, "member:" + p.hero, line.qty);
  profile(s, p.hero).wallet = tradeMoney(wallet-cost);
  consumeProgressionEffects(bonuses);
  const project = {
    id: crypto.randomUUID(),
    hero: p.hero,
    name: r.name,
    recipe: structuredClone(r),
    cost,
    effectSources:effectLabels(bonuses),
    reserve,
    left: work,
    work,
    qty: p.qty,
    status: "active",
    contributors: [],
  };
  s.engine.projects.push(project);
  return project;
}
register("project", "hero", (s, p) => startProject(s, p));
register("craft", "hero", (s, p) => {
  const project = startProject(s, p);
  if (project.left <= remaining(s, p.hero))
    commands
      .get("work")
      .run(s, { hero: p.hero, project: project.id, hours: project.left });
});

register("work", "hero", (s, p) => {
  const j = byId(economy(s).projects, p.project);
  requireThat(
    j.status === "active" &&
      facilities(s, j.recipe) &&
      qualifiedProjectWorker(s,p.hero,j),
    "Работа недоступна",
  );
  integer(p.hours, 1, j.left);
  spend(s, p.hero, p.hours, j.name);
  j.left -= p.hours;
  j.contributors.push({ hero: p.hero, hours: p.hours });
  if (!j.left) finishOutput(s, j);
});
register("cancelProject", "hero", (s, p) => {
  const j = byId(economy(s).projects, p.project);
  requireThat(j.hero === p.hero && j.status === "active", "Проект недоступен");
  const rate = s.engine.refund ?? 1;
  for (const l of j.reserve) {
    const qty = Math.floor(l.qty * rate);
    if (qty) deposit(s, l.item, "member:" + j.hero, qty,{},true);
  }
  const h = profile(s,j.hero);
  const refund = Math.floor(Math.round(j.cost*100)*rate)/100;
  h.wallet = tradeMoney(h.wallet+refund);
  j.status = "cancelled";
});
register("demo", "master", (s) => {
  const e = adventure(s);
  requireThat(!e.demo, "Пример уже установлен");
  for (const [k, rows] of Object.entries(demoPack)) {
    const target =
      k === "errands"
        ? s.contracts
        : k === "achievements"
          ? ((s.portal ??= {}).achievements ??= [])
          : e[k];
    for (const row of normalizeProgressionRows(s,k,rows)) {
      requireThat(
        !target.some((x) => x.id === row.id),
        "Конфликт ID " + row.id,
      );
      target.push(structuredClone(row));
    }
  }
  e.demo = true;
});
