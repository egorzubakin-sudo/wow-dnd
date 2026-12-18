// Presentation only. Existing permissions and game commands still govern access.
function panelVisible(key) {
  const hidden = player && S?.settings?.playerLayout?.hidden;
  if (!Array.isArray(hidden) || !hidden.length) return true;
  const page = key.split(".")[0];
  if (hidden.includes(page) || hidden.includes(key)) return false;
  if (page === "craft" || page === "news")
    return Object.keys(playerPanels[page]).some(id => !hidden.includes(page+"."+id));
  return true;
}
function recordVisible(kind,row) {
  if (kind === "item") return panelVisible(row?.owner ? "bags" : "bank");
  return panelVisible(({node:"map",route:"map",faction:"factions",hero:"company.heroes",staff:"company.staff",
    contract:"contracts",chapter:"worldbook",news:"news.news",rumors:"news.rumors"})[kind] || kind);
}
function visibleBand(index) {
  return NAV_BANDS[index]?.[1].filter(([id]) => panelVisible(id)) || [];
}
function layoutWorkshop(host) {
  if (player || actor?.role !== "master" || previewReadOnly) return;
  const draft = playerLayout(S.settings.playerLayout);
  const toggle = (id,name) => '<label><input type="checkbox" data-part="'+id+'" '+
    (draft.hidden.includes(id) ? "" : "checked")+'>'+esc(name)+'</label>';
  host.innerHTML = '<div class="layout-editor"><p>Отметьте, что видят игроки, капитаны и наблюдатели. Мастер видит всё. Скрытие сохраняет данные и игровые права.</p>'+
    '<div class="layout-groups">'+iconBands.map(([group,items]) =>
      '<section class="kit-panel"><h3>'+esc(group)+'</h3>'+items.filter(([id]) => layoutKeys.has(id)).map(([id,label]) =>
        '<div>'+toggle(id,label)+(playerPanels[id] ? '<div class="layout-children">'+Object.entries(playerPanels[id])
          .map(([part,title]) => toggle(id+"."+part,title)).join("")+'</div>' : "")+'</div>').join("")+'</section>').join("")+
    '</div><h3>Главная игроков</h3><p>Два соседних блока половинной ширины встанут рядом. На телефоне блоки идут друг за другом. Личные настройки могут скрыть дополнительные блоки.</p>'+
    '<div id="layoutOrder">'+draft.order.map(id => '<div class="layout-row" data-block="'+id+'">'+toggle("home."+id,homePanels[id])+
      '<select aria-label="Ширина · '+homePanels[id]+'"><option value="full">Вся строка</option><option value="half" '+
      (draft.half.includes(id) ? "selected" : "")+'>Половина</option></select>'+
      ['Вверх','Вниз'].map((name,i) => '<button data-move="'+(i ? 1 : -1)+'" aria-label="'+name+' · '+homePanels[id]+'">'+(i ? "↓" : "↑")+'</button>').join("")+'</div>').join("")+
    '</div><div class="actions"><button class="primary" id="layoutApply">Сохранить для игроков</button>'+
    (chosen() ? '<button id="layoutPreview">Сохранить и посмотреть за героя · '+esc(memberName(heroOf(S,chosen())))+'</button>' : "")+
    '<button id="layoutReset">Вернуть стандартный вид</button></div><p role="status" id="layoutStatus"></p></div>';
  const list = $("layoutOrder");
  function sync() {
    for (const group of host.querySelectorAll(".layout-children"))
      group.hidden = !group.previousElementSibling.querySelector("input").checked;
    for (const row of list.children) {
      row.querySelector('[data-move="-1"]').disabled = !row.previousElementSibling;
      row.querySelector('[data-move="1"]').disabled = !row.nextElementSibling;
    }
  }
  sync();
  host.onchange = sync;
  list.onclick = e => {
    const control = e.target.closest("[data-move]");
    if (!control) return;
    const row = control.parentElement, up = control.dataset.move === "-1";
    if (up) list.insertBefore(row,row.previousElementSibling);
    else list.insertBefore(row.nextElementSibling,row);
    sync();
    (control.disabled ? row.querySelector("button:enabled") : control).focus();
  };
  async function apply(reset,preview = "") {
    if (reset && !confirm("Вернуть все разделы и стандартный порядок главной для игроков?")) return;
    const rows = [...list.children];
    try {
      await execute("playerLayout",reset ? {reset:true} : {
        hidden:[...host.querySelectorAll("[data-part]:not(:checked)")].map(el => el.dataset.part),
        order:rows.map(row => row.dataset.block),
        half:rows.filter(row => row.querySelector("select").value === "half").map(row => row.dataset.block),
      });
      if (preview) {
        previewHero(preview);
        switchTab("home");
      }
      toast("Интерфейс игроков обновлён","success");
    } catch (error) {
      if (host.isConnected) $("layoutStatus").textContent = error.message;
      else toast(error.message,"error");
    }
  }
  $("layoutApply").onclick = () => apply(false);
  if ($("layoutPreview")) $("layoutPreview").onclick = () => apply(false,chosen());
  $("layoutReset").onclick = () => apply(true);
}

function arrangePlayerHome(root) {
  if (!player || !S.settings.playerLayout) return;
  const layout = playerLayout(S.settings.playerLayout);
  const standard = playerLayout();
  if (!layout.hidden.some(key => key.startsWith("home.") || ["mail","news","achievements","personalAchievements"].includes(key))
      && layout.order.join() === standard.order.join() && layout.half.join() === standard.half.join()) return;
  const blocks = new Map([...root.querySelectorAll("[data-home]")].map(el => [el.dataset.home,el]));
  const grid = document.createElement("div");
  grid.className = "player-home-grid";
  let pair;
  for (const id of layout.order) {
    const el = blocks.get(id);
    if (!el || !panelVisible("home."+id) || (id === "news" && !panelVisible("news")) ||
      (id === "inbox" && !panelVisible("mail") && !panelVisible("achievements") && !panelVisible("personalAchievements"))) continue;
    if (layout.half.includes(id)) {
      if (pair) {
        pair.append(el);
        pair = null;
      } else {
        pair = document.createElement("div");
        pair.className = "player-home-pair";
        pair.append(el);
        grid.append(pair);
      }
    } else {
      pair = null;
      grid.append(el);
    }
  }
  if (!grid.querySelector(".kit-welcome")) grid.prepend(root.querySelector(".kit-hero-actions"));
  if (!grid.querySelector("[data-home]")) grid.insertAdjacentHTML("beforeend",emptyScene("Выберите раздел меню или настройте личные блоки."));
  root.replaceChildren(grid);
}
function filterPlayerPanels(root) {
  if (!player || !S.settings.playerLayout) return;
  for (const panel of root.querySelectorAll("[data-panel]"))
    if (!panelVisible(panel.dataset.panel)) panel.hidden = true;
  for (const group of root.querySelectorAll(".company-summary,.stay-journal,.kit-quick,.kit-home-metrics,.kit-home-footer,.kit-home-shortcuts,.home-company-brief"))
    if (!group.querySelector(":scope > :not([hidden])")) (group.closest("details") || group).remove();
}

// Resolve the existing shared button helpers' navigation actions before rendering.
function playerLinkVisible(action) {
  if (!player || !S.settings.playerLayout || typeof action !== "string") return true;
  const target = action.match(/^(?:closeModal\(\);)?(switchTab|openCraftTab|openPortalRecord)\((?:'|&quot;)(\w+)/);
  if (target) {
    const [,fn,id] = target;
    if (fn === "openCraftTab") return panelVisible("craft."+id);
    if (fn === "openPortalRecord" && id === "achievements") return panelVisible(id) || panelVisible("personalAchievements");
    return fn === "switchTab" ? panelVisible(id) : recordVisible(id);
  }
  const route = {bagPage:"bags",openHeroProfile:"hero",openCompanyAchievements:"achievements",openHomeActivity:"stay.gathering",
    openMapQuest:"contracts",localBoard:"contracts",showCompanyCamp:"camp",openTradeRecipe:"craft.recipes",
    openRecipeEntry:"craft.recipes",choosePartyRoute:"map",rollJourney:"map"};
  return panelVisible(route[action.split("(")[0]] || "home");
}

function editRecordVisibility(page) {
  if (player || actor.role !== "master" || previewReadOnly) return;
  const records = [];
  for (const kind of visibilitySections[page]) {
    visibilityRows(S,kind).forEach((row,index) => {
      if (row.archived) return;
      const title = kind === "factions" ? row.name : row.title;
      const label = [kind === "rumors" ? "Слух" : kind === "news" ? "Новость" : row.category,title].filter(Boolean).join(" · ");
      records.push({label,hidden:!!row.hidden,ref:kind === "chapters" ?
        {kind,id:row.uxid,index,title} : {kind,id:row.id}});
    });
  }
  if (!records.length) return toast("Сначала создайте запись в этом разделе");
  const changes = new Map();
  form("Видимость для игроков",
    '<p class="muted">Отмеченные записи доступны игрокам с учётом даты публикации и условий открытия. Скрытие сохраняет данные и награды.</p>'+
    '<input type="search" id="visibilityQuery" aria-label="Найти запись" placeholder="Название или категория">'+
    '<div id="visibilityRows"></div><p id="visibilityCount" role="status"></p>',
    async () => {
      if (changes.size) await execute("recordVisibility",{changes:[...changes.values()]});
    },"Сохранить видимость");
  const list = $("visibilityRows");
  function draw() {
    const q = val("visibilityQuery").toLowerCase();
    list.innerHTML = records.map(({label,hidden},i) => label.toLowerCase().includes(q) ?
      '<label><input type="checkbox" data-row="'+i+'" '+((changes.get(i)?.hidden ?? hidden) ? "" : "checked")+'>'+esc(label)+'</label>' : ""
    ).join("") || '<p>Нет совпадений. Измените запрос.</p>';
  }
  function count() { $("visibilityCount").textContent = "Изменено записей · "+changes.size; }
  list.onchange = event => {
    const i = Number(event.target.dataset.row), record = records[i];
    if (record.hidden === !event.target.checked) changes.delete(i);
    else changes.set(i,{...record.ref,hidden:!event.target.checked});
    count();
  };
  $("visibilityQuery").oninput = draw;
  draw();
  count();
}
