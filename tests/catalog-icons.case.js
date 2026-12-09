{
  const gm = {role:"master",nick:"gm"};
  const make = (id,name,category,extra = {}) => ({id,name,category,quality:"common",value_gp:1,...extra});
  const s = migrate({version:1,nodes:[],routes:[],factions:[],contracts:[],portal:{},company:{members:[],inventory:[],gold:0}});
  const existing = economy(s).items;
  existing.push(
    make("wire-new","Новая проволока","Материалы",{name_en:"Delicate Copper Wire"}),
    make("custom","Медная руда","Материалы",{iconId:"misc:Gem_Pearl_01"}),
    make("upload","Кольцо","Магические предметы",{image:"data:image/png;base64,AAAA"}),
    make("shrouded","Неизвестный товар",TRADE_CATEGORY,{trade_product:true,stackable:true,profession_id:"smithing"}),
    make("shrouded-archived","Неизвестный архив","Прочее",{archived:true}),
    make("tagged-armour","Доспех дозора","Броня",{properties:{tags:["chainmail"]}}),
    make("dagger","Обрядовый кинжал","Оружие"),
  );
  assert.throws(() => applyCommand(s,{role:"player",heroes:["h"]},"matchMissingIcons",{},"unauthorized"),/прав/);
  const matched = applyCommand(s,gm,"matchMissingIcons",{},"authorized");
  const by = (state,id) => state.engine.items.find((row) => row.id === id);
  assert.equal(by(matched,"wire-new").autoIconId,"trade:DelicateCopperWire");
  assert.equal(by(matched,"custom").iconId,"misc:Gem_Pearl_01");
  assert.equal(by(matched,"custom").autoIconId,undefined);
  assert.equal(by(matched,"upload").image,"data:image/png;base64,AAAA");
  assert.equal(by(matched,"shrouded").autoIconId,iconCatalog.itemCategories["Торговые товары"]);
  assert.equal(by(matched,"shrouded-archived").autoIconId,undefined);
  assert.equal(by(matched,"tagged-armour").autoIconId,"armour:Mail_01");
  assert.equal(by(matched,"dagger").autoIconId,"weapons:Shortblade_47");
  const after = applyCommand(matched,gm,"contentImport",{pack:{
    format:"atlas-content",schemaVersion:1,id:"demo.icons",name:"Иконки",description:"Проверка подбора",version:"1.0.0",
    author:"Атлас",sources:[{origin:"demo"}],dependencies:[],
    tables:{items:[make("demo-ore","Железная руда","Материалы"),make("unknown-mount","Проверочный ездовой","Ездовые питомцы")]},
  }},"pkg");
  assert.equal(by(after,"demo-ore").autoIconId,"trade:Iron");
  assert.equal(by(after,"unknown-mount").autoIconId,"creatures:zhevra");
  const updated = applyCommand(after,gm,"import",{mode:"update",pack:{
    items:[make("wire-new","Новая проволока","Материалы",{name_en:"Crystal Vial"}),
      make("custom","Железная руда","Материалы")],
  }},"update");
  assert.equal(by(updated,"wire-new").autoIconId,"trade:CrystalVial");
  assert.equal(by(updated,"custom").iconId,"misc:Gem_Pearl_01");
  assert.equal(by(updated,"custom").autoIconId,undefined);
  const again = applyCommand(updated,gm,"matchMissingIcons",{},"repeat");
  assert.equal(JSON.stringify(updated.engine.items),JSON.stringify(again.engine.items));
}
