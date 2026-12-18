const stats = {
  str: "Сила",
  dex: "Ловкость",
  con: "Телосложение",
  int: "Интеллект",
  wis: "Мудрость",
  cha: "Харизма",
};
const skills = {
  Атлетика: "str",
  Акробатика: "dex",
  "Ловкость рук": "dex",
  Скрытность: "dex",
  Расследование: "int",
  История: "int",
  "Тайная магия": "int",
  Природа: "int",
  Религия: "int",
  Восприятие: "wis",
  Выживание: "wis",
  Медицина: "wis",
  Проницательность: "wis",
  "Уход за животными": "wis",
  Выступление: "cha",
  Запугивание: "cha",
  Обман: "cha",
  Убеждение: "cha",
};
const phases = {
  travel: "Путешествие",
  adventure: "Приключение",
  stay: "Стоянка",
};
function foundation(s) {
  const e = s.engine;
  e.regions ??= [];
  e.stays ??= [];
  e.profiles ??= {};
  e.rolls ??= [];
  e.phase ??= s.journey ? "travel" : "adventure";
  return e;
}
function heroOf(s, id) {
  const h = s.company.members.find((m) => m.id === id);
  requireThat(h, "Герой не найден");
  return h;
}
function profile(s, id) {
  heroOf(s, id);
  return (foundation(s).profiles[id] ??= {
    level: 1,
    stats: Object.fromEntries(Object.keys(stats).map((k) => [k, 10])),
    skills: {},
    tools: [],
    professions: [],
    recipes: [],
    bonus: 0,
    wallet: 0,
    ...(progressionEnabled(s) ? {professionsLimited:true} : {}),
  });
}
function bv(p) {
  return p.proficiency ?? 2 + Math.floor((p.level - 1) / 4);
}
function dice(sides) {
  return 1 + Math.floor(Math.random() * sides);
}
function ability(p, { stat, skill, tool, mode, dc }, die = dice) {
  stat = stat || skills[skill];
  requireThat(Object.hasOwn(stats, stat), "Характеристика не найдена");
  const trained = p.skills[skill] || 0,
    toolPro = tool && p.tools.includes(tool);
  const advantage = mode === "adv" || mode === "both" || (trained > 0 && toolPro),
    disadvantage = mode === "dis" || mode === "both";
  const raw = [die(20)];
  let natural = raw[0];
  if (!!advantage !== disadvantage) {
    raw.push(die(20));
    natural = (advantage ? Math.max : Math.min)(...raw);
  }
  const attribute = Math.floor((p.stats[stat] - 10) / 2);
  const proficiency = bv(p) * Math.max(trained, toolPro ? 1 : 0);
  const bonus = p.bonus || 0, mod = attribute + proficiency + bonus;
  return {
    source: { book: "phb2024", printed_page: 14 },
    natural, raw, stat, skill, tool, sides:20,
    mode:raw.length === 1 ? "normal" : disadvantage ? "dis" : "adv",
    attribute, proficiency, bonus,
    mod,
    total: natural + mod,
    dc,
    success: natural + mod >= dc,
  };
}
register("profile", "hero", (s, p, actor) => {
  const master = actor?.role === "master";
  let member = s.company.members.find((m) => m.id === p.hero);
  if (p.create) {
    requireThat(
      master && !member && validId(p.hero),
      "Создавать героев может мастер",
    );
    member = { id: p.hero, active: true, mod: 0 };
    s.company.members.push(member);
  }
  const h = profile(s, p.hero),
    v = p.value;
  const catalog = economy(s);
  for (const values of [v.tools, v.professions, ...(master ? [v.recipes] : [])])
    requireThat(
      Array.isArray(values) &&
        values.every((value) => typeof value === "string" && value.trim()),
      "Неверное значение справочника",
    );
  const professions = [...new Set(v.professions)];
  const existingProfessions = new Set(h.professions);
  const sameProfessions = professions.length === existingProfessions.size &&
    professions.every((id) => existingProfessions.has(id));
  if (progressionEnabled(s)) {
    if (!master && h.professionSetup) requireThat(sameProfessions, "Новая профессия изучается у наставника или выдаётся мастером");
    if (!h.professionSetup) requireThat(sameProfessions || professions.length <= 2,"Выберите до двух стартовых профессий");
  } else requireThat(
    sameProfessions || professions.length <= 2 ||
      (!h.professionsLimited &&
        professions.every((id) => existingProfessions.has(id))),
    "Выберите не больше двух профессий",
  );
  requireThat(
    professions.every(
      (id) =>
        existingProfessions.has(id) ||
        catalog.professions.some((row) => row.id === id),
    ),
    "Профессия отсутствует в справочнике",
  );
  requireThat(
    !master || v.recipes.every(
      (id) =>
        h.recipes.includes(id) || catalog.recipes.some((row) => row.id === id),
    ),
    "Рецепт отсутствует в справочнике",
  );
  integer(v.level, 1, 20);
  for (const k of Object.keys(stats)) integer(v.stats[k], 1, 30);
  for (const [k, n] of Object.entries(v.skills)) {
    requireThat(Object.hasOwn(skills, k), "Неизвестный навык");
    integer(n, 0, 2);
  }
  integer(v.bonus, -100, 100);
  if (v.proficiency != null) integer(v.proficiency, 0, 20);
  Object.assign(h, {
    race: v.race || "",
    class: v.class || "",
    level: v.level,
    stats: v.stats,
    skills: v.skills,
    tools: v.tools,
    professions,
    recipes: master ? [...new Set(v.recipes)] : h.recipes,
    professionsLimited: progressionEnabled(s) || (!p.create && sameProfessions ?
      h.professionsLimited === true : professions.length <= 2),
    ...(progressionEnabled(s) ? {professionSetup:true} : {}),
    bonus: master ? v.bonus : h.bonus,
    proficiency: master ? v.proficiency : h.proficiency,
  });
  if (p.member) {
    const { name, role, bio, image } = p.member;
    requireThat(
      [name, role, bio, image].every((field) => typeof field === "string"),
      "Проверьте поля героя",
    );
    requireThat(name.trim() || role.trim(), "Укажите имя или роль героя");
    Object.assign(member, { name: name.trim(), role: role.trim(), bio, image });
    if (master) {
      const { active, mod, faction, factionRank } = p.member;
      if (mod != null) integer(mod, -10, 30);
      if (faction) byId(s.factions, faction);
      Object.assign(member, { active: !!active, mod, faction, factionRank });
    }
  }
});
register("roll", "hero", (s, p) => {
  heroOf(s,p.hero);
  integer(p.dc, 0, 100);
  const r = p.sides
    ? {
        raw: Array.from({ length: integer(p.count, 1, 50) }, () =>
          dice(integer(p.sides, 2, 1000)),
        ),
        sides: p.sides,
        mod: 0,
        dc: p.dc,
      }
    : rollProgressionCheck(s,p.hero,p,{activity:"check"});
  r.total ??= r.raw.reduce((a, b) => a + b, 0);
  s.engine.rolls.unshift({
    ...r,
    hero: p.hero,
    label: p.skill || p.tool || stats[p.stat] || "Кубики",
  });
});
function inside(x, y, points) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [a, b] = points[i],
      [c, d] = points[j];
    const onEdge = Math.abs((x-a)*(d-b)-(y-b)*(c-a)) < 1e-10 &&
      x >= Math.min(a,c) && x <= Math.max(a,c) && y >= Math.min(b,d) && y <= Math.max(b,d);
    if (onEdge) return true;
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit;
  }
  return hit;
}
function regionAt(s, n) {
  const rs = foundation(s).regions;
  if (!n) return;
  const manual = rs.find((row) => row.id === n.regionId);
  if (manual || !s.engine.regionBoundaries) return manual || rs
    .filter((row) => inside(n.x, n.y, row.points || [])).sort((a,b) => (b.priority || 0) - (a.priority || 0))[0];
  const {maps, mapPlacements, regionBoundaries} = mapData(s);
  const active = new Set(openSheets(maps).map((row) => row.id));
  const positions = new Map(mapPlacements.filter((row) => row.node_id === n.id && active.has(row.map_id))
    .map((row) => [row.map_id, row]));
  return regionBoundaries.flatMap((boundary) => {
    const p = positions.get(boundary.map_id), region = rs.find((row) => row.id === boundary.region_id);
    return p && region && inside(p.x, p.y, boundary.points)
      ? [{region, depth:mapAncestry(maps, boundary.map_id).length}] : [];
  }).sort((a,b) => (b.region.priority || 0) - (a.region.priority || 0) || b.depth - a.depth ||
    a.region.id.localeCompare(b.region.id))[0]?.region;
}
function refreshStayRegion(s) {
  const stay = currentStay(s);
  if (!stay) return;
  if (stay.regionMode == null) stay.regionMode = stay.region ? "manual" : "auto";
  if (stay.regionMode === "auto") {
    if (s.company.location && stay.location !== s.company.location) {
      stay.location = s.company.location;
      stay.rentals = {};
    }
    stay.region = regionAt(s, (s.nodes || []).find((row) => row.id === stay.location))?.id || "";
  }
}
function currentStay(s) {
  return foundation(s).stays.find((x) => !x.closed);
}
function stayBudget(stay,hero) {
  return stay.days*stay.hours+(stay.extraHours?.[hero] || 0);
}
function remaining(s, id) {
  const t = currentStay(s);
  return t ? roundedHours(stayBudget(t,id) - (t.spent[id] || 0)) : 0;
}
function spend(s, id, hours, activity) {
  heroOf(s, id);
  const t = currentStay(s);
  validateHours(hours);
  requireThat(
    t && s.engine.phase === "stay" && remaining(s, id) >= hours,
    "Недостаточно времени стоянки",
  );
  t.spent[id] = roundedHours((t.spent[id] || 0) + hours);
  t.history.push({ hero: id, hours, activity, day: s.company.day });
}
register("phase", "master", (s, p) => {
  requireThat(
    Object.hasOwn(phases, p.phase) &&
      !s.journey &&
      !currentStay(s) &&
      p.phase !== "stay",
    "Завершите текущий этап или создайте стоянку",
  );
  s.engine.phase = p.phase;
});
register("stay", "master", (s, p) => {
  requireThat(
    !currentStay(s) && !s.journey,
    "Сначала завершите текущую стоянку или переход",
  );
  const n = s.nodes.find((n) => n.id === p.location);
  requireThat(n, "Узел не найден");
  integer(p.days, 1, 3650);
  integer(p.hours, 1, 24);
  const region = p.region || regionAt(s, n)?.id || "";
  requireThat(
    !region || s.engine.regions.some((r) => r.id === region),
    "Регион не найден",
  );
  if (p.startDay != null) s.company.day = integer(p.startDay, s.company.day);
  s.company.location = n.id;
  s.engine.phase = "stay";
  const extraHours = Object.fromEntries(progressionEnabled(s) ? s.company.members.map((hero) => [hero.id,Math.max(0,
    Math.min(10000,effectValue(activeProgressionEffects(s,{hero:hero.id,activity:"stay",region:region || undefined},["stay_hours"],
      {nonconsuming:true}),"stay_hours")))]) : []);
  const {extraHours:ignoredExtra,...settings} = p;
  s.engine.stays.push({
    ...settings,
    ...(progressionEnabled(s) ? {extraHours} : {}),
    region, regionMode:p.region ? "manual" : "auto",
    id: crypto.randomUUID(),
    start: s.company.day,
    spent: {},
    history: [],
  });
});
register("editStay", "master", (s, p) => {
  const stay = currentStay(s);
  requireThat(stay, "Стоянка закрыта");
  integer(p.days, 1, 3650);
  integer(p.hours, 1, 24);
  requireThat(
    Object.entries(stay.spent).every(([hero,hours]) => hours <= p.days * p.hours + (stay.extraHours?.[hero] || 0)),
    "Новый бюджет меньше уже потраченного времени",
  );
  const location = byId(s.nodes, p.location);
  const region = p.region || regionAt(s, location)?.id || "";
  if (region) byId(s.engine.regions, region);
  if (stay.location !== location.id) delete stay.rentals;
  const { startDay,extraHours, ...settings } = p;
  Object.assign(stay, settings, { region, regionMode:p.region ? "manual" : "auto" });
  s.company.location = location.id;
});
const restOptions = [
  ["fire","У костра",1,"Согреться и перевести дух."],
  ["table","За общим столом",2,"Разделить ужин и послушать байки."],
  ["quiet","Наедине с собой",4,"Уйти от лагерной суеты."],
  ["sleep","Полноценный сон",8,"Забраться в спальник до следующей смены."],
];
register("rest", "hero", (s,p) => {
  const option = restOptions.find(([id]) => id === p.variant);
  requireThat(!p.variant || option && option[2] === p.hours, "Проверьте длительность отдыха");
  spend(s,p.hero,p.hours,option ? "Отдых · "+option[1] : "Отдых");
});
register("personalActivity","hero",(s,p) => {
  const note = typeof p.note === "string" ? p.note.trim() : "";
  requireThat(note && note.length <= 1000,"Опишите дело в пределах 1000 символов");
  spend(s,p.hero,p.hours,"Личное дело");
  currentStay(s).history.at(-1).note = note;
});

register("adjustStayTime", "master", (s, p) => {
  const t = currentStay(s);
  requireThat(t && s.engine.phase === "stay", "Нужна активная стоянка");
  heroOf(s, p.hero);
  integer(p.minutes, 0, stayBudget(t,p.hero) * 60);
  const previous = t.spent[p.hero] || 0;
  const updated = roundedHours(stayBudget(t,p.hero) - p.minutes / 60);
  t.spent[p.hero] = updated;
  t.history.push({hero:p.hero, hours:roundedHours(updated-previous), activity:"Правка времени мастером", day:s.company.day});
});
register("closeStay", "master", (s) => {
  const t = currentStay(s);
  requireThat(t, "Стоянка закрыта");
  for (const m of s.company.members) {
    const h = remaining(s, m.id);
    if (h) spend(s, m.id, h, "Отдых");
  }
  s.company.day = Math.max(s.company.day, t.start + t.days);
  t.closed = true;
  s.engine.phase = "adventure";
});
register("region", "master", (s, p) => {
  requireThat(
    (p.factions || []).every((id) => s.factions.some((f) => f.id === id)),
    "Неизвестная фракция",
  );
  const rs = foundation(s).regions;
  const old = rs.find((r) => r.id === p.id);
  requireThat(p.name.trim(), "Введите название региона");
  if (old) Object.assign(old, p);
  else rs.push(p);
  if (p.node) {
    const n = s.nodes.find((n) => n.id === p.node);
    requireThat(n, "Узел не найден");
    n.regionId = p.id;
  }
});
