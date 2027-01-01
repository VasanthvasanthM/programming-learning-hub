---
title: Structural pseudo-classes
description: Select an element by its position among its siblings. first-child, last-child and the nth-child formula, each one measured across a four-item list.
kind: lesson
track: css
block: B · Selectors and the cascade
order: 8
runtime: css
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A structural pseudo-class matches an element by its position among its siblings, not by anything in its markup. first-child and last-child take the ends, nth-child takes a number, the keywords odd and even, or an an+b formula. nth-of-type counts only siblings of the same tag.
faq:
  - question: What is the difference between nth-child and nth-of-type?
    answer: nth-child counts every sibling, whatever its tag. nth-of-type counts only siblings with the same tag, which is why p:first-of-type works where p:first-child often matches nothing.
  - question: Why does p:first-child match nothing in my card?
    answer: Because a heading comes first. p:first-child means a paragraph that is also the first child, and the first child is the heading. Use p:first-of-type.
  - question: How do I select every third item?
    answer: nth-child(3n). The formula an+b counts from one, so 3n gives 3, 6, 9 and 3n+1 gives 1, 4, 7.
  - question: Can I count from the end?
    answer: Yes, with nth-last-child, which takes the same formula but counts backwards from the last sibling.
---

These select by **position**, not by anything written in the markup.

## Position among siblings

```html index.html
<style>
  li { color: rgb(80, 80, 80); }
  li:first-child { color: rgb(0, 120, 0); }
  li:last-child { color: rgb(180, 0, 0); }
  li:nth-child(2) { font-weight: 700; }
  li:nth-child(odd) { font-style: italic; }
</style>
<ul>
  <li data-label="item 1" data-measure="color,font-style">One</li>
  <li data-label="item 2" data-measure="color,font-weight,font-style">Two</li>
  <li data-label="item 3" data-measure="color,font-style">Three</li>
  <li data-label="item 4" data-measure="color,font-style">Four</li>
</ul>
```

```output
element | property    | value
--------+-------------+----------------
item 1  | color       | rgb(0, 120, 0)
item 1  | font-style  | italic
item 2  | color       | rgb(80, 80, 80)
item 2  | font-weight | 700
item 2  | font-style  | normal
item 3  | color       | rgb(80, 80, 80)
item 3  | font-style  | italic
item 4  | color       | rgb(180, 0, 0)
item 4  | font-style  | normal
```

Four items, four different results, from four rules and no classes.

`odd` caught items 1 and 3. `nth-child(2)` caught only the second. The ends went
green and red.

## The nth-child formula

:::syntax
```css
li:nth-child(3)        { }  /* the third                  */
li:nth-child(odd)      { }  /* 1, 3, 5 — same as 2n+1     */
li:nth-child(even)     { }  /* 2, 4, 6 — same as 2n       */
li:nth-child(3n)       { }  /* every third: 3, 6, 9       */
li:nth-child(3n+1)     { }  /* 1, 4, 7                    */
li:nth-child(-n+3)     { }  /* the first three            */
li:nth-last-child(2)   { }  /* second from the end        */
li:nth-child(2 of .x)  { }  /* the second item having .x  */
```

`n` counts 0, 1, 2, 3 and upwards, and positions are numbered from one.
:::

The one worth memorising is `-n+3`, which is how you take "the first three" —
substituting 0, 1, 2 for `n` gives 3, 2, 1.

## Why it works

These pseudo-classes ask the **parent** about its children, which makes them the
only selectors whose result changes when a sibling is added or removed. Insert
one element and every `nth-child` match after it shifts.

That is also the source of the most common surprise on this page.
`p:first-child` does not mean "the first paragraph" — it means "a `p` that is
also the first child". If a heading comes first, nothing matches, because the
first child is the `h2` and it is not a `p`.

`nth-of-type` fixes that by counting only siblings with the same tag, so
`p:first-of-type` finds the first paragraph wherever it sits. Reach for `-child`
when position in the container matters and `-of-type` when you mean "the first
one of these".

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `p:first-child` for "the first paragraph" | Matches nothing when a heading comes first | `p:first-of-type` |
| `nth-child(3n)` expecting 0, 3, 6 | Positions count from one, so you get 3, 6, 9 | Use `3n+1` for 1, 4, 7 |
| Striping a table with `nth-child(even)` | A hidden row shifts the whole pattern | `nth-child(even of :not([hidden]))` |
| Relying on position for meaning | Reordering the markup silently restyles it | Use a class where the meaning matters |

:::keypoints
- These match on position among siblings, not on the markup itself.
- `nth-child` counts every sibling; `nth-of-type` counts only the same tag.
- `p:first-child` is not "the first paragraph" — that is `p:first-of-type`.
- The formula is `an+b`, counting from one; `-n+3` takes the first three.
- Adding a sibling changes every match after it.
:::
