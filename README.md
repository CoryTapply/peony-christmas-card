# Peony Christmas card

A one-page, scroll-driven Christmas card. Plain HTML, JavaScript and SVG: no build step, no dependencies.

- `docs/` is the whole website, and the only folder GitHub Pages should serve.
- `docs/index.html` holds the page and the message.
- `docs/peony-engine.js` draws the peonies, snow and animation (WebGL).
- `docs/cover.svg` is the card's cover art. `docs/preview.png` is the picture chat apps show for the link.

The typefaces (Cormorant Upright and Source Sans 3) load from Google Fonts.

To look at it locally: `python3 -m http.server 8000 -d docs`, then open http://localhost:8000
