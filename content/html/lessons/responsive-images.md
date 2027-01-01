---
title: Responsive images, srcset and picture
description: A matching source wins even when its file is missing, so img src is not a fallback for a 404. What srcset and sizes really offer, and who decides.
kind: lesson
track: html
block: D · Links, images and embeds
order: 230
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: srcset offers the browser several files and lets it choose; sizes tells it how wide the image will be drawn so it can choose sensibly. Inside a picture element the first matching source wins outright, and the img src is used only when no source matches — it is not a fallback for a file that fails to load.
faq:
  - question: Is img src a fallback if the source file is missing?
    answer: No. Once a source matches, its file is the one used, and a 404 there gives a broken image. The src is used only when no source matches at all.
  - question: What is the difference between srcset and picture?
    answer: srcset offers files the browser may choose between for the same image. picture lets you decide, by format or by media query, and the first matching source wins.
  - question: Do I still need src when I use srcset?
    answer: Yes. It is what a browser uses when it understands none of the candidates, and it is the file used when no source in a picture matches.
  - question: Can I predict which file a reader gets?
    answer: No, and that is the design. The choice depends on the screen, the window width, the pixel density and what is already cached, so you describe the options and the browser decides.
---

Inside a `<picture>`, a matching `<source>` wins outright. Here the same
image appears twice — once inside a picture, once alone.

```html index.html
<style>body { margin: 0; }</style>
<picture data-measure="children">
  <source srcset="photo.avif" type="image/avif" data-label="the source" data-measure="display,rect.width">
  <img src="data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='400'%20height='200'%3E%3Crect%20width='400'%20height='200'%20fill='%2307c'/%3E%3C/svg%3E" alt="A blue rectangle"
       data-label="img inside picture" data-measure="parent,prop.complete,prop.naturalWidth">
</picture>
<img src="data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='400'%20height='200'%3E%3Crect%20width='400'%20height='200'%20fill='%2307c'/%3E%3C/svg%3E" alt="A blue rectangle"
     data-label="the same img, alone" data-measure="prop.complete,prop.naturalWidth,rect.width">
```

```output
element             | property          | value
--------------------+-------------------+-----------
picture             | children          | source img
the source          | display           | inline
the source          | rect.width        | 0px
img inside picture  | parent            | picture
img inside picture  | prop.complete     | true
img inside picture  | prop.naturalWidth | 0
the same img, alone | prop.complete     | true
the same img, alone | prop.naturalWidth | 400
the same img, alone | rect.width        | 400px
```

The same `src`, twice. Alone it loads: `naturalWidth` is 400. Inside the
picture it is **broken**: `naturalWidth` is 0.

Chrome supports AVIF, so the `<source>` matched and `photo.avif` became the
file to load. It does not exist, and the `img src` was never consulted. A
source that matches and then fails gives you a broken image, not a fallback.

The `<source>` itself draws nothing — 0px wide. It is an instruction, and
the `img` is the only element that renders.

## srcset and sizes describe the options

```html index.html
<img src="fallback.jpg"
     srcset="small.jpg 400w, large.jpg 1200w"
     sizes="(min-width: 700px) 50vw, 100vw"
     alt="A photo"
     data-measure="attr.srcset,attr.sizes,attr.src">
```

```output
element | property    | value
--------+-------------+--------------------------------
img     | attr.srcset | small.jpg 400w, large.jpg 1200w
img     | attr.sizes  | (min-width: 700px) 50vw, 100vw
img     | attr.src    | fallback.jpg
```

`srcset` lists files with a `w` descriptor giving each file's real pixel
width. `sizes` says how wide the image will be *drawn*, in CSS pixels,
under which conditions. Together they let the browser divide one by the
other and pick a file.

Which file it picks is deliberately **not** yours to decide. It depends on
the window width, the screen's pixel density, and what is already in the
cache — so this page publishes no measurement of the choice. Describe the
options honestly and the browser does better than you could.

| You want | Use | Called |
| --- | --- | --- |
| The same picture at several resolutions | `srcset` with `w` + `sizes` | Resolution switching |
| The same picture for 1x and 2x screens | `srcset` with `1x`, `2x` | Density switching |
| A modern format, with an older one behind it | `<picture>` with `type` on each source | Format negotiation |
| A different crop on narrow screens | `<picture>` with `media` on each source | Art direction |

## Why it works

The two mechanisms answer two different questions, which is why both exist.

`srcset` says *these files are interchangeable* — same picture, different
sizes — and leaves the choice to the one piece of software that knows the
screen, the window and the connection. You cannot know any of those when
you write the markup.

`<picture>` says *these files are not interchangeable*. A square crop for a
phone and a wide one for a desktop are different pictures, and the decision
is editorial, so it is yours. That is why the first matching source wins
outright and why no further negotiation happens: you already decided.

The missing-file behaviour above follows from that. Once your rule has
selected a source, the browser is not second-guessing your editorial choice
by quietly using something else.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `img src` to cover a failed `source` | The source already won; you get a broken image | Make sure every file a source names exists |
| `srcset` with no `sizes` | The browser assumes full viewport width and over-fetches | Give `sizes` whenever you use `w` descriptors |
| `sizes` that does not match the CSS | The browser picks for a width the image never has | Keep `sizes` in step with the layout |
| Dropping `src` because `srcset` is there | Nothing to fall back to, and nothing for a `picture` whose sources all miss | Always keep `src` |
| No `width`/`height` on the `img` | The page jumps when the chosen file lands | Keep them — see [images and alt text](/html/images-and-alt-text/) |
| `<picture>` for plain resolution switching | More markup for something `srcset` already does | `picture` is for art direction and formats |

## Practice

**What happens when no source matches?** The media query below cannot be
true at any normal window size.

```html index.html
<style>body { margin: 0; }</style>
<picture>
  <source srcset="huge.jpg" media="(min-width: 5000px)" data-label="source that cannot match" data-measure="rect.width">
  <img src="data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='400'%20height='200'%3E%3Crect%20width='400'%20height='200'%20fill='%2307c'/%3E%3C/svg%3E" alt="A blue rectangle"
       data-label="the img" data-measure="prop.naturalWidth,rect.width,rect.height">
</picture>
```

```output
element                  | property          | value
-------------------------+-------------------+------
source that cannot match | rect.width        | 0px
the img                  | prop.naturalWidth | 400
the img                  | rect.width        | 400px
the img                  | rect.height       | 200px
```

This time the image loads. The source did not match, so the `img src` was
used and came out at its natural 400 × 200.

Put the two examples together and the rule is exact: the `src` is what runs
when **no source matches**, never what runs when a matching source fails.

:::keypoints
- `srcset` offers interchangeable files and lets the browser choose; `sizes` tells it how wide the image will be drawn.
- You cannot predict the chosen file — it depends on the screen, the window and the cache.
- In a `<picture>`, the first matching `<source>` wins outright.
- A matching source whose file is missing gives a broken image; `img src` is not a 404 fallback.
- `src` is used only when no source matches, so always keep it.
- `srcset` is for resolution; `picture` is for formats and for a genuinely different crop.
:::
