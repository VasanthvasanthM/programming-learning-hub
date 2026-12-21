---
title: Links, and what makes one a link
description: An anchor without an href is not a link at all — not blue, not underlined, not focusable. What the href really becomes, and when to open a new tab.
kind: lesson
track: html
block: C · Links, images and embeds
order: 9
runtime: html
version: Chrome 159
tested: yes
reviewed: 2026-12-21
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

One attribute decides whether an anchor is a link, and the difference is
larger than it looks.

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

Without `href` there is no blue, no underline, no pointer cursor, and —
the part that matters — **no focus**. A keyboard user tabbing through the page
goes straight past it, and a screen reader does not announce it as a link,
because it is not one. Every "clickable" element that only works with a mouse
is some version of this.

## href is resolved, not stored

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

The DOM parses a URL into parts, and the first two links show why a fragment
is not a separate kind of link: both resolved against the page's own origin,
and the only difference is that one carries a `hash`. `protocol` is how the
browser decides what a click means — `mailto:` and `tel:` hand off to another
application entirely. This is also why a typo such as `mail:` silently does
nothing useful: it is an unknown scheme, not an error.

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

This is valid, and it is how a card that is entirely clickable is built. Note
the `display` value is still `inline` — the anchor itself did not become a
block, it just contains them, which is why such a card usually needs
`display: block` to behave.

The one rule: an anchor may not contain another anchor, or any other
interactive element. A link inside a link cannot be activated unambiguously.

## Why it works

A link is a *navigation* control: activating it replaces the document, or
moves within it. That single purpose is what every default follows from.

The underline and the colour exist because a link must be distinguishable
without relying on colour alone — which is why removing the underline and
keeping only a colour change is a contrast failure for a reader who cannot
separate those two hues. If you remove the underline, replace it with
something else that is not colour.

Focusability is the part people remove by accident. The browser makes an
anchor focusable *because* it has an `href`: that is what gives it the `link`
role, a place in the tab order and activation by the Enter key. Strip the
`href` and all three go together. Nothing warns you, because a mouse user
cannot tell.

`target="_blank"` deserves its reputation. It takes away the back button,
which is the control readers use most, and it gives no indication to anyone
who cannot see a new tab appear. There are legitimate uses — a reference
opened beside a form the reader is halfway through filling in — and the test
is whether leaving would lose work.

## Common mistakes

**Using `<a>` with no `href` as a button.** Not focusable, not announced, not
activatable by keyboard. Use `<button>`; that is what it is for.

**Removing the underline and keeping only colour.** Readers who cannot
distinguish the two colours lose every link on the page.

**`target="_blank"` on internal links.** It breaks the back button inside your
own site, where the reader is most likely to want it.

**Link text that says "click here".** A screen reader can list every link on a
page; a list of twelve entries saying "here" is not a list of anything.

## Practice

**What does an empty `href` point to?** Predict it before reading — an empty
string is not the same as a missing attribute.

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
focusable, and reloads the page when activated. A missing `href` resolves to
nothing, and `prop.href` is an empty string. One is a link to here; the other
is not a link.
