# Plexium theme

Instructions for an AI (or a person) building a page in the Plexium style.
Read all of it before writing code. Working styles: https://plexium.rweb.site/theme/theme.css

## The idea in one line

Things float loose in a pure black room with a white light behind them. Nothing is kept in a box.

## Hard rules

1. The page background is `#000000`. Not dark grey, not navy, not `#0a0a0a`.
2. No boxes. No cards, panels, frames, glass cases or outlined containers. Group things with space and one line.
3. Text, buttons, lines and glow are white or grey. The theme has no accent colour.
4. Never put a greyscale filter on content. Photos, screenshots, logos and icons keep their full colour.
5. A project may use its own colour in its small headings and its 3D. Nowhere else, except Ondine, whose README sits underwater.
6. One main thing per screen. If a section has no job, delete it.
7. No blue links, no gradient text, no light mode.

## Colours

| Token | Value | Use |
|---|---|---|
| `--black` | `#000000` | Page background |
| `--white` | `#ffffff` | Headlines, main button, light |
| `--soft` | `#b0b0b0` | Secondary text. Nothing darker than this for text |
| `--lit` | `0 0 14px #ffffffb3, 0 0 44px #ffffff59` | Shadow that makes a white line or the main button glow |

Set `data-project` on a section and `--tint` changes. It colours small headings, bullets and the README line.

| Project | `--tint` | Feel |
|---|---|---|
| `browser` | `#f4a582` | Warm orange |
| `ondine` | `#ffe07a` | Summer sun over a sea made of blocks |
| `portfolio` | `#ffffff` | Plain. The work brings the colour |

## Type

- One family: **Mona Sans**, the typeface GitHub made.
- Headlines: class `wide`. Stretch 125%, weight 650, letter-spacing -0.035em, sentence case. Never all capitals.
- Body: 17px, normal width, line-height 1.6, under 70 characters a line.
- No small label above a headline. Don't colour or italicise one word in it.

## Glow

There is one light and it is behind things. You see it as a thin bright outline that fades out into the black.
- Right: a white outline round a 3D object, a lit line under a link, the main button glowing on hover.
- Wrong: a blurry blob behind text, a glowing rectangle, coloured glow, glowing words.
- In Three.js: a slightly bigger back-face copy of the mesh in a white above 1, with bloom at threshold 1.

## Parts

**Button.** One solid white pill per section. Every other action is a word with a line under it that lights up on hover. Both are 48px tall and shrink to 97% when pressed.

```html
<a class="btn main" href="#">Open the portfolio</a>
<a class="btn" href="#">Prices</a>
```

**Bar.** Just words at the top, name on the left. The current one has a lit line.

```html
<header class="bar"><a class="name" href="/">Plexium</a><a href="#one" aria-current="true">One</a><a href="#two">Two</a></header>
```

**README.** Laid out like a GitHub repo page, straight on the page with no card. The file on the left, the facts on the right.

```html
<section class="project" data-project="browser">
  <article class="readme">
    <header>README.md</header>
    <div class="cols">
      <div class="text">
        <p class="lead">What it is, in one or two plain sentences.</p>
        <h3>What it does</h3>
        <ul class="dots"><li>A real thing it does</li></ul>
        <div class="row"><a class="btn main" href="#">See the browser</a></div>
      </div>
      <aside class="about"><h3>About</h3><dl><dt>Price</dt><dd>Free</dd></dl></aside>
    </div>
  </article>
</section>
```

**Cursor.** Load `cursor.js` as a module. Mouse only.

## 3D

- Objects float free, drift a little and are big. Let them run off the screen instead of shrinking them to fit.
- Show the real subject in full colour: the browser window, a sea of blocks, the products from the demo sites.
- Three.js on one fixed canvas behind the page. Each object is drawn where an HTML element sits, so CSS controls the layout.
- Scrolling does something to the object: pieces click together, things tumble in, the sun rises.
- You can touch it. Drag to spin, tap the sea to splash.
- In a row, the one you point at lights up and the others go dim.
- The page must still read well with no 3D at all.

## Motion

- Easing: `cubic-bezier(.2, .8, .2, 1)`. Presses under 100ms, hovers 200 to 400ms.
- Animate `transform` and `opacity` only.
- The movement belongs to the 3D. Don't also fade in every block of text.
- With `prefers-reduced-motion`, show the finished state and stop moving.

## Phones

- One column. In a list, the 3D piece sits left of its name.
- Tap targets are at least 44px.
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
- [ ] Nothing sits in a card, frame or box
- [ ] Images are in colour
- [ ] Each section has one job and one main button
- [ ] Works with a keyboard, with reduced motion, and at 360px wide
- [ ] No sentence could be pasted onto another company's site
