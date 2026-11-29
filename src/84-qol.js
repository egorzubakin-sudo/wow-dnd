// Effects are attached to the current action or render. Nothing is stored in the campaign.
const atlasMotion = () => !document.documentElement.classList.contains("atlas-no-motion") &&
  !matchMedia("(prefers-reduced-motion: reduce)").matches;
let lastAtlasTab = null;
const atlasRender = render;
render = function () {
  const same = actor && lastAtlasTab === tab;
  const root = $("main");
  const controls = same ? ["recipeList","boardQuestList","bankRows","bagRows"]
    .map((id) => [id,$(id)?.scrollTop]).filter(([,top]) => top) : [];
  const focus = same && root.contains(document.activeElement) ? document.activeElement : null;
  const position = focus instanceof HTMLInputElement && ["text","search"].includes(focus.type)
    ? [focus.selectionStart,focus.selectionEnd] : null;
  const meters = new Map(same ? [...root.querySelectorAll("[data-atlas-meter]")].map((el) =>
    [el.dataset.atlasMeter,Number(el.dataset.value)]) : []);
  const top = same ? window.scrollY : 0;
  const previous = lastAtlasTab;
  atlasRender();
  lastAtlasTab = actor ? tab : null;
  if (same) {
    if (focus?.id) {
      const replacement = $(focus.id);
      replacement?.focus({preventScroll:true});
      if (position && replacement instanceof HTMLInputElement) replacement.setSelectionRange(...position);
    }
    for (const [id,y] of controls) if ($(id)) $(id).scrollTop = y;
    if (window.scrollY !== top) window.scrollTo(0,top);
    if (atlasMotion()) for (const el of root.querySelectorAll("[data-atlas-meter]")) animateAtlasMeter(el,meters);
  } else if (previous && actor && atlasMotion()) root.firstElementChild?.classList.add("atlas-panel-in");
};

const atlasMeterFormats = {
  gold: (n) => goldText(Math.round(n*100)/100),
  time: (n) => timeLabel(n),
  rep: (n) => (n > 0 ? "+" : "") + Math.round(n).toLocaleString("ru-RU"),
};
function atlasMeter(key, value, style) {
  return '<span data-atlas-meter="' + esc(style+":"+key) + '" data-value="' + esc(value) +
    '" title="' + esc({gold:"Текущий баланс",time:"Оставшееся игровое время",rep:"Очки репутации компании"}[style]) + '">' +
    esc(atlasMeterFormats[style](value)) + '</span>';
}
function animateAtlasMeter(el, previous) {
  const key = el.dataset.atlasMeter, from = previous.get(key), to = Number(el.dataset.value);
  if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) return;
  const format = atlasMeterFormats[key.split(":")[0]], start = performance.now();
  const tick = (now) => {
    if (!el.isConnected) return;
    const t = atlasMotion() ? Math.min(1,(now-start)/220) : 1;
    el.textContent = format(from+(to-from)*(1-(1-t)**2));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function atlasActionFeedback(kind) {
  const area = $("modalBody");
  if (!area || !atlasMotion()) return;
  area.querySelector(".atlas-roll")?.classList.add("atlas-fresh-roll");
  area.querySelector(".atlas-gather-loot, .quest-reward-summary")?.classList.add("atlas-fresh-rewards");
  if (kind === "quest") area.querySelector(".quest-result-seal")?.classList.add("atlas-fresh-seal");
}
