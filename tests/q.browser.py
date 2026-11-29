# Ready to Play uses the normal master and player screens across two stays.
page.set_viewport_size({'width':1360,'height':900})
page.evaluate("""async (hero) => {
  if (currentStay(S)) await execute('closeStay',{});
  if (S.journey) { S.journey=null; S.engine.phase='adventure'; commit(); }
  const regions=[{id:'ready-region',name:'Ремесленная долина',dc:0}];
  const nodes=[{id:'ready-place',name:'Застава испытаний',type:'city',visibility:'known',x:.2,y:.4,regionId:'ready-region'}];
  const items=[{id:'ready-medal',name:'Полевой медальон',category:'Снаряжение',quality:'common',value_gp:2},
    {id:'ready-blueprint',name:'Полевой чертёж',category:'Снаряжение',quality:'common',value_gp:1,blueprint_recipe_id:'ready-advanced'}];
  const recipes=[{id:'ready-recipe',name:'Полевой медальон',profession_id:'smithing',item_id:'ready-medal',
                  hours:5,quantity:1,rank:2,basic:false,service:'Оружейная'},
    {id:'ready-advanced',name:'Медальон старшего мастера',profession_id:'smithing',item_id:'ready-medal',
     hours:1,quantity:1,rank:5,basic:false}];
  const ingredients=[{id:'ready-mat',recipe_id:'ready-recipe',item_id:'ore',quantity:2}];
  const loot=[{id:'ready-mining',region_id:'ready-region',profession_id:'mining',item_id:'ore',weight:1,
               min_quantity:2,max_quantity:2,min_margin:0,hours:1,dc:0}];
  await execute('import',{mode:'new',pack:{regions,nodes,items,recipes,ingredients,loot}});
  await execute('stay',{location:'ready-place',region:'ready-region',days:1,hours:3,services:['Оружейная']});
  await execute('grantCatalogItem',{hero,item:'ready-blueprint',qty:2});
}""",miner)
tab('contracts')
btn('Новое местное поручение')
page.locator('#qt').fill('Урок полевого кузнеца')
page.locator('#questLocation').select_option('ready-place')
page.locator('#op0').fill('Попросить урок')
page.locator('#questMode0').select_option('master')
page.locator('#win0').fill('Кузнец показал приём.')
btn('Добавить награду за успех')
reward = page.locator('.errand-reward')
reward.locator('select').first.select_option('recipe')
reward.locator('select').nth(1).select_option('ready-recipe')
submit()
signout()
signin('miner')
tab('stay')
btn('Местные поручения')
btn('Попросить урок')
btn('Передать мастеру')
page.get_by_text('Поручение ожидает решения мастера.',exact=True).wait_for()
assert not page.evaluate("profile(S,chosen()).recipes.includes('ready-recipe')")
page.keyboard.press('Escape')
signout()
signin('gm')
tab('contracts')
btn('Поручения на рассмотрении · 1')
btn('Записать решение')
submit()
assert page.evaluate("id=>profile(S,id).recipes.includes('ready-recipe')",miner)
signout()
signin('miner')
tab('stay')
page.locator('#activitiesGrid button').filter(has_text='Горное дело').click()
submit()
page.keyboard.press('Escape')
tab('craft')
btn('Книга рецептов')
page.locator('#recipeQuery').fill('Полевой медальон')
page.locator('#recipeList .recipe-option').filter(has_text='Полевой медальон').click()
assert page.locator('#recipeDetail img[src^="assets/icons/"]').count() >= 1
btn('Начать проект')
page.wait_for_function("S.engine.projects.at(-1)?.recipe.id==='ready-recipe'")
page.locator('#craftBody .project-row').filter(has_text='Полевой медальон').get_by_role('button',name='Продолжить',exact=True).click()
submit()
left = page.evaluate('S.engine.projects.at(-1).left')
assert 0 < left < 5
signout()
signin('gm')
tab('stay')
btn('Управление стоянкой')
btn('Завершить стоянку')
assert 'Прогресс и материалы' in page.locator('#modalBody').inner_text()
submit()
assert page.evaluate('S.engine.projects.at(-1).left')==left
page.evaluate("""async () => execute('stay',{
  location:'ready-place',region:'ready-region',days:1,hours:8,services:['Оружейная']
})""")
signout()
signin('miner')
page.set_viewport_size({'width':390,'height':850})
tab('stay')
page.locator('#stayActive').get_by_role('button',name='Полевой медальон',exact=False).click()
page.locator('#craftBody .project-row').filter(has_text='Полевой медальон').get_by_role('button',name='Продолжить',exact=True).click()
submit()
assert page.evaluate("S.engine.projects.at(-1).status==='done'")
tab('bags')
assert page.locator('#bagRows').get_by_role('button',name='Полевой медальон × 1').is_visible()
btn('Полевой чертёж × 2')
btn('Изучить чертёж')
submit()
assert page.evaluate("profile(S,chosen()).recipes.includes('ready-advanced')")
assert page.locator('#bagRows').get_by_role('button',name='Полевой чертёж × 1').is_visible()
assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
signout()
signin('gm')
# Stress the normal “all recipes” view without changing any authored catalogue.
page.evaluate("""async () => {
  const recipe = S.engine.recipes.find((row) => row.id === 'ready-recipe');
  const recipes = Array.from({length:520},(_,i) => ({...recipe,id:'load-recipe-'+i,name:'Тестовый рецепт '+i}));
  const items = Array.from({length:520},(_,i) => ({id:'load-item-'+i,name:'Тестовый предмет '+i,category:'Прочее',quality:'common',value_gp:0}));
  await execute('import',{mode:'new',pack:{recipes,items}});
}""")
tab('craft')
btn('Книга рецептов')
btn('Все рецепты')
assert page.locator('#recipeList .recipe-option').count() <= 41
page.locator('#recipeQuery').fill('Тестовый рецепт 519')
assert page.locator('#recipeList .recipe-option').count()==1
tab('bank')
btn('Каталог предметов')
page.locator('#catalogQuery').fill('')
page.locator('#catalogCategory').select_option('')
assert page.locator('#catalogRows button').count()==60
page.locator('#catalogQuery').fill('Тестовый предмет 519')
assert page.locator('#catalogRows button').count()==1
page.keyboard.press('Escape')
checked = exported(page)
import_campaign(checked)
page.wait_for_function("tab==='home'")
restored = exported(page)
assert restored['company']['inventory']==checked['company']['inventory']
for key in ('projects','profiles','completions','companionRequests','contentPackages'):
    assert restored['engine'].get(key)==checked['engine'].get(key), key
