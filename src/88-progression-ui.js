function progressionDialog() {
  const {report} = progressionPlan(S);
  form("Развитие компании",
    "<p>Атлас объединит четыре профессии и сохранит ранги, знания, предметы и историю. Перед изменением будет сохранён резерв кампании.</p>" +
    "<p>Ссылок для переноса: " + esc(report.changes.length) + "</p>" +
    report.jewelry.map((row,index) => pick(row.name,"progressionJewelry"+index,
      [["","Выберите профессию"],...pairs(S.engine.professions.filter((p) => jewelryProfessions.includes(p.id)))],"")).join("") +
    (report.changes.length ? "<details><summary>Список изменений</summary><ul>" +
      report.changes.map((row) => "<li>" + esc(row.path + " · " + row.id + " · " + row.from + " → " + row.to) + "</li>").join("") +
      "</ul></details>" : "") + visualAction("Скачать отчёт","downloadProgressionReport()"),
    async () => {
      const jewelry = Object.fromEntries(report.jewelry.map((row,index) => [row.id,val("progressionJewelry"+index)]));
      requireThat(Object.values(jewelry).every(Boolean),"Распределите ювелирные рецепты");
      await execute("progressionMigrate",{jewelry});
      toast("Развитие компании включено","success");
    },"Сохранить резерв и включить");
}
function downloadProgressionReport() {
  if (!player) downloadText("atlas-profession-migration-report.json",JSON.stringify(progressionPlan(S).report,null,2));
}
let personalInventoryQuery = "", personalInventoryGroup = "", personalInventoryOrder = "name";
function progressionInventoryControls(hero) {
  return '<div class="visual-filters">' +
    input("Поиск по сумкам","personalInventoryQuery","search",personalInventoryQuery) +
    pick("Группа","personalInventoryGroup",[["","Все группы"],...Object.entries(inventoryGroups)],personalInventoryGroup) +
    pick("Сортировка","personalInventoryOrder",[["name","По названию"],["qty","По количеству"],["quality","По редкости"]],personalInventoryOrder) +
    (progressionEnabled(S) ? visualAction("Передать ресурсы","inventoryBatchDialog("+jsid(hero)+")") : "") + "</div>";
}
function bindProgressionInventory(hero) {
  for (const id of ["personalInventoryQuery","personalInventoryGroup","personalInventoryOrder"]) if ($(id))
    $(id).oninput = () => {
      personalInventoryQuery = val("personalInventoryQuery");
      personalInventoryGroup = val("personalInventoryGroup");
      personalInventoryOrder = val("personalInventoryOrder");
      const rows = personalSlots(hero);
      $("bagRows").innerHTML = rows || emptyScene("По выбранным фильтрам предметов нет.");
      if (!$("modalwrap").classList.contains("open")) renderInventoryInspector();
    };
}
function inventoryCapacitySummary(owner) {
  const {used,limit,attach} = inventoryTotals(S,owner);
  const installs = S.company.inventory.filter((row) => (row.owner || "") === owner &&
    row.installed?.kind === (owner ? "bag" : "wagon")).length;
  return '<p class="' + (used > limit ? 'game-bad' : 'muted') + '">' +
    esc("Ячейки " + used + " / " + limit + " · Свободно " + Math.max(0,limit-used) +
      (used > limit ? " · Переполнение " + (used-limit) : "") + " · Оборудование " + installs + " / " + attach) + "</p>";
}
function inventoryAttachments(owner) {
  const rows = S.company.inventory.filter((row) => (row.owner || "") === owner && canSeeStack(row));
  return [["gear","Экипировка"],["bag","Установленные сумки"],["wagon","Обозное оборудование"],["trophy","Трофеи"],["pending","Ожидает получения"]]
    .map(([kind,title]) => {
      const items = rows.filter((row) => kind === "pending" ? row.pending : row.installed?.kind === kind);
      const relevant = kind === (owner ? "bag" : "wagon");
      if (!items.length && !relevant) return "";
      const remaining = relevant ? Math.max(0,inventoryTotals(S,owner).attach - items.length) : 0;
      const slots = relevant ? '<div class="inventory-slots">' + items.map(slotButton).join("") +
        '<span class="inventory-empty-slots">' + esc("Свободных мест: "+remaining) + '</span></div>' : slotGrid(items);
      return '<section class="inventory-attachment"><h3>'+esc(title+" · "+items.length)+'</h3>'+slots+'</section>';
    }).join("");
}
function inventoryItemActions(row) {
  const hero = row.owner?.startsWith("member:") ? row.owner.slice(7) : "";
  if (hero ? !owned(actor,hero) : !sharedEquipmentManager(actor)) return "";
  const args = jsid(row.id);
  if (row.pending) return visualAction("Принять в хранилище","claimInventoryDialog("+args+")");
  const place = inventoryPlacement(S,row,row.owner || "");
  return row.installed || place ?
    visualAction(row.installed ? "Снять" : place.kind === "trophy" ? "Выставить трофей" : "Установить",
      "installInventoryDialog("+args+")") : "";
}
function installInventoryDialog(id) {
  const row = byId(S.company.inventory,id), owner = row.owner || "";
  const hero = owner.startsWith("member:") ? owner.slice(7) : "";
  const place = row.installed || inventoryPlacement(S,row,owner);
  if (!place) return;
  const slots = !row.installed && ["bag","wagon"].includes(place.kind);
  const choices = slots ? Array.from({length:inventoryTotals(S,owner).attach},(_,i) => {
    const n = i+1, current = S.company.inventory.find((x) => (x.owner || "") === owner &&
      x.installed?.kind === place.kind && x.installed.slot === n);
    return [String(n),"Место "+n+(current ? " · заменить "+current.name : " · свободно")];
  }) : [];
  commandForm(row.installed ? "Снять оборудование" : "Установить оборудование",
    "<p>"+esc(row.name)+"</p>" + (slots ? pick("Место","installSlot",choices,String(place.slot)) : "") +
    (!player && row.installed ? check("Разрешить переполнение","installForce",false) : ""),
    "inventoryInstall",() => ({hero,stack:id,remove:!!row.installed,slot:slots ? num("installSlot") : undefined,force:!!$("installForce")?.checked}));
}
function claimInventoryDialog(id) {
  const row = byId(S.company.inventory,id);
  const hero = row.owner?.startsWith("member:") ? row.owner.slice(7) : "";
  commandForm("Принять предметы",input("Количество","claimCount","number",row.qty,'min="1" max="'+esc(row.qty)+'" required'),
    "claimInventory",() => ({hero,stack:id,qty:num("claimCount")}));
}
function inventoryBatchDialog(hero,fromCompany = false) {
  const owner = fromCompany ? "" : "member:"+hero;
  const rows = S.company.inventory.filter((row) => (row.owner || "") === owner && inventoryAvailable(row) &&
    !row.hidden && inventoryGroup(row) === "resources");
  if (!rows.length) return toast("В сумках нет ресурсов для передачи");
  form("Передать ресурсы",
    (fromCompany ? "" : pick("Получатель","inventoryBatchTo",[["","Общий банк"],...companyHeroRows().filter((row) => row.id !== hero)
      .map((row) => [row.id,memberName(row)])],"")) +
    rows.map((row,i) => check(row.name+" × "+row.qty,"inventoryBatch"+i,false)).join(""),
    () => execute("inventoryBatch",{hero,fromCompany,to:$("inventoryBatchTo")?.value,items:rows.filter((row,i) => $("inventoryBatch"+i).checked).map((row) => row.id)}),
    "Передать");
}
function inventorySettingsDialog() {
  const settings = inventoryRules(S);
  const labels = {personal:"Ячейки героя",bags:"Места для сумок",company:"Ячейки банка",wagons:"Места в обозе",
    supplyWagons:"Места после развития снабжения",largeWagons:"Места большого обоза",stack:"Стандартная стопка"};
  commandForm("Вместимость хранилищ",Object.keys(settings).map((key) =>
    input(labels[key],"capacity-"+key,"number",settings[key],'min="1" max="10000" required')).join(""),
    "inventorySettings",() => Object.fromEntries(Object.keys(settings).map((key) => [key,num("capacity-"+key)])));
}
const atlasLegacyCamp = renderCampV2;
let legacyCampDetails = false, campUpgradeSelection = "";
function showCompanyCamp(legacy = false) {
  legacyCampDetails = legacy;
  switchTab("camp");
}
renderCampV2 = function () {
  if (!progressionEnabled(S) || legacyCampDetails) {
    atlasLegacyCamp();
    if (progressionEnabled(S)) $("main").firstElementChild?.prepend(button("Проекты компании",() => showCompanyCamp()));
    return;
  }
  const hero = chosen(), manager = sharedEquipmentManager(actor) && !previewReadOnly;
  const rows = companyUpgradeDefinitions(S).filter((row) => !row.hidden || !player);
  const projects = companyProjects(S);
  $("main").innerHTML = '<div class="atlas-kit">' + sectionHeader("Лагерь компании","Развитие общего лагеря",
    visualAction("Специалисты и настройки","showCompanyCamp(true)") + kitHeroSelect(hero) +
    (!player && node(currentStay(S)?.location)?.type === "city" ? visualAction("Аренда мастерской","rentalForm()") : "")) +
    '<section class="kit-panel"><h3>Строительство</h3><div id="companyConstruction"></div></section>' +
    '<div class="camp-tree-layout"><div id="companyBranches"></div><aside class="kit-panel" id="companyUpgradeDetail" tabindex="-1" aria-label="Выбранное улучшение"></aside></div>' +
    '<section class="kit-panel"><h3>Обоз и трофеи</h3>'+inventoryCapacitySummary("")+inventoryAttachments("")+
    visualAction("Открыть общий банк","switchTab(\'bank\')")+'</section>' + companyEffectPanel() + "</div>";
  bindKitHero();
  const work = $("companyConstruction");
  if (!projects.length) work.innerHTML = emptyScene("Выберите улучшение, чтобы начать строительство.");
  for (const project of projects.filter((row) => !row.hidden || !player).sort((a,b) => Number(activeConstruction(b))-Number(activeConstruction(a)))) {
    const card = document.createElement("article");
    card.className = "card";
    card.innerHTML = "<h4>"+esc(project.name)+"</h4><p>"+esc(({active:"В работе",paused:"Приостановлен",done:"Завершён",cancelled:"Отменён"})[project.status])+
      " · "+esc(timeLabel(project.left))+" осталось · "+esc(goldText(project.gold || 0))+"</p><progress max='"+esc(project.hours)+"' value='"+esc(project.hours-project.left)+"'></progress>"+
      (project.reserve ? '<p class="muted">'+esc(project.materials.map((row) =>
        (S.engine.items.find((item) => item.id === row.item_id)?.name || "Материал")+" "+(row.quantity-constructionNeed(project,row.item_id))+"/"+row.quantity).join(" · "))+'</p>' : "");
    const contributors = new Map();
    for (const entry of project.contributors || [])
      contributors.set(entry.hero,(contributors.get(entry.hero) || 0)+entry.hours);
    if (contributors.size) card.insertAdjacentHTML("beforeend","<small>" + [...contributors].map(([id,hours]) =>
      esc(memberName(S.company.members.find((row) => row.id === id)) + " · " + timeLabel(hours))).join(" · ") + "</small>");
    const actions = document.createElement("div");
    actions.className = "actions";
    if (project.status === "active" && currentStay(S)) {
      if (hero && owned(actor,hero)) {
        if (project.left > 0) actions.append(button("Вложить время",() => companyWorkDialog(hero,project.id)));
        if (project.materials.some((row) => constructionNeed(project,row.item_id) > 0))
          actions.append(button("Внести материалы",() => companyMaterialDialog(hero,project.id)));
      }
      if (manager && project.materials.some((row) => constructionNeed(project,row.item_id) > 0))
        actions.append(button("Взять из банка",() => companyProjectAction(project,"campFund")));
    }
    if (manager && activeConstruction(project)) actions.append(
      button(project.status === "paused" ? "Возобновить" : "Приостановить",() =>
        companyProjectAction(project,"campStatus",project.status === "paused" ? "active" : "paused")),
      button("Отменить строительство",() => companyProjectAction(project,"campStatus","cancelled")));
    card.append(actions);
    work.append(card);
  }
  const branches = $("companyBranches"), detail = $("companyUpgradeDetail");
  const visuals = [["contracts","dragon"],["craft","forge"],["bank","market"],
    ["mail","city"],["camp","camp"],["achievements","history"]];
  const selected = rows.find((row) => row.id === campUpgradeSelection) || rows[0];
  const stateFor = (row) => {
    const open = !!S.company.talents[row.talent];
    const project = projects.find((j) => j.target === row.id && activeConstruction(j));
    const blocked = (row.requires || []).some((id) => !S.company.talents[id]);
    return {open,project,blocked,label:open ? "Приобретено" : project ? "Строится" : blocked ? "Заблокировано" : "Доступно"};
  };
  function show(row) {
    campUpgradeSelection = row.id;
    for (const el of branches.querySelectorAll("[data-upgrade]"))
      el.setAttribute("aria-pressed",String(el.dataset.upgrade === row.id));
    const {open,project,blocked,label} = stateFor(row);
    detail.innerHTML = "<h3>"+esc(row.name)+"</h3><p>"+esc(label+" · "+goldText(row.gold || 0)+" · "+timeLabel(row.hours || 16))+"</p>" +
      (row.requires?.length ? "<p>"+esc("Требуется: "+row.requires.join(", "))+"</p>" : "") +
      (row.materials?.length ? "<ul>"+row.materials.map((line) => "<li>"+esc((S.engine.items.find((item) =>
        item.id === line.item_id)?.name || "Материал")+" × "+line.quantity)+"</li>").join("")+"</ul>" : "") +
      (row.effects || []).map((effect) => "<p>"+esc(effect.description)+"</p>").join("");
    const content = document.createElement("div");
    content.className = "actions";
  if (!open && !project) {
    if (manager && !blocked && currentStay(S)) content.append(button("Начать строительство",() => companyStartDialog(hero,row)));
    if (!player) content.append(button("Открыть решением мастера",() => commandForm("Открыть улучшение",
      "<p>"+esc(row.name)+"</p>","campUnlock",() => ({target:row.id}))));
  }
  if (open && manager && currentStay(S) && productionServices.includes(row.talent)) {
    const tier = campTier(S,row.talent)+1, target = row.talent+" · "+tier;
    if (tier <= 3 && !projects.some((j) => j.target === target && activeConstruction(j))) {
      const prices = facilityPrices(S,row.talent);
      content.append(button("Развить оборудование · "+tier,() => companyStartDialog(hero,{
        name:target,facility:row.talent,tier,gold:prices["tier"+tier+"_gp"],
        hours:prices["tier"+tier+"_hours"] || [0,0,32,64][tier],materials:prices["tier"+tier+"_materials"],
      })));
    }
  }
    detail.append(content);
  }
  for (const [index,name] of [...new Set(rows.map((row) => row.branch))].entries()) {
    const [icon,art] = visuals[index] || ["camp","camp"];
    const group = document.createElement("section");
    group.className = "camp-branch";
    group.innerHTML = '<header><img src="'+esc(kitArtUrl(art))+'" alt="" loading="lazy">' + uiIcon(icon) +
      '<h3>'+esc(name)+'</h3></header>';
    const track = document.createElement("div");
    track.className = "camp-track";
    for (const row of rows.filter((entry) => entry.branch === name).sort((a,b) => a.tier-b.tier)) {
      const el = button(row.name,() => {
        show(row);
        if (matchMedia("(max-width: 800px)").matches) detail.focus();
      });
      const {open,project,blocked,label} = stateFor(row);
      el.dataset.upgrade = row.id;
      el.dataset.state = open ? "owned" : project ? "building" : blocked ? "blocked" : "ready";
      el.innerHTML = '<span class="camp-tier">'+esc(row.tier)+'</span><span><b>'+esc(row.name)+'</b><small>'+esc(label)+'</small></span>';
      track.append(el);
    }
    group.append(track);
    branches.append(group);
  }
  if (selected) show(selected);
};
function companyStartDialog(hero,row) {
  const materials = (row.materials || []).map((line) => (S.engine.items.find((item) =>
    item.id === line.item_id)?.name || "Материал") + " × "+line.quantity);
  commandForm("Начать строительство","<p>"+esc(row.name)+"</p><p>"+esc([goldText(row.gold || 0),
    timeLabel(row.hours || 16),...materials].join(" · "))+"</p>","campStart",
    () => ({hero:hero || undefined,target:row.id,facility:row.facility,tier:row.tier}));
}
function companyProjectAction(row,name,status) {
  commandForm(row.name,status === "cancelled" ? "<p>Казна и материалы вернутся владельцам. Рабочие часы израсходованы.</p>" : "",
    name,() => ({project:row.id,status}));
}
function companyMaterialDialog(hero,projectId) {
  const project = byId(companyProjects(S),projectId);
  const rows = S.company.inventory.filter((row) => row.owner === "member:"+hero && inventoryAvailable(row) &&
    !row.hidden && constructionNeed(project,row.item_id) > 0);
  if (!rows.length) return toast("В сумках нет нужных материалов");
  commandForm("Внести материалы",pick("Предмет","constructionPart",rows.map((row) =>
    [row.id,row.name+" × "+Math.min(row.qty,constructionNeed(project,row.item_id))]),rows[0].id) +
    input("Количество","constructionQty","number",1,'min="1" required'),"campMaterials",
    () => ({hero,project:projectId,stack:val("constructionPart"),qty:num("constructionQty")}));
}
function companyWorkDialog(hero,projectId = "") {
  const rows = companyProjects(S).filter((row) => row.status === "active" && row.left > 0 && !row.hidden);
  if (!rows.length) return toast("Нет проекта с оставшимися работами");
  commandForm("Обустройство лагеря",pick("Проект","constructionProject",pairs(rows),projectId || rows[0].id) +
    input("Часы работы","constructionHours","number",Math.min(1,remaining(S,hero)),
      'min="0.016" step="any" required') + "<p>Доступно "+esc(timeLabel(remaining(S,hero)))+"</p>",
    "campWork",() => ({hero,project:val("constructionProject"),hours:roundedHours(num("constructionHours"))}));
}
function companyEffectPanel() {
  const rows = (S.engine.companyEffects || []).filter((row) => !row.ended);
  if (!rows.length) return "";
  const until = {stay:"До конца стоянки",travel:"До конца перехода",adventure:"До следующего приключения",uses:"Применений",manual:"До решения мастера"};
  return '<section class="kit-panel"><h3>Эффекты компании</h3>'+ rows.map((row) =>
    "<p><strong>"+esc(row.name)+"</strong> · "+esc(until[row.until]+(row.uses == null ? "" : " "+row.uses))+
    "<br>"+esc((row.effects || []).map((effect) => effect.description).join(" · "))+
    (!player ? visualAction("Завершить","endCompanyEffectDialog("+jsid(row.id)+")") : "")+"</p>").join("")+"</section>";
}
function endCompanyEffectDialog(id) {
  commandForm("Завершить эффект компании","","endCompanyEffect",() => ({id}));
}
function useCompanyItemDialog(id) {
  const row = byId(S.company.inventory,id);
  commandForm("Использовать для компании","<p>"+esc(row.name)+"</p>","useCompanyItem",() => ({stack:id}));
}
function recipeLearningOptions(hero,recipe) {
  const h = profile(S,hero), stack = S.company.inventory.find((row) => inventoryAvailable(row) &&
    row.owner === "member:"+hero && !row.hidden && inventoryDefinition(S,row).blueprint_recipe_id === recipe.id);
  const source = h.recipes.includes(recipe.id) ? "Изучен лично" :
    recipeAccessEffect(S,hero,recipe) || activeEffects(S).some((row) => row.recipes?.includes(recipe.id)) ?
      "Доступен благодаря лагерю или экипировке" : recipe.basic ? "Базовый рецепт профессии" :
        {blueprint:"Чертёж",mentor:"Наставник",quest:"Задание",camp:"Лагерное улучшение",master:"Выдача мастером"}[recipe.acquisition] ||
        recipe.acquisition || "Источник изучения задаётся мастером";
  const args = jsid(recipe.id);
  return "<p class='muted'>"+esc(source)+"</p><div class='actions'>" +
    (stack && !recipeKnown(S,h,recipe) && owned(actor,hero) ?
      visualAction("Изучить чертёж","learnBlueprintDialog("+jsid(stack.id)+")") : "") +
    (owned(actor,hero) && recipeStudyOffer(S,hero,recipe) ?
      visualAction("Изучить у наставника","studyRecipeDialog("+args+")") : "") +
    (!player ? visualAction(h.recipes.includes(recipe.id) ? "Убрать знание" : "Выдать знание",
      "recipeKnowledgeAction("+args+")") : "") + "</div>";
}
function recipeKnowledgeAction(id) {
  const hero = chosen(), forget = profile(S,hero).recipes.includes(id);
  commandForm(forget ? "Убрать знание рецепта" : "Выдать знание рецепта","<p>"+esc(byId(S.engine.recipes,id).name)+"</p>",
    "recipeKnowledge",() => ({hero,recipe:id,forget}));
}
function studyRecipeDialog(id) {
  const hero = chosen(), recipe = byId(S.engine.recipes,id), offer = recipeStudyOffer(S,hero,recipe);
  if (!offer) return toast("Нужен доступный наставник");
  commandForm("Изучить рецепт","<p>"+esc(recipe.name+" · "+goldText(offer.fee)+" · "+timeLabel(offer.hours))+"</p>",
    "studyRecipe",() => ({hero,recipe:id}));
}
function resourceReportDialog() {
  const rows = resourceAvailabilityReport(S);
  openModal("Источники материалов","<p>Проверяются региональная добыча, награды, торговые предложения и цепочки рецептов.</p>"+
    (rows.length ? "<ul>"+rows.map((row) => "<li>"+esc(row.name+" · "+row.recipes.join(", "))+"</li>").join("")+"</ul>" :
      "<p>Для всех ингредиентов найден источник в справочниках.</p>")+"<div class='actions' id='resourceReportActions'></div>");
  $("resourceReportActions").append(button("Скачать отчёт",() => downloadText("atlas-resource-sources.json",JSON.stringify(rows,null,2))));
}
