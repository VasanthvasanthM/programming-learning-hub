---
title: Images, alt text and reserved space
description: What alt="" means against a missing alt, why width and height attributes still matter, and how a browser reserves space for an image it has not loaded yet.
kind: lesson
track: html
block: C · Links, images and embeds
order: 11
runtime: html
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Alt text is the image's replacement, not its description — write what a reader would miss without it. An empty alt is a deliberate statement that the image is decorative; a missing alt means nobody decided, and a screen reader then reads the file name instead.
faq:
  - question: What is the difference between alt="" and no alt at all?
    answer: A great deal. An empty alt tells assistive technology to skip the image. A missing alt leaves it guessing, and most screen readers fall back to reading the file name aloud.
  - question: Do width and height attributes still matter with CSS?
    answer: Yes, more than ever. The browser turns them into an aspect ratio and reserves the right space before the image arrives, which is what stops the page jumping as it loads.
  - question: Should every image be lazy loaded?
    answer: No. Lazy loading an image that is visible on arrival delays the largest thing on the screen. Use it below the fold and never for the main image.
  - question: What should alt say for a photo next to a caption?
    answer: Something different from the caption. Repeating it makes a screen reader say the same sentence twice; the alt describes the picture, the caption comments on it.
---

An image has two sizes that are easy to confuse: the size of the file, and the
size of the box on the page.

On this page you will learn:

- the difference between the size of the file and the size of the box
- why `width` and `height` still matter when CSS sets the size
- why an empty `alt` and a missing `alt` are not the same thing
- what to write in an `alt`, and when to write nothing

:::syntax
```html
<img src="chart.png" alt="Orders rose to 4,200 in March" width="800" height="400">
```

Four attributes, and every one has a job: the file, its replacement text, and
the two that tell the browser the shape before the file arrives.
:::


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

`naturalWidth` is the file: 80px wide, whatever you do to it. The first image
is drawn at its natural size. The second is drawn at 400 × 200 — and look at
its `aspect-ratio`, which the browser derived from the two attributes.

That derived ratio is the whole reason the attributes still matter in a
responsive layout. With `width: 100%; height: auto` in CSS, the browser still
knows the shape from the attributes and reserves correctly-sized space before
the file arrives. Without them it reserves nothing, the page is laid out, the
image lands, and everything below it jumps — the layout shift that every
performance audit flags.

| Attribute | Does | Leave it out and |
| --- | --- | --- |
| `src` | Names the file | There is no image, only a box |
| `alt` | **Replaces** the image for anyone not seeing it | A screen reader reads the file name aloud |
| `width`, `height` | Give the browser the ratio before the file loads | The layout shifts when the image lands |
| `loading="lazy"` | Defers the fetch until the image is near the viewport | Nothing — but never apply it above the fold |
| `decoding="async"` | Lets the browser decode off the main thread | Nothing noticeable on small images |
| `srcset`, `sizes` | Offer several files and say how wide it will be drawn | One file serves every screen, usually the wrong one |

:::note
`width` and `height` are no longer a size — CSS overrides them. Modern browsers
read them as a **ratio**, so `width: 100%; height: auto` plus the attributes
lets the browser compute the height before a single byte arrives. That is why
both are needed now, rather than one or the other.
:::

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

Read the second and third pairs together. `prop.alt` cannot tell them apart —
it reports an empty string either way. Only `attr.alt` distinguishes
`(empty string)` from `(absent)`, and that distinction is the whole decision:

- `alt=""` — "this image carries no information, skip it". A screen reader
  says nothing at all.
- no `alt` — nobody decided. Screen readers fall back to announcing the file
  name, so a reader hears "i-m-g underscore 4 7 2 1 dot p-n-g".

Every image needs one or the other. There is no third option.

| The image is | Write | Because |
| --- | --- | --- |
| A chart or a diagram | The conclusion it shows | The reader came for the number, not the picture |
| A photo that carries information | What the reader would have learned from it | `alt` replaces the image, so write its replacement |
| Decoration, or repeats nearby text | `alt=""` | "Nothing to say here" is a decision, and it is announced as silence |
| The only content of a link | Where the link goes | The alt becomes the link's accessible name |
| Alongside a `<figcaption>` | Something *different* from the caption | Both are read aloud, so repeating makes a listener hear it twice |
| A logo | The organisation's name | Not "logo" — the reader wants the name |

:::tip
The test that settles almost every case: if the image vanished, what would the
reader have lost? Write that. If the answer is "nothing", write `alt=""`.
:::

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

`complete` is true, because the browser finished trying. `naturalWidth` is 0,
because there is no image.

The alt text is drawn in place of the picture. That is the other reason to
write it well. It is not only what a screen reader announces. It is what a
reader sees when a file is missing, a connection is slow, or a format is
unsupported.

## Why it works

The `alt` attribute is not a description of the image. It is a *replacement*
for it, and that framing answers nearly every question about what to write.
Ask what the reader would have learned from the picture, and write that.
A photograph of a laptop on a desk next to the words "our offices" teaches
nothing extra, so its replacement is nothing: `alt=""`. A chart teaches a
number, so its replacement is the number.

The sizing rules follow from a different problem. The browser must lay out the
page before the image has arrived.

Historically it guessed nothing. That left a 0-height box which grew when the
file landed and shoved everything down. The `width` and `height` attributes
were the old fix. Then CSS overrode them, and the conflict came back.

Modern browsers resolved it by treating the attributes as a **ratio** rather
than a size. Give them `width: 100%; height: auto` as well, and the browser
can compute the height from the width before a single byte of the image
arrives. That is why you now need both, not one or the other.

`loading="lazy"` works against this. It tells the browser not to fetch until
the image is near the viewport. Down the page that saves real bandwidth. At
the top it delays the most important picture on the page. So the rule is
simple: never lazy-load anything visible without scrolling.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No `alt` at all | A screen reader falls back to the file name: "i-m-g underscore 4 7 2 1 dot p-n-g" | Choose deliberately — text, or an explicit `alt=""` |
| `alt="image of a chart"` | The reader already knows it is an image, and still does not know what it shows | Write what the chart shows |
| Dropping `width` and `height` because CSS sets the size | The browser no longer knows the shape, so the page jumps when the file lands | Keep both attributes; CSS still wins on the actual size |
| Lazy loading the hero image | It delays the largest element on the screen, which is the measurement it is judged by | Never lazy-load anything visible without scrolling |
| Repeating the caption in the `alt` | A listener hears the same sentence twice | The `alt` says what the picture shows; the caption says what it means |
| Relying on the image to carry text | The words cannot be searched, selected, translated or resized | Put the text in HTML and let the image illustrate it |

:::warning
`prop.alt` cannot tell an empty `alt` from a missing one — both report an empty
string. Only the attribute distinguishes them, and that distinction is the whole
decision: `alt=""` means "skip this", while no `alt` means nobody decided.
:::

## Practice

**Does an image with `alt` inside a `<figure>` need its caption repeated?**
Measure what each element contributes.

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

Both carry text, and a screen reader reads both. So they must not say the same
thing: the `alt` describes what the picture *shows*, and the caption says what
it *means*. Repeating the caption in the alt makes a listener hear the same
sentence twice, which is a common and avoidable annoyance.

:::keypoints
- `naturalWidth` is the file; `rect.width` is the box on the page. They are rarely the same number.
- `width` and `height` now supply a ratio, which is how the browser reserves correct space before loading.
- `alt=""` and a missing `alt` differ: one says "skip this", the other says nobody decided.
- `alt` is a replacement for the image, not a description of it — write what the reader would otherwise lose.
- A broken image still has a box, and the alt text is what the reader sees in it.
- Never lazy-load an image that is visible without scrolling.
:::
