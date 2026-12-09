from os import getenv
"""Exercise the real browser SDK with intercepted Supabase HTTP responses."""
import base64
from copy import deepcopy
from functools import partial
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from shutil import which
from threading import Thread
import time
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
origin = 'https://grllbjrsygszfqnllnsa.supabase.co'
campaign_id = '10000000-0000-0000-0000-000000000001'
import_id = '20000000-0000-0000-0000-000000000001'
master_id = '00000000-0000-0000-0000-000000000001'
player_id = '00000000-0000-0000-0000-000000000002'
asset = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+rRFkAAAAASUVORK5CYII='
asset_bytes = base64.b64decode(asset.split(',')[1])
media_prefix = f'{campaign_id}/{import_id}/'
map_file = sha256(asset_bytes).hexdigest() + '.png'
map_ref = 'atlas-storage:v1:' + map_file
catalog_ref = 'atlas-storage:v1:' + 'a'*64 + '.png'
map_read_failures = 0
backup = {'version': 1, 'company': {'gold': 50, 'members': [{'id': 'h1', 'name': 'Арья', 'image': asset}]},
          'nodes': [], 'routes': [], 'factions': [], 'settings': {'heroIcon': asset}, 'journal': [{'text': 'Заметка мастера'}]}
calls = []
uploaded = []
uploaded_doc = None
server_revision = 0
subscriptions = {}
world_place = "Порт"
game_enabled = False
game_state = {'version':1, 'factions':[], 'routes':[], 'settings':{'achievementBookInstalled':True},
              'nodes':[{'id':'town','x':.5,'y':.5,'name':'Порт','visibility':'known'}],
              'company':{'name':'Онлайн-проверка','day':1,'year':27,'location':'town','gold':50,
                         'members':[{'id':'h1','name':'Арья','active':True}],
                         'inventory':[{'id':'amulet-stack','item_id':'amulet','name':'Амулет дозора',
                                       'qty':1,'owner':'member:h1','category':'Снаряжение','quality':'common'}],
                         'staff':[],'talents':{}}, 'contracts':[], 'journal':[], 'portal':{},
              'engine':{'schemaVersion':1,'receipts':[],'rolls':[],
                        'profiles':{'h1':{'wallet':5,'level':1,'skills':{},'tools':[],'professions':[],'recipes':[],
                                          'stats':dict.fromkeys(('str','dex','con','int','wis','cha'),10)}},
                        'phase':'stay','stays':[{
                  'id':'stay','name':'Общая стоянка','location':'town','days':1,'hours':8,'start':1,
                  'history':[],'spent':{},'services':[]}],
                  'items':[{'id':'lantern','name':'Фонарь дозорного','category':'Снаряжение','quality':'common','value_gp':5},
                           {'id':'amulet','name':'Амулет дозора','category':'Снаряжение','quality':'common',
                            'value_gp':1,'image':catalog_ref,'autoIconId':'misc:Bag_01'}],
                  'professions':[],'projects':[],'loot':[],'solutions':[],'completions':[],'recipes':[]}}


def user_from_token(token):
    try:
        segment=token.split('.')[1]
        return json.loads(base64.urlsafe_b64decode(segment+'='*(-len(segment)%4)))['sub']
    except (IndexError,KeyError,ValueError):
        return None

def send_revision(user, revision):
    socket, join, topic = subscriptions[user]
    socket.send(json.dumps([join, None, topic, 'postgres_changes', {'ids': [1], 'data': {
        'schema':'public', 'table':'atlas_campaigns', 'type':'UPDATE', 'record': {
            'id':campaign_id, 'name':'Онлайн-проверка', 'revision':revision},
        'columns': [{'name':'id','type':'uuid'}, {'name':'name','type':'text'}, {'name':'revision','type':'int8'}],
    }}]))

def realtime_socket(socket):
    def frame(message):
        join, ref, topic, event, payload = json.loads(message)
        reply = {}
        if event == 'phx_join':
            reply['postgres_changes'] = [dict(payload['config']['postgres_changes'][0], id=1)]
            subscriptions[user_from_token(payload.get("access_token",""))] = (socket, join, topic)
        if event in ('phx_join', 'phx_leave', 'heartbeat'):
            socket.send(json.dumps([join, ref, topic, 'phx_reply', {'status':'ok', 'response':reply}]))
    socket.on_message(frame)

def fake_token(sub):
    def segment(value):
        return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')
    return '.'.join([segment({'typ': 'JWT', 'alg': 'HS256'}),
                     segment({'sub': sub, 'exp': int(time.time())+3600, 'role': 'authenticated'}), 'unused'])

def intercept(route):
    global server_revision, uploaded_doc, map_read_failures
    request = route.request
    active_user=user_from_token(request.headers.get("authorization","").removeprefix("Bearer "))
    path = urlsplit(request.url).path
    method = request.method
    if not request.url.startswith(origin + '/'):
        if request.url.startswith(f'http://127.0.0.1:{server.server_port}/'):
            return route.continue_()
        return route.abort()
    calls.append((method, path))
    headers = {'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS',
               'access-control-allow-headers': '*'}
    def respond(data, status=200):
        return route.fulfill(status=status, headers=headers, json=data)
    if method == 'OPTIONS':
        return route.fulfill(status=204, headers=headers)
    if path == '/functions/v1/atlas-play':
        if not game_enabled:
            return respond({'error':'Функция ещё не развёрнута'},404)
        args=request.post_data_json
        assert args['campaign']==campaign_id
        if args['action']=='catalogImage':
            assert active_user==player_id and args['ref']==catalog_ref
            return route.fulfill(status=200,headers=headers,content_type='application/octet-stream',body=asset_bytes)
        if args['action']=='mapImage':
            assert active_user==player_id and args['sheet']=='public-sheet'
            return route.fulfill(status=200,headers=headers,content_type='application/octet-stream',body=asset_bytes)
        if args['action']=='command':
            if active_user==player_id:
                assert args['payload']['hero']=='h1'
                assert args['revision']==server_revision
                if args['name']=='tradeDonation':
                    assert args.get('viewDelta')==1 and args['payload']['amount']==1
                    base=server_revision
                    server_revision+=1
                    game_state['company']['gold']+=1
                    game_state['engine']['profiles']['h1']['wallet']-=1
                    return respond({'revision':server_revision,'delta':{'base':base,'top':{'values':{},'removed':[]},
                        'sections':{'company':{'values':{'gold':game_state['company']['gold']},'removed':[]},
                                    'engine':{'values':{'profiles':game_state['engine']['profiles']},'removed':[]}}}})
                assert args['name']=='rest'
                spent=game_state['engine']['stays'][0]['spent']
                spent['h1']=spent.get('h1',0)+args['payload']['hours']
            elif args['name']=='catalogRemove':
                assert args['revision']==server_revision
                assert args['payload']=={'entries':[{'table':'items','id':'disposable'}]}
                game_state['engine']['items']=[row for row in game_state['engine']['items'] if row['id']!='disposable']
            else:
                assert args['name']=='masterSave'
                game_state.update(deepcopy(args['payload']['document']))
                map_data = game_state.get('map')
                if map_data and map_data['src'].startswith('data:'):
                    assert map_data['src'] == asset
                    map_data['src'] = map_ref
            server_revision+=1
        return respond({'document':game_state,'revision':server_revision,'prefix':media_prefix,'shareMap':True,'mapLayout':True,
                        'actor':{'nick':active_user,'name':'Игрок' if active_user==player_id else 'Мастер',
                                 'heroes':['h1'] if active_user==player_id else [],
                                 'role':'player' if active_user==player_id else 'master'}})
    if path == '/auth/v1/token' and method == 'POST':
        email = request.post_data_json['email']
        active_user = master_id if email == 'gm@example.test' else player_id
        return respond({'access_token': fake_token(active_user), 'refresh_token': 'local-fake-refresh',
                        'expires_in': 3600, 'token_type': 'bearer',
                        'user': {'id': active_user, 'aud': 'authenticated', 'email': email}})
    if path == '/auth/v1/logout':
        return route.fulfill(status=204, headers=headers)
    if path == '/rest/v1/atlas_members':
        return respond([{'campaign_id': campaign_id, 'user_id': active_user,
                         'nickname': 'Мастер' if active_user == master_id else 'Игрок',
                         'role': 'master' if active_user == master_id else 'player'}])
    if path == '/rest/v1/atlas_campaigns':
        return respond([{'id': campaign_id, 'name': 'Онлайн-проверка', 'revision': server_revision}])
    if path == '/rest/v1/atlas_heroes':
        return respond([{'hero_id': 'h1', 'name': 'Арья', 'portrait_path': None}])
    if path == '/rest/v1/atlas_hero_links':
        return respond([])
    if path.endswith('/atlas_manage_member') and active_user == master_id:
        assert request.post_data_json == {'p_campaign': campaign_id, 'p_user': player_id,
                                          'p_nickname': 'Следопыт', 'p_role': 'player', 'p_heroes': ['h1']}
        return respond(None)
    if path == '/rest/v1/atlas_world':
        return respond([{'nodes': [{'id': 'town','name': world_place, 'x': 0.4, 'y': 0.5}], 'routes': [], 'map_path': None,
                         'map_width': None, 'map_height': None}])
    if path.endswith('/atlas_manage_uploads') and active_user == master_id:
        return respond([])
    if path.endswith('/atlas_begin_import') and active_user == master_id:
        assert request.post_data_json == {'p_campaign': campaign_id, 'p_revision': server_revision}
        return respond(import_id)
    if path.endswith('/atlas_finish_import') and active_user == master_id:
        args = request.post_data_json
        assert args['p_import'] == import_id and args['p_share_world'] and not args['p_share_images']
        uploaded_doc = args['p_document']
        assert uploaded_doc['settings']['heroIcon'] == uploaded_doc['company']['members'][0]['image']
        assert uploaded_doc['settings']['heroIcon'].startswith('atlas-storage:v1:')
        assert uploaded
        server_revision += 1
        return respond(server_revision)
    if path.endswith('/atlas_export_campaign') and active_user == master_id:
        return respond({'document': uploaded_doc, 'prefix': f'{campaign_id}/{import_id}/'})
    if path.startswith('/storage/v1/object/') and path.endswith('.png'):
        if method == 'POST' and active_user == master_id:
            uploaded.append(path)
            return respond({'Key': 'atlas-campaign-media/' + path.split('/atlas-campaign-media/',1)[1]})
        if method == 'GET':
            if path.endswith(media_prefix + map_file) and game_state.get('map') and map_read_failures:
                map_read_failures -= 1
                return respond({'message': 'Storage temporarily unavailable'}, 503)
            return route.fulfill(status=200, headers=headers, content_type='image/png',
                                 body=asset_bytes)
    return respond({'message': 'Unexpected request ' + method + ' ' + path}, 400)

class Local(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

server = ThreadingHTTPServer(('127.0.0.1',0), partial(Local, directory=root))
Thread(target=server.serve_forever, daemon=True).start()
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=getenv('ATLAS_CHROMIUM') or which('chromium'), args=['--no-sandbox'])
        context = browser.new_context()
        context.route('**/*', intercept)
        context.route_web_socket('**/*', realtime_socket)
        page = context.new_page()
        page.set_default_timeout(7000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('dialog', lambda dialog: dialog.accept())
        base = f'http://127.0.0.1:{server.server_port}/index.html'
        page.goto(base)
        page.locator('#authForm').wait_for()
        assert not calls
        page.goto(base + '?online=1')
        def login(email):
            page.locator('#onlineEmail').fill(email)
            page.locator('#onlinePass').fill('local-password')
            page.locator('#onlineLogin button').click()
            page.get_by_role('heading', name='Онлайн-проверка').wait_for()
        login('gm@example.test')
        page.locator('#onlineAccounts').click()
        page.locator('#onlineMemberForm').get_by_text('Арья').wait_for()
        page.locator('#onlineMemberId').fill(player_id)
        page.locator('#onlineNickname').fill('Следопыт')
        page.locator('#onlineAssign0').check()
        page.locator('#onlineMemberForm button.primary').click()
        page.locator('#onlineStatus').get_by_text('Профиль сохранён').wait_for()
        page.locator('#onlineData').click()
        page.locator('#onlineBackupFile').set_input_files({'name': 'fixture.json', 'mimeType': 'application/json',
                                                         'buffer': json.dumps(backup,ensure_ascii=False).encode()})
        page.locator('#onlineShareWorld').check()
        page.locator('#onlineImport button[type=submit]').click()
        page.locator('#onlineStatus').get_by_text('Кампания импортирована').wait_for()
        with page.expect_download() as download:
            page.locator('#onlineExport').click()
        assert json.loads(Path(download.value.path()).read_text()) == backup
        page.reload()
        page.get_by_role('heading', name='Онлайн-проверка').wait_for()
        page.locator('#onlineSignOut').click()
        login('player@example.test')
        assert not page.locator('#onlineData').count()
        assert not page.locator('#onlineAccounts').count()
        page.locator('#onlineWorld').click()
        page.locator('#onlineScene').get_by_text('Порт').wait_for()
        world_place = 'Новый порт'
        send_revision(player_id,2)
        page.locator('#onlineRevision').get_by_text('Версия 2').wait_for()
        page.locator('#onlineScene').get_by_text('Новый порт').wait_for()
        page.locator('#onlineHeroes').click()
        page.locator('#onlineScene').get_by_role('button', name='Арья').wait_for()
        assert not errors, errors
        game_enabled=True
        server_revision=2
        page.locator('#onlinePlay').click()
        page.get_by_role('heading', name='Арья',exact=True).wait_for()
        master_context=browser.new_context()
        master_context.route('**/*',intercept)
        master_context.route_web_socket('**/*',realtime_socket)
        master_page=master_context.new_page()
        master_page.set_default_timeout(7000)
        master_page.on('pageerror',lambda error: errors.append(str(error)))
        master_page.on('dialog',lambda dialog: dialog.accept())
        subscriptions.pop(master_id,None)
        master_page.goto(base + '?online=1')
        master_page.locator('#onlineEmail').fill('gm@example.test')
        master_page.locator('#onlinePass').fill('local-password')
        master_page.locator('#onlineLogin button').click()
        master_page.wait_for_function("sharedGame && actor?.role==='master' && remaining(S,'h1')===8")
        page.evaluate("switchTab('stay')")
        page.get_by_role('button',name='Отдохнуть',exact=False).click()
        page.locator('#engineForm button[type=submit]').click()
        page.wait_for_function("remaining(S, 'h1') === 7")
        assert game_state['engine']['stays'][0]['spent']['h1']==1
        send_revision(master_id,3)
        master_page.wait_for_function("remaining(S,'h1')===7")
        page.evaluate("switchTab('bags')")
        page.get_by_role('heading',name='Личные сумки').wait_for()
        page.wait_for_function("document.querySelector('#bagRows img')?.src.startsWith('blob:')")
        assert page.locator('#bagRows img').evaluate("(image)=>image.decode().then(()=>image.naturalWidth)") == 1
        page.evaluate("switchTab('craft')")
        page.get_by_role('heading',name='Ремесло',exact=True).wait_for()
        page.evaluate("switchTab('contracts')")
        page.get_by_role('heading',name='Журнал заданий',exact=True).wait_for()
        master_page.evaluate("S.company.notes='Правка мастера';commit()")
        master_page.wait_for_function("!sharedGame.pendingSave()")
        assert game_state['company']['notes']=='Правка мастера'
        assert game_state['engine']['stays'][0]['spent']['h1']==1
        send_revision(player_id,4)
        page.wait_for_function("S.company.notes==='Правка мастера'")
        master_page.evaluate("sharedGame.settings('')")
        master_page.locator('#onlinePlay').click()
        master_page.wait_for_function("sharedGame && actor?.role==='master' && remaining(S,'h1')===7")
        master_page.evaluate("S.company.notes='После возврата';commit()")
        master_page.wait_for_function("!sharedGame.pendingSave()")
        assert game_state['company']['notes']=='После возврата'
        master_page.evaluate("switchTab('map')")
        master_page.locator('#mapFile').set_input_files({'name': 'atlas.png', 'mimeType': 'image/png', 'buffer': asset_bytes})
        master_page.wait_for_function("S.map?.src.startsWith('atlas-storage:v1:') && !sharedGame.pendingSave()")
        assert game_state['map']['src'] == map_ref

        def wait_for_map(page):
            page.wait_for_function("document.querySelector('#mapsvg > image')?.getAttribute('href').startsWith('blob:')")
            assert page.evaluate("""async () => {
                const image = new Image();
                image.src = document.querySelector('#mapsvg > image').getAttribute('href');
                await image.decode();
                return image.naturalWidth === 1;
            }""")

        wait_for_map(master_page)
        master_page.locator('button[aria-label="Приблизить"]').click()
        wait_for_map(master_page)
        map_read_failures = 1
        master_page.reload()
        master_page.wait_for_function("sharedGame && actor?.role === 'master'")
        master_page.evaluate("switchTab('map')")
        master_page.get_by_role('button', name='Повторить загрузку карты').click()
        wait_for_map(master_page)
        assert map_read_failures == 0
        master_page.evaluate("switchTab('bags')")
        master_page.get_by_role('button', name='Добавить из каталога').click()
        master_page.get_by_role('button', name='Фонарь дозорного · Снаряжение').click()
        master_page.get_by_role('button', name='Выдать предмет').click()
        assert master_page.locator('#catalogRecipient').input_value() == 'h1'
        master_page.locator('#catalogQty').fill('3')
        master_page.get_by_role('button', name='Добавить в хранилище').click()
        master_page.locator('#bagRows').get_by_role('button', name='Фонарь дозорного × 3').wait_for()
        assert any(row['item_id'] == 'lantern' and row['owner'] == 'member:h1' and row['qty'] == 3
                   for row in game_state['company']['inventory'])
        assert game_state['journal'][0]['title'] == 'Выдача: Фонарь дозорного'
        send_revision(player_id,server_revision)
        page.evaluate("switchTab('bags')")
        page.locator('#bagRows').get_by_role('button', name='Фонарь дозорного × 3').wait_for()
        assert not page.get_by_role('button', name='Добавить из каталога').count()
        game_state['engine']['maps']=[
            {'id':'overview','name':'Азерот','kind':'world'},
            {'id':'public-sheet','name':'Общая карта','kind':'continent','shared':True,
             'image':map_ref,'width':1,'height':1},
        ]
        game_state['engine']['mapPlacements']=[{'id':'port','map_id':'public-sheet','node_id':'town','x':0.4,'y':0.5}]
        game_state['engine']['routeGeometries']=[]
        server_revision+=1
        send_revision(player_id,server_revision)
        page.evaluate("switchTab('map')")
        page.locator('#atlasSheetPicker').select_option('public-sheet')
        wait_for_map(page)
        assert page.locator('[data-node="town"]').count()==1
        assert not page.locator('#mapAdd').count()

        page.evaluate("switchTab('bags')")
        page.wait_for_function("document.querySelector('#bagRows img')?.src.startsWith('blob:')")
        page.evaluate("window.originalBag=$('bagRows')")
        page.evaluate("execute('tradeDonation',{hero:'h1',amount:1})")
        page.wait_for_function("S.company.gold===51 && profile(S,'h1').wallet===4")
        assert page.evaluate("window.originalBag===$('bagRows')")

        game_state['engine']['items'].append({'id':'disposable','name':'Запись для удаления',
            'category':'Прочее','quality':'common','value_gp':1})
        server_revision += 1
        send_revision(master_id,server_revision)
        master_page.wait_for_function("S.engine.items.some(item=>item.id==='disposable')")
        master_page.evaluate("switchTab('workshop'); catalogRecords('items')")
        master_page.get_by_role('checkbox',name='Выбрать «Запись для удаления»').check()
        master_page.get_by_role('button',name='Удалить выбранные · 1').click()
        master_page.get_by_role('button',name='Подтвердить удаление').click()
        master_page.wait_for_function("!S.engine.items.some(item=>item.id==='disposable')")
        master_page.evaluate("contentWorkshop()")
        with master_page.expect_download() as reserve:
            master_page.get_by_role('button',name='Скачать резерв перед удалением').click()
        assert any(row['id']=='disposable' for row in json.loads(reserve.value.path().read_text())['engine']['items'])
        # Leave directly from Workshop, where the legacy file controls have moved into #main.
        master_page.evaluate("sharedGame.settings('data')")
        master_page.locator('#exportBtn').wait_for(state='attached')
        master_page.locator('#onlineBackupFile').set_input_files(
            {'name':'restore.json','mimeType':'application/json','buffer':json.dumps(backup).encode()})
        master_page.locator('#onlineShareWorld').check()
        master_page.get_by_role('button',name='Импортировать кампанию',exact=True).click()
        master_page.get_by_text('Кампания импортирована',exact=True).wait_for()
        master_page.locator('#onlinePlay').click()
        master_page.wait_for_function("sharedGame && actor?.role === 'master'")
        master_page.evaluate("switchTab('workshop')")
        assert master_page.locator('#workshopFiles #exportBtn').is_visible()
        assert not errors, errors
        browser.close()
finally:
    server.shutdown()
print('Supabase online browser checks passed')
