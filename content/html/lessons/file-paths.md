---
title: File paths, and what a relative link resolves to
description: A relative path is worked out from the page's own address, and one missing trailing slash changes the answer. The four forms, each resolved in a browser.
kind: lesson
track: html
block: D · Links, images and embeds
order: 190
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A path that starts with a scheme is absolute and goes exactly where it says. A path starting with a slash is resolved from the site root. Anything else is resolved against the folder holding the current page, where ../ means one folder up. Whether the current address ends in a slash decides what that folder is.
faq:
  - question: Should I use relative or root-relative paths?
    answer: Root-relative for anything shared across the site, such as a logo, because it resolves the same way from every page. Relative paths suit a folder of files that are always moved together.
  - question: Why does my image work on my computer and break on the server?
    answer: Usually capitalisation. Your own filesystem almost certainly ignores case while the server does not, so Photo.PNG and photo.png are one file locally and two files once deployed.
  - question: What happens if I go up past the top of the site?
    answer: Nothing breaks. Extra up-one-level steps are discarded once you reach the root, so the path clamps there rather than failing.
  - question: Do images and links follow the same rules?
    answer: Yes. href and src are resolved identically, and so is every other attribute holding a URL. There is one set of rules for all of them.
---

Four ways to write a path, resolved against a page at
`https://example.com/shop/products/`.

```html index.html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Paths</title>
  <base href="https://example.com/shop/products/">
</head>
<body>
  <a href="shoes.html" data-label="shoes.html" data-measure="prop.href">a</a>
  <a href="./shoes.html" data-label="./shoes.html" data-measure="prop.href">b</a>
  <a href="../about.html" data-label="../about.html" data-measure="prop.href">c</a>
  <a href="/contact.html" data-label="/contact.html" data-measure="prop.href">d</a>
  <a href="https://example.org/help" data-label="https://example.org/help" data-measure="prop.href">e</a>
</body>
</html>
```

```output
element                  | property  | value
-------------------------+-----------+---------------------------------------------
shoes.html               | prop.href | https://example.com/shop/products/shoes.html
./shoes.html             | prop.href | https://example.com/shop/products/shoes.html
../about.html            | prop.href | https://example.com/shop/about.html
/contact.html            | prop.href | https://example.com/contact.html
https://example.org/help | prop.href | https://example.org/help
```

The first two are identical: a bare name and `./` mean the same thing, so
the `./` is decoration. `../` climbed one folder. The leading `/` ignored
the folder entirely and started from the site root.

| You write | Resolved against | Use it for |
| --- | --- | --- |
| `shoes.html` | The current folder | Files that sit beside this page |
| `./shoes.html` | The current folder | The same thing, spelled out |
| `../about.html` | One folder up | A sibling folder |
| `/contact.html` | The site root | Anything shared site-wide |
| `https://example.org/help` | Nothing — it is complete | Another site |

## The trailing slash decides the folder

Same link, same site, one character different in the page's own address.

```html index.html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>No trailing slash</title>
  <base href="https://example.com/shop/products">
</head>
<body>
  <a href="shoes.html" data-label="from .../products" data-measure="prop.href">a</a>
</body>
</html>
```

```output
element           | property  | value
------------------+-----------+------------------------------------
from .../products | prop.href | https://example.com/shop/shoes.html
```

`/shop/products/shoes.html` in the first example. `/shop/shoes.html` here.

Without the trailing slash, `products` is read as a **file**, not a folder,
so the current folder is `/shop/` and the link lands one level higher than
you meant. This is why the same relative link can work on one page of a site
and 404 on another.

## Why it works

A relative path is not a location. It is an instruction for editing the
current address: keep this much, drop that, add this on the end. The browser
resolves it the moment it builds the element, which is why `prop.href` comes
back complete even though you typed four characters.

The trailing-slash rule follows from that. To resolve against "the current
folder" the browser has to decide where the folder name stops, and the only
signal available is the last slash. Everything after it is treated as a file
name and thrown away.

A root-relative path sidesteps the whole calculation, which is exactly why
it is the safer default for anything shared.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `Logo.PNG` in the markup, `logo.png` on disk | Works on your machine, 404 on the server, because servers respect case | Lower-case every filename and match it exactly |
| A relative path in a shared header | Resolves differently on every page it appears on | Use a root-relative `/path` |
| `C:\Users\me\site\photo.jpg` | A path on your disk that nobody else can reach | A relative or root-relative path |
| Backslashes as separators | A backslash is not a path separator in a URL | Forward slashes, always |
| A space in the filename | The URL breaks at the space unless it is encoded | Hyphens instead of spaces |

## Practice

**Two predictions.** Where does a path climb to when it runs out of folders,
and what does an image's `src` resolve to?

```html index.html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Above the root</title>
  <base href="https://example.com/shop/products/">
</head>
<body>
  <a href="../../../../top.html" data-label="four levels up" data-measure="prop.href">a</a>
  <img src="photo.png" alt="" data-label="img src" data-measure="prop.src">
</body>
</html>
```

```output
element        | property  | value
---------------+-----------+--------------------------------------------
four levels up | prop.href | https://example.com/top.html
img src        | prop.src  | https://example.com/shop/products/photo.png
```

Four steps up from a folder two deep, and the result is the root. The extra
steps were discarded rather than treated as an error.

The image proves the second half: `src` resolved by exactly the same rules
as `href`. There is one system here, not one per attribute.

:::keypoints
- A bare name and `./` mean the same thing — the folder holding the current page.
- `../` climbs one folder; climbing past the root stops there instead of failing.
- A leading `/` resolves from the site root and is the safe choice for anything shared.
- Whether the page's own address ends in a slash changes where every relative path lands.
- `href` and `src` resolve identically, and servers care about capitalisation even when your computer does not.
:::
