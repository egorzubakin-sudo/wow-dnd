let factionPanel = "overview",
  factionRegion = "",
  storageView = "grid",
  storageQuality = "";
function factionTowns(f) {
  return S.nodes.filter((n) => n.faction === f.id && visibleNode(n));
}
function factionQuests(f) {
  return S.contracts.filter(
    (q) => q.faction === f.id && uxFind("contract", q.id),
  );
}
function factionEmblem(f) {
  return sectionArt(f.emblem, "emblem", f.icon || "⚑", "", iconPath(f.iconId));
}
function factionMenu(f) {
  if (player) return "";
  const id = jsid(f.id);
  return visualMenu(
    "Действия с фракцией",
    visualAction("Изменить", "editFaction(" + id + ")") +
      visualAction("Обложка и эмблема", "editFactionArt(" + id + ")") +
      visualAction("Эмблема из библиотеки", "pickRecordIcon(faction(" + id + "),'factions',null,'emblem')") +
      visualAction("Изменить репутацию", "changeRep(" + id + ")") +
      visualAction("Удалить", "deleteFaction(" + id + ")", "danger"),
  );
}
function editFactionArt(id) {
  const f = faction(id);
  if (!f || player) return;
  editVisualImages(
    f.name,
    [
      { key: "factionCover", label: "Широкая обложка", image: f.cover },
      { key: "factionEmblem", label: "Квадратная эмблема", image: f.emblem },
    ],
    (images) =>
      Object.assign(f, {
        cover: images.factionCover,
        emblem: images.factionEmblem,
      }),
  );
}
function factionOverviewCard(f) {
  const leader = factionLeaderLabel(f),
    quests = factionQuests(f).filter((q) => q.status === "available");
  return (
    '<article class="visual-card faction-wow faction-overview">' +
    '<button class="visual-open" onclick="focusFaction(' +
    jsid(f.id) +
    ')">' +
    sectionArt(f.cover, "cover", "⚑", "", kitArtUrl(f.repPoints < -3000 ? "ruins" : f.region === "kalimdor" ? "forest" : "city")) +
    '<span class="faction-card-title">' +
    factionEmblem(f) +
    "<span><strong>" +
    esc(f.name) +
    "</strong>" +
    (leader ? "<small>" + esc(leader) + "</small>" : "") +
    "</span></span></button>" +
    '<div class="faction-card-copy">' +
    repBar(f) +
    (f.desc ? "<p>" + esc(excerpt(f.desc, 120)) + "</p>" : "") +
    "<small>" +
    factionPeople(f).length +
    " предст. · " +
    factionTowns(f).length +
    " мест · " +
    quests.length +
    " заданий</small></div>" +
    '<div class="visual-card-menu">' +
    factionMenu(f) +
    "</div></article>"
  );
}
renderFactions = function () {
  const groups = [...REGIONS, ["hostile", "Враждебные фракции"]];
  const factions = S.factions.filter(visibleFaction);
  const controls =
    visualAction("Дипломатия", "switchTab(\'diplomacy\')") +
    (!player ? visualAction("Новая фракция", "editFaction()", "primary") : "");
  $("main").innerHTML =
    '<div class="screen visual-screen">' +
    sectionHeader(
      "Фракции",
      "Союзы, соперники и репутация компании.",
      controls,
    ) +
    '<div class="kit-tabs" aria-label="Регионы фракций">' +
    [["", "Все регионы"], ...groups].map(([key, label]) =>
      '<button class="kit-tab" aria-pressed="' + (factionRegion === key) +
      '" onclick="factionRegion=' + jsid(key) + ';renderFactions()">' + esc(label) + '</button>'
    ).join("") + '</div>' +
    groups
      .filter(([key]) => !factionRegion || factionRegion === key)
      .map(([key, label]) => {
        const rows = factions.filter((f) =>
          key === "hostile"
            ? f.repPoints < -3000
            : f.repPoints >= -3000 && f.region === key,
        );
        return rows.length
          ? '<section class="faction-region"><h3>' +
              esc(label) +
              '</h3><div class="faction-gallery">' +
              rows.map(factionOverviewCard).join("") +
              "</div></section>"
          : "";
      })
      .join("") +
    (factions.some((f) => !factionRegion || (f.repPoints < -3000 ? factionRegion === "hostile" : f.region === factionRegion))
      ? ""
      : emptyScene(factionRegion ? "В этом регионе пока нет известных фракций." : "Компания ещё не знает местных фракций.")) +
    '<details class="visual-guide"><summary>Уровни репутации</summary>' +
    reputationGuide() +
    "</details></div>";
};
function reputationGuide() {
  return REP_LEVELS.slice()
    .reverse()
    .map(
      (l) =>
        '<div class="rep-guide"><b style="color:' +
        l.color +
        '">' +
        esc(l.name) +
        "</b><span>" +
        esc(l.min.toLocaleString("ru-RU")) +
        " очков</span><span>" +
        esc(l.desc) +
        (l.discount ? " · ориентир скидки " + l.discount + "%" : "") +
        "</span></div>",
    )
    .join("");
}
focusFaction = function (id) {
  factionPanel = "overview";
  openFactionPanel(id);
};
function openFactionPanel(id, selected = factionPanel) {
  const f = faction(id);
  if (!f || !visibleFaction(f)) return;
  const panels = [
    ["overview", "Обзор"],
    ["people", "Представители"],
    ["places", "Территории"],
    ["diplomacy", "Дипломатия"],
    ["quests", "Задания"],
    ["reputation", "Репутация и привилегии"],
  ].filter(([id]) => panelVisible("factions."+id) && panelVisible(({people:"people",places:"map",quests:"contracts",diplomacy:"diplomacy"})[id] || "home"));
  if (!panels.some(([id]) => id === selected)) selected = "overview";
  factionPanel = selected;
  const region = REGIONS.find(([key]) => key === f.region)?.[1];
  openModal(
    f.name,
    '<div class="faction-dossier">' +
      sectionArt(f.cover, "cover", "⚑") +
      '<div class="faction-card-title">' +
      factionEmblem(f) +
      "<div><strong>" +
      esc(f.name) +
      "</strong><small>" +
      esc([factionLeaderLabel(f), region].filter(Boolean).join(" · ")) +
      "</small></div>" +
      factionMenu(f) +
      "</div>" +
      '<div class="actions game-tabs">' +
      panels
        .map(
          ([key, label]) =>
            '<button aria-pressed="' +
            (key === selected) +
            '" onclick="openFactionPanel(' +
            jsid(id) +
            "," +
            jsid(key) +
            ')">' +
            label +
            "</button>",
        )
        .join("") +
      "</div>" +
      '<div id="factionPanel" class="reader"></div></div>',
  );
  const list = (rows, empty) =>
    rows.length
      ? '<div class="faction-links">' + rows.join("") + "</div>"
      : emptyScene(empty);
  const tabs = {
    overview: () =>
      repBar(f) +
      (f.desc ? '<p class="record-body">' + esc(f.desc) + "</p>" : "") +
      '<div class="actions">' +
      uxFavButton("faction", id) +
      (!player ? kitLink("Выдать грамоту", "charterDialog(" + jsid(id) + ")", "contracts", "primary") : "") +
      (f.charter ? visualAction("Читать грамоты", "viewCharter(" + jsid(id) + ")") : "") +
      "</div>" +
      (!player && f.notes
        ? '<p class="notice record-body">' + esc(f.notes) + "</p>"
        : ""),
    people: () =>
      list(
        factionPeople(f).map(
          (x) =>
            '<button class="aff-person" onclick="openAffPerson(' +
            jsid(x.kind) +
            "," +
            jsid(x.record.id) +
            ')">' +
            sectionArt(x.record.image, "emblem", "♟") +
            "<span>" +
            esc(x.name) +
            "<small>" +
            esc(rankLabel(x.record)) +
            "</small></span></button>",
        ),
        "Представители пока неизвестны.",
      ),
    places: () =>
      list(
        factionTowns(f).map((x) => uxBtn("node", x.id, x.name)),
        "Известные территории пока не отмечены на карте.",
      ),
    diplomacy: () =>
      list(
        S.diplomacy
          .filter((r) => (r.a === id || r.b === id) && visibleDiplomacy(r))
          .map((r) => {
            const other = faction(r.a === id ? r.b : r.a);
            return uxBtn("diplomacy", r.id, other.name + " · " + dipInfo(r)[1]);
          }),
        "Дипломатические отношения пока не записаны.",
      ),
    quests: () =>
      list(
        factionQuests(f).map((q) => uxBtn("contract", q.id, q.title)),
        "Связанные задания пока неизвестны.",
      ),
    reputation: () =>
      repBar(f) +
      "<p>" +
      esc(reputation(f).desc) +
      "</p>" +
      (f.charter
        ? '<h3>Привилегии и грамоты</h3><p class="record-body">' +
          esc(f.charter) +
          "</p>"
        : emptyScene("Верительных грамот пока нет.")) +
      '<details class="visual-guide"><summary>Уровни репутации</summary>' +
      reputationGuide() +
      "</details>",
  };
  $("factionPanel").innerHTML = tabs[selected]();
  uxLinkify($("factionPanel"));
}
const inventorySelection = new Map();
let personalInventoryList = false;
function inventoryInspectorMarkup() {
  return '<aside class="inventory-inspector" id="inventoryInspector" aria-label="Выбранный предмет" tabindex="-1"></aside>';
}
function renderInventoryInspector() {
  hideInventoryTip();
  const panel = $("inventoryInspector");
  if (!panel) return;
  const slots = [...$("main").querySelectorAll("[data-inventory-id]")];
  const saved = inventorySelection.get(tab);
  const first = slots.find((slot) => slot.closest(".inventory-browser,.kit-bank-main,.kit-recipe-sidebar")) || slots[0];
  const id = slots.some((slot) => slot.dataset.inventoryId === saved) ? saved : first?.dataset.inventoryId;
  const row = S.company.inventory.find((x) => x.id === id && canSeeStack(x));
  for (const slot of slots) slot.setAttribute("aria-pressed",String(slot.dataset.inventoryId === row?.id));
  const html = row ? '<button class="inventory-back" onclick="returnToInventorySlot()">К ячейкам</button>'+itemDossier(row) : emptyScene("Выберите предмет, чтобы посмотреть его свойства.");
  if (panel.dataset.rendered !== html) {
    panel.innerHTML = html;
    panel.dataset.rendered = html;
  }
}
function returnToInventorySlot() {
  const slot = document.querySelector('#main [data-inventory-id][aria-pressed=true]');
  if (!slot) return;
  slot.focus({preventScroll:true});
  slot.scrollIntoView({block:"center"});
}
// Delegate to the shared slot markup so partial inventory updates keep working.
function inventoryTarget(event) {
  const slot = event.target.closest?.("[data-inventory-id]");
  if (!slot) return;
  const row = S.company.inventory.find(x => x.id===slot.dataset.inventoryId && canSeeStack(x));
  if (row) return {slot,row};
}
function hideInventoryTip() {
  $("inventoryTip")?.remove();
}
function showInventoryTip(event) {
  const hit = inventoryTarget(event);
  if (!hit || event.pointerType==="touch" || hit.slot.contains(event.relatedTarget)) return;
  const {slot,row} = hit;
  if (event.type==="focusin" && !slot.matches(":focus-visible")) return;
  hideInventoryTip();
  const catalog = inventoryDefinition(S,row);
  const quality = ITEM_QUAL.find(q => q[0]===(row.quality || catalog.quality)) || ITEM_QUAL[0];
  const tip = document.createElement("aside");
  tip.id = "inventoryTip";
  tip.setAttribute("role","tooltip");
  tip.style.setProperty("--quality",quality[2]);
  const price = row.value_gp ?? catalog.value_gp;
  tip.innerHTML = '<header><span class="kit-iconbox">'+libraryIconImage(stackIconSrc(row,catalog),row)+'</span><div><strong>'+esc(row.name)+
    '</strong><small>'+esc([quality[1],row.category || catalog.category,"×"+row.qty].filter(Boolean).join(" · "))+
    '</small></div></header>'+itemSpecs(row,catalog)+gearComparison(row)+
    (price != null ? '<footer>'+esc(goldText(price))+' за ед.</footer>' : "");
  document.body.append(tip);
  tip.anchorSlot = slot;
  positionInventoryTip();
}
function positionInventoryTip() {
  const tip = $("inventoryTip");
  if (!tip) return;
  const slot = tip.anchorSlot;
  if (!slot.isConnected || !slot.matches(":hover,:focus-visible")) return hideInventoryTip();
  const rect = slot.getBoundingClientRect(), gap = 10;
  if (rect.bottom<0 || rect.top>innerHeight) return hideInventoryTip();
  const right = rect.right+gap, left = rect.left-tip.offsetWidth-gap;
  tip.style.left = Math.max(gap,right+tip.offsetWidth+gap<=innerWidth ? right : left)+"px";
  tip.style.top = Math.max(gap,Math.min(rect.top,innerHeight-tip.offsetHeight-gap))+"px";
}
function inventoryContext(event) {
  const hit = inventoryTarget(event);
  if (!hit) return;
  event.preventDefault();
  hideInventoryTip();
  hit.slot.focus({preventScroll:true});
  openModal("Действия с предметом",'<div class="inventory-context">'+itemDossier(hit.row,true)+'</div>');
}
document.addEventListener("pointerover",showInventoryTip);
document.addEventListener("focusin",showInventoryTip);
document.addEventListener("pointerout",e => {
  const slot = e.target.closest?.("[data-inventory-id]");
  if (slot && !slot.contains(e.relatedTarget)) hideInventoryTip();
});
document.addEventListener("focusout",hideInventoryTip);
document.addEventListener("pointerdown",hideInventoryTip,true);
document.addEventListener("scroll",positionInventoryTip,true);
document.addEventListener("contextmenu",inventoryContext);
document.addEventListener("keydown",e => {
  if (e.key==="Escape") hideInventoryTip();
  if (e.key==="ContextMenu" || (e.shiftKey && e.key==="F10")) inventoryContext(e);
});
onRender.push(hideInventoryTip);

function slotButton(x) {
  const quality = ITEM_QUAL.find((q) => q[0] === x.quality) || ITEM_QUAL[0];
  const catalog = S.engine.items.find((row) => row.id === x.item_id);
  const image = stackIconSrc(x,catalog);
  const desc = x.desc || x.description || catalog?.desc || catalog?.description, price = x.value_gp ?? catalog?.value_gp;
  return (
    '<button class="item-slot inventory-slot" data-row-key="' + esc(x.id) + '" data-inventory-id="' + esc(x.id) + '" style="--quality:' +
    quality[2] +
    '" onclick="openItem(' +
    jsid(x.id) +
    ')" aria-label="' +
    esc(x.name + " × " + x.qty) +
    '" aria-description="' +
    esc(
      x.name +
        " · " +
        quality[1] +
        " · " + x.qty + " шт." +
        (price != null ? " · " + goldText(price) + " за ед." : "") +
        (desc ? " · " + excerpt(desc, 100) : ""),
    ) +
    '">' +
    (image
      ? '<img src="' + esc(image) + '" alt="">'
      : '<span aria-hidden="true">' + esc(x.icon || "◆") + "</span>") +
    '<span class="inventory-row-name" aria-hidden="true">' + esc(x.name) + '</span><b aria-hidden="true">' +
    esc(x.qty) +
    "</b></button>"
  );
}
function slotGrid(rows) {
  return (
    '<div class="inventory-slots">' + rows.map(slotButton).join("") + "</div>"
  );
}
const inventoryPageSize = 36;
let bankSlotPage = 0;
const personalSlotPages = new Map();
function inventoryCellPage(rows, owner, requestedPage, setPage) {
  const {used,limit} = inventoryTotals(S,owner);
  const total = Math.max(used,limit);
  const pages = Math.max(1,Math.ceil(total/inventoryPageSize));
  const page = Math.max(0,Math.min(requestedPage,pages-1));
  const begin = page*inventoryPageSize, end = Math.min(total,begin+inventoryPageSize);
  let position = 0, cells = "";
  for (const row of rows) {
    const size = inventorySlots(S,row);
    for (let cell = Math.max(position,begin); cell < Math.min(position+size,end); cell++) {
      if (cell === position) cells += slotButton(row);
      else cells += '<button class="inventory-continuation" data-row-key="part:'+esc(row.id)+':'+(cell-position)+
        '" data-inventory-id="'+esc(row.id)+'" aria-label="'+esc(row.name+" · ещё одна занятая ячейка")+
        '" onclick="openItem('+jsid(row.id)+')">'+itemIcon(inventoryDefinition(S,row))+'<span aria-hidden="true">↳</span></button>';
    }
    position += size;
    if (position >= end) break;
  }
  for (let cell = Math.max(begin,position); cell < end; cell++) {
    cells += '<span class="inventory-cell-empty" data-row-key="cell:'+cell+'" aria-hidden="true">'+
      (cell < used ? '·' : '')+'</span>';
  }
  return '<div class="inventory-slots inventory-cells">'+cells+'</div>'+
    (pages > 1 ? '<nav class="inventory-pager actions" aria-label="Страницы ячеек">'+
      '<button class="ghost" aria-label="Предыдущая страница" '+(page === 0 ? 'disabled' : '')+
      ' onclick="'+setPage+'('+(page-1)+')">‹</button><span>Ячейки '+(begin+1)+'–'+end+' / '+total+'</span>'+
      '<button class="ghost" aria-label="Следующая страница" '+(page === pages-1 ? 'disabled' : '')+
      ' onclick="'+setPage+'('+(page+1)+')">›</button></nav>' : "");
}
function setBankSlotPage(page) {
  bankSlotPage = page;
  render();
  const buttons = [...document.querySelectorAll('.inventory-pager button')];
  (buttons.find((el) => !el.disabled) || buttons[0])?.focus({preventScroll:true});
}
function changeBankOwner(owner) {
  bankOwner = owner;
  bankSlotPage = 0;
  render();
}
function storageGroups(rows) {
  const company = rows.filter((x) => !x.owner);
  const personal = rows.filter((x) => x.owner);
  const showCells = progressionEnabled(S) && storageView === "grid" && !bankQuery && !bankFilter && !storageQuality && !bankFunctionalGroup;
  if (showCells && (!bankOwner || bankOwner.startsWith("member:")))
    return inventoryCellPage(rows,bankOwner,bankSlotPage,"setBankSlotPage");
  if (showCells && bankOwner === "all")
    return '<section class="storage-chest"><h3>Ячейки компании</h3>'+inventoryCellPage(company,"",bankSlotPage,"setBankSlotPage")+'</section>'+
      (personal.length ? '<section class="storage-chest"><h3>Личное и фракционное имущество</h3>'+slotGrid(personal)+'</section>' : "");
  if (!rows.length)
    return emptyScene(
      bankQuery || bankFilter || storageQuality
        ? "По этим фильтрам нет предметов."
        : "В хранилище пока нет добычи и припасов.",
    );
  if (storageView === "table" && !player)
    return (
      '<div class="storage-table"><table><thead><tr><th>Предмет</th><th>Владелец</th><th>Категория</th><th>Количество</th></tr></thead><tbody>' +
      rows
        .map(
          (x) =>
            "<tr><td>" +
            slotButton(x) +
            "</td><td>" +
            esc(ownerLabel(x.owner)) +
            "</td><td>" +
            esc(x.category) +
            "</td><td>" +
            esc(x.qty) +
            "</td></tr>",
        )
        .join("") +
      "</tbody></table></div>"
    );
  return [
    [company, "Общий банк"],
    [personal, "Личное и фракционное имущество"],
  ]
    .filter(([items]) => items.length)
    .map(
      ([items, label]) =>
        '<section class="storage-chest"><h3>' +
        label +
        "</h3>" +
        slotGrid(items) +
        "</section>",
    )
    .join("");
}
let bankFunctionalGroup = "", bankInventorySort = "";
function setBankInventoryGroup(group) {
  bankFunctionalGroup = group;
  bankSlotPage = 0;
  render();
  $("main").querySelector('.inventory-groups button[aria-pressed="true"]')?.focus({preventScroll:true});
}
renderBank = function () {
  const hero = chosen(), personalOwner = hero ? "member:" + hero : null;
  const catalogHero = personalOwner && bankOwner === personalOwner ? hero : "";
  const visible = S.company.inventory.filter((x) => canSeeStack(x) && (!player || !x.owner));
  const rows = visible.filter(
    (x) =>
      inventoryAvailable(x) && (!bankFunctionalGroup || inventoryGroup(inventoryDefinition(S,x)) === bankFunctionalGroup) && (!bankFilter || x.category === bankFilter) &&
      (bankOwner === "all" || (x.owner || "") === bankOwner) &&
      (!storageQuality || x.quality === storageQuality) &&
      (!bankQuery ||
        [x.name, x.desc, x.category, ownerLabel(x.owner)].some((v) =>
          String(v || "")
            .toLowerCase()
            .includes(bankQuery.toLowerCase()),
        )),
  );
  if (bankInventorySort) rows.sort((a,b) => bankInventorySort === "qty" ? b.qty-a.qty : a.name.localeCompare(b.name,"ru"));
  const categories = [
    ...new Set([...ITEM_TYPES, ...(S.engine?.categories || [])]),
  ];
  const controls = !player
    ? visualMenu(
        "Управление хранилищем",
        visualAction("Создать отдельный предмет", "editItem()") +
          visualAction("Зачислить или списать золото", "treasury()") +
          visualAction("Установить остаток", "setGold()") + visualAction("Категория предметов", "customCategoryForm()"),
      )
    : "";
  $("main").innerHTML =
    '<div class="screen visual-screen">' +
    sectionHeader(
      "Общий банк",
      "Добыча, припасы и имущество компании.",
      kitHeroSelect(hero) + itemCatalogLink(catalogHero) + controls,
    ) +
    (!player ? '<div class="kit-tabs" aria-label="Доступное имущество">' +
    [[personalOwner, "Сумки героя", "bank"], ["", "Банк компании", "bank"], ["all", "Все владельцы", "company"]]
      .filter(([owner]) => owner !== null)
      .map(([owner, label, icon]) => '<button class="kit-tab" aria-pressed="' + (bankOwner === owner) +
        '" onclick="changeBankOwner(' + jsid(owner) + ')">' + uiIcon(icon) + esc(label) + '</button>')
      .join("") + '</div>' : "") +
    '<div class="kit-bank-layout inventory-workspace bank-workspace"><aside class="inventory-sidebar" aria-label="Обоз и вместимость">' +
    (progressionEnabled(S) ? inventoryCapacitySummary(bankOwner === "all" ? "" : bankOwner) +
      inventoryAttachments(bankOwner === "all" ? "" : bankOwner) : "") +
    kitLink("Личные сумки", "switchTab('bags')", "bank") +
    '</aside><div class="kit-bank-main">' +
    '<div class="treasury-strip">' + uiIcon("bank") + '<div><small>' +
    esc(personalOwner && bankOwner === personalOwner ? ownerLabel(personalOwner) : "Казна компании") + '</small><strong>' +
    esc((personalOwner && bankOwner === personalOwner ? profile(S, hero).wallet : S.company.gold).toLocaleString("ru-RU")) +
    ' зм</strong></div>' +
    (hero && owned(actor, hero) && sharedAccess(S, actor, hero) ? visualAction("Получить из банка", "bankWithdrawal()") : "") +
    '</div>' + (progressionEnabled(S) ? inventoryGroupTabs(bankFunctionalGroup,"setBankInventoryGroup") : "") +
    '<div class="visual-filters inventory-toolbar"><input id="bankSearch" type="search" aria-label="Поиск предметов" placeholder="Поиск предметов" value="' +
    esc(bankQuery) +
    '">' +
    pick(
      "Категория",
      "bankCategory",
      [["", "Все категории"], ...categories.map((c) => [c, c])],
      bankFilter,
    ) +
    (progressionEnabled(S) ?
      pick("Сортировка","bankInventorySort",[["","Порядок хранилища"],["name","По названию"],["qty","По количеству"]],bankInventorySort) : "") +
    (!player ? pick(
      "Владелец",
      "bankOwnerPicker",
      [
        ["all", "Все владельцы"],
        ...ownerOptions(bankOwner).filter(
          ([id]) => !id || id === personalOwner || !player || visible.some((x) => x.owner === id),
        ),
      ],
      bankOwner,
    ) : "") +
    pick(
      "Редкость",
      "bankQuality",
      [["", "Любая редкость"], ...ITEM_QUAL.map((q) => q.slice(0, 2))],
      storageQuality,
    ) +
    (!player
      ? '<div class="visual-switch">' +
        visualAction(
          storageView === "grid" ? "Таблица" : "Ячейки",
          "toggleStorageView()",
        ) +
        "</div>"
      : "") +
    "</div>" +
    (progressionEnabled(S) && bankOwner === "" && hero && owned(actor,hero) && sharedAccess(S,actor,hero) ?
      visualAction("Забрать выбранные ресурсы","inventoryBatchDialog("+jsid(hero)+",true)") : "") + storageGroups(rows) +
    '</div>' + inventoryInspectorMarkup() + '</div></div>';
  renderInventoryInspector();
  if ($("gameHero")) $("gameHero").onchange = () => {
    const personal = personalOwner && bankOwner === personalOwner;
    activeHero = val("gameHero");
    if (personal) bankOwner = "member:" + activeHero;
    render();
  };
  $("bankSearch").oninput = (e) => {
    const end = e.target.selectionStart;
    bankQuery = e.target.value;
    render();
    $("bankSearch").focus({ preventScroll: true });
    $("bankSearch").setSelectionRange(end, end);
  };
  $("bankCategory").onchange = () => {
    bankFilter = val("bankCategory");
    render();
  };
  if ($("bankOwnerPicker")) $("bankOwnerPicker").onchange = () => {
    bankOwner = val("bankOwnerPicker");
    bankSlotPage = 0;
    render();
  };
  if ($("bankInventorySort")) $("bankInventorySort").onchange = () => { bankInventorySort = val("bankInventorySort"); render(); };
  $("bankQuality").onchange = () => {
    storageQuality = val("bankQuality");
    render();
  };
};
function toggleStorageView() {
  if (!player) {
    storageView = storageView === "grid" ? "table" : "grid";
    render();
  }
}
openItem = function (id) {
  const x = S.company.inventory.find((i) => i.id === id);
  if (!x || !canSeeStack(x)) return;
  if (["bank","bags","craft"].includes(tab) && $("inventoryInspector") && !$("modalwrap").classList.contains("open")) {
    inventorySelection.set(tab,id);
    renderInventoryInspector();
    if (matchMedia("(max-width: 800px)").matches) $("inventoryInspector").focus();
    return;
  }
  openModal(x.name,itemDossier(x));
};
function itemSituationalEffects(item) {
  const effects = progressionEnabled(S) ? (item?.effects || []).filter((effect) => !player || !effect.hidden) : [];
  const labels = {region:"Регион",location:"Место",phase:"Фаза",terrain:"Местность",climate:"Климат",profession:"Профессия",
    activity:"Занятие",faction:"Фракция",stat:"Характеристика",skill:"Навык",event:"Событие",equipment:"Экипировка"};
  const catalogs = {region:S.engine.regions,location:S.nodes,profession:S.engine.professions,faction:S.factions,equipment:S.engine.items};
  return effects.length ? '<h3>Ситуативные свойства</h3><ul class="item-effects">' + effects.map((effect) => {
    const penalty = effect.kind === "disadvantage" || effect.value < 0;
    const bonus = !penalty && (effect.kind === "advantage" || effect.value > 0);
    const conditions = Object.entries(effect.conditions || {}).map(([key,value]) => {
      const row = catalogs[key]?.find((entry) => entry.id === value && (!player || !entry.hidden));
      return (labels[key] || key)+": "+(row?.name || (catalogs[key] ? "по условию кампании" : value));
    });
    return '<li class="'+(penalty ? "effect-penalty" : bonus ? "effect-bonus" : "effect-condition")+'"><b>'+
      esc(penalty ? "Ограничение" : bonus ? "Преимущество" : "Свойство")+'</b> '+esc(effect.description)+
      (conditions.length ? '<small>'+esc(conditions.join(" · "))+'</small>' : "")+'</li>';
  }).join("") + "</ul>" : "";
}
function itemSpecs(x,catalog) {
  const description = x.desc || x.description || catalog?.desc || catalog?.description;
  const properties = x.properties ?? catalog?.properties;
  const details =
    properties && typeof properties === "object"
      ? Object.entries(properties)
          .map(
            ([key, value]) =>
              "<li>" +
              esc(key) +
              " · " +
              esc(typeof value === "object" ? JSON.stringify(value) : value) +
              "</li>",
          )
          .join("")
      : "";
  return (description ? '<p class="record-body">'+esc(description)+'</p>' : "")+
    (details ? "<ul>"+details+"</ul>" : "") + equipmentDetails(x,catalog) + itemSituationalEffects(catalog);
}
function itemDossier(x,quick = false) {
  const id = x.id;
  const q = ITEM_QUAL.find((q) => q[0] === x.quality) || ITEM_QUAL[0],
    catalog = S.engine.items.find((i) => i.id === x.item_id);
  const args = jsid(id);
  const admin = !player && inventoryAvailable(x)
    ? visualMenu(
        "Действия с предметом",
        (catalog ? visualAction("Открыть в каталоге", "openCatalogItem(" + jsid(catalog.id) + "," +
          jsid(x.owner?.startsWith("member:") ? x.owner.slice(7) : "") + ")") : "") +
        visualAction("Редактировать", "editItem(" + args + ")") +
          visualAction("Выбрать иконку", "pickInventoryIcon(" + args + ")") +
          visualAction("Увеличить количество", "itemQty(" + args + ",1)") +
          (x.qty > 0
            ? visualAction("Уменьшить количество", "itemQty(" + args + ",-1)") +
              visualAction("Передать как мастер", "transferItem(" + args + ")")
            : ""),
      )
    : "";
  const hero = chosen();
  const sale = hero && owned(actor,hero) && tradeStock(S,x.item_id,"member:"+hero).includes(x) &&
    panelVisible("craft.trade") && localMarket(S,actor).some((offer) => offer.item_id === x.item_id) ?
    visualAction("Продать","tradeDealForm("+jsid(x.item_id)+",'sell')") : "";
  return '<article class="reader item-dossier" style="--quality:'+q[2]+'"><div class="item-dossier-title">' +
      sectionArt("", "emblem", x.icon || "◆", "", stackIconSrc(x, catalog)) +
      '<div><strong style="color:' +
      q[2] +
      '">' +
      esc(x.name) +
      "</strong><small>" +
      esc([q[1], x.category, ownerLabel(x.owner)].filter(Boolean).join(" · ")) +
      "</small></div>" +
      admin +
      '</div>' + (quick ? "" : '<dl class="item-values"><div><dt>Количество</dt><dd>' +
      esc(x.qty) +
      "</dd></div>" +
      "<div><dt>Цена за единицу</dt><dd>" +
      ((x.value_gp ?? catalog?.value_gp) != null
        ? esc(x.value_gp ?? catalog.value_gp) + " зм"
        : "Не указана") +
      "</dd></div></dl>" +
      itemSpecs(x,catalog) + gearComparison(x)) +
      (progressionEnabled(S) ? "<p>"+esc(x.pending ? "Ожидает получения" : x.installed ? "Используется" : "")+"</p>" : "") +
      '<div class="actions">' +
      (quick ? visualAction("Подробнее","openItem("+args+")") : "") +
      sale + uxFavButton("item", id) + (progressionEnabled(S) ? inventoryItemActions(x) : "") +
      (progressionEnabled(S) && !x.owner && inventoryAvailable(x) && catalog?.collective_use && sharedEquipmentManager(actor) ?
        visualAction("Использовать для компании","useCompanyItemDialog("+args+")") : "") +
      (inventoryAvailable(x) ? (
      (catalog?.blueprint_recipe_id && x.qty > 0 && !x.hidden && x.owner?.startsWith("member:") &&
        owned(actor,x.owner.slice(7)) ? visualAction("Изучить чертёж","learnBlueprintDialog(" + args + ")","primary") : "") +
      (x.qty > 0 &&
      x.owner?.startsWith("member:") &&
      owned(actor, x.owner.slice(7))
        ? visualAction(
            "Передать или разделить",
            "bagTransfer(" + args + ")",
            "primary",
          )
        : "") +
      (x.qty > 0 && x.owner?.startsWith("member:") && owned(actor, x.owner.slice(7))
        ? quick ? visualAction("Работа со снаряжением", "gearActions(" + args + ")") :
          visualMenu("Действия с экипировкой", visualAction("Работа со снаряжением", "gearActions(" + args + ")")) : "") +
      (!x.owner && chosen() && owned(actor, chosen()) && sharedAccess(S, actor, chosen())
        ? visualAction("Получить из банка", "bankWithdrawal(" + args + ")") : "")) : "") +
      "</div></article>";
}
function questMainActions(q) {
  const id = jsid(q.id);
  if (q.type === "delivery")
    return deliveryQuote(S, actor, chosen(), q).reasons.length ? "" :
      visualAction("Доставить товары", "confirmDelivery(" + id + ")", "primary");
  let action = "";
  if (q.type === "local" || q.allow_proposal || S.engine.solutions.some((row) => row.quest_id === q.id && !row.archived)) {
    const hero = chosen();
    if (hero && owned(actor, hero)) {
      if (questAvailable(S,q,hero) && (!player || questState(q,hero).key !== "locked")) {
        action = q.allow_proposal && !questPaths(q,hero).length && !errandCost(S,q,hero).reasons.length
          ? visualAction("Предложить своё решение","proposeQuest("+id+")","primary")
          : visualAction("Выбрать решение", "localBoard(" + id + ")", "primary");
      }
      else if (pendingErrands(S,hero).some((row) => row.quest === q.id) ||
          S.engine.completions.some((row) => row.hero === hero && row.quest === q.id))
        action = visualAction("Итог задания","localBoard(" + id + ")");
    }
  }
  if (player || q.type === "local" || action) return action;
  if (q.status === "available")
    return action + visualAction(
      "Принять",
      "closeModal();questStatus(" + id + ",'active')",
      "primary",
    );
  if (q.status === "active")
    return action + visualAction(
      "Завершить",
      "rewardDialog(" + id + ",true)",
      "primary",
    );
  return action;
}
function questMenu(q) {
  if (player) return "";
  const id = jsid(q.id);
  return visualMenu(
    "Действия с заданием",
    visualAction(
      "Изменить",
      q.type === "local"
        ? "errandEditor(S.contracts.find(q=>q.id===" + id + "))"
        : q.type === "delivery" ? "editDelivery(" + id + ")" : "editContract(" + id + ")",
    ) +
      (q.type !== "delivery" && q.type !== "local" ? visualAction("Настроить варианты", "errandEditor(S.contracts.find(q=>q.id===" + id + "))") : "") +
      visualAction("Выбрать иконку", "pickQuestIcon(" + id + ")") +
      (q.type !== "local" && q.type !== "delivery" && q.status !== "done" && !q.rewardReceipt
        ? visualAction("Настроить награды", "rewardDialog(" + id + ",false)")
        : "") +
      ((q.rewardHidden || q.rewardSecret) && !q.rewardRevealed
        ? visualAction("Открыть награду", "revealReward(" + id + ")")
        : "") +
      (q.type !== "local" && q.type !== "delivery"
        ? visualAction("Дублировать", "uxDuplicate('contract'," + id + ")")
        : "") +
      visualAction("В архив", "removeContract(" + id + ")", "danger"),
  );
}
let selectedBoardQuest = "";
function questSeal(q,state) {
  const mark = {pending:"…",locked:"–",done:"✓",failed:"×",active:"?"}[state.key] || questIcon(q);
  return '<span class="quest-seal" aria-hidden="true">'+mark+'</span>';
}
function questOverview(q,state) {
  return '<button type="button" class="kit-quest-line quest-' + esc(state.key) +
    '" aria-pressed="' + (selectedBoardQuest === q.id) + '" onclick="selectBoardQuest(' + jsid(q.id) +
    ')">' + (questIllustration(q) || questSeal(q,state)) +
    '<span class="kit-grow"><strong>' + esc(q.title) + '</strong><small>' +
    esc([state.label,questPlace(q) || (q.giver || q.employer ? questGiver(q) : "")].filter(Boolean).join(" · ")) +
    '</small></span><span aria-hidden="true">›</span></button>';
}
function questPrize(reward) {
  const item = reward.type === "item" && S.engine.items.find(r => r.id === reward.item_id && (!player || !r.hidden));
  const quality = ITEM_QUAL.find(([id]) => id === item?.quality)?.[0] || "common";
  const icon = rewardItemIcon(reward) || libraryIcon(reward,
    reward.type === "gold" ? iconDefaults.components.coins :
      iconDefaults.nav[({rep:"factions",achievement:"achievements",contact:"people",discover:"map",profession:"craft"})[reward.type] || "contracts"]);
  const label = icon + '<b>' + esc(rewardText(reward)) + '</b>';
  const classes = 'quest-prize rarity-' + esc(quality);
  if (!item) return '<span class="'+classes+'">'+label+'</span>';
  return '<details class="'+classes+'"><summary>'+label+'</summary><div class="prize-tip">'+
    '<strong>'+esc(item.name)+'</strong><small>'+esc([recipeQuality(item),item.category].filter(Boolean).join(" · "))+
    '</small>'+esc(item.description || item.desc || "")+'</div></details>';
}
function questIllustration(q) {
  return q.badgeImage || q.iconId
    ? libraryIcon({ image: q.badgeImage, iconId: q.iconId }, iconDefaults.nav.contracts)
    : "";
}
function returnToQuestList() {
  const list = document.querySelector(".kit-quest-list");
  list?.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  list?.scrollIntoView({block:"start"});
}
function selectBoardQuest(id) {
  const scroll = document.querySelector(".kit-quest-list")?.scrollTop || 0;
  selectedBoardQuest = id;
  renderContracts();
  const list = document.querySelector(".kit-quest-list");
  if (list) list.scrollTop = scroll;
  $("boardQuestDetail")?.focus({ preventScroll: true });
  if (matchMedia("(max-width: 1000px)").matches)
    $("boardQuestDetail")?.scrollIntoView({ block: "start" });
}
renderContracts = function () {
  const all = S.contracts.filter((c) => !c.archived && (!player || !c.hidden));
  if (!player && ["locked","pending"].includes(questFilter)) questFilter = "all";
  const states = new Map(all.map(q => [q,player ? questState(q) :
    {key:q.status,label:CS.find(([key]) => key === q.status)?.[1]}]));
  const rows = all.filter(
    (c) =>
      (questFilter === "all" || states.get(c).key === questFilter) &&
      (!questFaction ||
        (questFaction === "none" ? !c.faction : c.faction === questFaction)),
  );
  const count = !player && pendingErrands(S).length;
  const controls = visualAction(player ? "Мои ответы" : "Ответы игроков","questArchive()","quest-archive-btn") +
    (count ? visualAction("Поручения на рассмотрении · "+count,"errandRequestsPage()","primary") : "") +
    (!player ? visualAction("Быстрое задание","quickQuest()","primary") + visualMenu("Управление заданиями",
        visualAction("Новое задание", "editContract()") +
        visualAction("Новая поставка", "editDelivery()") +
        visualAction("Новое местное поручение", "errandEditor()"))
    : "");
  const selected = rows.find((q) => q.id === selectedBoardQuest) || rows[0];
  selectedBoardQuest = selected?.id || "";
  $("main").innerHTML =
    '<div class="screen visual-screen quest-journal">' +
    sectionHeader(
      "Журнал заданий",
      player && chosen() ? memberName(heroOf(S,chosen()))+" · "+rows.length+" из "+all.length : "Контракты компании и местные поручения.",
      controls,
    ) +
    '<div class="visual-filters"><div class="actions game-tabs" aria-label="Статус задания">' +
    [["all", "Все задания"], ...(player ? [["available","Доступны здесь"],["active","В работе"],["pending","На рассмотрении"],["done","Завершены"],["failed","Не удались"],["locked","Недоступны"]] : CS)]
      .map(
        ([key, label]) =>
          '<button aria-pressed="' +
          (questFilter === key) +
          '" onclick="questFilter=' +
          jsid(key) +
          ';render()">' +
          esc(label) +
          "</button>",
      )
      .join("") +
    "</div>" +
    pick(
      "Фракция",
      "questFactionPicker",
      [
        ["", "Все фракции"],
        ["none", "Без фракции"],
        ...pairs(S.factions.filter(visibleFaction)),
      ],
      questFaction,
    ) +
    "</div>" +
    (selected
      ? '<div class="kit-quest-layout"><div class="kit-quest-list">' +
        [["contract", "Контракты"], ["local", "Местные поручения"], ["delivery", "Поставки"]]
          .map(([kind, title]) => {
            const portion = rows.filter((q) => kind === "contract" ? !["local", "delivery"].includes(q.type) : q.type === kind);
            return portion.length ? '<section><h3>' + title + '</h3>' +
              portion.map(q => questOverview(q,states.get(q))).join("") + '</section>' : "";
          }).join("") + '</div><div id="boardQuestDetail" tabindex="-1" aria-label="Выбранное задание">' +
        questPaper(selected, true) + '</div></div>'
      : "") +
    (rows.length
      ? ""
      : emptyScene(
          all.length
            ? "По этим условиям заданий нет."
            : "Журнал ждёт первого задания.",
        )) +
    companionPanel("contracts") + "</div>";
  $("questFactionPicker").onchange = () => {
    questFaction = val("questFactionPicker");
    render();
  };
  const strip = $("main").querySelector(".quest-journal .game-tabs");
  const active = strip.querySelector('[aria-pressed="true"]');
  if (active && strip.scrollWidth > strip.clientWidth)
    strip.scrollLeft = active.offsetLeft - (strip.clientWidth-active.offsetWidth)/2;
  uxLinkify($("boardQuestDetail"));
};
openMapQuest = function (id) {
  const q = S.contracts.find((x) => x.id === id);
  if (!q || q.archived || (player && q.hidden)) return;
  openModal(q.title, questPaper(q));
  uxLinkify($("modalBody"));
};
function questPaper(q, inline = false) {
  const id = q.id;
  const reward = q.rewardReceipt?.rewards || q.rewards || [];
  const visible = reward.filter(
    (r) => !player || !(q.rewardHidden || r.secret) || q.rewardRevealed,
  );
  const region = S.engine.regions.find((r) => r.id === q.region_id);
  const place = questPlace(q);
  const conditions = q.conditions || {};
  const conditionNotes = [
    conditions.race,
    conditions.class,
    conditions.level ? "Уровень от " + conditions.level : "",
    conditions.skill,
    S.engine.professions.find((p) => p.id === conditions.profession)?.name,
  ]
    .filter(Boolean)
    .join(" · ");
  const relation = uxRelated("contract", id);
  const state = questState(q);
  const answers = questRequests().filter(r => r.quest === id && (!player || r.hero === chosen()));
  const npc = S.portal.people.find(m => m.id === q.giver && (!player || seen("people",m)));
  const portrait = questIllustration(q) || (safeImage(npc?.image) ? kitAvatar(npc) : questSeal(q,state));
  const byline = [q.giver || q.employer ? questGiver(q) : "", place, region?.name, questFactionName(q)].filter(Boolean);
  return (
    '<article class="quest-paper quest-scroll reader"><header>' + portrait +
      '<div class="quest-byline"><small>' +
      esc(q.type === "local" ? "Местное поручение" : q.type === "delivery" ? "Поставка" : "Контракт") +
      '</small>' + (byline.length ? '<p>'+esc(byline.join(" · "))+'</p>' : "") + '</div>' +
      (player ? '<div class="quest-state" data-state="'+esc(state.key)+'">'+esc(state.label)+'</div>' : questMenu(q))+
      "</header>" +
      (inline ? "<h2>" + esc(q.title) + "</h2>" : "") +
      (answers.length ? '<div class="actions">'+visualAction("История ответов · "+answers.length,"questArchive("+jsid(id)+")")+'</div>' : "")+
      (safeImage(q.image) ? sectionArt(q.image, "cover", "") : "") +
      (q.desc
        ? '<section><h3>Завязка</h3><p class="record-body">' +
          esc(q.desc) +
          "</p></section>"
        : "") +
      (q.objectives
        ? '<section><h3>Цели</h3><p class="record-body">' +
          esc(q.objectives) +
          "</p></section>"
        : "") +
      (q.hours || conditionNotes
        ? "<section><h3>Условия</h3><p>" +
          esc(
            [q.hours ? timeLabel(q.hours) : "", conditionNotes]
              .filter(Boolean)
              .join(" · "),
          ) +
          "</p></section>"
        : "") +
      (q.type === "delivery" ? deliveryDetail(q) : visible.length && !q.reward && !q.rewardSecret ?
        '<h3>Награды</h3>' : questReward(q)) +
      (visible.length ? '<div class="structured-loot">'+visible.map(questPrize).join("")+'</div>' : "") +
      (!player && q.notes
        ? '<p class="notice record-body">' + esc(q.notes) + "</p>"
        : "") +
      relation +
      '<div class="actions quest-footer">' +
      questMainActions(q) +
      (inline ? visualAction("К списку","returnToQuestList()","ghost quest-return") : "")+
      (!q.hidden ? pinGoalButton(id) : "") +
      uxFavButton("contract", id) +
      (place && panelVisible("map")
        ? visualAction("На карте", "focusQuestMap(" + jsid(id) + ")")
        : "") +
      "</div></article>"
  );
}
