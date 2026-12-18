# The migration preview, optional package and new camp workflows on a narrow screen.
page.set_viewport_size({'width':390,'height':844})
page.evaluate("""async () => {
  S=normalize(fresh());
  S.company.name='Проверочная компания';
  S.company.gold=100;
  S.company.members.push({id:'progression-check',name:'Артельщик',active:true});
  activeHero='progression-check';
  const h=profile(S,activeHero);
  h.professions=['engineering','tailor','smithing'];
  h.professionsLimited=true;
  h.tools=['Инструменты плотника','Инструменты ткача','Инструменты кузнеца'];
  commit();
  switchTab('workshop');
}""")
page.locator('[data-workshop-section=professions]').click()
btn('Включить развитие компании')
btn('Сохранить резерв и включить')
page.wait_for_function('progressionEnabled(S)')
assert page.evaluate("S.engine.professions.filter(row=>!row.archived).length===11")
page.evaluate("""async () => {
  await execute('contentImport',{pack:contentExamples.companyProgression});
  await execute('stay',{location:'demo-prog-camp',days:1,hours:8});
  switchTab('stay');
}""")
forage = page.locator('#stayCommonActivities').get_by_role('button',name='Собирательство',exact=False)
assert 'Попыток использовано: 0' in forage.inner_text()
assert 'Осталось по лимиту: 2' in forage.inner_text()
assert 'Осталось времени: 8 ч.' in forage.inner_text()
forage.click()
btn('Отправиться на вылазку')
page.wait_for_function("currentStay(S).history.some(row=>row.activity==='forage')")
assert page.locator('#modalTitle').inner_text() == 'Собирательство'
assert 'День 1' in page.locator('#modalBody').inner_text()
# One deliberate repeat spends one more attempt. Duplicate clicks cannot issue two commands.
page.locator('#outingActions .primary').evaluate('(button)=>{button.click();button.click()}')
page.wait_for_function("!busy && currentStay(S).history.filter(row=>row.activity==='forage').length===2")
assert page.evaluate("remaining(S,chosen())===4")
assert not page.locator('#outingActions .primary').count()
assert 'Осталось по лимиту · 0' in page.locator('.outing-budget').inner_text()
page.evaluate("""async () => {
  closeModal();
  await execute('grantCatalogItem',{hero:chosen(),item:'demo-prog-satchel',qty:1});
  switchTab('bags');
}""")
page.locator('#bagRows').get_by_role('button',name='Холщовая сумка × 1').click()
assert page.locator('.attachment-bag .inventory-fitting').count() == 5
assert page.locator('#bagRows .inventory-cell-empty').count() > 0
assert not page.locator('#modalwrap').is_visible()
assert page.locator('#inventoryInspector').get_by_text('Холщовая сумка',exact=True).is_visible()
page.get_by_role('button',name='Показать списком').click()
assert page.locator('#bagRows.inventory-list-view').is_visible()
assert page.locator('#inventoryInspector').get_by_text('Холщовая сумка',exact=True).is_visible()

btn('Установить')
page.locator('#engineForm button[type=submit]').click()
page.wait_for_function("inventoryTotals(S,'member:'+chosen()).limit===22")
assert page.locator('#bagCapacity progress').get_attribute('max') == '22'
page.evaluate("switchTab('bank'); changeBankOwner('')")
assert page.locator('.inventory-cells > *').count() == 36
page.get_by_role('button',name='Следующая страница').click()
assert page.get_by_text('Ячейки 37–72 / 100',exact=True).is_visible()
page.evaluate("showCompanyCamp()")
assert page.get_by_role('heading',name='Благоустройство',exact=True).is_visible()
page.locator('#companyBranches').get_by_role('button',name='Учебная походная артель',exact=False).click()
page.locator('#companyUpgradeDetail').get_by_role('button',name='Начать строительство').click()
page.locator('#engineForm button[type=submit]').click()
page.wait_for_function("companyProjects(S).some(row=>row.target==='demo-prog-artel')")
page.locator('#companyConstruction').get_by_role('button',name='Вложить время').click()
page.locator('#engineForm button[type=submit]').click()
page.wait_for_function("companyProjects(S)[0].left===2")
assert page.get_by_role('progressbar',name='Рабочие часы').get_attribute('value') == '1'
assert page.get_by_role('progressbar',name='Внесено из казны').is_visible()
assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
page.evaluate("openCraftTab('recipes')")
assert page.get_by_role('button',name='Чертежи в сумках',exact=True).is_visible()
page.get_by_role('button',name='Чертежи в сумках',exact=True).click()
assert page.get_by_text('В личных сумках пока нет чертежей.').is_visible()

# Compare only the current hero's visible gear, then confirm a real replacement and transfer.
page.evaluate("""() => {
  closeModal();
  window.gearGM=actor;
  const hero=chosen(), owner='member:'+hero;
  S.company.members.push({id:'gear-friend',active:true,name:'Товарищ'});
  for(const [id,name,damage] of [['old-bow','Лук охотника','1к6'],['new-bow','Лук дозорного','1к8']]) {
    const item={id,name,quality:'rare',category:'Оружие',value_gp:5,equip_slot:'weapon',rules:{Урон:damage}};
    S.engine.items.push(item);
    S.company.inventory.push({...item,item_id:id,qty:1,owner,...(id==='old-bow'?{installed:{kind:'gear',slot:'weapon'}}:{})});
  }
  activateAccount({role:'player',nick:'gear-check',heroes:[hero],name:'Стрелок'});
  switchTab('bags');
}""")
page.set_viewport_size(dict(width=1400,height=950))
bow=page.locator('#bagRows [data-inventory-id="new-bow"]')
bow.evaluate("b=>b.scrollIntoView({block:'center'})")
page.mouse.move(1,1)
bow.hover()
tip=page.locator('#inventoryTip')
assert '1к8' in tip.inner_text() and '1к6' in tip.locator('.gear-compare').inner_text()
page.keyboard.press('Escape')
assert not tip.count()
bow.click(button='right')
assert not page.locator('#modalBody').get_by_text('Редактировать').count()
page.locator('#modalBody').get_by_text('Надеть',exact=True).click()
assert 'Лук охотника' in page.locator('#modalBody .gear-compare').inner_text()
submit()
page.locator('.gear-fitting [data-inventory-id="new-bow"]').wait_for()
page.set_viewport_size(dict(width=390,height=844))
old_bow=page.locator('#bagRows [data-inventory-id="old-bow"]')
old_bow.click()
page.locator('#inventoryInspector .inventory-back').click()
assert old_bow.evaluate('b=>document.activeElement===b')
old_bow.press('Shift+F10')
page.locator('#modalBody').get_by_text('Передать или разделить').click()
page.locator('[data-recipient="gear-friend"]').click()
assert page.locator('#to').input_value()=='gear-friend'
assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
submit()
page.wait_for_function("!busy && S.company.inventory.some(x=>x.item_id==='old-bow' && x.owner==='member:gear-friend')")
assert not old_bow.count()
page.evaluate("activateAccount(gearGM);switchTab('home')")
