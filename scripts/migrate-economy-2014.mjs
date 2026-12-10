import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import {
  catalogIdentity, checkPackageGraph, contentPlan, initializeGame, progressionPlan,
  splitOnlineBackup, validateBackup, validateTradeCatalog,
} from '../supabase/functions/atlas-play/engine.mjs';

const targetId = 'core.economy2014';
const retainedIds = ['world.azeroth', 'campaign.adventurers', 'campaign.roadside'];
const retiringIds = ['core.dnd', 'core.warcraft', 'core.atlas', 'world.azeroth-commerce'];
const ownershipEconomy = new Set(['engine.items', 'engine.recipes', 'engine.ingredients', 'engine.loot',
  'engine.markets', 'engine.localServices', 'engine.facilities', 'engine.craftProperties']);
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJSON = async (path) => {
  const bytes = await readFile(path);
  return { document: JSON.parse(bytes), sha256: hash(bytes) };
};
const index = (rows, key = 'id') => new Map(rows.map((row) => [row[key], row]));
const tally = (values) => {
  const result = new Map();
  for (const value of values) result.set(value, (result.get(value) || 0) + 1);
  return Object.fromEntries([...result].sort(([a],[b]) => a.localeCompare(b)));
};
const money = (value) => Math.round(value * 100) / 100;

function registryDiff(control, campaign) {
  const baseline = index(control.engine.contentPackages || []);
  return (campaign.engine.contentPackages || []).filter((entry) => {
    const old = baseline.get(entry.id);
    baseline.delete(entry.id);
    const signature = (pack) => JSON.stringify([pack?.version, !!pack?.archived,
      (pack?.dependencies || []).map((row) => [row.id, row.minVersion]).sort(),
      (pack?.records || []).map((row) => [catalogIdentity(row.table, row.id), (row.manual || []).slice().sort()]).sort()]);
    return signature(old) !== signature(entry);
  }).map((row) => row.id).concat([...baseline.keys()]).sort();
}

async function audit({campaign, migration, workbook, control, 'srd-equipment': srdFile,
  'confirm-current': confirmedCurrent}) {
  const draft = (await readJSON(migration)).document;
  if (draft.format !== 'atlas-economy-migration' || draft.schemaVersion !== 1 ||
      draft.targetPackage?.id !== targetId || draft.targetPackage.version !== '3.0.0')
    throw new Error('Ожидался черновик Atlas Economy 3.0 со схемой 1');
  if (hash(await readFile(workbook)) !== draft.source_files.workbook_sha256)
    throw new Error('Excel отличается от файла, использованного для подготовки черновика');
  const input = await readJSON(campaign);
  const baseline = control ? await readJSON(control) : input;
  if (baseline.sha256 !== draft.source_files.backup_sha256)
    throw new Error('Укажите исходный контрольный экспорт через --control');
  const source = input.document;
  validateBackup(source);
  const state = initializeGame(source);
  const registry = state.engine.contentPackages || [];
  if (registry.some((row) => row.id === targetId)) throw new Error('Экономика 3.0 уже зарегистрирована');
  checkPackageGraph(registry);
  validateTradeCatalog(state);
  const packed = await splitOnlineBackup(source);
  const changes = registryDiff(baseline.document, source);
  const shape = registry.map((pack) => ({id:pack.id,version:pack.version,archived:!!pack.archived,
    records:pack.records.length, byTable:tally(pack.records.map((row) => row.table))}));
  const missingRetained = retainedIds.filter((id) => !registry.some((row) => row.id === id && !row.archived));
  const world = registry.find((row) => row.id === 'world.azeroth' && !row.archived);
  const targetLayout = [
    {id:'world.azeroth',name:'География Азерота',dependencies:[]},
    {...draft.targetPackage,name:'Экономика Азерота 3.0',dependencies:world ? [{id:world.id,minVersion:world.version}] : []},
    {id:'campaign.adventurers',name:'Школа авантюриста'},
    {id:'campaign.roadside',name:'Дорожные приключения'},
  ].map((row) => ({...row,version:row.version || registry.find((pack) => pack.id === row.id)?.version || '1.0.0',
    dependencies:row.dependencies || [{id:targetId,minVersion:'3.0.0'},...(world ? [{id:world.id,minVersion:world.version}] : [])]}));
  checkPackageGraph(targetLayout);
  const eligible = registry.filter((pack) => !pack.archived && (retiringIds.includes(pack.id) || pack.id === 'world.azeroth'));
  const plannedTransfers = eligible.map((pack) => ({id:pack.id,economicRecords:pack.records.filter((row) =>
    ownershipEconomy.has(catalogIdentity(row.table,row.id).split(' / ')[0])).length}));
  const plan = contentPlan(state,{...draft.targetPackage,tables:draft.tables});
  const issues = [...new Set(plan.issues)];
  const materials = index(draft.migration.material_map,'old_id');
  const items = index(state.engine.items);
  const proposal = new Map();
  for (const row of source.company.inventory || []) {
    const target = materials.get(row.item_id);
    if (!target?.new_id || row.item_id === target.new_id) continue;
    const owner = row.owner || 'company', key = JSON.stringify([owner,target.new_id]);
    const line = proposal.get(key) || {owner,item_id:target.new_id,stacks:[],value_gp:0,new_unit_gp:target.new_value_gp};
    const price = row.value_gp ?? items.get(row.item_id)?.value_gp;
    line.stacks.push({id:row.id,item_id:row.item_id,quantity:row.qty,unit_gp:price ?? null,
      installed:!!row.installed,pending:!!row.pending});
    if (line.value_gp != null) line.value_gp = Number.isFinite(price) ? money(line.value_gp + row.qty*price) : null;
    proposal.set(key,line);
  }
  const balances = [...proposal.values()].map((line) => {
    const cents = Math.round(line.value_gp*100), unit = Math.round(line.new_unit_gp*100);
    const quantity = line.value_gp != null && unit > 0 ? Math.floor(cents/unit) : null;
    return {...line,proposed_quantity:quantity,remainder_gp:quantity == null ? null : (cents-quantity*unit)/100};
  });
  const recipes = index(draft.migration.recipe_map,'old_id');
  const unmappedRecipeRefs = [];
  for (const [hero,profile] of Object.entries(state.engine.profiles || {})) {
    for (const id of profile.recipes || []) if ((recipes.get(id)?.candidate_ids.length || 0) !== 1)
      unmappedRecipeRefs.push({scope:'Изученный рецепт',hero,recipe_id:id,candidates:recipes.get(id)?.candidate_ids || []});
  }
  const draftItems = index(['materials','originalEquipment','items'].flatMap((key) => draft.tables[key]));
  const draftRecipes = new Set(draft.tables.recipes.map((row) => row.id));
  const recipePrices = {fractional_fees:0,negative_at_buyback:0,positive_at_buyback:[],unpriced:[]};
  for (const recipe of draft.tables.recipes) {
    if (!Number.isInteger(recipe.gold || 0)) recipePrices.fractional_fees++;
    const components = draft.tables.ingredients.filter((line) => line.recipe_id === recipe.id);
    const prices = components.map((line) => {
      const item = draftItems.get(line.item_id) || items.get(line.item_id);
      return item?.value_gp == null ? NaN : item.value_gp * line.quantity;
    });
    const output = draftItems.get(recipe.item_id);
    if (!Number.isFinite(output?.value_gp) || prices.some((price) => !Number.isFinite(price))) {
      recipePrices.unpriced.push(recipe.id);
      continue;
    }
    const cost = money(prices.reduce((sum,value) => sum+value,recipe.gold || 0));
    const buyback = money(output.value_gp*recipe.quantity*(output.category === 'Материалы' ? 0.6 : 0.5));
    const margin = money(buyback-cost);
    if (margin < 0) recipePrices.negative_at_buyback++;
    if (margin > 0) recipePrices.positive_at_buyback.push({id:recipe.id,cost,buyback,margin});
  }
  const rewards = state.engine.rewards.filter((row) =>
    row.item_id && !draftItems.has(row.item_id) || row.recipe_id && !draftRecipes.has(row.recipe_id))
    .map((row) => {
      const recipeId = row.recipe_id || items.get(row.item_id)?.blueprint_recipe_id;
      return {id:row.id,solution_id:row.solution_id,item_id:row.item_id,recipe_id:recipeId,
        quantity:row.quantity,material_candidate:materials.get(row.item_id)?.new_id,
        recipe_candidates:recipes.get(recipeId)?.candidate_ids || []};
    });
  const openProjects = state.engine.projects.filter((row) => row.status === 'active');
  const progression = state.engine.progression ? null : progressionPlan(state).report;
  const workbookReview = [...draft.tables.originalEquipment,...draft.tables.items]
    .filter((row) => row.extra?.review_required)
    .map((row) => ({id:row.id,name:row.name,reference:row.extra.workbook_reference || row.source?.reference}));
  const mappedOffers = new Map(draft.migration.market_groups.flatMap((group) => group.old_rows.map((row) =>
    [row.id,{from:row.old_item_id,to:group.item_id}])));
  const markets = new Map();
  for (const row of state.engine.markets || []) {
    const mapped = mappedOffers.get(row.id);
    const item = mapped?.from === row.item_id ? mapped.to : materials.get(row.item_id)?.new_id || row.item_id;
    const key = JSON.stringify([row.node_id,item]);
    const group = markets.get(key) || {node_id:row.node_id,item_id:item,rows:[]};
    group.rows.push(row);
    markets.set(key,group);
  }
  const marketGroups = [...markets.values()].filter((group) => new Set(group.rows.map((row) =>
    JSON.stringify([row.buy_factor,row.sell_factor,row.rep_bonuses || null,row.faction_id || null]))).size > 1);
  const sourceConflicts = draft.tables.items.filter((row) => items.get(row.id)?.original && !row.source?.book)
    .map((row) => ({id:row.id,source:items.get(row.id).source,proposal:row.source}));
  let srd = null;
  if (srdFile) {
    const reference = index((await readJSON(srdFile)).document,'index');
    let matched = 0;
    const weights = [];
    for (const row of draft.tables.originalEquipment) {
      const entry = reference.get(row.id.split('.').at(-1).replaceAll('_','-'));
      if (!entry) continue;
      matched++;
      const current = row.rules?.['Вес (фунты)'];
      if (entry.weight > 0 && current !== entry.weight)
        weights.push({id:row.id,workbook_weight:current ?? null,srd_weight:entry.weight});
    }
    const kit = reference.get('herbalism-kit');
    srd = {matched,weight_review:weights,
      herbalism_kit:kit && {id:'tool.dnd.herbalism',official_name:kit.name,cost:kit.cost,weight:kit.weight,
        found_in_backup:items.has('tool.dnd.herbalism'),found_in_draft:draftItems.has('tool.dnd.herbalism')}};
  }
  return {
    status:'blocked', mode:'dry-run', source_sha256:input.sha256, control_export:input.sha256 === baseline.sha256,
    master_confirmed_current:!!confirmedCurrent,
    target_packages:targetLayout, current_packages:shape,
    registry_differences:changes, missing_retained_packages:missingRetained,
    compact_backup_bytes:Buffer.byteLength(JSON.stringify(packed.document)), assets:packed.images.size,
    planned_transfers:plannedTransfers, candidate_counts:Object.fromEntries(Object.entries(draft.tables).map(([k,v])=>[k,v.length])),
    recipe_price_check:recipePrices,
    direct_import:{errors:plan.count.errors,ownership_conflicts:plan.changes.filter((row)=>row.change==='conflict').length,
      issue_examples:issues.slice(0,30)},
    progression_review:progression && {rewrites:progression.changes.length,jewelry:progression.jewelry},
    inventory_proposals:balances, remap_rewards:rewards, unmapped_known_recipes:unmappedRecipeRefs,
    market_group_count:markets.size, market_conflicts:marketGroups, workbook_review:workbookReview,
    original_item_source_conflicts:sourceConflicts, srd_check:srd,
    active_projects:openProjects.map((row) => ({id:row.id,recipe_id:row.recipe?.id,left:row.left})),
    blockers:[
      ...(input.sha256 === baseline.sha256 && !confirmedCurrent ? ['Для переноса нужен свежий экспорт кампании'] : []),
      ...(changes.length ? ['Реестр отличается от контрольного экспорта. Перепроверьте владение записями'] : []),
      ...(balances.some((row) => row.remainder_gp == null || row.remainder_gp > 0) ?
        ['Утвердите дробные остатки или оцените позиции без цены'] : []),
      'Утвердите замену наград со ссылками на старые предметы и рецепты',
      'Утвердите новые партии, остатки рынков и различающиеся условия скупки',
      'Сверьте книжные свойства и завершите перенос всех зависимостей',
    ],
  };
}

function decisionTemplate(report) {
  return {
    format:'atlas-economy-decisions',schemaVersion:1,campaign_sha256:report.source_sha256,
    inventory:{conversion:'preserve_value',remainders:report.inventory_proposals.filter((row) => row.remainder_gp !== 0)
      .map(({owner,item_id,remainder_gp}) => ({owner,item_id,remainder_gp,decision:null}))},
    rewards:report.remap_rewards.map((row) => ({
      reward_id:row.id,old_item_id:row.item_id,old_recipe_id:row.recipe_id,old_quantity:row.quantity,
      suggested_item_id:row.material_candidate,suggested_recipe_ids:row.recipe_candidates,
      item_id:null,recipe_id:null,quantity:null,
    })),
    market_terms:report.market_conflicts.map(({node_id,item_id,rows}) => ({
      node_id,item_id,candidate_offer_ids:rows.map((row) => row.id),chosen_terms_from:null,
      stock:null,demand:null,budget:null,
    })),
    jewelry:report.progression_review?.jewelry.map(({id,name}) => ({id,name,profession_id:null})) || [],
  };
}

try {
  const { values } = parseArgs({options:{campaign:{type:'string'}, migration:{type:'string'}, workbook:{type:'string'},
    control:{type:'string'}, report:{type:'string'}, 'srd-equipment':{type:'string'}, 'dry-run':{type:'boolean'},
    'confirm-current':{type:'boolean'}, 'decision-template':{type:'string'}, help:{type:'boolean'}}});
  const usage = 'node scripts/migrate-economy-2014.mjs --dry-run --campaign EXPORT.json --migration DRAFT.json --workbook SOURCE.xlsx [--control CONTROL.json] [--confirm-current] [--decision-template DECISIONS.json] [--srd-equipment SRD.json] [--report NEW-REPORT.json]';
  if (values.help) console.log(usage);
  else {
    if (!values['dry-run'] || !values.campaign || !values.migration || !values.workbook) throw new Error(usage);
    const report = await audit(values);
    if (values['decision-template'])
      await writeFile(values['decision-template'],JSON.stringify(decisionTemplate(report),null,2)+'\n',{flag:'wx',mode:0o600});
    if (values.report) {
      await writeFile(values.report, JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
      console.log(JSON.stringify({status:report.status,report:values.report,blockers:report.blockers}));
    } else console.log(JSON.stringify(report,null,2));
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
