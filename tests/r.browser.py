# An adventure uses the regular quest board after importing a content package.
page.set_viewport_size({'width':1360,'height':900})
page.evaluate("""async () => {
  if (currentStay(S)) await execute('closeStay',{});
  await execute('contentImport',{pack:contentExamples.adventurePolish});
  S.company.location = 'demo.ford.place';
  commit();
}""")
tab('contracts')
assert page.get_by_text('Пропавший дозор',exact=True).first.is_visible()
signout()
signin('miner')
tab('contracts')
page.evaluate("openMapQuest('demo.ford.watch')")
page.locator("#modalBody").get_by_role("button",name="Выбрать решение",exact=True).click()
btn('Повторить условный сигнал')
btn('Выполнить')
page.get_by_text('Дозор отвечает и возвращается к броду.',exact=True).wait_for()
assert page.get_by_text('Награды · 1 × Жетон дозора',exact=True).is_visible()
assert page.locator('.quest-reward-summary img[src^="assets/icons/"]').count()==1
assert page.evaluate("S.company.inventory.find((row)=>row.item_id==='demo.ford.badge').owner===''")
page.keyboard.press('Escape')
page.set_viewport_size({'width':390,'height':850})
page.evaluate("openMapQuest('demo.ford.watch')")
page.locator("#modalBody").get_by_role("button",name="Итог задания",exact=True).click()
page.get_by_text('Дозор отвечает и возвращается к броду.',exact=True).wait_for()
assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
page.keyboard.press('Escape')
signout()
signin('gm')
