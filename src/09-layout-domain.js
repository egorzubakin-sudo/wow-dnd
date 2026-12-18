// Only these presentation keys may cross the player projection boundary.
const playerPanels = {
  hero: {stats:"Характеристики", bio:"Биография", professions:"Профессии", wallet:"Кошелёк"},
  craft: {professions:"Профессии", recipes:"Книга рецептов", projects:"Проекты", trade:"Торговля"},
  stay: {common:"Общие занятия", gathering:"Профессиональные занятия", services:"Торговля и инфраструктура",
    history:"История и расписание", active:"Задания и проекты", local:"События и поручения"},
  company: {charter:"Хартия", treasury:"Казна", heroes:"Герои", companions:"Спутники", staff:"Специалисты",
    letters:"Верительные грамоты", awards:"Коллективные достижения"},
  camp: {construction:"Строительство", tree:"Дерево улучшений", acquired:"Полученные улучшения", cargo:"Обоз и трофеи", staff:"Специалисты и настройки"},
  news: {news:"Новости", rumors:"Слухи"},
  factions: {people:"Представители", places:"Территории", diplomacy:"Дипломатия", quests:"Задания", reputation:"Репутация и привилегии"},
};
const homePanels = {
  welcome:"Обложка и приветствие", phase:"Сейчас в кампании", metrics:"Показатели компании",
  brief:"Состав и текущие дела", news:"Вести из Азерота", inbox:"Письма и достижения",
  shortcuts:"Быстрые ссылки", footer:"Ссылки на мир и журнал",
};
const layoutKeys = new Set([
  ..."hero bags craft personalAchievements stay company contracts camp bank chronicle map news factions people codex worldbook diplomacy mail achievements journal help".split(" "),
  ...Object.entries(playerPanels).flatMap(([page,parts]) => Object.keys(parts).map(id => page+"."+id)),
  ...Object.keys(homePanels).map(id => "home."+id),
]);
function playerLayout(value) {
  const keys = Object.keys(homePanels);
  const known = (list,allowed) => Array.isArray(list) ? [...new Set(list.filter(id => allowed.has(id)))] : [];
  const order = known(value?.order,new Set(keys));
  return {
    hidden:known(value?.hidden,layoutKeys),
    order:order.concat(keys.filter(id => !order.includes(id))),
    half:known(value?.half ?? ["welcome","phase","news","inbox"],new Set(keys)),
  };
}
register("playerLayout","master",(s,p) => {
  s.settings ??= {};
  if (p.reset === true) delete s.settings.playerLayout;
  else {
    const layout = playerLayout(p);
    for (const key of ["hidden","order","half"])
      requireThat(JSON.stringify(layout[key]) === JSON.stringify(p[key]),"Проверьте список блоков");
    requireThat(layout.order.some(id => !layout.hidden.includes("home."+id)),"Оставьте хотя бы один блок главной страницы");
    s.settings.playerLayout = layout;
  }
});

// A record's hidden flag is separate from the layout of the player's tabs.
const visibilitySections = {
  people:["people"], factions:["factions"], codex:["codex"], news:["news","rumors"],
  chronicle:["chronicle"], worldbook:["chapters"], achievements:["achievements"],
  personalAchievements:["achievements"],
};
function visibilityRows(s,kind) {
  if (kind === "chapters") return s.worldBook?.chapters || [];
  return kind === "factions" ? s.factions : s.portal?.[kind] || [];
}
register("recordVisibility","master",(s,p) => {
  requireThat(Array.isArray(p.changes) && p.changes.length,"Выберите записи");
  for (const change of p.changes) {
    const {kind,id,hidden,index,title} = change;
    requireThat(Object.values(visibilitySections).some(keys => keys.includes(kind)) &&
      typeof hidden === "boolean" && typeof id === "string" && id,"Проверьте видимость записи");
    const rows = visibilityRows(s,kind);
    const row = kind === "chapters" ? rows[integer(index)] : rows.find(x => x.id === id);
    requireThat(row && !row.archived && (kind !== "chapters" ||
      (row.title === title && (!row.uxid || row.uxid === id))),"Запись изменилась. Откройте список заново");
    row.hidden = hidden;
  }
});
