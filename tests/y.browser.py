# A campaign layout must survive master/player switches and preserve existing content.
page.evaluate("closeModal(); switchTab('workshop')")
page.locator('[data-workshop-section="layout"]').click()
snapshot = page.evaluate("JSON.stringify([S.company.inventory,S.engine.recipes])")
for k in ('bags','bank','craft.professions','craft.recipes','craft.projects','hero.stats','hero.professions','company.staff','home.inbox','stay.history'):
    page.locator(f'[data-part="{k}"]').uncheck()
page.locator('[data-block="phase"] [data-move="-1"]').click()
page.locator('[data-block="phase"] select').select_option('full')
page.locator('#layoutApply').click()
page.wait_for_function('S.settings.playerLayout?.order[0] === "phase" && !busy')
assert page.locator('#nav [aria-label="Сумки"]').count()==1
page.evaluate("previewHero(S.company.members[0].id)")
assert page.locator('#heroProfileTabs [aria-pressed=true]').inner_text()=='Биография'
assert not page.locator('#nav [aria-label="Сумки"]').count()
assert not page.locator('#nav [aria-label="Общий банк"]').count()
assert not page.locator('.kit-quick').get_by_text('Рецепты').count()
assert page.evaluate("!uxRecords().some(r=>['item','recipes','professions'].includes(r.k))")
page.evaluate("switchTab('craft')")
assert page.locator('#craftTabs button').all_inner_texts()==['Торговля']
assert not page.locator('.trade-production').is_visible()
page.evaluate("switchTab('company')")
assert not page.locator('#companyStaff').count()
page.evaluate("switchTab('bags')")
assert page.evaluate("tab==='home'")
assert not page.locator('[data-home=inbox]').count()
assert page.locator('[data-home]').first.get_attribute('data-home')=='phase'
for width in (1440,390):
    page.set_viewport_size({'width':width,'height':900})
    for key in ('home','hero','stay','craft','company','camp'):
        page.evaluate('t=>switchTab(t)',key)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),(key,width)
        assert not page.locator('[data-panel="stay.history"]').is_visible()
page.evaluate("returnFromHeroView(); switchTab('workshop')")
assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
page.locator('[data-part="craft"]').uncheck()
page.locator('#layoutPreview').click()
page.wait_for_function('S.settings.playerLayout.hidden.includes("craft") && previewReadOnly && !busy')
page.evaluate("switchTab('craft')")
assert page.evaluate("tab==='home'")
assert not page.locator('#nav [aria-label="Ремесло"]').count()
page.evaluate("returnFromHeroView(); switchTab('workshop')")
page.locator('#layoutReset').click()
page.wait_for_function('!S.settings.playerLayout && !busy')
assert page.evaluate("JSON.stringify([S.company.inventory,S.engine.recipes])")==snapshot
page.evaluate("previewHero(S.company.members[0].id); switchTab('craft')")
assert page.locator('#craftTabs button').count()==4
page.evaluate('returnFromHeroView()')
