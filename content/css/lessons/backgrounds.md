---
title: Backgrounds, from a colour to a cover image
description: Set a background colour, tile an image, make one fill the box, and collapse all five properties into the shorthand. Every computed value measured in Chrome.
kind: lesson
track: css
block: C · Boxes, units and values
order: 25
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A background is painted behind an element's own content, inside its border box. background-color fills the whole box, background-image sits on top of the colour, and background-repeat, background-position and background-size decide how that image is laid out. The background shorthand sets all of them in one declaration.
faq:
  - question: What is the difference between cover and contain?
    answer: Cover scales the image until it fills the box, cropping whatever overflows. Contain scales it until the whole image fits, which can leave gaps at the sides.
  - question: Does a background colour go under the border?
    answer: Yes. The default background-clip is border-box, so a translucent or dashed border shows the colour through it. Use padding-box to stop at the padding edge.
  - question: Can one element have more than one background?
    answer: Yes. Give background-image a comma-separated list. The first layer is painted on top, and background-color is always the bottom layer.
  - question: Why does my background image not show?
    answer: Usually the path in url() is wrong, or the element has no height. A div with no content is zero pixels tall, and a background needs a box to paint into.
---

A background is painted behind an element's own content. It starts with a
colour, and an image goes on top of it.

## A background colour

```html index.html
<style>
  .tinted { background-color: rgb(200, 225, 255); }
</style>
<div class="tinted" data-measure="background-color">This box has a background colour.</div>
<div data-measure="background-color">This one has none.</div>
```

```output
element    | property         | value
-----------+------------------+-------------------
div.tinted | background-color | rgb(200, 225, 255)
div        | background-color | rgba(0, 0, 0, 0)
```

`background-color` fills the whole box. The second div reports
`rgba(0, 0, 0, 0)` — transparent, the starting value for every element.

A colour is the cheapest background there is. Reach for it before an image.

## A background image

```html index.html
<style>
  .band {
    height: 70px;
    background-image: linear-gradient(90deg, rgb(0, 90, 200), rgb(0, 170, 140));
  }
</style>
<div class="band" data-measure="background-image">A gradient is an image</div>
```

```output
element  | property         | value
---------+------------------+----------------------------------------------------------
div.band | background-image | linear-gradient(90deg, rgb(0, 90, 200), rgb(0, 170, 140))
```

A gradient counts as an image, which is why it goes in `background-image` rather
than `background-color`. No file to download.

For a real picture, point at the file:

:::syntax
```css
.hero {
  background-image: url("photo.jpg");
}
```

The path is relative to the **stylesheet**, not to the HTML page that links it.
:::

## Tile a small image

```html index.html
<style>
  .tiled {
    height: 80px;
    background-image: linear-gradient(45deg, rgb(0, 90, 200) 50%, rgb(225, 235, 245) 50%);
    background-size: 20px 20px;
    background-repeat: repeat;
  }
</style>
<div class="tiled" data-measure="background-size,background-repeat">Tiled</div>
```

```output
element   | property          | value
----------+-------------------+----------
div.tiled | background-size   | 20px 20px
div.tiled | background-repeat | repeat
```

`background-size` sets one tile. `background-repeat: repeat` fills the rest of
the box with copies, which is the starting value, so a small image tiles whether
you asked for it or not.

`repeat-x` and `repeat-y` tile along one axis only.

## Fill the box instead of tiling it

```html index.html
<style>
  .hero {
    height: 90px;
    background-image: linear-gradient(135deg, rgb(0, 90, 200), rgb(0, 170, 140));
    background-size: cover;
    background-position: center;
    background-repeat: no-repeat;
  }
</style>
<div class="hero" data-measure="background-size,background-position,background-repeat">Hero</div>
```

```output
element  | property            | value
---------+---------------------+----------
div.hero | background-size     | cover
div.hero | background-position | 50% 50%
div.hero | background-repeat   | no-repeat
```

These three lines together are the banner-image recipe, and you will write them
constantly.

`cover` scales the image until it fills the box and crops the overflow. `center`
decides which part survives the crop — note it came back as `50% 50%`.
`no-repeat` stops the one copy becoming many.

## One declaration instead of five

```html index.html
<style>
  .card {
    height: 70px;
    background: rgb(240, 230, 210) linear-gradient(135deg, rgb(0, 90, 200), rgb(0, 170, 140)) no-repeat 12px center / 36px 36px;
  }
</style>
<div class="card" data-measure="background-color,background-repeat,background-position,background-size">One declaration</div>
```

```output
element  | property            | value
---------+---------------------+-------------------
div.card | background-color    | rgb(240, 230, 210)
div.card | background-repeat   | no-repeat
div.card | background-position | 12px 50%
div.card | background-size     | 36px 36px
```

One line set four properties. The size comes after the position, separated by a
slash, which is the only part of the order that is fixed.

The shorthand also **resets** anything you leave out. That is its real job, and
its real hazard.

## Why it works

The background is painted into the **border box** — the full area, including the
space under the border.

```html index.html
<style>
  .framed {
    padding: 14px;
    border: 6px solid rgba(0, 0, 0, 0.35);
    background-color: rgb(200, 225, 255);
  }
</style>
<div class="framed" data-measure="background-clip">The colour runs under the border too.</div>
```

```output
element    | property        | value
-----------+-----------------+-----------
div.framed | background-clip | border-box
```

`background-clip: border-box` is the starting value, and the translucent border
above shows the blue through it. A dashed border does the same through its gaps.
`padding-box` stops the paint at the padding edge.

Layers are painted bottom to top: the colour first, then each image above it. So
`background-color` can never cover an image, whatever order you write them in.

That also explains the shorthand's reset. `background` is one property made of
eight, and setting it means setting all eight — the ones you named, and the rest
back to their starting values.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A background image on an empty div | Nothing shows; the box is zero pixels tall | Give it a height, padding, or content |
| `background: red` after `background-image` | The image is wiped out by the shorthand's reset | Put the shorthand first, or use `background-color` |
| A path relative to the HTML page | The image 404s and the page says nothing | Paths in `url()` are relative to the stylesheet |
| `background-size: cover` with no `no-repeat` | Harmless here, but noise the next reader has to check | Write the three lines together as one recipe |
| Expecting a colour to cover an image | The colour is always the bottom layer | Change the image, or put a gradient over it |

## Practice

:::quiz
A div has `background-color: blue` and `background-image` set to a photo that
loads. What do you see?

- [ ] Blue, because the colour is written first
- [x] The photo, with blue showing anywhere the photo does not reach
- [ ] The photo blended with blue
- [ ] Nothing, because the two conflict
> Backgrounds are painted in layers from the bottom up and the colour is always the bottom one. The photo sits on top of it, so blue only appears where the image is transparent, smaller than the box, or still loading.
:::

:::quiz
You write `background-image: url("hero.jpg")` and then, on the line below,
`background: rgb(240, 240, 240)`. What happens to the image?

- [ ] It stays, with the grey behind it
- [x] It is gone, because the shorthand reset it
- [ ] The grey is ignored, because the image was set first
- [ ] Both apply and the grey wins on colour only
> `background` is a shorthand for eight properties, so writing it sets all eight — the one you named and the seven you did not, which go back to their starting values. `background-image` returns to `none`.
:::

:::quiz
A 2000px-wide photo is the background of a 300px-wide box, with
`background-size: contain`. What do you get?

- [ ] The middle 300px of the photo
- [x] The whole photo, scaled down, possibly with space above and below
- [ ] The photo at full size, cropped
- [ ] The photo tiled at 300px each
> Contain scales the image until all of it fits inside the box, so nothing is cropped and the spare room shows as a gap on one axis. Cover is the other way round: it fills the box and crops instead.
:::

:::keypoints
- `background-color` fills the whole box; the starting value is transparent.
- A gradient is a `background-image`, not a colour.
- A small image tiles by default. `background-size` sets one tile, `background-repeat: no-repeat` stops the copies.
- `cover` fills the box and crops; `contain` fits the whole image and may leave a gap.
- `background-size: cover`, `background-position: center` and `background-repeat: no-repeat` are the banner recipe.
- The `background` shorthand sets eight properties, so it resets every one you leave out.
- The paint area is the border box, so the colour runs under the border.
:::
