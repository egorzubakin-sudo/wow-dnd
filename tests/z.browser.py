# A private reply remains readable after review and hidden from unrelated participants.
page.set_viewport_size({'width':1400,'height':870})
page.evaluate("""window.questGM=actor; window.questHero=chosen();
window.questPlayer={role:'player',nick:'quest-test',name:'Игрок',heroes:[questHero]};
switchTab('contracts')""")
def quest_button(label):
    page.get_by_role('button',name=label,exact=True).last.click()
quest_button('Быстрое задание')
page.locator('#quickTitle').fill('Отвлечь капитана')
page.locator('#quickStory').fill('Пока дозор осматривает трюм, задержите капитана у причала.')
page.locator('#quickHero').select_option(page.evaluate('questHero'))
page.locator('#quickGold').fill('3')
quest_button('Опубликовать')
page.wait_for_function("!busy && S.contracts.at(-1).title==='Отвлечь капитана'")
page.evaluate("""window.replyQuest=S.contracts.at(-1).id; window.replyGold=profile(S,questHero).wallet;
activateAccount(questPlayer);switchTab('contracts');selectBoardQuest(replyQuest)""")
quest_button('Доступны здесь')
assert page.locator('#boardQuestDetail').get_by_text('Отвлечь капитана',exact=True).is_visible()
quest_button('Предложить своё решение')
page.locator('#questProposal').fill('Приглашу капитана сыграть в кости.')
quest_button('Передать мастеру')
page.wait_for_function("!busy && pendingErrands(S,questHero).some(r=>r.quest===replyQuest)")
page.evaluate("activateAccount(questGM);switchTab('contracts')")
assert page.evaluate("uxNotifications().some(r=>r.k==='questAnswer' && r.name.includes('Отвлечь капитана'))")
quest_button('Ответы игроков')
page.locator('#answerSearch').fill('кости')
page.locator('#answerRows .quest-conversation').filter(has_text='Отвлечь капитана').get_by_role('button').click()
page.locator('#npcResult').fill('Капитан отвлёкся. Дозор успел проникнуть в трюм.')
page.locator('#engineForm button[type=submit]').click()
page.wait_for_function('!busy && profile(S,questHero).wallet===replyGold+3')
page.evaluate("activateAccount(questPlayer);switchTab('contracts')")
page.set_viewport_size({'width':390,'height':870})
page.locator('#kitNotifications').click()
page.locator('#modalBody button').filter(has_text='Мастер ответил').filter(has_text='Отвлечь капитана').click()
assert 'Капитан отвлёкся' in page.locator('#modalBody').inner_text()
page.keyboard.press('Escape')
quest_button('Мои ответы')
page.locator('#answerSearch').fill('капитана сыграть')
assert page.locator('#answerRows .quest-conversation').count()==1
assert page.evaluate("document.documentElement.scrollWidth <= innerWidth && $('modalBody').scrollWidth <= $('modalBody').clientWidth")
page.evaluate("closeModal();activateAccount(questGM);questFilter='all';switchTab('contracts')")

# The journal prototype keeps the selected quest and the action bar usable on narrow screens.
page.evaluate("activateAccount(questPlayer);questFilter='all';switchTab('contracts')")
for width in (320,390,768,1280):
    page.set_viewport_size({'width':width,'height':870})
    page.locator('.kit-quest-line').filter(has_text='Отвлечь капитана').first.click()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),width
    assert page.locator('#boardQuestDetail .quest-state').inner_text()=='Выполнено'
    assert page.locator('#boardQuestDetail .quest-prize').is_visible()
    if width<=1000:
        page.locator('.quest-return').click()
        assert page.evaluate('document.activeElement.matches(\'.kit-quest-line[aria-pressed=true]\')')
page.evaluate("activateAccount(questGM);switchTab('contracts')")

# Personal pins follow the hero and current quest state, without changing the campaign.
page.evaluate("activateAccount(questPlayer);switchTab('contracts');selectBoardQuest(replyQuest)")
quest_button('Закрепить на главной')
page.evaluate("switchTab('home')")
goal = page.locator('#homeGoals .home-goal').filter(has_text='Отвлечь капитана')
assert 'Выполнено' in goal.inner_text()
page.evaluate("activateAccount(questGM);switchTab('home')")
assert not goal.count()
page.evaluate("activateAccount(questPlayer);switchTab('home')")
for width in (320,390,1400):
    page.set_viewport_size(dict(width=width,height=870))
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert goal.is_visible()
page.evaluate("window.oldLayout=S.settings.playerLayout; S.settings.playerLayout=playerLayout({hidden:['home.brief']});render()")
assert not page.locator('#homeGoals').count()
page.evaluate("S.settings.playerLayout=oldLayout; render()")
goal.click()
page.locator('#modalBody .goal-pin').click()
assert not goal.count()
page.evaluate("closeModal();activateAccount(questGM);switchTab('home')")
