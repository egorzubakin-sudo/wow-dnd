# Existing flat loot tables, persisted icon matching, and a mobile d20 result.
page.set_viewport_size({'width':390,'height':850})
page.evaluate("""async (hero) => {
    const fish = {id:'hotfix-fish',name:'Синяя форель',name_en:'Fish_05',quality:'common',category:'Материалы',value_gp:1};
    const trout = {...fish,id:'hotfix-trout',name:'Речная форель',name_en:'Fish_07'};
    const treasure = {...fish,id:'hotfix-pearl',name:'Жемчужина прилива',name_en:'Gem_Pearl_01',quality:'rare'};
    const base = {profession_id:'fishing',region_id:'demo.ford.region',weight:1,min_quantity:1,max_quantity:1,min_margin:0,hours:1,dc:10};
    await execute('import',{mode:'new',pack:{items:[fish,trout,treasure],
      fishing:[{...base,id:'fish-hotfix-row',item_id:fish.id,treasure_id:treasure.id},
               {...base,id:'fish-hotfix-trout',item_id:trout.id}]}});
    const profileRow = profile(S,hero);
    profileRow.professions = ['fishing','mining'];
    S.engine.items.push({id:'hotfix-existing',name:'Железная руда мастера',quality:'common',category:'Материалы',value_gp:1});
    S.engine.items.push({id:'hotfix-manual',name:'Медная руда мастера',quality:'common',category:'Материалы',value_gp:1,iconId:'misc:Gem_Pearl_01'});
    commit();
    await execute('stay',{location:'demo.ford.place',days:1,hours:8,showDC:false});
}""",miner)
page.evaluate("workshop('items')")
btn('Подобрать недостающие иконки')
page.wait_for_function("S.engine.items.find(row=>row.id==='hotfix-existing')?.autoIconId==='trade:Iron'")
assert page.evaluate("S.engine.items.find(row=>row.id==='hotfix-manual')?.iconId==='misc:Gem_Pearl_01'")
assert page.evaluate("S.engine.items.find(row=>row.id==='hotfix-fish')?.autoIconId==='misc:Fish_05'")
page.keyboard.press('Escape')
signout()
signin('miner')
tab('stay')
page.locator('#activitiesGrid button').filter(has_text='Рыбалка').click()
page.evaluate("window.atlasTestRandom = Math.random; Math.random=()=>.999999")
submit()
page.locator('.atlas-roll .atlas-die-d20.is-selected').wait_for()
page.evaluate("Math.random = window.atlasTestRandom")
assert page.locator('.atlas-roll .atlas-die-d20 text').first.text_content()=='20'
assert page.locator('.atlas-gather-loot li img').count()==3
assert 'Жемчужина прилива' in page.locator('.atlas-gather-loot').inner_text()
assert 'Сл ' not in page.locator('.atlas-roll').inner_text()
assert page.evaluate("currentStay(S).history.at(-1).loot.reduce((sum,row)=>sum+row.qty,0)===9")
btn('Открыть сумки')
assert page.locator('#bagRows img[src$="Fish_05.png"]').count()==1
assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
page.evaluate("rollForm('wis')")
page.locator('#mode').select_option('adv')
btn('Бросить')
page.locator('.atlas-roll .atlas-die-d20').nth(1).wait_for()
assert page.locator('.atlas-roll .atlas-die-d20.is-selected').count()==1
assert page.locator('.atlas-roll .atlas-die-d20.muted').count()==1
page.keyboard.press('Escape')
signout()
signin('gm')
