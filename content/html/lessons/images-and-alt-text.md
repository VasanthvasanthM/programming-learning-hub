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

`complete` is true — the browser finished trying — and `naturalWidth` is 0
because there is no image. The alt text is drawn in place of the picture,
which is the other reason to write it well: it is what a reader sees when a
file is missing, a connection is slow or a format is unsupported, not only
what a screen reader announces.

## Why it works

The `alt` attribute is not a description of the image. It is a *replacement*
for it, and that framing answers nearly every question about what to write.
Ask what the reader would have learned from the picture, and write that.
A photograph of a laptop on a desk next to the words "our offices" teaches
nothing extra, so its replacement is nothing: `alt=""`. A chart teaches a
number, so its replacement is the number.

The sizing rules follow from a different problem: the browser must lay out the
page before the image has arrived. Historically it guessed nothing, leaving a
0-height box that grew when the file landed and pushed everything down. The
`width` and `height` attributes were the old fix, CSS then overrode them, and
the modern browsers resolved the conflict by treating the attributes as a
**ratio** rather than a size. `width: 100%; height: auto` plus the attributes
means the browser can compute the height from the width before it has a single
byte of the image, which is why both are needed now, not one or the other.

`loading="lazy"` works against this. It tells the browser not to fetch until
the image is near the viewport, which saves bandwidth for the long tail of a
page and delays the most important picture on it if applied at the top. The
rule is the simple one: never lazy-load anything visible without scrolling.

## Common mistakes

**No `alt` at all.** A screen reader reads the file name. Choose: text, or an
explicit `alt=""`.

**`alt="image of a chart"`.** The reader already knows it is an image. Write
what the chart shows.

**Dropping `width` and `height` because CSS sets the size.** The attributes
are now how the browser knows the shape before loading, and losing them brings
back layout shift.

**Lazy loading the hero image.** It delays the largest element on the screen,
which is exactly the measurement it will be judged by.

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
