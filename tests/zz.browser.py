# The company card keeps the sender selected and preselects the recipient.
page.evaluate("""() => {
  window.crewMaster=actor;
  window.sender207=chosen();
  S.company.members.push({id:"scout207",name:"Дозорная",active:true,bio:"Ведёт отряд через горы."});
  S.journal.unshift({kind:"travel",id:"travel207",title:"У перевала",day:1,year:S.company.year},
    {kind:"story",id:"secret207",title:"Тайна перевала",hidden:true});
  activateAccount({role:"player",nick:"courier207",heroes:[sender207]});
  switchTab("company");
}""")
for width in (1400,390,320):
    page.set_viewport_size(dict(width=width,height=864))
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
page.locator('[data-hero="scout207"] .company-member-open').click()
assert "Ведёт отряд" in page.locator('#modalBody').inner_text()
assert page.evaluate('chosen()===sender207')
page.locator('#modalBody').get_by_text('Написать',exact=True).click()
page.locator('#peerSubject').fill('Переправа на рассвете')
page.locator('#peerBody').fill('Жди у брода.')
submit()
page.evaluate("""activateAccount({role:'player',nick:'scout207',heroes:['scout207']});switchTab('mail')""")
page.locator('.kit-mail-layout button').filter(has_text='Переправа на рассвете').click()
assert 'Жди у брода.' in page.locator('#kitMailLetter').inner_text()
page.locator('#kitMailLetter').get_by_text('Ответить',exact=True).click()
assert page.locator('#peerSubject').is_visible()
page.evaluate("""closeModal();activateAccount({role:'observer',nick:'watch207',heroes:[]});switchTab('chronicle')""")
assert page.evaluate("!uxRecords().some(r=>r.name==='Переправа на рассвете')")
assert 'У перевала' in page.locator('.chronicle-timeline').inner_text()
assert 'Тайна перевала' not in page.locator('.chronicle-timeline').inner_text()
page.evaluate("activateAccount(crewMaster);switchTab('company')")
