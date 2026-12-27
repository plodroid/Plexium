# Plexium theme

Instructions for an AI (or a person) building a page in the Plexium style.
Read all of it before writing code. Working styles: https://plexium.rweb.site/theme/theme.css

## The idea in one line

Plexium, as in plexiglass: things kept inside clear acrylic in a pure black room, lit from their edges.

## Hard rules

1. The page background is `#000000`. Not dark grey, not navy, not `#0a0a0a`.
2. Text, buttons, lines and glow are white or grey. The theme has no accent colour.
3. Never put a greyscale filter on content. Photos, screenshots, logos and icons keep their full colour.
4. A project may use its own colours in its README and inside its acrylic. Nowhere else.
5. One main thing per screen. If a section has no job, delete it.
6. No blue links, no gradient text, no blurred see-through panels over content, no light mode.

## Colours

| Token | Value | Use |
|---|---|---|
| `--black` | `#000000` | Page background |
| `--white` | `#ffffff` | Headlines, main button, lit edges |
| `--soft` | `#b0b0b0` | Secondary text. Nothing darker than this for text |
| `--line` | `#ffffff2b` | Thin dividers |
| `--lit` | `0 0 14px #ffffffb3, 0 0 44px #ffffff59` | Shadow on a thin white edge |

Project colours. Set `data-project` on the section and the tokens change:

| Project | `--tint` (small headings) | `--panel` | `--edge` | `--radius` | Feel |
|---|---|---|---|---|---|
| `browser` | `#f4a582` | `#1c130f` | `#df7653` | 18px | Warm orange, rounded like a window |
| `ondine` | `#ffe07a` | `#052d4a` | `#4cc3ff` | 0 | Summer sea made of blocks, square corners |
| `portfolio` | `#ffffff` | `#0a0a0a` | `#ffffff80` | 4px | A quiet frame. The work brings the colour |

## Type

- One family: **Mona Sans**, the typeface GitHub made.
- Headlines: class `wide`. Stretch 125%, weight 650, letter-spacing -0.035em, sentence case. Never all capitals.
- Body: 17px, normal width, line-height 1.6, under 70 characters a line.
- No small label above a headline. Don't colour or italicise one word in it.

## Glow

Light travels through acrylic and comes out at the edges. So glow only ever sits on an edge.
- Right: a 2px white line with `--lit`, on the bottom edge of a button, bar or panel.
- Wrong: a blurry blob behind text, a glow round a whole card, a glowing word.
- In Three.js: bloom with threshold 1, and only edges and real light sources use colours above 1.

## Parts

**Button.** A small acrylic plate, 48px tall, 10px radius. Main is solid white. The other is see-through, and its bottom edge lights up on hover. It shrinks to 97% when pressed.

```html
<a class="btn main" href="#">Open the portfolio</a>
<a class="btn" href="#">Prices</a>
```

**Bar.** Floats in the middle at the top. The current link has the lit edge.

```html
<header class="bar"><a class="name" href="/">Plexium</a><a href="#one" aria-current="true">One</a><a href="#two">Two</a></header>
```

**README.** Laid out like a GitHub repo page: the file on the left, the facts on the right.

```html
<section data-project="browser">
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

- Every object lives inside a clear acrylic box or sheet with twelve lit edges. The bottom edges are brightest, like an LED sign.
- What's inside is about the subject and in full colour: a browser window, a tank of block sea, a stack of site covers.
- Three.js on one fixed canvas behind the page. Each object is drawn where an HTML element sits, so CSS controls the layout.
- On scroll a piece starts edge-on, as one thin line of light, then turns to face you.
- In a row, the piece you point at lights up and the others dim.
- The page must still read well with no 3D at all.

## Motion

- Easing: `cubic-bezier(.2, .8, .2, 1)`. Presses under 100ms, hovers 200 to 400ms.
- Animate `transform` and `opacity` only.
- The README slides up over the 3D as you scroll. Don't also fade in every block of text.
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
- [ ] Images are in colour
- [ ] Each section has one job and one main button
- [ ] Works with a keyboard, with reduced motion, and at 360px wide
- [ ] No sentence could be pasted onto another company's site
