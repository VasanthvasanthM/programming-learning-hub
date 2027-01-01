---
title: Links, and what makes one a link
description: An anchor without an href is not a link at all — not blue, not underlined, not focusable. What the href really becomes, and when to open a new tab.
kind: lesson
track: html
block: D · Links, images and embeds
order: 200
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: The href attribute is what makes an anchor a link. Without it the element is still an a, but it gets no link styling, no pointer cursor, no keyboard focus and no role, so it cannot be reached or activated by anyone navigating without a mouse.
faq:
  - question: Is an a without href ever useful?
    answer: Only as a placeholder in a template that will receive one. As something to click it is broken for keyboard and screen-reader users, so use a button instead.
  - question: Should links open in a new tab?
    answer: Rarely. It takes the back button away from the reader. When you must, say so in the link text, because nothing else warns a screen-reader user.
  - question: Do I still need rel="noopener" with target="_blank"?
    answer: Browsers have implied it since 2021, so it is no longer load-bearing. Writing it costs nothing and still protects readers on older browsers.
  - question: What is the difference between href="#" and href="#top"?
    answer: Both scroll. A bare # goes to the top of the document; #top matches an element with that id, or falls back to the top if none exists.
---

One attribute decides whether an anchor is a link.

```html index.html
<a href="/html/lists/" data-label="a with href" data-measure="color,text-decoration-line,cursor,focusable">A real link</a>
<a data-label="a without href" data-measure="color,text-decoration-line,cursor,focusable">Not a link</a>
```

```output
element        | property             | value
---------------+----------------------+---------------
a with href    | color                | rgb(0, 0, 238)
a with href    | text-decoration-line | underline
a with href    | cursor               | pointer
a with href    | focusable            | yes
a without href | color                | rgb(0, 0, 0)
a without href | text-decoration-line | none
a without href | cursor               | auto
a without href | focusable            | no
```

No blue, no underline, no pointer — and, the part that matters, **no
focus**. A keyboard user tabs straight past it and a screen reader does not
announce it as a link, because it is not one.

Every "clickable" element that only works with a mouse is some version of
this.

## The scheme decides what a click means

```html index.html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Parts of a URL</title>
<base href="https://example.com/orders/"></head>
<body>
  <a href="#section-two" data-measure="prop.protocol,prop.hash">Jump down</a>
  <a href="/help" data-measure="prop.protocol,prop.pathname">Help</a>
  <a href="mailto:hello@example.com" data-measure="prop.protocol,prop.pathname">Email us</a>
  <a href="tel:+15550100" data-measure="prop.protocol">Call us</a>
</body>
</html>
```

```output
element | property      | value
--------+---------------+------------------
a       | prop.protocol | https:
a       | prop.hash     | #section-two
a       | prop.protocol | https:
a       | prop.pathname | /help
a       | prop.protocol | mailto:
a       | prop.pathname | hello@example.com
a       | prop.protocol | tel:
```

A fragment is not a separate kind of link: both of the first two resolved
against the page's own origin, and one simply carries a `hash`.

`mailto:` and `tel:` hand off to another application entirely, which is also
why a typo like `mail:` does nothing. An unknown scheme is not an error.
[File paths](/html/file-paths/) covers how the rest of the URL is resolved.

| Attribute | Does | Worth knowing |
| --- | --- | --- |
| `href` | Makes it a link, and says where to | Without it there is no link, no focus and no role |
| `target="_blank"` | Opens in a new tab | Takes the back button away; say so in the link text |
| `rel="noopener"` | Stops the new tab reaching `window.opener` | Implied since 2021, so no longer load-bearing |
| `rel="noreferrer"` | Also withholds the referrer | When the destination should not know where the reader came from |
| `rel="nofollow"` | Tells crawlers not to pass ranking | For untrusted or paid links |
| `download` | Saves the target instead of navigating | Same-origin only; ignored across origins |

## An anchor may contain blocks

```html index.html
<a href="/html/tables/" data-measure="display,children">
  <h3>Tables for data</h3>
  <p>Rows, columns and the row group you never wrote.</p>
</a>
```

```output
element | property | value
--------+----------+-------
a       | display  | inline
a       | children | h3 p
```

Valid, and it is how a fully clickable card is built. Note `display` is
still `inline` — the anchor did not become a block, it only contains them,
which is why such a card usually needs `display: block` to behave.

The one rule: an anchor may not contain another anchor, or any other
interactive element.

## Why it works

A link is a *navigation* control: activating it replaces the document or
moves within it. Every default follows from that one purpose.

The underline exists because a link must be distinguishable without relying
on colour alone. Remove it and keep only a colour change, and the link
disappears for a reader who cannot separate those two hues.

Focusability is the part people remove by accident. The browser makes an
anchor focusable *because* it has an `href`. The same attribute gives it the
`link` role, a place in the tab order and activation by Enter. Strip the
`href` and all three go together, silently.

`target="_blank"` deserves its reputation: it removes the back button, the
control readers use most, and warns nobody who cannot see a new tab appear.
The test is whether leaving would lose the reader's work.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `<a>` with no `href` used as a button | Not focusable, not announced, mouse-only | Use `<button>` |
| Removing the underline, keeping only colour | Readers who cannot separate the hues lose every link | Keep the underline, or replace it with something that is not colour |
| `target="_blank"` on internal links | Breaks the back button inside your own site | Same tab unless leaving would lose work |
| Link text that says "click here" | A screen reader can list every link; twelve saying "here" name nothing | Describe the destination |
| Writing `mail:` or another near-miss scheme | Nothing happens, silently | `mailto:`, `tel:`, `https:` |

:::warning
Nothing warns you about a missing `href`, because a mouse user cannot tell
the difference. Test it with the Tab key, not the pointer.
:::

## Practice

**What does an empty `href` point to?** An empty string is not the same as
a missing attribute.

```html index.html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Empty href</title>
<base href="https://example.com/docs/page.html"></head>
<body>
  <a href="" data-label="empty href" data-measure="attr.href,prop.href,focusable">Reload?</a>
  <a data-label="no href at all" data-measure="attr.href,prop.href,focusable">Nothing</a>
</body>
</html>
```

```output
element        | property  | value
---------------+-----------+-----------------------------------
empty href     | attr.href | (empty string)
empty href     | prop.href | https://example.com/docs/page.html
empty href     | focusable | yes
no href at all | attr.href | (absent)
no href at all | prop.href | (empty string)
no href at all | focusable | no
```

An empty `href` resolves to the current document, so the link is real,
focusable, and reloads the page. A missing one resolves to nothing. One is a
link to here; the other is not a link.

:::keypoints
- `href` is what makes an anchor a link: without it there is no colour, no pointer, no focus and no role.
- `prop.href` is absolute, `attr.href` is the text you typed.
- An empty `href` is a real link to the current document; a missing one is not a link at all.
- The scheme decides what a click means, which is why `mailto:` hands off and `mail:` does nothing.
- An anchor may contain blocks — that is how a clickable card is built — but never another interactive element.
- `target="_blank"` removes the back button, so the test is whether leaving would lose the reader's work.
:::
