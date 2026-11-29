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
    raw.map((value,i) => '<span class="atlas-die'+(chosen >= 0 && chosen !== i ? ' muted' : '')+'">'+
      esc((sides ? 'd'+sides+' · ' : '')+value)+'</span>').join("")+
    (Number.isFinite(r.mod) ? '<span>'+esc(signed(r.mod))+'</span>' : '')+
    '<strong>'+esc(r.total == null ? "" : "= "+r.total)+'</strong></div>'+
    (expanded && details.length ? '<small>'+esc(details.join(" · "))+'</small>' : "")+
    '<p class="'+(r.success === false ? "game-bad" : r.success ? "game-good" : "")+'">'+
    esc([outcome,(sides === 20 && [1,20].includes(r.natural)) ? "Натуральная "+r.natural : "",showDC ? "Сл "+r.dc : ""]
      .filter(Boolean).join(" · "))+'</p></article>';
}
