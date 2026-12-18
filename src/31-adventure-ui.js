const errandRewardLabels = {
  gold:"Золото", item:"Предмет или материал", rep:"Репутация", contact:"Знакомство с NPC",
  discover:"Открытие места", achievement:"Достижение", recipe:"Изучение рецепта",
};
function errandChoices(rows) {
  return [["", "Без выбора"], ...(rows || []).map((row) => [row.id, row.name || row.title || row.id])
    .sort((a,b) => a[1].localeCompare(b[1], "ru"))];
}
function errandEditor(quest = null, type = "local") {
  const local = quest ? quest.type === "local" : type === "local";
  const c = quest?.conditions || {}, e = adventure(S);
  const constraints = [
    ["profession","Профессия",e.professions], ["item","Нужен предмет",e.items],
    ["recipe","Нужен рецепт",e.recipes], ["npc","Знакомство с NPC",S.portal.people],
    ["achievement","Достижение",S.portal.achievements],
    ["quest","Предыдущее задание",S.contracts.filter((row) => row.id !== quest?.id)],
    ["faction","Фракция для условия репутации",S.factions],
  ];
  const key = crypto.randomUUID();
  form(local ? "Местное поручение" : "Настройка приключения",
    input("Название","qt","text",quest?.title || "","required") + area("Вступление","qd",quest?.desc || "") +
    '<div class="cols">' +
    pick("Место","questLocation",errandChoices(S.nodes),quest?.location || "") +
    pick("Регион","qr",errandChoices(e.regions),quest?.region_id || "") +
    pick("NPC","questGiver",errandChoices(S.portal.people),quest?.giver || "") +
    pick("Фракция","questFaction",errandChoices(S.factions),quest?.faction || "") + '</div>' +
    check("Предлагать своё решение","allowQuestProposal",quest?.allow_proposal) +
    pick("Получатель","questRecipient",[["hero","Подходящий герой"],["company","Компания"]],quest?.recipient || "hero") +
    pick("Конкретный герой","questAssignee",errandChoices(S.company.members),quest?.hero_id || "") +
    check("Скрыть поручение от игроков","questPrivate",quest?.hidden) +
    '<details><summary>Расходы и повторение</summary>' +
    input("Часов","qh","number",quest?.hours ?? (local ? 1 : 0),'min="0" required') +
    input("Золото, зм","questGold","number",quest?.cost_gold || 0,'min="0"') +
    pick("Расходуемый предмет","questCostItem",errandChoices(e.items),quest?.cost_item_id || "") +
    input("Количество предметов","questCostQty","number",quest?.cost_quantity || 1,'min="1"') +
    pick("Повторять","repeat", [["once","Однократно"],["day","Раз в игровой день"],["stay","Раз за стоянку"],
      ["period","Через указанное число дней"]],quest?.repeat || "once") +
    input("Период в игровых днях","period","number",quest?.period || 1,'min="1"') + '</details>' +
    '<details><summary>Условия доступности</summary>' +
    constraints.map(([id,label,rows]) => pick(label,"cond-"+id,errandChoices(rows),c[id] || "")).join("") +
    pick("Владение навыком","cond-skill",[["","Без требования"],...Object.keys(skills).map((name) => [name,name])],c.skill || "") +
    input("Раса","cond-race","text",c.race || "") + input("Класс","cond-class","text",c.class || "") +
    input("Минимальный уровень","cond-level","number",c.level || 1,'min="1" max="20"') +
    input("Очки репутации","cond-rep","number",c.rep || 0) + '</details>' +
    '<div class="stack" id="optionsBox"></div><button type="button" id="addOption">Добавить решение</button>',
    async () => {
      const filters = { ...c };
      for (const id of [...constraints.map(([id]) => id),"skill","race","class"]) filters[id] = val("cond-"+id);
      filters.level = num("cond-level");
      filters.rep = num("cond-rep");
      const options = [...$("optionsBox").children].map((el,i) => ({
        id: el.dataset.id || undefined, stat: val("questStat"+i) || undefined, profession_id:val("questProfession"+i), roll_mode:val("questRollMode"+i), description:val("questDescription"+i), outcome:val("questOutcome"+i), name: val("op"+i),
        mode:val("questMode"+i), skill:val("skill"+i), dc:num("dc"+i), tool:val("tool"+i),
        success:val("win"+i), failure:val("loss"+i), secret:$("secretCheck"+i).checked,
        rewards:[...el.querySelectorAll(".errand-reward")].map(readErrandReward),
      }));
      await execute("errand", {
        id:quest?.id, type:local ? "local" : "story", recipient:val("questRecipient"), hero_id:val("questAssignee"), allow_proposal:$("allowQuestProposal").checked, title:val("qt"), desc:val("qd"), location:val("questLocation"), region_id:val("qr"),
        giver:val("questGiver"), faction:val("questFaction"), hidden:$("questPrivate").checked,
        hours:num("qh"), cost_gold:num("questGold"), cost_item_id:val("questCostItem"),
        cost_quantity:val("questCostItem") ? num("questCostQty") : 0,
        repeat:val("repeat"), period:val("repeat") === "period" ? num("period") : 0, conditions:filters, options,
      },key);
    });
  function add(o = {}) {
    const i = $("optionsBox").children.length, el = document.createElement("details");
    el.open = i === 0 || !o.id;
    el.dataset.id = o.id || "";
    el.dataset.stat = o.stat || "";
    el.innerHTML = "<summary>Решение " + (i+1) + "</summary>" +
      input("Действие","op"+i,"text",o.name || "","required") +
      area("Описание действия","questDescription"+i,o.description || "") +
      pick("Исход текстового выбора","questOutcome"+i,[["success","Успех"],["failure","Провал"]],o.outcome || "success") +
      pick("Способ решения","questMode"+i,Object.entries(errandModes),errandMode(o)) +
      '<div id="questCheck'+i+'">' +
      pick("Профессия","questProfession"+i,errandChoices(e.professions),o.profession_id || "") +
      pick("Характеристика","questStat"+i,[["","По навыку или профессии"],...Object.entries(stats)],o.stat || "") +
      pick("Режим броска","questRollMode"+i,[["normal","Обычный"],["adv","Преимущество"],["dis","Помеха"]],o.roll_mode || "normal") +
      pick("Навык","skill"+i,[["","Без навыка"],...Object.keys(skills).map((name) => [name,name])],o.skill ?? "Атлетика") +
      input("Инструмент","tool"+i,"text",o.tool || "") + input("Сл","dc"+i,"number",o.dc ?? 10,'min="0" max="100"') +
      check("Скрыть сложность","secretCheck"+i,o.secret) + '</div>' +
      area("Результат успеха","win"+i,o.success || "") + area("Результат провала","loss"+i,o.failure || "") +
      '<div class="stack" id="questRewards'+i+'"></div><div class="actions" id="rewardActions'+i+'"></div>';
    $("optionsBox").append(el);
    const toggle = () => { $("questCheck"+i).hidden = val("questMode"+i) !== "check"; };
    $("questMode"+i).onchange = toggle;
    toggle();
    const rewards = $("questRewards"+i);
    if (o.id) for (const reward of e.rewards.filter((row) => row.solution_id === o.id))
      addErrandReward(rewards,reward);
    for (const [when,label] of [["success","Добавить награду за успех"],["failure","Добавить награду за провал"]]) {
      const control = button(label, () => addErrandReward(rewards,{when,type:"gold"}));
      control.type = "button";
      $("rewardActions"+i).append(control);
    }
  }
  $("addOption").onclick = () => add();
  const rows = quest ? e.solutions.filter((o) => o.quest_id === quest.id) : [];
  if (rows.length) rows.forEach(add);
  else if (local) add();
}
function addErrandReward(list, reward) {
  const line = document.createElement("div"), key = crypto.randomUUID();
  line.className = "kit-panel errand-reward";
  line.dataset.id = reward.id || "";
  line.dataset.when = reward.when;
  line.innerHTML = pick(reward.when === "success" ? "Награда за успех" : "Награда за провал",key,
    Object.entries(errandRewardLabels),reward.type) + '<div data-reward-fields></div>' +
    check("Скрытая награда",key+"secret",reward.secret);
  list.append(line);
  const fields = line.querySelector("[data-reward-fields]");
  function draw(saved = {}) {
    const type = val(key), target = errandRewardTargets[type];
    fields.innerHTML = (target ? pick(errandRewardLabels[type],key+"target",errandChoices(target[1](S)),saved[target[0]] || "") : "") +
      (["gold","rep","item"].includes(type) ? input(type === "item" ? "Количество" : "Размер награды",key+"amount","number",
        (type === "item" ? saved.quantity : saved.amount) ?? 1, 'required') : "");
  }
  const remove = button("Убрать награду", () => line.remove());
  remove.type = "button";
  line.append(remove);
  $(key).onchange = () => draw();
  draw(reward);
}
function readErrandReward(line) {
  const key = line.querySelector("select").id, type = val(key), target = errandRewardTargets[type];
  return { id:line.dataset.id || undefined, when:line.dataset.when, type, secret:$(key+"secret").checked,
    ...(target ? {[target[0]]:val(key+"target")} : {}),
    ...(["gold","rep"].includes(type) ? {amount:num(key+"amount")} : {}),
    ...(type === "item" ? {quantity:num(key+"amount")} : {}) };
}
function errandCostLabel(cost) {
  const item = S.engine.items.find((row) => row.id === cost.item);
  return [cost.hours && timeLabel(cost.hours),cost.gold && goldText(cost.gold),
    cost.item && (item?.name || "Предмет") + " × " + cost.qty].filter(Boolean).join(" · ") || "Без расхода";
}
function proposeQuest(id) {
  const q = byId(S.contracts,id), hero = chosen();
  if (!hero || !owned(actor,hero) || !q.allow_proposal || !questAvailable(S,q,hero)) return;
  const cost = errandCost(S,q,hero);
  if (cost.reasons.length) return toast(cost.reasons.join(" · "));
  commandForm(q.title,'<p class="kit-notice">При отправке · '+esc(errandCostLabel(cost))+'</p>'+
    area("Что собирается сделать персонаж","questProposal"),"quest",
    () => ({hero,quest:q.id,message:val("questProposal")}),"Передать мастеру");
  $("questProposal").required = true;
  $("questProposal").maxLength = 4000;
  $("questProposal").focus();
}
function localBoard(questId = null, companion = null, terms = "") {
  const hero = chosen(), e = adventure(S);
  openModal(questId ? S.contracts.find((q) => q.id === questId)?.title || "Задание" : "Местные поручения", terms + '<section class="stack" id="localBoard"></section>');
  const box = $("localBoard");
  if (!hero || !owned(actor, hero)) {
    box.textContent = "Выберите героя, чтобы посмотреть поручения.";
    return;
  }
  for (const q of S.contracts.filter((q) => (!questId || q.id === questId) && (q.type === "local" || questId) && questAvailable(S,q,hero))) {
    const el = document.createElement("article"), cost = errandCost(S,q,hero);
    el.className = "quest-card";
    const npc = S.portal.people.find((row) => row.id === q.giver && (!player || !row.hidden));
    el.innerHTML = "<h3>" + esc(q.title) + "</h3><p>" + esc(q.desc || "") +
      "</p><small>" + esc([npc?.title,errandCostLabel(cost),...cost.reasons].filter(Boolean).join(" · ")) + "</small>";
    for (const o of questPaths(q,hero)) {
      const price = errandCost(S,q,hero,o);
      const control = button(o.name, () => localErrandDialog(q,o,hero,companion,price,terms));
      control.disabled = price.reasons.length > 0;
      control.title = [errandCostLabel(price),...price.reasons].join(" · ");
      el.append(control);
    }
    if (q.allow_proposal && !companion) {
      const propose = button("Предложить своё решение", () => proposeQuest(q.id));
      propose.disabled = cost.reasons.length > 0;
      el.append(propose);
    }
    box.append(el);
  }
  if (!companion) {
    for (const row of pendingErrands(S,hero).filter((row) => !questId || row.quest === questId))
      box.insertAdjacentHTML("beforeend",companionRequestRow(row));
    const recent = [...e.completions].reverse().filter((row) => row.hero === hero && (!questId || row.quest === questId)).slice(0,3);
    for (const row of recent) {
      const q = S.contracts.find((q) => q.id === row.quest && (!player || !q.hidden));
      const answer = row.requestId && questRequests().find(r => r.id === row.requestId && r.hero === hero);
      const choice = answer?.message || row.choice || e.solutions.find(o => o.id === row.option && !o.hidden)?.name;
      if (q) box.insertAdjacentHTML("beforeend",'<article class="quest-card"><b>' + esc(q.title) + '</b>' +
        (choice ? '<p class="record-body">Ваше решение · '+esc(choice)+'</p>' : "")+
        '<p class="record-body">' + esc(row.result || "") + '</p>' + errandRewardSummary(row,hero) + '</article>');
    }
  }
  if (!box.children.length) box.textContent = "Доступных поручений пока нет.";
}
function errandRewardSummary(entry, hero) {
  const labels = (entry?.rewards || []).filter((row) => !player || !row.secret && (!row.hero_id || row.hero_id === hero))
    .map((row) => {
      if (row.type === "gold") return '<span class="atlas-reward-line">' +
        esc(goldText(row.amount) + (row.recipient === "company" ? " в казну" : "")) + '</span>';
      const target = errandRewardTargets[row.type];
      const record = target && target[1](S).find((item) => item.id === row[target[0]]);
      if (player && target && (!record || record.hidden)) return "";
      const label = [row.type === "item" && row.quantity ? row.quantity + " ×" : "",record?.name || record?.title || errandRewardLabels[row.type]].filter(Boolean).join(" ");
      return '<span class="atlas-reward-line' + (["rare","epic","legendary"].includes(record?.quality) ? ' atlas-rare-reward' : '') + '">' +
        rewardItemIcon(row) + esc(label) + '</span>';
    }).filter(Boolean);
  return labels.length ? '<p class="success quest-reward-summary">Награды · ' + labels.join(" · ") + '</p>' : "";
}
function localErrandDialog(q,o,hero,companion,cost,terms) {
  const mode = errandMode(o), key = crypto.randomUUID();
  const details = [o.name,errandModes[mode],mode === "check" && (o.skill || stats[o.stat || craftChecks[o.profession_id]]),
    mode === "check" && !o.secret && currentStay(S)?.showDC !== false && o.dc != null && "Сл " + o.dc].filter(Boolean);
  form(q.title,terms + "<p>" + esc(details.join(" · ")) + "</p>" +
    (o.description ? "<p>" + esc(o.description) + "</p>" : "") + "<p>" + esc(errandCostLabel(cost)) + "</p>",
    async () => {
      await execute("quest",{hero,quest:q.id,option:o.id,companion},key);
      const queued = pendingErrands(S,hero).some((row) => row.quest === q.id);
      const result = [...S.engine.completions].reverse().find((row) => row.hero === hero && row.quest === q.id);
      openModal(q.title,(!queued && result?.success ?
        '<div class="quest-result-seal">' + uiIcon("check") + '<strong>Задание выполнено</strong></div>' : '') +
        '<p class="record-body">' + esc(queued ? "Поручение ожидает решения мастера." :
        result?.result || "Результат записан.") + '</p>' + (queued ? "" : errandRewardSummary(result,hero)) +
        (mode === "check" ? rollCard(S.engine.rolls.find((row) => row.hero === hero && row.label === q.title),true) : ""));
      atlasActionFeedback("quest");
    }, mode === "master" ? "Передать мастеру" : "Выполнить");
}
function sessionEditor() {
  form(
    "Последствия приключения",
    input(
      "Идентификатор сессии",
      "sid",
      "text",
      crypto.randomUUID(),
      "required",
    ) +
      input("Краткое содержание", "sum", "text", "", "required") +
      area("Текстовый лог", "logTxt") +
      input("Загрузить лог (.txt)", "logFile", "file") +
      '<details><summary>Выдать рецепт за приключение</summary>' +
      pick("Герой","sessionRecipeHero",errandChoices(S.company.members),"") +
      pick("Рецепт","sessionRecipe",errandChoices(S.engine.recipes.filter((row) => !row.archived)),"") +
      '<button type="button" id="addSessionRecipe">Добавить выдачу рецепта</button></details>' +
      area("Последствия JSON", "effects", "[]") +
      input("Загрузить последствия (.json)", "effectFile", "file") +
      check("Скрыть запись летописи", "privateSession", false),
    () => {
      const p = {
        id: val("sid"),
        summary: val("sum"),
        log: val("logTxt"),
        hidden: $("privateSession").checked,
        effects: JSON.parse(val("effects")),
      };
      applyCommand(S, actor, "session", p, "preview:" + p.id);
      commandForm(
        "Подтверждение последствий",
        "<p>" +
          esc(p.summary) +
          "</p><pre>" +
          esc(JSON.stringify(p.effects, null, 2)) +
          "</pre>",
        "session",
        () => p,
        "Применить",
      );
    },
    "Проверить",
  );
  $("addSessionRecipe").onclick = () => {
    try {
      const hero = val("sessionRecipeHero"), recipe_id = val("sessionRecipe"), effects = JSON.parse(val("effects"));
      requireThat(hero && recipe_id && Array.isArray(effects), "Выберите героя и рецепт");
      effects.push({type:"recipe",hero,recipe_id});
      $("effects").value = JSON.stringify(effects,null,2);
      toast("Выдача рецепта добавлена");
    } catch (error) { toast(error.message); }
  };
  $("logFile").onchange = async (e) => {
    if (e.target.files[0]) $("logTxt").value = await e.target.files[0].text();
  };
  $("effectFile").onchange = async (e) => {
    if (e.target.files[0]) $("effects").value = await e.target.files[0].text();
  };
}
