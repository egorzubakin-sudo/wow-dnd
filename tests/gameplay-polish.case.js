{
  const gm = {role:"master",nick:"gm"};
  const player = {role:"player",nick:"player",heroes:["hero"]};
  let s = migrate({
    version:1, nodes:[{id:"a",name:"Брод",x:.2,y:.2,visibility:"known"}], routes:[], factions:[],
    contracts:[], portal:{people:[],achievements:[]}, journal:[],
    company:{location:"a",day:1,year:27,gold:0,members:[{id:"hero"},{id:"other"}],inventory:[],talents:{}},
  });
  let serial = 0;
  function run(name,payload,actor=gm) {
    s = applyCommand(s,actor,name,payload,"polish-"+(++serial));
  }
  const w = [[.1,.1],[.4,.1],[.4,.4],[.1,.4]], e = adventure(s);
  e.regions.push({id:"ring",name:"Ближние холмы",dc:10,tier:1,points:w},
    {id:"far",name:"Дальние холмы",dc:10,tier:1,points:[[.5,.5],[.9,.5],[.9,.9],[.5,.9]]});
  mapData(s);
  run("stay",{location:"a",days:1,hours:8});
  assert.equal(currentStay(s).region,"ring");
  assert.equal(currentStay(s).regionMode,"auto");
  run("atlasPlacement",{map_id:"overview",node_id:"a",x:.6,y:.6});
  assert.equal(currentStay(s).region,"far");
  run("editStay",{location:"a",region:"ring",days:1,hours:8});
  run("atlasPlacement",{map_id:"overview",node_id:"a",x:.99,y:.99});
  assert.equal(currentStay(s).region,"ring");
  assert.equal(currentStay(s).regionMode,"manual");
  run("editStay",{location:"a",region:"",days:1,hours:8});
  assert.equal(currentStay(s).region,"");
  assert.throws(() => run("gather",{hero:"hero",profession:"mining"},player), /Регион стоянки не определён/);
  run("atlasPlacement",{map_id:"overview",node_id:"a",x:.2,y:.2});
  assert.equal(currentStay(s).region,"ring");
  const h = profile(s,"hero");
  h.tools = ["Инструменты каменщика"];
  h.professions = ["mining"];
  h.stats.str = 16;
  h.stats.wis = 8;
  for (const id of ["metal","stone","crystal"]) s.engine.items.push({
    id,name:id,category:"Материалы",quality:"common",value_gp:1,
  });
  const stock = {profession_id:"mining",region_id:"ring",weight:1,min_quantity:1,max_quantity:1,hours:2,dc:10,attempts:1};
  s.engine.loot.push(
    {...stock,id:"ordinary-metal",item_id:"metal",min_margin:0,stock:20},
    {...stock,id:"ordinary-stone",item_id:"stone",min_margin:0,stock:20},
    {...stock,id:"rare-crystal",item_id:"crystal",min_margin:5,stock:1,rare_chance:100},
  );
  gather(s,{hero:"hero",profession:"mining"},(sides) => sides === 20 ? 20 : 1);
  const result = gatheredResources(currentStay(s).history.at(-1));
  assert.deepEqual(Array.from(result,(r) => [r.item_id,r.qty]),[["metal",7],["stone",1],["crystal",1]]);
  assert.equal(s.engine.rolls[0].stat,"str");
  assert.equal(s.engine.rolls[0].attribute,3);
  assert.equal(remaining(s,"hero"),6);
  assert.equal(s.engine.loot.at(-1).stock,0);
  assert.throws(() => run("gather",{hero:"hero",profession:"mining"},player), /Попытки исчерпаны/);
  const limited = bulkGather([{item_id:"metal",weight:1,min_margin:0,stock:1}],{},
    {natural:13,total:14,success:true},10,(n)=>n);
  assert.equal(limited[0].qty,1);
  assert.equal(bulkGather(s.engine.loot,{no_failure_loot:true},{natural:1,total:4,success:false},10,()=>1).length,0);
  run("closeStay",{});
  run("atlasPlacement",{map_id:"overview",node_id:"a",x:.6,y:.6});
  assert.equal(s.engine.stays.at(-1).region,"ring");

  const demo = structuredClone(adventurePolishFixture);
  const invalid = structuredClone(demo);
  invalid.tables.solutions[0].quest_id = "missing";
  assert.match(contentPlan(s,invalid).issues.join(" "), /quest_id.*missing/);
  run("contentImport",{pack:demo});
  assert.equal(exportContentPack(s,demo.id).tables.solutions.length,4);
  assert.equal(exportContentPack(s,demo.id).tables.quests.length,2);
  const notice = s.contracts.find((q) => q.id === "demo.ford.notice");
  run("errand",{id:notice.id,type:"story",title:notice.title,hours:0,options:[]});
  assert.notEqual(s.contracts.find((q) => q.id === notice.id).type,"local");
  s.company.location = "demo.ford.place";
  s.engine.phase = "adventure";
  const quest = "demo.ford.watch", option = "demo.ford.signal";
  run("quest",{hero:"hero",quest,message:"Позвать дозор по имени"},player);
  assert.equal(pendingErrands(s,"hero")[0].message,"Позвать дозор по имени");
  assert.throws(() => run("quest",{hero:"other",quest,option}),/недоступно/);
  run("resolveCompanionRequest",{id:pendingErrands(s,"hero")[0].id,approve:false});
  run("quest",{hero:"other",quest,option});
  assert.equal(s.company.inventory.find((row) => row.item_id === "demo.ford.badge").owner,"");
  assert.equal(s.contracts.find((row) => row.id === quest).status,"done");
  assert.throws(() => run("quest",{hero:"other",quest,option}),/недоступно/);
  run("stay",{location:"demo.ford.place",days:1,hours:8});
  run("quest",{hero:"hero",quest:"demo.ford.lamps",option:"demo.ford.light"},player);
  assert.equal(remaining(s,"hero"),7);
  assert.equal(profile(s,"hero").wallet,2);
  validateBackup(JSON.parse(JSON.stringify(s)));
}
