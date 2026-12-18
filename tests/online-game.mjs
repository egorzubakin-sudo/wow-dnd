import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { initializeGame, gameView, mutateGame, applyAtlasViewDelta } from "../supabase/functions/atlas-play/engine.mjs";
import { gameHandler } from "../supabase/functions/atlas-play/handler.mjs";

const player="00000000-0000-0000-0000-000000000002";
const master="00000000-0000-0000-0000-000000000001";
const campaign="10000000-0000-0000-0000-000000000001";
const actors={
  [player]:{role:"player",name:"Игрок",nick:player,heroes:["hero"],travel:false},
  [master]:{role:"master",name:"Мастер",nick:master,heroes:[],travel:true},
};
const fixture={
  version:1, factions:[], routes:[], map:null, settings:{notes:"PRIVATE_SETTINGS"},
  nodes:[{id:"mine",x:.5,y:.5,name:"Шахта",visibility:"known",notes:"PRIVATE_NODE"},
    {id:"trap",name:"PRIVATE_TRAP",x:.3,y:.5,visibility:"hidden"}],
  company:{name:"Компания", day:1,year:27,location:"mine", gold:5,
    members:[{id:"hero",name:"Рудокоп",active:true},{id:"other",name:"Чужой",active:true}],
    inventory:[{id:"other-purse",item_id:"ore",owner:"member:other",name:"PRIVATE_PURSE",qty:2}],
  },
  portal:{news:[{id:"future",title:"PRIVATE_FUTURE",day:2,year:27}],
    achievements:[{id:"closed",title:"Готово",closed:true,body:"PRIVATE_CONDITION",grants:[]}]},
  contracts:[{id:"secret",title:"PRIVATE_CONTRACT",hidden:true}],
  journal:[{id:"secret",kind:"contract",title:"Публичное название",text:"PRIVATE_REWARD"}],
  engine:{schemaVersion:1,receipts:[],phase:"stay",
    profiles:{hero:{level:3,stats:{str:10,dex:10,con:10,int:10,wis:10,cha:10},
      skills:{"Выживание":1},tools:["Инструменты каменщика","Инструменты кузнеца"],
      professions:["mining","smithing"],recipes:[],bonus:0,wallet:10}},
    stays:[{id:"stay",name:"Стоянка",location:"mine",region:"region",start:1,days:1,hours:8,
      spent:{},history:[],showDC:false}],
    regions:[{id:"region",name:"Регион",tier:1,dc:0,notes:"PRIVATE_REGION"}],
    items:[{id:"ore",name:"Руда",category:"Материалы",quality:"common"},{id:"bar",name:"Слиток",category:"Материалы",quality:"common"}],
    recipes:[{id:"smith",name:"Слиток",item_id:"bar",profession_id:"smithing",hours:1,quantity:1,rank:1,basic:true}],
    ingredients:[{id:"material",recipe_id:"smith",item_id:"ore",quantity:1}],
    loot:[{id:"pit",region_id:"region",profession_id:"mining",item_id:"ore",weight:1,min_quantity:2,max_quantity:2,min_margin:0,hours:2,dc:0}],
  },
};
const access=(user,document=fixture,revision=1)=>({ actor:actors[user],document,revision,prefix:"campaign/import/",map_layout:true,share_map:true,portraits:{} });
const projection=gameView(initializeGame(fixture),access(player));
assert(!JSON.stringify(projection).includes("PRIVATE_"));
assert.equal(projection.nodes.length,1);
assert.equal(projection.engine.loot[0].dc,undefined);
assert.throws(()=>mutateGame(access(player),"tradeDonation",{hero:"other",amount:1},"bad"));
assert.throws(()=>mutateGame(access(player),"masterSave",{document:fixture},"bad"));
assert.throws(()=>mutateGame(access(player),"transfer",{hero:"hero",stack:"other-purse",qty:1},"bad"));

let document=structuredClone(fixture), revision=1;
const keys=new Set();
const transport=async (url,opts) => {
  const path=new URL(url).pathname;
  if(path==="/auth/v1/user"){
    const user=opts.headers.Authorization.slice(7);
    return actors[user]?Response.json({id:user}):new Response(null,{status:401});
  }
  assert.equal(opts.headers.Authorization,"Bearer fixture-service-role");
  if (path.startsWith("/storage/v1/object/")) return new Response(new Uint8Array([7,8,9]));
  const p=JSON.parse(opts.body);
  if(path.endsWith("atlas_game_read"))
    return p.p_campaign===campaign?Response.json(access(p.p_user,document,revision)):Response.json({}, {status:403});
  assert(path.endsWith("atlas_game_write"));
  if (keys.has(p.p_command)) return Response.json({status:"duplicate",revision});
  if (p.p_expected!==revision) return Response.json({status:"conflict",revision});
  keys.add(p.p_command);
  document=p.p_document;
  return Response.json({status:"saved",revision:++revision});
};
const handler=gameHandler({url:"https://fixture.example.test",serviceKey:"fixture-service-role"},transport);
const call=async (user,body) => {
  const response=await handler(new Request("https://fixture.example.test/functions/v1/atlas-play",{
    method:"POST",headers:{Authorization:"Bearer "+user},
    body:JSON.stringify({campaign,...body}),
  }));
  const bodyText = await response.text();
  return {status:response.status,data:JSON.parse(bodyText),bodyText};
};
const command=(name,payload,expected,key=crypto.randomUUID())=>({
  action:"command",request:crypto.randomUUID(),revision:expected,key,name,payload,
});
const gathered=await call(player,command("gather",{hero:"hero",profession:"mining"},1,"gather-once"));
assert.equal(gathered.status,200);
assert.equal(gathered.data.revision,2);
assert.equal(gathered.data.document.company.inventory.find(x=>x.item_id==="ore").qty,2);
assert(!JSON.stringify(gathered.data).includes("PRIVATE_"));
const stale=await call(player,command("craft",{hero:"hero",recipe:"smith",qty:1},1));
assert.equal(stale.data.conflict,true);
assert.equal(revision,2);
const duplicate=await call(player,command("gather",{hero:"hero",profession:"mining"},2,"gather-once"));
assert.equal(duplicate.data.revision,2);
const crafted=await call(player,command("craft",{hero:"hero",recipe:"smith",qty:1},2));
assert.equal(crafted.status,200);
assert.equal(crafted.data.document.company.inventory.find(x=>x.item_id==="bar").qty,1);
assert.equal(crafted.data.document.engine.stays[0].spent.hero,3);
assert.equal((await call(master,{action:"state"})).data.document.company.inventory.find(x=>x.item_id==="bar").qty,1);
const bad=await call(player,command("masterSave",{document:fixture},3));
assert.equal(bad.status,422);
assert.equal((await call("invalid",{action:"state"})).status,401);
assert.equal((await call(player,{action:"state",campaign:"10000000-0000-0000-0000-000000000002"})).status,403);

const concurrent=await Promise.all([
  call(player,command("rest",{hero:"hero",hours:1},3)),
  call(player,command("rest",{hero:"hero",hours:1},3)),
]);
assert.equal(concurrent.filter((entry)=>entry.data.conflict).length,1);
assert.equal(document.engine.stays[0].spent.hero,4);
const masterSnapshot=structuredClone(document);
masterSnapshot.company.notes="Правка мастера";
const updated=await call(master,command("masterSave",{document:masterSnapshot},revision));
assert.equal(updated.status,200);
assert.equal(updated.data.document.company.notes,"Правка мастера");
assert.equal(updated.data.document.engine.stays[0].spent.hero,4);

const forgedGrant=await call(player,command("grantCatalogItem",{item:"bar",hero:"hero",qty:100},revision));
assert.equal(forgedGrant.status,422);
const otherHeroGrant=mutateGame(access(master,document,revision),"grantCatalogItem",{item:"bar",hero:"other",qty:3},"gm-grant");
assert.equal(otherHeroGrant.company.inventory.find((x)=>x.item_id==="bar"&&x.owner==="member:other").qty,3);
const playerWithGrant=gameView(otherHeroGrant,access(player));
assert(!playerWithGrant.company.inventory.some((x)=>x.owner==="member:other"));
assert(!playerWithGrant.journal.some((row)=>row.title.startsWith("Выдача:")));
console.log("Shared game permissions, gathering, crafting, visibility, and concurrency passed");

document.engine.maps=[
  {id:"overview",name:"Азерот",kind:"world"},
  {id:"kalimdor",name:"Калимдор",kind:"continent",shared:true,image:"atlas-storage:v1:"+"a".repeat(64)+".png",width:1,height:1},
  {id:"private",name:"PRIVATE_MAP",kind:"region",shared:false},
  {id:"child",name:"PRIVATE_CHILD",kind:"local",parent_id:"private",shared:true},
];
document.engine.mapPlacements=[
  {id:"mine-root",map_id:"overview",node_id:"mine",x:.4,y:.4,hidden:true},
  {id:"mine-map",map_id:"kalimdor",node_id:"mine",x:.5,y:.5,child_id:"private"},
  {id:"trap-map",map_id:"kalimdor",node_id:"trap",x:.6,y:.7},
];
const publicChart=await call(player,{action:"state"});
assert.equal(publicChart.data.mapLayout,true);
assert(!JSON.stringify(publicChart.data).includes("PRIVATE_"));
assert.deepEqual(publicChart.data.document.engine.maps.map(row=>row.id),["overview","kalimdor"]);
assert.equal(publicChart.data.document.nodes[0].x,0);
assert.deepEqual(publicChart.data.document.engine.mapPlacements.map(row=>row.id),["mine-map"]);
assert.equal(publicChart.data.document.engine.mapPlacements[0].child_id,undefined);
assert.equal((await call(player,{action:"mapImage",sheet:"private"})).status,404);
const mediaResponse=await handler(new Request("https://fixture.example.test/functions/v1/atlas-play",{
  method:"POST",headers:{Authorization:"Bearer "+player},
  body:JSON.stringify({campaign,action:"mapImage",sheet:"kalimdor"}),
}));
assert.equal(mediaResponse.status,200);
assert.equal(mediaResponse.headers.get("content-type"),"application/octet-stream");
assert.deepEqual([...new Uint8Array(await mediaResponse.arrayBuffer())],[7,8,9]);

{
  document = structuredClone(fixture);
  document.engine.recipes[0].basic = false;
  document.contracts.push({id:"lesson",type:"local",title:"Урок",status:"available",hours:1,location:"mine"});
  document.engine.solutions = [
    {id:"ask",quest_id:"lesson",name:"Записаться",mode:"master",success:"PRIVATE_OUTCOME"},
    {id:"secret-option",quest_id:"lesson",name:"PRIVATE_OPTION",mode:"certain",hidden:true},
  ];
  document.engine.rewards = [{id:"receipt",solution_id:"ask",type:"recipe",recipe_id:"smith",when:"success"}];
  const forbidden = await call(player,command("quest",{hero:"hero",quest:"lesson",option:"secret-option"},revision));
  assert.equal(forbidden.status,422);
  const queued = await call(player,command("quest",{hero:"hero",quest:"lesson",option:"ask"},revision));
  assert.equal(queued.status,200);
  const pending = queued.data.document.engine.companionRequests[0];
  assert.equal(pending.status,"pending");
  assert.equal(pending.resolution,undefined);
  assert(!JSON.stringify(queued.data).includes("PRIVATE_"));
  assert(!queued.data.document.engine.profiles.hero.recipes.includes("smith"));
  assert.equal(queued.data.document.engine.completions.length,0);
  assert.equal((await call(player,command("resolveCompanionRequest",{id:pending.id,approve:true},revision))).status,422);
  const verdict = {id:pending.id,approve:true,result:"Обучение закончено"};
  const first = await call(master,command("resolveCompanionRequest",verdict,revision,"approve-once"));
  assert.equal(first.status,200);
  assert.equal((await call(master,command("resolveCompanionRequest",verdict,revision))).status,422);
  const received = (await call(player,{action:"state"})).data.document;
  assert.equal(received.engine.completions.length,1);
  assert.equal(received.engine.completions[0].result,verdict.result);
  assert.equal(received.engine.companionRequests[0].result,verdict.result);
  assert(received.engine.profiles.hero.recipes.includes("smith"));
}

{
  document = structuredClone(fixture);
  delete document.engine.stays[0].region;
  document.nodes[0].regionId = "region";
  document.engine.loot[0].gathering_profile = "bulk";
  document.engine.loot[0].stock = 10;
  document.engine.items.push({id:"stone",name:"Камень",category:"Материалы",quality:"common"});
  document.engine.loot.push({...document.engine.loot[0],id:"gravel",item_id:"stone"});
  const gathered = await call(player,command("gather",{hero:"hero",profession:"mining"},revision));
  assert.equal(gathered.status,200);
  const engine = gathered.data.document.engine;
  assert.equal(engine.stays[0].regionMode,"auto");
  assert.equal(engine.stays[0].region,"region");
  assert.equal(engine.stays[0].history.at(-1).loot.length,2);
  assert.equal(engine.rolls[0].stat,"str");
  assert.equal(engine.rolls[0].dc,undefined);

  document.engine.stays[0].closed = true;
  document.engine.phase = "adventure";
  document.contracts.push({id:"watch",title:"Дозор",location:"mine",status:"available",recipient:"company"});
  document.engine.solutions = [{id:"signal",quest_id:"watch",name:"Подать сигнал",mode:"certain",success:"Дозор ответил"}];
  document.engine.rewards = [
    {id:"gold",solution_id:"signal",when:"success",type:"gold",amount:3,recipient:"company"},
    {id:"secret-gold",solution_id:"signal",when:"success",type:"gold",amount:7,recipient:"hero",secret:true},
  ];
  const attempt = {hero:"hero",quest:"watch",option:"signal"};
  const result = await call(player,command("quest",attempt,revision,"signal-once"));
  assert.equal(result.status,200);
  assert.equal(result.data.document.company.gold,8);
  assert.deepEqual(result.data.document.engine.completions.at(-1).rewards,[{type:"gold",amount:3,recipient:"company"}]);
  assert.equal((await call(player,command("quest",attempt,revision,"signal-once"))).status,200);
  assert.equal((await call(player,command("quest",attempt,revision))).status,422);
  assert.equal(document.company.gold,8);
}

{
  const rules = JSON.parse(readFileSync("data/rules.json", "utf8"));
  const expected = {mining:12,herbalism:12,fishing:8,hunt:12,skinning:6,archaeology:6};
  for (const [profession, count] of Object.entries(expected)) {
    document = structuredClone(fixture);
    const t = document.engine.stays[0], h = document.engine.profiles.hero;
    h.tools = rules.professions.find((row) => row.id === profession).tools || [];
    h.level = 20;
    h.professions = [profession];
    h.skills = {};
    h.bonus = 30;
    h.professionsLimited = true;
    const skill = rules.professions.find((row) => row.id === profession).skill;
    if (skill) h.skills[skill] = 1;
    const row = {region_id:"region",profession_id:profession,item_id:"ore",weight:1,
      min_quantity:1,max_quantity:1,min_margin:0,dc:0,stock:20,hours:1,attempts:1};
    document.engine.loot = [{...row,id:"legacy-normal"},
      {...row,id:"legacy-rare",item_id:"bar",min_margin:5,rare_chance:100,stock:2}];
    if (profession === "fishing") {
      document.engine.items.push({id:"treasure",name:"Сундук",category:"Прочее",quality:"rare"});
      document.engine.loot[0].treasure_id = "treasure";
    }
    if (profession === "skinning") t.carcasses = [{id:"beast",cr:1,kind:"beast"}];
    const payload = {hero:"hero",profession,...(profession === "skinning" ? {carcass:"beast"} : {})};
    const deterministic = Math.random;
    let output;
    try {
      Math.random = () => .999999;
      output = await call(player,command("gather",payload,revision,"hotfix-"+profession));
    } finally { Math.random = deterministic; }
    assert.equal(output.status,200,profession);
    const visible = output.data.document;
    const result = visible.engine.stays[0].history.at(-1).loot;
    assert.equal(result.filter((line) => !line.rare).reduce((sum,line) => sum+line.qty,0),count,profession);
    assert.equal(visible.engine.rolls.length,1);
    assert.equal(visible.engine.rolls[0].dc,undefined);
    if (profession === "archaeology") assert(result.some((line) => line.item_id === "magic-fragment-region"));
    if (profession === "fishing") assert(result.some((line) => line.item_id === "treasure"));
    if (profession === "skinning") assert(visible.engine.stays[0].carcasses[0].used);
    assert.equal((await call(player,command("gather",payload,revision,"hotfix-"+profession))).status,200);
    assert.equal((await call(player,command("gather",payload,revision))).status,422);
    assert.equal(document.engine.stays[0].history.length,1);
  }
}
{
  document = structuredClone(fixture);
  const manual = "atlas-storage:v1:"+"a".repeat(64)+".png";
  const privateImage = "atlas-storage:v1:"+"b".repeat(64)+".png";
  Object.assign(document.engine.items[0],{image:manual,autoIconId:"trade:Copper_01"});
  document.engine.items[1].hidden = true;
  document.engine.items[1].image = privateImage;
  const projection = (await call(player,{action:"state"})).data.document;
  assert.equal(projection.engine.items[0].image,manual);
  assert.equal(projection.engine.items[0].autoIconId,"trade:Copper_01");
  assert(!JSON.stringify(projection).includes(privateImage));
  assert.equal((await call(player,{action:"catalogImage",ref:privateImage})).status,404);
  const request = new Request("https://fixture.example.test/functions/v1/atlas-play",{
    method:"POST",headers:{Authorization:"Bearer "+player},
    body:JSON.stringify({campaign,action:"catalogImage",ref:manual}),
  });
  const response = await handler(request);
  assert.equal(response.status,200);
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())],[7,8,9]);
  assert.equal((await call(player,command("matchMissingIcons",{},revision))).status,422);
  const matched = await call(master,command("matchMissingIcons",{},revision));
  assert.equal(matched.status,200);
  assert.equal(matched.data.document.engine.items[0].image,manual);
}

{
  document = structuredClone(fixture);
  const pack = {format:"atlas-content",schemaVersion:1,id:"demo.online-removal",name:"Пакет",description:"Удаление",
    author:"Атлас",version:"1.0.0",dependencies:[],sources:[{origin:"demo"}],
    tables:{items:[{id:"discard",name:"Лишняя запись",category:"Прочее",quality:"common",value_gp:1}]}};
  const install = () => call(master,command("contentImport",{pack},revision));
  assert.equal((await install()).status,200);
  const forbidden = await call(player,command("catalogRemove",{packageId:pack.id},revision));
  assert.equal(forbidden.status,422);
  const oldRevision = revision;
  assert.equal((await call(master,command("catalogRemove",{packageId:pack.id},revision,"delete-package"))).status,200);
  assert.equal(document.engine.items.some((row) => row.id === "discard"),false);
  assert.equal((await call(master,command("catalogRemove",{packageId:pack.id},revision,"delete-package"))).status,200);
  assert.equal(revision,oldRevision+1);
  assert.equal((await install()).status,200);
}

{
  document = structuredClone(fixture);
  document.engine.items.find((row) => row.id === "ore").value_gp = 1;
  const edit = {table:"items",mode:"update",rows:[{id:"ore",desc:"Руда из онлайн-редактора"}]};
  assert.equal((await call(player,command("catalogEdit",edit,revision))).status,422);
  const result = await call(master,command("catalogEdit",edit,revision));
  assert.equal(result.status,200,result.data.error);
  assert.equal(result.data.document.engine.items.find((row) => row.id === "ore").desc,"Руда из онлайн-редактора");
}


{
  const large = structuredClone(fixture);
  for (let i=0; i<2000; i++) {
    large.engine.items.push({id:"benchmark-item-"+i,name:"Ресурс "+i,
      desc:"Описание материала из походного каталога. ".repeat(6),category:"Материалы",quality:"common",value_gp:1});
    if (i<1000) large.engine.recipes.push({id:"benchmark-recipe-"+i,name:"Рецепт "+i,
      item_id:"benchmark-item-"+i,profession_id:"smithing",hours:2,quantity:1,rank:2});
  }
  large.engine.items.push({id:"private-large-item",name:"PRIVATE_CATALOG",hidden:true,value_gp:1});
  large.company.inventory.push({id:"benchmark-stock",item_id:"ore",owner:"member:hero",name:"Руда",qty:4});
  async function measure(name,payload,compact) {
    document = structuredClone(large);
    const base = (await call(player,{action:"state"})).data;
    const start = performance.now();
    const out = await call(player,{...command(name,payload,revision),...(compact ? {viewDelta:1} : {})});
    const ms = performance.now()-start;
    assert.equal(out.status,200,out.data.error);
    if (compact) {
      const current = (await call(player,{action:"state"})).data;
      assert(out.data.delta);
      assert(!out.bodyText.includes("PRIVATE_"));
      assert.deepEqual(applyAtlasViewDelta(base,out.data).document,current.document);
      assert.equal(applyAtlasViewDelta({...base,revision:base.revision-1},out.data),null);
      const stale = await call(player,{...command(name,payload,base.revision),viewDelta:1});
      assert(stale.data.conflict && stale.data.document && !stale.data.delta);
    }
    return {ms,bytes:Buffer.byteLength(out.bodyText),gzip:gzipSync(out.bodyText).length};
  }
  for (const [commandName,payload] of [["gather",{hero:"hero",profession:"mining"}],
    ["craft",{hero:"hero",recipe:"smith",qty:1}],["tradeDonation",{hero:"hero",amount:1}]]) {
    const samples = {full:[],delta:[]};
    for (let i=0;i<(process.env.ATLAS_BENCHMARK ? 8 : 1);i++) {
      samples.full.push(await measure(commandName,payload,false));
      samples.delta.push(await measure(commandName,payload,true));
    }
    assert(samples.delta[0].bytes < samples.full[0].bytes*.7);
    if (process.env.ATLAS_BENCHMARK) {
      const summary = (rows) => ({ms:Math.round(rows.map((r)=>r.ms).sort((a,b)=>a-b)[Math.floor(rows.length/2)]),
        bytes:rows[0].bytes,gzip:rows[0].gzip});
      console.log(commandName, "full", summary(samples.full), "delta", summary(samples.delta));
    }
  }
}

{
  document = structuredClone(fixture);
  const stay = document.engine.stays[0];
  const hero = document.engine.profiles.hero;
  Object.assign(stay,{days:4,hours:12,spent:{hero:12}});
  Object.assign(hero,{professions:["hunt","fishing"],professionsLimited:true});
  document.engine.loot = ["hunt","fishing"].map((profession) => ({
    ...fixture.engine.loot[0],id:"multi-"+profession,profession_id:profession,attempts:2,stock:100,
    hours:profession==="hunt" ? 4 : 2,
  }));
  stay.history = document.engine.loot.flatMap((row) => Array.from({length:2},()=>({
    hero:"hero",activity:row.profession_id,day:1,hours:row.hours,loot:[],
  }))).concat(Array.from({length:161},()=>({hero:"hero",activity:"Отдых",day:1,hours:0})));
  stay.history.push({hero:"other",activity:"fishing",day:1,hours:2});
  for (const profession of ["hunt","fishing"]) {
    const result = await call(player,command("gather",{hero:"hero",profession},revision));
    assert.equal(result.status,200,result.data.error);
    const projected = result.data.document.engine.stays[0];
    assert.equal(projected.history.at(-1).gatherDay,2);
    assert.deepEqual(projected.gatherAttemptUsage.filter((row)=>row.activity===profession).map((row)=>[row.day,row.count]),[[1,2],[2,1]]);
    assert(!projected.gatherAttemptUsage.some((row)=>row.hero==="other"));
  }
  assert.equal(document.company.day,1);
  assert.equal(document.engine.stays[0].spent.hero,18);
}

{
  document = structuredClone(fixture);
  const legacyTrade = [
    ["jewelry","Мастерская","engineering","Мастерская"],
    ["inscription","Писарь","enchanting","Зачаровательная"],
  ];
  for (const [from,service] of legacyTrade) {
    const item = "trade-"+from+"-2", id = "recipe."+from+"."+item;
    document.engine.items.push({id:item,name:item,category:"Торговые товары",quality:"common",
      profession_id:from,trade_product:true,stackable:true,value_gp:1});
    document.engine.recipes.push({id,name:id,profession_id:from,item_id:item,rank:2,quantity:1,hours:1,
      service,facility_rank:1,trade_product:true});
    document.engine.ingredients.push({id:"input-"+from,recipe_id:id,item_id:"ore",quantity:1});
  }
  const result = await call(master,command("progressionMigrate",{jewelry:{"recipe.jewelry.trade-jewelry-2":"engineering"}},revision));
  assert.equal(result.status,200,result.data.error);
  for (const [from,,to,service] of legacyTrade) {
    const item = result.data.document.engine.items.find((row)=>row.id==="trade-"+from+"-2");
    const recipe = result.data.document.engine.recipes.find((row)=>row.item_id===item.id);
    assert.equal(item.profession_id,to);
    assert.equal(recipe.profession_id,to);
    assert.equal(recipe.service,service);
    assert.equal(recipe.facility_rank,1);
  }
}

{
  document = structuredClone(fixture);
  document.company.gold = 300;
  document.company.members.push({id:"worker",name:"Строитель",active:true});
  document.engine.items.push({id:"test-bag",name:"Тестовая сумка",category:"Снаряжение",
    quality:"common",value_gp:1,install_kind:"bag",capacity:6,stackable:false,effects:[
      {kind:"check",value:2,description:"PRIVATE_WARDROBE",hidden:true},
    ]});
  document.engine.campUpgrades = [{id:"test-site",service:"test-site",branch:"Производство",
    name:"Открытая артель",tier:1,hours:2,gold:1,materials:[]}];
  const cmd = async (user,name,payload) => call(user,command(name,payload,revision));
  const migrated = await cmd(master,"progressionMigrate",{jewelry:{}});
  assert.equal(migrated.status,200,migrated.data.error);
  assert.equal(migrated.data.document.engine.progression.version,1);
  assert.equal((await cmd(player,"campStart",{target:"test-site"})).status,422);
  actors[player].role = "captain";
  assert.equal((await cmd(player,"campStart",{target:"test-site",hero:"worker"})).status,422);
  const started = await cmd(player,"campStart",{target:"test-site"});
  assert.equal(started.status,200,started.data.error);
  const project = started.data.document.engine.companyProjects[0].id;
  assert.equal((await cmd(player,"campWork",{project,hero:"worker",hours:1})).status,422);
  const complete = await cmd(player,"campWork",{project,hero:"hero",hours:2});
  assert.equal(complete.status,200,complete.data.error);
  assert.equal(complete.data.document.engine.companyProjects[0].status,"done");
  assert(complete.data.document.company.talents["test-site"]);
  assert.equal((await cmd(player,"campWork",{project,hero:"hero",hours:1})).status,422);
  assert.equal((await cmd(master,"grantCatalogItem",{hero:"hero",item:"test-bag",qty:1})).status,200);
  const bag = document.company.inventory.find((row) => row.item_id === "test-bag");
  assert.equal((await cmd(player,"inventoryInstall",{hero:"worker",stack:bag.id})).status,422);
  const installed = await cmd(player,"inventoryInstall",{hero:"hero",stack:bag.id});
  assert.equal(installed.status,200,installed.data.error);
  assert.equal(installed.data.document.company.inventory.find((row) => row.id === bag.id).installed.kind,"bag");
  assert(!installed.bodyText.includes("PRIVATE_WARDROBE"));
  assert.equal((await cmd(player,"transfer",{hero:"hero",stack:bag.id,qty:1})).status,422);
  const obsolete = structuredClone(document);
  delete obsolete.engine.progression;
  assert.equal((await cmd(master,"masterSave",{document:obsolete})).status,422);
  actors[player].role = "player";
  console.log("Company progression and captain permissions passed");
}

{
  document = initializeGame(fixture);
  const layout = {hidden:["bags","craft.recipes","home.inbox"],half:["welcome","phase"],
    order:["phase","welcome","metrics","brief","news","inbox","shortcuts","footer"]};
  const save = (user,payload) => call(user,command("playerLayout",payload,revision));
  assert.equal((await save(player,layout)).status,422);
  assert.equal((await save(master,{...layout,hidden:["private"]})).status,422);
  const saved = await save(master,layout);
  assert.equal(saved.status,200,saved.bodyText);
  const view = await call(player,{action:"state"});
  assert.deepEqual(view.data.document.settings.playerLayout,layout);
  assert(!view.bodyText.includes("PRIVATE_SETTINGS"));
  assert.deepEqual(document.company.inventory,fixture.company.inventory);
  assert.deepEqual(document.engine.recipes,fixture.engine.recipes);
  assert.equal((await save(master,{reset:true})).status,200);
  assert.equal(document.settings.playerLayout,undefined);
  console.log("Player layout access, projection and reset passed");
}

{
  document = initializeGame(fixture);
  const post = (who,name,args) => call(who,command(name,args,revision));
  const offer = {title:"Помочь дозору",type:"local",recipient:"company",repeat:"once",options:[],
    allow_proposal:true,hours:2,cost_gold:3,cost_item_id:"ore",cost_quantity:1,successGold:4};
  assert.equal((await post(player,"errand",offer)).status,422);
  assert.equal((await post(master,"errand",offer)).status,200);
  const quest = document.contracts.at(-1).id;
  const reply = {hero:"hero",quest,message:"Передам руду стражнику",hours:0,cost_gold:0};
  const before = JSON.stringify(document);
  assert.equal((await post(player,"quest",reply)).status,422);
  assert.equal(JSON.stringify(document),before);
  document.company.inventory.push({id:"ore-payment",item_id:"ore",qty:2,name:"Руда",owner:"member:hero"});
  assert.equal((await post(player,"quest",{...reply,message:"   "})).status,422);
  const sent = await post(player,"quest",reply);
  assert.equal(sent.status,200,sent.data.error);
  const request = sent.data.document.engine.companionRequests[0];
  assert.equal(request.message,reply.message);
  assert.equal(request.resolution,undefined);
  assert.equal((await post(player,"quest",reply)).status,422);
  const otherView = () => gameView(document,{...access(player),actor:{...actors[player],heroes:["other"]}});
  assert.equal(otherView().contracts.find(q=>q.id===quest).companyPending,true);
  assert(!JSON.stringify(otherView()).includes(reply.message));
  const answer = {id:request.id,approve:true,result:"Пост укреплён"};
  assert.equal((await post(master,"resolveCompanionRequest",answer)).status,200);
  assert.equal((await post(master,"resolveCompanionRequest",answer)).status,422);
  assert.equal(document.company.gold,fixture.company.gold+4);
  assert.equal(document.engine.profiles.hero.wallet,7);
  assert.equal(document.engine.stays[0].spent.hero,2);
  assert.equal(document.company.inventory.find(r=>r.id==="ore-payment").qty,1);
  assert.equal(document.engine.completions.at(-1).requestId,request.id);
  assert.equal(document.engine.companionRequests[0].result,answer.result);
  assert(!JSON.stringify(otherView()).includes(answer.result));
  console.log("Free quest answers, shared locks, privacy, costs and single reward passed");
}

{
  const args={hero:"hero",to:"other",title:"У переправы",body:"LETTER_ONLY_FOR_PLAYERS"};
  const doc=mutateGame(access(player),"companyLetter",args,"crew-letter");
  const viewFor=heroes=>gameView(doc,{...access(player),actor:{...actors[player],heroes}});
  assert.equal(viewFor(["hero"]).portal.mail[0].body,args.body);
  assert.equal(viewFor(["other"]).portal.mail[0].fromHero,"hero");
  assert(!JSON.stringify(viewFor([])).includes(args.body));
  assert.equal(gameView(doc,access(master)).portal.mail[0].body,args.body);
  assert.throws(()=>mutateGame(access(player),"companyLetter",{...args,hero:"other",to:"hero"},"spoof"));
  assert.throws(()=>mutateGame(access(player,doc),"companyLetter",args,"crew-letter"));
  const off=structuredClone(doc);
  off.settings.playerLayout={hidden:["mail"]};
  assert.throws(()=>mutateGame(access(player,off),"companyLetter",args,"disabled"));
  console.log("Company correspondence permissions passed");
}

{
  document=initializeGame(fixture);
  const act=(name,args,user=player)=>call(user,command(name,{hero:"hero",...args},revision));
  assert.equal((await act("rest",{hours:1,variant:"sleep"})).status,422);
  assert.equal((await act("rest",{hours:2,variant:"table"})).status,200);
  assert.equal((await act("personalActivity",{note:"  ",hours:1})).status,422);
  assert.equal((await act("personalActivity",{note:"Проверка",hours:7})).status,422);
  const payload={hero:"hero",note:"Узнать о лодке",hours:4};
  const once=command("personalActivity",payload,revision);
  assert.equal((await call(player,once)).status,200);
  await call(player,once);
  const stay=document.engine.stays[0];
  assert.equal(stay.spent.hero,6);
  assert.equal(stay.history.length,2);
  assert.equal(stay.history[0].activity,"Отдых · За общим столом");
  assert.equal(stay.history[1].note,payload.note);
  assert.ok((await call(player,{action:"state"})).bodyText.includes(payload.note));
  assert.ok(!JSON.stringify(gameView(document,{...access(player),actor:{...actors[player],heroes:["other"]}})).includes(payload.note));
  document.worldBook={title:"Книга",chapters:[{uxid:"page",title:"PRIVATE_PAGE",text:"PRIVATE_CHAPTER",image:""}]};
  document.portal.people=[{id:"npc",title:"PRIVATE_NPC"}];
  document.portal.codex=[{id:"entry",title:"PRIVATE_ARTICLE"}];
  document.factions=[{id:"guild",name:"PRIVATE_FACTION"}];
  const changes=[{kind:"chapters",id:"page",title:"PRIVATE_PAGE",index:0},{kind:"people",id:"npc"},
    {kind:"codex",id:"entry"},{kind:"achievements",id:"closed"},{kind:"factions",id:"guild"}]
    .map(row=>({...row,hidden:true}));
  const save=(user,changes)=>call(user,command("recordVisibility",{changes},revision));
  assert.equal((await save(player,changes)).status,422);
  assert.equal((await save(master,[...changes,{kind:"company",id:"hero",hidden:true}])).status,422);
  assert.ok(!document.portal.people[0].hidden);
  assert.equal((await save(master,changes)).status,200);
  const hidden=await call(player,{action:"state"});
  assert.ok(!hidden.bodyText.includes("PRIVATE_"));
  assert.equal(hidden.data.document.settings.bookHidden,true);
  assert.equal(hidden.data.document.portal.achievements.length,0);
  assert.equal((await save(master,changes.map(row=>({...row,hidden:false})))).status,200);
  assert.equal((await call(player,{action:"state"})).data.document.worldBook.chapters[0].text,"PRIVATE_CHAPTER");
  console.log("Rest, personal activity and master record visibility passed");
}
