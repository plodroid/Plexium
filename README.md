# Plexium

The website for Plex Browser, Ondine and the Plexium portfolio. Live at https://plexium.rweb.site

It's plain HTML, CSS and JavaScript, so there's nothing to build. To run it:

```bash
python3 -m http.server
```

Then open http://localhost:8000

## Where things are

| Folder | What's in it |
|---|---|
| `index.html`, `home/` | The homepage and its dotted 3D |
| `browser/` | The Plex Browser page and release notes |
| `portfolio/`, `halcyon/`, `ferment/`, `forma/` | The portfolio and the three demo sites |
| `theme/` | Colours, type and rules. Read `theme/theme.md` before you design something |
| `assets/banners/` | The pictures that show up when someone shares a link |

## Licence

The code is under [GPL-3.0](LICENSE). You can use it, change it and share it. If you share your version, it has to be open under the same licence.

The licence doesn't cover the Plexium, Plex Browser and Ondine names and logos. Please don't use them to make your version look like ours.

Made by other people: [three.js](home/vendor/three/LICENSE) (MIT) and the [Mona Sans](theme/fonts/LICENSE.txt) font (OFL 1.1).
