---
title: Iframes and embedded content
description: An iframe has a fixed default size and an inset border nobody wants. How to make one responsive, what sandbox restricts, and when not to embed at all.
kind: lesson
track: html
block: C · Links, images and embeds
order: 12
runtime: html
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: An iframe embeds a whole separate document with its own origin and its own layout. It defaults to 300 by 150 pixels with a 2px inset border and does not grow to fit its content, so every responsive embed is a wrapper with an aspect ratio and an iframe stretched inside it.
faq:
  - question: Why is my iframe 300 by 150?
    answer: That is the specified default for a replaced element with no size given. An iframe never sizes itself to its content, because the content is a separate document whose height it cannot see across origins.
  - question: How do I make an embed responsive?
    answer: Give a wrapper an aspect-ratio and make the iframe fill it absolutely, or set aspect-ratio on the iframe itself. Both avoid the old padding-top percentage trick.
  - question: What does sandbox do?
    answer: It removes capabilities from the embedded document — scripts, forms, popups, same-origin access — and you add back only what is needed with allow-* tokens.
  - question: Can I read the height of an embedded page?
    answer: Only if it is same-origin. Across origins the browser blocks access, so cross-origin embeds either communicate with postMessage or carry a fixed ratio.
---

An iframe is not an element containing content. It is a *window onto another
document*, with its own URL, its own stylesheet and its own layout. That
separation explains every awkward thing about it, starting with its size.

On this page you will learn:

- where an iframe's default 304 × 154 box comes from
- why a responsive embed needs a ratio rather than a height
- why an iframe can never size itself to its content
- what `sandbox` takes away, and the one combination to avoid

:::syntax
```html
<iframe src="https://example.com/player" title="Example video"
        sandbox="allow-scripts" loading="lazy"></iframe>
```

`src` names the document, `title` names the frame for anyone listing them, and
`sandbox` removes capabilities you then add back one at a time.
:::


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

304 by 154: the specified default of 300 × 150, plus a 2px border on each
side. That border is `inset`, a style from the 1990s that appears in no modern
design. It is included in the measured box, and it is where the extra four
pixels in your layout came from.

The size is not a guess the browser will revise. It is fixed, and it will not
change when the embedded document turns out to be taller.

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

Both wrappers are exactly 337.5px tall. That is the 16/9 ratio applied to a
600px width, with no height chosen by anybody. The iframes fill them exactly,
borderless.

Each needed one extra declaration to get there, and that is the point.

Left alone, an iframe is `display: inline`. So it sits on a text baseline, and
the line box reserves room below it for the font's descenders. The wrapper
comes out a few pixels taller than its own aspect ratio. It is the same
mysterious gap that appears under an image.

The size of that gap depends on the metrics of the installed font, not on
CSS, so this page will not put a number on it. Two declarations remove it
completely: `display: block` on the iframe, or `line-height: 0` on the
wrapper.

This whole approach replaces the old technique of a wrapper with
`padding-top: 56.25%` and an absolutely positioned iframe. `aspect-ratio` does
the same job in one declaration and is supported everywhere now.

| Attribute | Does | Worth knowing |
| --- | --- | --- |
| `src` | The document to show | With neither `src` nor `srcdoc` it loads `about:blank` and still takes up the full box |
| `srcdoc` | Inline markup instead of a URL | Wins over `src` when both are present |
| `title` | Names the frame | **Required in practice** — without it the frame is announced as just "frame" |
| `sandbox` | Removes capabilities | Present means restricted; `sandbox=""` is the *most* restrictive setting |
| `allow` | Grants permissions such as camera or fullscreen | Separate from `sandbox`, and separately denied by default |
| `loading="lazy"` | Defers loading until it is near the viewport | The single cheapest win on a page with embeds |
| `referrerpolicy` | Controls what the embedded origin is told | Useful when the URL itself is sensitive |

| `sandbox` token | Gives back |
| --- | --- |
| `allow-scripts` | Running JavaScript |
| `allow-forms` | Submitting forms |
| `allow-same-origin` | Its own origin, so cookies and storage |
| `allow-popups` | Opening new windows |
| `allow-top-navigation` | Navigating the page that contains it |

## sandbox removes capabilities, and you add back what you need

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

With a `sandbox` attribute present, the embedded document loses scripting,
forms, popups, top-level navigation and its own origin. Each `allow-` token
returns one capability. The important detail is that an empty
`sandbox=""` is the most restrictive setting, not the least — the attribute
being present is what switches the restrictions on.

One combination deserves a warning: `sandbox="allow-scripts allow-same-origin"`
on content from your own origin gives the embedded page enough to remove its
own sandbox attribute. If you are embedding something untrusted, do not grant
both.

## Why it works

The iframe's separation is the point of it. The embedded document gets its own
browsing context: its own DOM, its own JavaScript global, its own stylesheet.
When it comes from a different origin, it also gets a hard security boundary
the parent cannot see through.

That boundary is why an iframe cannot size itself. To grow to fit its content,
the parent would have to read the child's height. Across origins, reading
anything is exactly what the boundary forbids.

There is no clever CSS for this, and there never will be. You get three
choices: a fixed ratio, a fixed height, or the embedded page sending its
height out with `postMessage` while the parent listens.

The 300 × 150 default comes from the general rule for replaced elements with
no intrinsic size. An image has an intrinsic size, which is its file. An
iframe does not, so the specification hands it a concrete fallback and layout
is always defined.

The `inset` border is pure history. `<iframe>` arrived as a sunken frame, and
the default has never changed, because changing it would reflow every old
page on the web.

Finally, the cost. An embed is a second document: its own HTML, CSS,
JavaScript and often its own tracking, and it competes with your page for
bandwidth and main-thread time. One video embed can outweigh everything else
on a page. A static thumbnail that swaps itself for the real embed on click is
not a trick, it is usually the correct design.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Setting only a height | It is correct at exactly one window width and wrong at every other | Give the wrapper an `aspect-ratio` so the height follows the width |
| Forgetting `title` | The frame is announced as "frame", and three of them cannot be told apart | Give every iframe a `title` that names its content |
| Leaving the default border | 2px of `inset` border on each side, counted in the measured box | `border: 0` |
| `allow-scripts` with `allow-same-origin` on untrusted content | Together they let the embedded page remove its own sandbox attribute | Never grant both to anything untrusted |
| Expecting the embed to grow to fit its content | Across origins the parent cannot read the child's height, by design | Use a ratio, a fixed height, or `postMessage` |
| Embedding a video on a page that must be fast | A single embed can outweigh every other asset on the page | Show a static thumbnail and swap it for the embed on click |

:::note
A few stray pixels under an embed are almost always the baseline gap. Reach
for `display: block` on the iframe before you start adjusting heights.
:::

## Practice

**What does an iframe with no `src` and no `srcdoc` display?** Predict whether
it is empty space or nothing at all.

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
there and the view through it is blank. Note `prop.src` is an empty string
rather than `about:blank`: the property reflects the attribute, and the
attribute was never set.

:::keypoints
- An iframe is a window onto another document, with its own URL, stylesheet and layout.
- Its default box is 300 × 150 plus a 2px `inset` border on each side — and the border counts.
- A cross-origin iframe cannot size itself, because reading the child's height is exactly what the boundary forbids.
- A responsive embed is a wrapper with an `aspect-ratio` and an iframe filling it.
- The presence of `sandbox` switches restrictions on; `sandbox=""` is the strictest setting, not the loosest.
- `allow-scripts` together with `allow-same-origin` lets untrusted content escape its own sandbox.
:::
