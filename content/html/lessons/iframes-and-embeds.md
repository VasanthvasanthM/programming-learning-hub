---
title: Iframes and embedded content
description: An iframe has a fixed default size and an inset border nobody wants. How to make one responsive, what sandbox restricts, and when not to embed at all.
kind: lesson
track: html
block: D · Links, images and embeds
order: 260
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: An iframe is a window onto another document, with its own URL, stylesheet and layout. Its default box is 300 by 150 plus a 2px inset border, it cannot grow to fit its content across origins, and a responsive embed is therefore a wrapper with an aspect-ratio rather than a chosen height.
faq:
  - question: Why will my iframe not resize to fit its content?
    answer: Because measuring the content means reading inside another origin, which is exactly what the security boundary forbids. Use a ratio, a fixed height, or postMessage from the embedded page.
  - question: Does every iframe need a title?
    answer: In practice yes. Without one it is announced as just "frame", so several on a page cannot be told apart by anyone listing them.
  - question: Is sandbox="" the loosest setting?
    answer: The opposite. The attribute being present is what switches restrictions on, so an empty value is the most restrictive setting available.
  - question: What is the gap under my embed?
    answer: The baseline gap. An iframe is inline by default, so the line box reserves room for descenders below it. display block on the iframe removes it.
---

An iframe is not an element containing content. It is a **window onto
another document**, with its own URL, stylesheet and layout.

```html index.html
<style>
  body { margin: 0; }
</style>
<iframe srcdoc="<p>A whole separate document.</p>" title="Example embed"
        data-measure="rect.width,rect.height,border-top-width,border-top-style,display"></iframe>
```

```output
element | property         | value
--------+------------------+-------
iframe  | rect.width       | 304px
iframe  | rect.height      | 154px
iframe  | border-top-width | 2px
iframe  | border-top-style | inset
iframe  | display          | inline
```

304 by 154: the specified default of 300 × 150, plus a 2px border each side.
That border is `inset`, a style from the 1990s, and it is where the extra
four pixels in your layout came from.

The size is not a guess the browser will revise. It is fixed, and it will
not change when the embedded document turns out taller.

## A responsive embed is a ratio, not a height

```html index.html
<style>
  body { margin: 0; }
  .embed { width: 600px; aspect-ratio: 16 / 9; }
  .embed iframe { width: 100%; height: 100%; border: 0; }
  .fixed iframe { display: block; }
  .flat { line-height: 0; }
</style>
<div class="embed fixed" data-label="wrapper, block iframe" data-measure="rect.width,rect.height">
  <iframe srcdoc="<p>Video would go here.</p>" title="Example video"
          data-label="block iframe" data-measure="rect.width,rect.height,display,border-top-width"></iframe>
</div>
<div class="embed flat" data-label="wrapper, line-height: 0" data-measure="rect.height">
  <iframe srcdoc="<p>Video would go here.</p>" title="Example video"
          data-label="inline iframe, flattened line" data-measure="rect.height,display"></iframe>
</div>
```

```output
element                       | property         | value
------------------------------+------------------+--------
wrapper, block iframe         | rect.width       | 600px
wrapper, block iframe         | rect.height      | 337.5px
block iframe                  | rect.width       | 600px
block iframe                  | rect.height      | 337.5px
block iframe                  | display          | block
block iframe                  | border-top-width | 0px
wrapper, line-height: 0       | rect.height      | 337.5px
inline iframe, flattened line | rect.height      | 337.5px
inline iframe, flattened line | display          | inline
```

Both wrappers are 337.5px tall — the 16/9 ratio applied to 600px, with no
height chosen by anybody.

Each needed one extra declaration, and that is the point. Left alone an
iframe is `display: inline`, so it sits on a text baseline and the line box
reserves room below it for descenders. Either `display: block` on the
iframe or `line-height: 0` on the wrapper removes that gap.

The size of the gap depends on the installed font's metrics rather than on
CSS, so this page puts no number on it.

| Attribute | Does | Worth knowing |
| --- | --- | --- |
| `src` | The document to show | With neither `src` nor `srcdoc` it loads `about:blank` and still fills the box |
| `srcdoc` | Inline markup instead of a URL | Wins over `src` when both are present |
| `title` | Names the frame | **Required in practice** — without it the frame is announced as "frame" |
| `sandbox` | Removes capabilities | Present means restricted; `sandbox=""` is the *most* restrictive |
| `allow` | Grants camera, fullscreen and similar | Separate from `sandbox`, and separately denied by default |
| `loading="lazy"` | Defers loading until near the viewport | The cheapest win on a page with embeds |

## sandbox removes capabilities; you add back what you need

```html index.html
<iframe srcdoc="<p>Untrusted content.</p>" title="Sandboxed embed"
        sandbox="allow-scripts"
        data-measure="attr.sandbox,prop.sandbox.length"></iframe>
```

```output
element | property            | value
--------+---------------------+--------------
iframe  | attr.sandbox        | allow-scripts
iframe  | prop.sandbox.length | 1
```

With `sandbox` present the embedded document loses scripting, forms,
popups, top-level navigation and its own origin. Each `allow-` token returns
one: `allow-scripts`, `allow-forms`, `allow-same-origin`, `allow-popups`,
`allow-top-navigation`.

:::warning
`sandbox="allow-scripts allow-same-origin"` on same-origin content gives the
embedded page enough to remove its own sandbox attribute. Never grant both
to anything untrusted.
:::

## Why it works

The separation is the point. The embedded document gets its own browsing
context — its own DOM, JavaScript global and stylesheet — and across origins
a hard security boundary the parent cannot see through.

That boundary is why an iframe cannot size itself. Growing to fit its
content means reading the child's height, and reading anything is exactly
what the boundary forbids. There is no clever CSS for it and never will be:
you get a ratio, a fixed height, or `postMessage`.

The 300 × 150 default is the general rule for a replaced element with no
intrinsic size. An image has one — its file. An iframe does not, so the
specification hands it a concrete fallback so layout is always defined. The
`inset` border is pure history, kept because changing it would reflow every
old page on the web.

Then there is cost. An embed is a second document with its own HTML, CSS,
JavaScript and often its own tracking, competing with your page for
bandwidth and main-thread time. A static thumbnail that swaps itself for the
real embed on click is usually the correct design, not a trick.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Setting only a height | Correct at exactly one window width | Give the wrapper an `aspect-ratio` |
| Forgetting `title` | Announced as "frame"; three of them are indistinguishable | Name the content |
| Leaving the default border | 2px of `inset` each side, counted in the box | `border: 0` |
| `allow-scripts` with `allow-same-origin` on untrusted content | The page can remove its own sandbox | Never grant both |
| Expecting the embed to grow to its content | Across origins the parent cannot read the height, by design | A ratio, a fixed height, or `postMessage` |

## Practice

**What does an iframe with no `src` and no `srcdoc` display?** Empty space,
or nothing at all?

```html index.html
<style>
  body { margin: 0; }
  iframe { border: 0; }
</style>
<iframe title="Nothing here" data-measure="rect.width,rect.height,attr.src,prop.src"></iframe>
```

```output
element | property    | value
--------+-------------+---------------
iframe  | rect.width  | 300px
iframe  | rect.height | 150px
iframe  | attr.src    | (absent)
iframe  | prop.src    | (empty string)
```

It still occupies the full 300 × 150, now without the border. An iframe with
no source loads `about:blank` — a real, empty document — so the window is
there and the view through it is blank.

Note `prop.src` is an empty string rather than `about:blank`: the property
reflects the attribute, and the attribute was never set.

:::keypoints
- An iframe is a window onto another document, with its own URL, stylesheet and layout.
- Its default box is 300 × 150 plus a 2px `inset` border each side — and the border counts.
- A cross-origin iframe cannot size itself, because reading the child's height is what the boundary forbids.
- A responsive embed is a wrapper with an `aspect-ratio` and an iframe filling it.
- The presence of `sandbox` switches restrictions on; `sandbox=""` is the strictest setting.
- `allow-scripts` with `allow-same-origin` lets untrusted content escape its own sandbox.
:::
