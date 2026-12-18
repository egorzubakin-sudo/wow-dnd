const workshopGroups = [
  ["Кампания",[["overview","Обзор"],["calendar","Календарь"],["stays","Стоянки"],["heroes","Герои"],["accounts","Аккаунты"]]],
  ["Контент",[
    ["items","Предметы",["items","materials","magicItems","originalEquipment","tradeGoods","craftProperties"]],
    ["recipes","Рецепты",["recipes","ingredients","tradeRecipes","enchantments"]],
    ["professions","Профессии",["professions"]],
    ["gathering","Добыча",["loot","regions","hunting","fishing","archaeology"]],
    ["quests","Задания",["quests","errands","solutions","rewards","deliveries"]],
    ["npc","NPC",["people"]],
    ["camp","Лагерь",["campUpgrades","facilities","services"]],
    ["economy","Экономика",["markets","tradeGoods"]],
    ["maps","Карта",["nodes","routes","maps","mapPlacements","routeGeometries","regionBoundaries"]],
    ["factions","Фракции",["factions","diplomacy"]],
    ["chronicle","Хроники",["codex","news","achievements"]],
  ]],
  ["Оформление",[["layout","Интерфейс игроков"],["icons","Библиотека иконок"],["images","Изображения"],["covers","Обложки"]]],
  ["Система",[["packages","Пакеты контента"],["import","Импорт и экспорт"],
    ["backups","Резервные копии"],["history","История и архив"],["tools","Дополнительные инструменты"]]],
];
const workshopSections = new Map(workshopGroups.flatMap(([,group]) => group.map(([key,...section]) => [key,section])));
const workshopCatalogs = new Map();
let workshopSection = "overview";
function workshopActions(actions) {
  return '<div class="actions">'+actions.map(([label,action]) => visualAction(label,action)).join("")+'</div>';
}
function renderWorkshopWorkspace() {
  const main = $("main");
  if (player || actor?.role !== "master" || previewReadOnly) {
    main.innerHTML = emptyScene("Мастерская доступна мастеру кампании.");
    return;
  }
  const [title, catalog] = workshopSections.get(workshopSection);
  main.innerHTML = '<div class="screen visual-screen">' + sectionHeader("Мастерская","",'<div id="workshopFiles" class="actions"></div>') +
    '<div class="workshop-workspace"><nav class="kit-panel workshop-nav" aria-label="Разделы Мастерской">' +
    workshopGroups.map(([label,items]) => '<section><h3>'+esc(label)+'</h3><div>' +
      items.map(([key,title]) => '<button type="button" data-workshop-section="'+key+'" aria-pressed="'+
        (key === workshopSection)+'">'+esc(title)+'</button>').join("")+'</div></section>').join("") +
    '</nav><section class="workshop-workarea"><h2>'+esc(title)+'</h2><div id="workshopWorkarea"></div></section></div></div>';
  for (const button of main.querySelectorAll("[data-workshop-section]")) button.onclick = () => {
    const scroll = button.closest("nav").scrollLeft;
    parkCampaignFileControls();
    workshopSection = button.dataset.workshopSection;
    renderWorkshopWorkspace();
    moveCampaignFileControls();
    $("main").querySelector(".workshop-nav").scrollLeft = scroll;
  };
  const host = $("workshopWorkarea");
  if (workshopSection === "layout") return layoutWorkshop(host);
  if (catalog) return renderWorkshopCatalog(host,catalog);
  if (workshopSection === "packages") return contentWorkshop(host);
  const pages = {
    overview: '<div class="kit-panel"><h3>'+esc(S.company.name)+'</h3><p>'+
      esc(dayLabel())+'</p></div>' +
      workshopActions([["Мастерская данных","workshop()"],["Каталог предметов","catalogRecords('items')"],
        ["Создать пользователя","createUserDialog()"],
        ...(progressionEnabled(S) ? [["Источники материалов","resourceReportDialog()"]] : [])]),
    calendar: workshopActions([["Фазы и стоянка","stayAdmin()"],...(!S.journey ? [["Пропустить дни","advanceTime()"]] : []),
      ["Последствия сессии","sessionEditor()"],["Журнал событий","switchTab('journal')"]]),
    stays: workshopActions([["Управление стоянкой","stayAdmin()"],["Экран стоянки","switchTab('stay')"]]),
    heroes: workshopActions([["Состав компании","switchTab('company')"],["Карточка героя","switchTab('hero')"],
      ["Назначить NPC","chooseCompanyNpc()"],["Обращения к спутникам","companionRequestsPage()"]]),
    accounts: workshopActions([["Аккаунты и герои","manageUsers()"],["Создать пользователя","createUserDialog()"]]),
    icons: workshopActions([["Открыть библиотеку иконок","openIconPicker({allowUpload:false})"],["Иконки навигации","editNavIcons()"]]),
    images: workshopActions([["Иконки и изображения разделов","editNavIcons()"],["Изображения карты","switchTab('map')"],
      ["Портреты героев","switchTab('hero')"]]),
    covers: workshopActions([["Обложка главной","uxCover()"],["Обложка стоянки","editSectionCover('stay')"],
      ["Обложка ремесла","editSectionCover('craft')"],["Обложка компании","editSectionCover('company')"]]),
    import: '<div id="workshopInlineImport"></div>',
    backups: workshopActions([
      ["Скачать резерв перед удалением","downloadCatalogBackup()"],["Резерв импорта пакета","contentWorkshop()"]]),
    history: workshopActions([["Журнал операций","journalPanel()"],["История изменений","uxHistory()"],["Архив","uxArchiveView()"]]),
    tools: workshopActions([["Скачать демо развития компании","downloadText('atlas-company-progression.json',JSON.stringify(contentExamples.companyProgression,null,2))"],
      ["Скачать демонстрационный пакет","downloadText('atlas-demo.json',JSON.stringify(demoPack,null,2))"],
      ...(!S.engine.demo ? [["Добавить демонстрационный набор","commandForm('Добавить демонстрационный набор','<p>Добавить тестовые записи?</p>','demo',()=>({}),'Добавить')"]] : []),
      ["Подобрать отсутствующие иконки","workshop('items')"]]),
  };
  host.innerHTML = pages[workshopSection] || "";
  if (workshopSection === "import") workshop("regions",$("workshopInlineImport"));
}
function workshopCatalogDetails(table,row) {
  if (!row) return "";
  const key = catalogIdentity(table,row.id);
  const owner = S.engine.contentPackages?.find((pack) => pack.records.some((r) => catalogIdentity(r.table,r.id) === key));
  const links = columns(table).filter((f) => f.type.startsWith("@") && row[f.name]).map((f) => {
    const target = records(S,f.type.slice(1)).find((entry) => entry.id === row[f.name]);
    return (fieldPurposes[f.name] || f.name) + " · " + (target ? catalogRowLabel(target) : row[f.name]);
  });
  if (tables[table][1] === "engine.items") {
    for (const r of S.engine.recipes.filter((r) => r.item_id === row.id ||
      S.engine.ingredients.some((line) => line.recipe_id === r.id && line.item_id === row.id))) links.push("Рецепт · "+r.name);
  }
  const source = row.provenance || row.source;
  return '<p class="muted">'+esc([row.id,owner ? owner.name+" · "+owner.version : "Запись кампании",
    typeof source === "string" ? source : source?.book ? source.book+" · с. "+source.printed_page : source?.origin].filter(Boolean).join(" · "))+'</p>'+
    (links.length ? '<details><summary>Связанные записи · '+links.length+'</summary><ul>'+
      links.map((line) => '<li>'+esc(line)+'</li>').join("")+'</ul></details>' : "");
}
function renderWorkshopCatalog(host, groups) {
  const state = workshopCatalogs.get(workshopSection) || {table:groups[0],id:"",query:"",filter:"",selected:new Set(),limit:50};
  workshopCatalogs.set(workshopSection,state);
  const table = state.table;
  let all = records(S,table);
  const isItem = tables[table][1] === "engine.items", isRecipe = tables[table][1] === "engine.recipes";
  host.innerHTML = (groups.length > 1 ? pick("Справочник","workshopTable",groups.map((key) => [key,tables[key][0]]),table) : "") +
    '<div class="workshop-split"><section class="kit-panel workshop-list"><div id="workshopCatalogActions" class="actions"></div>' +
    input("Поиск по названию и ID","workshopQuery","search",state.query) +
    pick("Состояние","workshopFilter",[["","Все записи"],["active","Действующие"],["archive","В архиве"]],state.filter) +
    (isItem ? pick("Категория","workshopCategory",[["","Все категории"],...([...new Set(all.map((r) => r.category).filter(Boolean))].map((v) => [v,v]))],state.category || "") : "") +
    '<div id="workshopCatalogList"></div></section><section class="kit-panel workshop-editor">' +
    '<div id="workshopRecordActions" class="actions"></div><div id="workshopRecordDetails"></div><div id="workshopRecordEditor"></div></section></div>';
  if ($("workshopTable")) $("workshopTable").onchange = () => {
    Object.assign(state,{table:val("workshopTable"),id:"",query:"",category:"",limit:50,copy:null,creating:false});
    state.selected.clear();
    renderWorkshopCatalog(host,groups);
  };
  const actions = $("workshopCatalogActions");
  const active = () => all.find((row) => row.id === state.id);
  const entries = () => [...state.selected].map((id) => ({table,id}));
  let shown = [];
  const choose = button("Выбрать показанные",() => {
    const clear = shown.every((id) => state.selected.has(id));
    for (const id of shown) if (clear) state.selected.delete(id); else state.selected.add(id);
    drawList();
  });
  const bulk = button("Изменить выбранные",() => workshopBulkEdit(table,state.selected));
  const remove = button("Удалить выбранные",() => openCatalogRemoval({entries:entries()},() => { closeModal(); state.selected.clear(); render(); }));
  remove.className = "danger";
  const bulkBar = document.createElement("div");
  bulkBar.className = "actions workshop-bulk";
  bulkBar.hidden = true;
  bulkBar.append(bulk,remove);
  actions.after(bulkBar);
  const add = button("Новая запись",() => { state.id = ""; state.copy = null; state.creating = true; drawEditor(); });
  add.className = "primary";
  actions.append(add,choose,button("CSV / JSON",() => workshop(table)));
  const updateSelection = () => {
    choose.textContent = shown.length && shown.every((id) => state.selected.has(id)) ? "Снять выделение с показанных" : "Выбрать показанные";
    bulkBar.hidden = !state.selected.size;
    bulk.textContent = "Изменить выбранные · "+state.selected.size;
  };
  const contextual = {
    professions:[["Описания профессий","professionEditor()"],
      ...(!progressionEnabled(S) ? [["Включить развитие компании","progressionDialog()"]] : [])],
    quests:[["Доска заданий","switchTab('contracts')"]],
    npc:[["Спутники и специалисты","chooseCompanyNpc()"]],
    camp:[["Эффекты лагеря","campControl()"],["Экран лагеря","switchTab('camp')"],
      ...(progressionEnabled(S) ? [["Вместимость хранилищ","inventorySettingsDialog()"]] : [])],
    economy:[["Параметры экономики","economyForm()"],["Казна","treasury()"],["Обучение","trainingModeForm()"]],
    maps:[["Открыть карту","switchTab('map')"]],
    factions:[["Экран фракций","switchTab('factions')"]],
    chronicle:[["Открыть хроники","switchTab('worldbook')"]],
  };
  if (contextual[workshopSection]) actions.insertAdjacentHTML("beforeend",workshopActions(contextual[workshopSection]));
  function drawList() {
    const list = $("workshopCatalogList");
    const query = state.query.trim().toLowerCase();
    const rows = all.filter((r) => (!state.filter || !!r.archived === (state.filter === "archive")) &&
      (!isItem || !state.category || state.category === r.category) &&
      (catalogRowLabel(r)+" "+r.id).toLowerCase().includes(query));
    const visible = rows.slice(0,state.limit);
    shown = visible.map((row) => row.id);
    choose.disabled = !shown.length;
    updateSelection();
    const next = [];
    for (const row of visible) {
      const article = document.createElement("div"), check = document.createElement("input");
      article.className = "catalog-select-row";
      article.dataset.rowKey = row.id;
      check.type = "checkbox";
      check.checked = state.selected.has(row.id);
      check.setAttribute("aria-label","Выбрать "+catalogRowLabel(row));
      check.onchange = () => {
        if (check.checked) state.selected.add(row.id); else state.selected.delete(row.id);
        updateSelection();
      };
      const open = button(catalogRowLabel(row)+(row.archived ? " · архив" : ""),() => {
        state.id = row.id;
        state.copy = null;
        state.creating = false;
        drawEditor();
        for (const el of list.querySelectorAll("button[data-record]")) el.setAttribute("aria-pressed",String(el.dataset.record === row.id));
        if (matchMedia("(max-width: 720px)").matches) $("workshopRecordEditor").scrollIntoView({block:"start"});
      });
      open.className = "kit-listrow";
      open.dataset.record = row.id;
      open.setAttribute("aria-pressed",String(state.id === row.id));
      article.append(check);
      if (isItem || isRecipe || table === "professions") {
        const label = "Выбрать иконку · "+catalogRowLabel(row);
        const picture = button(label,() => {
          open.click();
          $("catalogPicture")?.click();
        });
        picture.className = "catalog-row-picture";
        picture.setAttribute("aria-label",label);
        picture.title = label;
        picture.innerHTML = isItem ? itemIcon(row) : isRecipe ? recipeIcon(row) : professionIcon(row);
        article.classList.add("with-picture");
        article.append(picture);
      }
      article.append(open);
      next.push(article);
    }
    if (!rows.length) { list.innerHTML = emptyScene("По этим фильтрам записей нет."); return; }
    if (rows.length > state.limit) next.push(button("Показать ещё",() => { state.limit += 50; drawList(); }));
    patchAtlasRows(list,next,(old,fresh) => {
      old.firstElementChild.checked = fresh.firstElementChild.checked;
      const flag = fresh.lastElementChild.getAttribute("aria-pressed");
      if (old.lastElementChild.getAttribute("aria-pressed") !== flag) old.lastElementChild.setAttribute("aria-pressed",flag);
      return old.isEqualNode(fresh);
    });
  }
  let shownEditorId, shownEditorRow;
  const editorFingerprint = (row) => JSON.stringify([row,isRecipe && row &&
    S.engine.ingredients.filter((line) => line.recipe_id === row.id)]);
  function drawEditor() {
    const row = active(), editor = $("workshopRecordEditor"), bar = $("workshopRecordActions");
    shownEditorId = state.id;
    shownEditorRow = editorFingerprint(row);
    bar.replaceChildren();
    $("workshopRecordDetails").innerHTML = workshopCatalogDetails(table,row);
    if (row) {
      bar.append(
        button(row.original ? "Создать авторскую копию" : "Дублировать",() => {
          state.copy = workshopCopy(row);
          state.parent = row.id;
          state.id = "";
          drawEditor();
          drawList();
        }),
        button(row.archived ? "Вернуть из архива" : "Архивировать",() =>
          execute("catalogEdit",{table,mode:"update",rows:[{id:row.id,archived:!row.archived}]})),
        button("Удалить запись",() => openCatalogRemoval({entries:[{table,id:row.id}]},() => {closeModal();render();})),
      );
    }
    if (!row && !state.copy && !state.creating) {
      editor.innerHTML = emptyScene("Выберите запись в списке или создайте новую.");
      return;
    }
    editCatalogRow(state.copy?.base_item_id && table === "originalEquipment" ? "items" : table,row || state.copy,
      {host:editor,state,copy:!row && !!state.copy,parent:!row && state.copy && state.parent});
  }
  $("workshopQuery").oninput = () => { state.query = val("workshopQuery"); state.limit = 50; drawList(); };
  $("workshopFilter").onchange = () => { state.filter = val("workshopFilter"); drawList(); };
  if ($("workshopCategory")) $("workshopCategory").onchange = () => { state.category = val("workshopCategory"); drawList(); };
  drawList();
  drawEditor();
  registerScreenUpdate(host,new Set([...atlasCatalogCommands,...atlasInventoryCommands]),(command) => {
    if (state.table !== table || player) return false;
    if (!atlasCatalogCommands.has(command)) return;
    all = records(S,table);
    const ids = new Set(all.map((row) => row.id));
    for (const id of state.selected) if (!ids.has(id)) state.selected.delete(id);
    const category = $("workshopCategory");
    if (category) {
      const names = [...new Set(all.map((row) => row.category).filter(Boolean))];
      if (!names.includes(state.category)) state.category = "";
      category.replaceChildren(new Option("Все категории",""),...names.map((name) => new Option(name,name)));
      category.value = state.category || "";
    }
    drawList();
    const row = active();
    if (state.id !== shownEditorId || editorFingerprint(row) !== shownEditorRow) drawEditor();
    else $("workshopRecordDetails").innerHTML = workshopCatalogDetails(table,row);
  });
}
function workshopCopy(row) {
  const copy = {...contentDefinitionForCopy(row),id:crypto.randomUUID()};
  if (copy.name) copy.name += " · копия";
  if (copy.title) copy.title += " · копия";
  if (row.original) Object.assign(copy,{original:false,base_item_id:row.id,stackable:false,source:{origin:"house"}});
  return copy;
}
function contentDefinitionForCopy(row) {
  const copy = {...row};
  for (const key of ["archived","rewardReceipt","rewardRevealed","grants","earned","earnedDate","history","participation","charter"])
    delete copy[key];
  if (copy.status) copy.status = "available";
  if (typeof copy.image === "string" && copy.image.startsWith(atlasStorageReference)) delete copy.image;
  return copy;
}
function workshopBulkEdit(table,selected) {
  const fields = columns(table), field = (name) => fields.some((f) => f.name === name);
  form("Изменить выбранные записи",
    '<p>Выбрано записей · '+selected.size+'</p>'+
    (field("category") ? input("Категория","bulkCategory") : "")+
    (field("value_gp") ? input("Цена за единицу","bulkPrice","number","",'min="0" step="any"') : "")+
    (field("quality") ? pick("Редкость","bulkQuality",[["","Без изменений"],...ITEM_QUAL.map(([v,l]) => [v,l])],"") : "")+
    (field("hidden") ? pick("Видимость","bulkVisibility",[["","Без изменений"],["false","Видимо"],["true","Скрыто"]],"") : "")+
    pick("Архив","bulkArchive",[["","Без изменений"],["true","В архив"],["false","Из архива"]],""),async () => {
      const patch = {};
      for (const [key,id] of [["category","bulkCategory"],["value_gp","bulkPrice"],["quality","bulkQuality"],["hidden","bulkVisibility"],["archived","bulkArchive"]])
        if ($(id)?.value !== "" && $(id)) patch[key] = ["hidden","archived"].includes(key) ? val(id)==="true" : val(id);
      requireThat(Object.keys(patch).length,"Выберите свойство для изменения");
      await execute("catalogEdit",{table,mode:"update",rows:[...selected].map((id) => ({id,...patch}))});
      selected.clear();
      if (!refreshCommandScreen("catalogEdit")) render();
      toast("Изменения сохранены","success");
    });
}
