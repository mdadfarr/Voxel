// The landing page. The Anthropic key lives only in the password box until Build is
// pressed, goes to this server in one POST body, and is then cleared. It is never put
// in storage, a URL or the console.
import { $, el, getJSON, money, span, word, store, JOB } from "/static/common.js";

const SETS = "voxel.sets";          // set numbers and names only
const SETTINGS = "voxel.settings";  // model, effort, max cost, questions: never the key
let limits = { models: ["Haiku", "Sonnet", "Opus"], efforts: ["low", "medium", "high"], min_cost_usd: 0.25, max_cost_usd: 20,
  defaults: { model: "Opus", effort: "medium", max_cost_usd: 2.5, questions: false } };
let compare = { models: [] };

// --- Panes under the prompt: one open at a time

const tools = [...document.querySelectorAll("[data-pane]")];
function open(name, focus) {
  for (const tool of tools) {
    const on = tool.dataset.pane === name;
    tool.setAttribute("aria-expanded", String(on));
    $("pane-" + tool.dataset.pane).hidden = !on;
  }
  if (name && focus) $("pane-" + name).querySelector("input")?.focus();
}
for (const tool of tools) tool.onclick = () => open(tool.getAttribute("aria-expanded") === "true" ? null : tool.dataset.pane, true);

function problem(text) {
  $("problem").textContent = text || "";
  $("problem").hidden = !text;
}

// --- Sets

let sets = store.get(SETS, []);
if (!Array.isArray(sets)) sets = [];
const owns = (num) => sets.some((s) => s.set_num === num);
function saveSets() { store.set(SETS, sets); drawSets(); drawFound(); }
const short = (num) => num.replace(/-1$/, "");
const drop = (num) => { sets = sets.filter((x) => x.set_num !== num); saveSets(); };
// The box is what people have in their hands. Bags and some old sets have no box picture:
// those show the built set, and the card says so.
function picture(s, note) {
  const none = () => el("i", {}, "No picture. Check the number on the box.");
  const img = el("img", { src: "/api/set-box/" + encodeURIComponent(s.set_num), alt: "", loading: "lazy" });
  img.onerror = () => {
    if (!s.image) return img.replaceWith(none());
    img.onerror = () => img.replaceWith(none());
    if (note) note.hidden = false;
    img.src = s.image;
  };
  return img;
}
function drawSets() {
  $("owned").hidden = !sets.length;
  $("owned").replaceChildren(...sets.map((s) => el("li", { title: s.name }, picture(s), el("span", {}, el("b", {}, short(s.set_num)), el("small", {}, s.name)),
    el("button", { type: "button", "aria-label": "Remove " + s.name + ", set " + s.set_num, onclick: () => drop(s.set_num) }, "×"))));
}

let found = [], timer = null, asking = null;
function drawFound() {
  const list = $("found"), at = list.scrollTop;
  list.hidden = !found.length;
  // Many sets share a name, so the picture is the biggest thing on each card.
  list.replaceChildren(...found.map((r) => {
    const has = owns(r.set_num);
    const facts = [r.year, r.num_parts ? r.num_parts + " pieces" : ""].filter(Boolean).join(", ");
    const note = el("small", { hidden: true }, "No box picture. This is the set, built.");
    return el("li", {}, el("button", { type: "button", "aria-pressed": String(has), onclick: () => {
      if (has) return drop(r.set_num);
      sets.push({ set_num: r.set_num, name: r.name, image: r.image }); problem(""); saveSets();
    } }, picture(r, note), el("b", {}, short(r.set_num)), el("span", {}, r.name), el("small", {}, facts), note, el("em", {}, has ? "Added" : "This is mine")));
  }));
  list.scrollTop = at;
}
function says(text, bad) { $("search-status").textContent = text; $("search-status").classList.toggle("bad", !!bad); }
async function search(query) {
  asking?.abort();
  asking = new AbortController();
  says("Searching.");
  try {
    const data = await getJSON("/api/sets?q=" + encodeURIComponent(query), { signal: asking.signal });
    if (data.superseded) return;
    found = data.results || [];
    says(found.length ? found.length + (found.length === 1 ? " set. Is this" : " sets. Which one is") + " yours?" : "No set matches that. Try the number on the box.");
  } catch (err) {
    if (err.name === "AbortError") return;
    found = []; says(err.message, true);
  }
  drawFound();
  $("found").scrollTop = 0;
}
$("search").addEventListener("input", (event) => {
  const query = event.target.value.trim();
  clearTimeout(timer);
  if (query.length < 2) { asking?.abort(); found = []; drawFound(); says(""); return; }
  timer = setTimeout(() => search(query), 350);
});
$("search").addEventListener("keydown", (event) => { if (event.key === "Enter") event.preventDefault(); });

// --- Key

$("key").addEventListener("input", () => {
  const has = !!$("key").value.trim();
  $("key-ok").hidden = !has;
  $("key-label").textContent = has ? "API key added" : "Add your API key";
  if (has) problem("");
});

// --- Settings

const chosen = (name) => document.querySelector('input[name="' + name + '"]:checked')?.value;
const settings = () => ({ model: chosen("model") || "Opus", effort: chosen("effort") || "medium",
  max_cost_usd: Number($("max-cost").value), questions: $("questions").checked });
function radios(box, name, values, hint) {
  $(box).append(...values.map((v) => el("label", {}, el("input", { type: "radio", name, value: v }), el("span", {}, word(v)), hint(v))));
}
function drawSettings() {
  const known = Object.fromEntries(compare.models.map((m) => [m.name, m]));
  const order = ["Haiku", "Sonnet", "Opus"].filter((m) => limits.models.includes(m));
  radios("model", "model", order, (m) => known[m] && el("small", {}, span(known[m].runs.map((r) => r.cost_usd), money)));
  radios("effort", "effort", limits.efforts, () => null);
  const s = { ...limits.defaults, ...store.get(SETTINGS, {}) };
  for (const name of ["model", "effort"]) {
    const input = document.querySelector('input[name="' + name + '"][value="' + CSS.escape(String(s[name])) + '"]')
      || document.querySelector('input[name="' + name + '"][value="' + limits.defaults[name] + '"]');
    if (input) input.checked = true;
  }
  $("max-cost").min = limits.min_cost_usd; $("max-cost").max = limits.max_cost_usd;
  $("max-cost").value = Number(s.max_cost_usd || limits.defaults.max_cost_usd).toFixed(2);
  $("questions").checked = s.questions === true;
  label();
}
function label() { const s = settings(); $("settings-label").textContent = s.model + ", up to " + money(s.max_cost_usd); }
$("pane-settings").addEventListener("change", () => { label(); store.set(SETTINGS, settings()); });

// --- Build

$("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  problem("");
  const request = $("request").value.trim(), key = $("key").value.trim(), s = settings();
  if (!request) { problem("Say what to build."); $("request").focus(); return; }
  if (!sets.length) { open("sets", true); problem("Add at least one set you own."); return; }
  if (!(s.max_cost_usd >= limits.min_cost_usd && s.max_cost_usd <= limits.max_cost_usd)) {
    open("settings"); $("max-cost").focus();
    problem("Set the limit between " + money(limits.min_cost_usd) + " and " + money(limits.max_cost_usd) + "."); return;
  }
  if (!key) { open("key", true); problem("Add your Anthropic API key to start."); return; }
  $("go").disabled = true;
  $("go").textContent = "Starting";
  s.max_cost_usd = Math.round(s.max_cost_usd * 100) / 100;
  const body = JSON.stringify({ key, request, sets: sets.map((x) => x.set_num), settings: s });
  $("key").value = "";  // the page keeps no copy
  $("key").dispatchEvent(new Event("input"));
  try {
    const job = await getJSON("/api/build", { method: "POST", headers: { "Content-Type": "application/json" }, body });
    sessionStorage.setItem(JOB, job.id);
    location.href = "/build";
  } catch (err) {
    $("go").disabled = false;
    $("go").textContent = "Build";
    problem(err.message + " Your key was cleared, so paste it again.");
    open("key");
  }
});
// Coming back with the browser's Back button must not show an old state.
addEventListener("pageshow", () => { $("go").disabled = false; $("go").textContent = "Build"; $("key").value = ""; $("key").dispatchEvent(new Event("input")); });

drawSets();
const [config, results] = await Promise.allSettled([getJSON("/api/config"), getJSON("/static/compare/compare.json")]);
if (config.status === "fulfilled") limits = config.value;
if (results.status === "fulfilled") compare = results.value;
drawSettings();
