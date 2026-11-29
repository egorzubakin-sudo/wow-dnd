{
  const master = {role:"master", nick:"gm"};
  const player = {role:"player", nick:"player", heroes:["h"]};
  let source = migrate({
    version:1, nodes:[{id:"here",name:"Деревня",visibility:"known"},{id:"there",name:"Город",visibility:"known"}],
    routes:[], factions:[], contracts:[], portal:{people:[],achievements:[]}, journal:[],
    company:{day:1,year:27,location:"here",gold:8,members:[{id:"h",name:"Герой"},{id:"other"}],inventory:[],talents:{}},
  });
  let key = 0;
  const run = (name, payload, actor = master) => {
    source = applyCommand(source, actor, name, payload, "ready-"+(++key));
  };
  const e = adventure(source);
  const materials = {category:"Материалы", quality:"common", value_gp:1};
  for (const [id,name] of [["ore","Руда"],["supply","Припасы"],["bar","Слиток"],["tool","Инструмент"]])
    e.items.push({id,name,...materials});
  e.items.push({id:"drawing",name:"Чертёж",blueprint_recipe_id:"tool-plan",...materials});
  e.recipes.push(
    {id:"bar-plan",name:"Слиток",item_id:"bar",profession_id:"smithing",hours:4,quantity:1,rank:2,service:"Оружейная"},
    {id:"tool-plan",name:"Инструмент",item_id:"tool",profession_id:"smithing",hours:1,quantity:1,rank:5},
  );
  e.ingredients.push({id:"ore-bar",recipe_id:"bar-plan",item_id:"ore",quantity:2});
  profile(source,"h").tools = ["Инструменты кузнеца"];
  profile(source,"h").professions = ["smithing"];
  profile(source,"h").wallet = 12;
  deposit(source,"drawing","member:h",2);
  deposit(source,"supply","member:h",1);
  const beforeBlueprint = source.company.inventory.find((row) => row.item_id === "drawing");
  assert.throws(() => run("learnBlueprint",{hero:"other",stack:beforeBlueprint.id},player), /прав/);
  assert.throws(() => run("learnBlueprint",{hero:"other",stack:beforeBlueprint.id},master), /личных сумках/);
  run("learnBlueprint",{hero:"h",stack:beforeBlueprint.id},player);
  assert.equal(source.company.inventory.find((row) => row.id === beforeBlueprint.id).qty,1);
  assert.throws(() => run("learnBlueprint",{hero:"h",stack:beforeBlueprint.id},player), /уже известен/);
  assert.equal(source.company.inventory.find((row) => row.id === beforeBlueprint.id).qty,1);
  const hero = profile(source,"h");
  run("profile",{hero:"h",value:{...hero,recipes:["bar-plan"]}},player);
  assert(profile(source,"h").recipes.includes("tool-plan") && !profile(source,"h").recipes.includes("bar-plan"));
  assert(!canCraft(source,"h",byId(source.engine.recipes,"tool-plan")));

  run("stay",{location:"here",days:1,hours:3,services:["Оружейная"]});
  run("errand",{
    id:"lesson", title:"Урок у кузнеца", hours:1, cost_gold:2, cost_item_id:"supply", cost_quantity:1,
    options:[{name:"Помочь",mode:"master",success:"Урок проведён",failure:"Урок сорван",
      rewards:[{type:"recipe",recipe_id:"bar-plan",when:"success"},{type:"gold",amount:5,when:"failure"}]}],
  });
  const lesson = {hero:"h",quest:"lesson",option:source.engine.solutions[0].id};
  assert.throws(() => run("quest",{...lesson,hero:"other"},master), /Не хватает предметов|Недостаточно золота/);
  const rolls = source.engine.rolls.length;
  run("quest",lesson,player);
  const queue = pendingErrands(source,"h")[0];
  assert.equal(source.engine.rolls.length,rolls);
  assert.equal(source.engine.completions.length,0);
  assert.equal(profile(source,"h").wallet,10);
  assert(!profile(source,"h").recipes.includes("bar-plan"));
  assert(!source.company.inventory.some((row) => row.item_id === "supply"));
  assert(!meetsConditions(source,"h",{quest:"lesson"}));
  assert.throws(() => run("quest",lesson,player), /недоступно/);
  assert.throws(() => run("resolveCompanionRequest",{id:queue.id,approve:true},player), /прав/);
  validateBackup(source);
  source = JSON.parse(JSON.stringify(source));

  // The original choice and its reward remain stable even if the master edits a catalogue later.
  source.engine.rewards = [];
  run("resolveCompanionRequest",{id:queue.id,approve:true});
  assert.equal(source.engine.completions[0].result,"Урок проведён");
  assert(profile(source,"h").recipes.includes("bar-plan"));
  assert(meetsConditions(source,"h",{quest:"lesson"}));
  assert.throws(() => run("resolveCompanionRequest",{id:queue.id,approve:true}), /уже рассмотрел/);
  run("errand",{id:"certain",title:"Сделать запись",hours:0,options:[{name:"Записать",mode:"certain",
    rewards:[{type:"gold",when:"success",amount:1}]}]});
  run("quest",{hero:"h",quest:"certain",option:source.engine.solutions.at(-1).id},player);
  assert.equal(source.engine.rolls.length,rolls);
  assert.equal(profile(source,"h").wallet,11);
  deposit(source,"ore","member:h",2);
  run("project",{hero:"h",recipe:"bar-plan",qty:1},player);
  const project = source.engine.projects.at(-1).id;
  run("work",{hero:"h",project,hours:2},player);
  currentStay(source).plans = [{id:"plan",hero:"h",done:false}];
  run("closeStay",{});
  assert(!currentStay(source));
  assert.equal(source.company.day,2);
  assert.equal(source.engine.projects[0].left,2);
  assert.equal(source.engine.projects[0].reserve[0].qty,2);
  const savedProject = JSON.stringify(source.engine.projects[0]);
  source = JSON.parse(JSON.stringify(source));
  validateBackup(source);
  assert.equal(JSON.stringify(source.engine.projects[0]),savedProject);
  run("stay",{location:"there",days:1,hours:3,services:[]});
  assert.throws(() => run("work",{hero:"h",project,hours:2},player), /недоступна/);
  run("editStay",{location:"there",days:1,hours:3,services:["Оружейная"]});
  run("work",{hero:"h",project,hours:2},player);
  assert.equal(source.engine.projects[0].status,"done");
  assert.equal(source.company.inventory.find((row) => row.item_id === "bar").qty,1);
  assert(!source.company.inventory.some((row) => row.item_id === "ore"));
  assert.throws(() => run("work",{hero:"h",project,hours:1},player), /недоступна/);
  run("errand",{id:"declined",title:"Закрытые ворота",hours:0,options:[{name:"Попросить пропуск",mode:"master",
    rewards:[{type:"gold",when:"success",amount:5},{type:"gold",when:"failure",amount:1}]}]});
  run("quest",{hero:"h",quest:"declined",option:source.engine.solutions.at(-1).id},player);
  run("resolveCompanionRequest",{id:pendingErrands(source,"h")[0].id,approve:false});
  assert.equal(profile(source,"h").wallet,12);
  assert.equal(source.engine.completions.at(-1).success,false);
  assert(!meetsConditions(source,"h",{quest:"declined"}));
  run("recipeKnowledge",{hero:"h",recipe:"bar-plan",forget:true});
  assert(!profile(source,"h").recipes.includes("bar-plan"));
  validateBackup(JSON.parse(JSON.stringify(source)));
}
