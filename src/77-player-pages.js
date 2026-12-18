let heroProfileTab = "stats";
function openHeroProfile(id = chosen()) {
  if (!id || !owned(actor, id)) return;
  activeHero = id;
  heroProfileTab = "stats";
  closeModal();
  switchTab("hero");
}

function previewHero(id) {
  if (player || !S.company.members.some((row) => row.id === id)) return;
  previewActor = actor;
  previewReadOnly = true;
  actor = { role: "player", nick: actor.nick, name: actor.name, heroes: [id] };
  player = true;
  openHeroProfile(id);
}
function returnFromHeroView() {
  if (!previewReadOnly || !previewActor) return;
  actor = previewActor;
  previewActor = null;
  previewReadOnly = false;
  player = false;
  applyUiScale();
  closeModal();
  switchTab("hero");
}
function selectHeroProfileTab(section) {
  heroProfileTab = section;
  renderHero();
  $("heroProfileTabs")?.querySelector('[aria-pressed="true"]')?.focus();
}
function renderHero() {
  const hero = chosen(), root = $("main");
  if (!hero) {
    root.innerHTML = '<div class="atlas-kit"><h2>Мой герой</h2>' +
      emptyScene("Герой ещё не назначен.", !player ? visualAction("Создать героя", "editMember()") : "") + '</div>';
    return;
  }
  const member = heroOf(S, hero), p = profile(S, hero), canAct = owned(actor, hero);
  const profileTabs = Object.entries(playerPanels.hero).filter(([id]) => id !== "wallet" && panelVisible("hero."+id));
  if (!profileTabs.some(([id]) => id === heroProfileTab)) heroProfileTab = profileTabs[0]?.[0];
  const options = (canAct ? visualAction("Редактировать профиль", "editMember(" + jsid(hero) + ")") : "") +
    (!player ? visualAction("Изученные рецепты", "recipeKnowledgeDialog(" + jsid(hero) + ")") +
      visualAction("Посмотреть от лица героя", "previewHero(" + jsid(hero) + ")") : "");
  root.innerHTML = `<div class="atlas-kit kit-hero-page">
    <div class="kit-sectionhead"><div><div class="eyebrow">Мой герой</div><h2>${esc(memberName(member))}</h2>
    <p>${esc(kitHeroDescription(p))}</p></div><div class="actions">${kitHeroSelect(hero)}${visualMenu("Действия с героем", options)}</div></div>
    ${previewReadOnly ? '<p class="kit-notice">Просмотр от лица героя</p>' : ""}
    <div class="kit-company-layout">
      <section class="kit-panel kit-company-portrait">
        ${sectionArt(member.image, "portrait", "", "", iconPath(iconDefaults.components.hero))}
        <div class="eyebrow">${esc(member.role || "Участник компании")}</div>
        ${affiliationBadge(member)}
        <div data-panel="hero.wallet" class="hero-wallet"><div><small>Личный кошелёк</small><strong>${atlasMeter(hero,p.wallet,"gold")}</strong></div>${heroWalletActions(hero)}</div>
        <div class="kit-quick">
          ${kitLink("Сумки", "switchTab('bags')", "bank")}
          ${kitLink("Рецепты", "openCraftTab('recipes')", "craft")}
          ${kitLink("Достижения", "switchTab('personalAchievements')", "achievements")}
        </div>
      </section>
      ${profileTabs.length ? `<section class="kit-panel hero-details">
        <div class="kit-tabs" id="heroProfileTabs" aria-label="Разделы профиля">${profileTabs.map(([id, label]) =>
          '<button class="kit-tab" aria-pressed="' + (id === heroProfileTab) + '" onclick="selectHeroProfileTab(' +
          jsid(id) + ')">' + label + '</button>').join("")}</div>
        ${heroProfileTab === "stats" ? renderHeroChecks(p, canAct) :
          heroProfileTab === "bio" ? '<h3>Биография</h3><p class="record-body">' + esc(member.bio || "Биография пока не записана.") + '</p>' :
          renderHeroProfessions(p)}
      </section>` : ""}
    </div>
  </div>`;
  filterPlayerPanels(root);
  bindKitHero();
}
function renderHeroChecks(p, canAct) {
  return `<div class="kit-subhead"><h3>Характеристики</h3><small>Бонус владения +${bv(p)}</small></div>
    <div class="kit-stat-grid">${Object.entries(stats).map(([key, label]) => {
      const mod = signed(ability(p, { stat: key }, () => 1).mod);
      return '<div><small>' + esc(label) + '</small><strong>' + esc(p.stats[key]) + '</strong>' +
        (canAct ? visualAction(mod, "rollForm(" + jsid(key) + ")") : '<small>' + mod + '</small>') + '</div>';
    }).join("")}</div>
    ${kitSubhead("Навыки")}
    ${Object.keys(skills).map((skill) => {
      const mod = signed(ability(p, { skill }, () => 1).mod);
      return '<div class="kit-profile-skill"><span class="kit-grow">' + esc(skill) + '</span>' +
        (canAct ? '<button class="ghost" aria-label="' + esc("Проверка · " + skill) +
          '" onclick="rollForm(\'\',' + jsid(skill) + ')">' + mod + '</button>' : '<b>' + mod + '</b>') + '</div>';
    }).join("")}
    <div class="actions">${canAct ? visualAction("Произвольная проверка", "rollForm()") : ""}
      ${visualAction("Журнал проверок", "rollHistory()", "ghost")}</div>`;
}
function renderHeroProfessions(p) {
  const professions = S.engine.professions.filter((row) => p.professions.includes(row.id));
  return '<h3>Профессии</h3>' + (professions.map((record) => {
    const eligible = eligibleProfession(S, p, record.id);
    const rank = professionRank(p, record.id);
    return '<div class="kit-listrow">' + professionIcon(record) +
      '<span class="kit-grow"><b>' + esc(record.name) + '</b><small>' +
      esc(eligible ? professionRanks[rank - 2] || "Ранг " + rank : "Требуется владение") + '</small></span></div>';
  }).join("") || emptyScene("У героя пока нет выбранных профессий.")) +
    '<div class="actions">' + visualAction("Открыть профессии", "openCraftTab('professions')") + '</div>';
}
function heroWalletActions(hero) {
  if (!owned(actor, hero)) return "";
  return visualMenu("Действия с кошельком",
    visualAction("Внести золото в казну", "donateTradeGold()") +
    (!player ? visualAction("Перевести из казны", "transferPersonalGold()") : ""));
}
function transferPersonalGold() {
  if (player || !chosen()) return;
  const hero = chosen();
  commandForm("Перевод между казной и кошельком",
    input("Зм (отрицательное — в казну)", "amt", "number", 1), "gold",
    () => ({ hero, amount: num("amt") }));
}
function personalSlots(hero, workspace = false) {
  let rows = S.company.inventory.filter((x) => x.owner === "member:" + hero && canSeeStack(x) && inventoryAvailable(x));
  const query = personalInventoryQuery.trim().toLocaleLowerCase("ru");
  rows = rows.filter((x) => (!personalInventoryGroup || inventoryGroup(inventoryDefinition(S,x)) === personalInventoryGroup) &&
    (!query || [x.name,x.category,x.desc].some((value) => String(value || "").toLocaleLowerCase("ru").includes(query))));
  rows.sort((a,b) => (personalInventoryOrder === "qty" ? b.qty-a.qty : personalInventoryOrder === "quality" ?
    ITEM_QUAL.findIndex(([id]) => id === b.quality)-ITEM_QUAL.findIndex(([id]) => id === a.quality) : 0) ||
    a.name.localeCompare(b.name,"ru"));
  if (workspace && progressionEnabled(S) && !personalInventoryList && !query && !personalInventoryGroup)
    return inventoryCellPage(rows,"member:"+hero,personalSlotPages.get(hero) || 0,"setPersonalSlotPage");
  return rows.length ? slotGrid(rows) : "";
}
function setPersonalSlotPage(page) {
  const hero = chosen();
  if (!hero) return;
  personalSlotPages.set(hero,page);
  $("bagRows").innerHTML = personalSlots(hero,true);
  renderInventoryInspector();
  $("bagRows").querySelector('.inventory-pager button:not(:disabled)')?.focus({preventScroll:true});
}
function personalBagContent(hero, workspace = false) {
  const owner = "member:"+hero, equipped = progressionEnabled(S);
  const capacity = equipped ? '<div id="bagCapacity">' + inventoryCapacitySummary(owner) + '</div>' : "";
  const gear = equipped ? '<div id="bagAttachments">' + inventoryAttachments(owner) + '</div>' : "";
  const contents = '<section id="bagRows" class="personal-bags' + (workspace && personalInventoryList ? " inventory-list-view" : "") + '">' +
    (personalSlots(hero,workspace) || emptyScene("Сумки пусты")) + '</section>';
  const controls = progressionInventoryControls(hero,workspace);
  const wallet = '<div class="hero-wallet"><div><small>Личный кошелёк</small><strong>' +
    atlasMeter(hero,profile(S, hero).wallet,"gold") + '</strong></div>' + heroWalletActions(hero) +
    '</div>';
  return workspace ?
    '<aside class="inventory-sidebar" aria-label="Экипировка и сумки">' + wallet + capacity + gear + '</aside>' +
    '<div class="inventory-browser">' + controls +
    contents + '</div>' + inventoryInspectorMarkup() :
    wallet + capacity + controls + contents + gear;
}
function togglePersonalInventoryView() {
  personalInventoryList = !personalInventoryList;
  renderBags();
  $("personalInventoryView")?.focus({preventScroll:true});
}
function bagPage() {
  if (!panelVisible("bags")) return;
  const hero = chosen();
  if (!hero) return;
  openModal("Сумки · " + memberName(heroOf(S, hero)), personalBagContent(hero) +
    '<div class="actions">' + kitLink("Открыть личные сумки", "closeModal();switchTab('bags')", "bank") +
    itemCatalogLink(hero, "Добавить из каталога") + '</div>');
  bindProgressionInventory(hero);
}
function renderBags() {
  const hero = chosen();
  $("main").innerHTML = '<div class="atlas-kit">' + sectionHeader("Личные сумки",
    hero ? memberName(heroOf(S, hero)) : "Выберите героя",
    kitHeroSelect(hero) + (hero ? itemCatalogLink(hero, "Добавить из каталога") : "")) +
    (hero ? '<div class="hero-bags inventory-workspace">' + personalBagContent(hero,true) + '</div>' :
      emptyScene("Сумки доступны назначенному герою.")) + '</div>';
  bindKitHero();
  bindProgressionInventory(hero);
  renderInventoryInspector();
  const host = $("main").querySelector(".hero-bags");
  if (host) registerScreenUpdate(host,atlasInventoryCommands,() => {
    if (chosen() !== hero) return false;
    const next = document.createElement("template"), grid = $("bagRows").querySelector(".inventory-slots");
    next.innerHTML = personalSlots(hero,true);
    const proposed = next.content.firstElementChild;
    const rows = host.querySelector(".personal-bags");
    if (grid && proposed) patchAtlasRows(grid,[...proposed.children],(old,fresh) => {
      if (!old.classList.contains("inventory-slot") || !fresh.classList.contains("inventory-slot")) return old.isEqualNode(fresh);
      if (old.getAttribute("style") !== fresh.getAttribute("style") ||
          !old.firstElementChild.isEqualNode(fresh.firstElementChild)) return false;
      refreshAtlasText(old.querySelector(".inventory-row-name"),fresh.querySelector(".inventory-row-name").textContent);
      for (const attr of ["aria-label","aria-description"]) if (old.getAttribute(attr) !== fresh.getAttribute(attr))
        old.setAttribute(attr,fresh.getAttribute(attr));
      refreshAtlasText(old.lastElementChild,fresh.lastElementChild.textContent);
      return true;
    });
    else if (proposed) rows.replaceChildren(proposed);
    else if (grid) rows.innerHTML = emptyScene("Сумки пусты");
    const pager = next.content.querySelector(".inventory-pager"), oldPager = rows.querySelector(".inventory-pager");
    if (pager && oldPager && !oldPager.isEqualNode(pager)) oldPager.replaceWith(pager);
    else if (pager && !oldPager) rows.append(pager);
    else if (!pager) oldPager?.remove();
    if (progressionEnabled(S)) {
      $("bagCapacity").innerHTML = inventoryCapacitySummary("member:"+hero);
      const details = inventoryAttachments("member:"+hero);
      if ($("bagAttachments").dataset.rendered !== details) {
        $("bagAttachments").innerHTML = details;
        $("bagAttachments").dataset.rendered = details;
      }
    }
    renderInventoryInspector();
    const wallet = host.querySelector("[data-atlas-meter]"), amount = profile(S,hero).wallet;
    const previous = new Map([[wallet.dataset.atlasMeter,Number(wallet.dataset.value)]]);
    if (Number(wallet.dataset.value) !== amount) {
      wallet.dataset.value = amount;
      if (atlasMotion()) animateAtlasMeter(wallet,previous);
      else refreshAtlasText(wallet,goldText(amount));
    }
  });
}
function renderHeroAchievements() {
  const hero = chosen();
  if (!hero) {
    $("main").innerHTML = '<div class="atlas-kit"><h2>Личные достижения</h2>' + emptyScene("Выберите героя.") + '</div>';
    return;
  }
  achievementFilter = "hero:" + hero;
  renderAchievements();
}

function openCompanyAchievements() {
  achievementFilter = "company";
  switchTab("achievements");
}
function companyRosterSection(title, cards, id = "", action = "") {
  const part = {companyHeroes:"heroes",companyCompanions:"companions",companyStaff:"staff"}[id];
  if (part && !panelVisible("company."+part)) return "";
  return '<section' + (id ? ' id="' + id + '"' : "") + '>' + '<div class="kit-subhead"><h3>' + esc(title) + '</h3>' + action + '</div>' +
    (cards.length ? '<div class="company-roster">' + cards.join("") + '</div>' :
      '<p class="company-roster-empty">В этой группе пока никого нет.</p>') + '</section>';
}
function companyCard(name, role, member, action, details = "", extra = "", opportunity = "") {
  return '<article class="kit-panel company-member" ' + extra + '><button class="company-member-open" onclick="' + action + '">' +
    kitAvatar(member) + '<span class="kit-grow"><strong>' + esc(name) + '</strong><small>' + esc(role) +
    '</small>' + (opportunity ? '<small class="company-opportunity">' + esc(opportunity) + '</small>' : '') + '</span></button>' + details + '</article>';
}
function companyPeer(id,hero=chosen()) {
  if (!panelVisible("company.heroes") || previewReadOnly) return;
  const member = companyHeroRows().find(m => m.id===id);
  if (member && !member.hidden && hero && id!==hero && owned(actor,hero)) return member;
}
function companyLetter(id,hero=chosen()) {
  const peer = companyPeer(id,hero);
  if (!peer || !panelVisible("mail")) return;
  const key = crypto.randomUUID();
  form("Написать письмо",
    '<p>'+esc(memberName(heroOf(S,hero))+" → "+memberName(peer))+'</p>'+
    input("Тема","peerSubject","text","",'required maxlength="100"')+
    area("Письмо","peerBody")+'<small>Письмо видят отправитель, адресат и мастер.</small>',
    async () => {
      await execute("companyLetter",{hero,to:id,title:val("peerSubject"),body:val("peerBody")},key);
      const sent = S.portal.mail.find(x => x.fromHero===hero && x.toHero===id);
      if (sent) uxMarkRead(["mail:"+sent.id]);
      toast("Письмо отправлено","success");
    },"Отправить");
  $("peerBody").maxLength = 4000;
  $("peerBody").required = true;
}
function companyGift(id) {
  const peer = companyPeer(id);
  if (!peer || !panelVisible("bags")) return;
  const rows = S.company.inventory.filter(x => x.owner==="member:"+chosen() && x.qty>0 && inventoryAvailable(x) && canSeeStack(x));
  openModal("Передать предмет · "+memberName(peer),rows.length ?
    '<div class="inventory-slots">'+rows.map(slotButton).join("")+'</div>' :
    emptyScene("В сумках нет вещей для передачи."));
  for (const slot of $("modalBody").querySelectorAll("[data-inventory-id]"))
    slot.onclick = () => bagTransfer(slot.dataset.inventoryId,id);
}
function crewProfile(id) {
  const member = companyHeroRows().find(m => m.id===id);
  if (!member || !panelVisible("company.heroes")) return;
  const own = owned(actor,id), peer = companyPeer(id);
  const p = own && S.engine.profiles?.[id];
  const professions = p && panelVisible("hero.professions") ? S.engine.professions.filter(x =>
    !x.archived && (!player || !x.hidden) && p.professions?.includes(x.id)) : [];
  const gear = own && panelVisible("bags") && progressionEnabled(S) ?
    S.company.inventory.filter(x => x.owner==="member:"+id && x.installed?.kind==="gear" && canSeeStack(x)) : [];
  openModal(memberName(member),'<article class="crew-profile"><div class="kit-row">'+kitAvatar(member)+
    '<div><strong>'+esc(member.name && member.role ? member.role : "Герой компании")+'</strong><small>'+esc(p ? kitHeroDescription(p) :
      [member.race,member.class].filter(Boolean).join(" · "))+'</small></div></div>'+
    (panelVisible("factions") ? affiliationBadge(member) : "")+
    (panelVisible("hero.bio") ? '<p class="record-body">'+esc(member.bio || "Биография пока не записана.")+'</p>' : "")+
    (professions.length ? '<h3>Профессии</h3><div class="crew-skills">'+professions.map(x =>
      '<span>'+professionIcon(x)+esc(x.name)+'</span>').join("")+'</div>' : "")+
    (gear.length ? '<h3>Экипировка</h3>'+gearSlots(gear) : "")+
    (own && panelVisible("achievements") && panelVisible("personalAchievements") ? personAchievements("hero",id) : "")+
    '<div class="actions">'+(own ? kitLink("Мой герой","openHeroProfile("+jsid(id)+")","company") : "")+
    (peer && panelVisible("mail") ? kitLink("Написать","companyLetter("+jsid(id)+")","mail") : "")+
    (peer && panelVisible("bags") ? kitLink("Передать предмет","companyGift("+jsid(id)+")","bank") : "")+
    '</div></article>');
}
function companyBusiness() {
  const work = [];
  if (panelVisible("contracts")) for (const q of S.contracts.filter(q => !q.hidden && !q.archived && q.status==="active" &&
    (!q.hero_id || owned(actor,q.hero_id))).slice(0,2))
    work.push(kitHomeRow(q.title,questPlace(q) || "Задание компании","contracts","openMapQuest("+jsid(q.id)+")"));
  if (progressionEnabled(S) && panelVisible("camp.construction"))
    for (const p of companyProjects(S).filter(p => activeConstruction(p) && (!player || !p.hidden)).slice(0,2))
      work.push(kitHomeRow(p.name || p.talent,timeLabel(p.left)+" осталось","camp","switchTab('camp')"));
  if (panelVisible("chronicle")) {
    const event = companyTimeline()[0];
    work.push(kitHomeRow("Летопись",event?.title || "История компании","chronicle","switchTab('chronicle')"));
  }
  return work.length ? '<section class="kit-panel company-work"><h3>Дела компании</h3>'+work.join("")+'</section>' : "";
}
function renderCompany() {
  const c = S.company, art = safeImage(S.settings.visual?.covers?.company) || kitArtUrl("party");
  const roster = companyHeroRows().map((m) => {
    const id = jsid(m.id);
    const manage = !player ? visualMenu("Управление героем",
      visualAction("Настроить героя", "editMember(" + id + ")") +
      visualAction("Переименовать", "renameHero(" + id + ")") +
      visualAction("Удалить", "removeMember(" + id + ")", "danger")) : "";
    const direct = owned(actor,m.id) && panelVisible("hero");
    const details = (direct ? '<button class="crew-info" title="Досье героя" aria-label="Досье · '+esc(memberName(m))+
      '" onclick="crewProfile('+id+')">'+uiIcon("people")+'</button>' : "") + manage;
    return companyCard(memberName(m), m.name && m.role && m.name!==m.role ? m.role :
      (m.id===chosen() ? "Активный герой" : "Герой компании"), m,
      direct ? "openHeroProfile(" + id + ")" : "crewProfile(" + id + ")",
      details, 'data-hero="' + esc(m.id) + '"');
  });
  const allCompanions = visiblePortalRows("people").filter((npc) => npc.participation?.companion);
  const former = (npc) => ["left", "dead"].includes(npc.participation.companion.state);
  const opportunities = new Map();
  if (panelVisible("company.companions")) for (const entry of companionRows("")) {
    if (!entry.reason && !opportunities.has(entry.npc.id)) opportunities.set(entry.npc.id,entry.action.name);
  }
  const card = (npc) => companyCard(npc.title,
    [npc.participation.companion.role, companionStates[npc.participation.companion.state]].filter(Boolean).join(" · "),
    npc, "openPortalRecord('people'," + jsid(npc.id) + ")", "", "",
    opportunities.get(npc.id) || "");
  const companions = allCompanions.filter((npc) => !former(npc)).map(card);
  const departed = allCompanions.filter(former).map(card);
  const staff = companySpecialists(S).filter((row) => !player || !row.hidden).map((row) =>
    companyCard(row.name, row.role || "Специалист лагеря", row,
      row.npcId ? "openPortalRecord('people'," + jsid(row.npcId) + ")" : "openAffPerson('staff'," + jsid(row.id) + ")"));
  const charters = S.factions.filter((f) => visibleFaction(f) && f.charter);
  const achievements = visiblePortalRows("achievements").filter((a) => hasGrant(a, "company"));
  const admin = !player ? visualMenu("Управление компанией",
    visualAction("Изменить хартию", "editCompany()") +
    visualAction("Переименовать компанию", "renameCompany()") +
    visualAction("Сменить обложку", "editSectionCover('company')") +
    visualAction("Создать героя", "editMember()") +
    visualAction("Назначить NPC", "chooseCompanyNpc()")) : "";
  $("main").innerHTML = `<div class="atlas-kit kit-company-overview">
    <section class="kit-wideart guild-banner"><img class="kit-cover-image" src="${esc(art)}" alt="">
      <div class="kit-herotext"><div class="guild-crest" aria-hidden="true">${navIcon("company","⚑")}</div><div><div class="eyebrow">Компания · ${esc(dayLabel())}</div><h2>${esc(c.name)}</h2>
      <p>${esc([locLabel(c.location),phases[S.journey ? "travel" : S.engine.phase]].filter(Boolean).join(" · "))}</p></div></div><div class="kit-hero-actions">${admin}</div>
    </section>
    <div class="company-summary">
      <section data-panel="company.charter" class="kit-panel"><h3>Хартия</h3><p class="record-body">${esc(c.notes || "Хартия пока не заполнена.")}</p></section>
      <section data-panel="company.treasury" class="kit-panel"><h3>Общая казна</h3><div class="hero-wallet"><strong>${atlasMeter("company",c.gold,"gold")}</strong>
        ${!player ? visualMenu("Управление казной", visualAction("Операция с казной", "treasury()") + visualAction("Установить остаток", "setGold()")) : ""}
      </div><div class="actions">${kitLink("Общий банк", "switchTab('bank')", "bank")}${kitLink("Лагерь", "switchTab('camp')", "camp")}</div></section>
      ${companyBusiness()}
    </div>
    ${companyRosterSection("Герои", roster, "companyHeroes",kitHeroSelect(chosen()))}
    ${companyRosterSection("Спутники", companions, "companyCompanions", !player ? kitLink("Пригласить спутника", "chooseCompanyNpc(true)", "people", "primary") : "")}
    ${panelVisible("company.companions") && departed.length ? '<details class="kit-panel"><summary>Бывшие спутники</summary><div class="company-roster">' + departed.join("") + '</div></details>' : ""}
    ${companyRosterSection("Специалисты", staff, "companyStaff", !player ? visualAction("Назначить специалиста","chooseCompanyNpc()") : "")}
    <div class="company-summary">
      <section data-panel="company.letters" class="kit-panel"><div class="kit-subhead"><h3>Верительные грамоты</h3>
        ${!player ? kitLink("Выдать грамоту", "charterDialog()", "contracts", "primary") : ""}</div>
        ${charterCollection(charters)}</section>
      <section data-panel="company.awards" class="kit-panel"><h3>Коллективные достижения</h3>${achievements.length ? "" : '<p class="muted">У компании пока нет наград.</p>'}${achievements.slice(0, 3).map((a) =>
        kitHomeRow(a.title, "", "achievements", "openPortalRecord('achievements'," + jsid(a.id) + ")")).join("")}
        ${visualAction("Все достижения компании", "openCompanyAchievements()")}
      </section>
    </div>
  </div>`;
  filterPlayerPanels($("main"));
  bindKitHero();
}
