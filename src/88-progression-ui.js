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
function inventoryGroupTabs(group, choose) {
  const icons = {gear:"armour:Shield_Naxxramas_D_01",resources:"trade:mining",consumables:"trade:alchemy",plans:"trade:Scroll",other:"misc:Bag_02"};
  return '<div class="kit-tabs inventory-groups" aria-label="Категории предметов">'+
    [["","Все"],...Object.entries(inventoryGroups)].map(([id,label]) => '<button class="kit-tab" aria-pressed="'+
      (id === group)+'" onclick="'+choose+'('+jsid(id)+')">'+
      libraryIcon(null,icons[id] || iconDefaults.nav.bank)+
      esc(label)+'</button>').join("")+'</div>';
}
function setPersonalInventoryGroup(group) {
  personalInventoryGroup = group;
  $("bagRows").innerHTML = personalSlots(chosen(),true) || emptyScene("В этой категории нет предметов.");
  $("main").querySelectorAll(".inventory-groups button").forEach((el,index) =>
    el.setAttribute("aria-pressed",String(index === ["",...Object.keys(inventoryGroups)].indexOf(group))));
  renderInventoryInspector();
}
function progressionInventoryControls(hero, workspace) {
  return (workspace ? inventoryGroupTabs(personalInventoryGroup,"setPersonalInventoryGroup") : "")+
    '<div class="visual-filters inventory-toolbar">' +
    input("Поиск по сумкам","personalInventoryQuery","search",personalInventoryQuery) +
    (!workspace ? pick("Группа","personalInventoryGroup",[["","Все группы"],...Object.entries(inventoryGroups)],personalInventoryGroup) : "") +
    pick("Сортировка","personalInventoryOrder",[["name","По названию"],["qty","По количеству"],["quality","По редкости"]],personalInventoryOrder) +
    (workspace ? '<button id="personalInventoryView" class="ghost" onclick="togglePersonalInventoryView()">'+
      (personalInventoryList ? "Показать ячейки" : "Показать списком")+'</button>' : "")+
    (progressionEnabled(S) ? visualAction("Передать ресурсы","inventoryBatchDialog("+jsid(hero)+")") : "") + "</div>";
}
function bindProgressionInventory(hero) {
  for (const id of ["personalInventoryQuery","personalInventoryGroup","personalInventoryOrder"]) if ($(id))
    $(id).oninput = () => {
      personalInventoryQuery = val("personalInventoryQuery");
      if ($("personalInventoryGroup")) personalInventoryGroup = val("personalInventoryGroup");
      personalInventoryOrder = val("personalInventoryOrder");
      const rows = personalSlots(hero,!!$("bagRows").closest(".inventory-workspace"));
      $("bagRows").innerHTML = rows || emptyScene("По выбранным фильтрам предметов нет.");
      if (!$("modalwrap").classList.contains("open")) renderInventoryInspector();
    };
}
function inventoryCapacitySummary(owner) {
  const {used,limit,attach} = inventoryTotals(S,owner);
  const installs = S.company.inventory.filter((row) => (row.owner || "") === owner &&
    row.installed?.kind === (owner ? "bag" : "wagon")).length;
  return '<div class="inventory-capacity'+(used > limit ? ' is-overfull' : '')+'"><div><strong>'+
    esc(used+" / "+limit)+'</strong><span> ячеек</span></div><progress aria-label="Заполнение хранилища" max="'+
    Math.max(1,limit)+'" value="'+Math.min(used,limit)+'"></progress><small>'+
    esc(used > limit ? "Переполнение: "+(used-limit) : "Свободно "+(limit-used))+
    ' · Оборудование '+esc(installs+" / "+attach)+'</small></div>';
}
function gearLabel(slot) {
  const names = {head:"Голова",neck:"Шея",chest:"Грудь",body:"Корпус",armor:"Доспех",back:"Спина",
    shoulders:"Плечи",hands:"Кисти рук",wrists:"Запястья",waist:"Пояс",legs:"Ноги",feet:"Ступни",
    weapon:"Оружие",main_hand:"Правая рука",off_hand:"Левая рука",shield:"Щит",ring:"Кольцо",tool:"Инструмент"};
  return Object.hasOwn(names,slot) ? names[slot] : String(slot).replaceAll("_"," ");
}
function gearSlots(rows) {
  const slots = new Map();
  for (const row of rows) {
    if (row.pending) continue;
    const place = row.installed || inventoryPlacement(S,row,row.owner);
    if (place?.kind !== "gear") continue;
    if (row.installed || !slots.has(place.slot)) slots.set(place.slot,row.installed ? row : null);
  }
  return [...slots].map(([slot,row]) => '<div class="gear-fitting">'+
    (row ? slotButton(row) : '<span class="inventory-cell-empty" aria-hidden="true">'+uiIcon("hero")+'</span>')+
    '<span>'+esc(gearLabel(slot))+'<small>'+esc(row?.name || "Свободно")+'</small></span></div>').join("");
}
function gearComparison(row) {
  if (!progressionEnabled(S) || row.pending || !row.owner?.startsWith("member:")) return "";
  const place = row.installed || inventoryPlacement(S,row,row.owner);
  if (place?.kind !== "gear") return "";
  const current = S.company.inventory.find(x => x.owner===row.owner && x.installed?.kind==="gear" &&
    x.installed.slot===place.slot && canSeeStack(x));
  const title = '<small>'+esc(gearLabel(place.slot))+'</small>';
  if (row.installed) return title;
  if (!current) return title;
  const catalog = inventoryDefinition(S,current);
  return '<section class="gear-compare">'+title+'<h4>Сейчас надето</h4><strong>'+
    esc(current.name)+'</strong>'+itemSpecs(current,catalog)+'</section>';
}
function inventoryAttachments(owner) {
  const rows = S.company.inventory.filter((row) => (row.owner || "") === owner && canSeeStack(row));
  return [["gear","Экипировка"],["bag","Установленные сумки"],["wagon","Обозное оборудование"],["trophy","Трофеи"],["pending","Ожидает получения"]]
    .map(([kind,title]) => {
      const items = rows.filter((row) => kind === "pending" ? row.pending : row.installed?.kind === kind);
      const relevant = kind === (owner ? "bag" : "wagon");
      if (!items.length && !relevant && !(owner && kind === "gear")) return "";
      const installed = new Map(items.map((row) => [row.installed?.slot,row]));
      const count = relevant ? inventoryTotals(S,owner).attach : 0;
      const base = kind === "bag" ? '<span class="inventory-fitting inventory-base" title="Базовый рюкзак">'+
        uiIcon("bank")+'<small>'+inventoryRules(S).personal+'</small></span>' : "";
      const slots = kind==="gear" && owner ? (gearSlots(rows) || "<small>Здесь появятся вещи с назначенной ячейкой экипировки.</small>") : relevant ? '<div class="inventory-slots">'+base+Array.from({length:Math.min(count,24)},(_,index) => {
        const row = installed.get(index+1);
        return row ? '<div class="inventory-fitting">'+slotButton(row)+'<small>+'+esc(inventoryDefinition(S,row).capacity || 0)+'</small></div>' :
          '<span class="inventory-fitting inventory-cell-empty" title="'+esc("Свободное место "+(index+1))+'" aria-hidden="true">'+(index+1)+'</span>';
      }).join("")+'</div>'+(count > 24 ? '<small>Всего мест: '+count+'</small>'+slotGrid(items.filter((row) => row.installed.slot > 24)) : "") :
        items.length ? slotGrid(items) : '<small>Снаряжение можно установить из сумок.</small>';
      return '<section class="inventory-attachment attachment-'+kind+'"><h3>'+esc(title+" · "+items.length)+'</h3>'+slots+'</section>';
    }).join("");
}
function inventoryItemActions(row) {
  const hero = row.owner?.startsWith("member:") ? row.owner.slice(7) : "";
  if (hero ? !owned(actor,hero) : !sharedEquipmentManager(actor)) return "";
  const args = jsid(row.id);
  if (row.pending) return visualAction("Принять в хранилище","claimInventoryDialog("+args+")");
  const place = inventoryPlacement(S,row,row.owner || "");
  return row.installed || place ?
    visualAction(row.installed ? "Снять" : place.kind === "gear" ? "Надеть" : place.kind === "trophy" ? "Выставить трофей" : "Установить",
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
    return [String(n),"Место "+n+(current ? " · заменить "+(canSeeStack(current) ? current.name : "оборудование") : " · свободно")];
  }) : [];
  const gear = place.kind==="gear";
  commandForm(gear ? "Смена экипировки" : row.installed ? "Снять оборудование" : "Установить оборудование",
    "<p>"+esc(row.name)+"</p>" + (place.kind==="gear" && !row.installed ? itemSpecs(row,inventoryDefinition(S,row))+gearComparison(row) : "") + (slots ? pick("Место","installSlot",choices,String(place.slot)) : "") +
    (!player && row.installed ? check("Разрешить переполнение","installForce",false) : ""),
    "inventoryInstall",() => ({hero,stack:id,remove:!!row.installed,slot:slots ? num("installSlot") : undefined,force:!!$("installForce")?.checked}),
    gear ? (row.installed ? "Снять" : "Надеть") : undefined);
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
const campBranchVisuals = new Map(companyBranches.map(([name],index) => [name,
  [["contracts","dragon"],["craft","forge"],["bank","market"],["mail","city"],["camp","camp"],["achievements","history"]][index]]));
const campUpgradeIcons = new Map(companyBranches.flatMap(([,names],index) => names.map((name,tier) => [name,[
  ["weapons:Bow_01","armour:Shield_Naxxramas_D_01","places:Blackrock_01"],
  ["misc:Wrench_01","trade:Elixir_01","trade:Disenchant"],
  ["misc:Fork-Knife","trade:LeadedVial","misc:Bag_03"],
  ["trade:Scroll","misc:Coin_01","misc:Map02"],
  ["misc:Food_121_ButterMeat","places:ElwynnForest","places:Durotar"],
  ["armour:GuildTabard_01","misc:Book_01","misc:Trophy_Argent"]
][index][tier]])));
function campUpgradeIcon(row) {
  const icon = campUpgradeIcons.get(row.talent);
  return libraryIcon(row.sourceRow,installedIconIds.has(icon) ? icon : iconDefaults.nav.camp);
}
function campMaterialsMarkup(materials, reserved) {
  return materials.length ? '<ul class="camp-materials">'+materials.map((line) => {
    const item = S.engine.items.find((row) => row.id === line.item_id);
    const count = reserved?.(line);
    return '<li>'+itemIcon(item)+'<span>'+esc(item?.name || "Материал")+'</span><b>'+
      esc(count == null ? "×"+line.quantity : count+" / "+line.quantity)+'</b></li>';
  }).join("")+'</ul>' : "";
}
function campProgress(label,complete,total,format) {
  return '<div class="camp-progress"><span>'+esc(label)+'</span><b>'+esc(format(complete)+" / "+format(total))+
    '</b><progress aria-label="'+esc(label)+'" max="'+Math.max(1,total)+'" value="'+complete+'"></progress></div>';
}
function notifyConstructionCompletion(previous,name,payload) {
  const target = payload.facility ? payload.facility+" · "+payload.tier : payload.target;
  const completed = companyProjects(S).find((row) => row.status === "done" && !previous.has(row.id) &&
    (name === "campStart" ? row.target === target : row.id === payload.project));
  if (completed) toast("Улучшение открыто: "+completed.name,"quest");
}
function showCompanyCamp(legacy = false) {
  legacyCampDetails = legacy;
  switchTab("camp");
}
renderCampV2 = function () {
  if (!progressionEnabled(S) || legacyCampDetails && panelVisible("camp.staff")) {
    atlasLegacyCamp();
    if (progressionEnabled(S)) $("main").firstElementChild?.prepend(button("Проекты компании",() => showCompanyCamp()));
    return;
  }
  const hero = chosen(), manager = sharedEquipmentManager(actor) && !previewReadOnly;
  const rows = companyUpgradeDefinitions(S).filter((row) => !row.hidden || !player);
  const projects = companyProjects(S).filter((row) => !row.hidden || !player);
  const active = projects.filter(activeConstruction);
  const finished = projects.filter((row) => !activeConstruction(row));
  const acquired = rows.filter((row) => S.company.talents[row.talent]);
  $("main").innerHTML = '<div class="atlas-kit">' + sectionHeader("Лагерь компании","Развитие общего лагеря",
    kitHeroSelect(hero) + visualMenu("Действия в лагере",(panelVisible("camp.staff") ? visualAction("Специалисты и настройки","showCompanyCamp(true)") : "") +
      (!player && node(currentStay(S)?.location)?.type === "city" ? visualAction("Аренда мастерской","rentalForm()") : ""))) +
    '<section data-panel="camp.construction" class="camp-construction"><div class="kit-subhead"><h3>Строительство</h3><small>В работе и на паузе: '+active.length+'</small></div>'+
    '<div id="companyConstruction"></div>'+
    (finished.length ? '<details class="camp-construction-history"><summary>Завершённые и отменённые проекты · '+finished.length+'</summary><div id="campFinished"></div></details>' : "")+'</section>' +
    '<div data-panel="camp.tree" class="camp-tree-layout"><div id="companyBranches"></div><aside class="kit-panel" id="companyUpgradeDetail" tabindex="-1" aria-label="Выбранное улучшение"></aside></div>' +
    (acquired.length ? '<section data-panel="camp.acquired" class="camp-acquired">'+kitSubhead("Приобретённые улучшения")+
      '<div>'+acquired.map((row) => '<span title="'+esc(row.name)+'">'+campUpgradeIcon(row)+esc(row.name)+'</span>').join("")+'</div></section>' : "")+
    '<section data-panel="camp.cargo" class="camp-hold"><h3>Обоз и трофеи</h3>'+inventoryCapacitySummary("")+inventoryAttachments("")+
    visualAction("Открыть общий банк","switchTab(\'bank\')")+'</section>' + companyEffectPanel() + "</div>";
  bindKitHero();
  filterPlayerPanels($("main"));
  const work = $("companyConstruction");
  if (!active.length) work.innerHTML = emptyScene("Выберите улучшение, чтобы начать строительство.");
  for (const project of [...active,...finished]) {
    const card = document.createElement("article");
    card.className = "camp-project";
    const definition = rows.find((row) => row.id === (project.facility || project.target));
    const state = {active:"В работе",paused:"Приостановлен",done:"Завершён",cancelled:"Отменён"}[project.status];
    card.innerHTML = '<header>'+(definition ? campUpgradeIcon(definition) : uiIcon("camp"))+
      '<div><h4>'+esc(project.name)+'</h4><small>'+esc(state)+'</small></div></header>'+
      (activeConstruction(project) ?
        campProgress("Рабочие часы",project.hours-project.left,project.hours,timeLabel)+
        campProgress("Внесено из казны",project.gold || 0,project.gold || 0,goldText)+
        campMaterialsMarkup(project.materials,(line) => line.quantity-constructionNeed(project,line.item_id)) : "");
    const contributors = new Map();
    for (const entry of project.contributors || [])
      contributors.set(entry.hero,(contributors.get(entry.hero) || 0)+entry.hours);
    if (contributors.size) card.insertAdjacentHTML("beforeend",'<div class="camp-contributors">' + [...contributors].map(([id,hours]) => {
      const member = S.company.members.find((row) => row.id === id && (!player || !row.hidden));
      return member ? '<span>'+kitAvatar(member)+esc(memberName(member)+" · "+timeLabel(hours))+'</span>' : "";
    }).join("") + "</div>");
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
    (activeConstruction(project) ? work : $("campFinished")).append(card);
  }
  const branches = $("companyBranches"), detail = $("companyUpgradeDetail");
  const selected = rows.find((row) => row.id === campUpgradeSelection) || rows[0];
  const stateFor = (row) => {
    const open = !!S.company.talents[row.talent];
    const project = projects.find((j) => j.target === row.id && activeConstruction(j));
    const reasons = [];
    if ((row.requires || []).some((id) => !S.company.talents[id])) reasons.push("Сначала откройте нужные улучшения.");
    if (row.conditions && !(hero && meetsConditions(S,hero,row.conditions))) reasons.push("Условия проекта для выбранного героя не выполнены.");
    if (row.specialist && !companySpecialists(S).some((entry) => entry.id === row.specialist && specialistAvailable(S,entry)))
      reasons.push("Нужен доступный специалист.");
    if ((S.company.gold || 0) < (row.gold || 0)) reasons.push("Недостаточно золота в казне.");
    if (!currentStay(S) || S.engine.phase !== "stay") reasons.push("Строительство начинается на стоянке.");
    return {open,project,reasons,label:open ? "Приобретено" : project ?
      (project.status === "paused" ? "Стройка на паузе" : "Строится") : reasons.length ? "Заблокировано" : "Доступно"};
  };
  function show(row) {
    campUpgradeSelection = row.id;
    for (const el of branches.querySelectorAll("[data-upgrade]"))
      el.setAttribute("aria-pressed",String(el.dataset.upgrade === row.id));
    const {open,project,reasons,label} = stateFor(row);
    detail.innerHTML = '<header>'+campUpgradeIcon(row)+'<div><small>'+esc(row.branch+" · "+label)+'</small><h3>'+esc(row.name)+'</h3></div></header>'+
      (!open ? '<p>'+esc(goldText(row.gold || 0)+" · "+timeLabel(row.hours || 16))+'</p>' : "")+
      (row.requires?.length ? kitSubhead("Требования")+'<p>'+esc(row.requires.join(", "))+'</p>' : "")+
      (!open ? campMaterialsMarkup(row.materials || []) : "")+
      (row.effects?.length ? kitSubhead("Эффекты")+'<ul>'+row.effects.filter((effect) => !player || !effect.hidden)
        .map((effect) => '<li>'+esc(effect.description)+'</li>').join("")+'</ul>' : "")+
      (!open && !project && reasons.length ? '<ul class="camp-lock-reasons">'+reasons.map((reason) => '<li>'+esc(reason)+'</li>').join("")+'</ul>' : "");
    const content = document.createElement("div");
    content.className = "actions";
    if (!open && !project) {
      if (manager && !reasons.length) {
        const start = button("Начать строительство",() => companyStartDialog(hero,row));
        start.className = "primary";
        content.append(start);
      }
      if (!player) content.insertAdjacentHTML("beforeend",visualMenu("Управление улучшением",
        visualAction("Открыть решением мастера","openCampUpgradeAsMaster("+jsid(row.id)+")")));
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
  for (const name of new Set(rows.map((row) => row.branch))) {
    const [icon,art] = campBranchVisuals.get(name) || ["camp","ruins"];
    const group = document.createElement("section");
    group.className = "camp-branch";
    group.innerHTML = '<header><img src="'+esc(kitArtUrl(art))+'" alt="" loading="lazy">' + uiIcon(icon) +
      '<h3>'+esc(name)+'</h3></header>';
    const track = document.createElement("div");
    track.className = "camp-track";
    const upgrades = rows.filter((entry) => entry.branch === name).sort((a,b) => (a.tier || 1)-(b.tier || 1));
    for (const [index,row] of upgrades.entries()) {
      const el = button(row.name,() => {
        show(row);
        if (matchMedia("(max-width: 800px)").matches) detail.focus();
      });
      const {open,project,reasons,label} = stateFor(row);
      el.dataset.upgrade = row.id;
      el.dataset.state = open ? "owned" : project ? "building" : reasons.length ? "blocked" : "ready";
      if (index && row.requires?.includes(upgrades[index-1].talent)) el.classList.add("camp-dependent");
      el.innerHTML = campUpgradeIcon(row)+'<span><b>'+esc(row.name)+'</b><small>'+esc("Ступень "+(row.tier || 1)+" · "+label)+'</small></span>';
      track.append(el);
    }
    group.append(track);
    branches.append(group);
  }
  if (selected) show(selected);
};
function openCampUpgradeAsMaster(id) {
  if (player) return;
  const row = companyUpgradeDefinitions(S).find((upgrade) => upgrade.id === id);
  if (row) commandForm("Открыть улучшение","<p>"+esc(row.name)+"</p>","campUnlock",() => ({target:id}));
}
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
    (!player ? visualMenu("Управление знаниями",visualAction(h.recipes.includes(recipe.id) ? "Убрать знание" : "Выдать знание",
      "recipeKnowledgeAction("+args+")")) : "") + "</div>";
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
