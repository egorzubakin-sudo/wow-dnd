const kitActivityArt = {
  mining: "dungeon",
  herbalism: "forest",
  hunt: "monster",
  fishing: "fish",
  archaeology: "ruins",
  skinning: "dragon",
  forage: "party",
  smithing: "forge",
  alchemy: "market",
  cooking: "camp",
};
const additionalNavIcons = {hero:"company",bags:"bank",personalAchievements:"achievements"};
const navSymbols = {
  hero: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8v-2a7 5 0 0 1 14 0v2Z",
  bags: "M9 8V5a3 3 0 0 1 6 0v3M5 8h14l2 12H3Zm4 5h6v4H9Z",
  craft: "M3 5h18l-3 5h-5v4l4 4v2H7v-2l4-4v-4H7Z",
  personalAchievements: "M12 3l2.5 5.5 6 .8-4.3 4.2 1 6-5.2-3-5.2 3 1-6-4.3-4.2 6-.8Z",
  stay: "M12 3c3 5 0 5 2 7 1-1 2-2 2-4 3 3 4 6 4 8a8 7 0 0 1-16 0c0-3 2-5 4-7 0 4 1 4 2 4 2-3 1-4 2-8Z",
  company: "M12 3l8 3v6c0 3-3 6-8 9-5-3-8-6-8-9V6Zm0 5v8m-4-4h8",
  contracts: "M6 4h13v13h-5a3 3 0 1 1-3 3h7a2 2 0 0 0 2-2M6 4a3 3 0 0 0-3 3h6a3 3 0 0 0-3-3Zm3 3v13m3-10h4m-4 3h4",
  camp: "M3 20h18L12 4Zm6 0 3-6 3 6M10 3l4 4m0-4-4 4",
  bank: "M4 10V7l3-3h10l3 3v3M3 10h18v10H3Zm7 0h4v5h-4Z",
  chronicle: "M5 20c4-7 5-12 15-16-1 6-3 10-10 12m-5 4h14m-9-5 4-5",
  map: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3Zm6-3v15m6-12v15",
  news: "M5 4h14v16H5Zm3 4h8m-8 4h8m-8 4h5M3 7v11",
  factions: "M6 3v18m0-17h13l-3 4 3 4H6",
  people: "M10 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-6 8v-2a6 4 0 0 1 12 0v2Zm12-14a3 3 0 0 1 0 6m2 3c2 0 3 1 3 3v2",
  codex: "M4 4h4v16H4Zm5 0h4v16H9Zm5 1 4-1 4 15-4 1Z",
  worldbook: "M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14",
};
let activeNavBand = 0;
const navBandIcons = ["hero", "company", "map"];
function navSymbol(key) {
  return '<svg class="nav-symbol" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="'+navSymbols[key]+'"/></svg>';
}
function uiPreferences() {
  try {
    return JSON.parse(localStorage.getItem("atlas-ui:" + actor?.nick)) || {};
  } catch {
    return {};
  }
}
function saveUiPreferences(values) {
  localStorage.setItem("atlas-ui:" + actor.nick, JSON.stringify({ ...uiPreferences(), ...values }));
}
function applyUiScale() {
  const preferences = uiPreferences(), scale = preferences.scale;
  document.documentElement.classList.toggle("atlas-no-motion",preferences.motion === false);
  document.documentElement.style.setProperty("--atlas-ui-scale", [100, 115, 130].includes(scale) ? scale / 100 : 1);
  if ($("mapsvg")) drawMap();
}
function uiScaleDialog() {
  form("Масштаб интерфейса", pick("Размер", "uiScale", [100, 115, 130].map((n) => [n, n + "%"]), uiPreferences().scale || 100) +
    check("Анимации интерфейса","uiMotion",uiPreferences().motion !== false), () => {
    saveUiPreferences({ scale: Number(val("uiScale")), motion:$("uiMotion").checked });
    applyUiScale();
  });
}
function chooseNavBand(index) {
  const items = visibleBand(index);
  if (!items.length) return;
  const last = uiPreferences().pages?.[index];
  switchTab(items.some(([id]) => id === last) ? last : items[0][0]);
}
function renderNavigation() {
  const group = navGroup(tab);
  const preferences = uiPreferences();
  activeNavBand = group >= 0 ? group : NAV_BANDS[preferences.group] ? preferences.group : 0;
  if (!visibleBand(activeNavBand).length) activeNavBand = NAV_BANDS.findIndex((_,i) => visibleBand(i).length);
  if (activeNavBand < 0) return "";
  $("nav").dataset.band = activeNavBand;
  return '<div class="kit-nav-switch" aria-label="Группы разделов">' +
    NAV_BANDS.map(([label], index) => !visibleBand(index).length ? "" :
      '<button data-group="' + index + '" aria-pressed="' + (activeNavBand === index) +
      '" onclick="chooseNavBand(' + index + ')">' + navSymbol(navBandIcons[index]) + esc(label) + '</button>').join("") + '</div>' +
    NAV_BANDS.map(([label], index) => !visibleBand(index).length ? "" :
      '<div class="nav-band" data-group="' + index + '"><div class="nav-band-label">' + esc(label) +
      '</div><div class="nav-scroll" data-band="' + index + '" onscroll="navOffsets[' + index + ']=this.scrollLeft">' +
      visibleBand(index).map(([id, name, fallback]) =>
        '<button class="nav-tab ' + (tab === id ? "active" : "") + '" aria-label="' + esc(name) +
        '"' + (tab === id ? ' aria-current="page"' : '') + ' onclick="switchTab(' + jsid(id) +
        ')"><span class="menu-icon">' + navIcon(id, fallback) + '</span><span>' + esc(name) +
        '</span></button>').join("") + '</div></div>').join("");
}
function navGroup(section) {
  return NAV_BANDS.findIndex(([, items]) => items.some(([id]) => id === section));
}
function rememberNavPage(section) {
  if (!actor || previewReadOnly) return;
  const page = section === "rumors" ? "news" : section;
  const group = navGroup(page);
  if (group < 0) return;
  const preferences = uiPreferences();
  if (preferences.pages?.[group] !== page || preferences.group !== group)
    saveUiPreferences({ group, pages: { ...preferences.pages, [group]: page } });
}
function kitArtUrl(key) {
  return "assets/ui-kit/" + key + ".webp";
}
function kitActivityPicture(id) {
  return kitArtUrl(kitActivityArt[id] || "forest");
}
function kitAvatar(member) {
  const image =
    safeImage(member?.image) || iconPath(iconDefaults.components.hero);
  return '<img class="kit-avatar" src="' + esc(image) + '" alt="">';
}
function kitHeroSelect(id, fieldId = "gameHero") {
  const heroes = heroRows();
  if (heroes.length < 2) return "";
  return (
    '<select id="' + fieldId + '" class="kit-field" aria-label="Активный герой">' +
    heroes
      .map(
        (member) =>
          '<option value="' +
          esc(member.id) +
          '"' +
          (member.id === id ? " selected" : "") +
          ">" +
          esc(memberName(member)) +
          "</option>",
      )
      .join("") +
    "</select>"
  );
}
function bindKitHero() {
  if ($("gameHero"))
    $("gameHero").onchange = () => {
      activeHero = val("gameHero");
      render();
    };
}
function kitLink(label, action, icon, className = "") {
  if (!playerLinkVisible(action)) return "";
  return (
    '<button type="button" class="' +
    className +
    '" onclick="' +
    action +
    '">' +
    (icon ? uiIcon(icon) : "") +
    esc(label) +
    "</button>"
  );
}
function kitHeroDescription(p) {
  return [p.race, p.class, `Уровень ${p.level}`, `БВ +${bv(p)}`]
    .filter(Boolean)
    .join(" · ");
}
function kitSubhead(title, side = "") {
  return (
    '<div class="kit-subhead"><h3>' +
    esc(title) +
    "</h3>" +
    (side ? "<small>" + esc(side) + "</small>" : "") +
    "</div>"
  );
}
function parkCampaignFileControls() {
  const menu = $("atlasOperations")?.querySelector(".visual-menu-panel");
  if (!menu) return;
  for (const id of ["exportBtn","importBtn"]) {
    const control = $(id);
    if (control) {
      control.hidden = true;
      menu.append(control);
    }
  }
}
function moveCampaignFileControls() {
  const panel = $("workshopFiles") || $("atlasOperations").querySelector(".visual-menu-panel");
  for (const id of ["exportBtn", "importBtn"]) {
    $(id).hidden = tab !== "workshop" || player;
    panel.append($(id));
  }
}
function updateKitOperationMenu(operations) {
  operations.querySelector(".kit-operations-extra")?.remove();
  operations.querySelector(".visual-menu-panel").insertAdjacentHTML(
    "afterbegin",
    '<div class="kit-operations-extra">' +
      visualAction("Избранное", "uxFavorites()") +
      visualAction("Масштаб интерфейса", "uiScaleDialog()") +
      (panelVisible("diplomacy") ? visualAction("Дипломатия", "switchTab('diplomacy')") : "") +
      (panelVisible("help") ? visualAction("Правила", "switchTab('help')") : "") +
      (panelVisible("journal") ? visualAction("Журнал", "switchTab('journal')") : "") +
      (!player
        ? visualAction("Мастерская", "switchTab('workshop')") +
          visualAction("Архив", "uxArchiveView()") +
          visualAction("История", "uxHistory()") +
          (uxUndo.length ? visualAction("Отменить действие", "uxRestore(false)") : "") +
          (uxRedo.length ? visualAction("Повторить действие", "uxRestore(true)") : "")
        : "") +
      "</div>",
  );
}
function kitUpdateNavigation() {
  document.body.classList.add("atlas-kit-active");
  const top = $("kitTop");
  moveCampaignFileControls();
  const operations = $("atlasOperations");
  updateKitOperationMenu(operations);
  operations.hidden = false;
  const hero = chosen(),
    member = hero ? heroOf(S, hero) : null;
  const here = locLabel(S.company.location),
    phase = phases[S.journey ? "travel" : S.engine.phase];
  const notes = uxNotifications().some(
    (row) => !uxReadSet()[1].has(row.notification),
  );
  top.hidden = false;
  top.innerHTML =
    '<button class="kit-brand" onclick="switchTab(\'home\')" aria-label="Главная">' +
    uiIcon("map") +
    "<span><strong>Warcraft: Век Авантюристов</strong><small>Хроники расколотого мира</small></span></button>" +
    '<div class="kit-topmeta"><span class="kit-day">День ' +
    esc(S.company.day) +
    " · <b>" +
    esc(S.company.year) +
    "-й год</b></span>" +
    '<span class="kit-location">' +
    esc(phase) +
    (here ? " · <b>" + esc(here) + "</b>" : "") +
    "</span>" +
    (panelVisible("mail") ? '<button class="kit-topicon" onclick="switchTab(\'mail\')" aria-label="Почта">' + uiIcon("mail") + "</button>" : "") +
    '<button class="kit-topicon" onclick="uxSearch()" aria-label="Поиск">' +
    uiIcon("search") +
    "</button>" +
    '<button id="kitNotifications" class="kit-topicon' +
    (notes ? " kit-unread" : "") +
    '" onclick="uxInbox()" aria-label="Уведомления">' +
    uiIcon("bell") +
    "</button>" +
    '<button class="kit-topicon" id="kitAccount" onclick="accountMenu()" aria-label="Профиль">' +
    kitAvatar(member) +
    "</button>" +
    '<b class="kit-username">' +
    esc(actor.name) +
    "</b></div>";
  top.lastElementChild.append(operations);
  revealActiveSection();
}
onRender.push(kitUpdateNavigation);
const existingNavIcon = navIcon;
navIcon = function (key, fallback) {
  const custom = safeImage(S.settings.navIcons?.[key]);
  const chosenId = S.settings.navIconIds?.[key];
  if (custom) return '<img src="' + esc(custom) + '" alt="">';
  const path = iconPath(chosenId);
  if (path) return '<img src="' + esc(path) + '" alt="">';
  return navSymbols[key] ? navSymbol(key) : existingNavIcon(key, fallback);
};
