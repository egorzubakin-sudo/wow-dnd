{
  const master = { role: "master", nick: "gm" };
  const campaign = migrate({
    version: 1, company: {
      day: 2, year: 27, gold: 42, members: [{ id: "hero" }], inventory: [],
    },
    nodes: [], routes: [], factions: [], contracts: [], portal: {},
  });
  const resource = { id: "field-sample", name: "Образец", category: "Материалы", quality: "common", value_gp: 1 };
  const loot = (id, profession_id) => ({
    id, profession_id, region_id: "field", item_id: resource.id,
    weight: 1, min_quantity: 1, max_quantity: 2, min_margin: 0, stock: 8,
  });
  const pack = (id, tables, dependencies = []) => ({
    format: "atlas-content", schemaVersion: 1, id, version: "1.0.0",
    name: id, author: "Атлас", description: "Проверка импорта", sources: [{ origin: "demo" }],
    dependencies, tables,
  });
  const hunting = pack("field-hunt", {
    regions: [{ id: "field", name: "Угодья", dc: 10 }],
    items: [resource], hunting: [loot("meadow-hunt", "hunt")],
  });
  const dependsOnHunt = [{ id: hunting.id, minVersion: "1.0.0" }];
  const fishing = pack("field-fish", { fishing: [loot("pond-fish", "fishing")] }, dependsOnHunt);
  const archaeology = pack("field-dig", { archaeology: [loot("ruins-dig", "archaeology")] }, dependsOnHunt);
  const install = (state, pack) => applyCommand(state, master, "contentImport", { pack }, "install-" + pack.id);

  let saved = install(campaign, hunting);
  byId(saved.engine.loot, "meadow-hunt").stock = 3;
  deposit(saved, resource.id, "member:hero", 2);
  const snapshot = JSON.stringify(saved.company);
  const firstEntry = JSON.stringify(saved.engine.contentPackages[0]);
  const firstReceipt = JSON.stringify(saved.engine.receipts[0]);
  saved = JSON.parse(JSON.stringify(saved));

  const undeclared = contentPlan(saved, { ...fishing, dependencies: [] });
  assert(undeclared.issues.some((issue) => issue.includes("нужна явная зависимость field-hunt")));
  assert.throws(() => contentPlan(saved, { ...fishing, dependencies: [{ id: "missing-pack", minVersion: "1.0.0" }] }),
    /Не хватает зависимости missing-pack/);

  saved = install(saved, fishing);
  saved = install(saved, archaeology);
  validateBackup(saved);
  assert.equal(JSON.stringify(saved.company), snapshot);
  assert.equal(JSON.stringify(saved.engine.contentPackages[0]), firstEntry);
  assert.equal(JSON.stringify(saved.engine.receipts[0]), firstReceipt);
  assert.equal(saved.engine.contentPackages.map((row) => row.id).join(","), "field-hunt,field-fish,field-dig");
  assert.equal(byId(saved.engine.loot, "meadow-hunt").stock, 3);
  assert.equal(saved.engine.maps, undefined);
  for (const [table, id] of [["hunting", "meadow-hunt"], ["fishing", "pond-fish"], ["archaeology", "ruins-dig"]]) {
    assert(records(saved, table).some((row) => row.id === id));
    const removal = planImport(saved, { [table]: [] }, "replace");
    assert(removal.issues.some((issue) => issue.includes("Используется отсутствующий ID " + id)));
  }
  const corrupted = structuredClone(saved);
  corrupted.engine.contentPackages[0].records.push({ table: "unknown-loot", id: "phantom" });
  const change = { news: [{ id: "bulletin", title: "Вести" }] };
  assert(planImport(corrupted, change, "update").issues.some((issue) =>
    issue.includes("Запись пакета field-hunt") && issue.includes("Неизвестный справочник unknown-loot")));
  assert.throws(() => contentPlan(corrupted, pack("field-bulletin", change)), /Неизвестный справочник unknown-loot/);
  assert.throws(() => planImport(saved, { "unknown-loot": [] }, "update"), /Неизвестный справочник unknown-loot/);
}
