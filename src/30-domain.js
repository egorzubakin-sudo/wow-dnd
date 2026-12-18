const conditionCatalogs = [["profession","professions"],["item","items"],["recipe","recipes"],
  ["equipment","items"],["collective_item","items"],["faction","factions"],["npc","people"],["achievement","achievements"],["quest","contracts"],["option","solutions"]];
function meetsConditions(s, hero, c = {}) {
  const h = profile(s, hero),
    m = heroOf(s, hero),
    e = s.engine;
  if (
    (c.race && c.race !== (h.race || m.race)) ||
    (c.class && c.class !== (h.class || m.class)) ||
    (c.level && c.level > h.level)
  )
    return false;
  if (
    (c.skill && !h.skills[c.skill]) ||
    (c.recipe && !h.recipes.includes(c.recipe) &&
      !e.recipes?.some((row) => row.id === c.recipe && !row.archived && recipeKnown(s,h,row))) ||
    (c.profession && !eligibleProfession(s, h, c.profession))
  )
    return false;
  if (c.item && s.company.inventory.filter((i) => (i.owner || "") === (c.company_item ? "" : "member:"+hero) &&
    i.item_id === c.item && !i.hidden && inventoryAvailable(i)).reduce((total,row) => total+row.qty,0) < (c.item_quantity || 1)) return false;
  if (c.tool && !h.tools.includes(c.tool) ||
    c.profession_rank && (!c.profession || recipeRank(s,h,c.profession) < c.profession_rank) ||
    c.equipment && !s.company.inventory.some((row) => row.owner === "member:"+hero && row.installed?.kind === "gear" && row.item_id === c.equipment && !row.hidden) ||
    c.camp_upgrade && !s.company.talents?.[c.camp_upgrade] ||
    c.effect && !(s.engine.companyEffects || []).some((row) => !row.ended && row.effects.some((e) => e.kind === c.effect)) ||
    c.collective_item && !(s.engine.companyEffects || []).some((row) => !row.ended && row.item_id === c.collective_item)) return false;
  if (
    c.faction &&
    (s.factions.find((f) => f.id === c.faction)?.repPoints ?? -Infinity) <
      (c.rep || 0)
  )
    return false;
  if (
    (c.npc && !h.contacts?.includes(c.npc)) ||
    (c.achievement &&
      !s.portal.achievements?.some(
        (a) =>
          a.id === c.achievement &&
          a.grants?.some((g) => g.recipient === "hero:" + hero),
      ))
  )
    return false;
  if (c.phase && c.phase !== s.engine.phase) return false;
  if (
    c.quest &&
    !e.completions.some((r) => r.hero === hero && r.quest === c.quest && r.success !== false && (!c.option || r.option === c.option)) &&
    (c.option || !s.contracts.some((r) => r.id === c.quest && r.status === "done"))
  )
    return false;
  return true;
}
function adventure(s) {
  const e = economy(s);
  for (const k of ["solutions", "rewards", "completions", "sessions"])
    e[k] ??= [];
  return e;
}
function questOnCooldown(s,q,hero) {
  const t = currentStay(s);
  return s.engine.completions.some(r =>
    (r.hero === hero || q.recipient === "company" && r.success !== false) && r.quest === q.id &&
    (q.repeat === "stay" ? r.stay === t?.id : q.repeat === "day" ? r.day === s.company.day :
      q.period ? s.company.day - r.day < q.period : true));
}
function questBlock(s,q,hero) {
  adventure(s);
  const t = currentStay(s);
  if (!hero) return "Выберите героя";
  if (q.hidden || q.archived || q.type === "delivery" ||
      ["locked","done","failed","cancelled","paused","draft"].includes(q.status)) return "Задание закрыто";
  if (q.hero_id && q.hero_id !== hero) return "Для другого героя";
  if (q.companyPending || pendingErrands(s,q.recipient === "company" ? null : hero).some(r => r.quest === q.id))
    return "На рассмотрении";
  if (q.companyCooldown || questOnCooldown(s,q,hero))
    return q.repeat === "stay" ? "До следующей стоянки" : q.repeat === "day" ? "До завтра" :
      q.period ? "Повтор через " + q.period + " дн. после попытки" : "Попытка использована";
  if (q.type === "local" && (!t || s.engine.phase !== "stay")) return "Нужна стоянка";
  if (q.phase && q.phase !== s.engine.phase) return "Другая фаза кампании";
  if (q.location && q.location !== (t?.location || s.company.location)) return "В другом месте";
  if (q.region_id && q.region_id !== (t?.region || regionAt(s,(s.nodes || []).find(n => n.id === s.company.location))?.id))
    return "В другом регионе";
  if (q.conditionsUnavailable || !meetsConditions(s,hero,q.conditions || {})) return "Не выполнены условия";
  return "";
}
function questAvailable(s,q,hero) {
  return !questBlock(s,q,hero);
}
function questOptionAllowed(s,q,hero,o) {
  return o.quest_id === q.id && !o.hidden && !o.archived && !o.conditionsUnavailable &&
    (!o.requires_unlock || hasProgressionUnlock(s,{hero,activity:"quest",faction:q.faction,event:o.event_tag},"unlock_option",o.id)) &&
    meetsConditions(s,hero,o.conditions);
}
function grant(s, r, hero) {
  const h = hero ? profile(s, hero) : null;
  if (r.type === "profession") {
    requireThat(hero, "Укажите героя для обучения");
    grantProfession(s,hero,r.profession_id);
    return;
  }
  if (r.type === "recipe") {
    requireThat(hero, "Укажите героя, которому достанется рецепт");
    learnRecipe(s, hero, r.recipe_id);
    return;
  }
  if (r.type === "item") {
    const item = byId(economy(s).items, r.item_id);
    deposit(
      s,
      r.item_id,
      hero ? "member:" + hero : "",
      integer(r.quantity, 1),
      { hidden: !!(r.secret || item.hidden) },true,
    );
    return;
  }
  if (r.type === "gold") {
    integer(r.amount, 0);
    if (h) h.wallet += r.amount;
    else s.company.gold += r.amount;
    return;
  }
  if (r.type === "rep") {
    const f = byId(s.factions, r.faction);
    integer(r.amount, -100000);
    const effects = r.amount > 0 ? activeProgressionEffects(s,{hero,activity:"reward",faction:r.faction},["reputation"]) : [];
    const amount = Math.round(r.amount*(100 + effectPercent(effects,"reputation"))/100);
    f.repPoints = Math.max(-6000,Math.min(42999,(f.repPoints || 0)+amount));
    consumeProgressionEffects(effects);
    return;
  }
  if (r.type === "contact") {
    byId(s.portal.people, r.npc);
    requireThat(h, "Нужен герой");
    h.contacts ??= [];
    if (!h.contacts.includes(r.npc)) h.contacts.push(r.npc);
    return;
  }
  if (r.type === "discover") {
    byId(s.nodes, r.node).visibility = "known";
    return;
  }
  if (r.type === "achievement") {
    const a = byId(s.portal.achievements, r.achievement);
    a.grants ??= [];
    const recipient = hero ? "hero:" + hero : "company";
    if (achievementGrantAllowed(a, recipient)) {
      const date = "День " + s.company.day;
      a.grants.push({
        recipient,
        date,
        name: hero ? heroOf(s, hero).name : s.company.name,
        recipientHidden: hero ? !!heroOf(s, hero).hidden : false,
      });
      if (!hero) {
        a.earned = true;
        a.earnedDate = date;
      }
    }
    return;
  }
  requireThat(false, "Неизвестная награда");
}
const errandModes = { check: "Проверка навыка", certain: "Гарантированный результат", master: "Решает мастер" };
function errandMode(option) {
  return option.mode || (option.encounter ? "master" : "check");
}
function pendingErrands(s, hero) {
  return (s.engine.companionRequests || []).filter((row) =>
    row.kind === "errand" && row.status === "pending" && (!hero || row.hero === hero));
}
function errandCost(s, q, hero, option = {}) {
  const policy = {...q,...Object.fromEntries(Object.entries(option).filter(([,value]) => value != null))};
  const cost = { hours: policy.hours ?? (q.type === "local" ? 1 : 0), gold: policy.cost_gold || 0, item: policy.cost_item_id, qty: policy.cost_quantity || 0 };
  const reasons = [];
  if (remaining(s, hero) < cost.hours) reasons.push("Недостаточно времени");
  if (profile(s, hero).wallet < cost.gold) reasons.push("Недостаточно золота");
  if (cost.item && s.company.inventory.filter((row) => row.owner === "member:" + hero && inventoryAvailable(row) &&
      row.item_id === cost.item && !row.properties && !row.hidden).reduce((sum, row) => sum + row.qty, 0) < cost.qty)
    reasons.push("Не хватает предметов");
  return { ...cost, reasons };
}
const errandRewardTargets = {
  item: ["item_id", (s) => s.engine.items],
  rep: ["faction", (s) => s.factions],
  contact: ["npc", (s) => s.portal.people],
  discover: ["node", (s) => s.nodes],
  achievement: ["achievement", (s) => s.portal.achievements],
  recipe: ["recipe_id", (s) => s.engine.recipes],
  profession: ["profession_id", (s) => s.engine.professions],
};
function validateErrandReward(s, reward) {
  requireThat(["success", "failure"].includes(reward.when), "Укажите исход для награды");
  if (reward.hero_id) heroOf(s,reward.hero_id);
  if (reward.recipient === "company") requireThat(!["recipe","contact","profession"].includes(reward.type), "Для этой награды нужен герой");
  if (reward.type === "gold") integer(reward.amount, 0);
  else {
    requireThat(Object.hasOwn(errandRewardTargets, reward.type), "Неизвестная награда");
    const [field, rows] = errandRewardTargets[reward.type];
    requireThat((rows(s) || []).some((row) => row.id === reward[field]), "Запись для награды отсутствует в справочнике");
  }
  if (reward.type === "item") integer(reward.quantity, 1);
  if (reward.type === "rep") integer(reward.amount, -100000, 100000);
}
register("errand", "master", (s, p) => {
  const e = adventure(s), id = p.id || crypto.randomUUID();
  requireThat(p.title?.trim() && Array.isArray(p.options), "Нужны название и варианты");
  const prior = s.contracts.find((row) => row.id === id);
  requireThat(prior?.type !== "delivery" && p.type !== "delivery", "Поставки настраиваются отдельно");
  const q = {
    id, title: p.title.trim(), type: prior ? prior.type : p.type || "local", desc: p.desc, region_id: p.region_id,
    hours: integer(p.hours, 0), repeat: p.repeat, period: p.period || 0,
    conditions: p.conditions || {}, status: p.status ?? prior?.status ?? "available",
  };
  for (const key of ["location", "giver", "faction", "hidden", "cost_gold", "cost_item_id", "cost_quantity", "allow_proposal", "recipient", "hero_id", "phase"])
    if (Object.hasOwn(p, key)) q[key] = p[key];
  for (const [key, rows] of [["location",s.nodes],["giver",s.portal.people],["faction",s.factions],
    ["region_id",e.regions],["cost_item_id",e.items]])
    if (q[key]) byId(rows || [], q[key]);
  if (q.cost_item_id) integer(q.cost_quantity, 1);
  if (q.cost_gold != null) integer(q.cost_gold, 0);
  requireThat(!q.repeat || ["once","day","stay","period"].includes(q.repeat), "Некорректная периодичность");
  if (q.repeat === "period") integer(q.period, 1);
  if (prior) Object.assign(prior, q);
  else {
    const gold = integer(p.successGold ?? 0);
    s.contracts.push({ ...q, rewards: gold ? [{type:"gold",amount:gold,when:"success",recipient:q.recipient}] : [] });
  }
  for (const o of p.options) {
    const mode = errandMode(o);
    requireThat(o.name?.trim() && Object.hasOwn(errandModes, mode), "Проверьте вариант");
    if (mode === "check") {
      requireThat(o.skill ? Object.hasOwn(skills, o.skill) : Object.hasOwn(stats,o.stat) || craftChecks[o.profession_id], "Выберите навык");
      integer(o.dc, 0, 100);
    }
    requireThat(!o.roll_mode || ["normal","adv","dis"].includes(o.roll_mode), "Неизвестный режим броска");
    if (o.hours != null) integer(o.hours,0);
    if (o.cost_gold != null) integer(o.cost_gold,0);
    if (o.cost_item_id) {
      byId(e.items,o.cost_item_id);
      integer(o.cost_quantity,1);
    }
    const existing = o.id && e.solutions.find((row) => row.id === o.id && row.quest_id === id);
    const key = existing?.id || crypto.randomUUID();
    const fields = {name:o.name.trim(), skill:o.skill, stat:o.stat, tool:o.tool, dc:o.dc,
      success:o.success, failure:o.failure, secret:!!o.secret,
      ...Object.fromEntries(["description","profession_id","roll_mode","conditions","hours","cost_gold","cost_item_id","cost_quantity","outcome","hidden"].filter((k) => Object.hasOwn(o,k)).map((k) => [k,o[k]]))};
    const { rewards, gold } = o;
    if (existing) Object.assign(existing, fields, {mode});
    else e.solutions.push({ ...fields, mode, id:key, quest_id:id });
    if (rewards != null) {
      requireThat(Array.isArray(rewards), "Ожидался список наград");
      for (const reward of rewards) validateErrandReward(s, reward);
      e.rewards = e.rewards.filter((row) => row.solution_id !== key);
      for (const reward of rewards) {
        const id = validId(reward.id) ? reward.id : crypto.randomUUID();
        requireThat(!e.rewards.some((row) => row.id === id), "ID награды уже используется");
        e.rewards.push({ ...reward, id, solution_id:key });
      }
    } else if (gold != null) {
      const reward = e.rewards.find((row) => row.solution_id === key && row.when === "success" && row.type === "gold");
      if (reward) reward.amount = integer(gold);
      else if (gold) e.rewards.push({ id:crypto.randomUUID(), solution_id:key, type:"gold", amount:integer(gold), when:"success" });
    }
  }
});
function finishErrand(s, entry, success, result, rewards) {
  const granted = rewards.filter((row) => row.when === (success ? "success" : "failure"));
  for (const reward of granted)
    grant(s, reward, reward.recipient === "company" ? "" : reward.hero_id || entry.hero);
  const quest = byId(s.contracts,entry.quest);
  if (success && quest.recipient === "company" && (!quest.repeat || quest.repeat === "once")) quest.status = "done";
  const text = result || (success ? "Поручение выполнено" : "Поручение не удалось");
  adventure(s).completions.push({
    hero:entry.hero, quest:entry.quest, option:entry.option, stay:entry.stay, day:entry.day,
    year:entry.year, success, result:text, rewards:granted,
    ...(entry.id ? {requestId:entry.id} : {choice:entry.choice}),
  });
  (s.journal ??= []).unshift({
    id: crypto.randomUUID(), kind: "contract", title: entry.title, text, hidden: true,
    day: s.company.day, year: s.company.year,
  });
}
function resolveErrandRequest(s, request, p) {
  requireThat(typeof p.approve === "boolean", "Выберите исход поручения");
  requireThat(p.result == null || typeof p.result === "string" && p.result.length <= 4000, "Проверьте текст решения");
  const approved = p.approve, resolution = request.resolution;
  const result = p.result?.trim() || (approved ? resolution.success : resolution.failure) ||
    (approved ? "Поручение выполнено" : "Поручение не удалось");
  finishErrand(s, request, approved, result, resolution.rewards);
  Object.assign(request, { status:approved ? "approved" : "declined", result });
  delete request.resolution;
}
register("quest", "hero", (s, p) => {
  const e = adventure(s), q = byId(s.contracts,p.quest);
  const proposed = !p.option && q.allow_proposal;
  if (proposed) requireThat(typeof p.message === "string" && p.message.trim() && p.message.length <= 4000,
    "Опишите решение героя (до 4000 знаков)");
  // A free answer inherits all quest costs. Only configured choices may override them.
  const o = proposed ? {quest_id:q.id,name:p.message.trim(),mode:"master"} : byId(e.solutions,p.option);
  requireThat(questAvailable(s,q,p.hero) && questOptionAllowed(s,q,p.hero,o), "Поручение недоступно");
  const cost = errandCost(s, q, p.hero, o);
  integer(cost.hours,0);
  integer(cost.gold,0);
  requireThat(!cost.reasons.length, cost.reasons.join(" · "));
  if (cost.hours) spend(s, p.hero, cost.hours, q.title);
  if (cost.gold) {
    const purse = profile(s, p.hero);
    purse.wallet = tradeMoney(purse.wallet - cost.gold);
  }
  if (cost.item) take(s, cost.item, "member:" + p.hero, cost.qty, (row) => !row.hidden);
  const entry = { hero:p.hero, quest:q.id, option:o.id, stay:currentStay(s)?.id, day:s.company.day, year:s.company.year, title:q.title };
  const defaults = (q.rewards || []).filter((row) => ["gold","item","rep","recipe","profession","contact","discover","achievement"].includes(row.type) &&
    (row.type !== "item" || row.item_id))
    .map((row) => ({...row,when:row.when || "success",quantity:row.quantity || row.qty,
      recipient:row.recipient || (["gold","item"].includes(row.type) ? q.recipient : undefined),
      secret:!q.rewardRevealed && (row.secret || q.rewardHidden)}));
  const rewards = [...defaults,...e.rewards.filter((row) => o.id && row.solution_id === o.id)];
  const mode = errandMode(o);
  if (mode === "master") {
    (e.companionRequests ??= []).unshift({
      ...entry, hours:cost.hours, gold:cost.gold, id:crypto.randomUUID(), kind:"errand", status:"pending", message:o.name,
      resolution:{ success:o.success, failure:o.failure, rewards:structuredClone(rewards) },
    });
    return;
  }
  let success = o.outcome !== "failure";
  if (mode === "check") {
    const stat = o.stat || craftChecks[o.profession_id], bonuses = activeProgressionEffects(s,{hero:p.hero,activity:"quest",
      faction:q.faction,event:o.event_tag || q.event_tag,profession:o.profession_id,skill:o.skill,stat},["check","advantage","disadvantage"]);
    const modified = progressionCheck(profile(s,p.hero),{skill:o.skill,tool:o.tool,stat,dc:o.dc,mode:o.roll_mode},bonuses);
    const roll = {...ability(modified.actor,modified.modifiers),effectSources:effectLabels(bonuses)};
    consumeProgressionEffects(bonuses);
    e.rolls.unshift({ ...roll, hero:p.hero, label:q.title, showDC:!o.secret && currentStay(s)?.showDC !== false });
    success = roll.success;
  }
  finishErrand(s, {...entry,choice:o.name}, success, success ? o.success : o.failure, rewards);
});
register("session", "master", (s, p) => {
  const e = adventure(s);
  requireThat(
    typeof p.id === "string" &&
      p.id &&
      p.summary &&
      !e.sessions.some((x) => x.id === p.id),
    "Нужны уникальный ID и краткое содержание",
  );
  for (const r of p.effects) {
    if (r.type === "quest") {
      const q = byId(s.contracts, r.quest);
      settleContract(s, q, q.rewards || [], false);
    } else grant(s, r, r.hero || "");
  }
  e.sessions.push(structuredClone(p));
  s.journal.unshift({
    id: crypto.randomUUID(),
    kind: "note",
    title: p.summary,
    text: p.log,
    hidden: !!p.hidden,
    day: s.company.day,
    year: s.company.year,
  });
});
