const iconCatalog = /*ATLAS_ICON_CATALOG*/ null;
const installedIconIds = new Set(iconCatalog.ids);
const iconStem = (name) => name.toLowerCase().replaceAll("ё","е").replace(/[^a-zа-я0-9]+/g,"");
const namedIcons = new Map();
for (const id of iconCatalog.ids) {
  const stem = id.split(":")[1];
  for (const key of new Set([iconStem(stem),iconStem(stem.replace(/_\d+(?:_\d+)*$/,""))])) {
    if (key.length < 3 || /^\d+$/.test(key)) continue;
    if (!namedIcons.has(key)) namedIcons.set(key,[]);
    namedIcons.get(key).push(id);
  }
}
const itemIconAliases = [
  [/черт[её]ж|рецепт|blueprint|formula|pattern|recipe/u,"trade:Scroll"],
  [/медн|\bcopper\b/u,"trade:Copper_01"],
  [/бронз|\bbronze\b/u,"trade:Bronze"],
  [/железн|\biron\b/u,"trade:Iron"],
  [/руда|слиток|\bore\b|\bingot\b/u,"trade:Copper_01"],
  [/жемчуг|\bpearl\b/u,"misc:Gem_Pearl_01"],
  [/шкур|кож[аиуы]|hide|pelt|leather/u,"armour:Leather_01"],
  [/рыб[аы]|рыбн|окун|форел|карп|blackmouth|fish|trout|perch/u,"misc:Fish_03"],
  [/мяс|дич|meat|venison/u,"misc:Food_132_Meat"],
  [/трав[аыу]|цветок|herb|leaf|bloom/u,"misc:Herb_02"],
  [/ткан|полотн|cloth|linen|silk/u,"armour:Cloth_01"],
  [/зель|эликсир|potion|elixir/u,"trade:Elixir_01"],
  [/кольц|\bring\b/u,"trade:Gem_11"],
];
const itemIconFolders = {
  "Оружие":["weapons"], "Броня":["armour"], "Ездовые питомцы":["creatures"], "Ездовые животные":["creatures"],
};
const equipmentIconAliases = {
  "Оружие":[
    [/кинжал|dagger|shortblade/u,"weapons:Shortblade_47"],
    [/лук|\bbow\b/u,"weapons:Bow_01"],
    [/посох|\bstaff\b/u,"weapons:Staff_109"],
  ],
  "Броня":[
    [/щит|shield/u,"armour:Shield_Naxxramas_D_01"],
    [/лат[аын]|plate/u,"armour:Plate_01"],
    [/кольчуг|chainmail|mail/u,"armour:Mail_01"],
    [/кожан|leather/u,"armour:Leather_01"],
    [/ткан|cloth/u,"armour:Cloth_01"],
  ],
};
function itemFallbackIcon(item) {
  if (!item) return iconCatalog.itemCategories["Прочее"];
  if (item.blueprint_recipe_id) return iconCatalog.itemCategories["Чертежи"];
  if (item.trade_product) return iconCatalog.itemCategories["Торговые товары"];
  const profession = iconCatalog.professions[item.profession_id];
  if (profession && ["Материалы","Реагенты","Прочее"].includes(item.category)) return profession;
  return iconCatalog.itemCategories[item.category] || iconCatalog.professions[item.profession_id] ||
    iconCatalog.itemCategories["Прочее"];
}
function itemIconMatch(item) {
  const builtin = Object.hasOwn(iconCatalog.items,item.id) && iconCatalog.items[item.id];
  if (builtin) return builtin;
  const tags = [item.tags,item.properties?.tags,item.rules?.tags].flatMap((value) => Array.isArray(value) ? value : []);
  const names = [item.name_en,item.english_name,item.nameEn,item.rules?.name_en,item.name,...tags,
    String(item.id).split(":").at(-1)];
  const folders = itemIconFolders[item.category] || ["trade","misc","armour","weapons"];
  for (const name of names) {
    if (typeof name !== "string") continue;
    const stem = name.replace(/\.png$/i,"");
    const parts = stem.split(/[.\s_-]+/);
    for (const key of [stem,...[3,2,1].map((n) => parts.slice(-n).join(" "))]) {
      const hits = namedIcons.get(iconStem(key)) || [];
      const match = hits.find((id) => folders.includes(id.split(":")[0]));
      if (match) return match;
    }
  }
  if (!item.trade_product && !item.blueprint_recipe_id) {
    const words = names.filter((name) => typeof name === "string").join(" ").toLowerCase().replace(/[._-]/g," ");
    const aliases = equipmentIconAliases[item.category] || (itemIconFolders[item.category] ? [] : itemIconAliases);
    const alias = aliases.find(([pattern,id]) => installedIconIds.has(id) && pattern.test(words));
    if (alias) return alias[1];
  }
  return itemFallbackIcon(item);
}
function itemHasCustomIcon(item) {
  return !!(item?.image || item?.icon || item?.iconId);
}
function catalogImageRef(item) {
  return [item?.image,item?.icon].find((value) => typeof value === "string" &&
    value.startsWith(atlasStorageReference) && atlasMediaName.test(value.slice(atlasStorageReference.length)));
}
function visibleCatalogImage(result, ref) {
  return !!ref && [result?.engine?.items,result?.engine?.recipes,result?.company?.inventory]
    .some((rows) => rows?.some((row) => catalogImageRef(row) === ref));
}
function assignItemIcon(item, refresh = false) {
  if (item.archived || itemHasCustomIcon(item) || !refresh && installedIconIds.has(item.autoIconId)) return false;
  const chosen = itemIconMatch(item);
  if (chosen === item.autoIconId) return false;
  item.autoIconId = chosen;
  return true;
}
register("matchMissingIcons","master",(s) => {
  for (const item of economy(s).items) assignItemIcon(item);
});
