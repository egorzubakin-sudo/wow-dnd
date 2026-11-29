{
  const master = {role:"master",nick:"gm"};
  let state = migrate({version:1,nodes:[],routes:[],factions:[],contracts:[],portal:{},
    company:{day:1,year:27,gold:0,members:[],inventory:[]}});
  const item = {id:"workshop-stone",name:"Камень",desc:"Описание пакета",category:"Материалы",quality:"common",
    value_gp:4,source:{origin:"demo"}};
  const pack = {format:"atlas-content",schemaVersion:1,id:"demo.workshop",name:"Мастерская",description:"Проверка",
    author:"Атлас",version:"1.0.0",sources:[{origin:"demo"}],dependencies:[],tables:{items:[item]}};
  let serial = 0;
  const run = (name,payload) => { state = applyCommand(state,master,name,payload,"edit-"+(++serial)); };
  run("contentImport",{pack});
  run("catalogEdit",{table:"items",mode:"update",rows:[{id:item.id,desc:"Описание мастера",value_gp:6,source:{origin:"house"}}]});
  const edited = () => state.engine.items.find((row) => row.id === item.id);
  assert.equal(edited().source.origin,"demo");
  const update = {...pack,version:"1.1.0",tables:{items:[{...item,desc:"Новый текст",name:"Камень из обновления"}]}};
  const plan = contentPlan(state,update);
  assert.equal(plan.count.errors,0);
  assert.equal(plan.manualConflicts.length,2);
  run("contentImport",{pack:update});
  assert.equal(edited().name,"Камень из обновления");
  assert.equal(edited().desc,"Описание мастера");
  const newer = {...update,version:"1.2.0"};
  run("contentImport",{pack:newer,overwriteManual:true});
  assert.equal(edited().desc,"Новый текст");
  assert.equal(edited().value_gp,4);
  const recipe = {id:"workshop-recipe",name:"Шлифовка",profession_id:"smithing",item_id:item.id,hours:2,rank:2,quantity:1};
  run("catalogEdit",{table:"recipes",mode:"new",rows:[recipe],ingredients:[{item_id:item.id,quantity:2}]});
  const ingredient = state.engine.ingredients[0];
  run("catalogEdit",{table:"recipes",mode:"update",rows:[{id:recipe.id,hours:3}],ingredients:[{...ingredient,quantity:3}]});
  assert.equal(state.engine.ingredients[0].id,ingredient.id);
  assert.equal(state.engine.ingredients[0].quantity,3);
  run("catalogEdit",{table:"recipes",mode:"update",rows:[{id:recipe.id,archived:true}]});
  assert.equal(state.engine.recipes[0].archived,true);

  run("contentImport",{pack:bookEquipmentFixture});
  const book = state.engine.items.find((row) => row.original);
  assert.throws(() => run("catalogEdit",{table:"items",mode:"update",rows:[{id:book.id,rules:{test:"подмена"}}]}),/Книжные характеристики/);
  run("catalogEdit",{table:"items",mode:"new",rows:[{...book,id:"author-copy",original:false,
    base_item_id:book.id,source:{origin:"house"},stackable:false,craft_slots:1}]});
  assert.equal(state.engine.items.find((row) => row.id === "author-copy").base_item_id,book.id);
}
