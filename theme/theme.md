# Plexium theme

Instructions for an AI (or a person) building a page in the Plexium style.
Read all of it before writing code. Working styles: https://plexium.rweb.site/theme/theme.css

## The idea in one line

A pure black room, white light, one big 3D object per section, and colour only where the content brings it.

## Hard rules

1. The page background is `#000000`. Not dark grey, not navy, not `#0a0a0a`.
2. Text, buttons, lines and glow are white or grey. The theme has no accent colour.
3. Never put a greyscale filter on content. Photos, screenshots, logos and icons keep their full colour.
4. A section about one project may use that project's colours inside its README panel and its 3D object. Nowhere else.
5. One main thing per screen. If a section has no job, delete it.
6. No blue links, no gradient text, no frosted glass, no light mode.

## Colours

| Token | Value | Use |
|---|---|---|
| `--black` | `#000000` | Page background |
| `--white` | `#ffffff` | Headlines, main button, light |
| `--soft` | `#b4b4b4` | Secondary text. Nothing darker than this for text |
| `--line` | `#ffffff2e` | Thin dividers |
| `--glow` | `0 0 18px 2px #ffffffa6` | Shadow on a thin white line |

Project colours. Set `data-project` on the section and the tokens change:

| Project | `--tint` (heading) | `--panel` | `--edge` | Feel |
|---|---|---|---|---|
| `browser` | `#f0a17d` | `#1b130f` | `#df765366` | Warm orange, rounded like a window |
| `ondine` | `#ffd95a` | `#04304f` | `#35b6ff` | Summer sea made of blocks. Square corners, stepped borders |
| `portfolio` | `#ffffff` | `#000000` | `#ffffff59` | A gallery wall. The work brings the colour |

## Type

- Headlines: **Anybody**, weight 900, `font-stretch: 60%`, uppercase, line-height 0.88. Class `display`.
- Everything else: **Onest**, 17px, line-height 1.55. Bold is 700.
- Lines of text stay under 70 characters.
- One size of headline per page level. No small label above a headline.

## Glow

Glow comes from a thing that gives off light: a thin line, an edge, a lamp, a sun.
- Right: a 2 to 3px white line with `--glow`.
- Wrong: a blurry coloured blob behind text, a glow on every card.
- In Three.js: bloom with threshold 1, and only light sources use colours above 1.

## Parts

**Button.** A square block, 52px tall. Main is white with black text, the other is black with a 2px outline. On hover a line of light runs under it. On press it drops 4px.

```html
<a class="btn main" href="#">Open the portfolio</a>
<a class="btn" href="#">Prices</a>
```

**Top bar.** Name on the left, up to four links on the right. The current one gets a white line. It fades into black, no box around it.

```html
<header class="top"><a class="name" href="/">Plexium</a><a href="#one" aria-current="true">One</a><a href="#two">Two</a></header>
```

**README panel.** Says what a project is, like the README on a GitHub repo. What it is, what it does, what to know, then the buttons.

```html
<section data-project="browser">
  <article class="readme">
    <header>README.md</header>
    <div>
      <h2 class="display">Plex Browser</h2>
      <p>What it is, in one or two plain sentences.</p>
      <ul><li>A real thing it does</li></ul>
      <div class="row"><a class="btn main" href="#">See the browser</a></div>
    </div>
  </article>
</section>
```

**Cursor.** Load `cursor.js` as a module. Mouse only.

## 3D

- One object per section, about the subject: the browser window, a block sea, a wheel of site covers.
- Three.js on one fixed canvas behind the page. The object is drawn where an empty HTML element sits, so CSS controls the layout.
- Scrolling moves the object through one clear action: it comes together, rises, or turns.
- The pointer tilts it a little. One object may react to a click.
- The page must still read well with no 3D at all.

## Motion

- Easing: `cubic-bezier(.16, 1, .3, 1)`. Presses under 100ms, hovers 200 to 450ms.
- Animate `transform` and `opacity` only.
- Do not fade in every block of text on scroll. The 3D is the show.
- With `prefers-reduced-motion`, show the finished state and stop moving.

## Phones

- One column: object first, README under it.
- Nothing is pinned. Tap targets are at least 44px.
- No sideways scrolling at 360px wide.

## Words

Write like you're telling a friend what it is.
- Good: "Our Minecraft client. It isn't finished."
- Bad: "Experience the next generation of play."
- Say what is missing or broken if people will run into it.
- Never make up features, numbers or reviews.
- Buttons say what happens: "See the browser", not "Explore".

## Check before you finish

- [ ] Background is exactly `#000000`
- [ ] Images are in colour
- [ ] Each section has one job and one main button
- [ ] Works with a keyboard, with reduced motion, and at 360px wide
- [ ] No sentence could be pasted onto another company's site
