---
title: Attribute selectors
description: Match an element by an attribute it carries or by part of that attribute's value. The four operators shown side by side, each one measured in Chrome.
kind: lesson
track: css
block: B · Selectors and the cascade
order: 7
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: Square brackets match on an attribute. [required] matches any element carrying it, [type="email"] matches an exact value, and the three substring operators match the start (^=), the end ($=) or anywhere inside ($=) the value. They weigh the same as a class.
faq:
  - question: How much specificity does an attribute selector carry?
    answer: The same as a class — 0-1-0. So [type="email"] and .email are equally strong, and whichever comes later wins.
  - question: What is the difference between ^= and *=?
    answer: The caret matches the start of the value and the star matches anywhere inside it. There is also a dollar for the end.
  - question: Are attribute values case-sensitive?
    answer: In HTML the attribute name is not, but the value usually is. Add an i before the closing bracket to match the value case-insensitively.
  - question: Can I select an element that has no such attribute?
    answer: Yes, with :not(). Writing a:not([href]) matches anchors with no href, which are the ones that are not links at all.
---

Square brackets select on an attribute rather than a tag or a class.

## The three substring operators

```html index.html
<style>
  a { color: rgb(80, 80, 80); }
  a[href^="https://"] { color: rgb(0, 120, 0); }
  a[href$=".pdf"] { font-weight: 700; }
  a[href*="docs"] { font-style: italic; }
</style>
<a href="https://example.com/" data-label="^= starts with https" data-measure="color">external</a>
<a href="/files/report.pdf" data-label="$= ends with .pdf" data-measure="color,font-weight">pdf</a>
<a href="/docs/intro/" data-label="*= contains docs" data-measure="font-style">docs</a>
<a href="/about/" data-label="matches none of them" data-measure="color,font-weight,font-style">plain</a>
```

```output
element              | property    | value
---------------------+-------------+----------------
^= starts with https | color       | rgb(0, 120, 0)
$= ends with .pdf    | color       | rgb(80, 80, 80)
$= ends with .pdf    | font-weight | 700
*= contains docs     | font-style  | italic
matches none of them | color       | rgb(80, 80, 80)
matches none of them | font-weight | 400
matches none of them | font-style  | normal
```

Three operators, three different links styled, and a fourth link that matches
none of them.

`^=` is the start, `$=` is the end, `*=` is anywhere inside. Marking every
external link and every PDF takes no extra classes in the markup.

## Presence and exact value

```html index.html
<style>
  input { border: 1px solid rgb(150, 150, 150); }
  input[type="email"] { border-color: rgb(0, 90, 200); }
  input[required] { background-color: rgb(255, 240, 240); }
</style>
<input type="email" data-label="type=email" data-measure="border-top-color,background-color">
<input type="text" data-label="type=text" data-measure="border-top-color,background-color">
<input type="text" required data-label="type=text, required" data-measure="border-top-color,background-color">
```

```output
element             | property         | value
--------------------+------------------+-------------------
type=email          | border-top-color | rgb(0, 90, 200)
type=email          | background-color | rgb(255, 255, 255)
type=text           | border-top-color | rgb(150, 150, 150)
type=text           | background-color | rgb(255, 255, 255)
type=text, required | border-top-color | rgb(150, 150, 150)
type=text, required | background-color | rgb(255, 240, 240)
```

`[required]` needs no value — it matches any element carrying the attribute at
all. `[type="email"]` matches one exact value.

Three inputs, three different results, and not a class between them.

:::syntax
```css
[disabled]              { }  /* has the attribute          */
[type="email"]          { }  /* exactly this value         */
[href^="https://"]      { }  /* value starts with          */
[href$=".pdf"]          { }  /* value ends with            */
[href*="docs"]          { }  /* value contains             */
[lang|="en"]            { }  /* "en", or "en-" plus more   */
[class~="card"]         { }  /* one word in a space list   */
[href$=".PDF" i]        { }  /* case-insensitive value     */
```
:::

## Why it works

An attribute selector weighs **0-1-0** — the same as a class. That is the part
people misjudge. `[type="email"]` is not weaker than `.email` for being more
specific-looking, and between the two the later one wins.

The operators work on the attribute's value as a **string**, with two
exceptions. `|=` is built for language subtags, so it matches `en` and anything
starting `en-`. `~=` treats the value as a space-separated list, which is how
`[class~="card"]` matches one word of a multi-class attribute rather than the
whole string.

Values are matched case-sensitively, because an attribute value can be anything.
The `i` flag before the closing bracket turns that off, which is what you want
for a file extension somebody may have typed in capitals.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `[href^=https://]` unquoted | The colon and slashes break the selector | Quote any value that is not a plain word |
| `[href$=".pdf"]` against `REPORT.PDF` | No match; the value is case-sensitive | Add the `i` flag: `[href$=".pdf" i]` |
| `[class="card"]` for one class | Matches only `class="card"` exactly, not `"card wide"` | `[class~="card"]`, or just `.card` |
| Expecting it to outrank a class | It does not; both are 0-1-0 | Order decides, or raise the weight deliberately |
| `a[href*="docs"]` to catch a section | Also matches `/mydocsbackup/` | Anchor it with `^=` where you can |

:::keypoints
- `[attr]` matches presence, `[attr="value"]` matches an exact value.
- `^=` start, `$=` end, `*=` anywhere inside.
- `~=` matches one word of a space-separated list; `|=` handles language subtags.
- An attribute selector weighs the same as a class, 0-1-0.
- Values are case-sensitive until you add the `i` flag.
:::
