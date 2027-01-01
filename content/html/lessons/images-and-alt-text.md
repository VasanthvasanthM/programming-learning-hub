---
title: Images, alt text and reserved space
description: What alt="" means against a missing alt, why width and height attributes still matter, and how a browser reserves space for an image it has not loaded yet.
kind: lesson
track: html
block: D · Links, images and embeds
order: 220
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: An image has two sizes — the file's own, reported as naturalWidth, and the box it is drawn in. The width and height attributes no longer set the size, because CSS overrides them; they give the browser the ratio so it can reserve correctly shaped space before the file arrives.
faq:
  - question: Do I still need width and height if CSS sizes the image?
    answer: Yes. Browsers read them as a ratio, so with width 100% and height auto the browser can work out the height before a byte arrives and the page does not jump.
  - question: What is the difference between alt="" and no alt?
    answer: alt="" says the image carries no information and a screen reader skips it. A missing alt says nobody decided, and screen readers fall back to reading the file name aloud.
  - question: What should I write in alt text?
    answer: Whatever the reader would have learned from the picture. If the image vanished and nothing would be lost, write alt="".
  - question: Should I lazy-load every image?
    answer: No. Below the fold it saves real bandwidth; at the top of the page it delays the largest thing on screen, which is exactly what performance scores measure.
---

An image has two sizes that are easy to confuse: the file's, and the box on
the page.

```html index.html
<img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='40'%3E%3Crect width='80' height='40' fill='%230a7'/%3E%3C/svg%3E"
     alt="A green rectangle"
     data-label="no attributes" data-measure="prop.naturalWidth,prop.naturalHeight,rect.width,aspect-ratio">
<img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='40'%3E%3Crect width='80' height='40' fill='%230a7'/%3E%3C/svg%3E"
     alt="A green rectangle" width="400" height="200"
     data-label="width and height attributes" data-measure="prop.naturalWidth,rect.width,rect.height,aspect-ratio">
```

```output
element                     | property           | value
----------------------------+--------------------+---------------
no attributes               | prop.naturalWidth  | 80
no attributes               | prop.naturalHeight | 40
no attributes               | rect.width         | 80px
no attributes               | aspect-ratio       | auto
width and height attributes | prop.naturalWidth  | 80
width and height attributes | rect.width         | 400px
width and height attributes | rect.height        | 200px
width and height attributes | aspect-ratio       | auto 400 / 200
```

`naturalWidth` is the file — 80px, whatever you do to it. The second image
is drawn at 400 × 200, and look at its `aspect-ratio`: the browser derived
it from the two attributes.

That derived ratio is why the attributes still matter. With `width: 100%;
height: auto`, the browser knows the shape and reserves correctly sized
space *before* the file arrives. Without them it reserves nothing, the image
lands, and everything below it jumps.

| Attribute | Does | Leave it out and |
| --- | --- | --- |
| `src` | Names the file | There is no image, only a box |
| `alt` | **Replaces** the image for anyone not seeing it | A screen reader reads the file name aloud |
| `width`, `height` | Give the ratio before the file loads | The layout shifts when the image lands |
| `loading="lazy"` | Defers the fetch until the image is near the viewport | Nothing — but never apply it above the fold |
| `srcset`, `sizes` | Offer several files and say how wide it will be drawn | One file serves every screen, usually the wrong one |

## An empty alt and a missing alt are different

```html index.html
<img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'%3E%3C/svg%3E"
     alt="A chart of orders per month" data-label="described" data-measure="attr.alt,prop.alt">
<img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'%3E%3C/svg%3E"
     alt="" data-label="decorative, alt=&quot;&quot;" data-measure="attr.alt,prop.alt">
<img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'%3E%3C/svg%3E"
     data-label="no alt attribute" data-measure="attr.alt,prop.alt">
```

```output
element            | property | value
-------------------+----------+----------------------------
described          | attr.alt | A chart of orders per month
described          | prop.alt | A chart of orders per month
decorative, alt="" | attr.alt | (empty string)
decorative, alt="" | prop.alt | (empty string)
no alt attribute   | attr.alt | (absent)
no alt attribute   | prop.alt | (empty string)
```

Read the last two pairs together. `prop.alt` **cannot tell them apart** —
empty string either way. Only `attr.alt` separates `(empty string)` from
`(absent)`, and that distinction is the whole decision:

- `alt=""` — this image carries no information, skip it. A screen reader
  says nothing.
- no `alt` — nobody decided, so screen readers fall back to the file name
  and a reader hears "i-m-g underscore 4 7 2 1 dot p-n-g".

Every image needs one or the other. There is no third option.

| The image is | Write |
| --- | --- |
| A chart or diagram | The conclusion it shows |
| A photo carrying information | What the reader would otherwise have learned |
| Decoration, or a repeat of nearby text | `alt=""` |
| The only content of a link | Where the link goes |
| Alongside a `<figcaption>` | Something *different* from the caption |
| A logo | The organisation's name, not "logo" |

The test that settles almost every case: if the image vanished, what would
the reader have lost? Write that. If the answer is nothing, write `alt=""`.

## A broken image still has a box

```html index.html
<img src="this-file-does-not-exist.png" alt="Quarterly revenue, rising to 4.2 million"
     data-label="broken image" data-measure="prop.complete,prop.naturalWidth,prop.alt">
```

```output
element      | property          | value
-------------+-------------------+-----------------------------------------
broken image | prop.complete     | true
broken image | prop.naturalWidth | 0
broken image | prop.alt          | Quarterly revenue, rising to 4.2 million
```

`complete` is true because the browser finished trying; `naturalWidth` is 0
because there is no image.

The alt text is drawn in place of the picture. That is the other reason to
write it well — it is what a sighted reader sees when a file is missing or a
connection is slow.

## Why it works

`alt` is not a description of the image. It is a **replacement** for it, and
that framing answers nearly every question about what to write. A photo of a
laptop beside the words "our offices" teaches nothing extra, so its
replacement is nothing. A chart teaches a number, so its replacement is the
number.

The sizing rules solve a different problem: the browser must lay out the
page before the image arrives. Historically it guessed nothing, leaving a
zero-height box that grew and shoved everything down. `width` and `height`
were the old fix, then CSS overrode them and the conflict returned. Browsers
resolved it by reading the attributes as a **ratio** rather than a size,
which is why you now need both rather than one.

`loading="lazy"` works against this at the top of a page: it delays the
largest element on screen. Never lazy-load anything visible without
scrolling.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No `alt` at all | A screen reader reads the file name aloud | Choose deliberately — text, or an explicit `alt=""` |
| `alt="image of a chart"` | The reader knows it is an image and still does not know what it shows | Write what the chart shows |
| Dropping `width`/`height` because CSS sizes it | The browser no longer knows the shape, so the page jumps | Keep both; CSS still wins on actual size |
| Lazy-loading the hero image | It delays the largest element on screen | Never above the fold |
| Repeating the caption in the `alt` | A listener hears the same sentence twice | The `alt` says what it shows; the caption says what it means |

## Practice

**Does an image inside a `<figure>` need its caption repeated in the alt?**

```html index.html
<figure>
  <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'%3E%3C/svg%3E"
       alt="A line rising steeply from March onwards" data-label="the image" data-measure="attr.alt">
  <figcaption data-measure="text">Orders grew after the pricing change in March.</figcaption>
</figure>
```

```output
element    | property | value
-----------+----------+-----------------------------------------------
the image  | attr.alt | A line rising steeply from March onwards
figcaption | text     | Orders grew after the pricing change in March.
```

Both carry text and a screen reader reads both, so they must not say the
same thing. The `alt` describes what the picture *shows*; the caption says
what it *means*.

:::keypoints
- `naturalWidth` is the file; `rect.width` is the box. They are rarely the same number.
- `width` and `height` supply a ratio, which is how the browser reserves correct space before loading.
- `alt=""` and a missing `alt` differ: one says "skip this", the other says nobody decided.
- `alt` replaces the image rather than describing it — write what the reader would otherwise lose.
- A broken image still has a box, and the alt text is what fills it.
- Never lazy-load an image that is visible without scrolling.
:::
