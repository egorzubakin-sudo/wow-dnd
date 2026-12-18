// The board, home and stay use the same eligibility and cost checks as the command.
function questPaths(q,hero) {
  return S.engine.solutions.filter(o => questOptionAllowed(S,q,hero,o));
}
function questState(q,hero = chosen()) {
  const ordinary = {key:q.status,label:CS.find(([key]) => key === q.status)?.[1] || "Закрыто"};
  if (!hero || !owned(actor,hero)) return {key:"locked",label:"Только просмотр"};
  if (q.type === "delivery") {
    const reason = deliveryQuote(S,actor,hero,q).reasons[0];
    return reason && ["available","active"].includes(q.status) ? {key:"locked",label:reason} : ordinary;
  }
  const last = S.engine.completions.findLast(r => r.quest === q.id && r.hero === hero);
  const reason = questBlock(S,q,hero);
  if (reason) {
    if (q.companyPending || pendingErrands(S,q.recipient === "company" ? null : hero).some(r => r.quest === q.id))
      return {key:"pending",label:"На рассмотрении"};
    if (last && questOnCooldown(S,q,hero))
      return {key:last.success ? "done" : "failed",label:(last.success ? "Выполнено" : "Не удалось") +
        (q.repeat && q.repeat !== "once" ? " · "+reason : "")};
    return ["done","failed"].includes(q.status) ? ordinary : {key:"locked",label:reason};
  }
  if (q.type !== "local" && !q.allow_proposal && !S.engine.solutions.some(o => o.quest_id === q.id && !o.archived)) return ordinary;
  const paths = questPaths(q,hero);
  if (q.allow_proposal) paths.push({});
  const costs = paths.map(o => errandCost(S,q,hero,o));
  return costs.some(c => !c.reasons.length) ? ordinary :
    {key:"locked",label:costs[0]?.reasons.join(" · ") || "Нет подходящих вариантов"};
}
function playableErrand(q,hero) {
  return q.type === "local" && ["active","available"].includes(questState(q,hero).key);
}

function quickQuest() {
  if (player || actor.role !== "master") return;
  const key = crypto.randomUUID();
  form("Быстрое задание",
    input("Название","quickTitle","text","","required") + area("Что произошло","quickStory") +
    pick("Кому доступно","quickHero",[["","Каждому герою"],...S.company.members.map(m => [m.id,memberName(m)])],"") +
    pick("Решение","quickMode",[["master","Свободный ответ мастеру"],["check","Проверка навыка"],["certain","Гарантированный успех"]],"master") +
    '<div id="quickRoll" class="cols" hidden>'+pick("Навык","quickSkill",Object.keys(skills).map(k => [k,k]),"Убеждение")+
      input("Сложность","quickDC","number",12,'min="0"')+'</div>'+
    input("Золото герою за успех","quickGold","number",0,'min="0" required')+
    '<small>Одна попытка на героя, без расходов. После публикации дополнительные условия доступны в меню задания.</small>',
    async () => {
      const mode = val("quickMode"), check = mode === "check";
      questFilter = "all";
      questFaction = "";
      await execute("errand",{title:val("quickTitle"),desc:val("quickStory"),type:"story",recipient:"hero",
        hero_id:val("quickHero"),hours:0,repeat:"once",allow_proposal:mode === "master",successGold:num("quickGold"),
        options:mode === "master" ? [] : [{mode,name:check ? val("quickSkill") : "Выполнить задание",
          ...(check ? {skill:val("quickSkill"),dc:num("quickDC")} : {})}]},key);
      if (tab === "contracts") selectBoardQuest(S.contracts.at(-1).id);
    },"Опубликовать");
  $("quickMode").onchange = () => {
    $("quickRoll").hidden = val("quickMode") !== "check";
    $("quickDC").disabled = $("quickRoll").hidden;
  };
  $("quickMode").onchange();
}

function questRequests() {
  if (!panelVisible("contracts")) return [];
  return (S.engine.companionRequests || []).filter(r => r.kind === "errand" && (!player || owned(actor,r.hero)));
}
function questAuthor(row) {
  const member = S.company.members.find(m => m.id === row.hero);
  return member ? memberName(member) : "Бывший участник";
}
function questConversation(row) {
  const status = {pending:"На рассмотрении",approved:"Успех",declined:"Провал"}[row.status];
  return '<article class="kit-panel quest-conversation"><small>'+esc("День "+row.day+" · "+row.year+" · "+status)+
    '</small><h3>'+esc(row.title)+'</h3><b>'+esc(questAuthor(row))+'</b><p class="record-body">'+esc(row.message)+'</p>'+
    (row.result ? '<div><b>Мастер</b><p class="record-body">'+esc(row.result)+'</p></div>' : "")+
    (!player && row.status === "pending" ? visualAction("Записать решение","resolveCompanionDialog("+jsid(row.id)+")","primary") : "")+
    '</article>';
}
function questArchive(quest = "",pending = false) {
  if (!panelVisible("contracts")) return;
  const hero = chosen();
  const rows = questRequests().filter(r => (!player || r.hero === hero) && (!quest || r.quest === quest));
  openModal(player ? "Мои ответы" : "Ответы игроков",
    '<div class="cols">'+input("Герой, задание или текст","answerSearch","search","")+
    pick("Показать","answerStatus",[["","Все ответы"],["pending","На рассмотрении"],["approved","Успех"],["declined","Провал"]],pending ? "pending" : "")+
    input("Игровой день","answerDay","number","","min=0")+'</div><div class="stack" id="answerRows"></div>');
  function draw() {
    const query = val("answerSearch").trim().toLowerCase();
    $("answerRows").innerHTML = rows.filter(r => (!val("answerStatus") || r.status === val("answerStatus")) &&
      (!val("answerDay") || r.day === num("answerDay")) &&
      [questAuthor(r),r.title,r.message,r.result].join(" ").toLowerCase().includes(query))
      .map(questConversation).join("") || emptyScene("Нет ответов по выбранным условиям.");
  }
  for (const id of ["answerSearch","answerStatus","answerDay"]) $(id).oninput = draw;
  draw();
}
function questNotifications() {
  return questRequests().filter(r => player ? r.status !== "pending" : r.status === "pending")
    .map(r => ({k:"questAnswer",id:r.id,notification:"questAnswer:"+r.id+":"+r.status,
      name:questAuthor(r)+" · "+r.title,label:player ? "Мастер ответил" : "Ожидает решения"}));
}
function readQuestAnswer(id) {
  const row = questRequests().find(r => r.id === id);
  if (row) openModal("Ответ на задание",questConversation(row));
}
