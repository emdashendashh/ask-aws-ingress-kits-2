# embeds/

Put a working, coded prototype here when a step should run it live instead of showing a screen image.

1. Build the prototype as static files with an `index.html` and **relative** asset paths. For example, Vite needs `base: "./"`, and Next.js needs `output: "export"`.
2. Copy the build output to `embeds/<name>/`, so you have `embeds/<name>/index.html`.
3. In `content.js`, give the step an `embed` instead of (or as well as) a `screen`:
   ```js
   { embed: { desktop: "embeds/<name>/index.html", mobile: "embeds/<name>/index.html" }, bar: false }
   ```
   A hosted prototype works too: `embed: { desktop: "https://…" }`, as long as its server allows it to be shown in a frame.

The prototype is drawn at 1440 wide on desktop and at the mobile width (390 or 480) on mobile, then scaled to fit the device frame. It handles its own clicks and scrolling. Set `bar: false` if it has its own Ask AWS input. Embeds run in the site version (`python3 -m http.server`, the `-site.zip`, Protozoa), not in the single standalone HTML file.
