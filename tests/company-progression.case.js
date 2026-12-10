{
  const master = {role:"master",nick:"gm"};
  const player = {role:"player",nick:"p",heroes:["h"]};
  const source = migrate({version:1,nodes:[{id:"village",name:"Посёлок",type:"city",visibility:"known",regionId:"valley"}],
    routes:[],factions:[],contracts:[{id:"errand",conditions:{profession:"leather"}}],journal:[],portal:{people:[],achievements:[]},
    company:{day:1,year:27,gold:100,location:"village",members:[{id:"h"},{id:"other"}],inventory:[],talents:{}}});
  const e = economy(source), h = profile(source,"h");
  Object.assign(h,{professionSetup:true,professionsLimited:true,professions:["tailor","leather","skinning"],
    tools:["Инструменты кожевника"],trained:{tailor:2,leather:4},recipes:["custom-jewel"],wallet:20});
  e.recipes.push({id:"custom-jewel",name:"Амулет",profession_id:"jewelry",item_id:"pendant",rank:2});
  e.items.push({id:"pendant",name:"Амулет",category:"Магические предметы",quality:"common",value_gp:1});
  e.regions.push({id:"valley",name:"Долина",dc:10,tier:1});
  const regular = {region_id:"valley",weight:1,min_quantity:1,max_quantity:1,min_margin:0,stock:20};
  for (const [id,profession_id,activity,harvest_kind] of [
    ["branch",undefined,"forage",undefined],["meat","hunt",undefined,"meat"],["hide","hunt",undefined,"hide"],
    ["pelt","skinning",undefined,"hide"],
  ]) {
    e.items.push({id,name:id,category:"Материалы",quality:"common",value_gp:1});
    e.loot.push({id,...regular,item_id:id,profession_id,activity,harvest_kind});
  }
  assert.equal(progressionPlan(source).report.jewelry[0].id,"custom-jewel");
  assert.throws(() => applyCommand(source,player,"progressionMigrate",{jewelry:{}},"forbidden"),/Недостаточно прав/);
  let state = applyCommand(source,master,"progressionMigrate",{jewelry:{"custom-jewel":"enchanting"}},"migration");
  assert.equal(state.engine.professions.filter((row) => !row.archived).length,11);
  assert.equal(profile(state,"h").trained.tailor,4);
  assert.equal(profile(state,"h").professions.join(","),"tailor,hunt");
  assert.equal(profile(state,"h").recipes[0],"custom-jewel");
  assert.equal(state.engine.recipes[0].profession_id,"enchanting");
  assert.equal(state.contracts[0].conditions.profession,"tailor");
  assert.equal(state.engine.loot.at(-1).activity,"carcass");
  assert.throws(() => applyCommand(state,master,"progressionMigrate",{jewelry:{}},"again"),/уже включено/);
  assert.throws(() => applyCommand(state,player,"profile",{hero:"h",value:{...profile(state,"h"),professions:["mining"]}},"edit"),/наставника/);
  state = applyCommand(state,master,"stay",{location:"village",days:1,hours:20,services:["Наставник"]},"new-stay");
  state = applyCommand(state,player,"studyProfession",{hero:"h",profession:"mining"},"learn");
  assert.equal(profile(state,"h").professions.length,3);
  assert.throws(() => applyCommand(state,player,"studyProfession",{hero:"h",profession:"mining"},"learn-again"));
  assert.equal(gatheringDetails(state,{hero:"other",profession:"forage"}).hours,2);
  const roll = (sides) => sides === 20 ? 20 : 1;
  for (let i=0;i<2;i++) gather(state,{hero:"other",profession:"forage"},roll);
  assert.equal(remaining(state,"other"),16);
  assert.throws(() => gather(state,{hero:"other",profession:"forage"},roll),/Попытки/);
  gather(state,{hero:"h",profession:"hunt"},roll);
  const stay = currentStay(state);
  assert.equal(stay.history.at(-1).loot.map((row) => row.item_id).join(","),"meat,hide");
  assert(!stay.carcasses?.length);
  stay.carcasses = [{id:"special",kind:"beast",cr:2}];
  gather(state,{hero:"h",profession:"skinning",carcass:"special"},roll);
  assert(stay.carcasses[0].used);
  assert.throws(() => gather(state,{hero:"h",profession:"skinning",carcass:"special"},roll),/Туша/);
  const pack = planImport(state,{recipes:[{id:"old-recipe",name:"Кожаный ремень",item_id:"pelt",
    profession_id:"leather",hours:1,quantity:1,rank:2}]},"update");
  assert.equal(pack.count.errors,0,pack.issues.join(","));
  assert.equal(pack.next.engine.recipes.at(-1).profession_id,"tailor");
}
{
  const master = {role:"master",nick:"gm"}, hero = "legacy";
  const s = migrate({version:1,nodes:[],routes:[],factions:[],contracts:[],portal:{},journal:[],
    company:{gold:0,members:[{id:hero}],inventory:[],talents:{}}});
  const old = profile(s,hero);
  Object.assign(old,{professions:["leather","hunt","fishing","mining"],tools:["Инструменты каменщика"],
    trained:{leather:4},recipes:["old-recipe"]});
  const imported = JSON.parse(JSON.stringify(s));
  validateBackup(imported);
  const unchanged = applyCommand(imported,master,"profile",{hero,value:{...old,race:"Дворф"}},"edit-old");
  assert.equal(profile(unchanged,hero).professionsLimited,false);
  assert(eligibleProfession(unchanged,profile(unchanged,hero),"hunt"));
  const migrated = applyCommand(unchanged,master,"progressionMigrate",{jewelry:{}},"move-old");
  const result = profile(migrated,hero);
  assert.equal(result.professions.join(","),"tailor,hunt,fishing,mining,smithing");
  assert.equal(result.trained.tailor,4);
  assert.equal(result.recipes[0],"old-recipe");
  validateBackup(JSON.parse(JSON.stringify(migrated)));
}
{
  const gm = {role:"master",nick:"gm"}, captain = {role:"captain",nick:"cap",heroes:["smith"],travel:false};
  const weaver = {role:"player",nick:"other",heroes:["weaver"]};
  const id = (suffix) => "demo-prog-"+suffix;
  let s = migrate({version:1,nodes:[],routes:[],factions:[],contracts:[],portal:{people:[],achievements:[]},journal:[],
    company:{name:"Тест",day:1,year:27,gold:100,location:"",members:[{id:"smith"},{id:"weaver"}],inventory:[],talents:{}}});
  economy(s);
  Object.assign(profile(s,"smith"),{professionsLimited:true,professions:["mining","smithing","engineering","hunt","cooking"]});
  Object.assign(profile(s,"weaver"),{professionsLimited:true,professions:["tailor"]});
  for (const [hero,profs] of [["smith",["mining","smithing","engineering","hunt","cooking"]],["weaver",["tailor"]]])
    profile(s,hero).tools = profs.flatMap((p) => byId(s.engine.professions,p).tools);
  let sequence = 0;
  function run(who,name,args) { s = applyCommand(s,who,name,args,"progression-"+(++sequence)); }
  run(gm,"progressionMigrate",{jewelry:{}});
  run(gm,"contentImport",{pack:companyProgressionFixture});
  assert.equal(resourceAvailabilityReport(s).length,0);
  run(gm,"stay",{location:id("camp"),days:1,hours:24});
  const firstStay = currentStay(s).id;
  const die = (n) => n === 20 ? 20 : 1;
  for (const profession of ["forage","mining","hunt"]) gather(s,{hero:"smith",profession},die);
  gather(s,{hero:"weaver",profession:"forage"},(n) => n === 20 ? 20 : Math.min(n,2));
  assert.throws(() => applyCommand(s,weaver,"campStart",{target:id("artel")},"player-start"),/Недостаточно прав/);
  const craf = (who,hero,recipe,qty) => run(who,"craft",{hero,recipe:id("make-"+recipe),qty});
  craf(captain,"smith","plank",2);
  craf(weaver,"weaver","thread",2);
  craf(weaver,"weaver","satchel",1);
  let satchel = s.company.inventory.find((row) => row.item_id === id("satchel"));
  assert.equal(inventoryTotals(s,"member:weaver").limit,16);
  run(weaver,"inventoryInstall",{hero:"weaver",stack:satchel.id});
  assert.equal(inventoryTotals(s,"member:weaver").limit,22);
  assert.throws(() => applyCommand(s,weaver,"transfer",{hero:"weaver",stack:satchel.id,qty:1},"transfer-installed"),/Снимите/);
  run(captain,"quest",{hero:"smith",quest:id("errand"),option:id("dowels")});
  const plan = s.company.inventory.find((row) => row.item_id === id("smith-plan"));
  run(captain,"learnBlueprint",{hero:"smith",stack:plan.id});
  assert(profile(s,"smith").recipes.includes(id("make-spikes")));
  craf(captain,"smith","spikes",1);
  const before = s.company.gold;
  run(captain,"campStart",{target:id("artel")});
  assert.equal(s.company.gold,before-10);
  let project = companyProjects(s)[0];
  for (const material of ["plank","spikes"]) {
    const row = s.company.inventory.find((row) => row.item_id === id(material));
    run(captain,"campMaterials",{hero:"smith",project:project.id,stack:row.id,qty:material === "plank" ? 2 : 1});
  }
  run(captain,"campWork",{hero:"smith",project:project.id,hours:1});
  assert.equal(companyProjects(s)[0].left,2);
  run(gm,"closeStay",{});
  run(gm,"stay",{location:id("camp"),days:1,hours:24});
  assert.notEqual(currentStay(s).id,firstStay);
  run(weaver,"campWork",{hero:"weaver",project:project.id,hours:2});
  assert.equal(companyProjects(s)[0].status,"done");
  assert(s.company.talents[id("artel")]);
  assert(recipeAccessEffect(s,"smith",byId(s.engine.recipes,id("make-chest"))));
  assert.throws(() => applyCommand(s,captain,"campWork",{hero:"smith",project:project.id,hours:1},"repeat"),/не доступен/);
  // A second stage can be cancelled and return the reserved unique wagon item.
  gather(s,{hero:"smith",profession:"forage"},die);
  craf(captain,"smith","plank",3);
  craf(captain,"smith","spikes",1);
  craf(captain,"smith","crate",1);
  run(captain,"transfer",{hero:"smith",stack:s.company.inventory.find((row) => row.item_id === id("crate")).id,qty:1});
  const bankBefore = s.company.gold;
  run(captain,"campStart",{target:id("yard")});
  const stage = companyProjects(s).at(-1);
  assert.equal(stage.reserve[0].item_id,id("crate"));
  run(captain,"campStatus",{project:stage.id,status:"paused"});
  assert.equal(companyProjects(s).at(-1).status,"paused");
  run(captain,"campStatus",{project:stage.id,status:"cancelled"});
  assert.equal(s.company.gold,bankBefore);
  let crate = s.company.inventory.find((row) => row.item_id === id("crate"));
  run(captain,"inventoryInstall",{stack:crate.id});
  assert.equal(inventoryTotals(s,"").limit,108);
  craf(captain,"smith","meal",1);
  const meal = s.company.inventory.find((row) => row.item_id === id("meal"));
  run(captain,"transfer",{hero:"smith",stack:meal.id,qty:1});
  run(captain,"useCompanyItem",{stack:s.company.inventory.find((row) => row.item_id === id("meal")).id});
  assert.equal(effectValue(activeProgressionEffects(s,{hero:"smith",skill:"Выживание"},["check"]),"check"),1);
  run(gm,"closeStay",{});
  assert(s.engine.companyEffects[0].ended);
  run(gm,"campUnlock",{target:"Удобные палатки"});
  run(gm,"stay",{location:id("camp"),days:1,hours:8});
  assert.equal(remaining(s,"smith"),12);
  assert.equal(remaining(s,"weaver"),12);
  const coat = id("winter-coat");
  run(gm,"grantCatalogItem",{item:coat,hero:"weaver",qty:1});
  assert.equal(effectValue(activeProgressionEffects(s,{hero:"weaver",skill:"Выживание"},["check"]),"check"),0);
  run(weaver,"inventoryInstall",{hero:"weaver",stack:s.company.inventory.find((row) => row.item_id === coat).id});
  assert.equal(effectValue(activeProgressionEffects(s,{hero:"weaver",skill:"Выживание"},["check"]),"check"),2);
  // Forced reward is queued when it would worsen an over-capacity save.
  s.engine.progression.inventory = {...inventoryRules(s),personal:1};
  run(gm,"grantCatalogItem",{item:id("wood"),hero:"weaver",qty:160});
  const queued = s.company.inventory.find((row) => row.pending && row.item_id === id("wood"));
  assert(queued);
  assert.equal(inventorySlots(s,queued,45),3);
  assert.throws(() => applyCommand(s,weaver,"claimInventory",{hero:"weaver",stack:queued.id,qty:160},"overfull"),/Недостаточно места/);
  assert.throws(() => applyCommand(s,weaver,"transfer",{hero:"weaver",stack:queued.id,qty:1},"pending"),/примите выдачу/);
  assert.equal(tradeStock(s,id("wood"),"member:weaver").some((row) => row.id === queued.id),false);
  run(weaver,"claimInventory",{hero:"weaver",stack:queued.id,qty:1});
  assert.equal(s.company.inventory.find((row) => row.id === queued.id).qty,159);
  s.engine.regions.find((row) => row.id === id("hollow")).climate_tags = ["hot"];
  const warm = activeProgressionEffects(s,{hero:"weaver",skill:"Выживание"},["check","disadvantage"]);
  assert.equal(effectValue(warm,"check"),0);
  assert(warm.some((effect) => effect.kind === "disadvantage"));
  const both = progressionCheck(profile(s,"weaver"),{stat:"wis",mode:"adv",dc:10},warm);
  assert.equal(ability(both.actor,both.modifiers,() => 16).raw.length,1);
  validateBackup(JSON.parse(JSON.stringify(s)));
}
