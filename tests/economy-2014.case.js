{
  const state = migrate({version:1,nodes:[{id:"camp",name:"Лагерь",visibility:"known"}],routes:[],factions:[],
    contracts:[],company:{location:"camp",members:[{id:"hero"}],inventory:[],gold:0,day:1,talents:{}}});
  const master = {role:"master",nick:"master"};
  const e = economy(state), h = profile(state,"hero");
  h.wallet = 0.30;
  h.tools = ["Инструменты кузнеца"];
  e.items.push({id:"base",name:"Книжная основа",category:"Оружие",quality:"common",value_gp:1,original:true,
    rules:{weight:1},source:{book:"phb2014",printed_page:149}});
  e.items.push({id:"result",name:"Авторское изделие",category:"Оружие",quality:"common",value_gp:2});
  e.recipes.push({id:"edition-recipe",name:"Изделие",profession_id:"smithing",item_id:"result",quantity:1,hours:2,gold:0.05,basic:true,rank:2});
  e.ingredients.push({id:"consumed-base",recipe_id:"edition-recipe",item_id:"base",quantity:1});
  deposit(state,"base","member:hero",1);
  const stayed = applyCommand(state,master,"stay",{location:"camp",days:1,hours:2},"stay-edition");
  const args = {hero:"hero",recipe:"edition-recipe",qty:1};
  assert.equal(projectQuote(stayed,args).cost,0.05);
  const started = applyCommand(stayed,master,"project",args,"project-edition");
  assert.equal(profile(started,"hero").wallet,0.25);
  assert(!started.company.inventory.some((row) => row.item_id === "base"));
  const project = started.engine.projects[0];
  const undone = applyCommand(started,master,"cancelProject",{hero:"hero",project:project.id},"cancel-edition");
  assert.equal(profile(undone,"hero").wallet,0.30);
  assert.equal(undone.company.inventory.filter((row) => row.item_id === "base").length,1);
  assert.throws(() => applyCommand(undone,master,"cancelProject",{hero:"hero",project:project.id},"cancel-again"));
  validateTradeCatalog(undone);
}
