---
title: External stylesheets
description: Link a CSS file, get the path right, and use more than one. What rel and href each do, and which sheet wins when two of them set the same property.
kind: lesson
track: css
block: A · Getting started
order: 5
runtime: css
reviewed: 2027-01-01
answer: A link tag in the head attaches a CSS file — rel names the relationship and href the path. Paths inside the CSS file are resolved against the stylesheet, not the HTML page that linked it. A page may link several sheets, and between equal rules the one linked later wins.
faq:
  - question: Why is rel="stylesheet" needed?
    answer: It tells the browser what the file is for. Without it the file may still be fetched, but none of its rules are applied and nothing is reported.
  - question: Is a url() path relative to the page or the stylesheet?
    answer: To the stylesheet. Move a CSS file into a subfolder and every relative path inside it has to change with it.
  - question: Can one page link several stylesheets?
    answer: Yes. They are read in the order the link tags appear, and between rules of equal weight the later sheet wins.
  - question: Does a stylesheet block the page from rendering?
    answer: Yes. A browser will not paint until it has the CSS, to avoid a flash of unstyled content, so keep the file small and link it in the head.
---

A linked file is the form a real site uses. One download, shared by every page.

## The link tag

```xml index.html
<head>
  <link rel="stylesheet" href="styles.css">
</head>
```

Two attributes do the work. `rel="stylesheet"` says what the file is for, and
`href` says where it is. Leave out `rel` and nothing applies.

It goes in the `<head>`, because the browser will not paint the page until it
has the CSS.

## Paths are relative to the CSS file

```css css/styles.css
.hero {
  /* the browser looks for /images/bg.jpg, not /css/images/bg.jpg */
  background-image: url("../images/bg.jpg");
}
```

A path inside a stylesheet is resolved against **the stylesheet**, not against
the page that linked it.

This catches people out when a CSS file moves into a folder: every relative path
inside it has to change too.

## More than one sheet

```xml index.html
<head>
  <link rel="stylesheet" href="reset.css">
  <link rel="stylesheet" href="layout.css">
  <link rel="stylesheet" href="theme.css">
</head>
```

The browser reads them in the order the tags appear. Between rules of equal
weight, the later sheet wins — so a reset goes first and a theme goes last.

Each one is a separate request, which is why a build step usually bundles them
into a single file before a site ships.

## Why it works

A `<link>` is a relationship, not an instruction to apply something. The same
tag with `rel="icon"` or `rel="preload"` means something entirely different, so
the browser needs `rel` to know this file is a stylesheet at all.

Paths resolve against the stylesheet for the same reason a stylesheet is
shareable: it has to mean the same thing to every page that links it. If
`url("bg.jpg")` resolved against the page, one CSS file would point at different
images depending on which page used it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `<link href="styles.css">` with no `rel` | Nothing is applied and nothing is reported | Add `rel="stylesheet"` |
| A `url()` path written relative to the page | The image 404s silently | Count folders from the CSS file |
| A stylesheet linked at the end of `<body>` | The page can paint unstyled first, then jump | Link it in the `<head>` |
| A theme sheet linked before the reset | The reset undoes the theme | Reset first, theme last |
| Twenty small stylesheets in production | Twenty requests before the page can paint | Bundle them at build time |

:::keypoints
- `rel="stylesheet"` names the relationship; without it nothing applies.
- `href` is the path, resolved from the page.
- Paths **inside** the CSS file are resolved from the stylesheet, not the page.
- Sheets are read in link order, and the later one wins a tie.
- Link in the `<head>`; a stylesheet blocks the first paint by design.
:::
