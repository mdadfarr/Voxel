// The manual: one step at a time in 3D, with the pieces that step needs.
import { $, el, getJSON, word } from "/static/common.js";
import { mountModel } from "/static/model.js";

const id = new URLSearchParams(location.search).get("id") || "";
const count = (n) => n + (n === 1 ? " piece" : " pieces");
const base = "/records/" + encodeURIComponent(id);
const say = (text) => { $("message").textContent = text; $("message").hidden = !text; };

async function start() {
  if (!id) { say("Pick a build from Past builds to open its manual."); return; }
  const book = await getJSON(base + "/steps.json");
  const name = word(book.request || "Your build");
  const steps = book.steps;
  $("title").textContent = name + (book.parts ? ", " + count(book.parts) : "");
  document.title = name + ": Voxel";
  if (!steps.length) {
    if (!book.model3d) throw new Error("This build has no 3D model saved.");
    say("");
    await mountModel($("look"), base + "/model.ldr", { spin: true });
    $("need").append(el("li", { style: "display:block" }, "This build has no steps saved, so here is the finished model."));
    return;
  }
  $("download").href = base + "/manual.ldr";
  $("download").hidden = false;
  const scene = await mountModel($("look"), base + "/steps.ldr", { platform: true, keys: false, label: "3D view of this step. Drag to turn it." });
  say("");
  const pictures = scene.partPictures(new Set(steps.flat().map((p) => p.part + "|" + p.code)));

  let at = 0;
  function show(n, animate) {
    at = Math.min(steps.length - 1, Math.max(0, n));
    $("no").textContent = at + 1;
    $("step-name").textContent = "Step " + (at + 1) + " of " + steps.length;
    $("need").replaceChildren(...steps[at].map((p) => {
      const src = pictures[p.part + "|" + p.code];
      return el("li", {}, src ? el("img", { src, alt: "" }) : el("i"),
        el("span", {}, el("b", {}, p.count + "x"), el("small", {}, [p.color, p.name].filter(Boolean).join(" "))));
    }));
    $("need").scrollTop = 0;
    $("slide").value = at + 1;
    $("count").textContent = at + 1 + " of " + steps.length;
    $("back").disabled = at === 0;
    $("next").textContent = at === steps.length - 1 ? "See it finished" : "Next step";
    scene.showStep(at, animate);
    history.replaceState(null, "", "?id=" + encodeURIComponent(id) + "&step=" + (at + 1));
  }
  function next() {
    if (at < steps.length - 1) return show(at + 1, true);
    scene.showAll();
    $("no").textContent = "";
    $("step-name").textContent = "Finished";
    $("need").replaceChildren(el("li", { style: "display:block" }, el("b", {}, "Finished."), el("small", {}, "Every piece is in place.")));
  }
  $("slide").max = steps.length;
  $("slide").oninput = () => show($("slide").value - 1);
  $("back").onclick = () => show($("no").textContent ? at - 1 : at);
  $("next").onclick = next;
  addEventListener("keydown", (e) => {
    if (e.target === $("slide")) return;
    if (e.key === "ArrowRight") next();
    if (e.key === "ArrowLeft") $("back").click();
  });
  $("pager").hidden = false;
  show((Number(new URLSearchParams(location.search).get("step")) || 1) - 1, true);
}
start().catch((err) => say(err.message));
