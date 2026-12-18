function projectFields(row, fields) {
  return Object.fromEntries(fields.split(" ").filter((key) => Object.hasOwn(row || {}, key))
    .map((key) => [key, row[key]]));
}
function publicRows(rows) {
  return (rows || []).filter((row) => !row.hidden && !row.archived);
}
function containsId(rows, id) {
  return (rows || []).some((row) => row.id === id);
}
const publicItem = "id name item_id owner qty desc icon iconId autoIconId category quality value_gp unit profession_id stackable original base_item_id craft_slots magic_slots craft_properties trade_product fragmentOrigin inventory_group max_stack install_kind capacity equip_slot trophy harvest_kind tool_proficiency";
const publicRecipe = "id name profession_id item_id quantity hours rank gold basic iconId service facility_rank tempo_class trade_product tools locations description acquisition equipment";
const publicConditions = "race class level skill recipe profession item faction rep npc achievement quest option phase item_quantity company_item tool profession_rank equipment camp_upgrade effect collective_item";
const publicEntry = "id title body category source location faction day year group rewardTitle points closed unique attitude promises";
function projectedIconImage(row) {
  const ref = catalogImageRef(row);
  return ref ? {image:ref} : {};
}
function recipePreview(row) {
  return { ...projectFields(row, publicRecipe),
    ...(row.experiment ? { experiment: projectFields(row.experiment, "skill tool") } : {}),
    ...(row.properties ? { properties: {} } : {}),
  };
}

function gameView(state, access) {
  const a = access.actor;
  if (a.role === "master") return state;
  const e = state.engine, c = state.company, mine = new Set(a.role === "observer" ? [] : a.heroes);
  const members = c.members.filter((row) => !row.hidden || mine.has(row.id));
  const crew = new Set(members.map((row) => row.id));
  const canSeePlace = (row) => row.visibility === "known" && !row.hidden;
  const nodes = state.nodes.filter(canSeePlace);
  const locations = new Set(nodes.map((row) => row.id));
  const routes = publicRows(state.routes).filter((row) => row.visibility === "known" && locations.has(row.a) && locations.has(row.b));
  const factions = publicRows(state.factions);
  const factionIds = new Set(factions.map((row) => row.id));
  const inventory = publicRows(c.inventory).filter((row) => !row.owner || row.owner.startsWith("member:") && mine.has(row.owner.slice(7)));
  const itemIds = new Set(inventory.map((row) => row.item_id));
  const items = (e.items || []).filter((row) => !row.archived && (!row.hidden || itemIds.has(row.id)));
  const visibleItem = new Set(items.map((row) => row.id));
  const recipes = publicRows(e.recipes).filter((row) => visibleItem.has(row.item_id));
  const recipeIds = new Set(recipes.map((row) => row.id));
  const effectRegions = new Set(publicRows(e.regions).map((row) => row.id));
  function publicEffects(effects) {
    return publicRows(effects).filter((row) =>
      (!row.target || row.kind === "unlock_recipe" && recipeIds.has(row.target) ||
        row.kind === "unlock_activity" && (row.target === "forage" || containsId(publicRows(e.professions),row.target)) ||
        row.kind === "unlock_option" && publicRows(e.solutions).some((o) => o.id === row.target &&
          publicRows(state.contracts).some((q) => q.id === o.quest_id && (!q.location || locations.has(q.location))))) &&
      Object.entries(row.conditions || {}).every(([field,value]) => ({
        region:effectRegions,location:locations,faction:factionIds,equipment:visibleItem,
      })[field]?.has(value) !== false))
      .map((row) => projectFields(row,"kind description conditions value group target uses stack scope manual"));
  }
  const itemMechanics = (row) => ({
    ...(row.effects ? {effects:publicEffects(row.effects)} : {}),
    ...(row.collective_use ? {collective_use:projectFields(row.collective_use,"until uses")} : {}),
  });
  const blueprint = (row) => recipeIds.has(row.blueprint_recipe_id) ? {blueprint_recipe_id:row.blueprint_recipe_id} : {};
  const contracts = publicRows(state.contracts).filter((row) => !row.location || locations.has(row.location));
  const questIds = new Set(contracts.map((row) => row.id));
  const rewardVisible = (row) => !row.secret && (!row.item_id || visibleItem.has(row.item_id)) &&
    (!row.faction || factionIds.has(row.faction)) && (!row.recipe_id || recipeIds.has(row.recipe_id)) &&
    (!row.hero || mine.has(row.hero)) && (!row.hero_id || mine.has(row.hero_id)) && (!row.node || locations.has(row.node));
  const rewardFields = "type amount item_id recipe_id profession_id qty quantity faction name category quality owner text recipient";
  const ownProfile = (row) => ({
    ...projectFields(row, "race class level stats skills tools professions recipes professionsLimited professionSetup bonus proficiency wallet trained failedRelics"),
    recipes: (row.recipes || []).filter((id) => recipeIds.has(id)),
    contacts: (row.contacts || []).filter((id) => containsId(publicRows(state.portal?.people), id)),
  });
  const portal = {};
  for (const key of ["news", "rumors", "mail", "codex", "chronicle", "people", "achievements"]) {
    portal[key] = publicRows(state.portal?.[key]).filter((row) =>
      !["news", "rumors", "mail"].includes(key) ||
      (row.year || 27) < c.year || (row.year || 27) === c.year && (row.day || 1) <= c.day,
    ).flatMap((row) => {
      if (key === "mail" && (row.fromHero || row.toHero)) {
        if (!letterVisible(row,a)) return [];
        return [projectFields(row,publicEntry+" fromHero toHero")];
      }
      if (key === "achievements") {
        const grants = (row.grants || []).filter((g) => g.recipient === "company" ||
          g.recipient?.startsWith("hero:") && mine.has(g.recipient.slice(5)));
        if (row.secret && !row.closed && !grants.length) return [];
        return [{ ...projectFields(row, row.closed ? "id title closed points category" : publicEntry),
          grants: grants.map((grant) => projectFields(grant, "recipient name date")) }];
      }
      const view = projectFields(row, publicEntry);
      if (key === "people" && row.participation) {
        const p = row.participation;
        view.participation = {
          companion: p.companion ? projectFields(p.companion, "state role location joined circumstances goals questIds") : null,
          specialist: p.specialist ? projectFields(p.specialist, "role legacyStaff") : null,
          actions: publicRows(p.actions).filter((row) =>
            !row.target || !["recipe","craft"].includes(row.kind) || recipeIds.has(row.target)).map((x) => ({
            ...projectFields(x, "id name description kind target phase location gold hours states"),
            conditions: projectFields(x.conditions, publicConditions),
          })),
        };
      }
      return [view];
    });
  }
  const secretTalents = new Set((e.campUpgrades || []).filter((row) => row.hidden).map((row) => row.talent_id || row.service));
  const conditionRefs = {
    camp_upgrade:new Set(Object.keys(c.talents || {}).filter((key) => !secretTalents.has(key)).concat(
      companyUpgradeDefinitions(state).filter((row) => !row.hidden).map((row) => row.talent))),
    recipe:recipeIds, item:visibleItem, equipment:visibleItem, collective_item:visibleItem, faction:factionIds, quest:questIds,
    npc:new Set(portal.people.map((row) => row.id)), achievement:new Set(portal.achievements.map((row) => row.id)),
    option:new Set(publicRows(e.solutions).filter((row) => questIds.has(row.quest_id)).map((row) => row.id)),
  };
  function publicConditionState(row) {
    const conditions = projectFields(row.conditions, publicConditions);
    let conditionsUnavailable = false;
    for (const [field, ids] of Object.entries(conditionRefs)) if (conditions[field] && !ids.has(conditions[field])) {
      delete conditions[field];
      conditionsUnavailable = true;
    }
    if (row.cost_item_id && !visibleItem.has(row.cost_item_id)) conditionsUnavailable = true;
    return {conditions, conditionsUnavailable};
  }
  const recipesWithPrivateIngredients = new Set((e.ingredients || []).filter((row) =>
    row.hidden || row.archived || !visibleItem.has(row.item_id)).map((row) => row.recipe_id));
  function projectedRecipe(row) {
    const result = { ...recipePreview(row), ...projectedIconImage(row), ...publicConditionState(row) };
    if (row.equipment?.some((id) => !visibleItem.has(id)) || recipesWithPrivateIngredients.has(row.id)) {
      result.equipment = (row.equipment || []).filter((id) => visibleItem.has(id));
      result.conditionsUnavailable = true;
    }
    if (row.locations?.length) {
      result.locations = row.locations.filter((id) => locations.has(id));
      if (!result.locations.length) result.conditionsUnavailable = true;
    }
    return result;
  }
  const ownedProjects = (e.projects || []).filter((row) => mine.has(row.hero));
  const recentProjectIds = new Set(ownedProjects.filter((row) => row.status !== "active").slice(-100).map((row) => row.id));
  const entries = (e.completions || []).filter((row) => mine.has(row.hero));
  const recentErrands = new Set(entries.slice(-150));
  const isOwnItem = (row) => row.hidden === false && row.owner?.startsWith("member:") && mine.has(row.owner.slice(7)) && visibleItem.has(row.item_id);
  const ownReceipts = (e.receipts || []).filter((row) => mine.has(row.hero) ||
     row.items?.some(isOwnItem) || row.wallets?.some((entry) => mine.has(entry.hero)) || row.time?.some((entry) => mine.has(entry.hero)))
    .slice(-100).map((row,index) => ({
      ...projectFields(row,"name day"), key:"receipt:"+index, actor:row.actor === a.nick ? "Вы" : "В кампании",
      hero:mine.has(row.hero) ? row.hero : a.heroes[0],
      items:(row.items || []).filter(isOwnItem).map((entry) => projectFields(entry,"item_id owner change")),
      wallets:(row.wallets || []).filter((entry) => mine.has(entry.hero)).map((entry) => projectFields(entry,"hero change")),
      time:(row.time || []).filter((entry) => mine.has(entry.hero)).map((entry) => projectFields(entry,"hero hours")),
    }));
  const openRegions = publicRows(e.regions);
  const regionIds = new Set(openRegions.map((row) => row.id));
  const activeStay = currentStay(state);
  const t = locations.has(activeStay?.location) ? activeStay : null;
  const gatherActivities = new Set(["forage", "skinning", ...publicRows(e.professions).map((row) => row.id)]);
  const stay = t ? {
    ...projectFields(t, "id name location regionMode days hours start services description limits showDC"),
    region: regionIds.has(t.region) ? t.region : "",
    extraHours: Object.fromEntries(Object.entries(t.extraHours || {}).filter(([id]) => mine.has(id))),
    spent: Object.fromEntries(Object.entries(t.spent || {}).filter(([id]) => mine.has(id))),
    serviceTiers: Object.fromEntries(Object.entries(t.serviceTiers || {}).filter(([id]) => productionServices.includes(id))),
    rentals: Object.fromEntries(Object.entries(t.rentals || {}).filter(([id,row]) =>
      productionServices.includes(id) && row.node_id === t.location).map(([id,row]) => [id,projectFields(row,"node_id tier")])),
    history: (t.history || []).filter((row) => mine.has(row.hero)).slice(-160)
      .map((row) => ({...projectFields(row, "hero hours activity note qty day gatherDay result"),
        ...(visibleItem.has(row.item_id) ? {item_id:row.item_id} : {}),
        ...(row.loot ? {loot:row.loot.filter((line) => visibleItem.has(line.item_id))
          .map((line) => projectFields(line,"item_id qty rare"))} : {}),
      })),
    gatherAttemptUsage: gatherAttemptUsage((t.history || []).filter((row) =>
      mine.has(row.hero) && gatherActivities.has(row.activity)),t.start || state.company.day),
    plans: (t.plans || []).filter((row) => mine.has(row.hero)).map((row) => projectFields(row, "id hero activity hours done")),
    carcasses: publicRows(t.carcasses).map((row) => projectFields(row, "id name kind used" + (t.showDC === false ? "" : " cr"))),
  } : null;
  const j = state.journey;
  const journey = j && access.share_map && containsId(routes, j.routeId) ? {
    ...projectFields(j, "routeId from to routeName start days risk guide guideDie guideSides cost rolls outcome guideCheck"),
    events: Array.from({ length: 6 }, (_, i) => i + 1 === j.outcome ? j.events?.[i] || "" : ""),
  } : null;
  const mapPath = access.map_path;
  const map = mapPath && access.prefix + state.map?.src?.slice(atlasStorageReference.length) === mapPath
    ? projectFields(state.map, "src w h name") : null;
  const chart = mapData(state);
  const openMaps = access.share_map ? publicSheets(chart.maps) : [];
  const mapIds = new Set(openMaps.map((row) => row.id));
  const places = chart.mapPlacements.filter((row) => !row.hidden && locations.has(row.node_id) && mapIds.has(row.map_id));
  const routeIds = new Map(routes.map((row) => [row.id,row]));
  const layeredPlaces = new Set(places.map((row) => JSON.stringify([row.map_id,row.node_id])));
  const lines = chart.routeGeometries.filter((row) => {
    const route = routeIds.get(row.route_id);
    return !row.hidden && route && [route.a,route.b].every((id) => layeredPlaces.has(JSON.stringify([row.map_id,id])));
  });
  const boundaries = chart.regionBoundaries.filter((row) => !row.hidden && mapIds.has(row.map_id) && regionIds.has(row.region_id));
  const chartView = {engine:{...e,maps:openMaps,mapPlacements:places,regionBoundaries:boundaries,regions:openRegions}};
  const regionByNode = new Map(nodes.map((row) => [row.id,regionAt(chartView,row)?.id]).filter(([,id]) => regionIds.has(id)));
  const projectedRegions = new Set([...regionByNode.values(), ...boundaries.map((row) => row.region_id), t?.region]);
  const overviewPoints = new Map(places.filter((row) => row.map_id === overviewMap).map((row) => [row.node_id,row]));
  return {
    version: 1, map, journey,
    nodes: nodes.map((row) => ({ ...projectFields(row, "id name type visibility desc faction"),
      regionId: regionByNode.get(row.id), x: overviewPoints.get(row.id)?.x ?? 0, y: overviewPoints.get(row.id)?.y ?? 0 })),
    routes: access.share_map ? routes.map((row) => projectFields(row, "id name a b kind min max risk status visibility cost desc")) : [],
    factions: factions.map((row) => projectFields(row, "id name leader color icon iconId desc repPoints rep charter region")),
    diplomacy: publicRows(state.diplomacy).filter((row) => factionIds.has(row.a) && factionIds.has(row.b))
      .map((row) => projectFields(row, "id a b state desc day year")),
    journal: publicRows(state.journal).filter((row) => row.kind !== "achievement").slice(0,150)
      .map((row) => projectFields(row, row.kind === "contract" ? "id kind title day year" : "id kind title text day year")),
    worldBook: publicRows(state.worldBook?.chapters).length ? {
      ...projectFields(state.worldBook, "title subtitle year author"),
      chapters: publicRows(state.worldBook.chapters).map((row) => ({ ...projectFields(row, "uxid title text"), image: "" })),
    } : undefined,
    settings: { achievementBookInstalled: true,
      ...(state.worldBook?.chapters?.length && !publicRows(state.worldBook.chapters).length ? {bookHidden:true} : {}),
      ...(state.settings?.playerLayout ? {playerLayout:playerLayout(state.settings.playerLayout)} : {}) },
    portal,
    contracts: contracts.map((row) => ({
      ...projectFields(row, "id type title desc objectives employer faction location status reward rewardRevealed hours repeat allow_proposal recipient phase period consignee due_day due_year stock_source reward_recipient"),
      // Share a company lock without disclosing another hero's answer.
      ...(row.recipient === "company" && pendingErrands(state).some(r => r.quest === row.id) ? {companyPending:true} : {}),
      ...(row.recipient === "company" && questOnCooldown(state,row,null) ? {companyCooldown:true} : {}),
      ...(conditionRefs.npc.has(row.giver) ? {giver:row.giver} : {}),
      ...(regionIds.has(row.region_id) ? {region_id:row.region_id} : {}),
      ...(mine.has(row.hero_id) ? {hero_id:row.hero_id} : row.hero_id ? {hero_id:"unassigned"} : {}),
      ...publicConditionState(row),
      ...(row.region_id && !regionIds.has(row.region_id) ? {conditionsUnavailable:true} : {}),
      ...projectFields(row, visibleItem.has(row.cost_item_id) ?
        "cost_gold cost_item_id cost_quantity" : "cost_gold"),
      goods: (row.goods || []).filter((g) => visibleItem.has(g.item_id)).map((g) => projectFields(g, "item_id quantity")),
      rewards: (row.rewards || []).filter((x) => (!row.rewardHidden || row.rewardRevealed) && rewardVisible(x)).map((x) => projectFields(x, rewardFields)),
      ...(row.rewardRevealed && row.rewardSecret ? { rewardSecret: row.rewardSecret } : {}),
      ...(row.rewardReceipt ? { rewardReceipt: {
        ...projectFields(row.rewardReceipt, "day year"),
        rewards: (row.rewardReceipt.rewards || []).filter((x) => row.rewardRevealed || rewardVisible(x))
          .map((x) => projectFields(x, rewardFields)),
      } } : {}),
    })),
    company: {
      ...projectFields(c, "name day year gold notes development"),
      talents:Object.fromEntries(Object.entries(c.talents || {}).filter(([key]) => !secretTalents.has(key))),
      location: locations.has(c.location) ? c.location : "",
      members: members.map((row) => {
        const hero = projectFields(row, "id name role bio active race class faction factionRank mod");
        if (mine.has(row.id) && access.portraits?.[row.id] === access.prefix + row.image?.slice(atlasStorageReference.length))
          hero.image = row.image;
        return hero;
      }),
      staff: publicRows(c.staff).map((row) => projectFields(row, "id name role desc")),
      inventory: inventory.map((row) => ({
        ...projectFields(row, publicItem+" installed pending effectSpent"), ...projectedIconImage(row),
        ...(row.properties ? {properties: projectFields(row.properties, "otherAttuned")} : {}),
      })),
    },
    engine: {
      schemaVersion: 1, receipts: ownReceipts, phase: e.phase,
      ...(progressionEnabled(state) ? {progression:{version:progressionVersion,inventory:e.progression.inventory}} : {}),
      regions: openRegions.filter((row) => projectedRegions.has(row.id))
        .map((row) => ({...projectFields(row, "id name continent biome description tier levels danger terrain_tags climate_tags"), dc: t?.showDC === false ? 10 : row.dc})),
      ...(access.share_map ? {
        maps:openMaps.map((row) => ({
          ...projectFields(row,"id name kind parent_id desc shared x y zoom"),
          ...(locations.has(row.node_id) ? {node_id:row.node_id} : {}),
          ...(regionIds.has(row.region_id) ? {region_id:row.region_id} : {}),
          ...(typeof row.image === "string" && row.image.startsWith(atlasStorageReference) ?
            projectFields(row,"image width height filename") : {}),
        })),
        mapPlacements:places.map((row) => ({
          ...projectFields(row,"id map_id node_id x y scale labels"),
          ...(mapIds.has(row.child_id) ? {child_id:row.child_id} : {}),
        })),
        routeGeometries:lines.map((row) => projectFields(row,"id map_id route_id points style")),
        regionBoundaries:boundaries.map((row) => projectFields(row,"id map_id region_id points")),
      } : {}),
      stays: stay ? [stay] : [],
      profiles: Object.fromEntries(Object.entries(e.profiles || {}).filter(([id]) => mine.has(id)).map(([id,value]) => [id,ownProfile(value)])),
      rolls: (e.rolls || []).filter((row) => mine.has(row.hero)).slice(0,100)
        .map((row) => projectFields(row, "hero label natural raw mod total success showDC sides stat skill tool mode attribute proficiency bonus effectSources" + (row.showDC === false ? "" : " dc"))),
      professions: publicRows(e.professions).map((row) => projectFields(row, "id name kind description summary special tools skill icon iconId")),
      items: items.map((row) => ({...projectFields(row, publicItem),...projectedIconImage(row),...blueprint(row),...itemMechanics(row)})),
      recipes: recipes.map(projectedRecipe),
      ingredients: publicRows(e.ingredients).filter((row) => containsId(recipes,row.recipe_id) && visibleItem.has(row.item_id))
        .map((row) => projectFields(row, "id recipe_id item_id quantity")),
      loot: publicRows(e.loot).filter((row) => row.region_id === stay?.region && visibleItem.has(row.item_id)).map((row) => ({
        ...projectFields(row, "id region_id profession_id activity harvest_kind requires_unlock item_id hours attempts skill check_stat required_tool_id"),
        stock: row.stock === 0 ? 0 : 1, weight: 1, min_quantity: 1, max_quantity: 1, min_margin: 0,
        ...(t.showDC !== false ? { dc: row.dc } : {}),
      })),
      gathering: (e.gathering || []).map((row) => projectFields(row, "common_gp rare_gp dc")),
      solutions: publicRows(e.solutions).filter((row) => questIds.has(row.quest_id))
        .map((row) => ({
          ...projectFields(row, "id quest_id name description skill stat tool encounter mode profession_id roll_mode hours cost_gold requires_unlock event_tag" +
            (row.secret || t?.showDC === false ? "" : " dc") +
            (visibleItem.has(row.cost_item_id) ? " cost_item_id cost_quantity" : "")),
          ...publicConditionState(row),
        })),
      completions: entries.map((row) => ({
        ...projectFields(row,"hero quest option stay day year success requestId choice"),
        ...(recentErrands.has(row) ? {result:row.result, rewards:(row.rewards || []).filter(rewardVisible)
          .map((reward) => projectFields(reward,rewardFields))} : {}),
      })),
      projects: ownedProjects.filter((row) => row.status === "active" || recentProjectIds.has(row.id)).map((row) => ({
        ...projectFields(row, "id hero name cost qty left work status legacyWorkerProfession effectSources"),
        recipe: recipePreview(row.recipe),
        reserve: (row.reserve || []).map((x) => projectFields(x,"item qty")),
        contributors: (row.contributors || []).filter((x) => crew.has(x.hero)).map((x) => projectFields(x, "hero hours")),
      })),
      markets: publicRows(e.markets).filter((row) => row.node_id === t?.location && visibleItem.has(row.item_id)
        && (!row.faction_id || factionIds.has(row.faction_id)))
        .map((row) => projectFields(row, "id node_id item_id faction_id stock demand budget buy_factor sell_factor rep_bonuses")),
      localServices: publicRows(e.localServices).filter((row) => row.node_id === t?.location)
        .map((row) => projectFields(row, "id node_id service profession_id fee hours tier")),
      craftProperties: publicRows(e.craftProperties).map((row) => ({...projectFields(row,"id name kind trigger action effect limits uses recovery"),
        ...(row.mechanics ? {mechanics:publicEffects(row.mechanics)} : {}),
      })),
      facilities: publicRows(e.facilities).map((row) => projectFields(row, "id service tier2_gp tier3_gp rent1_gp rent2_gp rent3_gp tier2_hours tier3_hours")),
      facilityTiers: e.facilityTiers,
      campEffects: Object.fromEntries(Object.entries(e.campEffects || {}).map(([id,value]) =>
        [id,projectFields(value,"service profession recipes bonus advantage discount speed wage productivity")])),
      campUpgrades: publicRows(e.campUpgrades).map((row) => ({...projectFields(row,
        "id service profession recipes bonus advantage discount speed wage productivity name talent_id branch tier gold hours requires specialist_bonus"),
        materials:(row.materials || []).filter((line) => visibleItem.has(line.item_id)),
        ...publicConditionState(row), ...(row.effects ? {effects:publicEffects(row.effects)} : {}),
      })),
      companyEffects:publicRows(e.companyEffects).filter((row) => !row.ended && visibleItem.has(row.item_id)).map((row) => ({
        ...projectFields(row,"id item_id name until stay uses"),effects:publicEffects(row.effects),
      })),
      companyProjects:publicRows(e.companyProjects).map((row) => ({
        ...projectFields(row,"id target name tier facility status gold hours left started effectSources specialistBonus"),
        materials:(row.materials || []).filter((line) => visibleItem.has(line.item_id)),
        ...(row.reserve ? {reserve:row.reserve.filter((line) => visibleItem.has(line.item_id)).map((line) => projectFields(line,"item_id qty"))} : {}),
        contributors:(row.contributors || []).filter((line) => crew.has(line.hero)).map((line) => projectFields(line,"hero hours")),
      })),
      companionRequests: (e.companionRequests || []).filter((row) => mine.has(row.hero)).map((row) =>
        projectFields(row,"id npc action kind quest option stay hero title message result gold hours day year status")),
      ...projectFields(e, "categories captainBank requireTrainer refund"),
      sharedHeroes: (e.sharedHeroes || []).filter((id) => mine.has(id)),
    },
  };
}

function initializeGame(document) {
  const state = migrate(structuredClone(document));
  state.settings ??= {};
  state.company.inventory ??= [];
  state.company.talents ??= {};
  state.portal ??= {};
  state.journal ??= [];
  state.contracts ??= [];
  adventure(state);
  tradeState(state);
  refreshStayRegion(state);
  return state;
}
const heroCommands = new Set("companyLetter profile roll rest personalActivity schedule resolvePlan transfer withdraw merge gather project craft work cancelProject train studyProfession disenchant enchant assemble quest tradeDeal tradeDonation deliverGoods companionRequest learnBlueprint inventoryBatch campWork campMaterials studyRecipe".split(" "));
function authorizeGameCommand(state, access, name, args) {
  const a = access.actor;
  if (a.role === "master") return;
  requireThat(["player","captain"].includes(a.role), "Действие недоступно");
  if (["travelStart","travelRoll","travelGuide"].includes(name)) {
    requireThat(a.role === "captain" && a.travel && access.share_map, "Нет права вести отряд");
    if (name !== "travelStart") {
      const r = state.routes.find((row) => row.id === state.journey?.routeId);
      requireThat(r?.visibility === "known" && !r.hidden && [r.a,r.b].every((id) =>
        state.nodes.some((node) => node.id === id && node.visibility === "known" && !node.hidden)), "Переход недоступен");
    }
    return;
  }
  const accessType = commands.get(name)?.access;
  requireThat(heroCommands.has(name) && owned(a, args.hero) ||
    accessType === "company" && a.role === "captain" ||
    accessType === "memberOrCompany" && (args.hero ? owned(a,args.hero) : a.role === "captain"), "Действие недоступно");
  const assertVisible = (rows, id) => requireThat(publicRows(rows).some((row) => row.id === id), "Действие недоступно");
  if (args.stack) assertVisible(state.company.inventory,args.stack);
  if (args.to) requireThat(state.company.members.some((row) => row.id === args.to && !row.hidden), "Получатель недоступен");
  if (args.recipe) {
    assertVisible(state.engine.recipes,args.recipe);
    const recipe=byId(state.engine.recipes,args.recipe);
    if (recipe.item_id) assertVisible(state.engine.items,recipe.item_id);
  }
  if (args.resource) assertVisible(state.engine.items,args.resource);
  if (args.fragment) assertVisible(state.engine.items,args.fragment);
  if (args.profession && !(name === "gather" && progressionEnabled(state) &&
      ["forage","skinning"].includes(args.profession))) assertVisible(state.engine.professions,args.profession);
  if (args.carcass) assertVisible(currentStay(state)?.carcasses,args.carcass);
  if (args.project && ["campWork","campMaterials","campFund","campStatus"].includes(name))
    assertVisible(companyProjects(state),args.project);
  else if (args.project) requireThat(owned(a,byId(state.engine.projects,args.project).hero), "Проект недоступен");
  if (name === "quest") {
    assertVisible(state.contracts,args.quest);
    const place = byId(state.contracts,args.quest).location;
    if (place) requireThat(state.nodes.some((row) => row.id === place && row.visibility === "known" && !row.hidden),
      "Поручение недоступно");
    if (args.option) assertVisible(state.engine.solutions,args.option);
  }
  if (name === "deliverGoods") assertVisible(state.contracts,args.id);
  if (name === "gather" && currentStay(state)?.region)
    assertVisible(state.engine.regions,currentStay(state).region);
  if (["rest","personalActivity","gather","craft","project","work","schedule","resolvePlan","disenchant","train","studyProfession","enchant","assemble","campWork","campMaterials","campFund","campStart","studyRecipe"].includes(name) || name === "quest" && (byId(state.contracts,args.quest).type === "local" || currentStay(state))) {
    const t = currentStay(state);
    requireThat(t && !state.nodes.find((row) => row.id === t.location)?.hidden &&
      state.nodes.find((row) => row.id === t.location)?.visibility === "known", "Стоянка недоступна");
  }
}
function mutateGame(access, name, args, key) {
  const state = initializeGame(access.document);
  inspectJSON(args);
  requireThat(args && !Array.isArray(args) && typeof args === "object", "Некорректные параметры");
  authorizeGameCommand(state,access,name,args);
  if (name === "masterSave") {
    requireThat(access.actor.role === "master", "Действие недоступно");
    requireThat(!progressionEnabled(state) || progressionEnabled(args.document),
      "Откройте свежую версию Атласа перед сохранением");
    requireThat(JSON.stringify(args.document?.engine?.receipts) === JSON.stringify(state.engine.receipts),
      "Редактор не может изменять журнал игровых операций");
    return initializeGame(args.document);
  }
  const next = applyCommand(state,access.actor,name,args,key);
  const counters = {
    contract:next.contracts.filter((row)=>row.status==="done").length,
    arrival:next.journal.filter((row)=>row.kind==="travel"&&row.title?.startsWith("Прибытие:")).length,
    staff:companySpecialists(next).length,
    charter:next.factions.filter((row)=>row.charter).length,
    talent:Object.values(next.company.talents).filter(Boolean).length,
  };
  for (const row of next.portal.achievements || []) {
    if (row.auto && counters[row.auto] >= (row.target || 1))
      grant(next,{type:"achievement",achievement:row.id});
  }
  return next;
}
