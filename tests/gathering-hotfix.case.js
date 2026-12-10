{
  const master = {role:"master",nick:"gm"};
  const player = {role:"player",nick:"player",heroes:["h"]};
  const base = {min_quantity:1,max_quantity:1,weight:1,stock:20,region_id:"durotar",hours:1,dc:10};
  let sequence = 0;
  function scene(profession) {
    let state = migrate({
      version:1, nodes:[{id:"here",name:"Застава",regionId:"durotar",visibility:"known",x:.2,y:.3}],
      routes:[], factions:[], contracts:[], portal:{people:[],achievements:[]}, journal:[],
      company:{day:1,year:27,location:"here",gold:0,members:[{id:"h"}],inventory:[],talents:{}},
    });
    const e = economy(state);
    const h = profile(state,"h"), p = e.professions.find((row) => row.id === profession);
    h.level = 20;
    h.proficiency = 5;
    h.tools = p.tools || [];
    h.professions = [profession];
    if (p.skill) h.skills[p.skill] = 1;
    e.regions.push({id:"durotar",name:"Дуротар",dc:10,tier:1});
    // These are the previously installed 1–1 records. No import or migration is invoked.
    for (const [item_id,min_margin] of [["common-a",0],["common-b",0],["rare-find",5]]) {
      e.items.push({id:item_id,name:item_id,category:"Материалы",value_gp:1,quality:min_margin ? "rare" : "common"});
      e.loot.push({...base,id:item_id,profession_id:profession,item_id,min_margin});
    }
    state = applyCommand(state,master,"stay",{location:"here",days:1,hours:12},"stay-"+(++sequence));
    if (profession === "skinning") currentStay(state).carcasses = [{id:"carcass",kind:"beast",cr:2}];
    return state;
  }
  function harvest(state, profession, die) {
    const modifiers = gatheringDetails(state,{hero:"h",profession,carcass:"carcass"}).modifiers;
    const h = profile(state,"h");
    const args = {hero:"h",profession,carcass:"carcass"};
    // Keep required proficiencies, but set the target modifier to zero.
    h.bonus = -ability(h,modifiers,() => 10).mod;
    const before = remaining(state,"h");
    gather(state,args,die);
    assert.equal(state.engine.rolls.length,1);
    assert.equal(currentStay(state).history.length,1);
    assert.equal(currentStay(state).history[0].hours,profession === "skinning" ? roundedHours(1/6) : 1);
    assert(remaining(state,"h") < before);
    return currentStay(state).history[0].loot;
  }
  const profiles = {
    mining:[[1,2],[4,6],[6,8],[8,12]], herbalism:[[1,2],[4,6],[6,8],[8,12]],
    fishing:[[0,1],[2,4],[4,6],[6,8]], hunt:[[0,2],[3,5],[5,8],[8,12]],
    skinning:[[0,1],[2,3],[3,5],[5,6]], archaeology:[[0,0],[1,6],[1,6],[1,6]],
  };
  for (const [profession,profile] of Object.entries(profiles)) for (const [index,[min,max]] of profile.entries()) {
    for (const high of [false,true]) {
      const state = scene(profession);
      // Equalize skinning DC with the rest of the test matrix.
      state.engine.gathering[0].dc = 10;
      const loot = harvest(state,profession,(n) => n === 20 ? [8,12,16,20][index] : high ? n : 1);
      assert.equal(loot.filter((row) => !row.rare).reduce((sum,row) => sum+row.qty,0),high ? max : min,profession+" "+index);
      if (profession !== "archaeology" && min >= 2)
        assert.equal(loot.filter((row) => !row.rare).length,2);
      if (["mining","herbalism","hunt"].includes(profession))
        assert.equal(loot.filter((row) => row.rare).reduce((sum,row) => sum+row.qty,0),Math.max(0,index-1));
      if (profession === "fishing")
        assert.equal(loot.filter((row) => row.rare).reduce((sum,row) => sum+row.qty,0),index === 2 ? 1 : 0);
      if (profession === "archaeology" && index >= 2)
        assert(loot.some((row) => row.item_id === (index === 2 ? "ancient-relic-" : "magic-fragment-")+"durotar" && row.qty === 1));
      if (profession === "skinning") assert(currentStay(state).carcasses[0].used);
      for (const row of loot) assert(state.company.inventory.some((stack) => stack.item_id === row.item_id && stack.qty === row.qty));
    }
  }
  const economy2014 = {
    mining:[[0,1],[2,3],[3,4],[4,5]],
    herbalism:[[0,1],[2,3],[3,4],[4,5]],
    hunt:[[0,1],[2,4],[3,5],[5,7]],
    skinning:[[0,1],[2,3],[3,4],[4,5]],
    forage:[[0,0],[1,3],[1,3],[1,3]],
  };
  for (const [profession,outcomes] of Object.entries(economy2014)) for (const [tier,[min,max]] of outcomes.entries()) {
    for (const high of [false,true]) {
      const state = scene(profession === "forage" ? "hunt" : profession);
      state.engine.contentPackages = [{id:"core.economy2014",version:"3.0.0"}];
      state.engine.progression = {version:1,jewelry:{}};
      if (profession === "skinning") {
        profile(state,"h").professions = ["hunt"];
        state.engine.gathering[0].dc = 10;
      }
      if (profession === "forage") {
        for (const row of state.engine.loot) Object.assign(row,{activity:"forage",gathering_profile:"single"});
      }
      if (profession === "hunt") {
        state.engine.loot[0].harvest_kind = "meat";
        state.engine.loot[1].harvest_kind = "hide";
        state.engine.loot[2].harvest_kind = "trophy";
      }
      const loot = harvest(state,profession,(n) => n === 20 ? [8,12,16,20][tier] : high ? n : 1);
      assert.equal(loot.filter((row) => !row.rare).reduce((sum,row) => sum+row.qty,0),high ? max : min,profession);
      if (["hunt","mining","herbalism"].includes(profession)) assert.equal(loot.filter((row) => row.rare).length,tier >= 2 ? 1 : 0);
    }
  }
  {
    const state = scene("fishing");
    state.engine.items.push({id:"treasure",name:"Клад",quality:"rare",category:"Прочее",value_gp:1});
    Object.assign(state.engine.loot[0],{treasure_id:"treasure",stock:1});
    const loot = harvest(state,"fishing",(n)=>n === 20 ? 20 : 1);
    assert.equal(loot.find((row) => row.item_id === "common-a").qty,1);
    assert(loot.some((row) => row.item_id === "treasure" && row.qty === 1));
    assert.equal(state.engine.loot[0].stock,0);
  }
  {
    const state = scene("fishing");
    state.engine.loot[0].treasure_id = "rare-find";
    state.engine.loot[2].stock = 0;
    const loot = harvest(state,"fishing",(n)=>n === 20 ? 20 : 1);
    assert(!loot.some((row) => row.item_id === "rare-find"));
  }
  {
    const state = scene("hunt");
    state.engine.loot[2].rare_chance = 0;
    const loot = harvest(state,"hunt",(n)=>n === 20 ? 16 : 1);
    assert(!loot.some((row) => row.rare));
  }
  {
    const state = scene("skinning");
    state.engine.gathering[4].dc = 10;
    Object.assign(currentStay(state).carcasses[0],{kind:"dragon",cr:24});
    state.engine.items[2].stackable = false;
    Object.assign(state.engine.loot[2],{min_quantity:1,max_quantity:1});
    const loot = harvest(state,"skinning",(n)=>n === 20 ? 12 : 1);
    assert(loot.some((row) => row.item_id === "rare-find" && row.qty === 1));
    assert.throws(() => applyCommand(state,player,"gather",{hero:"h",profession:"skinning",carcass:"carcass"},"other"), /Туша недоступна/);
  }
  {
    const state = scene("fishing");
    Object.assign(state.engine.loot[0],{gathering_profile:"single",min_quantity:3,max_quantity:3,attempts:1});
    const loot = harvest(state,"fishing",(n)=>n === 20 ? 20 : 1);
    assert.equal(loot[0].qty,3);
    assert.throws(() => applyCommand(state,player,"gather",{hero:"h",profession:"fishing"},"repeat"), /Попытки исчерпаны/);
  }
  {
    let state = scene("fishing");
    const args = {hero:"h",profession:"fishing"};
    currentStay(state).days = 4;
    for (const [i,row] of state.engine.loot.entries())
      Object.assign(row,{hours:i === 1 ? 2 : 1,attempts:i === 1 ? 2 : 3,stock:null});
    const before = JSON.stringify(state.engine.loot);
    currentStay(state).history.push({hero:"h",activity:"fishing",day:1,hours:2},{hero:"h",activity:"fishing",hours:2});
    currentStay(state).spent.h = 4;
    for (const reverse of [false,true]) {
      if (reverse) state.engine.loot.reverse();
      const {attempts,hours,mixed} = gatheringAvailability(state,args);
      assert.equal(hours,2);
      assert.equal(attempts.limit,2);
      assert.equal(attempts.used,2);
      assert.equal(attempts.available,6);
      assert.equal(attempts.day,2);
      assert.equal(mixed,true);
    }
    state.engine.loot.reverse();
    assert.equal(JSON.stringify(state.engine.loot),before);
    for (let i=0; i<6; i++) state = applyCommand(state,player,"gather",args,"four-day-"+i);
    assert.equal(remaining(state,"h"),32);
    assert.equal(state.company.day,1);
    assert.equal(currentStay(state).history.slice(2).map((row) => row.gatherDay).join(","),"2,2,3,3,4,4");
    assert.throws(() => applyCommand(state,player,"gather",args,"one-too-many"),/Попытки исчерпаны/);
  }
}
