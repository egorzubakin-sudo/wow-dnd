function kitHomeRow(label, detail, icon, action, image = "") {
  if (!playerLinkVisible(action)) return "";
  return (
    '<button class="kit-listrow" onclick="' + action + '">' +
    (image ? '<img class="kit-feed-thumb" src="' + esc(image) + '" alt="" loading="lazy">' : uiIcon(icon)) +
    '<span class="kit-grow"><b>' + esc(label) + '</b><small>' +
    esc(detail) + '</small></span><span aria-hidden="true">›</span></button>'
  );
}

// Pins belong to this browser profile, campaign and hero. Never write them to the shared save.
function homePinKey() {
  return "goals:" + JSON.stringify([sharedGame?.campaign || uxPrepare().id, chosen()]);
}
function homePins() {
  const ids = uiPreferences()[homePinKey()];
  return new Set(Array.isArray(ids) ? ids : []);
}
function canPinGoal() {
  return chosen() && panelVisible("contracts") && panelVisible("home.brief") && !previewReadOnly;
}
function pinGoalButton(id) {
  if (!canPinGoal()) return "";
  const pinned = homePins().has(id);
  return '<button class="goal-pin" aria-pressed="'+pinned+'" onclick="toggleHomeGoal('+jsid(id)+',this)">'+
    (pinned ? "Открепить" : "Закрепить на главной")+'</button>';
}
function toggleHomeGoal(id,button) {
  if (!canPinGoal() || !S.contracts.some(q => q.id===id && !q.archived && !q.hidden)) return;
  const pins = homePins();
  if (!pins.delete(id)) pins.add(id);
  try {
    saveUiPreferences({[homePinKey()]:[...pins]});
  } catch {
    return toast("Браузер не смог сохранить выбор");
  }
  button.setAttribute("aria-pressed",String(pins.has(id)));
  button.textContent = pins.has(id) ? "Открепить" : "Закрепить на главной";
  if (tab==="home") render();
  toast(pins.has(id) ? "Задание закреплено на главной" : "Задание откреплено");
}
function homeGoalSelection() {
  if (!panelVisible("contracts") || !panelVisible("home.brief")) return null;
  const byId = new Map(S.contracts.filter(q => !q.archived && !q.hidden).map(q => [q.id,q]));
  const pinned = [...homePins()].reverse().map(id => byId.get(id)).filter(Boolean);
  const quests = pinned.length ? pinned : [...byId.values()].filter(q => q.status==="active" &&
    (!q.hero_id || q.hero_id===chosen())).slice(0,3);
  return {quests, pinned:!!pinned.length};
}
function homeGoalCards({quests,pinned}) {
  const cards = quests.map(q => {
    const state = questState(q);
    const detail = [state.label,questPlace(q)].filter(Boolean).join(" · ");
    return '<button class="home-goal quest-'+esc(state.key)+'" onclick="openMapQuest('+jsid(q.id)+')">'+
      (questIllustration(q) || questSeal(q,state))+'<span><small>'+esc(detail)+'</small><strong>'+esc(q.title)+
      '</strong>'+(q.objectives ? '<span>'+esc(excerpt(q.objectives,110))+'</span>' : '')+'</span></button>';
  });
  const title = pinned ? "Мои цели" : "Текущие задания";
  return '<div class="kit-subhead"><h3>'+title+'</h3>'+kitLink("Журнал заданий","switchTab(\'contracts\')","contracts")+'</div>'+
    (cards.length ? '<div class="home-goals">'+cards.slice(0,3).join("")+'</div>' :
      '<p class="muted">Откройте задание и нажмите «Закрепить на главной», чтобы следить за ним здесь.</p>')+
    (cards.length>3 ? '<details><summary>Ещё целей · '+(cards.length-3)+'</summary><div class="home-goals">'+cards.slice(3).join("")+'</div></details>' : "");
}

function renderHome() {
  const p = getHomePrefs(), c = S.company, hero = chosen();
  const stay = currentStay(S), phase = S.journey ? "travel" : S.engine.phase;
  const place = locLabel(c.location);
  const goals = homeGoalSelection();
  const ready = S.contracts.filter((q) => !q.archived && !q.hidden && q.status === "available");
  const active = S.contracts.filter((q) => !q.archived && !q.hidden && q.status === "active");
  const letters = visiblePortalRows("mail").filter((x) => !x.hidden && published("mail", x) && !x.read && !uxReadSet()[1].has("mail:" + x.id));
  const points = publicItems("achievements").filter((x) => !x.archived && hasGrant(x, "company")).length;
  const advances = Object.values(c.talents).filter(Boolean).length;
  const heroes = c.members.filter((m) => m.active && (!player || !m.hidden));
  const building = companyProjects(S).filter((row) => activeConstruction(row) && (!player || !row.hidden));
  const chronicle = publicItems("chronicle").filter((x) => !x.archived).sort(
    (a, b) => n(b.year) - n(a.year) || n(b.day) - n(a.day),
  );
  const stories = ["news", "rumors"].filter(k => panelVisible("news."+k)).flatMap((kind) =>
    publicItems(kind).filter((x) => !x.archived).map((x) => ({ kind, x })),
  ).sort((a, b) => n(b.x.year) - n(a.x.year) || n(b.x.day) - n(a.x.day));
  const settings = visualMenu("Главная страница",
    (!player ? visualAction("Интерфейс игроков", "workshopSection='layout';switchTab('workshop')") : "") +
    visualAction("Настроить блоки", "openHomeAppearance()") +
    (!player ? visualAction("Изменить обложку", "uxCover()") : ""),
  );
  const links = [
    ["news", "Вестник", stories.length + " записей"],
    ["worldbook", "Хроники Азерота", S.worldBook.chapters.length + " глав"],
    ["diplomacy", "Дипломатия", S.diplomacy.filter(visibleDiplomacy).length + " отношений"],
    ["contracts", "Доска заданий", ready.length + " доступно"],
    ["bank", "Общий банк", c.inventory.filter((x) => !x.owner && canSeeStack(x)).length + " позиций"],
    ["mail", "Почта", letters.length + " непрочитанных"],
    ["chronicle", "Летопись", chronicle.length + " записей"],
    ["achievements", "Достижения", points + " у отряда", "openCompanyAchievements()"],
  ];
  const data = [
    ["coins", c.gold.toLocaleString("ru-RU") + " зм", "Общая казна", "bank"],
    ["company", heroes.length, "Герои", "company"],
    ["camp", advances, "Улучшения лагеря", "camp"],
    ["achievements", points, "Достижения", "achievements", "openCompanyAchievements()"],
  ];
  $("main").innerHTML = `<div class="atlas-kit kit-home">
    <div class="kit-home-masthead">
    <section data-home="welcome" class="kit-wideart kit-welcome" aria-labelledby="campaign-home-title">
      <img class="kit-cover-image" src="${esc(uxPrepare().cover || safeImage(S.settings.visual?.covers?.company) || kitArtUrl("hero"))}" alt="">
      <div class="kit-herotext">
        <div class="eyebrow">${esc(dayLabel())}</div>
        <h2 id="campaign-home-title">${esc(c.name)}</h2>
        ${place ? "<p>" + esc(place) + "</p>" : ""}
        ${p.hero ? '<div class="actions">' +
          kitLink(hero ? "Мой герой" : "Открыть карту", hero ? "switchTab('hero')" : "switchTab('map')", hero ? "company" : "map", "primary") +
          (!player && !S.map ? visualAction("Загрузить карту", "$('mapFile').click()") : "") +
          '</div>' : ""}
      </div>
      <div class="kit-hero-actions">${settings}</div>
    </section>
    ${homePhasePanel(hero, stay, active, phase, chronicle, goals)}
    </div>
    <section data-home="brief">
      ${goals ? '<div id="homeGoals">'+homeGoalCards(goals)+'</div>' : ""}
    ${p.stats ? '<div class="home-company-brief"><div class="home-company-portraits" data-panel="company.heroes">'+heroes.slice(0,5).map((member) =>
      '<span title="'+esc(memberName(member))+'">'+kitAvatar(member)+'</span>').join("")+'</div>'+
      (progressionEnabled(S) && panelVisible("camp.construction") ? '<div>'+kitLink("Строительство · "+building.length,"switchTab(\'camp\')","camp","ghost")+'</div>' : "")+'</div>' : ""}
    </section>
    ${p.stats ? '<div data-home="metrics" class="kit-home-metrics">' + data.filter(([,,,target]) => panelVisible(target)).map(([icon, value, label, target, action]) =>
      '<button onclick="' + (action || "switchTab(" + jsid(target) + ")") + '">' + uiIcon(icon) +
      '<span><strong>' + esc(value) + '</strong><small>' + esc(label) + '</small></span></button>',
    ).join("") + '</div>' : ""}
    ${p.feed ? `<div class="kit-home-grid">
      <section class="home-gazette" data-home="news">
        <div class="kit-subhead"><h3>Вести из Азерота</h3>${visualAction("Весь вестник →", "switchTab('news')", "ghost")}</div>
        <div class="kit-panel kit-feed">${stories.slice(0, 3).map(({ kind, x }) =>
          kitHomeRow(x.title, portalMeta(x) || excerpt(x.body, 115), "news",
          "switchTab('news');openPortalRecord(" + jsid(kind) + "," + jsid(x.id) + ")",
          safeImage(x.image) || kitArtUrl(kind === "rumors" ? "market" : "news")),
        ).join("") || emptyScene("Вестник ждёт первых сообщений.")}</div>
      </section><aside data-home="inbox">
        ${kitSubhead(!panelVisible("mail") ? "Достижения" : panelVisible("achievements") || panelVisible("personalAchievements") ? "Письма и достижения" : "Письма")}
        <div class="kit-panel kit-feed">
          ${kitHomeRow(letters[0]?.title || "Почта", letters.length + " новых", "mail", "switchTab('mail')")}
          ${homeAchievements(hero)}
        </div>
      </aside>
    </div>` : ""}
    ${p.shortcuts ? '<details data-home="shortcuts"><summary>Быстрые ссылки</summary><div class="kit-home-shortcuts">' + links.filter(([id]) => panelVisible(id) && p.tiles[id] !== false)
      .map(([id, label, detail, action]) => kitHomeRow(label, detail, id, action || "switchTab(" + jsid(id) + ")")).join("") + '</div></details>' : ""}
    ${p.footer ? '<div data-home="footer" class="actions kit-home-footer">' +
      kitLink("Книга знакомств", "switchTab('people')", "people") +
      kitLink("Фракции", "switchTab('factions')", "factions") +
      kitLink("Кодекс", "switchTab('codex')", "codex") +
      kitLink("Журнал приключений", "switchTab('journal')", "journal") + '</div>' : ""}
  </div>`;
  const root = $("main").firstElementChild;
  filterPlayerPanels(root);
  arrangePlayerHome(root);
  bindKitHero();
}

function homeAchievements(hero) {
  const personal = hero ? "hero:" + hero : "", grants = [panelVisible("achievements") && "company", panelVisible("personalAchievements") && personal].filter(Boolean);
  const recent = publicItems("achievements").filter((a) => !a.archived && grants.some((key) => hasGrant(a, key)))
    .sort((a, b) => (b.grants?.filter((g) => grants.includes(g.recipient)).at(-1)?.date || "")
      .localeCompare(a.grants?.filter((g) => grants.includes(g.recipient)).at(-1)?.date || "", "ru", { numeric: true }));
  return recent.slice(0, 2).map((a) =>
    kitHomeRow(a.title, achievementTitleOnly(a) ? "" :
      hasGrant(a, personal) ? "Личное достижение" : "Достижение компании", "achievements",
      "openPortalRecord('achievements'," + jsid(a.id) + ")")).join("") ||
    kitHomeRow("Достижения компании", "Новых достижений пока нет", "achievements", "openCompanyAchievements()");
}
function homePhasePanel(hero, stay, active, phase, chronicle, goals) {
  let title, detail, controls;
  const stayPhase = phase === "stay" && stay;
  if (stayPhase) {
    title = locLabel(stay.location) || stay.name || "Стоянка";
    detail = !panelVisible("stay") ? "" : hero ? "Стоянка на "+stay.days+" дн." : "Выберите героя";
    const activities = panelVisible("stay") && hero && owned(actor,hero) ? stayGatheringOptions(hero,stay)
      .filter(([p,state]) => !state.reason && panelVisible(p.id==="forage" ? "stay.common" : "stay.gathering")) : [];
    const errands = panelVisible("stay.local") && panelVisible("contracts") && hero && owned(actor,hero)
      ? S.contracts.filter(q => !goals?.quests.includes(q) && playableErrand(q,hero)) : [];
    const projects = S.engine.projects.filter((p) => panelVisible("stay.active") && p.status === "active" && p.hero === hero);
    controls = !panelVisible("stay") ? "" : kitLink("Открыть стоянку", "switchTab('stay')", "stay", "primary") +

      homeActivityButtons(activities.slice(0,3)) +
      companionRows("stay").filter(() => panelVisible("stay.local")).filter((entry) => !entry.reason).slice(0, 2).map(({npc, action}) =>
        kitHomeRow(action.name, npc.title, actionIcons[action.kind], "openCompanionAction(" + jsid(npc.id) + "," + jsid(action.id) + ")")).join("") +
      errands.slice(0, 2).map((q) => kitHomeRow(q.title, "Местное поручение", "contracts",
        "localBoard(" + jsid(q.id) + ")")).join("") +
      projects.slice(0, 2).map((p) => kitHomeRow(p.name, timeLabel(p.left) + " осталось", "craft",
        "openCraftTab('projects')")).join("") +
      (panelVisible("stay.history") && hero && stay.history.some((r) => r.hero === hero) ? '<div class="home-last-activity" id="homeActivity"></div>' : "");
  } else if (phase === "travel") {
    const journey = S.journey, routeRecord = journey && route(journey.routeId), allowed = routeRecord && visibleRoute(routeRecord);
    title = allowed ? routeLabel(routeRecord) : journey ? "Компания в пути" : "Подготовка к пути";
    const guide = S.company.members.find((m) => m.id === journey?.guide && (!player || !m.hidden || owned(actor, m.id)));
    detail = [allowed ? locLabel(journey.from) : locLabel(S.company.location),
      journey ? "День пути " + Math.max(1, S.company.day - (journey.start ?? S.company.day) + 1) + " из " + Math.max(1, journey.days) : "",
      guide ? "Проводник · " + memberName(guide) : ""].filter(Boolean).join(" · ");
    controls = kitLink("Открыть маршрут", "switchTab('map')", "map", "primary") +
      (allowed && canTravel() && journey.outcome === null ? visualAction("Определить событие", "rollJourney()") : "") +
      (allowed && !player && journey.outcome !== null ? visualAction("Завершить переход", "finishJourney()") : "") +
      (!journey && canTravel() ? visualAction("Выбрать маршрут", "choosePartyRoute()") : "");
  } else {
    title = locLabel(S.company.location) || "Приключение";
    detail = panelVisible("contracts") && active.length ? "Действующих заданий · " + active.length : "Компания готовится к следующему делу.";
    const events = S.journal.filter((e) => !e.hidden && ["contract", "story", "session", "travel", "event"].includes(e.kind));
    controls = kitLink("Задания", "switchTab('contracts')", "contracts", "primary") +
      kitLink("Карта", "switchTab('map')", "map") + kitLink("Журнал", "switchTab('journal')", "journal") +
      (hero ? kitLink("Мой герой", "switchTab('hero')", "company") : "") +
      active.filter(q => !goals?.quests.includes(q)).slice(0, 3).map((q) => kitHomeRow(q.title, "Действующее задание", "contracts",
        "openMapQuest(" + jsid(q.id) + ")")).join("") +
      chronicle.slice(0, 1).map((row) => kitHomeRow(row.title, "Летопись компании", "chronicle",
        "openPortalRecord('chronicle'," + jsid(row.id) + ")")).join("") +
      events.filter(() => panelVisible("journal")).slice(0, 2).map((row) => kitHomeRow(row.title, portalDate(row), "journal",
        "uxOpen('journal'," + jsid(row.id) + ")")).join("");
  }
  return '<section data-home="phase" class="kit-panel kit-today home-phase"><div class="eyebrow">Сейчас · ' +
    esc(phases[phase] || "") + '</div><h3>' + esc(title) + '</h3><p class="muted">' + esc(detail) +
    '</p>' + (hero ? '<div class="home-player">'+kitAvatar(heroOf(S,hero))+
      (kitHeroSelect(hero) || '<strong>'+esc(memberName(heroOf(S,hero)))+'</strong>')+'</div>' : "") +
    (stayPhase && hero && panelVisible("stay") ? stayTimeBar(hero,stay) : "") +
    '<div class="actions home-phase-actions">' +
    (!player && pendingErrands(S).length ? kitHomeRow("Рассмотреть поручения","На рассмотрении · "+pendingErrands(S).length,
      "contracts","errandRequestsPage()") : "") +
    (panelVisible("contracts") && hero && pendingErrands(S,hero).length ? kitHomeRow("Поручения ожидают ответа","На рассмотрении · "+pendingErrands(S,hero).length,
      "contracts","localBoard()") : "") + controls + '</div></section>';
}
function homeActivityButtons(activities) {
  return (activities.length ? '<div class="home-activities">'+activities.map(([p,state]) =>
        '<button onclick="openHomeActivity('+jsid(p.id)+')">'+professionIcon(p)+'<b>'+esc(p.name)+
        '</b><small>'+esc(timeLabel(state.details.hours))+'</small></button>').join("")+'</div>' : "");
}
function openHomeActivity(id) {
  const stay = currentStay(S), hero = chosen();
  if (!stay || !hero || !owned(actor,hero) || !panelVisible(id==="forage" ? "stay.common" : "stay.gathering")) return;
  const option = stayGatheringOptions(hero,stay).find(([p,state]) => p.id===id && !state.reason);
  if (!option) return;
  const [profession] = option;
  activityDialog(hero, profession, stay);
}
onRender.push(() => {
  if ($("homeActivity")) recentActivity($("homeActivity"), chosen(), currentStay(S));
});
let kitMailSelection = "";
function selectKitMail(id) {
  if (!visiblePortalRows("mail").some((row) => row.id === id)) return;
  kitMailSelection = id;
  uxMarkRead(["mail:" + id]);
  renderMail();
  $("kitMailLetter")?.focus({ preventScroll: true });
  if (matchMedia("(max-width: 700px)").matches)
    $("kitMailLetter")?.scrollIntoView({ block: "start" });
}
function renderMail() {
  const rows = visiblePortalRows("mail").filter((x) => portalQuery(x)).sort(
    (a, b) => n(b.year) - n(a.year) || n(b.day) - n(a.day),
  );
  const letter = rows.find((x) => x.id === kitMailSelection) || rows[0];
  const read = uxReadSet()[1];
  $("main").innerHTML = `<div class="screen visual-screen">
    ${sectionHeader("Корреспонденция", "Письма, приглашения и вести от знакомых.", portalCreate("mail", "Новое письмо"))}
    <div class="visual-filters">${portalSearchField("Найти письмо")}</div>
    ${letter ? `<div class="kit-mail-layout">
      <section class="kit-quest-list">${rows.map((x) =>
        '<button class="kit-quest-line" aria-pressed="' + (x === letter) +
        '" onclick="selectKitMail(' + jsid(x.id) + ')">' + libraryIcon(x, iconDefaults.nav.mail) +
        '<span class="kit-grow"><strong>' + esc(x.title) + '</strong><small>' +
        esc([portalDate(x), x.source, !x.read && !read.has("mail:" + x.id) ? "Новое" : ""].filter(Boolean).join(" · ")) +
        '</small></span><span aria-hidden="true">›</span></button>',
      ).join("")}</section>
      <article class="kit-paper" id="kitMailLetter" tabindex="-1">
        <div class="eyebrow">${esc([letter.category, portalDate(letter)].filter(Boolean).join(" · "))}</div>
        <h3>${esc(letter.title)}</h3>
        ${letter.source ? '<p class="kit-letter-source">' + esc(letter.source) + '</p>' : ""}
        ${safeImage(letter.image) ? sectionArt(letter.image, "cover", "") : ""}
        <p class="record-body">${esc(letter.body || "Текст письма пока пуст.")}</p>
        ${!player && letter.notes ? '<p class="record-body kit-letter-note">' + esc(letter.notes) + '</p>' : ""}
        <div class="actions">
          ${letter.fromHero && owned(actor,letter.toHero) && companyPeer(letter.fromHero,letter.toHero)
            ? visualAction("Ответить","companyLetter("+jsid(letter.fromHero)+","+jsid(letter.toHero)+")","primary") : ""}
          ${uxFavButton("mail", letter.id)}
          ${locLabel(letter.location) ? uxBtn("node", letter.location, locLabel(letter.location)) : ""}
          ${!player && !letter.read ? visualAction("Отметить прочитанным", "markMail(" + jsid(letter.id) + ")") : ""}
          ${portalMenu("mail", letter)}
        </div>
      </article>
    </div>` : emptyScene(searchText ? "По этому запросу писем нет." : "У компании пока нет писем.")}
  </div>`;
  bindPortalSearch(renderMail);
  uxLinkify($("kitMailLetter"));
}
