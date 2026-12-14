/* app.js: the prototype engine. You shouldn't need to edit this; content lives in content.js. */
(() => {
const P = window.PROTO;
const el = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
// The standalone build fills window.SCREENS with inlined images; the folder version loads files.
const src = (device, name) => (window.SCREENS && window.SCREENS[device + "/" + name]) || `screens/${device}/${name}.jpg`;

let ci = 0, si = 0, busy = false, timers = [], cleanup = () => {};
let embKeep = null, renderId = 0;   // the live prototype left running by the last step; which render is current
let device = "desktop";
try { device = localStorage.getItem("proto-device") || "desktop"; } catch (e) {}

const clearTimers = () => { timers.forEach(t => { clearTimeout(t); clearInterval(t); }); timers = []; };
const later = (fn, ms) => timers.push(setTimeout(fn, ms));

/* ---------- Rail ---------- */
// Link-out icon: a box with an arrow leaving its top-right corner.
const EXT = `<svg class="ext" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="square"><path d="M5 2.5H2.5v7h7V7"/><path d="M7 2.5h2.5V5M9.5 2.5 5.5 6.5"/></svg>`;
function renderHeader(){
  el("project").textContent = P.meta.project;
  el("title").textContent = P.meta.title;
  document.title = P.meta.title + " · " + P.meta.project;
  const b = P.meta.brief;
  el("brief").hidden = !b;
  if (b) el("brief").innerHTML = `<p class="brief-k">The ask</p><p class="brief-t">${esc(b.text)}</p>${b.from ? `<p class="brief-from">${b.fromUrl ? `<a href="${esc(b.fromUrl)}" target="_blank" rel="noopener">${esc(b.from)}${EXT}</a>` : `<span class="ph">${esc(b.from)}</span>${EXT}`}</p>` : ""}`;
  const [cur, ...older] = P.meta.versions;
  el("versions").innerHTML =
    `<summary><span class="v">v${esc(cur.v)}</span><span>Shared ${esc(cur.shared)}</span><span>${esc(cur.round)}</span>${older.length ? `<span class="more">History</span>` : ""}</summary>` +
    (older.length || cur.note ? `<ol>${P.meta.versions.map(v => `<li><b>v${esc(v.v)} · ${esc(v.shared)} · ${esc(v.round)}</b>${v.note ? `<p>${esc(v.note)}</p>` : ""}</li>`).join("")}</ol>` : "");
}
/* Concepts that share a number (1a, 1b, 1c) are versions of one concept: they sit under a "1 · group" heading
   and count once in "Concept 1b of N". group names the heading; it's read from the first version that has one. */
const groupOf = c => (String(c.id).match(/^\d+/) || [String(c.id)])[0];
const subOf = c => String(c.id).slice(groupOf(c).length);
function groups(){
  const out = [];
  P.concepts.forEach((c, i) => {
    const g = groupOf(c); let e = out.find(x => x.g === g);
    if (!e) out.push(e = { g, items: [] });
    e.items.push(i); if (!e.name && c.group) e.name = c.group;
  });
  return out;
}
function conceptBtn(c, i, num){
  return `<button class="concept" type="button" data-i="${i}" aria-current="${i === ci}"><span class="num">${esc(num)}</span><span class="name">${esc(c.name)}</span>${i === ci ? `<span class="cur" aria-hidden="true"></span>` : ""}${c.funnel ? `<span class="pill">${esc(c.funnel)}</span>` : ""}${i === ci ? `${c.hypothesis ? `<span class="story hyp-in"><span class="story-k">Design hypothesis</span>${esc(c.hypothesis)}</span>` : ""}${c.story ? `<span class="story"><span class="story-k">User story</span>${esc(c.story)}</span>` : ""}` : ""}</button>`;
}
function renderList(){
  el("list").innerHTML = groups().map(e => {
    const subs = e.items.length > 1 || e.items.some(i => subOf(P.concepts[i]));
    if (!subs) return conceptBtn(P.concepts[e.items[0]], e.items[0], P.concepts[e.items[0]].id);
    const on = e.items.includes(ci);
    return `<div class="cgroup${on ? " on" : ""}" role="group" aria-label="Concept ${esc(e.g)}${e.name ? `: ${esc(e.name)}` : ""}"><p class="cgroup-h"><span class="num">${esc(e.g)}</span><span class="name">${esc(e.name || "Concept " + e.g)}</span></p>${e.items.map(i => conceptBtn(P.concepts[i], i, subOf(P.concepts[i]) || P.concepts[i].id)).join("")}</div>`;
  }).join("");
  el("list").querySelectorAll(".concept").forEach(b => b.addEventListener("click", () => go(+b.dataset.i, 0)));
}
let srcOpen = false; // "View source data" stays open or closed as you move between concepts
// Escape text, then mark [bracketed] parts as fill-ins to replace with real numbers.
const fill = t => esc(t || "").replace(/\[([^\]]+)\]/g, '<span class="fillin">[$1]</span>');
function renderDetail(){
  // Each concept can bring its own "Current data" (c.baseline); without one it falls back to the shared PROTO.baseline.
  // baseline: false hides the panel for that concept.
  const c = P.concepts[ci], b = c.baseline === false ? null : (c.baseline || P.baseline);
  el("detail").innerHTML = `
    ${c.value ? `<div class="block">
      <div class="datapanel">
        <p class="eyebrow panel-k">Expected value</p>
        <div class="tile value">
          ${c.value.category ? `<span class="val-k">${esc(c.value.category)}${c.value.source ? ` · ${esc(c.value.source)}` : ""}</span>` : ""}
          <p class="val-row"><span class="val-tag">Today</span><span>${fill(c.value.today)}</span></p>
          <p class="val-row"><span class="val-tag">If</span><span>this concept lifts ${fill(c.value.metric)} by ${fill(c.value.lift)}</span></p>
          <p class="val-row"><span class="val-tag">Then</span><span class="val-out">${fill(c.value.outcome)}</span></p>
        </div>
      </div>
    </div>` : ""}
    <div class="block"><p class="eyebrow">KPIs to track</p>
      <p class="kpi-primary">${esc(c.kpis.primary)}</p>
      ${c.kpis.guardrails?.length ? `<span class="guard-k">Guardrails</span><ul class="guard">${c.kpis.guardrails.map(g => `<li>${esc(g)}</li>`).join("")}</ul>` : ""}
    </div>
    <div class="block">
      <div class="datapanel">
        <p class="eyebrow panel-k">Current data</p>
        ${b ? `<div class="tile wide">
          ${b.headline ? `<b class="big">${fill(b.headline.value)}</b>${viz(b.headline)}<p class="cap">${fill(b.headline.label)}</p>` : ""}
          <details class="srcdata"${srcOpen ? " open" : ""}><summary>View source data</summary>
          ${b.stats?.length ? `<div class="minis">${b.stats.map(s => `<div><b>${fill(s.value)}</b><span>${fill(s.label)}</span></div>`).join("")}</div>` : ""}
          ${cite(b)}</details></div>` : ""}
        ${c.data?.length ? `<p class="eyebrow panel-k">External Research Validation</p>
        <div class="research">${c.data.map(d => (d.value || d.viz)
          ? `<div class="tile">${d.value ? `<b class="big">${esc(d.value)}</b>` : ""}${viz(d)}<p class="cap">${esc(d.label)}</p>${cite(d)}</div>`
          : `<div class="tile note"><p class="cap">${esc(d.label)}</p>${cite(d)}</div>`).join("")}</div>` : ""}
      </div>
    </div>`;
  el("detail").querySelector(".srcdata")?.addEventListener("toggle", e => { srcOpen = e.target.open; });
}

/* Source line with a [Source] link. Set sourceUrl to link it; without one it shows as a placeholder. */
const cite = d => d.source || d.sourceUrl ? `<span class="src">${esc(d.source || "")} ${d.sourceUrl
  ? `<a class="src-link" href="${esc(d.sourceUrl)}" target="_blank" rel="noopener">[Source]</a>`
  : `<span class="src-link todo" title="Add sourceUrl in content.js">[Source]</span>`}</span>` : "";

/* ---------- Mini charts for "Current data" ---------- */
function pickViz(d){
  if (d.viz === false) return null;
  if (d.viz) return d.viz;
  const v = String(d.value || "");
  let m;
  if ((m = v.match(/^([\d.]+)%\s*vs\.?\s*([\d.]+)%$/i))) return { type: "squares", a: +m[1], b: +m[2] };
  if ((m = v.match(/^(\d+)\s*(?:of|\/)\s*(\d+)(?:\s+[a-z][\w -]*)?$/i))) return { type: "dots", filled: +m[1], of: +m[2] };
  if ((m = v.match(/^([\d.]+)%$/))) return { type: "dots", filled: Math.round(+m[1]), of: 100 };
  return null;
}
function viz(d){
  const z = pickViz(d); if (!z) return "";
  if (z.type === "dots"){
    const of = Math.max(1, Math.min(200, z.of | 0)), filled = Math.min(of, z.filled | 0);
    const cols = of <= 12 ? of : of <= 50 ? 10 : of <= 100 ? 20 : 25;
    return `<div class="viz dots" style="--cols:${cols}" role="img" aria-label="${filled} of ${of}">${Array.from({length: of}, (_, i) => `<i${i < filled ? ' class="on"' : ""}></i>`).join("")}</div>`;
  }
  if (z.type === "squares"){
    const hi = Math.max(z.a, z.b) || 1, sa = Math.sqrt(z.a / hi) * 100, sb = Math.sqrt(z.b / hi) * 100;
    return `<div class="viz squares" style="--wa:${sa.toFixed(1)}" role="img" aria-label="${z.a} compared with ${z.b}"><i class="a" style="--w:${sa.toFixed(1)}"></i><i class="b" style="--w:${sb.toFixed(1)}"></i></div>`;
  }
  if (z.type === "line" && z.points?.length > 1){
    const p = z.points, lo = Math.min(...p), hi = Math.max(...p), r = hi - lo || 1;
    const pts = p.map((v, i) => `${(i / (p.length - 1) * 100).toFixed(2)},${(92 - (v - lo) / r * 84).toFixed(2)}`).join(" ");
    return `<div class="viz line" role="img" aria-label="Trend"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="${pts}" vector-effect="non-scaling-stroke"/></svg></div>`;
  }
  return "";
}

/* Ask AWS icons (Figma: Send, Arrow-right) */
const SEND = `<svg viewBox="0 0 14.3042 14.3042" aria-hidden="true"><path d="M10.9606 6.85697L8.04612 3.64747V13.4011H6.25809V3.64747L3.34361 6.85697L2.02048 5.65005L6.49054 0.732985C6.83026 0.3575 7.47395 0.3575 7.81367 0.732985L12.2837 5.65005L10.9606 6.85697Z" fill="currentColor"/></svg>`;
const ARROW = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 7.00001H11.91L8.32 3.74001L9.67 2.26001L15.17 7.26001C15.38 7.45001 15.5 7.72001 15.5 8.00001C15.5 8.28001 15.38 8.55001 15.17 8.74001L9.67 13.74L8.32 12.26L11.91 9.00001H1V7.00001Z" fill="currentColor"/></svg>`;

/* ---------- Device ---------- */
// pref is the viewer's pick; a concept with only: "mobile" (or "desktop") overrides it and disables the other toggle.
let pref = device;
function applyDevice(){
  const only = P.concepts[ci].only, d = only || pref;
  device = d;
  document.querySelectorAll(".toggle button").forEach(b => {
    const off = !!only && b.dataset.device !== only;
    b.setAttribute("aria-checked", b.dataset.device === d);
    b.disabled = off;
    b.title = off ? only[0].toUpperCase() + only.slice(1) + "-only interaction" : "";
  });
  el("device").className = "device " + d;
  el("laptop").className = "laptop " + d;
}
function setDevice(d){
  if (P.concepts[ci].only && d !== P.concepts[ci].only) return;
  pref = d;
  try { localStorage.setItem("proto-device", d); } catch (e) {}
  renderScreen();
}
const per = v => v && typeof v === "object" ? v[device] : v;   // a number, or { desktop, mobile }
let barOff = () => {};   // removes the sticky-header and bar-retract scroll listeners of the current step
const design = () => P.devices[device];
const scale = () => el("vp").clientWidth / design().width;

/* ---------- Screen ---------- */
function renderScreen(){
  clearTimers(); cleanup(); cleanup = () => {}; barOff(); barOff = () => {}; busy = false; gate = null; renderId++;
  applyDevice();
  const c = P.concepts[ci], s = c.steps[si];
  const vp = el("vp"), ov = el("overlay"), dev = el("device");
  const was = { name: vp.dataset.screen, top: vp.scrollTop };   // a step on the same screen can scroll on from here
  // A step can embed a live, coded prototype instead of a screen image: steps[].embed = { desktop: "embeds/<name>/index.html" or "https://…" }.
  const emb = s.embed && s.embed[device];
  // Moving on one step within the same prototype keeps it running, so what the viewer did in it stays on screen.
  const keep = emb && embKeep && embKeep.ci === ci && embKeep.si === si - 1 && embKeep.device === device && embKeep.src === emb
    ? vp.querySelector("iframe.embed") : null;
  [...vp.children].forEach(n => { if (n !== keep) n.remove(); });
  ov.innerHTML = ""; if (!keep) vp.scrollTop = 0; vp.dataset.screen = "";
  embKeep = null;
  dev.classList.toggle("has-bar", !!s.bar);
  const name = s.screen && s.screen[device];
  vp.classList.toggle("is-embed", !!emb);

  if (emb){
    const local = !/^https?:\/\//i.test(emb);
    if (local && window.SCREENS){
      // The single-file copy can't carry a whole prototype folder.
      vp.innerHTML = `<div class="slate"><b>This step runs a live prototype</b><code>${esc(emb)}</code><span>Open the site version (the -site.zip, served or on Protozoa), or host the prototype and use its https:// link in content.js.</span></div>`;
    } else {
      let f = keep;
      if (!f){
        f = document.createElement("iframe");
        f.className = "embed"; f.src = emb; f.title = "Live prototype";
        f.setAttribute("allow", "clipboard-read; clipboard-write; fullscreen; autoplay");
        // After a click inside the prototype it has the keyboard, so pass ← → back to the kit (when it can be read).
        f.addEventListener("load", () => { const d = embedDoc(f); if (d) d.addEventListener("keydown", onKey); });
        vp.appendChild(f);
      }
      embKeep = { ci, si, device, src: emb };
      if (autoClick(s.go)) addAutoCue(f, !keep);
    }
  } else if (!name){
    vp.innerHTML = `<div class="slate"><b>No ${device} screen for this step yet</b><code>screens/${device}/${esc((s.screen && (s.screen.desktop || s.screen.mobile)) || "name")}.jpg</code></div>`;
  } else {
    const page = document.createElement("div"); page.className = "page";
    const img = new Image(); img.alt = ""; img.src = src(device, name);
    img.onerror = () => { vp.innerHTML = `<div class="slate"><b>Screen not found</b><code>screens/${device}/${esc(name)}.jpg</code></div>`; };
    page.appendChild(img); vp.appendChild(page);
    vp.dataset.screen = name;
    // steps[].scroll: open scrolled to this depth (design px), easing down from where the last step on this screen left off.
    const to = per(s.scroll);
    if (to != null) (img.decode ? img.decode() : Promise.resolve()).catch(() => {}).then(() => {
      if (vp.dataset.screen !== name) return;
      vp.scrollTop = was.name === name ? was.top : 0;
      requestAnimationFrame(() => vp.scrollTo({ top: to * scale(), behavior: reduce ? "auto" : "smooth" }));
    });
    // Sticky header: the top strip of the screen stays pinned while the page scrolls under it.
    const head = s.header ?? design().header;
    if (head > 0){
      const sh = document.createElement("div");
      sh.className = "stickyhead"; sh.dataset.h = head;
      sh.style.backgroundImage = `url("${src(device, name)}")`;
      ov.appendChild(sh);
      const onHead = () => sh.classList.toggle("on", vp.scrollTop > 0);
      vp.addEventListener("scroll", onHead, { passive: true });
      const prev = barOff; barOff = () => { prev(); vp.removeEventListener("scroll", onHead); };
    }
    if (s.go && s.go.type === "click" && s.go.box && s.go.box[device]) addHotspot(page, s.go.box[device], s.go.cue && s.go.cue[device], s.go.hover);
    // hovers: boxes that only show a hover fill (the other options beside the target), so the screen reads as live.
    ((s.hovers && s.hovers[device]) || []).forEach(box => {
      const h = document.createElement("span"); h.className = "hot hovbox"; h.dataset.box = JSON.stringify(box); page.appendChild(h);
    });
  }
  if (s.bar) addBar(s);
  if (s.go && s.go.type === "type") addTyper(s, !emb && vp.querySelector(".page"));
  if (s.sheet) addSheet(s); else sheetAt = null;
  addFooter(s, !!name && !emb);
  renderDots();
  layout();
  const h = `${c.id}-s${si + 1}`;
  if (location.hash.slice(1) !== h) history.replaceState(null, "", "#" + h);
  preload();
}

function addHotspot(page, box, cue, hover){
  const b = document.createElement("button");
  b.className = "hot" + (hover ? " hover" : ""); b.type = "button"; b.setAttribute("aria-label", "Continue");
  b.dataset.box = JSON.stringify(box);
  if (cue) b.dataset.cue = JSON.stringify(cue);
  b.innerHTML = `<span class="pulse"></span>`;
  b.addEventListener("click", e => { e.stopPropagation(); next(); });
  page.appendChild(b);
}

/* ---------- Live prototypes: the kit finds the next control ----------
   An embed step with go: { type: "click" } and no box takes its click cue from the prototype itself:
   go.selector names the control exactly, go.text picks it by its label, and otherwise the kit guesses the
   most prominent control in view, favoring buttons, filled colors, words like "Continue" and controls that
   just appeared. The cue follows the control as the prototype changes; clicking it moves on, and → clicks it.
   This reads the prototype, so it must be served from the same place as the kit (embeds/<name>/). A link to
   another site can't be read: its steps pulse the → arrow instead. */
const CONTROL = "a[href],button,input[type=submit],input[type=button],input[type=image],input[type=checkbox],input[type=radio],select,summary,[onclick]," +
  "[role=button],[role=link],[role=tab],[role=menuitem],[role=option],[role=checkbox],[role=radio],[role=switch]";
const GO_WORDS = /\b(continue|next|get started|start|submit|send|ask|try|sign up|sign in|log in|create|save|confirm|done|open|view|learn more|book|buy|add|search|go)\b/i;
const STOP_WORDS = /\b(cancel|close|back|skip|dismiss|no thanks|not now|privacy|terms|cookies?|reject|decline|log out|sign out)\b/i;
const norm = t => String(t || "").replace(/\s+/g, " ").trim().toLowerCase();
const autoClick = g => !!g && g.type === "click" && !g.target && !(g.box && g.box[device]);
function embedDoc(f){ try { const d = f.contentDocument; return d && d.body && d.location.href !== "about:blank" ? d : null; } catch (e) { return null; } }
function labelOf(e){
  return norm(e.getAttribute("aria-label") || e.innerText || e.value || e.title || e.getAttribute("alt") || e.querySelector("img[alt]")?.alt || "");
}
function shown(e, win){
  const r = e.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return null;
  const cs = win.getComputedStyle(e);
  if (cs.visibility === "hidden" || +cs.opacity < 0.05 || e.disabled || e.getAttribute("aria-disabled") === "true" || e.closest("[aria-hidden=true],[inert]")) return null;
  return r;
}
// Returns the control to click next, or null. `seen` holds the controls of the previous step; `into` collects this step's.
function findTarget(f, g, seen, into){
  const d = embedDoc(f); if (!d) return null;
  const win = d.defaultView, W = win.innerWidth, H = win.innerHeight;
  const want = norm(g.text);
  if (g.selector){ let e = null; try { e = d.querySelector(g.selector); } catch (x) {} return e && shown(e, win) ? e : null; }
  const set = new Set(d.querySelectorAll(CONTROL));
  // Anything else styled as clickable (cursor: pointer) counts too: its outermost pointer element, outside any real control.
  const all = d.body.getElementsByTagName("*");
  for (let i = 0; i < all.length && i < 4000; i++){
    const e = all[i];
    if (set.has(e) || e.parentElement?.closest(CONTROL)) continue;
    if (win.getComputedStyle(e).cursor === "pointer" && !(e.parentElement && win.getComputedStyle(e.parentElement).cursor === "pointer")) set.add(e);
  }
  let best = null, top = -Infinity;
  set.forEach(e => {
    if (e.parentElement && set.has(e.parentElement.closest(CONTROL))) return;   // a control inside another: the outer one counts
    into && into.add(e);
    const r = shown(e, win); if (!r) return;
    const label = labelOf(e), inView = r.bottom > 0 && r.top < H && r.right > 0 && r.left < W;
    let s = 0;
    if (want){
      if (label === want) s += 1000; else if (label.startsWith(want)) s += 600; else if (label.includes(want)) s += 400; else return;
    } else if (!inView) return;   // a guess only picks from what the viewer can see
    if (inView){
      // Under something else, like a dialog over the page: skip it.
      const hit = d.elementFromPoint(Math.min(Math.max(r.left + r.width / 2, 0), W - 1), Math.min(Math.max(r.top + r.height / 2, 0), H - 1));
      if (hit && !e.contains(hit) && !hit.contains(e)) return;
    }
    const role = e.getAttribute("role");
    if (e.tagName === "BUTTON" || e.type === "submit" || role === "button") s += 40; else if (e.tagName === "A" || role === "link") s += 15;
    const m = win.getComputedStyle(e).backgroundColor.match(/[\d.]+/g);
    if (m && (m[3] === undefined || +m[3] > 0.5)){
      const [R, G, B] = m.map(Number), hi = Math.max(R, G, B), lo = Math.min(R, G, B);
      if (hi - lo > 60) s += 30; else if (hi < 90) s += 20;   // a colored or dark fill reads as the main action
    }
    s += Math.min(r.width * r.height / (W * 40), 1) * 20;
    if (e.closest("nav,header,footer,aside,[role=navigation],[role=banner],[role=contentinfo]")) s -= 40;
    if (seen && !seen.has(e)) s += 25;   // it appeared after the last click: likely what that click opened
    if (GO_WORDS.test(label)) s += 15;
    if (STOP_WORDS.test(label)) s -= 30;
    if (!label) s -= 10;
    const href = e.getAttribute("href") || "";
    if (/^(mailto:|tel:)/i.test(href) || e.target === "_blank" || (/^https?:/i.test(href) && !href.startsWith(win.location.origin))) s -= 50;
    s -= Math.max(r.top, 0) / H * 2;   // ties go to the one higher up
    if (s > top){ top = s; best = e; }
  });
  return best;
}
const pause = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, ms, id){
  for (const end = Date.now() + ms; Date.now() < end; await pause(100)){ if (id !== renderId) return null; const v = fn(); if (v) return v; }
  return null;
}
function loaded(f){
  return new Promise(res => { if (embedDoc(f) && embedDoc(f).readyState === "complete") return res(); f.addEventListener("load", () => res(), { once: true }); setTimeout(res, 8000); });
}
function addAutoCue(f, fresh){
  const id = renderId, steps = P.concepts[ci].steps, ov = el("overlay");
  const cue = document.createElement("span"); cue.className = "pulse embcue"; cue.hidden = true; ov.appendChild(cue);
  let target = null, doc = null, obs = null, raf = 0, scanT = 0, moved = false, seen = f._seen, now = new WeakSet();
  const g = steps[si].go;
  const scan = () => { const into = new WeakSet(); target = findTarget(f, g, seen, into); now = into; el("next").classList.toggle("cue", !target); };
  const later2 = () => { clearTimeout(scanT); scanT = setTimeout(scan, 120); };
  const leave = () => { moved = true; f._seen = now; };
  const onClick = e => {
    if (moved || id !== renderId) return;
    if (target && (e.target === target || target.contains(e.target))){ leave(); later(next, 60); } else bump();
  };
  const bind = () => {
    if (doc){ doc.removeEventListener("click", onClick, true); doc.removeEventListener("scroll", later2, true); }
    obs && obs.disconnect(); doc = embedDoc(f);
    if (!doc){ el("next").classList.add("cue"); return; }
    doc.addEventListener("click", onClick, true);
    doc.addEventListener("scroll", later2, true);
    obs = new MutationObserver(later2); obs.observe(doc.documentElement, { subtree: true, childList: true, attributes: true });
    scan();
  };
  // The cue rides on the control's top-right corner, like the hotspot cue on screen images.
  const place = () => {
    raf = requestAnimationFrame(place);
    if (!target || !target.isConnected){ cue.hidden = true; return; }
    const r = target.getBoundingClientRect(), k = scale(), d = embedDoc(f);
    const H = d ? d.defaultView.innerHeight : Infinity, W = d ? d.defaultView.innerWidth : Infinity;
    cue.hidden = r.bottom < 0 || r.top > H;
    const x = r.right > W - 8 ? r.left : r.right;
    cue.style.cssText = `left:${x * k}px;top:${Math.max(r.top, 0) * k}px`;
  };
  // → clicks the control for the viewer (bringing it into view first if go.text or go.selector named one further down).
  gate = () => {
    if (moved) return false;
    const t = target || findTarget(f, g, seen, now);
    leave();
    if (t){ t.scrollIntoView({ block: "nearest" }); t.click(); }
    return false;
  };
  const onLoad = () => { if (id === renderId) bind(); };
  const start = async () => {
    await loaded(f); if (id !== renderId) return;
    // Opened straight on a later step (a dot, a deep link, ←): replay the earlier steps' clicks to get the prototype there.
    if (fresh && si > 0){
      let from = si; while (from > 0 && steps[from - 1].embed?.[device] === steps[si].embed[device]) from--;
      let prev = null;
      for (let k = from; k < si; k++){
        const gk = steps[k].go; if (!autoClick(gk)) continue;
        const into = new WeakSet();
        const t = await waitFor(() => findTarget(f, gk, prev, into), 3000, id);
        if (!t || id !== renderId) break;
        t.click(); prev = into; await pause(350);
      }
      seen = prev;
    }
    if (id !== renderId) return;
    f.addEventListener("load", onLoad);
    bind(); place();
  };
  start();
  const prevClean = cleanup;
  cleanup = () => {
    prevClean(); cancelAnimationFrame(raf); clearTimeout(scanT); obs && obs.disconnect(); f.removeEventListener("load", onLoad);
    if (doc){ doc.removeEventListener("click", onClick, true); doc.removeEventListener("scroll", later2, true); }
  };
}

function addBar(s){
  const cfg = Object.assign({}, P.bar, typeof s.bar === "object" ? s.bar : {});
  const clickable = s.go && s.go.type === "click" && s.go.target === "bar";
  const bar = document.createElement(clickable ? "button" : "div");
  bar.className = "askbar " + device + (clickable ? " go" : "");
  if (clickable){ bar.type = "button"; bar.addEventListener("click", e => { e.stopPropagation(); next(); }); }
  bar.setAttribute("aria-label", "Ask AWS");
  bar.innerHTML = `<span class="sq" aria-hidden="true"></span>${cfg.label ? `<span class="ask-label">${esc(cfg.label)}</span>` : ""}<span class="prompt" aria-hidden="true"></span><span class="send" aria-hidden="true">${SEND}</span><span class="mini" aria-hidden="true">Ask AWS<kbd>⌘K</kbd></span>${clickable ? `<span class="pulse" aria-hidden="true"></span>` : ""}`;
  el("overlay").appendChild(bar);
  runPrompts(bar.querySelector(".prompt"), cfg);
  // Retract: scrolling down shrinks the bar to an "Ask AWS" pill; scrolling up (or clicking the pill) brings it back.
  if (cfg.retract === false || s.scroll != null) return;
  const vp = el("vp"); let lastY = vp.scrollTop;
  const onRetract = () => {
    const y = vp.scrollTop, d = y - lastY;
    if (Math.abs(d) < 6) return;
    bar.classList.toggle("min", d > 0 && y > 40);
    lastY = y;
  };
  if (!clickable) bar.addEventListener("click", () => bar.classList.remove("min"));
  vp.addEventListener("scroll", onRetract, { passive: true });
  const prev = barOff; barOff = () => { prev(); vp.removeEventListener("scroll", onRetract); };
}

function runPrompts(node, cfg){
  const list = cfg.prompts && cfg.prompts.length ? cfg.prompts : ["Ask me anything…"];
  let i = 0;
  node.textContent = list[0];
  if (reduce || cfg.motion === "static" || list.length < 2) return;
  const every = cfg.interval || 3200;
  if (cfg.motion === "type"){
    // Types each prompt out, holds it, fades it, then types the next.
    const speed = cfg.typeSpeed || 38, hold = cfg.hold || 2000;
    const type = () => {
      const text = list[i]; let n = 0;
      node.classList.remove("out"); node.textContent = "";
      const t = setInterval(() => {
        node.textContent = text.slice(0, ++n);
        if (n >= text.length){
          clearInterval(t);
          later(() => { node.classList.add("out"); later(() => { i = (i + 1) % list.length; type(); }, 350); }, hold);
        }
      }, speed);
      timers.push(t);
    };
    type();
    return;
  }
  const t = setInterval(() => {
    node.classList.add("out");
    later(() => { i = (i + 1) % list.length; node.textContent = list[i]; node.classList.remove("out"); }, 350);
  }, every);
  timers.push(t);
}

/* go.type "type": a "Start typing" badge points at the input. As the viewer types, the text fills in; once it contains
   go.trigger, the badge clears and go.suggestions rise from behind the bar. Picking one (or Enter, or →) moves on.
   The → arrow types it in for them first, so arrow-only viewers still see every state. */
function addTyper(s, page){
  const g = s.go, full = String(g.text || ""), trig = String(g.trigger || full).toLowerCase();
  let host, field;
  if (g.target === "bar"){
    host = el("overlay").querySelector(".askbar");
    if (!host) return;
    field = host.querySelector(".prompt");
  } else {
    const box = g.box && g.box[device];
    if (!page || !box) return;
    host = document.createElement("div");
    host.className = "hot typefield";
    host.dataset.box = JSON.stringify(box);
    if (g.fontSize) host.style.setProperty("--fs", g.fontSize);
    if (g.fill) host.style.setProperty("--tf-bg", g.fill);
    host.innerHTML = `<span class="tf-text"></span>`;
    field = host.querySelector(".tf-text");
    page.appendChild(host);
  }
  host.classList.add("typer");
  // Directive: a "Start typing" badge just above the field.
  const call = document.createElement("span");
  call.className = "callout"; call.setAttribute("role", "note");
  call.innerHTML = `<span class="badge"><i aria-hidden="true"></i>${esc(g.directive || "Start typing: “" + full + "”")}</span>`;
  host.appendChild(call);
  // Suggestions sit behind the bar and rise out of its top edge when the trigger is typed.
  const sugg = g.suggestions || [];
  if (sugg.length && g.target === "bar"){
    const bold = t => esc(t).replace(new RegExp(String(g.trigger || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&") || "(?!)", "gi"), m => `<b>${m}</b>`);
    const wrap = document.createElement("div");
    wrap.className = "sugg";
    wrap.innerHTML = `<div class="sugg-in">${sugg.map(t => `<button type="button" class="sugg-row"><span>${bold(t)}</span>${ARROW}</button>`).join("")}</div>`;
    wrap.querySelectorAll(".sugg-row").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); if (ready) next(); }));
    host.appendChild(wrap);
  }
  let text = "", begun = false, ready = false, tick = null;
  const show = () => {
    field.textContent = text; field.scrollLeft = field.scrollWidth;
    host.classList.toggle("has-text", !!text);
    if (!ready && trig && text.toLowerCase().includes(trig)){ ready = true; host.classList.add("ready"); gate = null; }
  };
  const stopAuto = () => { if (tick){ clearInterval(tick); tick = null; } };
  const begin = () => {
    if (begun) return; begun = true;
    clearTimers();                       // stops the bar's rotating prompts
    host.classList.remove("min"); host.classList.add("typing");
    field.classList.remove("out"); text = ""; show();
  };
  // Autotype up to the end of the trigger word, then stop with the caret there.
  const i = full.toLowerCase().indexOf(trig), target = i > -1 ? full.slice(0, i + trig.length) : full;
  const auto = () => {
    begin();
    if (tick || reduce){ stopAuto(); text = target; show(); return; }   // pressed again while typing: jump ahead
    if (!target.toLowerCase().startsWith(text.toLowerCase())) text = "";
    let n = text.length;
    tick = setInterval(() => {
      text = target.slice(0, ++n); show();
      if (n >= target.length) stopAuto();
    }, g.speed || 45);
    timers.push(tick);
  };
  gate = () => { if (ready) return false; auto(); return true; };
  host.addEventListener("click", e => { e.stopPropagation(); host.classList.remove("min"); begin(); });
  const onKey = e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest && e.target.closest("input,textarea")) return;
    if (e.key === "Enter"){ if (ready){ e.preventDefault(); next(); } return; }
    if (e.key === "Backspace"){ if (begun){ e.preventDefault(); stopAuto(); text = text.slice(0, -1); show(); } return; }
    if (e.key.length === 1){ e.preventDefault(); begin(); stopAuto(); text += e.key; show(); }
  };
  document.addEventListener("keydown", onKey);
  cleanup = () => document.removeEventListener("keydown", onKey);
}

/* ---------- Mobile half sheet (steps[].sheet, go.type "drag") ----------
   Drag the header: a flick goes to the next stop, a slow release to the nearest. × or a tap on the page closes it. */
const I_MENU = `<svg viewBox="0 0 3 13" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M0 1.5C0 .67.67 0 1.5 0S3 .67 3 1.5 2.33 3 1.5 3 0 2.33 0 1.5ZM1.5 8C2.33 8 3 7.33 3 6.5S2.33 5 1.5 5 0 5.67 0 6.5 .67 8 1.5 8Zm0 5c.83 0 1.5-.67 1.5-1.5S2.33 10 1.5 10 0 10.67 0 11.5.67 13 1.5 13Z" fill="currentColor"/></svg>`;
const I_GEAR = `<svg viewBox="0 0 15.3558 16" aria-hidden="true"><path d="M8.6879 16H6.6679C5.7479 16 4.9779 15.34 4.8179 14.44L4.6479 13.44C4.5879 13.44 4.5079 13.39 4.4179 13.33L3.5279 13.68C2.6679 14 1.7079 13.66 1.2579 12.85L.257895 11.11C-.202105 10.3-.0121049 9.3.687895 8.73L1.4679 8.09L1.4279 7.89L.687895 7.26C-.032105 6.67-.212105 5.66.267895 4.87L1.2679 3.13C1.7179 2.34 2.6779 1.99 3.5479 2.31L4.4979 2.66C4.5879 2.57 4.6479 2.54 4.7079 2.51L4.8179 1.58V1.56C4.9779.650001 5.7479 0 6.6679 0H8.6879C9.6079 0 10.3879.66 10.5279 1.57L10.6979 2.56C10.7579 2.56 10.8379 2.61 10.9379 2.68L11.8179 2.32C12.6679 2 13.6279 2.34 14.0879 3.13L15.0979 4.89C15.5579 5.69 15.3679 6.69 14.6679 7.27L13.8879 7.91L13.9279 8.11L14.6679 8.74C15.3879 9.33 15.5679 10.34 15.0879 11.13L14.0879 12.87C13.6379 13.66 12.6779 14.01 11.8079 13.69L10.8679 13.34C10.7779 13.43 10.7179 13.46 10.6579 13.49L10.5179 14.44C10.3679 15.34 9.5879 16 8.6679 16H8.6879ZM6.7879 14H8.5879L8.7379 13.11C8.8379 12.52 9.2179 12 9.74789 11.72C9.81789 11.67 9.87789 11.64 9.93789 11.61C10.3879 11.33 11.0079 11.26 11.5679 11.46L12.4279 11.78L13.3279 10.22L12.6379 9.65C12.1879 9.26 11.9379 8.7 11.9379 8.11V7.91C11.9179 7.33 12.1679 6.75 12.6279 6.37L13.3279 5.8L12.4279 4.24L11.5679 4.56C11.0079 4.76 10.3879 4.69 9.86789 4.38C9.84789 4.38 9.72789 4.3 9.70789 4.29C9.1779 3.99 8.8179 3.48 8.7279 2.91L8.5779 2.01H6.7779L6.6479 2.89C6.5479 3.5 6.1779 4.01 5.6279 4.3C5.5579 4.35 5.4979 4.38 5.4379 4.41C4.9879 4.69 4.3679 4.76 3.8079 4.56L2.9379 4.24L2.0379 5.8L2.7279 6.37C3.1779 6.76 3.4279 7.32 3.4279 7.91V8.11C3.4479 8.7 3.1979 9.27 2.7379 9.65L2.0379 10.22L2.9379 11.78L3.7879 11.47C4.3479 11.27 4.9679 11.34 5.4879 11.65C5.5079 11.65 5.6279 11.73 5.6379 11.74C6.1679 12.04 6.5279 12.55 6.6279 13.12L6.7779 14.02L6.7879 14ZM7.6879 11C6.0379 11 4.6879 9.65 4.6879 8C4.6879 6.35 6.0379 5 7.6879 5C9.3379 5 10.6879 6.35 10.6879 8C10.6879 9.65 9.3379 11 7.6879 11ZM7.6879 7C7.1379 7 6.6879 7.45 6.6879 8C6.6879 8.55 7.1379 9 7.6879 9C8.2379 9 8.6879 8.55 8.6879 8C8.6879 7.45 8.2379 7 7.6879 7Z" fill="currentColor"/></svg>`;
const I_CLOSE = `<svg viewBox="0 0 13.4 13.4" aria-hidden="true"><path d="M0 11.99L5.29 6.7L0 1.41L1.41 0L6.7 5.29L11.99 0L13.4 1.41L8.11 6.7L13.4 11.99L11.99 13.4L6.7 8.11L1.41 13.4L0 11.99Z" fill="currentColor"/></svg>`;
const I_SEND_SM = `<svg viewBox="0 0 10.2632 12.9497" aria-hidden="true"><path d="M8.94012 6.4056L6.02564 3.1961V12.9497H4.23761V3.1961L1.32313 6.4056L0 5.19868L4.47006.281614C4.80978-.0938712 5.45347-.0938712 5.79319.281614L10.2632 5.19868L8.94012 6.4056Z" fill="currentColor"/></svg>`;
let sheetAt = null;   // the stop the sheet was left at on the previous step, so the next step eases from there

function addSheet(s){
  const cfg = P.sheet || {}, stops = Object.assign({ closed: 0, bar: 144, half: 422, full: 772 }, cfg.stops);
  const order = Object.keys(stops).sort((a, b) => stops[a] - stops[b]);
  const g = s.go && s.go.type === "drag" ? s.go : null;
  const start = stops[s.sheet] != null ? s.sheet : "half";
  const sh = document.createElement("div");
  sh.className = "sheet";
  sh.innerHTML = `<div class="sh-head" aria-label="Drag to resize">
      <span class="sh-handle" aria-hidden="true"></span>
      <span class="sh-ic sh-menu">${I_MENU}</span><span class="sh-ic sh-gear">${I_GEAR}</span>
      <b class="sh-title">${esc(cfg.title || "Ask AWS")}</b>
      <button type="button" class="sh-ic sh-close" aria-label="Close">${I_CLOSE}</button>
    </div>
    <div class="sh-body">${cfg.question ? `<p class="sh-q">${esc(cfg.question)}</p>` : ""}${cfg.answer ? `<p class="sh-a">${esc(cfg.answer)}</p>` : ""}</div>
    <div class="sh-input"><span>${esc(cfg.placeholder || "Ask a follow-up question")}</span><span class="sh-send">${I_SEND_SM}</span></div>
    <div class="sh-disc">${esc(cfg.disclaimer || "")}</div>`;
  el("overlay").appendChild(sh);
  sh.addEventListener("click", e => e.stopPropagation());
  // Drag cue: the dot rides on the sheet's top edge, centered over the handle and just overlapping it, at every stop.
  if (g){ const cue = document.createElement("span"); cue.className = "sh-cue"; cue.innerHTML = `<span class="pulse"></span>`; sh.appendChild(cue); }
  let at = start;
  const cur = () => +sh.style.getPropertyValue("--h") || 0;
  const set = (px, anim) => { sh.classList.toggle("dragging", !anim); sh.classList.toggle("is-closed", px <= 8); sh.style.setProperty("--h", px); };
  const nearest = px => order.reduce((a, b) => Math.abs(stops[b] - px) < Math.abs(stops[a] - px) ? b : a);
  const toward = (px, dir) => dir > 0 ? (order.find(n => stops[n] > px + 4) || order[order.length - 1])
                                       : ([...order].reverse().find(n => stops[n] < px - 4) || order[0]);
  const settle = name => {
    at = name; sheetAt = name; set(stops[name], true);
    sh.classList.toggle("cue-up", !!g && stops[g.to] > stops[name]);
    sh.classList.toggle("cue-down", !!g && stops[g.to] < stops[name]);
    if (g && name === g.to){ gate = null; sh.classList.add("done"); later(next, reduce ? 0 : 420); }
  };
  // Open where the previous step left the sheet, then ease to this step's stop.
  set(sheetAt && stops[sheetAt] != null ? stops[sheetAt] : stops[start], false);
  requestAnimationFrame(() => requestAnimationFrame(() => settle(start)));
  if (g) gate = () => { settle(g.to); return true; };   // → animates to the target stop, then moves on

  const head = sh.querySelector(".sh-head");
  let y0 = null, h0 = 0, moved = false, pts = [];
  head.addEventListener("pointerdown", e => {
    if (e.target.closest(".sh-close")) return;
    y0 = e.clientY; h0 = cur(); moved = false; pts = [[e.timeStamp, e.clientY]];
    head.setPointerCapture(e.pointerId); e.preventDefault();
  });
  head.addEventListener("pointermove", e => {
    if (y0 === null) return;
    const dy = e.clientY - y0;
    if (Math.abs(dy) > 3) moved = true;
    set(Math.max(0, Math.min(stops[order[order.length - 1]], h0 - dy / scale())), false);
    pts.push([e.timeStamp, e.clientY]); if (pts.length > 6) pts.shift();
  });
  const end = () => {
    if (y0 === null) return; y0 = null;
    if (!moved){   // a tap on the header moves one stop toward this step's target (or up)
      const dir = g ? Math.sign(stops[g.to] - stops[at]) || 1 : 1;
      return settle(toward(stops[at], dir));
    }
    const [t0, ya] = pts[0], [t1, yb] = pts[pts.length - 1];
    const v = (ya - yb) / Math.max(1, t1 - t0) / scale();   // design px per ms, + is up
    settle(Math.abs(v) > 0.4 ? toward(cur(), Math.sign(v)) : nearest(cur()));
  };
  head.addEventListener("pointerup", end);
  head.addEventListener("pointercancel", end);
  sh.querySelector(".sh-close").addEventListener("click", e => { e.stopPropagation(); settle("closed"); });
  const vp = el("vp"), onPage = () => { if (at !== "closed") settle("closed"); };
  vp.addEventListener("click", onPage);
  const prev = barOff; barOff = () => { prev(); vp.removeEventListener("click", onPage); };
}

function addFooter(s, hasScreen){
  const ov = el("overlay"), g = s.go;
  // Last step of a concept: pulse the → arrow under the device to point to the next concept.
  el("next").classList.toggle("cue", !g && ci < P.concepts.length - 1);
  if (!g) return;
  if (g.type === "scroll" && hasScreen){
    // Prompt to scroll: an orange "Scroll" badge over an orange circle with a down arrow.
    const c = document.createElement("button");
    c.type = "button"; c.className = "scrollcue"; c.setAttribute("aria-label", g.label || "Scroll");
    c.innerHTML = `<span class="sc-badge"><i aria-hidden="true"></i>${esc(g.label || "Scroll")}</span><span class="sc-circ" aria-hidden="true">${ARROW}</span>`;
    const to = per(g.to);
    c.addEventListener("click", e => {
      e.stopPropagation();
      if (to == null) return next();
      const vp = el("vp"); vp.scrollTo({ top: to * scale(), behavior: reduce ? "auto" : "smooth" });
    });
    ov.appendChild(c); watchScroll(g.at ?? 0.4, to);
  }
  if (g.type === "wait"){
    const c = chip("⏱", g.label || "Wait", "wait");
    c.addEventListener("click", e => {
      e.stopPropagation(); if (busy) return; busy = true;
      ov.innerHTML = `<div class="timer"><span>${esc(g.note || "Time passes…")}</span></div>`;
      later(next, reduce ? 200 : (g.ms || 1400));
    });
    ov.appendChild(c);
  }
}
function chip(icon, label, kind){
  const c = document.createElement("button"); c.type = "button"; c.className = "chip " + kind;
  c.setAttribute("aria-label", label);
  c.innerHTML = `<span class="ico">${icon}</span>`;
  return c;
}
function watchScroll(at, to){
  const vp = el("vp");
  const done = () => { if (busy) return; busy = true; later(next, reduce ? 0 : 250); };
  // go.to: moves on once the page is scrolled to that depth (design px), or as far as it goes. Otherwise at: a share of the scroll.
  const onScroll = () => {
    const max = vp.scrollHeight - vp.clientHeight; if (max <= 0) return;
    if (to != null ? vp.scrollTop >= Math.min(to * scale(), max) - 40 * scale() : vp.scrollTop / max >= at) done();
  };
  // Screens that don't scroll move on with any scroll gesture over them.
  const onWheel = e => { if (vp.scrollHeight - vp.clientHeight < 4 && e.deltaY > 0) done(); };
  let y0 = null;
  const onTouchStart = e => { y0 = e.touches[0].clientY; };
  const onTouchMove = e => { if (y0 !== null && vp.scrollHeight - vp.clientHeight < 4 && y0 - e.touches[0].clientY > 24) done(); };
  vp.addEventListener("scroll", onScroll, { passive: true });
  vp.addEventListener("wheel", onWheel, { passive: true });
  vp.addEventListener("touchstart", onTouchStart, { passive: true });
  vp.addEventListener("touchmove", onTouchMove, { passive: true });
  cleanup = () => { vp.removeEventListener("scroll", onScroll); vp.removeEventListener("wheel", onWheel); vp.removeEventListener("touchstart", onTouchStart); vp.removeEventListener("touchmove", onTouchMove); };
}

/* Positions hotspots and sizes the bar to the current viewport width. */
function layout(){
  const k = scale();
  el("device").style.setProperty("--s", k);
  document.querySelectorAll(".askbar").forEach(b => b.style.setProperty("--s", k));
  document.querySelectorAll(".embed").forEach(f => {
    // Render the prototype at its design width (1440 / mobile width), scaled to fit the frame like the screen images.
    Object.assign(f.style, { width: design().width + "px", height: el("vp").clientHeight / k + "px", transform: `scale(${k})` });
  });
  document.querySelectorAll(".stickyhead").forEach(h => {
    Object.assign(h.style, { height: h.dataset.h * k + "px", width: el("vp").clientWidth + "px" });
  });
  document.querySelectorAll(".hot").forEach(b => {
    const [x, y, w, h] = JSON.parse(b.dataset.box);
    Object.assign(b.style, { left: x * k + "px", top: y * k + "px", width: w * k + "px", height: h * k + "px" });
    b.classList.toggle("pulse-r", x < 40);
    // go.cue: an exact spot for the click cue, in design px, when the default (just left of the box) would cover the chat UI.
    const p = b.querySelector(".pulse"), cue = b.dataset.cue && JSON.parse(b.dataset.cue);
    if (p) p.style.cssText = cue ? `left:${(cue[0] - x) * k}px;top:${(cue[1] - y) * k}px` : "";
  });
}

function renderDots(){
  const steps = P.concepts[ci].steps;
  // Only the current concept group shows: one square per step, clustered by version (1a, 1b, 1c).
  // Current step: bright orange. Other steps of the current version: pale orange. Click a square to jump there.
  const grp = groups().find(e => e.items.includes(ci));
  el("dots").innerHTML = grp.items.map(i => {
    const c = P.concepts[i];
    return `<span class="dgroup${i === ci ? " in" : ""}">${c.steps.map((_, k) => `<button class="dot step${i === ci ? " in" : ""}${i === ci && k === si ? " on" : ""}" type="button" data-i="${i}" data-s="${k}" aria-label="Concept ${esc(c.id)}, step ${k + 1} of ${c.steps.length}"${i === ci && k === si ? ' aria-current="step"' : ""}></button>`).join("")}</span>`;
  }).join("");
  el("dots").querySelectorAll(".dot").forEach(d => d.addEventListener("click", () => go(+d.dataset.i, +d.dataset.s)));
  el("stepcount").innerHTML = `<b>Concept ${esc(P.concepts[ci].id)}</b>`;
  el("prev").disabled = ci === 0 && si === 0;
  el("next").disabled = ci === P.concepts.length - 1 && si === steps.length - 1;
}
function preload(){
  const c = P.concepts[ci];
  [c.steps[si + 1], P.concepts[ci + 1]?.steps[0]].filter(Boolean).forEach(s => {
    const n = s.screen && s.screen[device]; if (n){ const i = new Image(); i.src = src(device, n); }
  });
}

/* ---------- Navigation ---------- */
function go(c, s){
  const changed = c !== ci; ci = c; si = s;
  if (changed){ renderList(); renderDetail(); }
  renderScreen();
}
let gate = null;   // a step can hold the → arrow until it's ready (type steps type themselves in first)
function next(){ if (gate && gate()) return; const c = P.concepts[ci]; if (si < c.steps.length - 1) go(ci, si + 1); else if (ci < P.concepts.length - 1) go(ci + 1, 0); }
function prev(){ if (si > 0) go(ci, si - 1); else if (ci > 0) go(ci - 1, P.concepts[ci - 1].steps.length - 1); }

/* Dock sidebar: hide the rail; the frame rescales through the ResizeObserver on #vp. */
function setDock(on){
  document.querySelector(".app").classList.toggle("docked", on);
  // Docked: the Desktop/Mobile toggle moves into the control row under the frame, so the frame gets that height too.
  const tg = document.querySelector(".toggle");
  if (on) el("prev").closest("nav").prepend(tg); else document.querySelector(".stage").prepend(tg);
  const b = el("dock"), label = on ? "Expand sidebar" : "Collapse sidebar";
  b.setAttribute("aria-pressed", on); b.setAttribute("aria-label", label); b.title = label;
  try { localStorage.setItem("proto-docked", on ? "1" : "0"); } catch (e) {}
}
el("dock").addEventListener("click", () => setDock(!document.querySelector(".app").classList.contains("docked")));
try { if (localStorage.getItem("proto-docked") === "1") setDock(true); } catch (e) {}
el("next").addEventListener("click", next);
el("prev").addEventListener("click", prev);
document.querySelectorAll(".toggle button").forEach(b => b.addEventListener("click", () => setDevice(b.dataset.device)));
// Clicking anywhere else on the screen bumps the click cue, so people find it.
function bump(){ const d = el("device"); d.classList.remove("flash"); void d.offsetWidth; d.classList.add("flash"); setTimeout(() => d.classList.remove("flash"), 900); }
el("device").addEventListener("click", e => { if (!e.target.closest("button")) bump(); });
function onKey(e){
  if (e.target.closest && e.target.closest("input,textarea,select,[contenteditable]")) return;
  if (e.key === "ArrowRight") next();
  if (e.key === "ArrowLeft") prev();
}
document.addEventListener("keydown", onKey);
new ResizeObserver(layout).observe(el("vp"));

function fromHash(){
  const m = location.hash.match(/^#(.+)-s(\d+)$/);
  if (!m) return;
  const i = P.concepts.findIndex(c => c.id === m[1]), k = +m[2] - 1;
  if (i > -1 && P.concepts[i].steps[k]){ ci = i; si = k; }
}
window.addEventListener("hashchange", () => { fromHash(); renderList(); renderDetail(); renderScreen(); });

// The mobile frame takes its proportions from devices.mobile (390 × 844, 480 × 896 …).
document.documentElement.style.setProperty("--m-w", P.devices.mobile.width);
document.documentElement.style.setProperty("--m-h", P.devices.mobile.height);
fromHash();
renderHeader(); renderList(); renderDetail();
renderScreen();
})();
