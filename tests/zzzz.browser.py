# Keep activity and visibility fixtures in its own browser storage.
downtime = browser.new_page()
downtime.set_default_timeout(5000)
downtime.on('pageerror',lambda e:errors.append(str(e)))
downtime.goto(page.url)
downtime.locator('#nick').fill('cartographer')
downtime.locator('#pass').fill('atlas-test-pw')
downtime.locator('#authForm button').click()
downtime.locator('body:not(.locked)').wait_for()
downtime.set_viewport_size(dict(width=390,height=844))
downtime.evaluate("""() => {
  window.gm = actor;
  const hero = chosen();
  S.engine.phase="stay";
  S.engine.stays=[{id:"visit",name:"У озера",start:1,hours:6,days:1,spent:{},history:[]}];
  activateAccount({role:"player",heroes:[hero],nick:"traveller"});
  switchTab("stay");
}""")
downtime.get_by_role('button',name='Отдохнуть',exact=True).click()
assert downtime.locator('[value="sleep"]').is_disabled()
downtime.locator('[value="table"]').check()
downtime.locator('#engineForm button[type=submit]').click()
downtime.wait_for_function('remaining(S,chosen())===4')
downtime.get_by_role('button',name='Заняться делом',exact=True).click()
downtime.fill('#personalNote','Зайду к рыбаку <b>один</b>')
downtime.locator('#engineForm button[type=submit]').click()
downtime.wait_for_function('remaining(S,chosen())===3')
downtime.evaluate('activateAccount(gm);switchTab("stay")')
downtime.locator('.personal-log summary').click()
assert '<b>один</b>' in downtime.locator('.personal-log').inner_text()
downtime.evaluate("switchTab('worldbook')")
downtime.get_by_role('button',name='Видимость',exact=True).click()
downtime.locator('#visibilityRows input').first.uncheck()
downtime.locator('#engineForm button[type=submit]').click()
downtime.wait_for_function('S.worldBook.chapters[0].hidden')
assert downtime.evaluate('normalize(JSON.parse(JSON.stringify(S))).worldBook.chapters[0].hidden')
downtime.evaluate("""activateAccount({role:"observer",nick:"visitor",heroes:[]});switchTab("worldbook")""")
assert downtime.evaluate("!uxRecords().some(r=>r.k==='chapter'&&r.id===S.worldBook.chapters[0].uxid)")
assert not downtime.locator('#main button[onclick*=editRecordVisibility]').count()
downtime.close()
