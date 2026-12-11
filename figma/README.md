# Zambezi Exchange — Figma design builder

This folder holds a small Figma development plugin. It builds the editable design
in the blank file `QBU396povJGMsKFLsybpcf`.

The connected Figma access can read files and render images, but it cannot create
pages or frames. This plugin does that work inside Figma.

## Run it (one time)

1. Open the blank file in the Figma desktop app: https://www.figma.com/design/QBU396povJGMsKFLsybpcf/Untitled
2. Go to **Plugins → Development → Import plugin from manifest…**
3. Pick `figma/manifest.json` in this repo.
4. Run **Plugins → Development → Zambezi Exchange — Design Builder**.
5. Wait about two seconds. The plugin adds pages and closes itself.

Run it again on the same file? It adds a second copy of the pages. Use it once, or
rename the old pages first.

## What it creates

| Page | Contents |
| --- | --- |
| Cover | Title, strapline, page legend |
| Foundations | 15 colour styles, 15 text styles, type specimen, buttons, chips |
| Screens | 7 mobile frames at 390 × 844 |
| Components | Header, card, buttons, input, chips, notification |

Screens: sign in, dashboard (seller), live drops, request seats, my requests,
commission statement, updates.

## Editable parts

- Paint styles under `Zambezi/…` (navy, emerald, silver, white).
- Text styles under `Zambezi/…` (Display, H1–H3, Body, Small, Caps and more),
  using Inter.
- Every frame uses Auto Layout. Text is live text, not outlines.
- Layer names match the parts they show, so the layers panel reads like the UI.

## Not done yet

- Styles are used directly on layers; they are not bound to Figma **variables**.
- Buttons and chips are frames, not components with default/pressed/disabled
  variants.
- Icons: the screens use text arrows only. No icon set is added.

These are the next pass. Tell me to do them and I will extend the plugin.
