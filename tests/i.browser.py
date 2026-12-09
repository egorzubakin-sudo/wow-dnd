# Exercise visual navigation against a filled, isolated browser campaign.
import os
page.set_viewport_size({'width':1280,'height':960})
page.evaluate("""()=>{
  const art=S.engine.regions.find(x=>safeImage(x.image)).image;
  const at=S.nodes[0].id, meta={day:1,year:S.company.year,location:at,faction:'f0'};
  S.portal.people.push({...meta,id:'visual-friend',title:'Лира Рассветная',source:'Разведчица',category:'Союзник',body:'Знает тропы к заставе.',attitude:'Доверяет компании',image:art},
    {...meta,id:'visual-contact',title:'Старый картограф',category:'Знакомый',body:'Ведёт путевой журнал.'},
    {...meta,id:'visual-secret',title:'Тайный посланник',hidden:true,body:'Секрет'});
  S.portal.news.push({...meta,id:'visual-news',title:'Открыта переправа',category:'Торговля',body:'Первый караван прибыл к заставе.',image:art});
  S.portal.rumors.push({...meta,id:'visual-rumor',title:'Огни у реки',body:'Рыбаки видели свет.',truth:'partial'});
  S.portal.chronicle.push({...meta,id:'visual-history',title:'Запись о переправе',body:'Здесь начался путь.'});
  S.portal.mail.push({...meta,id:'visual-mail',title:'Письмо картографа',source:'Лира',body:'Буду ждать на переправе.'},
    {...meta,id:'visual-mail-secret',title:'Тайное письмо',hidden:true,body:'Письмо мастера.'});
  S.portal.codex.push({...meta,id:'visual-article',title:'Пути у реки',category:'География',body:'# Брод\\nПуть открыт.\\n# Перевоз\\nРаботает на рассвете.'});
  S.portal.achievements.push({...meta,id:'visual-ach-secret',title:'Секретная коллекция',secret:true,grants:[]});
  S.contracts.push({id:'visual-contract',title:'Доставить письмо',status:'available',desc:'Лира просит передать конверт.',objectives:'Добраться до заставы.',giver:'visual-friend',faction:'f0',location:at,reward:'Монета',rewardSecret:'Ключ от тайника',rewardRevealed:false,rewards:[]});
  S.company.staff.push({id:'visual-staff',name:'Тихий кузнец',role:'Кузнец',image:art,desc:'Работает в лагере.'});
  S.worldBook.chapters[1].text='Здесь сохранён текст кампании.';
  if(!S.diplomacy.length) S.diplomacy.push({id:'visual-diplomacy',a:S.factions[0].id,b:S.factions[1].id,state:'cooperation',desc:'Открыт путь для караванов.'});
  commit();
}""")
tab('people')
assert page.locator('.person-card').count()==3
page.locator('#peopleStatus').select_option('Союзник')
assert page.locator('.person-card').count()==1
btn('Список')
assert page.locator('.people-gallery.is-list').is_visible()
btn('Галерея')
page.locator('#peopleStatus').select_option('')
page.locator('#portalSearch').fill('лира')
page.locator('.person-card .person-open').click()
assert page.get_by_text('Знает тропы к заставе.',exact=True).is_visible()
assert page.locator('#modalBody').get_by_role('button',name='Доставить письмо',exact=False).is_visible()
page.locator('#modalBody summary[aria-label="Действия с досье"]').click()
btn('Связи и знакомство')
page.locator('#personHistory').fill('Сошлись у переправы.')
page.get_by_text('Связанные персонажи',exact=True).click()
page.get_by_role('checkbox',name='Старый картограф').check()
page.locator('#engineForm button[type=submit]').click()
assert page.locator('#modalBody').get_by_text('Сошлись у переправы.').is_visible()
assert page.locator('#modalBody').get_by_role('button',name='Старый картограф',exact=False).is_visible()
page.evaluate('closeModal()')
tab('factions')
page.locator('.faction-overview .visual-open').first.click()
for name in ('Представители','Территории','Дипломатия','Задания','Репутация и привилегии'):
    page.locator('#modalBody').get_by_role('button',name=name,exact=True).click()
    assert page.locator('#factionPanel').inner_text().strip()
page.locator('#modalBody summary[aria-label="Действия с фракцией"]').click()
page.locator('#modalBody').get_by_role('button',name='Обложка и эмблема').click()
page.locator('#factionEmblem').set_input_files({'name':'crest.png','mimeType':'image/png','buffer':__import__('base64').b64decode(img.split(',')[1])})
submit()
tab('codex')
page.locator('.codex-category').filter(has_text='География').locator('button').click()
page.locator('.codex-articles').get_by_text('Пути у реки',exact=True).click()
assert page.locator('.reader-toc').get_by_role('button',name='Перевоз').is_visible()
page.evaluate('closeModal()')
btn('Все категории')
tab('news')
assert page.locator('.featured-story').get_by_text('Открыта переправа',exact=True).is_visible()
btn('Слухи')
assert page.locator('.featured-story').get_by_text('Огни у реки',exact=True).is_visible()
tab('bank')
btn('Все владельцы')
assert page.locator('.inventory-slot').count()>0
btn('Таблица')
assert page.locator('table').is_visible()
btn('Ячейки')
btn('Банк компании')
assert page.evaluate("bankOwner===''")
btn('Сумки героя')
assert page.evaluate("bankOwner==='member:'+chosen()")
btn('Все владельцы')
tab('contracts')
assert page.locator('.kit-quest-list h3').all_text_contents()==['Контракты','Местные поручения']
page.locator('.kit-quest-line').filter(has_text='Доставить письмо').click()
assert page.locator('#boardQuestDetail').get_by_text('Добраться до заставы.').is_visible()
# Upload a section cover and verify it survives a campaign export.
page.locator('.section-cover summary[aria-label="Оформление раздела"]').click()
btn('Изменить обложку')
page.locator('#cover').set_input_files({'name':'page.png','mimeType':'image/png','buffer':__import__('base64').b64decode(img.split(',')[1])})
submit()
assert page.locator('.section-cover .has-art img').is_visible()
assert exported(page)['settings']['visual']['covers']['contracts'].startswith('data:image/png')
tab('mail')
page.get_by_role('button',name='Письмо картографа',exact=False).click()
assert page.locator('#kitMailLetter').get_by_text('Буду ждать на переправе.').is_visible()
assert page.evaluate("uxReadSet()[1].has('mail:visual-mail')")
tab('worldbook')
page.locator('.world-toc button').nth(1).click()
assert page.locator('.world-chapter').get_by_text('Здесь сохранён текст кампании.').is_visible()
tab('camp')
page.locator('.camp-grid .talent summary').first.click()
assert page.locator('.camp-grid .talent[open]').get_by_text('Условия:',exact=False).is_visible()
tab('company')
assert not page.locator('.kit-stat-grid').count()
tab('hero')
assert page.locator('.kit-stat-grid > div').count()==6
page.locator('.kit-stat-grid button').first.click()
assert page.locator('#stat').input_value()=='str'
page.evaluate('closeModal()')
tab('diplomacy')
assert page.locator('.dip-card').first.is_visible()
screens=os.environ.get('ATLAS_REVIEW_DIR')
page.evaluate("$('toast').classList.add('hidden')")
scenes=page.evaluate("NAV_BANDS.flatMap(([,items])=>items.map(([scene])=>scene))")
for width in (1440,360,390,430):
    page.set_viewport_size({'width':width,'height':960})
    for scene in scenes:
        tab(scene)
        assert page.locator('#kitTop').is_visible(), scene
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (
            width, scene, page.evaluate("""() => [...document.querySelectorAll('#main *')]
                .filter(el => el.getBoundingClientRect().right > innerWidth && el.offsetWidth)
                .slice(0, 8).map(el => [el.tagName, el.id, String(el.className)])""")
        )
        if screens and width in (1440,390):
            page.evaluate('window.scrollTo(0,0)')
            page.screenshot(path=f'{screens}/{scene}-{width}.png',animations='disabled')
signout()
signin('miner')
tab('people')
assert not page.locator('.person-card').filter(has_text='Тайный посланник').count()
assert not page.locator('.visual-card-menu summary').count()
tab('contracts')
page.locator('.kit-quest-line').filter(has_text='Доставить письмо').click()
assert not page.locator('#boardQuestDetail').get_by_text('Ключ от тайника').count()
tab('mail')
assert not page.get_by_text('Тайное письмо').count()
tab('achievements')
assert not page.get_by_text('Секретная коллекция').count()
signout()
signin('gm')
wait_for_db(page,"async()=>!!(await dbGet())?.settings.visual?.covers?.contracts")
