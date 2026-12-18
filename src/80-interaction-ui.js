function charterDialog(id = "") {
  if (player) return;
  const choices = S.factions.map((f) => [f.id, f.name]);
  if (!choices.length) return toast("Сначала создайте фракцию");
  form("Выдать грамоту", pick("Фракция", "charterFaction", [["", "Выберите фракцию"], ...choices], id) +
    area("Текст грамоты и привилегии", "charterText", ""), async () => {
    await execute("issueCharter", { faction: val("charterFaction"), text: val("charterText") });
    toast("Грамота выдана");
  }, "Выдать грамоту");
}
function viewCharter(id) {
  const f = faction(id);
  if (!f || !visibleFaction(f) || !f.charter) return;
  openModal("Грамоты · " + f.name, '<article class="reader"><p class="record-body">' +
    esc(f.charter) + '</p></article>');
}
function charterCollection(rows) {
  return '<div class="company-charters">' + rows.map((f) =>
    '<button class="guild-charter" onclick="viewCharter('+jsid(f.id)+')">'+libraryIcon(f,iconDefaults.nav.contracts)+
    '<span><strong>'+esc(f.name)+'</strong><small>'+esc(excerpt(f.charter,72))+'</small></span></button>',
  ).join("") + (!rows.length ? '<p class="muted">У компании пока нет грамот.</p>' : "") + '</div>';
}
