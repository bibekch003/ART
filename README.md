# ART Studio

Turn a script into comic art: paste a scene, attach character reference images, pick a style
(Korean manhwa, Japanese manga, American comic, 2D anime, ink noir) and get panels, image prompts
and a finished comic page.

Everything runs in the browser. No build step, no server, no dependencies.

## What it does

1. **Script → panels.** Each sentence of your script becomes one panel. A first line that reads
   like art direction is lifted out as the global direction. Text in `"quotes"` becomes a speech
   bubble on the page (and is kept out of the image prompt, so the model doesn't draw the words).
2. **Character detection.** Named characters such as *Straw hat boy* or *Blond ninja boy* are
   pulled out of the script automatically. Attach a reference image to each one and every panel
   that names that character sends the image along with the prompt.
3. **Style presets.** Each preset ships a full prompt, a composition line and a page layout.
4. **Prompts.** Every panel gets a complete, ready-to-use prompt you can copy, or export the whole
   scene as a prompt pack (`.txt`) for any image model.
5. **Generate.** Optional: paste a Gemini API key (step 5) and press **Generate** on a panel to
   render the art right in the browser, reference images included.
6. **Page.** The panel grid renders as a comic page you can download as PNG — speech bubbles
   included. Panels without art show a storyboard placeholder.

## Run it locally

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8080
# then open http://localhost:8080
```

## Publish it (GitHub Pages)

Settings → Pages → Source: *Deploy from a branch* → Branch `main`, folder `/ (root)` → Save.
The site appears at `https://<user>.github.io/ART/`.
(GitHub Pages needs a public repository, or a paid plan for a private one.)

## Using the image API (optional)

1. Get a Gemini API key from Google AI Studio.
2. In step 5, paste the key, press **Load models**, pick a model from the list (image-capable
   models are listed first), then press **Generate** on a panel.
3. The key is kept only in your browser's `localStorage`, and only when *Remember the key* is
   ticked. It is sent to the API base URL shown in the field and nowhere else.

The request is a plain `generateContent` call:

```
POST {baseUrl}/models/{model}:generateContent
header  x-goog-api-key: <your key>
body    { contents: [{ role, parts: [ {text}, {inline_data: reference images…} ] }],
          generationConfig: { responseModalities: ["TEXT","IMAGE"] } }
```

Errors from the API (bad key, no image returned, quota) are shown on the panel itself.

No key? The app still works fully: script → panels → prompts → page preview → prompt pack.

## Files

```
index.html        the page
css/styles.css    styling
js/engine.js      style presets, script parsing, character detection, prompt building, page renderer
js/app.js         state, UI wiring, localStorage, image API call
```

## Privacy

Script, references, panels and key never leave the browser except for the image API call you
trigger yourself.

---

v1.0.0 · 2026-12-26
