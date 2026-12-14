#!/usr/bin/env python3
"""Import a Figma prototype as a concept: screens, steps and click cues, from one link.

    python3 tools/import_figma.py "<Figma prototype link>" [--write] [--id 5] [--name "Return to chat"]

It follows the prototype from its starting frame, the way a viewer would click through it:
  - each frame it reaches is exported into screens/<device>/ (1x desktop, 2x mobile),
  - each step's click box (and so its cue) is the hotspot that leads on to the next frame,
  - the frame's other hotspots become `hovers`, so they still react under the pointer,
  - "After delay" interactions become wait steps,
  - overlays are drawn over the frame they open on (this part needs Pillow: pip install pillow).
When a frame leads to several others, it follows the route through the most frames, and on a tie
the hotspot that comes first in reading order. Smart Animate, "Scroll to", component state changes
("Change to"), variables and conditionals aren't reproduced: the flow shows the frames before and after.

Without --write it prints the concept so you can paste it into content.js; with --write it adds it to
the end of the concepts list. Either way the user story, hypothesis and KPI are [fill-ins] to complete.

Needs a personal access token in the FIGMA_TOKEN environment variable
(Figma → Settings → Security → Personal access tokens, "File content: read").
Set it in your own shell. Don't paste it into a chat or save it in a file.
"""
import argparse, importlib.util, io, json, os, pathlib, re, sys, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
API = "https://api.figma.com/v1"
CLICKS = {"ON_CLICK", "ON_PRESS", "MOUSE_DOWN", "MOUSE_UP", "ON_DRAG"}
MOVES = {"NAVIGATE", "SWAP", "OVERLAY"}
BARE_KEY = re.compile(r"[A-Za-z_$][\w$]*")
MAX_FRAMES = 40

# ---------- Figma API ----------

def token():
    t = os.environ.get("FIGMA_TOKEN")
    if not t:
        sys.exit("Set FIGMA_TOKEN in your shell first, e.g.  export FIGMA_TOKEN=...  (don't save it in any file here).")
    return t


def fetch(url, binary=False):
    headers = {} if binary else {"X-Figma-Token": token()}
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=120) as r:
            data = r.read()
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            sys.exit("Figma refused the token. Check FIGMA_TOKEN and that it can read this file.")
        if e.code == 404:
            sys.exit("Figma couldn't find that file. Check the link and that your account can open it.")
        if e.code == 429:
            sys.exit("Figma's rate limit was hit. Wait a minute and run it again.")
        sys.exit(f"Figma API error {e.code}: {e.read()[:200].decode(errors='replace')}")
    return data if binary else json.loads(data)


def get_nodes(key, ids):
    """Full subtrees of the given node ids (with geometry), keyed by id."""
    out = {}
    ids = list(dict.fromkeys(ids))
    for i in range(0, len(ids), 20):
        q = urllib.parse.urlencode({"ids": ",".join(ids[i:i + 20])})
        res = fetch(f"{API}/files/{key}/nodes?{q}")
        for nid, v in (res.get("nodes") or {}).items():
            if v and v.get("document"):
                out[nid] = v["document"]
    return out


def get_images(key, ids, scale):
    urls = {}
    ids = list(dict.fromkeys(ids))
    for i in range(0, len(ids), 10):
        q = urllib.parse.urlencode({"ids": ",".join(ids[i:i + 10]), "format": "jpg", "scale": scale})
        res = fetch(f"{API}/images/{key}?{q}")
        if res.get("err"):
            sys.exit(f"Figma couldn't export the frames: {res['err']}")
        urls.update(res.get("images") or {})
    return urls

# ---------- Link and file ----------

def parse_link(link):
    u = urllib.parse.urlparse(link)
    parts = [p for p in u.path.split("/") if p]
    if "figma.com" not in u.netloc or len(parts) < 2 or parts[0] not in ("proto", "design", "file"):
        sys.exit("Give a Figma prototype link (Share prototype → Copy link), or a design link to the first frame.")
    key = parts[3] if len(parts) > 3 and parts[2] == "branch" else parts[1]
    q = urllib.parse.parse_qs(u.query)
    start = (q.get("starting-point-node-id") or q.get("node-id") or [None])[0]
    i = 4 if len(parts) > 3 and parts[2] == "branch" else 2
    title = urllib.parse.unquote(parts[i]).replace("-", " ").strip() if len(parts) > i else None
    return key, start.replace("-", ":") if start else None, title


def box_of(n):
    b = n.get("absoluteBoundingBox")
    return (b["x"], b["y"], b["width"], b["height"]) if b else None


def walk(n):
    if n.get("visible") is False:
        return
    yield n
    for c in n.get("children") or []:
        yield from walk(c)


def links_of(node):
    """The prototype interactions on one node, as (trigger, action) pairs, across API versions."""
    for it in (node.get("interactions") or []) + (node.get("reactions") or []):
        trig = it.get("trigger") or {}
        acts = it.get("actions") or ([it["action"]] if it.get("action") else [])
        for a in acts:
            if a and a.get("type") == "NODE" and a.get("destinationId"):
                yield trig, a
    if node.get("transitionNodeID") and not node.get("interactions") and not node.get("reactions"):
        yield {"type": "ON_CLICK"}, {"type": "NODE", "destinationId": node["transitionNodeID"], "navigation": "NAVIGATE"}

# ---------- Following the flow ----------

class Flow:
    def __init__(self, key, start):
        self.key, self.frames = key, {}
        self.load([start])
        node = self.frames.get(start)
        if not node:
            sys.exit(f"Figma didn't return node {start}. Copy the prototype link again from Figma.")
        if node.get("type") == "CANVAS":
            flows = node.get("flowStartingPoints") or []
            if not flows:
                sys.exit("That link points to a page with no prototype flow. Open the prototype and copy its link.")
            self.flow_name = flows[0].get("name")
            start = flows[0]["nodeId"]
            self.load([start])
        else:
            self.flow_name = None
        self.start = start
        self.edges = {}

    def load(self, ids):
        need = [i for i in ids if i not in self.frames]
        if need:
            self.frames.update(get_nodes(self.key, need))

    def hotspots(self, fid):
        """Click hotspots, timeouts and scroll targets inside a frame, in design px from its top-left."""
        f = self.frames[fid]
        fx, fy, fw, fh = box_of(f)
        out = []
        for n in walk(f):
            for trig, a in links_of(n):
                nav, t = a.get("navigation") or "NAVIGATE", trig.get("type")
                if nav not in MOVES or (t not in CLICKS and t != "AFTER_TIMEOUT"):
                    continue
                b = box_of(n)
                if not b:
                    continue
                x, y = max(b[0] - fx, 0), max(b[1] - fy, 0)
                w, h = min(b[2], fw - x), min(b[3], fh - y)
                if w < 2 or h < 2:
                    continue
                out.append({"box": [round(x), round(y), round(w), round(h)], "dest": a["destinationId"], "nav": nav,
                            "wait": trig.get("timeout") if t == "AFTER_TIMEOUT" else None,
                            "action": a})
        out.sort(key=lambda h: (h["box"][1], h["box"][0]))
        return out

    def explore(self):
        """Fetches every frame reachable from the start (up to MAX_FRAMES), breadth first."""
        todo, seen = [self.start], {self.start}
        while todo and len(seen) <= MAX_FRAMES:
            self.load(todo)
            nxt = []
            for fid in todo:
                if fid not in self.frames:
                    continue
                hs = self.hotspots(fid)
                self.edges[fid] = hs
                for h in hs:
                    if h["dest"] not in seen and len(seen) < MAX_FRAMES:
                        seen.add(h["dest"]); nxt.append(h["dest"])
            todo = nxt
        if len(seen) >= MAX_FRAMES:
            print(f"Note: the prototype reaches more than {MAX_FRAMES} frames; only the first {MAX_FRAMES} were followed.", file=sys.stderr)

    def route(self, limit):
        """The route through the most frames from the start, preferring earlier hotspots on a tie."""
        best, tries = [None], [0]

        def dfs(fid, path, visited):
            tries[0] += 1
            if best[0] is None or len(path) > len(best[0]):
                best[0] = list(path)
            if len(path) >= limit or tries[0] > 50000:
                return
            for h in self.edges.get(fid, []):
                d = h["dest"]
                if d in visited or d not in self.frames:
                    continue
                visited.add(d); path.append((fid, h))
                dfs(d, path, visited)
                path.pop(); visited.discard(d)

        dfs(self.start, [], {self.start})
        return best[0]

# ---------- Screens ----------

def slug(s):
    s = re.sub(r"[^a-z0-9]+", "-", (s or "").lower()).strip("-")
    return s[:40].strip("-") or "screen"


def sticky_header(frame):
    """How many px at the top stay put while the frame scrolls: its fixed or sticky children touching the top."""
    fx, fy, fw, fh = box_of(frame)
    h = 0
    for c in frame.get("children") or []:
        if c.get("visible") is False or c.get("scrollBehavior") not in ("FIXED", "STICKY_SCROLLS"):
            continue
        b = box_of(c)
        if b and b[1] - fy <= 2:
            h = max(h, round(b[1] - fy + b[3]))
    return h


def overlay_spot(base, ov, hop, at, view_h):
    """Where an overlay frame opens over the base frame, in design px. `at`: the trigger's spot on screen."""
    bw, bh = box_of(base)[2], box_of(base)[3]
    ow, oh = box_of(ov)[2], box_of(ov)[3]
    kind = ov.get("overlayPositionType") or "CENTER"
    vh = min(view_h, bh)
    if kind == "MANUAL":
        rel = hop["action"].get("overlayRelativePosition") or {}
        return round(at[0] + rel.get("x", 0)), round(at[1] + rel.get("y", 0))
    x = {"LEFT": 0, "RIGHT": bw - ow}.get(kind.split("_")[-1], (bw - ow) / 2)
    y = 0 if kind.startswith("TOP") else vh - oh if kind.startswith("BOTTOM") else (vh - oh) / 2
    return round(max(x, 0)), round(max(y, 0))


def main():
    ap = argparse.ArgumentParser(description="Import a Figma prototype as a concept in content.js.")
    ap.add_argument("link", help="The Figma prototype link (or a design link to its first frame)")
    ap.add_argument("--write", action="store_true", help="Add the concept to content.js instead of printing it")
    ap.add_argument("--id", help='Concept id, e.g. 5 or 2c (default: the next free number)')
    ap.add_argument("--name", help="Concept name (default: the flow's name, or the Figma file's name)")
    ap.add_argument("--prefix", help="Start of the screen file names (default: from the concept's name)")
    ap.add_argument("--device", choices=["auto", "desktop", "mobile"], default="auto",
                    help="Which frame the screens are for (default: desktop when the frames are 1440 wide)")
    ap.add_argument("--max-steps", type=int, default=25, help="Longest flow to import (default 25)")
    a = ap.parse_args()

    spec = importlib.util.spec_from_file_location("kitbuild", ROOT / "build.py")
    kit = importlib.util.module_from_spec(spec); spec.loader.exec_module(kit)
    content = kit.read_content()

    key, start, title = parse_link(a.link)
    if not start:
        sys.exit("The link has no node-id. In Figma, open the prototype and use Share prototype → Copy link.")
    flow = Flow(key, start)
    print(f"Reading the prototype from {flow.frames[flow.start].get('name')!r}…", file=sys.stderr)
    flow.explore()
    route = flow.route(a.max_steps)
    frames = [flow.start] + [h["dest"] for _, h in route]

    first = flow.frames[flow.start]
    width = round(box_of(first)[2])
    device = a.device if a.device != "auto" else "desktop" if width == 1440 else "mobile"
    dev = content["devices"][device]
    if width != dev["width"]:
        print(f"Note: the frames are {width} wide but devices.{device}.width in content.js is {dev['width']}. "
              f"Set it to {width} (and the height to match) so the boxes line up.", file=sys.stderr)
    scale = 1 if device == "desktop" else 2

    # Each step is a state: a frame, plus any overlays opened on top of it, plus a scroll depth.
    steps, names, renders = [], {}, []
    prefix = slug(a.prefix or flow.flow_name or title or first.get("name"))
    stack = []   # overlays open over the current base frame: (frame id, (x, y))
    base = flow.start
    for i, fid in enumerate(frames):
        hop = route[i][1] if i < len(route) else None
        layers = [(base, (0, 0))] + stack
        key_ = "+".join(l[0] for l in layers)
        if key_ not in names:
            names[key_] = f"{prefix}-{len(names) + 1:02d}-{slug(flow.frames[layers[-1][0]].get('name'))}"[:60].rstrip("-")
            renders.append((names[key_], layers))
        step = {"screen": {device: names[key_]}}
        head = sticky_header(flow.frames[base])
        if head != dev.get("header", 0):
            step["header"] = head
        # Hotspots of the top layer, moved to where that layer sits on the screen.
        top_id, (ox, oy) = layers[-1]
        shifted = lambda b: [b[0] + ox, b[1] + oy, b[2], b[3]]
        all_hs = flow.hotspots(top_id)
        if hop:
            if hop["wait"] is not None:
                step["go"] = {"type": "wait", "ms": int(hop["wait"]), "note": f"After {hop['wait'] / 1000:g} s"}
            else:
                step["go"] = {"type": "click", "box": {device: shifted(hop["box"])}}
            others = [shifted(h["box"]) for h in all_hs if h is not hop and h["wait"] is None and h["box"] != hop["box"]]
            if others:
                step["hovers"] = {device: others}
            # Move to the next state.
            if hop["nav"] == "OVERLAY":
                spot = overlay_spot(flow.frames[base], flow.frames[hop["dest"]], hop, shifted(hop["box"])[:2], dev["height"])
                stack.append((hop["dest"], spot))
            elif hop["nav"] == "SWAP" and stack:
                stack[-1] = (hop["dest"], stack[-1][1])
            else:
                base, stack = hop["dest"], []
        steps.append(step)

    # Export and draw the screens.
    ids = list(dict.fromkeys(fid for _, layers in renders for fid, _ in layers))
    urls = get_images(key, ids, scale)
    need_pil = any(len(layers) > 1 for _, layers in renders)
    if need_pil:
        try:
            from PIL import Image
        except ImportError:
            sys.exit("This prototype opens overlays, which need Pillow to draw: pip install pillow")
    out_dir = ROOT / "screens" / device
    out_dir.mkdir(parents=True, exist_ok=True)
    cache = {}
    for name, layers in renders:
        for fid, _ in layers:
            if fid not in cache:
                if not urls.get(fid):
                    sys.exit(f"Figma didn't return an image for {flow.frames[fid].get('name')!r}.")
                cache[fid] = fetch(urls[fid], binary=True)
        path = out_dir / f"{name}.jpg"
        if len(layers) == 1:
            path.write_bytes(cache[layers[0][0]])
        else:
            img = Image.open(io.BytesIO(cache[layers[0][0]])).convert("RGB")
            for fid, (x, y) in layers[1:]:
                fr = flow.frames[fid]
                bg = fr.get("overlayBackground") or {}
                if bg.get("type") == "SOLID_COLOR" and bg.get("color"):
                    c = bg["color"]
                    shade = Image.new("RGB", img.size, tuple(round(c[k] * 255) for k in "rgb"))
                    img = Image.blend(img, shade, c.get("a", 1))
                ov = Image.open(io.BytesIO(cache[fid])).convert("RGB")
                img.paste(ov, (x * scale, y * scale))
            img.save(path, "JPEG", quality=85)
        print(f"Saved {path.relative_to(ROOT)}", file=sys.stderr)

    # The concept.
    ids_now = [str(c.get("id")) for c in content.get("concepts", [])]
    cid = a.id or str(max([int(m.group()) for i in ids_now if (m := re.match(r"\d+", i))] or [0]) + 1)
    if cid in ids_now:
        sys.exit(f"Concept id {cid} is already used in content.js. Pick another with --id.")
    concept = {
        "id": cid,
        "name": a.name or flow.flow_name or title or "[Concept title]",
        "only": device,
        "story": "[As a …, I want …, so …]",
        "hypothesis": "[What the team believes this concept will change, and why]",
        "kpis": {"primary": "[The metric this concept should move]"},
        "steps": steps,
    }
    js = to_js(concept, 4)
    if not a.write:
        print(js)
        return
    path = ROOT / "content.js"
    src = path.read_text()
    m = re.search(r"\bconcepts\s*:\s*\[", src)
    if not m:
        sys.exit("Couldn't find the concepts list in content.js. Paste the concept in yourself (run without --write).")
    end = matching(src, m.end() - 1)
    head = src[:end].rstrip()
    sep = "," if head and head[-1] not in "[," else ""
    new = head + sep + "\n    " + js + "\n  " + src[end:]
    path.write_text(new)
    try:
        errors, _ = kit.check_content()
    except SystemExit as e:
        errors = [str(e)]
    if errors:
        path.write_text(src)
        sys.exit("The new concept didn't pass the content.js check, so content.js was left as it was:\n  " + "\n  ".join(errors))
    print(f"Added concept {cid} ({len(steps)} steps) to content.js. Fill in its story, hypothesis and KPI, "
          "then run python3 build.py.", file=sys.stderr)


def matching(src, i):
    """Index of the bracket that closes the one at src[i], skipping strings and comments."""
    depth, n = 0, len(src)
    while i < n:
        c = src[i]
        if c in "\"'`":
            j = i + 1
            while src[j] != c:
                j += 2 if src[j] == "\\" else 1
            i = j
        elif src.startswith("//", i):
            i = src.index("\n", i)
        elif src.startswith("/*", i):
            i = src.index("*/", i) + 1
        elif c in "[{":
            depth += 1
        elif c in "]}":
            depth -= 1
            if depth == 0:
                return i
        i += 1
    sys.exit("content.js looks unbalanced (a missing bracket?). Fix it, then run this again.")


def to_js(v, ind):
    """content.js style: bare keys, double quotes, short lists and boxes on one line."""
    pad = " " * ind
    if isinstance(v, dict):
        items = [(k if BARE_KEY.fullmatch(k) else json.dumps(k)) + ": " + to_js(x, ind + 2) for k, x in v.items()]
        one = "{ " + ", ".join(items) + " }"
        if len(one) <= 110 and "\n" not in one:
            return one
        return "{\n" + ",\n".join(pad + "  " + i for i in items) + "\n" + pad + "}"
    if isinstance(v, list):
        parts = [to_js(x, ind + 2) for x in v]
        one = "[" + ", ".join(parts) + "]"
        if len(one) <= 110 and "\n" not in one:
            return one
        return "[\n" + ",\n".join(pad + "  " + p for p in parts) + "\n" + pad + "]"
    return json.dumps(v, ensure_ascii=False)


if __name__ == "__main__":
    main()
