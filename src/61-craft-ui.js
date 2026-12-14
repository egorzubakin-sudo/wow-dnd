let craftTab = "recipes",
  craftProfession = null,
  craftRecipe = "",
  craftQuery = "",
  craftQuality = "",
  craftFilter = "known",
  craftSort = "name";
let craftCompanionContext = null, craftPreferencesKey = "";
function loadCraftPreferences() {
  const key = "atlas-craft:" + (sharedGame?.campaign || "local") + ":" + actor?.nick;
  if (key === craftPreferencesKey) return;
  craftPreferencesKey = key;
  let prefs = {};
  try { prefs = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
  craftProfession = prefs.profession || "";
  craftQuality = prefs.quality || "";
  craftFilter = prefs.filter ?? "known";
  craftSort = prefs.sort || "name";
  craftRecipe = craftQuery = "";
}
function saveCraftPreferences() {
  try {
    localStorage.setItem(craftPreferencesKey,JSON.stringify({
      profession:craftProfession,quality:craftQuality,filter:craftFilter,sort:craftSort,
    }));
  } catch {}
}
function openRecipeEntry(id) {
  loadCraftPreferences();
  const recipe = S.engine.recipes.find((r) => r.id === id);
  if (!recipe) return;
  craftProfession = recipe.profession_id;
  craftRecipe = id;
  selectRecipeBookEntry(recipe);
  craftFilter = craftQuery = craftQuality = "";
  openCraftTab("recipes");
}
const professionRanks = [
  "Ученик",
  "Подмастерье",
  "Эксперт",
  "Искусник",
  "Мастер",
];
function openCraftTab(section, profession = "", companion = null) {
  if (!panelVisible("craft."+section)) return;
  loadCraftPreferences();
  craftCompanionContext = companion;
  craftTab = section;
  if (profession) {
    craftProfession = profession;
    craftRecipe = "";
  }
  closeModal();
  switchTab("craft");
}
function professionRank(p, id) {
  return recipeRank(S, p, id);
}
function sourceLabel(source) {
  const names = { phb2014: "Книга игрока D&D 2014", dmg2014: "Руководство мастера D&D 2014",
    phb2024: "Книга игрока D&D 2024", dmg2024: "Руководство мастера D&D 2024", wow: "D&D: World of Warcraft" };
  if (source?.book && Object.hasOwn(names, source.book))
    return names[source.book] + " · с. " + source.printed_page;
  if (source?.origin === "house") return "Домашняя механика Атласа";
  if (source?.origin === "demo") return "Демонстрационные данные";
  return "";
}
function knownRecipe(p, r) {
  return recipeKnown(S, p, r);
}
function recipeAvailability(hero, p, r, quote) {
  const reasons = [];
  const profession = S.engine.professions.find((v) => v.id === r.profession_id);
  if (!knownRecipe(p,r) && !recipeAccessEffect(S,hero,r)) reasons.push("Рецепт не изучен");
  if (!profession) reasons.push("Профессия отсутствует в справочнике");
  else if (!learnedProfession(p, profession.id))
    reasons.push("Профессия не изучена");
  else if (!eligibleProfession(S, p, profession.id))
    reasons.push(professionRequirements(profession));
  if (professionRank(p, r.profession_id) < (r.rank || 2))
    reasons.push("Требуется БВ +" + (r.rank || 2));
  if (!currentStay(S)) reasons.push("Нужна активная стоянка");
  else if (!facilities(S, r))
    reasons.push("Недоступно нужное место или сооружение");
  if (currentStay(S) && remaining(S, hero) <= 0)
    reasons.push("Время стоянки исчерпано");
  if (r.tools?.some((t) => !p.tools.includes(t)))
    reasons.push("Нужно владение инструментами рецепта");
  if (
    r.equipment?.some(
      (id) =>
        !S.company.inventory.some(
          (x) => x.owner === "member:" + hero && x.item_id === id && x.qty > 0 && !x.pending &&
            (!x.installed || x.installed.kind === "gear"),
        ),
    )
  )
    reasons.push("В сумках нет нужного оборудования");
  if (r.conditionsUnavailable || r.conditions && !meetsConditions(S, hero, r.conditions))
    reasons.push("Особые условия рецепта не выполнены");
  if (!reasons.length && !canCraft(S, hero, r))
    reasons.push("Условия изготовления не выполнены");
  if (quote.wallet < quote.cost) reasons.push("Не хватает золота");
  if (quote.materials.some((x) => x.have < x.qty))
    reasons.push("Не хватает материалов");
  return reasons;
}
function recipeQuality(item) {
  const row = ITEM_QUAL.find(([key]) => key === item?.quality);
  return row ? row[1] : "Обычный";
}
function craftTabButton(label, id, container) {
  const b = button(label, () => {
    craftTab = id;
    craftCompanionContext = null;
    renderCraft();
  });
  b.className = "kit-small";
  b.setAttribute("aria-pressed", String(craftTab === id));
  container.append(b);
}
function renderCraft() {
  loadCraftPreferences();
  const hero = chosen(),
    member = hero ? heroOf(S, hero) : null,
    p = hero ? profile(S, hero) : null;
  const cover = safeImage(S.settings.visual?.covers?.craft);
  $("main").innerHTML =
    '<div class="atlas-kit kit-craft"><div class="kit-sectionhead ' +
    (cover ? "kit-section-art" : "") +
    '">' +
    (cover
      ? '<img class="kit-cover-image" src="' + esc(cover) + '" alt="">'
      : "") +
    '<div><div class="eyebrow">Атлас · Кампания</div><h2>Ремесло</h2>' +
    "<p>Книга профессий, известные рецепты и работа над предметами.</p></div>" +
    kitHeroSelect(hero) +
    "</div>" +
    '<div class="kit-toolbar kit-craft-hero">' +
    (member
      ? '<div class="kit-row kit-grow">' +
        kitAvatar(member) +
        "<div><b>" +
        esc(memberName(member)) +
        "</b><small>" +
        esc(`Уровень ${p.level} · Бонус владения +${bv(p)}`) +
        "</small></div></div>" +
        '<small class="kit-inline">' +
        uiIcon("time") + '<span id="craftAvailableTime">' +
        esc(timeLabel(remaining(S, hero)) + " доступно") +
        "</span></small>" +
        kitLink("Личные сумки", "bagPage()", "bank", "kit-small")
      : '<span class="muted">Герой не назначен</span>') +
    (!player
      ? visualMenu(
          "Управление ремеслом",
          visualAction("Редактор профессий", "professionEditor()") +
            (hero ? visualAction("Знания героя", "recipeKnowledgeDialog(" + jsid(hero) + ")") : "") +
            visualAction("Недельный профиль ремесла", "craftTempoForm()") +
            visualAction("Обложка раздела", "editSectionCover('craft')"),
        )
      : "") +
    "</div>" +
    '<div id="craftTabs" class="kit-tabs kit-craft-views" aria-label="Виды ремесла"></div>' +
    '<section id="craftBody"></section></div>';
  bindKitHero();
  const tabs = $("craftTabs");
  const choices = Object.entries(playerPanels.craft).filter(([id]) => panelVisible("craft."+id));
  if (!choices.some(([id]) => id === craftTab)) craftTab = choices[0]?.[0];
  for (const [id, label] of choices)
    craftTabButton(label, id, tabs);
  const root = $("craftBody");
  if (craftTab === "professions") renderProfessionCards(root, hero);
  if (craftTab === "recipes") {
    renderRecipeList(root, hero);
    if (panelVisible("craft.projects")) $("craftBody").insertAdjacentHTML(
      "afterend",
      '<section id="craftProjectsPreview">' +
        kitSubhead("Производственные проекты") +
        '<div id="craftProjectRows" class="kit-panel"></div></section>',
    );
    if ($("craftProjectRows")) renderProjects($("craftProjectRows"), hero);
  }
  if (craftTab === "projects") renderProjects(root, hero);
  if (craftTab === "trade") tradeView(root, hero);
  else root.insertAdjacentHTML("afterend", companionPanel("craft"));
}
let professionGroup = "gathering";
function renderProfessionCards(root, hero) {
  root.replaceChildren();
  const p = hero ? profile(S, hero) : null;
  root.className = "stack";
  const tabs = document.createElement("div");
  tabs.className = "actions game-tabs";
  const grid = document.createElement("div");
  grid.className = "activity-grid";
  root.append(tabs, grid);
  for (const [kind, label] of [
    ["gathering", "Добывающие"],
    ["production", "Производственные"],
  ]) {
    const tab = button(label, () => {
      professionGroup = kind;
      renderProfessionCards(root, hero);
    });
    tab.setAttribute("aria-pressed", String(kind === professionGroup));
    tabs.append(tab);
  }
  if (hero && owned(actor, hero))
    tabs.append(
      button("Настроить профессии героя", () =>
        editMember(hero, "heroProfessions"),
      ),
    );
  for (const profession of S.engine.professions) {
    if (profession.archived || (profession.kind || "production") !== professionGroup) continue;
    const eligible = p && eligibleProfession(S, p, profession.id);
    const rank = eligible ? professionRank(p, profession.id) : 0;
    const known = S.engine.recipes.filter(
      (r) => r.profession_id === profession.id && p && knownRecipe(p, r),
    );
    const card = document.createElement("article");
    card.className = "card profession-card";
    card.innerHTML =
      "<h3>" +
      professionIcon(profession) +
      esc(profession.name) +
      "</h3>" +
      "<small>" +
      esc(
        (profession.kind === "gathering"
          ? "Добыча и исследование"
          : "Производство") +
          (p
            ? eligible
              ? " · " + (professionRanks[rank - 2] || "БВ +" + rank)
              : learnedProfession(p, profession.id)
                ? " · Не хватает владения"
                : " · Не изучена"
            : ""),
      ) +
      "</small>" +
      "<p>" +
      esc(profession.summary || "Краткое описание пока не добавлено.") +
      "</p>" +
      '<p class="muted">' +
      esc(professionRequirements(profession)) +
      "</p>" +
      (profession.kind === "gathering"
        ? ""
        : "<small>Известных рецептов · " + known.length + "</small>") +
      "<details><summary>Механика и источник</summary><p>" +
      esc(profession.description || "Описание механики пока не добавлено.") +
      "</p>" +
      (profession.special ? "<p>" + esc(profession.special) + "</p>" : "") +
      (sourceLabel(profession.source)
        ? "<small>" + esc(sourceLabel(profession.source)) + "</small>"
        : "") +
      "</details>";
    const controls = document.createElement("div");
    controls.className = "actions";
    if (!player)
      controls.append(
        button("Иконка профессии", () => pickProfessionIcon(profession.id)),
      );
    if (profession.kind === "gathering") {
      if (panelVisible("stay.gathering")) controls.append(button("К занятиям", () => switchTab("stay")));
    } else if (panelVisible("craft.recipes"))
      controls.append(
        button("Рецепты", () => openCraftTab("recipes", profession.id)),
      );
    const training = eligible && S.engine.requireTrainer && bv(p) > rank ? trainingOffer(S, profession.id, bv(p)) : null;
    if (training) controls.append(button(progressionEnabled(S) ? "Повысить ранг" : "Обучиться", () => trainingDialog(hero, profession.id)));
    if (progressionEnabled(S) && p && owned(actor,hero) && !learnedProfession(p,profession.id)) {
      if (trainingOffer(S,profession.id,2)) controls.append(button("Изучить профессию",() => trainingDialog(hero,profession.id,null,"",true)));
      if (!player) controls.append(button("Выдать профессию",() => commandForm("Выдать профессию",
        "<p>"+esc(profession.name)+"</p>","grantProfession",() => ({hero,profession:profession.id}))));
    }
    card.append(controls);
    grid.append(card);
  }
  if (!grid.children.length)
    grid.textContent = "В этой группе пока нет профессий.";
}
let recipeKnowledgeGroup = "known";
function selectRecipeBookEntry(recipe) {
  const hero = chosen();
  if (progressionEnabled(S)) recipeKnowledgeGroup = hero &&
    (knownRecipe(profile(S,hero),recipe) || recipeAccessEffect(S,hero,recipe)) ? "known" : "unlearned";
}
function selectRecipeKnowledgeGroup(group) { recipeKnowledgeGroup = group; renderCraft(); }
function recipeProfessionRail() {
  return '<aside class="recipe-professions" id="recipeProfessionRail" aria-label="Профессии"></aside>';
}
function recipeProfessionButtons(hero) {
  const h = hero ? profile(S,hero) : null;
  const rows = S.engine.professions.filter((row) => !row.archived &&
    (row.kind !== "gathering" || S.engine.recipes.some((r) => r.profession_id === row.id && !r.archived && (!r.hidden || !player))));
  return [["","Все рецепты",uiIcon("craft"),""],...rows.map((row) => [
    row.id,row.name,professionIcon(row),
    h && learnedProfession(h,row.id) ? professionRanks[professionRank(h,row.id)-2] || "Изучена" : "Не изучена"
  ])].map(([id,name,icon,rank]) => '<button class="kit-listrow" type="button" data-row-key="' + esc(id || "all") + '" data-profession="' + esc(id) +
    '" aria-pressed="' + (craftProfession === id) + '">' + icon + '<span class="kit-grow"><b>' + esc(name) + '</b>' +
    (rank ? '<small class="recipe-rank">' + esc(rank) + '</small>' : "") + '</span></button>').join("");
}
function renderRecipeList(root, hero) {
  root.className = "";
  if (!S.engine.recipes.length) {
    root.innerHTML =
      '<div class="card"><h3>Книга рецептов пока пуста</h3><p class="muted">Рецепты появятся после загрузки справочника мастером.</p></div>';
    if (!player)
      root.firstElementChild.append(
        button("Открыть мастерскую", () => switchTab("workshop")),
      );
    return;
  }
  let p = hero ? profile(S, hero) : null;
  const progression = progressionEnabled(S);
  const groups = progression ? '<div class="kit-tabs">' + [["known","Известные"],["unlearned","Неизученные"],["blueprints","Чертежи в сумках"]]
    .map(([id,label]) => '<button class="kit-tab" aria-pressed="' + (recipeKnowledgeGroup === id) +
      '" onclick="selectRecipeKnowledgeGroup('+jsid(id)+')">'+esc(label)+'</button>').join("") + "</div>" : "";
  const blueprintInventory = () => hero ? S.company.inventory.filter((row) => row.owner === "member:"+hero &&
    inventoryAvailable(row) && !row.hidden && inventoryDefinition(S,row).blueprint_recipe_id) : [];
  if (progression && recipeKnowledgeGroup === "blueprints") {
    const rows = blueprintInventory();
    root.innerHTML = '<div class="kit-recipe-layout recipe-workspace">' + recipeProfessionRail() +
      '<section class="kit-recipe-sidebar">' + groups +
      (rows.length ? slotGrid(rows) : emptyScene("В личных сумках пока нет чертежей.")) + '</section>' +
      inventoryInspectorMarkup() + '</div>';
    $("recipeProfessionRail").innerHTML = recipeProfessionButtons(hero);
    $("recipeProfessionRail").onclick = (event) => {
      const row = event.target.closest("[data-profession]");
      if (!row) return;
      craftProfession = row.dataset.profession;
      selectRecipeKnowledgeGroup("known");
    };
    renderInventoryInspector();
    registerScreenUpdate(root,atlasInventoryCommands,() => {
      renderRecipeList(root,hero);
    });
    return;
  }
  root.innerHTML =
    '<div class="kit-recipe-layout recipe-workspace">' + recipeProfessionRail() +
    '<div class="kit-recipe-sidebar">' + groups +
    input(
      "Поиск рецептов",
      "recipeQuery",
      "search",
      craftQuery,
      'placeholder="Поиск рецепта"',
    ) +
    '<details class="kit-recipe-filters"><summary>Фильтры и сортировка</summary>' +
    pick(
      "Профессия",
      "recipeProfession",
      [["", "Все"], ...pairs(S.engine.professions.filter((row) => !row.archived))],
      craftProfession,
    ) +
    pick(
      "Редкость",
      "recipeQuality",
      [["", "Все"], ...ITEM_QUAL.map(([id, label]) => [id, label])],
      craftQuality,
    ) +
    pick(
      "Доступность",
      "recipeFilter",
      [
        ["", "Все"],
        ["known", "Известные"],
        ["ready", "Могу изготовить"],
        ["missing", "Не хватает материалов"],
        ["locked", "Недоступные"],
      ],
      craftFilter,
    ) +
    pick(
      "Сортировка",
      "recipeSort",
      [
        ["name", "По названию"],
        ["time", "По времени"],
        ["quality", "По редкости"],
      ],
      craftSort,
    ) +
    '</details><div id="recipeList" class="kit-recipe-list" aria-label="Рецепты"></div></div><article id="recipeDetail" class="kit-recipe-detail" aria-label="Выбранный рецепт" tabindex="-1"></article></div>';
  const rail = $("recipeProfessionRail");
  rail.innerHTML = recipeProfessionButtons(hero);
  rail.onclick = (event) => {
    const row = event.target.closest("[data-profession]");
    if (!row) return;
    $("recipeProfession").value = row.dataset.profession;
    if (!row.dataset.profession) $("recipeFilter").value = "";
    craftRecipe = "";
    limit = 40;
    refresh();
  };
  let items = new Map(S.engine.items.map((row) => [row.id,row]));
  const available = new Map();
  let limit = 40, mountedRecipe, updateDetail;
  function quoteFor(r) {
    if (!available.has(r.id)) {
      let quote = null, reasons = ["Выберите героя"];
      if (hero) {
        try {
          quote = projectQuote(S, {hero,recipe:r.id,qty:1});
          reasons = recipeAvailability(hero,p,r,quote);
        } catch (error) {
          reasons = [error.message];
        }
      }
      available.set(r.id, {quote,reasons});
    }
    return available.get(r.id);
  }
  function refresh(preserveDetail = false) {
    craftQuery = val("recipeQuery");
    craftProfession = val("recipeProfession");
    for (const button of rail.querySelectorAll("[data-profession]"))
      button.setAttribute("aria-pressed",String(button.dataset.profession === craftProfession));
    craftQuality = val("recipeQuality");
    craftFilter = val("recipeFilter");
    craftSort = val("recipeSort");
    saveCraftPreferences();
    const search = craftQuery.trim().toLocaleLowerCase("ru");
    const rows = S.engine.recipes
      .filter((r) => !r.archived && (!player || !r.hidden) && (!craftProfession || r.profession_id === craftProfession) &&
        (craftFilter !== "known" || p && learnedProfession(p,r.profession_id) && knownRecipe(p,r)))
      .filter((r) => !progression || (recipeKnowledgeGroup === "known") ===
        !!(p && (knownRecipe(p,r) || recipeAccessEffect(S,hero,r))))
      .map((r) => ({r,item:items.get(r.item_id)}))
      .filter(({r,item}) => {
        if (player && (item?.hidden || item?.archived) || craftQuality && item?.quality !== craftQuality ||
            search && !(r.name + " " + (item?.name || "")).toLocaleLowerCase("ru").includes(search)) return false;
        if (!["ready","missing","locked"].includes(craftFilter)) return true;
        const {quote,reasons} = quoteFor(r);
        if (craftFilter === "ready") return !reasons.length;
        if (craftFilter === "missing") return quote?.materials.some((row) => row.have < row.qty);
        return reasons.length > 0;
      });
    rows.sort(
      (a, b) =>
        (craftSort === "time"
          ? a.r.hours - b.r.hours
          : craftSort === "quality"
            ? ITEM_QUAL.findIndex(([k]) => k === a.item?.quality) -
              ITEM_QUAL.findIndex(([k]) => k === b.item?.quality)
            : 0) || a.r.name.localeCompare(b.r.name, "ru"),
    );
    const list = $("recipeList"),
      detail = $("recipeDetail");
    const selected = rows.find((x) => x.r.id === craftRecipe) || rows[0];
    detail.hidden = !selected;
    if (!selected) {
      list.textContent = "Рецепты по выбранным фильтрам не найдены.";
      return;
    }
    craftRecipe = selected.r.id;
    const pageRows = rows.slice(0,limit);
    if (!pageRows.includes(selected)) pageRows.unshift(selected);
    const visible = [];
    for (const row of pageRows) {
      const b = button(row.r.name, () => {
        craftRecipe = row.r.id;
        refresh();
        if (matchMedia("(max-width: 800px)").matches) detail.focus();
      });
      b.className = "recipe-option kit-recipe";
      b.dataset.rowKey = row.r.id;
      b.setAttribute("aria-pressed", String(row === selected));
      b.innerHTML =
        recipeIcon(row.r,row.item) +
        '<span class="kit-grow"><strong class="rarity-' +
        esc(row.item?.quality || "common") +
        '">' +
        esc(row.r.name) +
        "</strong><small>" +
        timeLabel(row.r.hours) +
        " · " +
        esc(professionRanks[(row.r.rank || 2) - 2] || recipeQuality(row.item)) +
        '</small></span><span aria-hidden="true">›</span>';
      visible.push(b);
    }
    if (rows.length > limit) visible.push(button("Показать ещё", () => { limit += 40; refresh(); }));
    patchAtlasRows(list,visible,(old,fresh) => {
      const pressed = fresh.getAttribute("aria-pressed");
      if (old.getAttribute("aria-pressed") !== pressed) old.setAttribute("aria-pressed",pressed);
      return old.isEqualNode(fresh);
    });
    if (preserveDetail && mountedRecipe === selected.r.id && updateDetail) updateDetail();
    else {
      mountedRecipe = selected.r.id;
      updateDetail = renderRecipeDetail(detail, hero, selected.r, selected.item);
    }
  }
  for (const id of [
    "recipeQuery",
    "recipeProfession",
    "recipeQuality",
    "recipeFilter",
    "recipeSort",
  ])
    $(id).oninput = () => { limit = 40; refresh(); };
  refresh();
  registerScreenUpdate(root,atlasInventoryCommands,() => {
    if (chosen() !== hero || craftTab !== "recipes") return false;
    p = hero ? profile(S,hero) : null;
    items = new Map(S.engine.items.map((row) => [row.id,row]));
    available.clear();
    const buttons = document.createElement("template");
    buttons.innerHTML = recipeProfessionButtons(hero);
    patchAtlasRows(rail,[...buttons.content.children]);
    refreshAtlasText($("craftAvailableTime"),timeLabel(hero ? remaining(S,hero) : 0)+" доступно");
    refresh(true);
    if ($("craftProjectRows")) renderProjects($("craftProjectRows"),hero);
  });
}
function renderRecipeDetail(root, hero, r, item) {
  const names = (ids) =>
    (ids || []).map(
      (id) => S.engine.items.find((i) => i.id === id)?.name || id,
    );
  const profession = S.engine.professions.find((p) => p.id === r.profession_id);
  const requirements = [
    ["Сооружение",r.service && (r.service + (r.facility_rank ? " · ступень " + r.facility_rank : ""))],
    ["Инструменты",[...(r.tools || []),...names(r.equipment)].join(", ")],
    ["Места",(r.locations || []).map((id) => node(id)?.name || id).join(", ")],
  ].filter(([,value]) => value);
  const companion = craftCompanionContext?.recipe === r.id && craftCompanionContext.hero === hero
    ? { npc: craftCompanionContext.npc, action: craftCompanionContext.action } : null;
  const sponsorship = companion && companionActionState(S, actor, hero, companion);
  root.innerHTML =
    '<div class="kit-row recipe-result">' +
    recipeIcon(r,item) +
    '<div class="kit-grow"><div class="eyebrow">' +
    esc(
      (profession?.name || "Ремесло") +
        " · " +
        (professionRanks[(r.rank || 2) - 2] || "БВ +" + r.rank),
    ) +
    '</div><h3 class="rarity-' +
    esc(item?.quality || "common") +
    '">' +
    esc(r.name) +
    "</h3></div>" +
    (!player && item
      ? visualMenu(
          "Действия с рецептом",
          visualAction(
            "Иконка предмета",
            "pickRecipeItemIcon(" + jsid(item.id) + ")",
          ),
        )
      : "") +
    '</div><p class="kit-recipe-description muted">' +
    esc(
      r.description ||
        r.desc ||
        item?.desc ||
        item?.description ||
        "Описание предмета пока не добавлено.",
    ) +
    "</p><small>" +
    esc(recipeQuality(item)) +
    "</small>" +
    (requirements.length
      ? '<dl class="recipe-requirements">' + requirements.map(([label,value]) =>
        '<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join("") + "</dl>"
      : "") +
    (sponsorship?.action ? '<p class="muted">' + esc(sponsorship.npc.title + " · " +
      (companionTerms(sponsorship.action) || "Ремесленная услуга")) + "</p>" : "") +
    equipmentDetails(item, item) + itemSituationalEffects(item) +
    (progressionEnabled(S) && hero ? recipeLearningOptions(hero,r) : "") +
    '<div id="craftCosts"></div><div class="kit-recipe-actions"><div id="craftInputs"></div><div id="craftSubmit"></div></div>' +
    '<div id="craftNotice" class="kit-notice" role="status"></div>';
  if (!hero) {
    $("craftCosts").textContent =
      "Выберите героя, чтобы сверить материалы и время.";
    return;
  }
  $("craftInputs").innerHTML =
    '<div class="kit-quantity"><button type="button" id="craftQtyMinus" aria-label="Уменьшить количество">−</button>' +
    input(
      "Количество",
      "craftQty",
      "number",
      1,
      'min="1" max="1000" step="1"',
    ) +
    '<button type="button" id="craftQtyPlus" aria-label="Увеличить количество">+</button></div>' +
    (r.gold
      ? "<details><summary>Оплатить часть стоимости ресурсом</summary>" +
        pick(
          "Ресурс",
          "craftResource",
          [
            ["", "Монеты"],
            ...pairs(
              S.engine.items.filter(
                (i) => i.profession_id === r.profession_id && i.value_gp > 0,
              ),
            ),
          ],
          "",
        ) +
        input("Стоимость ресурса, зм", "craftCredit", "number", 0, 'min="0" step="0.01"') +
        "</details>"
      : "");
  const payload = () => ({
    hero,
    companion,
    recipe: r.id,
    qty: num("craftQty"),
    resource: $("craftResource")?.value,
    credit: $("craftCredit") ? num("craftCredit") : 0,
  });
  const create = button("Создать", async () => {
    const chosenPayload = payload();
    create.disabled = true;
    try {
      await execute("craft", chosenPayload);
      const project = S.engine.projects.at(-1);
      if (project.status === "active") openCraftTab("projects");
      toast(
        project.status === "done"
          ? "Изготовлено: " + project.name
          : project.status === "failed"
            ? "Проверка изготовления не удалась"
            : "Материалы зарезервированы. Проект можно продолжить на стоянке.",
        project.status === "done" ? "success" : undefined,
      );
    } finally {
      if (create.isConnected) refresh();
    }
  });
  create.className = "primary kit-create";
  $("craftSubmit").append(create);
  function refresh() {
    const box = $("craftCosts");
    try {
      const quote = projectQuote(S, payload());
      const currentSponsor = companion && companionActionState(S,actor,hero,companion);
      const reasons = recipeAvailability(hero, profile(S,hero), r, quote);
      if (currentSponsor?.reason) reasons.push(currentSponsor.reason);
      if (currentSponsor?.action) {
        if (quote.wallet < quote.cost + currentSponsor.action.gold) reasons.push("Не хватает золота на услугу и работу");
        if (remaining(S, hero) <= currentSponsor.action.hours) reasons.push("После услуги не остаётся времени на работу");
      }
      create.disabled = !!reasons.length || !owned(actor, hero);
      const needsProject = quote.work > remaining(S, hero) - (currentSponsor?.action?.hours || 0) && !create.disabled;
      const label = needsProject ? "Начать проект" : "Создать";
      create.setAttribute("aria-label", label);
      create.innerHTML = uiIcon("craft") + esc(label + " ×" + payload().qty);
      box.innerHTML =
        kitSubhead("Реагенты", "В сумках / Нужно") +
        (quote.materials.length
          ? quote.materials
              .map((x) => {
                const material = S.engine.items.find((i) => i.id === x.item);
                return (
                  '<div class="material-line kit-ingredient">' +
                  itemIcon(material) +
                  '<span class="kit-grow">' +
                  esc(material?.name || x.item) +
                  '</span><strong class="' +
                  (x.have >= x.qty ? "game-good" : "game-bad") +
                  '">' +
                  esc(x.have + " / " + x.qty) +
                  "</strong></div>" + (x.have < x.qty ? materialRecipeLinks(x.item,r.id) : "")
                );
              })
              .join("")
          : '<p class="muted">Ингредиенты не требуются.</p>') +
        '<div class="kit-ingredient">' +
        uiIcon("time") +
        '<span class="kit-grow">Время изготовления</span><b>' +
        timeLabel(quote.work) +
        "</b></div>" +
        (quote.cost
          ? '<div class="kit-ingredient">' +
            uiIcon("coins") +
            '<span class="kit-grow">Стоимость</span><b>' +
            esc(quote.cost + " зм") +
            "</b></div>"
          : "");
      if (quote.bonuses.length) box.insertAdjacentHTML("beforeend","<small>"+esc(effectLabels(quote.bonuses).join(" · "))+"</small>");
      const notice = $("craftNotice");
      notice.classList.toggle("game-bad",!!reasons.length);
      if (reasons.length) {
        const list = document.createElement("ul");
        for (const reason of reasons) {
          const line = document.createElement("li");
          line.textContent = reason;
          list.append(line);
        }
        notice.replaceChildren(list);
      } else notice.textContent = needsProject
          ? "Материалы будут зарезервированы. Работу можно продолжить в проектах."
          : "Результат ×" +
            payload().qty * r.quantity +
            ". Материалы и время будут списаны при создании.";
    } catch (error) {
      create.disabled = true;
      $("craftNotice").textContent = error.message;
    }
  }
  for (const [id, delta] of [
    ["craftQtyMinus", -1],
    ["craftQtyPlus", 1],
  ])
    $(id).onclick = () => {
      $("craftQty").value = Math.min(
        1000,
        Math.max(1, (Number(val("craftQty")) || 1) + delta),
      );
      refresh();
    };
  for (const id of ["craftQty", "craftResource", "craftCredit"])
    if ($(id)) $(id).oninput = refresh;
  refresh();
  return refresh;
}
function materialRecipeLinks(item, current) {
  const ways = S.engine.recipes.filter((row) => row.item_id === item && row.id !== current && !row.archived &&
    (!player || !row.hidden)).slice(0,3);
  return ways.length ? '<div class="actions kit-ingredient-links">' +
    ways.map((row) => visualAction("Изготовить материал · " + row.name,"openRecipeEntry(" + jsid(row.id) + ")","ghost")).join("") +
    '</div>' : "";
}
function recipeKnowledgeDialog(hero) {
  if (player || !hero) return;
  const rows = S.engine.recipes.filter((row) => !row.archived);
  const h = profile(S,hero);
  form("Изученные рецепты · " + memberName(heroOf(S,hero)),
    input("Найти рецепт","knowledgeQuery","search") + pick("Рецепт","knowledgeRecipe",[],"") +
    pick("Действие","knowledgeAction",[["learn","Выдать рецепт"],["forget","Убрать из изученных"]],"learn"),
    async () => {
      const id = val("knowledgeRecipe");
      requireThat(id,"Выберите рецепт");
      await execute("recipeKnowledge",{hero,recipe:id,forget:val("knowledgeAction")==="forget"});
      toast("Знания героя обновлены");
    });
  function draw() {
    const term = val("knowledgeQuery").trim().toLowerCase(), forget = val("knowledgeAction") === "forget";
    const choices = forget ? h.recipes.map((id) => rows.find((row) => row.id === id) || {id,name:id}) :
      rows.filter((row) => !h.recipes.includes(row.id));
    const matching = choices.filter((row) => row.name.toLowerCase().includes(term));
    $("knowledgeRecipe").replaceChildren(...matching.slice(0,70).map((row) => new Option(row.name,row.id)));
  }
  $("knowledgeQuery").oninput = draw;
  $("knowledgeAction").onchange = draw;
  draw();
}
function learnBlueprintDialog(id) {
  const stack = S.company.inventory.find((row) => row.id === id);
  const item = stack && S.engine.items.find((row) => row.id === stack.item_id);
  const recipe = item && S.engine.recipes.find((row) => row.id === item.blueprint_recipe_id);
  const hero = stack?.owner?.startsWith("member:") && stack.owner.slice(7);
  if (!hero || !recipe || !owned(actor,hero)) return;
  commandForm("Изучить чертёж", "<p>" + esc(recipe.name) + "</p><p>Из сумок будет списан один чертёж.</p>",
    "learnBlueprint", () => ({hero,stack:id}), "Изучить");
}
function renderProjects(root, hero) {
  root.replaceChildren();
  root.classList.add("kit-projects");
  const groups = { active: [], paused: [], done: [] };
  const labels = {
    active: "Активные",
    paused: "Приостановленные",
    done: "Завершённые",
  };
  for (const j of S.engine.projects) {
    if (player && !owned(actor, j.hero)) continue;
    if (root.id === "craftProjectRows" && (j.status !== "active" || j.hero !== hero)) continue;
    const canContinue =
      hero &&
      facilities(S, j.recipe) &&
      remaining(S, hero) >= 1 &&
      qualifiedProjectWorker(S,hero,j);
    const key =
      j.status === "active" ? (canContinue ? "active" : "paused") : "done";
    groups[key].push(j);
  }
  for (const [key, rows] of Object.entries(groups)) {
    const section = document.createElement("section");
    section.className = "kit-project-group";
    section.innerHTML = "<h3>" + labels[key] + "</h3>";
    if (!rows.length && root.id === "craftProjectRows") continue;
    if (!rows.length)
      section.insertAdjacentHTML(
        "beforeend",
        '<p class="muted">В этом списке пока нет проектов.</p>',
      );
    for (const j of root.id === "craftProjectRows" ? rows.slice(0,4) : rows) {
      const row = document.createElement("article"),
        member = S.company.members.find((m) => m.id === j.hero);
      row.className = "project-row";
      const reserved = j.reserve.map(
        (line) =>
          (S.engine.items.find((i) => i.id === line.item)?.name || line.item) +
          " × " +
          line.qty,
      );
      const workers = j.contributors.map((c) => {
        const person = c.staff
          ? companySpecialists(S).find((m) => m.id === c.staff)
          : S.company.members.find((m) => m.id === c.hero);
        if (player && person?.hidden) return "Скрытый участник";
        return person ? memberName(person) : "Бывший участник";
      });
      const status = {
        active: key === "paused" ? "Ожидает подходящей стоянки" : "В работе",
        done: "Готово",
        failed: "Неудача",
        cancelled: "Отменён",
      };
      row.innerHTML =
        '<h4 class="kit-row">' +
        recipeIcon(j.recipe) +
        esc(j.name) +
        "</h4><p>" +
        esc(
          [
            member ? memberName(member) : "Бывший участник",
            status[j.status],
            "Осталось " + timeLabel(j.left),
          ].join(" · "),
        ) +
        '</p><progress aria-label="Ход проекта" max="' +
        esc(j.work) +
        '" value="' +
        esc(j.work - j.left) +
        '"></progress>' +
        '<p class="muted">' +
        (j.status === "active" ? "В резерве" : "Материалы проекта") +
        " · " +
        esc(reserved.join(", ") || "без материалов") +
        "</p>" +
        (workers.length
          ? '<p class="muted">Участники · ' +
            esc([...new Set(workers)].join(", ")) +
            "</p>"
          : "");
      if (hero && j.status === "active") {
        const max = Math.floor(Math.min(j.left, remaining(S, hero)));
        if (
          max > 0 &&
          facilities(S, j.recipe) &&
          qualifiedProjectWorker(S,hero,j)
        )
          row.append(
            button("Продолжить", () =>
              commandForm(
                "Продолжить проект",
                input(
                  "Часов",
                  "wh",
                  "number",
                  max,
                  'min="1" max="' + max + '"',
                ),
                "work",
                () => ({ hero, project: j.id, hours: num("wh") }),
              ),
            ),
          );
        if (hero === j.hero)
          row.append(
            button("Отменить проект", () =>
              commandForm(
                "Отмена проекта",
                "<p>Возврат материалов · " +
                  esc((S.engine.refund ?? 1) * 100) +
                  "%</p>",
                "cancelProject",
                () => ({ hero, project: j.id }),
              ),
            ),
          );
      }
      section.append(row);
    }
    root.append(section);
  }
  if (root.id === "craftProjectRows") root.parentElement.hidden = !root.children.length;
  if (panelVisible("craft.recipes") && !S.engine.projects.length && root.id !== "craftProjectRows")
    root.append(
      button("Открыть книгу рецептов", () => openCraftTab("recipes")),
    );
}
function heroStats() {
  const id = chosen(),
    p = profile(S, id);
  const abilityRows = Object.entries(stats)
    .map(
      ([k, name]) =>
        "<div><strong>" +
        esc(name) +
        " " +
        esc(p.stats[k]) +
        " (" +
        signed(Math.floor((p.stats[k] - 10) / 2)) +
        ')</strong><p class="muted">' +
        esc(rulebook.abilityNotes[k]) +
        "</p></div>",
    )
    .join("");
  const skillRows = Object.entries(skills)
    .map(
      ([name, stat]) =>
        "<div><strong>" +
        esc(name) +
        '</strong><p class="muted">' +
        esc(
          stats[stat] +
            " · " +
            ["Без владения", "Владение", "Компетентность"][p.skills[name] || 0],
        ) +
        "</p><p>" +
        esc(rulebook.skillNotes[name] || "") +
        "</p></div>",
    )
    .join("");
  openModal(
    "Характеристики · " + memberName(heroOf(S, id)),
    "<p>Уровень " +
      esc(p.level) +
      " · БВ +" +
      esc(bv(p)) +
      '</p><div class="stat-grid">' +
      abilityRows +
      '</div><details><summary>Навыки</summary><div class="stat-grid">' +
      skillRows +
      "</div></details>" +
      '<small>Книга игрока 2024 · с. 10, 14</small><div class="actions" id="statActions"></div>',
  );
  $("statActions").append(button("Сделать проверку", rollForm));
  if (owned(actor, id))
    $("statActions").append(button("Настроить героя", () => editMember(id)));
}
function trainingDialog(hero, profession, companion = null, terms = "", first = false) {
  first ||= progressionEnabled(S) && !learnedProfession(profile(S,hero),profession);
  const offer = trainingOffer(S, profession, first ? 2 : bv(profile(S, hero)), !!companion,first);
  if (!offer) return toast("Нужна стоянка с наставником");
  commandForm("Обучение",
    terms + "<p>" + esc(timeLabel(offer.hours) + " · " + goldText(offer.fee)) + "</p>",
    first ? "studyProfession" : "train", () => ({ hero, profession, companion }));
}
function renderWorkshop() {
  renderWorkshopWorkspace();
}
