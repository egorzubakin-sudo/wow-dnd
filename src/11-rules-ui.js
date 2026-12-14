const opts = (o) => Object.entries(o);
const listText = (id) =>
  val(id)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
const num = (id) => Number(val(id));
const pick = (title, id, rows, v) => selectField(title, id, rows, v);
const pairs = (rows) => rows.map((x) => [x.id, x.name || x.title]);
function heroRows() {
  return S.company.members.filter(
    (m) => actor.role === "master" || actor.heroes.includes(m.id),
  );
}
function chosen() {
  const rows = heroRows();
  if (!rows.some((m) => m.id === activeHero)) activeHero = rows[0]?.id || "";
  return activeHero;
}
function commandForm(title, fields, name, get, label) {
  const key = crypto.randomUUID();
  form(title, fields, async () => execute(name, await get(), key), label);
}
const heroToolChoices = [
  "Набор для грима",
  "Набор для фальсификации",
  "Набор травника",
  "Инструменты навигатора",
  "Инструменты отравителя",
  "Воровские инструменты",
];
function heroFormSection(id, title, fields, expanded = false) {
  return (
    '<details id="' +
    id +
    '"' +
    (expanded ? " open" : "") +
    "><summary>" +
    esc(title) +
    '</summary><div class="hero-form-fields">' +
    fields +
    "</div></details>"
  );
}
function heroChecklist(name, choices, selected) {
  return (
    '<div class="hero-checklist">' +
    choices
      .map(
        ([value, label]) =>
          '<label class="checkline"><input type="checkbox" name="' +
          name +
          '" value="' +
          esc(value) +
          '"' +
          (selected.includes(value) ? " checked" : "") +
          ">" +
          esc(label) +
          "</label>",
      )
      .join("") +
    "</div>"
  );
}
function editMember(id, focusSection) {
  const master = actor?.role === "master";
  if (!actor || (id ? !owned(actor, id) : !master)) return;
  const member = id ? heroOf(S, id) : {};
  const p = id
    ? profile(S, id)
    : {
        level: 1,
        stats: Object.fromEntries(Object.keys(stats).map((k) => [k, 10])),
        skills: {},
        tools: [],
        professions: [],
        recipes: [],
        bonus: 0,
      };
  const catalog = economy(S);
  const hero = id || uid(),
    key = crypto.randomUUID();
  const byName = (a, b) => a[1].localeCompare(b[1], "ru");
  const unlisted = (rows, selected) =>
    selected.filter((value) => !rows.some(([key]) => key === value));
  const professions = pairs(catalog.professions.filter((row) => !row.archived)).sort(byName);
  const tools = [
    ...new Set([
      ...heroToolChoices,
      ...p.tools,
      ...catalog.professions.flatMap((entry) => entry.tools || []),
      ...catalog.recipes.flatMap((entry) => entry.tools || []),
    ]),
  ].sort((a, b) => a.localeCompare(b, "ru"));
  const oldProfessions = unlisted(professions, p.professions);
  const describeMissing = (values) =>
    values.map((value, index) => [
      value,
      "Запись из сохранения " + (index + 1),
    ]);
  const professionOptions = (kind) =>
    professions.filter(
      ([key]) => (byId(catalog.professions, key).kind || "production") === kind,
    );
  form(
    id ? "Настройка героя" : "Создание героя",
    '<div class="hero-form">' +
      heroFormSection(
        "heroIdentity",
        "Герой",
        '<div class="hero-field-grid">' +
          input("Имя", "mn", "text", member.name || "") +
          input("Роль в компании", "mr", "text", member.role || "") +
          input("Раса", "race", "text", p.race || "") +
          input("Класс", "heroClass", "text", p.class || "") +
          input(
            "Уровень",
            "lvl",
            "number",
            p.level,
            'min="1" max="20" required',
          ) +
          "</div>",
        true,
      ) +
      heroFormSection(
        "heroStatsSection",
        "Характеристики",
        '<div class="hero-field-grid">' +
          opts(stats)
            .map(([k, label]) =>
              input(
                label,
                k,
                "number",
                p.stats[k],
                'min="1" max="30" required',
              ),
            )
            .join("") +
          "</div>",
        true,
      ) +
      heroFormSection(
        "heroSkills",
        "Навыки",
        '<div class="hero-field-grid">' +
          Object.keys(skills)
            .map((label, i) =>
              pick(
                label,
                "sk" + i,
                [
                  [0, "Без владения"],
                  [1, "Владение"],
                  [2, "Компетентность"],
                ],
                p.skills[label] || 0,
              ),
            )
            .join("") +
          "</div>",
      ) +
      heroFormSection(
        "heroProfessions",
        "Профессии",
        '<p id="heroProfessionCount" class="muted" aria-live="polite"></p>' +
          "<h3>Добывающие</h3>" +
          heroChecklist(
            "heroProfession",
            professionOptions("gathering"),
            p.professions,
          ) +
          "<h3>Производственные</h3>" +
          heroChecklist(
            "heroProfession",
            professionOptions("production"),
            p.professions,
          ) +
          (oldProfessions.length
            ? "<h3>Нет в справочнике</h3>" +
              heroChecklist(
                "heroProfession",
                describeMissing(oldProfessions),
                p.professions,
              )
            : ""),
      ) +
      heroFormSection(
        "heroTraining",
        "Инструменты",
        "<h3>Владение инструментами</h3>" +
          heroChecklist(
            "heroTool",
            tools.map((name) => [name, name]),
            p.tools,
          ) +
          (master && id ? '<p class="muted">Стартовые и изученные рецепты настраиваются в разделе «Ремесло → Знания героя».</p>' : ""),
      ) +
      heroFormSection(
        "heroPortrait",
        "Портрет и биография",
        area("Биография", "mb", member.bio || "") +
          input("Портрет", "mi", "file", "", "accept=image/*") +
          (safeImage(member.image)
            ? check("Удалить портрет", "mir", false)
            : ""),
      ) +
      (master
        ? heroFormSection(
            "heroMaster",
            "Настройки мастера",
            affiliationFields("maff", "mrank", member) +
              input(
                "Выживание для переходов (пусто — из характеристик)",
                "mm",
                "number",
                member.mod ?? "",
                'min="-10" max="30"',
              ) +
              input(
                "Поправка к проверкам",
                "bonus",
                "number",
                p.bonus,
                'min="-100" max="100" required',
              ) +
              input(
                "Бонус владения (пусто — по уровню)",
                "bv",
                "number",
                p.proficiency ?? "",
                'min="0" max="20"',
              ) +
              check(
                "Участвует в путешествиях и жребии",
                "ma",
                member.active ?? true,
              ),
          )
        : "") +
      "</div>",
    async () => {
      const fields = $("engineForm");
      const checklist = (name) =>
        [...fields.querySelectorAll('input[name="' + name + '"]:checked')].map(
          (el) => el.value,
        );
      let image = $("mir")?.checked ? "" : member.image || "";
      if ($("mi").files[0]) image = await readImage($("mi").files[0],"portrait");
      if (fields !== $("engineForm")) return;
      await execute(
        "profile",
        {
          hero,
          create: !id,
          member: {
            name: val("mn"),
            role: val("mr"),
            bio: val("mb"),
            image,
            ...(master
              ? {
                  ...readAffiliation("maff", "mrank"),
                  mod: val("mm") === "" ? null : num("mm"),
                  active: $("ma").checked,
                }
              : {}),
          },
          value: {
            race: val("race"),
            class: val("heroClass"),
            level: num("lvl"),
            stats: Object.fromEntries(
              Object.keys(stats).map((k) => [k, num(k)]),
            ),
            skills: Object.fromEntries(
              Object.keys(skills).map((k, i) => [k, num("sk" + i)]),
            ),
            tools: checklist("heroTool"),
            professions: panelVisible("hero.professions") ? checklist("heroProfession") : p.professions,
            ...(master ? { recipes:p.recipes } : {}),
            bonus: master ? num("bonus") : p.bonus,
            proficiency: master
              ? val("bv") === ""
                ? null
                : num("bv")
              : p.proficiency,
          },
        },
        key,
      );
      activeHero = hero;
      render();
    },
    id ? "Сохранить героя" : "Создать героя",
  );
  if (master) bindAffiliation("maff", "mrank");
  // Keep the existing fields mounted so a hidden section retains its values on submit.
  for (const [section,part] of Object.entries({heroProfessions:"professions",heroStatsSection:"stats",
    heroSkills:"stats",heroPortrait:"bio"})) {
    if (!panelVisible("hero."+part)) $(section).hidden = true;
  }
  const checks = [
    ...$("heroProfessions").querySelectorAll('input[type="checkbox"]'),
  ];
  const sync = () => {
    const count = checks.filter((el) => el.checked).length;
    const locked = progressionEnabled(S) && p.professionSetup;
    for (const el of checks) {
      const disabled = locked ? !master : !el.checked && count >= 2;
      el.disabled = disabled;
    }
    $("heroProfessionCount").textContent =
      count > 2
        ? "Ранее изучено " +
          count +
          " профессий. Чтобы добавить новую, сначала освободите место."
        : "Выбрано " + count + " из 2";
  };
  for (const el of checks) el.onchange = sync;
  sync();
  if (focusSection && $(focusSection) && !$(focusSection).hidden) {
    $(focusSection).open = true;
    $(focusSection).scrollIntoView({ block: "nearest" });
  }
}
function guideModifier(member) {
  if (member.mod != null) return n(member.mod);
  const p = profile(S, member.id);
  return ability(p, { skill: "Выживание" }, () => 1).mod;
}
function rollForm(stat = "", skill = "") {
  const hero = chosen(),
    p = profile(S, hero),
    rows = (o) => Object.keys(o).map((k) => [k, k]);
  const commandKey = crypto.randomUUID();
  form(
    "Проверка героя",
    pick("Навык", "skill", [["", "Без навыка"], ...rows(skills)], skill) +
      pick("Характеристика", "stat", [["", "По навыку"], ...opts(stats)], stat) +
      pick(
        "Инструмент",
        "tool",
        [["", "Без инструмента"], ...p.tools.map((t) => [t, t])],
        "",
      ) +
      pick(
        "Режим",
        "mode",
        [
          ["normal", "Обычный"],
          ["adv", "Преимущество"],
          ["dis", "Помеха"],
        ],
        "normal",
      ) +
      input("Сложность", "dc", "number", 10) +
      input("Произвольный бросок (например 2d6)", "custom"),
    async () => {
      const d = val("custom").trim(),
        m = /^(\d+)d(\d+)$/i.exec(d);
      requireThat(!d || m, "Формат NdM");
      await execute("roll",{
        hero,
        dc: num("dc"),
        stat: val("stat") || skills[val("skill")] || "str",
        skill: val("skill"),
        tool: val("tool"),
        mode: val("mode"),
        count: m && +m[1],
        sides: m && +m[2],
      },commandKey);
      openModal("Проверка героя",rollCard(S.engine.rolls.find((row) => row.hero === hero),true));
      atlasActionFeedback("roll");
    },
    "Бросить",
  );
}
function stayForm(edit = null) {
  commandForm(
    edit ? "Настроить стоянку" : "Разбить стоянку",
    input("Название", "sn", "text", edit?.name || "Стоянка", "required") +
      pick(
        "Узел карты",
        "loc",
        pairs(S.nodes),
        edit?.location || S.company.location,
      ) +
      pick(
        "Регион",
        "reg",
        [["", "Определить по карте"], ...pairs(S.engine.regions)],
        edit?.regionMode === "auto" ? "" : edit?.region || "",
      ) +
      (edit
        ? ""
        : input(
            "Начало (день кампании)",
            "startDay",
            "number",
            S.company.day,
          )) +
      input(
        "Иллюстрация стоянки",
        "stayImage",
        "file",
        "",
        'accept="image/*"',
      ) +
      input("Дней", "days", "number", edit?.days ?? 3) +
      input("Часов в день", "hrs", "number", edit?.hours ?? 8) +
      input(
        "Местные услуги через запятую",
        "services",
        (edit?.services || []).join(", "),
      ) +
      area("Описание", "notes", edit?.description || "") +
      area("Ограничения", "limits", edit?.limits || "") +
      check(
        "Показывать игрокам сложность занятий",
        "showDC",
        edit ? edit.showDC !== false : false,
      ),
    edit ? "editStay" : "stay",
    async () => ({
      image: (await readImage($("stayImage").files[0],"cover")) || edit?.image || "",
      startDay: edit?.start ?? num("startDay"),
      limits: val("limits"),
      showDC: $("showDC").checked,
      name: val("sn"),
      location: val("loc"),
      region: val("reg"),
      days: num("days"),
      hours: num("hrs"),
      services: listText("services"),
      description: val("notes"),
    }),
  );
}
function regionForm(points = [], r = {}, drawAfter = false) {
  const id = r.id || crypto.randomUUID();
  form(
    "Регион карты",
    input("Название", "rn", "text", r.name || "", "required") +
      input("Континент", "cont", "text", r.continent || "Калимдор") +
      input("Биом", "bio", "text", r.biome || "") +
      input("Сложность добычи", "dc", "number", r.dc ?? 10) +
      input(
        "Уровни героев (рекомендация)",
        "levels",
        "text",
        r.levels || "1–4",
      ) +
      input("Опасность и особенности", "danger", "text", r.danger || "") +
      input(
        "Местные фракции (ID)",
        "localFactions",
        "text",
        (r.factions || []).join(", "),
      ) +
      input("Иллюстрация региона", "regImage", "file", "", 'accept="image/*"') +
      input("Приоритет области", "prio", "number", r.priority || 0) +
      pick(
        "Ручное назначение места (необязательно)",
        "rnNode",
        [["", "Без привязки"], ...pairs(S.nodes)],
        "",
      ) +
      area("Описание", "desc", r.description || ""),
    async () => {
      await execute("region", {
        image: (await readImage($("regImage").files[0])) || r.image || "",
        levels: val("levels"),
        danger: val("danger"),
        factions: listText("localFactions"),
        id,
        name: val("rn"),
        continent: val("cont"),
        biome: val("bio"),
        dc: integer(num("dc"), 0, 100),
        priority: num("prio"),
        description: val("desc"),
        node: val("rnNode"),
        points,
      });
      if (drawAfter) {
        closeModal();
        startRegionShape(id);
      }
    },
  );
}
const travelStart = beginJourney;
beginJourney = function (id) {
  if (currentStay(S)) return toast("Сначала закройте стоянку");
  return travelStart(id);
};
function companyHeroRows() {
  const members = S.company.members.filter(
    (m) => !player || !m.hidden || owned(actor, m.id),
  );
  if (!player) return members;
  return [
    ...members.filter((m) => owned(actor, m.id)),
    ...members.filter((m) => !owned(actor, m.id)),
  ];
}
function selectCompanyHero(id) {
  if (!owned(actor, id)) return;
  activeHero = id;
  render();
}
