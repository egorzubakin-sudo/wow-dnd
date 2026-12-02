// Validate incoming saves before the legacy normalizer has a chance to repair them.
function validateBackup(raw) {
  inspectJSON(raw);
  requireThat(
    raw && raw.version === 1 && raw.company,
    "Неизвестный формат резервной копии",
  );
  for (const k of ["accounts", "password", "hash", "salt", "secrets"])
    requireThat(
      !Object.hasOwn(raw, k),
      "Файл содержит поля локальной авторизации",
    );
  function unique(list, label) {
    if (list == null) return;
    requireThat(Array.isArray(list), "Ожидался список: " + label);
    const seen = new Set();
    for (const x of list) {
      requireThat(
        validId(x?.id) && !seen.has(x.id),
        "Некорректный или повторный ID: " + label,
      );
      seen.add(x.id);
    }
  }
  for (const k of ["nodes", "routes", "factions", "contracts"])
    unique(raw[k], k);
  for (const k of ["members", "staff", "inventory"]) unique(raw.company[k], k);
  for (const k of mapTables) unique(raw.engine?.[k], k);
  validateCartography(raw);
  requireThat(
    Number.isFinite(Number(raw.company.gold ?? 0)) &&
      Number(raw.company.gold ?? 0) >= 0,
    "Отрицательная казна",
  );
  for (const x of raw.company.inventory || [])
    if (x.qty != null) integer(Number(x.qty));
  for (const c of raw.contracts || [])
    if (c.status)
      requireThat(
        [
          "available",
          "active",
          "done",
          "failed",
          "locked",
          "cancelled",
          "paused",
          "draft",
        ].includes(c.status) || /^[a-z_-]+$/.test(c.status),
        "Недопустимый статус задания",
      );
  for (const npc of raw.portal?.people || [])
    if (npc.participation) validateParticipation(npc.participation);
  for (const row of raw.portal?.achievements || [])
    if (row.unique)
      requireThat(!row.earned && !invalidUniqueGrants(row), "Уникальное достижение может принадлежать только одному герою");
  if (!raw.engine) return;
  const e = raw.engine;
  requireThat(
    e.schemaVersion === 1 && Array.isArray(e.receipts),
    "Неизвестная схема кампании",
  );
  for (const k of [
    "items",
    "regions",
    "professions",
    "recipes",
    "ingredients",
    "loot",
    "projects",
    "stays",
    "solutions",
    "rewards",
    "sessions",
    "markets",
    "facilities",
    "craftProperties",
    "campUpgrades",
    "localServices",
    "contentPackages",
    "companyProjects",
    "companyEffects",
    "companionRequests",
  ])
    unique(e[k], k);
  for (const h of Object.values(e.profiles || {})) {
    integer(h.level, 1, 20);
    requireThat(
      typeof h.wallet === "number" &&
        Number.isFinite(h.wallet) &&
        h.wallet >= 0,
      "Неверный баланс кошелька",
    );
    for (const k of Object.keys(stats)) integer(h.stats[k], 1, 30);
    for (const k of ["tools", "recipes", "professions"])
      requireThat(
        Array.isArray(h[k]) && h[k].every((v) => typeof v === "string"),
        "Недопустимый профиль",
      );
  }
  for (const p of e.projects || [])
    requireThat(
      Number.isFinite(p.left) &&
        p.left >= 0 &&
        p.left <= p.work &&
        ["active", "done", "cancelled", "failed"].includes(p.status),
      "Неверный остаток проекта",
    );
  requireThat(
    (e.stays || []).filter((t) => !t.closed).length <= 1,
    "Две активные стоянки",
  );
  for (const t of e.stays || []) {
    integer(t.hours, 1, 24);
    integer(t.days, 1, 3650);
    requireThat(t.regionMode == null || ["auto","manual"].includes(t.regionMode), "Неизвестный режим определения региона");
    for (const hours of Object.values(t.extraHours || {})) integer(hours,0,10000);
    for (const [hero,v] of Object.entries(t.spent))
      requireThat(
        Number.isFinite(v) && v >= 0 && v <= stayBudget(t,hero),
        "Превышен бюджет стоянки",
      );
  }
  if (e.progression) requireThat(progressionEnabled(raw),"Неизвестная версия развития компании");
  validateInventoryProgression(raw);
  validateCompanyProjects(raw);
  for (const item of e.items || []) {
    validateInventoryItem(item);
    validateEffects(item.effects);
    validateCollectiveUse(item.collective_use);
  }
  for (const prop of e.craftProperties || []) validateEffects(prop.mechanics);
  for (const upgrade of e.campUpgrades || []) validateCompanyUpgrade(upgrade);
  for (const row of e.companyEffects || []) {
    validateCollectiveUse({until:row.until,uses:row.ended && row.uses === 0 ? 1 : row.uses});
    if (!row.ended) byId(e.items,row.item_id);
    validateEffects(row.effects);
  }
  validateTradeCatalog(raw);
  for (const [service, tier] of Object.entries(e.facilityTiers || {})) {
    requireThat(productionServices.includes(service), "Неизвестное сооружение");
    integer(tier, 2, 3);
  }
  for (const stay of e.stays || []) {
    for (const [service, rental] of Object.entries(stay.rentals || {})) {
      requireThat(productionServices.includes(service) && rental.node_id === stay.location &&
        raw.nodes.some((node) => node.id === rental.node_id && node.type === "city"), "Неверная аренда");
      integer(rental.tier, 1, 3);
      tradeMoney(rental.cost);
    }
  }
  for (const item of e.items || [])
    if (item.blueprint_recipe_id)
      requireThat((e.recipes || []).some((row) => row.id === item.blueprint_recipe_id), "Рецепт чертежа не найден");
  for (const quest of raw.contracts || []) if (quest.type === "local") {
    if (quest.cost_gold != null) integer(quest.cost_gold, 0);
    if (quest.cost_item_id) {
      integer(quest.cost_quantity, 1);
      requireThat((e.items || []).some((row) => row.id === quest.cost_item_id), "Предмет для поручения не найден");
    }
  }
  for (const request of pendingErrands(raw)) {
    requireThat((raw.company.members || []).some((hero) => hero.id === request.hero) &&
      Array.isArray(request.resolution?.rewards), "Некорректное ожидающее поручение");
    for (const reward of request.resolution.rewards) validateErrandReward(raw, reward);
  }
  const packageKeys = new Set();
  for (const pack of e.contentPackages || []) {
    contentMetadata(pack);
    requireThat(Array.isArray(pack.records), "Неверный реестр контента");
    for (const row of pack.records) {
      requireThat(Object.hasOwn(tables, row.table) && validId(row.id), "Неверная запись реестра контента");
      requireThat(row.manual == null || Array.isArray(row.manual) && row.manual.every(validId),
        "Некорректные отметки правок контента");
      const key = catalogIdentity(row.table, row.id);
      requireThat(!packageKeys.has(key), "Запись указана в нескольких пакетах");
      packageKeys.add(key);
    }
  }
  checkPackageGraph(e.contentPackages || []);
  const receipts = new Set();
  for (const r of e.receipts) {
    requireThat(
      typeof r.key === "string" && !receipts.has(r.key),
      "Дубликат операции в журнале",
    );
    receipts.add(r.key);
  }
}
const normalizeEngine = normalize;
normalize = function (raw) {
  validateBackup(raw);
  const state = normalizeEngine(raw);
  refreshStayRegion(state);
  return state;
};
