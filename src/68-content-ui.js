function downloadContentSpecification() {
  if (player) return;
  downloadText("atlas-content-specification.json", JSON.stringify(schemaDoc()));
}
function listImportChanges(rows) {
  const labels = { new: "Создание", update: "Обновление", skip: "Пропуск", conflict: "Конфликт", remove: "Удаление", unregister: "Удаление регистрации" };
  return rows.slice(0, 80).map((r) => labels[r.change] + " · " + r.table + " / " + r.id).join("\n") +
    (rows.length > 80 ? "\n… ещё " + (rows.length - 80) + " записей" : "");
}
function openCatalogRemoval(request, back) {
  const plan = planCatalogRemoval(S,request);
  const total = plan.changes.filter((row) => row.change === "remove").length;
  const body = '<p>Записей к удалению · <b>' + total + '</b></p>' +
    (request.packageId ? '<p>Регистрация пакета будет удалена.</p>' : "") +
    (request.registrationOnly ? '<p>Содержимое пакета останется в справочниках.</p>' : "") +
    (plan.issues.length ? '<p class="game-bad">Удаление заблокировано зависимостями.</p>' : "") +
    '<pre id="catalogRemovalReport" class="catalog-removal-report" role="status">' +
    esc([...plan.issues,...listImportChanges(plan.changes).split("\n")].filter(Boolean).join("\n") || "Нет записей для удаления.") +
    '</pre><div id="catalogRemovalActions" class="actions"></div>';
  openModal("Предпросмотр удаления",body);
  if (back) $("catalogRemovalActions").append(button("Назад",back));
  if (plan.count.errors || !plan.changes.length) return;
  const remove = button("Подтвердить удаление", async () => {
    const requestKey = remove.dataset.key ||= crypto.randomUUID();
    remove.disabled = true;
    try {
      await execute("catalogRemove",request,requestKey);
      if (back) back();
      else closeModal();
      toast("Удаление завершено. Резерв доступен в Мастерской.","success");
    } finally { remove.disabled = false; }
  });
  remove.className = "danger";
  $("catalogRemovalActions").append(remove);
}
function catalogClearDialog(initialTable) {
  const choices = Object.keys(tables).filter((table) => records(S,table).length || table === initialTable);
  openModal("Очистка справочников",'<p>Выберите справочники, которые нужно очистить за одну операцию.</p>' +
    '<div class="catalog-clear-options">' + choices.map((table,i) =>
      check(tables[table][0] + " · " + records(S,table).length,"clearCatalog"+i,table === initialTable)).join("") +
    '</div><div class="actions" id="catalogClearActions"></div>');
  $("catalogClearActions").append(button("Проверить очистку", () => {
    const selected = choices.filter((_,i) => $("clearCatalog"+i).checked);
    if (!selected.length) return toast("Выберите хотя бы один справочник.");
    openCatalogRemoval({tables:selected},() => workshop(initialTable));
  }));
}
const catalogBrowse = new Map();
function catalogRecords(table, hero = "") {
  if (player || !Object.hasOwn(tables, table)) return;
  const itemCatalog = table === "items";
  const categories = itemCatalog ? [...new Set(records(S, table).map((row) => row.category))].filter(Boolean).sort() : [];
  const pageSize = 60;
  const view = catalogBrowse.get(table) || {query:"",category:"",page:0,scroll:0};
  catalogBrowse.set(table,view);
  const selected = new Set();
  openModal(tables[table][0], '<div class="engine-form"><div class="actions" id="catalogActions"></div>' +
    input("Поиск по имени или ID", "catalogQuery", "search",view.query) +
    (itemCatalog ? pick("Категория", "catalogCategory", [["", "Все категории"], ...categories.map((c) => [c, c])], view.category) : "") +
    '<div id="catalogRows"></div><div id="catalogPages" class="actions"></div></div>');
  $("catalogActions").append(button(itemCatalog ? "Новый предмет в каталоге" : "Новая запись", () => editCatalogRow(table)),
    button("CSV и JSON", () => workshop(table)));
  const deleteSelected = button("Удалить выбранные", () => openCatalogRemoval({
    entries:[...selected].map((id) => ({table,id})),
  },() => catalogRecords(table,hero)));
  deleteSelected.className = "danger";
  $("catalogActions").append(deleteSelected,button("Очистить справочники",() => catalogClearDialog(table)));
  function draw() {
    view.query = val("catalogQuery");
    view.category = $("catalogCategory")?.value || "";
    const query = view.query.trim().toLowerCase();
    const category = view.category;
    deleteSelected.textContent = "Удалить выбранные" + (selected.size ? " · " + selected.size : "");
    deleteSelected.disabled = !selected.size;
    const candidates = records(S, table).filter((row) =>
      (!category || row.category === category) && (row.id + " " + catalogRowLabel(row)).toLowerCase().includes(query));
    if (itemCatalog) candidates.sort((a, b) => String(catalogRowLabel(a)).localeCompare(catalogRowLabel(b), "ru"));
    const panel = $("catalogRows");
    panel.innerHTML = candidates.length ? "<small>Найдено · " + candidates.length + "</small>" :
      emptyScene(query || category ? "По этим фильтрам ничего не найдено." : "Справочник пока пуст.");
    const totalPages = Math.ceil(candidates.length / pageSize);
    view.page = Math.max(0, Math.min(view.page,totalPages-1));
    for (const row of candidates.slice(view.page * pageSize, (view.page + 1) * pageSize)) {
      const control = button(catalogRowLabel(row) + " · " + (itemCatalog ? row.category : row.id), () => {
        view.scroll = $("modalBody").scrollTop;
        if (itemCatalog) openCatalogItem(row.id,hero);
        else editCatalogRow(table,row);
      });
      control.className = "kit-listrow";
      const path = tables[table][1];
      if (path === "engine.items" || path === "engine.recipes")
        control.insertAdjacentHTML("afterbegin",path === "engine.items" ? itemIcon(row) : recipeIcon(row));
      const line = document.createElement("div"), select = document.createElement("input");
      line.className = "catalog-select-row";
      select.type = "checkbox";
      select.checked = selected.has(row.id);
      select.setAttribute("aria-label","Выбрать «"+catalogRowLabel(row)+"»");
      select.onchange = () => {
        if (select.checked) selected.add(row.id);
        else selected.delete(row.id);
        deleteSelected.disabled = !selected.size;
        deleteSelected.textContent = "Удалить выбранные" + (selected.size ? " · " + selected.size : "");
      };
      line.append(select,control);
      panel.append(line);
    }
    const pages = $("catalogPages");
    pages.replaceChildren();
    if (totalPages > 1) {
      const previous = button("Назад", () => { view.page--; draw(); });
      const next = button("Далее", () => { view.page++; draw(); });
      previous.disabled = view.page === 0;
      next.disabled = view.page + 1 === totalPages;
      pages.append(previous, `${view.page + 1} / ${totalPages}`, next);
    }
  }
  $("catalogQuery").oninput = () => { view.page = view.scroll = 0; draw(); };
  if (itemCatalog) $("catalogActions").append(missingIconsButton(draw));
  if (itemCatalog) $("catalogCategory").onchange = () => { view.page = view.scroll = 0; draw(); };
  draw();
  $("modalBody").scrollTop = view.scroll;
}
function catalogRowLabel(row) {
  return row.name || row.title || [row.service, row.item_id, row.node_id].filter(Boolean).join(" · ") || row.id;
}
function itemCatalogLink(hero = "", label = "Каталог предметов") {
  return !player && actor?.role === "master" && !previewReadOnly
    ? kitLink(label, "catalogRecords('items'," + jsid(hero) + ")", "bank") : "";
}
function openCatalogItem(id, hero = "") {
  if (player || actor?.role !== "master" || previewReadOnly) return;
  const item = records(S, "items").find((row) => row.id === id);
  if (!item) return toast("Предмет не найден в каталоге");
  const quality = ITEM_QUAL.find(([code]) => code === item.quality) || ITEM_QUAL[0];
  openModal(item.name, '<article class="reader item-dossier"><div class="item-dossier-title">' +
    itemIcon(item) + '<div><strong style="color:' + quality[2] + '">' + esc(item.name) + '</strong>' +
    '<small>' + esc([item.category, quality[1], item.hidden ? "Скрыт от игроков" : ""].filter(Boolean).join(" · ")) + '</small></div></div>' +
    (item.desc ? '<p class="record-body">' + esc(item.desc) + '</p>' : '') +
    (item.value_gp != null ? '<p>Цена за единицу · ' + esc(goldText(item.value_gp)) + '</p>' : '') +
    equipmentDetails(item, item) + '<div class="actions" id="catalogItemActions"></div></article>');
  const give = button("Выдать предмет", () => {
    const recipients = [["", "Банк компании"], ...S.company.members.map((m) => [m.id, memberName(m)])];
    commandForm("Выдать · " + item.name,
      pick("Получатель", "catalogRecipient", recipients, hero) +
      input("Количество", "catalogQty", "number", 1, 'required min="1" step="1"') +
      (item.hidden ? '<p class="muted">Выданный предмет будет виден только мастеру.</p>' : ''),
      "grantCatalogItem", () => ({ item: id, hero: val("catalogRecipient"), qty: num("catalogQty") }), "Добавить в хранилище");
  });
  give.className = "primary";
  $("catalogItemActions").append(give,
    button("Редактировать в каталоге", () => editCatalogRow("items", item)),
    button("Удалить запись", () => openCatalogRemoval({entries:[{table:"items",id}]},() => catalogRecords("items",hero))),
    button("К списку предметов", () => catalogRecords("items", hero)));
}
const workshopEffectLabels = {
  check:"Модификатор проверки",advantage:"Преимущество",disadvantage:"Помеха",loot:"Обычная добыча",
  rare_chance:"Шанс редкой находки",rare_quantity:"Количество редких находок",craft_time:"Время ремесла",
  craft_gold:"Цена изготовления",trade_price:"Цена на рынке",stay_hours:"Часы стоянки",capacity:"Вместимость",
  construction_speed:"Скорость строительства",reputation:"Репутация",unlock_recipe:"Открыть рецепт",
  unlock_activity:"Открыть занятие",unlock_option:"Открыть вариант задания",manual:"За игровым столом",
};
function mountWorkshopEffects(key,initial) {
  const list = $(key);
  const append = (effect) => {
    const row = document.createElement("details");
    const stem = key+"-"+crypto.randomUUID();
    row.className = "workshop-effect";
    row.innerHTML = "<summary>"+esc(effect.description || "Новый эффект")+"</summary>"+
      '<div class="workshop-fields">'+
      pick("Тип",stem+"-kind",Object.entries(workshopEffectLabels),effect.kind || "manual")+
      area("Описание",stem+"-description",effect.description || "")+
      input("Значение",stem+"-value","number",effect.value ?? "",'step="1"')+
      input("Применений",stem+"-uses","number",effect.uses ?? "",'min="1" max="1000" step="1"')+
      input("Группа",stem+"-group","text",effect.group || "")+
      pick("Область",stem+"-scope",[["","По умолчанию"],["hero","Герой"],["company","Компания"]],effect.scope || "")+
      '<div id="'+stem+'-target"></div>'+
      check("Складывается",stem+"-stack",!!effect.stack)+check("Скрыт от игрока",stem+"-hidden",!!effect.hidden)+
      '</div><details><summary>Условия применения</summary><div class="workshop-fields">'+
      effectContextKeys.map((part) => {
        const refs = {region:"regions",location:"nodes",profession:"professions",faction:"factions",equipment:"items"};
        const labels = {region:"Регион",location:"Место",phase:"Фаза",terrain:"Местность",climate:"Климат",profession:"Профессия",
          activity:"Занятие",faction:"Фракция",stat:"Характеристика",skill:"Навык",event:"Событие",equipment:"Снаряжение"};
        const choices = refs[part] ? pairs(records(S,refs[part])) : part === "phase" ? Object.entries(phases) :
          part === "stat" ? Object.entries(stats) : part === "skill" ? Object.keys(skills).map((name) => [name,name]) : null;
        const value = effect.conditions?.[part] || "";
        return choices ? pick(labels[part],stem+"-"+part,[["","Любое"],...choices,
          ...(value && !choices.some(([id]) => id === value) ? [[value,value]] : [])],value) :
          input(labels[part],stem+"-"+part,"text",value);
      }).join("")+'</div></details>';
    list.append(row);
    const target = () => {
      const current = $(stem+"-targetValue")?.value ?? effect.target ?? "";
      const catalog = {unlock_recipe:"recipes",unlock_activity:"professions",unlock_option:"solutions"}[val(stem+"-kind")];
      const choices = catalog ? pairs(records(S,catalog)) : [];
      $(stem+"-target").innerHTML = catalog ? pick("Открывает",stem+"-targetValue",[["","Выберите запись"],...choices,
        ...(current && !choices.some(([id]) => id === current) ? [[current,current]] : [])],current) :
        input("Цель эффекта",stem+"-targetValue","text",current);
    };
    $(stem+"-kind").onchange = target;
    target();
    $(stem+"-description").oninput = (e) => { row.firstElementChild.textContent = e.target.value || "Новый эффект"; };
    const remove = button("Удалить эффект",() => { row.remove(); $(key+"Add").focus(); });
    remove.type = "button";
    remove.className = "ghost";
    row.append(remove);
    row.readEffect = () => {
      const next = {...effect,kind:val(stem+"-kind"),description:val(stem+"-description")};
      for (const part of ["value","uses","group","scope","target"]) {
        const value = $(stem+"-"+(part === "target" ? "targetValue" : part))?.value || "";
        if (value) next[part] = ["value","uses"].includes(part) ? Number(value) : value;
        else delete next[part];
      }
      for (const part of ["stack","hidden"]) {
        if ($(stem+"-"+part).checked) next[part] = true;
        else if (Object.hasOwn(effect,part)) next[part] = false;
      }
      const conditions = Object.fromEntries(effectContextKeys.map((part) => [part,val(stem+"-"+part)]).filter(([,value]) => value));
      if (Object.keys(conditions).length) next.conditions = conditions;
      else delete next.conditions;
      return next;
    };
    return row;
  };
  for (const effect of initial || []) append(effect);
  $(key+"Add").onclick = () => {
    const row = append({kind:"manual",description:""});
    row.open = true;
    row.querySelector("textarea").focus();
  };
  return () => [...list.children].map((row) => row.readEffect());
}
function editCatalogRow(table, old = null, options = {}) {
  if (player || previewReadOnly || actor?.role !== "master") return;
  const path = tables[table][1], recipe = path === "engine.recipes", item = path === "engine.items";
  const existing = !!old && !options.copy;
  const protectedFields = ["rules","original","properties","base_item_id","craft_properties","craft_slots","magic_slots"];
  const columnsList = columns(table).filter(({name}) => name !== "extra" && !(table === "tradeRecipes" && name === "trade_product"))
    .map((field,index) => ({...field,index}))
    .filter(({name}) => !["image","icon","iconId","autoIconId","provenance","source"].includes(name) &&
      !(item && (name === "original" || name === "rules" || old?.original && protectedFields.includes(name))));
  const materials = recipe ? S.engine.items.filter((row) => !row.archived ||
    S.engine.ingredients.some((line) => line.recipe_id === old?.id && line.item_id === row.id)) : [];
  let ingredients = recipe ? S.engine.ingredients.filter((row) => row.recipe_id === (options.parent || old?.id))
    .map((line) => options.copy ? {...line,id:""} : line) : [];
  let picture = null;
  const id = old?.id || crypto.randomUUID();
  const example = sampleRow(table);
  const effectFields = new Map(columnsList.filter(({name}) => ["effects","mechanics"].includes(name))
    .map(({name,index}) => [name,{key:"catalogEffects"+index}]));
  const arrayFields = {equipment:"items",locations:"nodes",factions:"factions",recipes:"recipes",craft_properties:"craftProperties"};
  const structured = {
    experiment:[["skill","Навык",Object.keys(skills)],["stat","Характеристика",Object.keys(stats)],
      ["tool","Инструмент"],["dc","Сложность","number"]],
    conditions:!columnsList.some((field) => field.name === "conditions") ? [] : [...conditionCatalogs.map(([key,table]) => [key,tables[table]?.[0] || "Задание",
      records(S,table).map((row) => [row.id,catalogRowLabel(row)])]),
      ["race","Народ"],["class","Класс"],["level","Минимальный уровень","number"],["rep","Репутация от","number"],
      ["skill","Навык",Object.keys(skills)],["phase","Фаза",Object.entries(phases)]],
  };
  const fieldMarkup = columnsList.map((field) => {
    const key = "catalogEdit" + field.index, name = field.name, schema = describeField(table,field,example || {});
    const label = (fieldPurposes[name] || ({effects:"Ситуативные эффекты",mechanics:"Игровые эффекты"})[name] || name) + (field.optional ? "" : " *");
    const value = name === "id" ? id : old?.[name];
    if (schema.reference)
      return pick(label,key,[["","Выберите запись"],...records(S,schema.reference).map((row) => [row.id,catalogRowLabel(row)])],value ?? "");
    if (item && name === "category")
      return pick(label,key,[...new Set([...ITEM_TYPES,...(S.engine.categories || []),TRADE_CATEGORY,value].filter(Boolean))].map((x) => [x,x]),value || "Прочее");
    if (field.type === "bool" || schema.allowed)
      return pick(label,key,[["","Не задано"],...(schema.allowed || ["true","false"]).map((x) => [x,x])],value == null ? "" : String(value));
    if (field.type === "json") {
      const editor = effectFields.get(name);
      if (editor) return '<details class="workshop-effects"><summary>'+esc(label)+'</summary>'+
        '<div id="'+editor.key+'"></div><button type="button" class="ghost" id="'+editor.key+'Add">Добавить эффект</button></details>';
      if (arrayFields[name])
        return '<label class="field">' + esc(label) + '<select id="'+key+'" multiple size="4">' +
          records(S,arrayFields[name]).map((row) => '<option value="'+esc(row.id)+'"'+
            (value?.includes?.(row.id) ? ' selected' : '')+'>'+esc(catalogRowLabel(row))+'</option>').join("") + '</select></label>';
      if (structured[name])
        return '<details><summary>'+esc(label)+'</summary>' + structured[name].map(([part,title,choices]) => {
          const id = key + "-" + part;
          if (Array.isArray(choices)) return pick(title,id,[["","Не задано"],...choices.map((v) => typeof v === "string" ? [v,v] : v)],value?.[part] ?? "");
          return input(title,id,choices || "text",value?.[part] ?? "");
        }).join("") + '</details>';
      if (name === "tools") return area(label+" (по одному в строке)",key,Array.isArray(value) ? value.join("\n") : "");
      return '<details><summary>'+esc(label)+'</summary>' + area(label+" (JSON)",key,
        value == null ? "" : typeof value === "string" ? value : JSON.stringify(value)) + '</details>';
    }
    if (["pos","int","signed","num","ratio"].includes(field.type))
      return input(label,key,"number",value ?? "",field.type === "num" || field.type === "ratio" ? 'step="any"' : 'step="1"');
    if (["desc","description","body","summary","special"].includes(name)) return area(label,key,value ?? "");
    return input(label,key,"text",value ?? "",name === "id" && existing ? "readonly" : "");
  }).join("");
  const icon = item || recipe || table === "professions";
  const iconMarkup = (record) => item ? itemIcon(record) : recipe ? recipeIcon(record) : professionIcon(record);
  form(existing ? "Редактирование записи" : "Новая запись",
    (icon ? '<button type="button" id="catalogPicture" class="catalog-picture" aria-label="Выбрать иконку">' +
      iconMarkup(old || {}) + '</button>' : "") +
    (old?.original ? '<p class="muted">Книжная запись · характеристики доступны в авторской копии.</p>' : "") +
    '<div class="workshop-fields">' + fieldMarkup + '</div>' +
    (recipe ? '<h4>Ингредиенты</h4><div id="catalogIngredientRows"></div><div id="catalogIngredientTools" class="actions"></div>' : ""),
    async () => {
      const next = existing ? {} : {...old};
      if (!existing && columns(table).some((column) => column.name === "source" && column.type === "json"))
        next.source ??= {origin:"house"};
      for (const field of columnsList) {
        const effects = effectFields.get(field.name);
        if (effects) {
          const value = effects.read();
          if (value.length || old?.[field.name] != null) next[field.name] = value;
          continue;
        }
        const el = $("catalogEdit"+field.index);
        if (structured[field.name]) {
          const data = {...old?.[field.name]};
          for (const [part,,type] of structured[field.name]) {
            const value = val("catalogEdit"+field.index+"-"+part);
            if (value === "") delete data[part];
            else data[part] = type === "number" ? Number(value) : value;
          }
          next[field.name] = Object.keys(data).length ? data : null;
          continue;
        }
        const value = el.multiple ? [...el.selectedOptions].map((entry) => entry.value) :
          field.name === "tools" ? el.value.split("\n").map((line) => line.trim()).filter(Boolean) : el.value;
        next[field.name] = field.optional && value === "" ? null : value;
      }
      if (picture) Object.assign(next,{iconId:picture.iconId || null,image:picture.image || null});
      if (recipe) ingredients = readIngredients();
      if (options.state) Object.assign(options.state,{id:next.id,table});
      await execute("catalogEdit",{table,rows:[next],mode:existing ? "update" : "new",...(recipe ? {ingredients} : {})});
      if (options.state) options.state.copy = null;
      toast("Запись сохранена","success");
    },"Сохранить запись",options.host);
  for (const [name,field] of effectFields) field.read = mountWorkshopEffects(field.key,old?.[name]);
  if (icon) $("catalogPicture").onclick = () => openIconPicker({
    category:item ? itemIconCategory(old) : recipe ? "resources" : "professions",
    current:picture || old || {}, onSave:(choice) => {
      picture = choice;
      $("catalogPicture").innerHTML = iconMarkup({...old,...choice,icon:undefined});
    },
  });
  if (existing && !options.host) {
    const remove = button("Удалить запись",() => openCatalogRemoval({entries:[{table,id}]},() => catalogRecords(table)));
    remove.type = "button";
    remove.className = "danger";
    $("engineForm").append(remove);
  }
  if (!recipe) return;
  function readIngredients() {
    return ingredients.map((line,i) => ({id:line.id || undefined,item_id:val("tradeIngredient"+i),quantity:num("tradeAmount"+i)}));
  }
  function drawIngredients() {
    const panel = $("catalogIngredientRows");
    panel.replaceChildren();
    ingredients.forEach((line,i) => {
      const row = document.createElement("div");
      row.className = "row trade-editor-row";
      row.innerHTML = pick("Материал","tradeIngredient"+i,pairs(materials),line.item_id) +
        input("Количество","tradeAmount"+i,"number",line.quantity,'required min="1" step="1"');
      const remove = button("Убрать",() => { ingredients = readIngredients().filter((_,j) => i !== j); drawIngredients(); });
      remove.type = "button";
      row.append(remove);
      panel.append(row);
    });
  }
  const add = button("Добавить ингредиент",() => {
    ingredients = [...readIngredients(),{item_id:materials[0]?.id,quantity:1}];
    drawIngredients();
  });
  add.type = "button";
  add.disabled = !materials.length;
  $("catalogIngredientTools").append(add);
  drawIngredients();
}

function contentWorkshop(host = null) {
  if (player) return;
  const registry = S.engine.contentPackages || [];
  const page = '<section class="engine-form"><div class="actions" id="packageTools"></div>' +
    '<div id="installedContent"></div><details><summary>Примеры и стартовые пакеты</summary><div id="packageExamples" class="actions"></div></details>' + input("Файл пакета JSON", "packageFile", "file", "", 'accept=".json,application/json"') +
    area("JSON пакета", "packageRaw") + check("Заменить склад, спрос и бюджет рынка значениями из пакета", "resetPackageMarket", false) +
    '<div class="actions" id="packagePreview"></div><pre id="packageReport" role="status"></pre>' +
    check("Заменить конфликтующие ручные правки","overwritePackageManual",false) +
    '<div class="actions" id="packageConfirm"></div></section>';
  if (host) host.innerHTML = page;
  else openModal("Пакеты контента",page);
  $("packageTools").append(
    button("Скачать спецификацию для генерации контента", downloadContentSpecification),
    button("Скачать резерв перед удалением",downloadCatalogBackup),
    button("Шаблон пакета", () => downloadText("atlas-content-template.json", JSON.stringify(blankContentPackage(), null, 2))),
    button("Собрать пакет из справочников", buildContentPack),
    button("Скачать резерв перед последним импортом пакета", async () => {
      if (sharedGame) return sharedGame.downloadPackageBackup();
      const backup = await dbGet("pre-content-import");
      if (!backup) return toast("Резерв появится после первого импорта пакета");
      downloadText("atlas-before-package.json", JSON.stringify(backup, null, 2));
    }),
  );
  $("packageExamples").append(
    button("Учебный пакет торговли", () => {
      $("packageRaw").value = JSON.stringify(contentExamples.tradeLoop, null, 2); clearPreview();
    }),
    button("Книжная экипировка", () => {
      $("packageRaw").value = JSON.stringify(contentExamples.bookEquipment, null, 2); clearPreview();
    }),
  );
  if (progressionEnabled(S)) $("packageExamples").append(button("Пихтовая ложбина · развитие компании",() => {
    $("packageRaw").value = JSON.stringify(contentExamples.companyProgression,null,2); clearPreview();
  }));
  const installed = $("installedContent");
  installed.innerHTML = '<h3>Установленные пакеты</h3>' + (registry.length ? '' : '<p class="muted">Пакеты пока не установлены.</p>');
  for (const pack of registry) {
    const row = document.createElement("section");
    row.className = "kit-panel";
    row.innerHTML = '<strong>' + esc(pack.name) + '</strong><p class="muted">' +
      esc(pack.id + " · " + pack.version + " · записей: " + pack.records.length +
        (pack.archived ? " · архив" : "")) + '</p><div class="actions"></div>';
    const buttons = row.lastElementChild;
    buttons.append(button("Экспорт пакета", () => downloadText(pack.id + ".json", JSON.stringify(exportContentPack(S, pack.id), null, 2))));
    const remove = button("Удалить пакет и записи", () => openCatalogRemoval({packageId:pack.id},host ? () => {closeModal();render();} : contentWorkshop));
    remove.className = "danger";
    buttons.append(button("Удалить только регистрацию", () => openCatalogRemoval({
      packageId:pack.id,registrationOnly:true,
    },host ? () => {closeModal();render();} : contentWorkshop)),remove);
    if (!pack.archived) buttons.append(button("Архивировать пакет", async () => {
      if (!confirm("Архивировать пакет? Записи и история кампании сохранятся.")) return;
      await execute("contentArchive", { id: pack.id });
      if (!host) contentWorkshop();
    }));
    installed.append(row);
  }
  function clearPreview() {
    $("packageReport").textContent = "";
    $("packageConfirm").replaceChildren();
  }
  $("packageRaw").oninput = $("resetPackageMarket").onchange = $("overwritePackageManual").onchange = clearPreview;
  $("packageFile").onchange = async (event) => {
    const file = event.target.files[0], field = $("packageRaw");
    if (file) {
      const text = await file.text();
      if (!field.isConnected) return;
      field.value = text;
      clearPreview();
    }
  };
  $("packagePreview").append(button("Проверить пакет", () => {
    clearPreview();
    try {
      const pack = JSON.parse(val("packageRaw")), resetMarket = $("resetPackageMarket").checked;
      const overwriteManual = $("overwritePackageManual").checked;
      const plan = contentPlan(S, pack, {resetMarket,overwriteManual});
      const c = plan.count;
      const update = (S.engine.contentPackages || []).some((entry) => entry.id === pack.id);
      $("packageReport").textContent = pack.name + " · " + pack.version + "\n" +
        "Создание: " + c.created + " · обновление: " + c.updated + " · ошибки: " + c.errors + "\n" +
        listImportChanges(plan.changes) + "\n" + [...plan.issues,...plan.manualConflicts].join("\n");
      if (c.errors) return;
      const token = crypto.randomUUID();
      $("packageConfirm").append(button(update ? "Подтвердить обновление пакета" : "Установить пакет", async () => {
        await execute("contentImport", {pack,resetMarket,overwriteManual}, token);
        if (!host) contentWorkshop();
        toast("Пакет сохранён · " + pack.name);
      }), button("Отменить", clearPreview));
    } catch (error) {
      $("packageReport").textContent = error.message;
    }
  }));
}
function buildContentPack() {
  const options = Object.keys(tables).filter((table) => records(S, table).length);
  form("Создать пакет из справочников",
    input("ID пакета", "cpId", "text", "", "required") +
    input("Версия X.Y.Z", "cpVersion", "text", "1.0.0", "required") +
    input("Название", "cpName", "text", "", "required") +
    input("Автор", "cpAuthor", "text", actor.name, "required") +
    area("Описание", "cpDescription", "") +
    area("Источники · JSON", "cpSources", JSON.stringify([{ origin: "house" }])) +
    area("Зависимости · JSON", "cpDependencies", "[]") +
    options.map((table, i) => check(tables[table][0], "cpTable" + i, false)).join(""),
    () => {
      const data = {}, included = new Set();
      for (const [i, table] of options.entries()) {
        if (!$("cpTable" + i).checked) continue;
        data[table] = records(S, table).filter((row) => {
          const key = catalogIdentity(table, row.id);
          if (included.has(key)) return false;
          included.add(key);
          return true;
        }).map((row) => contentDefinition(table, row));
      }
      requireThat(included.size, "Выберите справочники");
      const pack = { ...blankContentPackage(), id: val("cpId"), version: val("cpVersion"), name: val("cpName"),
        author: val("cpAuthor"), description: val("cpDescription"), sources: JSON.parse(val("cpSources")),
        dependencies: JSON.parse(val("cpDependencies")), tables: data };
      contentMetadata(pack);
      downloadText(pack.id + ".json", JSON.stringify(pack, null, 2));
    }, "Скачать пакет");
}
