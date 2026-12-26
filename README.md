# OpenBengal museum

A walk-through 3D museum of the history of Bengal and Bangladesh, from Mughal Bengal to today.

- `site/` is the whole website. It has no build step and loads nothing from other hosts.
- `wrangler.jsonc` tells Cloudflare to serve `site/` as static files.

Every push to `main` goes live once the repository is connected to Cloudflare.

## Credits

- Photographs: each one is credited, with its licence, in the site's photograph credits.
- 3D library: three.js r159, MIT licence.
- Typefaces: Tiro Bangla and Anek Bangla, SIL Open Font License 1.1 (`site/fonts/OFL.txt`).
- Map outlines: Natural Earth.
