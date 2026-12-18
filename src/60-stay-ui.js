function gameIcon(symbol, image) {
  const url = safeImage(image) || safeImage(symbol);
  return (
    '<span class="game-icon" aria-hidden="true">' +
    (url ? '<img src="' + esc(url) + '" alt="">' : esc(symbol || "◆")) +
    "</span>"
  );
}
function timeLabel(hours) {
  const minutes = Math.round(Math.abs(hours || 0) * 60);
  return (hours < 0 ? "−" : "") + [
    minutes >= 60 || !minutes ? Math.floor(minutes / 60) + " ч." : "",
    minutes % 60 ? (minutes % 60) + " мин." : "",
  ]
    .filter(Boolean)
    .join(" ");
}
function professionRequirements(p) {
  return (
    [
      p.skill && "Навык «" + p.skill + "»",
      p.tools?.length &&
        (p.tools.length > 1 ? "Один из инструментов: " : "") +
          p.tools.join(" / "),
    ]
      .filter(Boolean)
      .join(" · ") || "Владение не требуется"
  );
}
function closeStaySummary(stay) {
  const plans = (stay.plans || []).filter((row) => !row.done).length;
  const projects = S.engine.projects.filter((row) => row.status === "active").length;
  return "<p>Оставшееся время будет учтено как отдых.</p>" +
    (projects ? "<p>Проекты в работе · " + projects + ". Прогресс и материалы перейдут на следующую стоянку.</p>" : "") +
    (plans ? "<p>Невыполненные планы · " + plans + ". Они останутся в истории этой стоянки.</p>" : "");
}
function adjustStayTimeDialog() {
  const stay = currentStay(S), hero = chosen();
  if (player || !hero || !stay) return;
  commandForm("Оставшееся время · " + memberName(heroOf(S,hero)),
    input("Минут до конца стоянки","stayMinutes","number",Math.round(remaining(S,hero)*60),
      'min="0" max="' + (stayBudget(stay,hero)*60) + '" step="1" required'),
    "adjustStayTime", () => ({hero,minutes:num("stayMinutes")}));
}
function stayAdmin() {
  const stay = currentStay(S);
  openModal(
    "Управление стоянкой",
    '<div class="actions" id="stayAdmin"></div>',
  );
  const box = $("stayAdmin");
  box.append(button("Обложка раздела", () => editSectionCover("stay")));
  if (stay)
    box.append(
      button("Параметры стоянки", () => stayForm(stay)),
      ...(chosen() ? [button("Изменить оставшееся время", adjustStayTimeDialog)] : []),
      button("Завершить стоянку", () =>
        commandForm(
          "Завершить стоянку",
          closeStaySummary(stay),
          "closeStay",
          () => ({}),
          "Завершить",
        ),
      ),
      button("Добавить тушу", () =>
        commandForm(
          "Снятие шкур",
          input("Название", "car", "text", "", "required") +
            input("Показатель опасности", "cr", "number", 1) +
            pick(
              "Тип",
              "kind",
              [
                ["beast", "Зверь"],
                ["fiend", "Исчадие"],
                ["dragon", "Дракон"],
              ],
              "beast",
            ),
          "carcass",
          () => ({ name: val("car"), cr: num("cr"), kind: val("kind") }),
        ),
      ),
    );
  else if (!S.journey) box.append(button("Разбить стоянку", stayForm));
  box.append(
    button("Занятия и таблицы добычи", () => workshop("loot")),
    button("Создать регион", () => regionForm()),
  );
  if (!stay && !S.journey)
    box.append(
      button("Сменить фазу", () =>
        commandForm(
          "Фаза кампании",
          pick(
            "Фаза",
            "phase",
            [
              ["adventure", "Приключение"],
              ["travel", "Путешествие"],
            ],
            S.engine.phase,
          ),
          "phase",
          () => ({ phase: val("phase") }),
        ),
      ),
    );
}
function activityState(hero, profession, stay) {
  const payload = {hero,profession:profession.id};
  const details = gatheringAvailability(S,payload,stay.gatherAttemptUsage);
  if (details.carcass) payload.carcass = details.carcass.id;
  return {payload,details,reason:details.reason};
}
function activityBudgetText(details,stay) {
  const {attempts,time} = details;
  if (!attempts) return time == null ? "" : "Осталось времени: " + timeLabel(time);
  const parts = ["Попыток использовано: "+attempts.used];
  if (attempts.limit == null) parts.push("Без лимита попыток");
  else {
    parts.push("Осталось по лимиту: "+attempts.available);
    if (attempts.day != null) parts.push("День стоянки "+(attempts.day-(stay.start || S.company.day)+1)+" из "+stay.days+
      " · Доступно в этот день: "+(attempts.limit-attempts.dayUsed)+" из "+attempts.limit);
  }
  parts.push("Осталось времени: "+timeLabel(time));
  return parts.join(" · ");
}
function activityLoot(rows) {
  return [...new Set(rows.flatMap((r) => [r.item_id, r.treasure_id]))]
    .map((id) => S.engine.items.find((i) => i.id === id))
    .filter((item) => item && (!player || !item.hidden));
}
function outingHeader(hero, profession, stay, details) {
  const attempts = details.attempts;
  const budget = attempts ? "Использовано попыток · "+attempts.used+
    (attempts.limit == null ? " · Без лимита" : " · Осталось по лимиту · "+attempts.available) : "";
  return '<div class="outing-banner"><img src="'+esc(kitActivityPicture(profession.id))+'" alt="">'+
    '<div>'+professionIcon(profession)+'<span><strong>'+esc(memberName(heroOf(S,hero)))+'</strong><small>'+
    esc(stay.name || locLabel(stay.location) || "Стоянка")+'</small></span></div></div>'+
    '<div class="outing-budget">'+stayTimeBar(hero,stay)+
    (budget ? '<small>'+esc(budget)+'</small>' : '')+'</div>';
}

async function makeOuting(hero, profession, stay, key, companion, carcass) {
  requireThat(currentStay(S)?.id === stay.id && chosen() === hero, "Стоянка или герой изменились. Откройте занятие заново.");
  await execute("gather",{hero,profession:profession.id,carcass,companion},key);
  const current = currentStay(S);
  if (!current || current.id !== stay.id) return;
  const result = current.history.findLast(row => row.hero === hero && row.activity === profession.id);
  const roll = S.engine.rolls.find(row => row.hero === hero && row.label === profession.name);
  const next = activityState(hero,profession,current);
  const loot = gatheredResources(result).map((row) => {
    const item = S.engine.items.find((item) => item.id === row.item_id);
    const quality = ITEM_QUAL.find(([id]) => id === item?.quality) || ITEM_QUAL[0];
    return item ? '<li class="'+(row.rare || ["rare","epic","legendary"].includes(item.quality) ? 'atlas-rare-reward ' : '')+
      'loot-result" style="--quality:'+quality[2]+'">'+itemIcon(item)+'<span><b>'+esc(item.name)+
      '</b><small>'+esc(row.rare ? "Редкая находка" : quality[1])+'</small></span><strong>×'+esc(row.qty)+'</strong></li>' : "";
  }).join("");
  const day = result?.gatherDay == null ? null : result.gatherDay - (current.start || S.company.day) + 1;
  openModal(profession.name, outingHeader(hero,profession,current,next.details)+
    '<div class="outing-outcome" role="status">'+rollCard(roll,true)+
    (loot ? '<h4>Добыча в сумках</h4><ul class="atlas-gather-loot">'+loot+"</ul>" :
      "<p>"+esc(result?.result || "Добычи не оказалось.")+"</p>")+
    '<p class="muted">Потрачено '+timeLabel(result?.hours)+(day != null ? " · День "+esc(day)+" из "+current.days : "")+"</p></div>"+
    (next.reason ? '<p class="kit-notice">'+esc(next.reason)+'</p>' : "")+
    '<div class="actions atlas-gather-actions" id="outingActions"></div>');
  const actions = $("outingActions");
  // Each confirmed result offers a new command. Reuse its key on transport failure.
  if (!companion && !next.reason && panelVisible(profession.id==="forage" ? "stay.common" : "stay.gathering")) {
    const nextKey = crypto.randomUUID();
    const choose = next.details.carcasses;
    const repeat = button(choose ? "Выбрать тушу" : "Ещё раз · "+timeLabel(next.details.hours),async () => {
      if (choose) return activityDialog(hero,profession,current);
      repeat.disabled = true;
      repeat.setAttribute("aria-busy","true");
      try {
        await makeOuting(hero,profession,current,nextKey);
      } finally {
        repeat.disabled = false;
        repeat.removeAttribute("aria-busy");
      }
    });
    repeat.className = "primary";
    repeat.addEventListener("click",event => {
      if (event.detail > 1 || !repeat.isConnected) event.stopImmediatePropagation();
    },true);
    actions.append(repeat);
  }
  if (panelVisible("bags")) actions.append(button("Открыть сумки",bagPage));
  actions.append(button("К занятиям",() => {
    closeModal();
    if (tab==="home" && panelVisible("stay")) switchTab("stay");
  }));
  actions.closest(".modal").scrollTop = 0;
  atlasActionFeedback("gather");
}

function activityDialog(hero, profession, stay, companion = null, terms = "") {
  const {payload,details,reason} = activityState(hero,profession,stay);
  const loot = activityLoot(details.rows || gatheringRows(S,stay.region,profession.id));
  const attempts = details.attempts;
  const body = outingHeader(hero,profession,stay,details)+
    '<div class="outing-info"><p>'+esc(profession.summary || profession.description || "Проведите разведку по месту стоянки.")+'</p>'+
    '<small>'+esc(professionRequirements(profession))+'</small>'+
    (attempts?.limit != null && attempts.day != null ? '<small>День стоянки '+(attempts.day-(stay.start || S.company.day)+1)+
      ' из '+stay.days+' · Попыток на день осталось '+(attempts.limit-attempts.dayUsed)+' из '+attempts.limit+'</small>' : "")+
    (!player && details.mixed ? '<p class="kit-notice">У строк добычи разные часы или лимиты. Действуют наибольшее время и наименьший дневной лимит среди подходящих строк.</p>' : "")+
    (loot.length ? '<details><summary>Возможная добыча · '+loot.length+
      '<span class="outing-samples" aria-hidden="true">'+loot.slice(0,3).map(item => itemIcon(item)).join("")+
      '</span></summary><div class="outing-pool">'+
      loot.map(item => '<span>'+itemIcon(item)+esc(item.name)+'</span>').join("")+'</div></details>' : "")+'</div>';
  if (reason) {
    openModal(
      profession.name,
      body + '<p class="game-bad">' + esc(reason) + "</p>",
    );
    return;
  }
  const choice = details.carcasses?.map((c) => [c.id, c.name]);
  const key = crypto.randomUUID();
  form(
    profession.name,
    body + terms +
      (choice ? pick("Туша", "activityCarcass", choice, payload.carcass) : "") +
      '<div id="activityCheck"></div>',
    () => makeOuting(hero,profession,stay,key,companion,$("activityCarcass")?.value),
    "Отправиться на вылазку",
  );
  const show = () => {
    const info = gatheringDetails(S,{...payload,carcass:choice ? val("activityCarcass") : undefined},stay.gatherAttemptUsage);
    const { mod, raw } = ability(info.heroProfile, info.modifiers, () => 1);
    $("activityCheck").innerHTML =
      '<div class="activity-check-summary"><span class="activity-d20" aria-hidden="true">d20</span><div><b>' +
      esc(
        [stats[info.modifiers.stat],info.modifiers.skill, info.modifiers.tool].filter(Boolean).join(" · "),
      ) +
      "</b> <strong>" +
      esc(signed(mod)) +
      "</strong>" +
      (raw.length > 1 ? (info.modifiers.mode === "dis" ? " · помеха" : " · преимущество") : "") +
      "<small>" +
      timeLabel(info.hours) +
      (!player || stay.showDC !== false ? " · Сл " + esc(info.dc) : "") +
      "</small></div></div>";
  };
  $("activityCheck").closest(".modal").scrollTop = 0;
  if (choice) $("activityCarcass").onchange = show;
  show();
}
function signed(value) {
  return value >= 0 ? "+" + value : String(value);
}
function staffWorkDialog() {
  commandForm(
    "Проект лагеря",
    pick("Специалист", "worker", pairs(companySpecialists(S).filter((row) => specialistAvailable(S, row))), "") +
      pick(
        "Проект",
        "project",
        pairs(S.engine.projects.filter((j) => j.status === "active")),
        "",
      ) +
      input("Отработать часов", "time", "number", 1),
    "staffWork",
    () => ({
      staff: val("worker"),
      project: val("project"),
      hours: num("time"),
    }),
  );
}
function stayTimeBar(hero, stay) {
  const hours = remaining(S, hero), total = stayBudget(stay,hero);
  return (
    '<div class="kit-time"><span class="muted">Свободное время</span><b>' +
    atlasMeter(stay.id+":"+hero,hours,"time") +
    " <small>/ " +
    esc(timeLabel(total)) +
    "</small></b></div>" +
    '<div class="kit-progress" role="progressbar" aria-label="Свободное время" aria-valuenow="' +
    hours +
    '" aria-valuemax="' +
    total +
    '"><i style="width:' +
    (total ? hours / total : 0) * 100 +
    '%"></i></div>'
  );
}
function kitStayHero(hero, stay) {
  if (!hero) return emptyScene("Ваш герой не назначен.");
  const member = heroOf(S, hero);
  const p = profile(S, hero);
  const known = S.engine.professions
    .filter((profession) => p.professions.includes(profession.id))
    .map((profession) => profession.name);
  return (
    '<div class="kit-panel kit-today"><div class="eyebrow">Ваш герой</div>' +
    '<div class="kit-row">' +
    kitAvatar(member) +
    '<div class="kit-grow"><b>' +
    esc(memberName(member)) +
    '</b>'+kitHeroSelect(hero)+'<div class="muted">' +
    esc(kitHeroDescription(p)) +
    "</div>" +
    (known.length ? "<small>" + esc(known.join(" · ")) + "</small>" : "") +
    "</div></div>" +
    stayTimeBar(hero,stay) +
    '<div class="kit-quick">' +
    kitLink("Сумки", "bagPage()", "bank") +
    kitLink("Ремесло", "openCraftTab('recipes')", "craft") +
    kitLink("Герой", "openHeroProfile(" + jsid(hero) + ")", "company") +
    "</div></div>"
  );
}
function kitActivityCard({
  name,
  picture,
  icon,
  stamp = "",
  description,
  loot = "",
  status,
  reason = "",
  action,
}) {
  const card = button(name, action);
  card.className = "kit-artcard" + (reason ? " kit-locked" : "");
  card.innerHTML =
    '<img class="kit-card-art" src="' +
    esc(picture) +
    '" alt="" loading="lazy">' +
    (stamp ? '<span class="kit-stamp">' + esc(stamp) + "</span>" : "") +
    '<div class="kit-card-content"><div class="kit-row">' +
    icon +
    "<h3>" +
    esc(name) +
    "</h3></div>" +
    '<p class="muted">' +
    esc(description) + '</p>' +
    (loot
      ? '<small class="kit-card-loot" title="' + esc(loot) + '">' + esc(loot) + '</small>'
      : '') +
    '<span class="kit-badge' +
    (reason ? " kit-no" : "") +
    '">' +
    esc(reason || status) +
    "</span></div>";
  return card;
}
function stayGatheringOptions(hero,stay) {
  const professions = S.engine.professions.filter(
    (p) =>
      !p.archived && (p.kind === "gathering" || gatheringRows(S,stay.region,p.id).length),
  );
  if (progressionEnabled(S)) {
    professions.unshift(forageActivity);
    if ((stay.carcasses || []).some((row) => !row.used)) professions.push(byId(rulebook.professions,"skinning"));
  }
  const order = [
    "forage",
    "mining",
    "herbalism",
    "hunt",
    "fishing",
    "archaeology",
    "skinning",
  ];
  const rank = (id) =>
    order.includes(id) ? order.indexOf(id) : order.length;
  const activities = professions.map((profession) => [profession,activityState(hero,profession,stay)]);
  activities.sort(([a,sa],[b,sb]) => Number(!!sa.reason)-Number(!!sb.reason) || rank(a.id)-rank(b.id));
  return activities;
}
function renderStay() {
  const stay = currentStay(S),
    hero = chosen(),
    root = $("main"),
    master = !player;
  const customArt = safeImage(S.settings.visual?.covers?.stay);
  if (!stay) {
    root.innerHTML =
      '<div class="atlas-kit kit-stay"><section class="kit-wideart"><img class="kit-cover-image" src="' +
      esc(customArt || kitArtUrl("camp")) +
      '" alt="">' +
      '<div class="kit-herotext"><div class="eyebrow">' +
      esc(phases[S.journey ? "travel" : S.engine.phase]) +
      "</div>" +
      "<h2>Стоянка</h2><p>Добыча, отдых и местные поручения станут доступны, когда компания разобьёт стоянку.</p></div>" +
      '<div class="kit-hero-actions" id="stayActions"></div></section></div>';
    if (panelVisible("map")) $("stayActions").append(button("Открыть карту", () => switchTab("map")));
    if (master && !S.journey)
      $("stayActions").append(
        button(
          S.nodes.length ? "Разбить стоянку" : "Добавить место на карте",
          S.nodes.length ? stayForm : () => switchTab("map"),
        ),
      );
    if (master)
      $("stayActions").append(button("Управление стоянкой", stayAdmin));
    return;
  }
  const region = S.engine.regions.find((r) => r.id === stay.region);
  const place = locLabel(stay.location);
  const cover =
    safeImage(stay.image) ||
    safeImage(region?.image) ||
    customArt ||
    kitArtUrl("camp");
  const description =
    stay.description ||
    region?.description ||
    "Компания остановилась, чтобы пополнить припасы и подготовиться к дороге.";
  const actions = master
    ? '<div id="stayAdminLink" class="kit-hero-actions">' +
      kitLink("Управление стоянкой", "stayAdmin()", "gear", "kit-small") +
      "</div>"
    : "";
  root.innerHTML =
    '<div class="atlas-kit kit-stay"><section class="kit-wideart">' +
    '<img class="kit-cover-image" src="' +
    esc(cover) +
    '" alt="">' +
    '<div class="kit-herotext"><div class="eyebrow">' +
    esc(
      [region?.continent, region?.name, "День " + S.company.day]
        .filter(Boolean)
        .join(" · "),
    ) +
    "</div><h2>" +
    esc(stay.name || place || "Стоянка") +
    "</h2><p>" +
    esc(description) +
    '</p><p class="muted">' +
    esc(region ? region.name + (stay.regionMode === "auto" ? " · По карте" : " · Вручную") : "Регион не определён") +
    (master && !region ? ' · Проверьте границы и положение места.' : '') +
    '</p><p class="kit-stay-dates">' +
    esc(`${stay.days} дн. · День ${stay.start}–${stay.start + stay.days}`) +
    "</p></div>" +
    actions +
    "</section>" +
    '<div class="stay-hero-bar">' + kitStayHero(hero, stay) + '</div><div class="kit-staylayout"><section>' +
    (stay.limits ? '<p class="kit-notice">' + esc(stay.limits) + "</p>" : "") +
    '<div data-panel="stay.common">'+kitSubhead("Общедоступные занятия") + '<div class="kit-activitygrid" id="stayCommonActivities"></div><div class="actions" id="stayDailyActions"></div>'+
    '</div><div data-panel="stay.gathering">'+kitSubhead("Профессиональные занятия") + '<div class="kit-activitygrid" id="activitiesGrid"></div>' +
    '</div><details id="stayUnavailable" hidden><summary>Недоступные занятия</summary><ul></ul></details>' +
    '<div data-panel="stay.services">'+kitSubhead("Торговля и инфраструктура") + '<div class="kit-panel kit-task-panel" id="stayServices"></div>' +
    '</div><details data-panel="stay.history" class="kit-panel"><summary>История и дополнительные действия</summary>' +
    '<div class="kit-task-panel" id="stayMore"></div>' + kitStayHistory(hero, stay, place) + "</details></section>" +
    '<aside class="stay-journal"><div data-panel="stay.active">' + kitSubhead("Текущие задания и проекты") +
    '<div class="kit-panel stack" id="stayActive"></div></div><div data-panel="stay.local">' + kitSubhead("Местные события и поручения") +
    stayLocalNews(stay) + '<div class="kit-panel kit-task-panel" id="stayTasks"></div></div></aside></div></div>';
  bindKitHero();
  const list = $("activitiesGrid");
  const common = $("stayCommonActivities");
  function foldActivity(name,reason,description,open) {
    const folded = $("stayUnavailable"), row = document.createElement("li");
    if (open) row.append(button(name,open),document.createTextNode(" · "+reason+(description ? " · "+description : "")));
    else row.textContent = name + " · " + reason;
    folded.querySelector("ul").append(row);
    folded.hidden = false;
  }
  if (hero && owned(actor, hero)) {
    const activities = stayGatheringOptions(hero,stay);
    for (const [profession,state] of activities) {
      if (!panelVisible(profession.id === "forage" ? "stay.common" : "stay.gathering")) continue;
      if (state.reason) {
        foldActivity(profession.name,state.reason,activityBudgetText(state.details,stay),() => activityDialog(hero,profession,stay));
        continue;
      }
      const rows = state.details.rows;
      (profession.id === "forage" ? common : list).append(
        kitActivityCard({
          name: profession.name,
          picture: kitActivityPicture(profession.id),
          icon: professionIcon(profession),
          description: activityBudgetText(state.details,stay),
          loot: activityLoot(rows).slice(0,3).map((item) => item.name).join(", "),
          stamp: timeLabel(state.details.hours),
          status: profession.id === "forage" ? "Без профессии" : "Начать занятие",
          reason: state.reason,
          action: () => activityDialog(hero, profession, stay),
        }),
      );
    }
    if (panelVisible("craft.recipes")) list.append(
      kitActivityCard({
        name: "Ремесло",
        picture: kitArtUrl("forge"),
        icon: uiIcon("craft"),
        stamp: "Книга рецептов",
        description: "Создавайте предметы и продолжайте проекты.",
        status: "Открыть",
        action: () => openCraftTab("recipes"),
      }),
    );
  }
  if (!list.children.length)
    list.innerHTML = emptyScene("Выберите героя, чтобы увидеть занятия.");
  if (progressionEnabled(S)) {
    if (panelVisible("stay.common") && hero && owned(actor,hero)) {
      if (panelVisible("camp.construction") && remaining(S,hero) > 0 && companyProjects(S).some((row) => row.status === "active" && row.left > 0 && !row.hidden))
        common.append(kitActivityCard({name:"Обустройство лагеря",picture:kitArtUrl("city"),icon:uiIcon("camp"),
          description:"Вложите часы героя в общий проект.",status:"Помочь",action:() => companyWorkDialog(hero)}));
      else if (panelVisible("camp.construction")) foldActivity("Обустройство лагеря","Нужны активный проект и свободное время");
    }
    $("stayServices").parentElement.insertAdjacentHTML("beforeend",companyEffectPanel());
  }
  drawKitStayTasks(hero, stay, master);
  if (!common.children.length && !$("stayDailyActions").children.length)
    common.innerHTML = emptyScene("Сейчас общедоступных занятий нет.");
  drawStayActive(hero,stay);
  filterPlayerPanels(root);
}
function stayLocalNews(stay) {
  return ["news","rumors"].filter(kind => panelVisible("news."+kind)).flatMap((kind) => publicItems(kind).filter((row) => !row.archived &&
    (row.location === stay.location || stay.region && row.region_id === stay.region)).map((row) => ({kind,row}))).slice(0,4)
    .map(({kind,row}) => kitHomeRow(row.title,portalMeta(row),"news","openPortalRecord("+jsid(kind)+","+jsid(row.id)+")")).join("");
}
function drawStayActive(hero,stay) {
  const root = $("stayActive");
  const contracts = S.contracts.filter((q) => q.type !== "local" && q.status === "active" && !q.archived &&
    (!player || !q.hidden) && (!q.location || q.location === stay.location));
  root.innerHTML = contracts.slice(0,4).map((q) => kitHomeRow(q.title,"Действующее задание","contracts",
    "openMapQuest("+jsid(q.id)+")")).join("");
  const projects = S.engine.projects.filter((row) => row.status === "active" && row.hero === hero);
  root.insertAdjacentHTML("beforeend",projects.slice(0,4).map((row) => kitHomeRow(row.name,"Осталось "+timeLabel(row.left),"craft",
    "openCraftTab('projects')")).join(""));
  if (progressionEnabled(S)) root.insertAdjacentHTML("beforeend",companyProjects(S).filter((row) =>
    activeConstruction(row) && (!row.hidden || !player)).slice(0,4).map((row) =>
    kitHomeRow(row.name,(row.status === "paused" ? "Приостановлен" : "Строительство") + " · " +
      timeLabel(row.left) + " осталось","camp","showCompanyCamp()")).join(""));
  if (!root.children.length) root.innerHTML = emptyScene("Пока нет текущих заданий и проектов героя.");
}
function kitStayHistory(hero, stay, place) {
  const rows = stay.history
    .filter((row) => row.hero === hero)
    .slice(-3)
    .reverse();
  return rows.length
    ? rows
        .map(
          (row) =>
            '<p class="kit-listrow"><small>' +
            esc(
              "День " +
                (row.gatherDay ?? row.day) +
                " · " +
                (row.activity === "forage" ? forageActivity.name : S.engine.professions.find((p) => p.id === row.activity)
                  ?.name || row.activity) +
                " · " +
                timeLabel(row.hours) + (row.note ? " · "+row.note : "") +
                gatheredResources(row).map((loot) => {
                  const item = S.engine.items.find((row) => row.id === loot.item_id && (!player || !row.hidden));
                  return item && " · " + item.name + " × " + loot.qty;
                }).filter(Boolean).join(""),
            ) +
            "</small></p>",
        )
        .join("")
    : '<p class="kit-listrow"><small>' +
        esc(
          "День " +
            stay.start +
            " · Компания разбила стоянку" +
            (place ? " · " + place : "") +
            " · " +
            stay.days +
            " дн.",
        ) +
        "</small></p>";
}
function downtimeDialog(hero, personal) {
  const left = remaining(S,hero);
  const choices = restOptions.map(([id,title,hours,detail]) =>
    [id,personal ? timeLabel(hours) : title,hours,personal ? "" : detail]);
  if (!choices.some(row => row[2] === left))
    choices.push(["all","Оставшееся время",left,""]);
  const fields = choices.map(([id,title,hours,detail],i) =>
    '<label><input type="radio" name="duration" value="'+id+'" '+(hours > left ? "disabled" :
      i === 0 || left < 1 ? "checked" : "")+'><span><b>'+esc(title)+'</b>'+
      (detail ? '<small>'+esc(detail)+'</small>' : "")+'</span>'+
      (!personal || id==="all" ? '<strong>'+timeLabel(hours)+'</strong>' : "")+'</label>').join("");
  commandForm(personal ? "Заняться делом" : "Отдохнуть",
    '<p>'+esc(memberName(heroOf(S,hero)))+' · Доступно '+timeLabel(left)+'</p>'+
    (personal ? '<label class="field">Чем займётесь?<textarea id="personalNote" required maxlength="1000" rows="4" placeholder="Например, расспрошу лодочников о пропавшем караване"></textarea></label>' : "")+
    '<fieldset class="downtime-options"><legend>'+(personal ? "Сколько времени потратить" : "Как провести отдых")+'</legend>'+fields+'</fieldset>'+
    '<p class="muted">'+(personal ? "Запись увидит мастер. Результат обсудите с ним." : "Отдых расходует только время. Бонусов пока нет.")+'</p>',
    personal ? "personalActivity" : "rest", () => {
      const [id,,hours] = choices.find(row => row[0] === $("engineForm").elements.duration.value);
      return {hero,hours,...(personal ? {note:val("personalNote")} : id==="all" ? {} : {variant:id})};
    }, personal ? "Записать дело" : "Отдохнуть");
}

function drawKitStayTasks(hero, stay, master) {
  const box = $("stayTasks");
  const notes = master && stay.history.filter(row => row.note);
  if (notes.length) {
    const journal = document.createElement("details");
    journal.className = "kit-panel personal-log";
    journal.innerHTML = "<summary>Дела героев · "+notes.length+"</summary>"+notes.reverse().map(row => {
      const member = S.company.members.find(m => m.id === row.hero);
      return "<p><b>"+esc(member ? memberName(member) : "Герой")+" · "+esc(timeLabel(row.hours))+"</b><br>"+esc(row.note)+"</p>";
    }).join("");
    $("stayActive").after(journal);
  }
  function task(name, detail, icon, action, destination = box) {
    if (["camp","contracts"].includes(icon) && !panelVisible(icon)) return;
    const control = button(name, action);
    control.className = "kit-listrow";
    control.setAttribute("aria-label", name);
    control.innerHTML =
      uiIcon(icon) +
      '<span class="kit-grow"><b>' +
      esc(name) +
      "</b><small>" +
      esc(detail) +
      '</small></span><span aria-hidden="true">›</span>';
    destination.append(control);
    return control;
  }
  if (hero && owned(actor, hero)) {
    const local = S.contracts.filter(
      (q) => playableErrand(q,hero),
    );
    if (local[0])
      task(
        local[0].title,
        "Местное поручение · " + errandCostLabel(errandCost(S,local[0],hero)),
        "contracts",
        () => localBoard(local[0].id),
      );
    task(
      "Местные поручения",
      local.length
        ? "Доступные поручения · " + local.length
        : pendingErrands(S,hero).length ? "Ожидают решения мастера · " + pendingErrands(S,hero).length : "Пока нет доступных поручений",
      "contracts",
      () => localBoard(),
    );
    if (panelVisible("stay.services") && panelVisible("craft.trade") && localMarket(S, actor).length)
      task("Торговля", "Местный рынок", "bank", () => openCraftTab("trade"), $("stayServices"));
    if (panelVisible("stay.common")) {
      const exhausted = remaining(S,hero) <= 0;
      for (const [name,detail,icon,personal] of [
        ["Отдохнуть","Выберите, как провести время","rest",false],
        ["Заняться делом","Опишите своё занятие мастеру","journal",true],
      ]) task(name,exhausted ? "Время исчерпано" : detail,icon,
        () => downtimeDialog(hero,personal),$("stayDailyActions")).disabled = exhausted;
    }
    task(
      "Расписание и история",
      "Записки о времени на стоянке",
      "journal",
      plansPage, $("stayMore"),
    );
  }
  if (
    master &&
    companySpecialists(S).some((row) => specialistAvailable(S, row)) &&
    S.engine.projects.some((j) => j.status === "active")
  )
    task(
      "Работа специалистов",
      "Распределить работу в лагере",
      "gear",
      staffWorkDialog, $("stayServices"),
    );
  if (master && pendingErrands(S).length)
    task("Поручения на рассмотрении", "Ожидают решения · " + pendingErrands(S).length, "contracts", errandRequestsPage);
  task("Инфраструктура лагеря", "Улучшения и специалисты", "camp", () => switchTab("camp"), $("stayServices"));
  if (!box.children.length)
    box.innerHTML = emptyScene("Дела компании доступны назначенным героям.");
  box.insertAdjacentHTML("afterend", companionPanel("stay"));
}
