---
title: Colours, from hex to oklch
description: What each colour notation computes to, why oklch is not just another syntax, how currentColor works and what color-mix resolves to. All measured.
kind: lesson
track: css
block: B · Boxes, units and values
order: 11
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Hex, rgb and hsl all describe the same old sRGB space and compute to rgb. The newer notations such as oklch describe a wider space and are kept as written, because converting them to rgb would lose colours that sRGB cannot represent.
faq:
  - question: Is oklch worth using over hsl?
    answer: Yes, for one concrete reason: equal lightness numbers look equally light. In hsl, yellow at 50% lightness is far brighter than blue at 50%, which makes a consistent palette impossible.
  - question: What does currentColor do?
    answer: It resolves to the element's own computed color, so a border or an SVG fill follows the text colour without repeating the value.
  - question: Do I need a fallback for oklch?
    answer: Not for browser support any more; every current browser handles it. A fallback declaration is still a courtesy for very old devices and costs one line.
  - question: Why does my transparent colour look grey over a gradient?
    answer: Because transparent is rgba(0,0,0,0) - transparent black. In a gradient from a colour to transparent, the midpoint blends toward black. Fade to the same colour with zero alpha instead.
---

Four notations and one colour space.

```html index.html
<style>
  .hex { color: #0a7d55; }
  .rgb { color: rgb(10, 125, 85); }
  .hsl { color: hsl(161, 85%, 26%); }
  .named { color: rebeccapurple; }
  .alpha { color: rgb(0 128 255 / 40%); }
</style>
<p class="hex" data-label="#0a7d55" data-measure="color"></p>
<p class="rgb" data-label="rgb(10, 125, 85)" data-measure="color"></p>
<p class="hsl" data-label="hsl(161, 85%, 26%)" data-measure="color"></p>
<p class="named" data-label="rebeccapurple" data-measure="color"></p>
<p class="alpha" data-label="rgb(0 128 255 / 40%)" data-measure="color"></p>
```

```output
element              | property | value
---------------------+----------+-----------------------
#0a7d55              | color    | rgb(10, 125, 85)
rgb(10, 125, 85)     | color    | rgb(10, 125, 85)
hsl(161, 85%, 26%)   | color    | rgb(10, 123, 87)
rebeccapurple        | color    | rgb(102, 51, 153)
rgb(0 128 255 / 40%) | color    | rgba(0, 128, 255, 0.4)
```

Hex, `rgb()`, `hsl()` and a named colour all compute to `rgb(...)`, because
they are four spellings of the same sRGB space. An alpha below 1 is the only
thing that changes the output format, to `rgba()`.

The `hsl` row is worth a second look: it came back as `rgb(10, 123, 87)`, not
the `rgb(10, 125, 85)` above it, although it was written as that same
colour's hsl equivalent. Converting hsl into 8-bit channels rounds, and the
round trip does not always land where it started. When two values have to
match exactly, write them in the same notation.

Note the modern space-separated syntax with a slash before the alpha. It works
everywhere now, and `rgb(0 128 255 / 40%)` says the same thing as the old
`rgba(0, 128, 255, 0.4)` with fewer commas to lose.

## The newer spaces are kept, not converted

```html index.html
<style>
  .oklch { color: oklch(0.7 0.15 150); }
  .mixed { color: color-mix(in srgb, rgb(255, 0, 0) 50%, rgb(0, 0, 255)); }
  .mixed-oklch { color: color-mix(in oklch, rgb(255, 0, 0) 50%, rgb(0, 0, 255)); }
  .red-oklch { color: color-mix(in oklch, rgb(255, 0, 0) 100%, rgb(0, 0, 255)); }
  .blue-oklch { color: color-mix(in oklch, rgb(255, 0, 0) 0%, rgb(0, 0, 255)); }
</style>
<p class="oklch" data-label="oklch(0.7 0.15 150)" data-measure="color"></p>
<p class="red-oklch" data-label="red, written in oklch" data-measure="color"></p>
<p class="blue-oklch" data-label="blue, written in oklch" data-measure="color"></p>
<p class="mixed-oklch" data-label="the 50/50 mix, in oklch" data-measure="color"></p>
<p class="mixed" data-label="the same mix, in srgb" data-measure="color"></p>
```

```output
element                 | property | value
------------------------+----------+---------------------------------
oklch(0.7 0.15 150)     | color    | oklch(0.7 0.15 150)
red, written in oklch   | color    | oklch(0.627966 0.257704 29.2346)
blue, written in oklch  | color    | oklch(0.451981 0.31321 264.051)
the 50/50 mix, in oklch | color    | oklch(0.539974 0.285457 326.643)
the same mix, in srgb   | color    | color(srgb 0.5 0 0.5)
```

The `oklch` value comes back as `oklch`, not as `rgb`. That is not a
formatting choice — converting it would **lose information**, because oklch
can describe colours no sRGB triple can express, and a modern display can show
them.

The middle rows make the lightness claim checkable rather than rhetorical.
Mixing 100% red gives red expressed in oklch, and 0% gives blue the same way,
so both endpoints are in the table to compare against the 50/50 mix. Read the
first number of each: the mix sits between the two, which is what a
perceptually uniform space buys you.

The last row is the same mix carried out `in srgb`, which averages the raw
channel numbers instead and gives the dark muddy purple everybody recognises.
Same two colours, same 50%, different space, genuinely different answer.

## currentColor follows the text

```html index.html
<style>
  .card {
    color: rgb(10, 90, 160);
    border: 3px solid currentColor;
  }
  .card .mark { background-color: currentColor; }
  .card .warn { color: rgb(180, 40, 20); border: 2px solid currentColor; }
</style>
<div class="card" data-label="card" data-measure="color,border-top-color">
  <span class="mark" data-label="its mark" data-measure="background-color"></span>
  <span class="warn" data-label="nested, own colour" data-measure="color,border-top-color"></span>
</div>
```

```output
element            | property         | value
-------------------+------------------+-----------------
card               | color            | rgb(10, 90, 160)
card               | border-top-color | rgb(10, 90, 160)
its mark           | background-color | rgb(10, 90, 160)
nested, own colour | color            | rgb(180, 40, 20)
nested, own colour | border-top-color | rgb(180, 40, 20)
```

`currentColor` is the element's own computed `color`, resolved per element.
The card's border follows its text; the nested element sets a different
`color` and its border follows *that*, with no extra rule. One declaration
covers every variant a component will ever have, which is why it is the right
default for borders, icons and SVG fills.

## transparent is transparent black

```html index.html
<style>
  .t { color: transparent; }
  .fade { background-image: linear-gradient(to right, rgb(0, 100, 200), transparent); }
  .better { background-image: linear-gradient(to right, rgb(0, 100, 200), rgb(0 100 200 / 0)); }
</style>
<p class="t" data-label="color: transparent" data-measure="color"></p>
<p class="fade" data-label="gradient to transparent" data-measure="background-image"></p>
<p class="better" data-label="gradient to zero-alpha blue" data-measure="background-image"></p>
```

```output
element                     | property         | value
----------------------------+------------------+------------------------------------------------------------------
color: transparent          | color            | rgba(0, 0, 0, 0)
gradient to transparent     | background-image | linear-gradient(to right, rgb(0, 100, 200), rgba(0, 0, 0, 0))
gradient to zero-alpha blue | background-image | linear-gradient(to right, rgb(0, 100, 200), rgba(0, 100, 200, 0))
```

`transparent` computes to `rgba(0, 0, 0, 0)` — transparent **black**. In a
gradient the browser interpolates both the colour and the alpha, so a fade
from blue to `transparent` passes through semi-transparent dark grey on its
way, which looks like dirt over a light background. Fading to the same colour
with zero alpha gives a clean fade, and the measurement shows the two
gradients are genuinely different declarations rather than the same thing
written twice.

## Why it works

`hsl()` was introduced because `rgb()` is impossible to reason about: nobody
can say what happens to `rgb(10, 125, 85)` when it should be 10% lighter.
Hue, saturation and lightness are the right *axes*. The trouble is that its
lightness is a simple arithmetic function of the channels, not a model of
human vision — so `hsl(60, 100%, 50%)` (yellow) and `hsl(240, 100%, 50%)`
(blue) claim the same lightness and are wildly different to look at. Any
palette built by holding `hsl` lightness constant comes out uneven, and every
designer who has tried it knows the feeling without necessarily knowing the
cause.

`oklch` fixes exactly that. It is built on the Oklab model of perceptual
uniformity, so its lightness axis corresponds to perceived lightness: two
colours with `L = 0.7` look equally light whatever their hue. That makes a
consistent palette a matter of arithmetic rather than of eye-balling, and it
makes a hover state reliably "the same colour, 10% darker".

It also describes a **wider gamut** than sRGB. That is why the computed value
is preserved rather than converted: an `oklch` colour may be outside sRGB
entirely, and flattening it to `rgb` would clip it on a display perfectly
capable of showing it. The cost is that comparing colours in a script now
means comparing different notations, which is a real but small price.

`currentColor` is the oldest idea here and still the most underused. It is a
keyword that resolves to the element's computed `color`, which means a
component can be recoloured by setting one property, and everything that
referenced `currentColor` follows. Before custom properties it was the only
way to do that, and it is still less code.

## Common mistakes

**Building a palette on `hsl` lightness.** Equal numbers are not equally
light. Use `oklch` if the colours are meant to match.

**Fading to `transparent`.** It is transparent black and the midpoint goes
grey. Fade to the same colour at zero alpha.

**Repeating a colour value on the border and the SVG fill.** Use
`currentColor` and set it once.

**Writing `hsl(161, 85%, 26%)` and expecting it to be readable later.** It is
not more legible than hex; the gain only arrives with a space whose numbers
mean something, which is `oklch`.

## Practice

**What happens when `color-mix` is asked for a colour outside sRGB?** Predict
whether it is clipped or kept.

```html index.html
<style>
  .wide { color: color-mix(in oklch, oklch(0.9 0.3 140) 50%, oklch(0.5 0.3 260)); }
  .clamped { color: color-mix(in srgb, oklch(0.9 0.3 140) 50%, oklch(0.5 0.3 260)); }
</style>
<p class="wide" data-label="mixed in oklch" data-measure="color"></p>
<p class="clamped" data-label="mixed in srgb" data-measure="color"></p>
```

```output
element        | property | value
---------------+----------+----------------------------------------
mixed in oklch | color    | oklch(0.7 0.3 200)
mixed in srgb  | color    | color(srgb 0.0630439 0.641367 0.445067)
```

Mixing in `oklch` keeps an `oklch` result, with its chroma intact and
potentially outside what sRGB can show. Mixing the same pair `in srgb`
converts both inputs into sRGB first — clipping whatever did not fit — and
returns a `color(srgb ...)` value. The colour space is not a detail of the
syntax; it is where the arithmetic happens, and the answers genuinely differ.
