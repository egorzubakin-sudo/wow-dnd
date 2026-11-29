register("catalogEdit","master",(s,p) => {
  requireThat(Object.hasOwn(tables,p.table) && Array.isArray(p.rows) && p.rows.length &&
    ["new","update"].includes(p.mode), "Проверьте изменения справочника");
  if (p.mode === "new") requireThat(p.rows.every((row) => !row.original),
    "Книжные записи добавляются из справочного пакета");
  if (p.mode === "update") {
    const ids = new Set(records(s,p.table).map((row) => row.id));
    requireThat(p.rows.every((row) => ids.has(row.id)), "Запись уже отсутствует");
  }
  const pack = {[p.table]:p.rows};
  let removal;
  if (p.ingredients != null) {
    requireThat(tables[p.table][1] === "engine.recipes" && p.rows.length === 1 &&
      Array.isArray(p.ingredients) && p.ingredients.length <= 100, "Проверьте ингредиенты");
    const id = p.rows[0].id, all = s.engine.ingredients || [];
    const previous = new Map(all.filter((row) => row.recipe_id === id).map((row) => [row.id,row]));
    const seen = new Set();
    pack.ingredients = p.ingredients.map((line) => {
      requireThat(!seen.has(line.item_id) && (!line.id || previous.has(line.id)), "Повтор или чужой ингредиент");
      seen.add(line.item_id);
      return {...line,id:line.id || crypto.randomUUID(),recipe_id:id};
    });
    const kept = new Set(pack.ingredients.map((row) => row.id));
    const removed = [...previous.keys()].filter((id) => !kept.has(id));
    if (removed.length) removal = {entries:removed.map((id) => ({table:"ingredients",id}))};
  }
  const plan = planImport(s,pack,p.mode,{manual:true,removal});
  requireThat(!plan.count.errors,plan.issues.join("\n"));
  Object.assign(s,plan.next);
});
