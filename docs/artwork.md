# Nudge artwork

```sh
npm run artwork    # icons, logo.webp and the social card
npm run startup    # iOS launch images, from logo.webp
```

`npm run artwork` starts its own dev server and needs Playwright's headless Chromium or Chrome (set `CHROME_BIN` to point elsewhere). `npm run startup` needs Python with Pillow.

- **Logo** (`brand/logo.svg`, `public/assets/ui/logo.webp`): the word on a shelf, with the cat's paw reaching out from behind the "d" to tip the "e" off the end. The lettering is Fraunces at its fattest and softest (`opsz` 144, `wght` 900, `SOFT` 100, `WONK` 1), as outlines. The paw takes the place of the ear of the "g".
- **Icons** (`public/assets/ui/`): the same paw and a mug, from `brand/icon.svg`. They are square and full-bleed, because iOS and Android cut their own corners.
- **Social card** (`public/assets/img/og-image.jpg`): the logo over the running game, with the cat tapping a mug off the east counter. The script decides when time passes and fixes chance, so it comes out the same every time. Run it again whenever the cat or the kitchen changes. The cat, the mug and the camera are placed in part 3 of `scripts/artwork.mjs`. If you move them, keep the cat's face and the mug clear of the lettering, and check the alt text in `index.html` still fits.
- **iOS launch images** (`public/assets/startup/`): the logo on the page colour. They aren't committed; the workflow makes them before each build. The matching `<link>` tags are in `index.html`, so add new devices to both.

The logo is `min(70vw, 400px, 80vh)` wide and dead centre in the launch images, `#splash` and the title, so launching runs straight into the game. That width is in `index.html` (twice, because the loading bar hangs below the logo), `src/style.css` and `scripts/startup-images.py`. If the logo's 8:3 shape changes, change the `width` and `height` in `index.html`, the size in `scripts/artwork.mjs`, and the bar's `0.1875`, which is half the logo's height as a part of its width.

## Colours

| | |
| --- | --- |
| Cream (page, launch and theme colour) | `#f0d9b8` |
| Ink (lettering, outlines) | `#3b2a22` |
| Mustard (icon) | `#d9a21b` |
| Olive (icon mug) | `#626530` |
| Wood (shelf, loading bar) | `#a2601f` |
| Fur, stripes, socks | `#a98f76`, `#54423a`, `#fffaf0` |
