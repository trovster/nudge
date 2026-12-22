# Nudge artwork

```sh
npm run artwork    # icons, logo.webp and the social card
npm run startup    # iOS launch images, from logo.webp
```

`npm run artwork` starts its own dev server and needs Playwright's headless Chromium or Chrome (set `CHROME_BIN` to point elsewhere). `npm run startup` needs Python with Pillow.

- **Logo** (`brand/logo.svg`, `public/assets/ui/logo.webp`): the word on a shelf, with the "g" as a cat: its tail hangs over the edge, ringed like a tabby's and dark at the tip. The lettering is Fraunces at its fattest and softest (`opsz` 144, `wght` 900, `SOFT` 100, `WONK` 1), as outlines. The "g" is the font's "q" with the tail in place of its foot.
- **Icons** (`public/assets/ui/`): that same "g", from `brand/icon.svg`. They are square and full-bleed, because iOS and Android cut their own corners. If you change the "g", change it in both files.
- **Social card** (`public/assets/img/og-image.jpg`): the logo beside the game's own cat, sitting three quarters on and looking at the camera, on the page colour. The house is hidden, and the shadow on the floor is painted in. The script decides when time passes and fixes chance, so it comes out the same every time. Run it again whenever the cat changes. The cat, the camera and the light are set in part 3 of `scripts/artwork.mjs`. If you change the pose, check the alt text in `index.html` still fits.
- **iOS launch images** (`public/assets/startup/`): the logo on the page colour. They aren't committed; the workflow makes them before each build. The matching `<link>` tags are in `index.html`, so add new devices to both.

The logo is `min(70vw, 400px, 80vh)` wide and dead centre in the launch images, `#splash` and the title, so launching runs straight into the game. That width is in `index.html` (twice, because the loading bar hangs below the logo), `src/style.css` and `scripts/startup-images.py`. If the logo's 8:3 shape changes, change the `width` and `height` in `index.html`, the size in `scripts/artwork.mjs`, and the bar's `0.1875`, which is half the logo's height as a part of its width.

## Colours

| | |
| --- | --- |
| Cream (page, launch and theme colour) | `#f0d9b8` |
| Ink (lettering, stripes) | `#3b2a22` |
| Mustard (icon) | `#d9a21b` |
| Wood (shelf, loading bar) | `#a2601f` |
| Fur (tail) | `#d0b595` |
