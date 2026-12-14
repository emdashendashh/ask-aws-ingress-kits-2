#!/usr/bin/env python3
"""Capture a screen for the prototype from a live URL or a Figma frame.

    python3 tools/capture.py <url or figma link> --name landing [--device desktop|mobile|both]

Live URL: takes full-page screenshots at 1440 (desktop) and the mobile width set in
content.js (devices.mobile.width, 390 by default), at 2x for mobile.
Needs Playwright, once:  pip install playwright  &&  python3 -m playwright install chromium
--device defaults to both.

Figma frame link: exports that frame as JPG through the Figma API, at 1x for desktop and 2x
for mobile. Give one link per device; --device defaults to desktop.
Needs a personal access token in the FIGMA_TOKEN environment variable
(Figma → Settings → Security → Personal access tokens, "File content: read").

Writes screens/<device>/<name>.jpg, replacing any file with that name.
"""
import argparse, json, os, pathlib, re, sys, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
DESKTOP_W, DESKTOP_H = 1440, 900


def mobile_size():
    """Read devices.mobile from content.js so captures match the frame the prototype uses."""
    text = (ROOT / "content.js").read_text()
    m = re.search(r"mobile:\s*\{\s*width:\s*(\d+),\s*height:\s*(\d+)", text)
    return (int(m.group(1)), int(m.group(2))) if m else (390, 844)


def out_path(device, name):
    d = ROOT / "screens" / device
    d.mkdir(parents=True, exist_ok=True)
    return d / f"{name}.jpg"


def parse_figma(link):
    u = urllib.parse.urlparse(link)
    if "figma.com" not in u.netloc:
        return None
    parts = [p for p in u.path.split("/") if p]
    if len(parts) < 2 or parts[0] not in ("design", "file", "proto"):
        sys.exit("That Figma link isn't a design file link. Copy the frame's link from Figma (right-click the frame → Copy link to selection).")
    key = parts[3] if len(parts) > 3 and parts[2] == "branch" else parts[1]
    node = urllib.parse.parse_qs(u.query).get("node-id", [None])[0]
    if not node:
        sys.exit("The Figma link has no node-id. Select the frame in Figma and use Copy link to selection.")
    return key, node.replace("-", ":")


def figma_get(url, token):
    req = urllib.request.Request(url, headers={"X-Figma-Token": token})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            sys.exit("Figma refused the token. Check FIGMA_TOKEN and that it can read this file.")
        if e.code == 404:
            sys.exit("Figma couldn't find that file or frame. Check the link and that your account can open it.")
        sys.exit(f"Figma API error {e.code}: {e.read()[:200].decode(errors='replace')}")


def capture_figma(link, name, device):
    token = os.environ.get("FIGMA_TOKEN")
    if not token:
        sys.exit("Set FIGMA_TOKEN in your shell first, e.g.  export FIGMA_TOKEN=...  (don't save it in any file here).\n"
                 "Or export the frame from Figma yourself as JPG: 1x for desktop, 2x for mobile.")
    key, node = parse_figma(link)
    scale = 1 if device == "desktop" else 2
    q = urllib.parse.urlencode({"ids": node, "format": "jpg", "scale": scale})
    data = json.loads(figma_get(f"https://api.figma.com/v1/images/{key}?{q}", token))
    img_url = (data.get("images") or {}).get(node)
    if not img_url:
        sys.exit(f"Figma didn't return an image for node {node}. {data.get('err') or ''}".strip())
    out = out_path(device, name)
    out.write_bytes(urllib.request.urlopen(img_url, timeout=120).read())
    print(f"Saved {out.relative_to(ROOT)} from Figma ({scale}x)")


def capture_url(url, name, devices):
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        sys.exit("Live URLs need Playwright. Install it once:\n"
                 "  pip install playwright\n  python3 -m playwright install chromium\n"
                 "Or take full-page screenshots yourself at 1440 wide (desktop) and the mobile width at 2x.")
    mw, mh = mobile_size()
    sizes = {"desktop": (DESKTOP_W, DESKTOP_H, 1), "mobile": (mw, mh, 2)}
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for device in devices:
            w, h, dpr = sizes[device]
            ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=dpr,
                                      is_mobile=device == "mobile", has_touch=device == "mobile")
            page = ctx.new_page()
            page.goto(url, wait_until="load", timeout=60000)
            # Scroll through once so lazy-loaded images render, then return to the top.
            page.evaluate("""async () => {
                for (let y = 0; y < document.body.scrollHeight; y += innerHeight) { scrollTo(0, y); await new Promise(r => setTimeout(r, 150)); }
                scrollTo(0, 0); await new Promise(r => setTimeout(r, 400));
            }""")
            out = out_path(device, name)
            page.screenshot(path=str(out), full_page=True, type="jpeg", quality=80)
            print(f"Saved {out.relative_to(ROOT)} ({w} wide, {dpr}x)")
            ctx.close()
        browser.close()
    print("Check the images for cookie banners or pop-ups; crop or recapture if needed.")


def main():
    ap = argparse.ArgumentParser(description="Capture a prototype screen from a URL or a Figma frame.")
    ap.add_argument("source", help="A live URL, or a Figma frame link")
    ap.add_argument("--name", required=True, help="Screen name used in content.js, e.g. landing")
    ap.add_argument("--device", choices=["desktop", "mobile", "both"], help="Which screen size to save")
    a = ap.parse_args()
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", a.name):
        sys.exit("Use lowercase letters, numbers and hyphens for --name, e.g. landing or panel-open.")
    if parse_figma(a.source):
        if a.device == "both":
            sys.exit("A Figma link is one frame. Run once per device with --device desktop and --device mobile.")
        capture_figma(a.source, a.name, a.device or "desktop")
    elif a.source.startswith(("http://", "https://")):
        capture_url(a.source, a.name, ["desktop", "mobile"] if a.device in (None, "both") else [a.device])
    else:
        sys.exit("Give a full URL starting with https://, or a Figma frame link.")


if __name__ == "__main__":
    main()
