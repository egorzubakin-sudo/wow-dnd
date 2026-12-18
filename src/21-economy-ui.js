function bagTransfer(stackId, recipient = "") {
  const x = S.company.inventory.find((item) => item.id === stackId),
    hero = x?.owner?.slice(7);
  if (
    !x?.owner?.startsWith("member:") ||
    !owned(actor, hero) ||
    !inventoryAvailable(x) || !canSeeStack(x)
  )
    return;
  const members = S.company.members.filter(m => !player || !m.hidden);
  if (recipient && !members.some(m => m.id===recipient)) return;
  const friends = members.filter(m => m.id !== hero && m.active !== false);
  commandForm(
    "Передача или разделение",
    '<p class="muted">'+esc("Из сумок: "+memberName(heroOf(S,hero))+" · "+x.name+" × "+x.qty)+'</p>'+
    (friends.length ? '<div class="transfer-friends">'+friends.map(m =>
      '<button type="button" aria-pressed="false" data-recipient="'+esc(m.id)+'">'+kitAvatar(m)+
      '<span>'+esc(memberName(m))+'</span></button>').join("")+'</div>' : "")+pick(
      "Получатель",
      "to",
      [
        ["", "Компания"],
        ...members.filter(m => m.id!==hero || x.qty>1)
          .map((m) => [
            m.id,
            m.id === hero ? "Разделить стопку" : memberName(m),
          ]),
      ],
      recipient,
    ) + input("Количество", "qty", "number", 1, 'min="1" max="' + x.qty + '"'),
    "transfer",
    () => ({ hero, stack: stackId, to: val("to"), qty: num("qty") }),
    "Подтвердить",
  );
  const recipients = $("engineForm").querySelectorAll("[data-recipient]");
  const update = () => {
    for (const b of recipients) b.setAttribute("aria-pressed",String(b.dataset.recipient === val("to")));
    $("qty").max = val("to") === hero ? x.qty-1 : x.qty;
  };
  update();
  $("to").onchange = update;
  for (const b of recipients) b.onclick = () => {
    $("to").value = b.dataset.recipient;
    update();
  };
}
function recipeBook() {
  openCraftTab("recipes");
}
