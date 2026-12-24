// Watching one build: working, a few questions, done, or stopped.
import { $, el, getJSON, money, duration, JOB } from "/static/common.js";
import { mountModel, mountStack } from "/static/model.js";

const POLL = 3000;
const words = $("words"), view = $("view");
const id = sessionStorage.getItem(JOB);
let state = "", clock = null, since = 0, scene = null;

const fact = (name, value) => el("div", {}, el("dt", {}, name), el("dd", {}, value));
const again = (text) => el("a", { class: "btn", href: "/" }, text);
function stopScene() { scene?.close(); scene = null; }

function working(job) {
  since = Date.now() - (job.seconds || 0) * 1000;
  const s = job.settings || {};
  const time = el("dd");
  words.replaceChildren(
    el("h1", {}, "Building “" + job.request + "”"),
    el("p", {}, "This takes a few minutes. You can close this tab. The build keeps running on your computer."),
    el("dl", { class: "stats", "aria-live": "off" }, el("div", {}, el("dt", {}, "Time so far"), time),
      s.model && fact("Model", s.model), typeof s.max_cost_usd === "number" && fact("Stops at", money(s.max_cost_usd))));
  clearInterval(clock);
  const tick = () => { time.textContent = duration(Math.floor((Date.now() - since) / 1000)); };
  tick(); clock = setInterval(tick, 1000);
  stopScene();
  try { scene = mountStack(view); } catch (_) { view.replaceChildren(); }
}

function questions(job) {
  clearInterval(clock); stopScene(); view.replaceChildren();
  const answers = {};
  const status = el("p", { class: "bad", role: "alert" });
  const blocks = (job.questions || []).map((q) => {
    if (!q.options?.length) {
      const input = el("input", { class: "field", type: "text", maxlength: 100, placeholder: q.default || "", "aria-label": q.text });
      input.oninput = () => { answers[q.id] = input.value.trim(); };
      return el("fieldset", {}, el("legend", {}, q.text), input);
    }
    const chips = q.options.map((option) => el("button", { class: "chip", type: "button", "aria-pressed": String(option === q.default), onclick: () => {
      answers[q.id] = option;
      for (const chip of chips) chip.setAttribute("aria-pressed", String(chip.textContent === option));
    } }, option));
    return el("fieldset", {}, el("legend", {}, q.text), el("div", { class: "chips" }, ...chips));
  });
  const send = async (given) => {
    for (const b of buttons) b.disabled = true;
    try {
      const next = await getJSON("/api/build/" + encodeURIComponent(job.id) + "/answers",
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers: given }) });
      state = "building";
      working({ ...job, ...next });
    } catch (err) {
      for (const b of buttons) b.disabled = false;
      status.textContent = err.message;
    }
  };
  const buttons = [el("button", { class: "btn main", type: "button", onclick: () => send(answers) }, "Keep building"),
    el("button", { class: "btn", type: "button", onclick: () => send({}) }, "You decide")];
  words.replaceChildren(el("h1", {}, "A few questions first"), el("p", {}, "They shape “" + job.request + "”."));
  view.replaceChildren(el("div", { style: "position:static;height:auto" }, el("div", { class: "sheet" }, ...blocks, el("div", { class: "acts" }, ...buttons), status)));
}

function review(r) {
  if (!r?.items) return r?.skipped ? el("p", {}, "Not reviewed. " + r.skipped) : null;
  return el("details", { class: "review" }, el("summary", {}, "Voxel’s own review: " + r.passed_count + " of " + r.items.length + " checks passed"),
    el("ul", {}, ...r.items.map((i) => el("li", {}, el("b", {}, (i.passed ? "Yes: " : "No: ") + i.item), i.reason))));
}

async function done(job) {
  clearInterval(clock);
  const r = job.result || {};
  const rid = encodeURIComponent(r.record_id || "");
  words.replaceChildren(
    el("h1", {}, job.request.charAt(0).toUpperCase() + job.request.slice(1)),
    el("dl", { class: "stats" }, r.parts && fact("Pieces", r.parts), fact("Cost", money(r.cost_usd)), fact("Time", duration(job.seconds))),
    review(r.review) || "",
    el("div", { class: "acts" }, r.manual ? el("a", { class: "btn main", href: "/manual?id=" + rid }, "Open the manual") : el("p", {}, "No manual could be written for this build."),
      again("Build something else")));
  stopScene();
  const picture = () => view.replaceChildren(r.picture ? el("img", { src: r.picture, alt: "The finished model: " + job.request }) : "");
  if (!r.model3d) return picture();
  const box = el("div");
  view.replaceChildren(box);
  try { scene = await mountModel(box, "/records/" + rid + "/model.ldr", { spin: true, label: "3D view of " + job.request + ". Drag or use the arrow keys to turn it." }); }
  catch (_) { picture(); }
}

function stopped(job) {
  clearInterval(clock); stopScene(); view.replaceChildren();
  const cost = job.result?.cost_usd;
  words.replaceChildren(el("h1", {}, "This build did not finish"), el("p", {}, job.error || "Something went wrong."),
    typeof cost === "number" && cost > 0 ? el("p", {}, "It cost " + money(cost) + ".") : "",
    el("div", { class: "acts" }, again("Try again")));
}

async function poll() {
  let job;
  try { job = await getJSON("/api/build/" + encodeURIComponent(id)); }
  catch (err) {
    if (err.status === 404) { sessionStorage.removeItem(JOB); return nothing(); }
    setTimeout(poll, POLL * 2);  // the server may be busy or restarting: keep what is on screen
    return;
  }
  if (job.state !== state) {
    state = job.state;
    ({ building: working, asking: questions, done, failed: stopped })[state]?.(job);
  }
  if (state === "building" || state === "asking") setTimeout(poll, POLL);
}

function nothing() {
  words.replaceChildren(el("h1", {}, "Nothing is being built"), el("p", {}, "Start a build, or look at one you made before."),
    el("div", { class: "acts" }, el("a", { class: "btn main", href: "/" }, "Start a build"), el("a", { class: "btn", href: "/builds" }, "Past builds")));
}
if (id) poll(); else nothing();
