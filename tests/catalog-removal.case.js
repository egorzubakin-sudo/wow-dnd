{
  const master = {role:"master",nick:"gm"}, player = {role:"player",heroes:["h"]};
  const make = (id,name) => ({id,name,category:"Материалы",quality:"common",value_gp:1});
  const demo = {
    format:"atlas-content",schemaVersion:1,id:"demo.removal",name:"Пакет удаления",description:"Проверка",
    author:"Атлас",version:"1.0.0",dependencies:[],sources:[{origin:"demo"}],
    tables:{items:[make("removal-metal","Руда"),make("removal-bar","Слиток")],
      recipes:[{id:"removal-smelt",name:"Переплавка",profession_id:"smithing",item_id:"removal-bar",hours:2,rank:2,quantity:1}],
      ingredients:[{id:"removal-line",recipe_id:"removal-smelt",item_id:"removal-metal",quantity:1}]},
  };
  let state = migrate({version:1,nodes:[],routes:[],contracts:[],factions:[],portal:{},
    company:{day:1,year:27,gold:20,members:[{id:"h"}],inventory:[]}});
  let serial = 0;
  function run(name,payload,actor=master) {
    state = applyCommand(state,actor,name,payload,"remove-"+(++serial));
  }
  const target = {packageId:demo.id};
  run("contentImport",{pack:demo});
  run("import",{mode:"new",pack:{items:[make("kept","Оставить")]}});
  assert.throws(() => run("catalogRemove",target,player),/прав/);
  const alone = {entries:[{table:"items",id:"removal-metal"}]};
  assert.match(planCatalogRemoval(state,alone).issues.join("\n"), /removal-line/);
  assert.throws(() => run("catalogRemove",alone),/removal-line/);
  const dependent = {...demo,id:"demo.dependent",dependencies:[{id:demo.id,minVersion:"1.0.0"}],
    tables:{items:[make("other","Чужая запись")]}};
  run("contentImport",{pack:dependent});
  assert.throws(() => run("catalogRemove",target),/Зависимости пакетов/);
  run("catalogRemove",{packageId:dependent.id});
  run("contentArchive",{id:demo.id});
  const inventory = structuredClone(state);
  deposit(inventory,"removal-metal","member:h",1);
  assert.match(planCatalogRemoval(inventory,target).issues.join("\n"),/инвентаре/);
  profile(inventory,"h").recipes.push("removal-smelt");
  assert.match(planCatalogRemoval(inventory,target).issues.join("\n"),/Рецепты героя/);
  assert.equal(planCatalogRemoval(state,target).changes.filter((r) => r.change === "remove").length,4);
  run("catalogRemove",target);
  assert.equal(state.engine.contentPackages.length,0);
  assert.deepEqual(Array.from(state.engine.items,(row)=>row.id),["kept"]);
  assert.equal(state.company.gold,20);
  run("contentImport",{pack:demo});
  run("catalogRemove",{...target,registrationOnly:true});
  assert.equal(state.engine.contentPackages.length,0);
  assert.equal(state.engine.recipes[0].id,"removal-smelt");
  const clean = {tables:["items","recipes","ingredients"]};
  run("catalogRemove",clean);
  assert.equal(state.engine.items.length,0);
  assert.equal(state.engine.recipes.length,0);
  assert.equal(state.engine.ingredients.length,0);
}
