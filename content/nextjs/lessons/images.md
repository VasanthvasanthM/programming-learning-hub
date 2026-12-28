---
title: Images
description: What next/image actually renders, why width and height are required, and how the priority prop changes both the loading attribute and the document head.
kind: lesson
track: nextjs
block: E · Production
order: 52
runtime: nextjs
version: Next.js 16.5.3
tested: yes
reviewed: 2026-12-27
answer: "next/image renders an ordinary img tag with a generated srcset pointing at Next's optimiser. Width and height are required so the browser can reserve space before the file arrives, which is what stops the page jumping as images load."
faq:
  - question: Why are width and height required?
    answer: So the browser can reserve the right space before the image loads. Without them the page reflows when each file arrives, which is the layout shift the component exists to prevent.
  - question: What does priority do?
    answer: It removes the lazy loading attribute and adds a preload link to the head, so the browser starts fetching immediately. Use it only for an image that is visible without scrolling.
  - question: Do the width and height have to match the file?
    answer: They set the aspect ratio and the layout box, not the delivered pixels. The optimiser serves a size that suits the device, which is why the srcset has several entries.
  - question: Can I use a plain img tag instead?
    answer: Yes, and nothing breaks. You lose the generated srcset, the automatic lazy loading and the format conversion, and you take responsibility for reserving the space.
---

`next/image` renders a normal `<img>` with a generated `srcset`.

The `src` points at Next's optimiser, not at your file.

:::syntax
```tsx
import Image from 'next/image';

<Image src="/hero.png" alt="A hero" width={800} height={400} />
```

`src`, `alt`, `width` and `height` are all required.
:::

## Example

Two images: one marked `priority`, one not.

```next
// file: app/page.tsx
import Image from 'next/image';

export default function Page() {
  return (
    <main>
      <Image src="/hero.png" alt="A hero" width={800} height={400} priority />
      <Image src="/thumb.png" alt="A thumbnail" width={200} height={100} />
    </main>
  );
}
```

```output
<link rel="preload" as="image" imageSrcSet="/_next/image?url=%2Fhero.png&amp;w=828&amp;q=75 1x, /_next/image?url=%2Fhero.png&amp;w=1920&amp;q=75 2x"/><main><img alt="A hero" width="800" height="400" decoding="async" data-nimg="1" style="color:transparent" srcSet="/_next/image?url=%2Fhero.png&amp;w=828&amp;q=75 1x, /_next/image?url=%2Fhero.png&amp;w=1920&amp;q=75 2x" src="/_next/image?url=%2Fhero.png&amp;w=1920&amp;q=75"/><img alt="A thumbnail" loading="lazy" width="200" height="100" decoding="async" data-nimg="1" style="color:transparent" srcSet="/_next/image?url=%2Fthumb.png&amp;w=256&amp;q=75 1x, /_next/image?url=%2Fthumb.png&amp;w=640&amp;q=75 2x" src="/_next/image?url=%2Fthumb.png&amp;w=640&amp;q=75"/></main>
```

### Example explained

Compare the two `<img>` tags closely.

| | hero (`priority`) | thumbnail |
| --- | --- | --- |
| `loading` | absent | `lazy` |
| Preload link in the head | yes | no |
| `srcset` widths | 828 and 1920 | 256 and 640 |
| `quality` | `q=75` | `q=75` |

- The `src` is `/_next/image?url=…&w=…&q=75`, the optimiser endpoint.
- The widths are chosen from the `width` you gave: `200` asks for 256 and 640.
- `style="color:transparent"` hides the broken-image glyph before the file
  arrives.
- `decoding="async"` and `data-nimg="1"` are added to every one.

On this page you will learn:

- what the component really renders
- why the two size props are required
- what `priority` changes
- when a plain `<img>` is the better choice

## Why width and height are required

The browser needs to reserve space before the bytes arrive. Without the two
numbers it cannot, so the page jumps as each image loads.

```text
no dimensions:   text, text, [image arrives] -> everything below moves down
dimensions:      text, text, [reserved box]  -> the image fills its own space
```

They describe the **layout box**, not the file. The optimiser serves whatever
size fits the device, which is what the `srcset` entries are for.

| Prop | What it controls |
| --- | --- |
| `width`, `height` | the layout box and the aspect ratio |
| `sizes` | which `srcset` entry the browser picks |
| `quality` | the `q=` value, default 75 |
| `fill` | fills the parent instead; no width or height |

:::note
With `fill` the parent must be positioned and the image needs `sizes`. That is
the one case where the two size props are not given.
:::

## What priority changes

Exactly two things, both visible in the output above:

1. `loading="lazy"` is **not** written.
2. A `<link rel="preload" as="image">` is added to the head.

So the browser starts fetching before it reaches the tag.

| Use `priority` for | Do not use it for |
| --- | --- |
| The image above the fold | anything below the fold |
| A hero or a product photo | a gallery of thumbnails |
| One, occasionally two, per page | every image |

Marking everything `priority` means nothing is prioritised, and every preload
competes with the page's own scripts.

## When a plain img is better

| Case | Use |
| --- | --- |
| A photo or screenshot you control | `next/image` |
| An SVG icon | plain `<img>` or inline SVG |
| An image from a host you cannot configure | plain `<img>` |
| A background that must be CSS | `background-image` |

An SVG gains nothing from the optimiser: it is already small and already
resolution-independent.

## Why it works

The component renders an `<img>` and rewrites the `src` to point at a resizing
endpoint.

```text
<Image src="/hero.png" width={800} />
  ->  src = /_next/image?url=%2Fhero.png&w=1920&q=75
  ->  srcset with a 1x and a 2x entry
```

That explains everything on this page:

- **The widths come from your `width`.** Next picks candidate sizes around it
  rather than serving the original.
- **The format is negotiated.** The optimiser reads the request's `Accept`
  header and can answer with WebP or AVIF from the same URL.
- **Lazy loading is the default**, because most images are below the fold, and
  `priority` is the opt-out.
- **The preload link is in the head**, which is why a `priority` image begins
  downloading before the browser has parsed the body.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Omitting `width` and `height` | the build fails, or the layout jumps | give both, or use `fill` |
| `priority` on every image | nothing is prioritised, preloads compete | one per page |
| Expecting the original file at `src` | it is the optimiser URL | that is the point of the component |
| An external domain with no config | the request is refused | add it to `images.remotePatterns` |
| `fill` without a positioned parent | the image collapses or overflows | position the parent |
| `next/image` for an icon-sized SVG | needless optimiser traffic | plain `<img>` |

## Practice

<details><summary>Build a hero and a three-image gallery, loading only the hero eagerly.</summary>

```next
// file: app/page.tsx
import Image from 'next/image';

const gallery = ['one', 'two', 'three'];

export default function Page() {
  return (
    <main>
      <Image src="/hero.jpg" alt="The shop front" width={1200} height={600} priority />
      <ul>
        {gallery.map((name) => (
          <li key={name}>
            <Image src={`/${name}.jpg`} alt={name} width={300} height={200} />
          </li>
        ))}
      </ul>
    </main>
  );
}
```

```output
<link rel="preload" as="image" imageSrcSet="/_next/image?url=%2Fhero.jpg&amp;w=1200&amp;q=75 1x, /_next/image?url=%2Fhero.jpg&amp;w=3840&amp;q=75 2x"/><main><img alt="The shop front" width="1200" height="600" decoding="async" data-nimg="1" style="color:transparent" srcSet="/_next/image?url=%2Fhero.jpg&amp;w=1200&amp;q=75 1x, /_next/image?url=%2Fhero.jpg&amp;w=3840&amp;q=75 2x" src="/_next/image?url=%2Fhero.jpg&amp;w=3840&amp;q=75"/><ul><li><img alt="one" loading="lazy" width="300" height="200" decoding="async" data-nimg="1" style="color:transparent" srcSet="/_next/image?url=%2Fone.jpg&amp;w=384&amp;q=75 1x, /_next/image?url=%2Fone.jpg&amp;w=640&amp;q=75 2x" src="/_next/image?url=%2Fone.jpg&amp;w=640&amp;q=75"/></li><li><img alt="two" loading="lazy" width="300" height="200" decoding="async" data-nimg="1" style="color:transparent" srcSet="/_next/image?url=%2Ftwo.jpg&amp;w=384&amp;q=75 1x, /_next/image?url=%2Ftwo.jpg&amp;w=640&amp;q=75 2x" src="/_next/image?url=%2Ftwo.jpg&amp;w=640&amp;q=75"/></li><li><img alt="three" loading="lazy" width="300" height="200" decoding="async" data-nimg="1" style="color:transparent" srcSet="/_next/image?url=%2Fthree.jpg&amp;w=384&amp;q=75 1x, /_next/image?url=%2Fthree.jpg&amp;w=640&amp;q=75 2x" src="/_next/image?url=%2Fthree.jpg&amp;w=640&amp;q=75"/></li></ul></main>
```

One preload link, for the hero. The three gallery images are `loading="lazy"`
and each got a `srcset` sized around 300 rather than 1200.

</details>

:::keypoints
- `next/image` renders an `<img>` whose `src` is Next's optimiser endpoint.
- `width` and `height` set the layout box and stop the page jumping.
- The `srcset` widths are chosen from the `width` you declared.
- `priority` removes `loading="lazy"` and adds a preload link to the head.
- Use `priority` for one above-the-fold image, not for a gallery.
- An SVG or an unconfigurable remote host is better served by a plain `<img>`.
:::
