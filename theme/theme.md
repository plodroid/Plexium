# Plexium theme

Instructions for an AI (or a person) building a page in the Plexium style.
Read all of it before writing code. Working styles: https://plexium.rweb.site/theme/theme.css

## The idea in one line

Black, white, and dots where they meet.

## Hard rules

1. Two colours: `#000000` and `#ffffff`. No accent colour, no tinted black, no off-white.
2. When you need something in between, use dots, not grey. The one exception is `#7d7d7d` for the names you are not pointing at.
3. No glow, no shadows, no gradients, no blur, no rounded corners.
4. Pictures are black and white, and turn to full colour when you point at them.
5. Sections flip: black, white, black, white. Each one has its own layout.
6. One main thing per screen. If a section has no job, delete it.

## Colours

| Token | Normal section | Inside `.flip` | Use |
|---|---|---|---|
| `--page` | `#000000` | `#ffffff` | Background |
| `--ink` | `#ffffff` | `#000000` | Text, lines, buttons |

Always use the tokens, so a part works in both kinds of section.

## Dots

- `dots.png` is an 8x8 ordered dither pattern that goes from empty to full. Shown at 3 times its size with `image-rendering: pixelated`.
- `.flip` already has it above and below. Leave the 144px margin so there is room for it.
- Keep dots away from body text.

## Type

- One family: **Mona Sans**, normal width.
- `.big` for names: weight 560, letter-spacing -0.065em, line-height 0.9. Sentence case, never all capitals.
- `.mid` for the one sentence that matters: weight 500, letter-spacing -0.04em.
- Body is 17px, line-height 1.55, under 60 characters a line.
- No small label above a headline. Don't italicise one word in it.
- Type may sit on top of the 3D with `mix-blend-mode: difference`, so it flips where they cross.

## Parts

**Section.**

```html
<section>Black</section>
<section class="flip">White, with dotted edges</section>
```

**Buttons.** Square, 50px tall. They swap black and white on hover and shrink to 97% when pressed.

```html
<div class="row"><a class="btn main" href="#">Open the portfolio</a><a class="btn" href="#">Prices</a></div>
```

**Bar.** Always solid black. The current link has a thick white line under it.

```html
<header class="bar"><a class="name" href="/">Plexium</a><a href="#one" aria-current="true">One</a><a href="#two">Two</a></header>
```

**README.** Like a GitHub repo page. Text first, facts next to it.

```html
<p class="file">README.md</p>
<div class="text">
  <p class="mid">What it is, in one or two plain sentences.</p>
  <h3>What it does</h3>
  <ul class="list"><li>A real thing it does</li></ul>
</div>
<aside class="facts"><h3>About</h3><dl><div><dt>Price</dt><dd>Free</dd></div></dl></aside>
```

**Cursor.** Load `cursor.js` as a module. Mouse only.

## 3D

- Draw it in black dots and white dots only. In Three.js, compare the brightness of each pixel with an 8x8 Bayer pattern at the end of the fragment shader, and draw the canvas small so one dot is about 2.4 pixels wide. `home/home.js` shows how.
- To swap objects, let one break up into dots while the next one fills in.
- Show the real subject: the Plex logo, an island and its sea, a pair of headphones.
- The page must still work with no 3D at all.

## Motion

- Easing: `cubic-bezier(.2, .8, .2, 1)`. Presses are instant, hovers take 150 to 350ms.
- Pictures open sideways as they scroll in. Text never fades in.
- With `prefers-reduced-motion`, show the finished state and stop moving.

## Phones

- One column. Tap targets are at least 44px. No sideways scrolling at 360px wide.

## Words

Write like you're telling a friend what it is.
- Good: "Our Minecraft client. It isn't finished."
- Bad: "Experience the next generation of play."
- Say what is missing or broken if people will run into it.
- Never make up features, numbers or reviews.
- Buttons say what happens: "See the browser", not "Explore".

## Check before you finish

- [ ] Only `#000000` and `#ffffff`, with dots in between
- [ ] No glow, shadow, gradient, blur or rounded corner
- [ ] No two sections share a layout
- [ ] Works with a keyboard, with reduced motion, and at 360px wide
- [ ] No sentence could be pasted onto another company's site
