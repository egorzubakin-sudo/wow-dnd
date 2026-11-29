# The workshop keeps navigation beside structured editors and retains package provenance.
page.set_viewport_size({'width':1280,'height':850})
page.evaluate("""async () => {
  const row={id:'workshop-test-item',name:'Камень для Мастерской',desc:'Текст из пакета',category:'Материалы',quality:'common',value_gp:4};
  window.workshopTestPack={format:'atlas-content',schemaVersion:1,id:'demo.workshop-test',name:'Проверка происхождения',
    description:'Справочник',version:'1.0.0',author:'Атлас',sources:[{origin:'demo'}],dependencies:[],
    tables:{items:[row]}};
  await execute('contentImport',{pack:window.workshopTestPack});
}""")
tab('workshop')
page.locator('[data-workshop-section=items]').click()
page.locator('#workshopQuery').fill('Камень для Мастерской')
page.locator('button[data-record=workshop-test-item]').click()
assert page.locator('#workshopRecordDetails').get_by_text('Проверка происхождения',exact=False).is_visible()
desc=page.evaluate("columns('items').findIndex(f=>f.name==='desc')")
page.locator('#catalogEdit'+str(desc)).fill('Текст мастера')
page.locator('#inlineEngineForm button[type=submit]').click()
page.wait_for_function("S.engine.items.find(x=>x.id==='workshop-test-item')?.desc==='Текст мастера'")
assert page.locator('#workshopQuery').input_value() == 'Камень для Мастерской'
page.locator('#catalogPicture').click()
page.locator('.atlas-icon-picker').wait_for()
page.locator('#closeIcons').click()
page.get_by_role('checkbox',name='Выбрать Камень для Мастерской').check()
btn('Изменить выбранные · 1')
page.locator('#bulkPrice').fill('8')
submit()
page.wait_for_function("S.engine.items.find(x=>x.id==='workshop-test-item')?.value_gp===8")
page.locator('[data-workshop-section=packages]').click()
page.locator('#packageRaw').fill(page.evaluate("""() => JSON.stringify({...window.workshopTestPack,version:'1.1.0'})"""))
btn('Проверить пакет')
assert 'сохранена правка мастера' in page.locator('#packageReport').inner_text()
page.set_viewport_size({'width':390,'height':850})
page.locator('[data-workshop-section=items]').click()
assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
assert page.locator('#workshopQuery').input_value() == 'Камень для Мастерской'
page.locator('[data-workshop-section=overview]').click()
