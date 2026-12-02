function rollDie(value, sides, selected) {
  const classes = "atlas-die" + (selected ? " is-selected" : " muted");
  const label = sides ? "d" + sides + " · " + value : String(value);
  if (sides !== 20) return '<span class="' + classes + '">' + esc(label) + '</span>';
  return '<svg class="' + classes + ' atlas-die-d20" viewBox="0 0 52 56" role="img" aria-label="' +
    esc(label + (selected ? ", выбран" : "")) + '">' +
    '<path class="atlas-die-outline" d="M26 2 49 15v26L26 54 3 41V15Z"/>' +
    '<path class="atlas-die-facets" d="m26 2 0 11M3 15l9 22-9 4m46-26-9 22 9 4M26 54 12 37h28L26 54M12 37l14-24 14 24M3 15l23-2 23 2"/>' +
    '<text x="26" y="31" text-anchor="middle" dominant-baseline="central">' + esc(value) + '</text></svg>';
}
function rollCard(r, expanded = false) {
  if (!r) return "";
  const raw = r.raw || [], sides = r.sides || (r.natural != null ? 20 : null);
  const chosen = raw.indexOf(r.natural);
  const showDC = Number.isFinite(r.dc) && (!player || r.showDC !== false);
  const outcome = r.success === false ? "Провал" : r.success === true ?
    (showDC && r.total - r.dc >= 5 ? "Отличный результат" : "Успех") : "";
  const context = [stats[r.stat],r.skill,r.tool,r.mode === "adv" ? "Преимущество" : r.mode === "dis" ? "Помеха" : r.mode === "normal" ? "Обычный" : ""];
  const details = [["Характеристика",r.attribute],["Владение",r.proficiency],["Прочие бонусы",r.bonus]]
    .filter(([,value]) => Number.isFinite(value)).map(([label,value]) => label+" "+signed(value));
  return '<article class="kit-panel atlas-roll"><h4>'+esc(r.label || "Бросок")+'</h4><small>'+
    esc(context.filter(Boolean).join(" · "))+'</small><div class="atlas-roll-values">'+
    raw.map((value,i) => rollDie(value,sides,chosen < 0 || i === chosen)).join("")+
    (Number.isFinite(r.mod) ? '<span>'+esc(signed(r.mod))+'</span>' : '')+
    '<strong>'+esc(r.total == null ? "" : "= "+r.total)+'</strong></div>'+
    (expanded && r.effectSources?.length ? "<small>"+esc(r.effectSources.join(" · "))+"</small>" : "") +
    (expanded && details.length ? '<small>'+esc(details.join(" · "))+'</small>' : "")+
    '<p class="'+(r.success === false ? "game-bad" : r.success ? "game-good" : "")+'">'+
    esc([outcome,(sides === 20 && [1,20].includes(r.natural)) ? "Натуральная "+r.natural : "",showDC ? "Сл "+r.dc : ""]
      .filter(Boolean).join(" · "))+'</p></article>';
}
