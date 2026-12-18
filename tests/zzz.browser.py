# Keep synthetic map data in its own browser storage.
world = browser.new_page()
world.set_default_timeout(5000)
world.on('pageerror',lambda e:errors.append(str(e)))
world.goto(page.url)
world.locator('#nick').fill('cartographer')
world.locator('#pass').fill('atlas-test-pw')
world.locator('#authForm button').click()
world.locator('body:not(.locked)').wait_for()
world.set_viewport_size(dict(width=1280,height=800))
world.evaluate("""() => {
  S.settings.playerLayout = {hidden:[]};
  const id = "watch208", maps = mapData(S);
  S.nodes.push({id,name:"Дальний пост",type:"fort",desc:"Сигнальный огонь",visibility:"public"});
  maps.mapPlacements.push({id,node_id:id,map_id:overviewMap,x:.5,y:.5});
  S.company.location = id;
  portalData().people.push({id:"scout208",location:id,title:"Страж маяка"},
    {id:"spy208",location:id,title:"Скрытый разведчик",hidden:true});
  activateAccount({role:"observer",nick:"watch208",heroes:[]});
  activeSheet=overviewMap; selected=null; resetView(); switchTab("map");
}""")
world.locator('#mapExpand').click()
assert world.locator('.interaction-map.map-wide').is_visible()
marker=world.locator('[data-node="watch208"]')
marker.focus()
assert 'Сигнальный огонь' in world.locator('#mapPlaceTip').inner_text()
assert marker.locator('.party-ring').count()==1
marker.press('Enter')
assert 'Страж маяка' in world.locator('#sidebar').inner_text()
assert 'Скрытый разведчик' not in world.locator('#sidebar').inner_text()
world.evaluate("S.settings.playerLayout.hidden=['people','contracts'];drawMap();renderSidebar()")
assert 'Страж маяка' not in world.locator('#sidebar').inner_text()
assert world.locator('#sidebar .quest-node-list').count()==0
world.evaluate("S.settings.playerLayout.hidden=[];node('watch208').visibility='rumor';drawMap();renderSidebar()")
world.set_viewport_size(dict(width=390,height=844))
world.wait_for_timeout(250)
marker.focus()
assert 'по слухам' in world.locator('#mapPlaceTip').inner_text()
assert 'Сигнальный огонь' not in world.locator('#sidebar').inner_text()
assert 'Страж маяка' not in world.locator('#sidebar').inner_text()
assert world.locator('.place-jump').is_visible()
assert world.evaluate("document.documentElement.scrollWidth <= innerWidth")
world.keyboard.press('Escape')
assert not world.locator('.map-wide').count()
world.close()
