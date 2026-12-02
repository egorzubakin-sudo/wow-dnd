from os import getenv

# Confirmed commands retain live nodes on the three frequently used screens.
page.set_viewport_size({'width':390,'height':844})
page.evaluate("""async () => {
  const item={id:'perf-ore',name:'Руда для замера <образец>',category:'Материалы',quality:'common',value_gp:1};
  const items = [item,...Array.from({length:500},(_,i)=>({...item,id:'perf-item-'+i,name:'Ресурс '+i}))];
  const recipe = {id:'perf-recipe',name:'Проверочный рецепт',profession_id:'smithing',item_id:item.id,
    hours:1,quantity:1,rank:2,basic:true};
  const recipes = [recipe,...items.slice(1).map((row,i)=>({...recipe,id:'perf-recipe-'+i,name:'Редкий рецепт '+i,item_id:row.id}))];
  await execute('import',{pack:{items,recipes},mode:'new'});
  window.perfHero=chosen();
  await execute('grantCatalogItem',{hero:window.perfHero,item:item.id,qty:1});
  switchTab('bags');
  window.perfBag=document.querySelector('#bagRows');
  window.perfStack=[...window.perfBag.querySelectorAll('button')].find(el=>el.getAttribute('aria-label').includes('Руда для замера'));
  window.perfIcon=window.perfStack.querySelector('img');
  await execute('grantCatalogItem',{hero:window.perfHero,item:item.id,qty:2});
}""")
assert page.evaluate("window.perfBag===$('bagRows') && window.perfStack.isConnected && window.perfIcon===window.perfStack.querySelector('img')")
assert page.get_by_role('button',name='Руда для замера <образец> × 3').is_visible()
page.evaluate("openCraftTab('recipes')")
btn('Все рецепты')
page.locator('#recipeQuery').fill('Проверочный рецепт')
page.locator('.kit-recipe-filters').evaluate('(el)=>{el.open=true}')
page.locator('#craftQty').fill('4')
page.evaluate("""async () => {
  window.perfQuery=$('recipeQuery');
  window.perfQty=$('craftQty');
  window.perfRecipe=document.querySelector('[data-row-key="perf-recipe"]');
  await execute('grantCatalogItem',{hero:window.perfHero,item:'perf-ore',qty:1});
}""")
assert page.evaluate("window.perfQuery===$('recipeQuery') && window.perfRecipe.isConnected && document.querySelector('.kit-recipe-filters').open")
assert page.locator('#recipeQuery').input_value() == 'Проверочный рецепт'
assert page.evaluate("window.perfQty===$('craftQty') && document.activeElement===window.perfQty")
assert page.locator('#craftQty').input_value() == '4'
tab('workshop')
page.locator('[data-workshop-section=items]').click()
page.locator('#workshopQuery').fill('Руда для замера')
page.locator('[data-record="perf-ore"]').click()
page.evaluate("""async () => {
  window.perfWorkshopQuery=$('workshopQuery');
  window.perfEditor=$('inlineEngineForm');
  await execute('catalogEdit',{table:'items',mode:'update',rows:[{id:'perf-item-0',desc:'Изменение соседней записи'}]});
}""")
assert page.evaluate("window.perfWorkshopQuery===$('workshopQuery') && window.perfEditor===$('inlineEngineForm')")
assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
if getenv('ATLAS_BENCHMARK'):
    for screen, route, command in (
        ('bags', "switchTab('bags')", 'grantCatalogItem'),
        ('recipes', "openCraftTab('recipes')", 'grantCatalogItem'),
        ('workshop', "switchTab('workshop')", 'catalogEdit'),
    ):
        page.evaluate(route)
        print(screen, page.evaluate("""command => {
          const full = [], partial = [];
          const measure = (update, samples) => {
            const start = performance.now();
            update();
            document.querySelector('#main').getBoundingClientRect();
            samples.push(performance.now()-start);
          };
          for (let i=0;i<11;i++) {
            measure(render,full);
            measure(() => {
              if (!refreshCommandScreen(command)) throw new Error('Expected partial update');
            },partial);
          }
          const median = samples => samples.sort((a,b)=>a-b)[5];
          return {full_ms:median(full),partial_ms:median(partial)};
        }""",command), flush=True)
assert page.evaluate("""async () => {
  const canvas=document.createElement('canvas');
  canvas.width=2000; canvas.height=1000;
  canvas.getContext('2d').fillRect(0,0,2000,1000);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  const file=new File([blob],'portrait.png',{type:'image/png'});
  const src=await readImage(file,'portrait');
  const img=new Image(); img.src=src; await img.decode();
  return img.naturalWidth===720 && img.naturalHeight===360;
}""")
page.locator('[data-workshop-section=overview]').click()
