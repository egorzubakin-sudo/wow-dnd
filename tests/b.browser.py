page.evaluate("switchTab('hero')")
page.get_by_role('button',name='Произвольная проверка',exact=True).click()
page.locator('#custom').fill('2d6')
page.get_by_role('button',name='Бросить',exact=True).click()
page.wait_for_function('S.engine.rolls.length===1')
page.locator(".atlas-roll .atlas-die").first.wait_for()
assert page.locator(".atlas-roll .atlas-die").count()==2
page.keyboard.press("Escape")
