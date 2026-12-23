---
title: Responsive images, and which file is chosen
description: srcset and sizes let the browser pick a file, and the choice is measurable. What sizes really promises, and when picture is the right element instead.
kind: lesson
track: css
block: F · Responsive
order: 28
runtime: css
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: srcset lists candidate files with their widths and sizes tells the browser how wide the image will be laid out, so it can choose before any CSS has been applied. Getting sizes wrong is what makes a responsive image download the wrong file, and it is silent.
faq:
  - question: Why does the browser need sizes at all?
    answer: Because it starts fetching images before the layout is known. sizes is a promise about how wide the image will end up, made early enough to be useful, and nothing checks that the promise is true.
  - question: What is the difference between srcset and picture?
    answer: srcset offers the same image at different sizes and lets the browser choose. picture forces a specific source for a condition, which is what you need for a different crop or a format fallback.
  - question: Do I still need width and height attributes?
    answer: Yes. They give the browser the aspect ratio before the file arrives, which is what reserves the right space and prevents layout shift.
  - question: Can I use sizes with auto now?
    answer: With loading lazy, yes — sizes auto lets the browser use the real laid-out width, because by then it knows it. It does not help for an image above the fold, which is where the guessing hurts.
---

A responsive image is a list of candidates and a promise about how wide the
image will be. The browser then picks, and the pick is measurable: the DOM
reports which file it settled on.

```html index.html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Choosing a file</title>
<base href="https://example.com/photos/"></head>
<body>
  <img src="fallback.jpg"
       srcset="small.jpg 400w, medium.jpg 800w, large.jpg 1600w"
       sizes="100vw" width="1600" height="900" alt="A harbour at dawn"
       data-label="sizes: 100vw" data-measure="prop.currentSrc">
  <img src="fallback.jpg"
       srcset="small.jpg 400w, medium.jpg 800w, large.jpg 1600w"
       sizes="300px" width="1600" height="900" alt="A harbour at dawn"
       data-label="sizes: 300px" data-measure="prop.currentSrc">
</body>
</html>
```

```output
element      | property        | value
-------------+-----------------+-------------------------------------
sizes: 100vw | prop.currentSrc | https://example.com/photos/large.jpg
sizes: 300px | prop.currentSrc | https://example.com/photos/small.jpg
```

Two identical `srcset` lists, two different files chosen. `currentSrc` is the
DOM reporting the browser's decision, and it is the only reliable way to check
one.

With `sizes="100vw"` on this 1200px viewport the image will be 1200px wide, so
`large.jpg` at 1600w is the smallest candidate that covers it. With
`sizes="300px"` the image will be 300px wide, and `small.jpg` at 400w is
enough — a file several times smaller, chosen from exactly the same list.

The `width` and `height` attributes are still there and still doing their own
job, which is reserving the right shape before the file arrives — measured on
[images and alt text](/html/images-and-alt-text/), where the example uses an
image that actually loads. The candidate files here deliberately do not exist,
because selection happens before loading and selection is the only thing this
page measures — which is also why no layout width is reported. A broken image
is laid out from its alt text, so those numbers would describe the font rather
than the CSS.

## sizes is a promise, and nothing checks it

```html index.html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>A wrong promise</title>
<base href="https://example.com/photos/">
<style>
  body { margin: 0; }
  .thumb { width: 150px; height: auto; }
</style>
</head>
<body>
  <img src="fallback.jpg"
       srcset="small.jpg 400w, medium.jpg 800w, large.jpg 1600w"
       sizes="100vw" class="thumb" width="1600" height="900" alt="A harbour"
       data-label="laid out at 150px, sizes says 100vw" data-measure="prop.currentSrc">
</body>
</html>
```

```output
element                             | property        | value
------------------------------------+-----------------+-------------------------------------
laid out at 150px, sizes says 100vw | prop.currentSrc | https://example.com/photos/large.jpg
```

The stylesheet puts this image at `width: 150px`, and the browser chose
`large.jpg` — the 1600w file — because `sizes` told it to expect a
full-viewport image.

Nothing reports this. The page looks correct, the image is sharp, and a
reader on a slow connection has paid for a file more than ten times larger
than the one they needed. A wrong `sizes` is the most expensive silent mistake
in responsive images, and it is invisible in every way except the network
panel.

## picture is for a different image, not a different size

```html index.html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Art direction</title>
<base href="https://example.com/photos/"></head>
<body>
  <picture>
    <source srcset="wide-crop.avif" type="image/avif" media="(width >= 800px)">
    <source srcset="wide-crop.jpg" media="(width >= 800px)">
    <img src="tall-crop.jpg" width="800" height="1000" alt="A harbour"
         data-label="the img inside picture" data-measure="prop.currentSrc">
  </picture>
</body>
</html>
```

```output
element                | property        | value
-----------------------+-----------------+------------------------------------------
the img inside picture | prop.currentSrc | https://example.com/photos/wide-crop.avif
```

The viewport is 1200px, so the first matching `<source>` won and `currentSrc`
is the AVIF. The `<img>` is still the element that renders — `<picture>` is a
wrapper that chooses a source for it, which is why the `alt`, the dimensions
and every style belong on the `<img>`.

Use `<picture>` when the *image itself* should differ: a square crop on a
phone and a wide crop on a desktop, or a modern format with a fallback. Use
plain `srcset` when it is the same picture at a different size, because then
the browser's own judgement — which knows the device pixel ratio and the
network — is better than a rule you wrote.

## Why it works

The whole design follows from one constraint: the browser wants to start
downloading images **before** it has applied CSS or laid anything out. A
preload scanner reads the HTML as it arrives and begins fetching, which is a
large part of why pages feel fast. At that moment it knows the viewport and
the device pixel ratio, and it does not know that `.thumb` will be 150px wide.

So `sizes` exists to supply the missing fact early, as a promise from the
author. The browser combines it with the device pixel ratio to compute a
required width, then takes the smallest candidate in `srcset` that meets it.
That is also exactly why a wrong `sizes` cannot be detected: it is an input to
a decision made before the truth is knowable, and the truth never gets
compared to it afterwards.

`sizes="auto"` is the modern repair, and it only works with
`loading="lazy"` — because a lazy image is fetched *after* layout, so the real
width is available and no promise is needed. That is a genuine improvement for
everything below the fold and no help at all above it, where the guessing
actually costs something.

The `w` descriptor is worth one note. It describes the *file's* intrinsic
width, not a condition, and `sizes` describes the *layout* width. The browser
divides one by the other along with the pixel ratio. This is why `srcset` with
`w` descriptors needs `sizes` to mean anything, while `srcset` with `x`
descriptors — `small.jpg 1x, large.jpg 2x` — does not: an `x` descriptor is
already relative to the layout.

## Common mistakes

**`sizes="100vw"` on an image that is not full width.** The browser downloads
the largest file for a thumbnail, silently.

**`srcset` with `w` descriptors and no `sizes`.** It defaults to `100vw`,
which is the same mistake by omission.

**Using `<picture>` to serve a smaller file.** That is `srcset`'s job, and it
does it better because it also knows the pixel ratio.

**Dropping `width` and `height` because the image is responsive.** They are
what give the browser the aspect ratio, and without them the page shifts as
images land.

## Practice

**Which file is chosen when `sizes` is omitted entirely?** Predict the default
before reading it.

```html index.html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>No sizes</title>
<base href="https://example.com/photos/">
<style>
  body { margin: 0; }
  .small { width: 200px; height: auto; }
</style>
</head>
<body>
  <img src="fallback.jpg" srcset="small.jpg 400w, large.jpg 1600w"
       class="small" width="1600" height="900" alt="A harbour"
       data-label="no sizes attribute at all" data-measure="attr.sizes,prop.currentSrc">
</body>
</html>
```

```output
element                   | property        | value
--------------------------+-----------------+-------------------------------------
no sizes attribute at all | attr.sizes      | (absent)
no sizes attribute at all | prop.currentSrc | https://example.com/photos/large.jpg
```

`sizes` is absent and the browser chose `large.jpg` for an image the
stylesheet sizes at 200px. With no `sizes` the default is `100vw` — the
browser assumes the image fills the viewport, needs 1200px, and takes the
1600w candidate.

So omitting `sizes` is not neutral. It is the most pessimistic possible
promise, made on your behalf, and it is why an `srcset` added without a
matching `sizes` can make a page *slower* than the single file it replaced.
