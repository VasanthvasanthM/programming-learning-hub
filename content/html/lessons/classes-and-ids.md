---
title: Classes and ids, and which one wins
description: A class labels any number of elements, an id names exactly one. What each is really for, how two classes combine, and why an id beats a class in CSS.
kind: lesson
track: html
block: C · Structure that means something
order: 140
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A class is a label you can put on any number of elements, and one element can carry several at once. An id names a single element and must not be repeated anywhere in the document. Both are hooks for CSS and JavaScript, and an id selector outranks a class selector when the two set the same property.
faq:
  - question: How many classes can one element have?
    answer: As many as you need, separated by spaces. They combine, and the order you write them in is not what decides which rule wins when two disagree.
  - question: Can two elements share an id?
    answer: The document is invalid if they do. CSS still styles both, but a JavaScript lookup by id returns only the first, so the second becomes unreachable with nothing to warn you.
  - question: Should I style with ids or with classes?
    answer: Classes, nearly always. An id is more specific, so overriding it later needs an even more specific selector, and that escalation is how a stylesheet becomes unmanageable.
  - question: What are ids genuinely for?
    answer: Naming one thing so something else can point at it — a link target after the hash in a URL, the for attribute of a label, and the aria attributes that reference another element.
---

A class is a label. Put the same one on as many elements as you like.

```html index.html
<style>.tag { color: rgb(0, 0, 200); }</style>
<p class="tag" data-measure="color">A paragraph</p>
<span class="tag" data-measure="color">A span</span>
<li class="tag" data-measure="color">A list item</li>
<p data-measure="color">No class</p>
```

```output
element  | property | value
---------+----------+---------------
p.tag    | color    | rgb(0, 0, 200)
span.tag | color    | rgb(0, 0, 200)
li.tag   | color    | rgb(0, 0, 200)
p        | color    | rgb(0, 0, 0)
```

Three different elements, one rule, same colour. The fourth has no class and
keeps the default. The class does not care what the element is.

## Classes combine

```html index.html
<style>
  .card { padding: 10px; }
  .wide { width: 400px; }
</style>
<div class="card wide" data-measure="padding-top,width,rect.width"></div>
```

```output
element       | property    | value
--------------+-------------+------
div.card.wide | padding-top | 10px
div.card.wide | width       | 400px
div.card.wide | rect.width  | 420px
```

One element, two classes, both applied. Separate them with a space and there
is no limit.

Note the last row: `width` is 400px but the box measures 420px, because the
10px of padding sits outside the width on each side. That is the box model,
and it is a CSS subject rather than an HTML one.

## An id names one thing

```html index.html
<style>
  #one { color: rgb(0, 128, 0); }
  .two { color: rgb(200, 0, 0); }
</style>
<p id="one" class="two" data-measure="attr.id,attr.class,color">Which rule wins?</p>
```

```output
element   | property   | value
----------+------------+---------------
p#one.two | attr.id    | one
p#one.two | attr.class | two
p#one.two | color      | rgb(0, 128, 0)
```

Green. The id rule won, and it would have won written first, written last,
or written in another file. Specificity decides, and an id outranks a class.

That is a good reason **not** to style with ids. Winning by default sounds
convenient until you need to override it.

| | `class` | `id` |
| --- | --- | --- |
| How many elements | Any number | Exactly one |
| How many per element | Any number | One |
| Main job | Styling and grouping | Naming a single thing |
| In CSS | `.name` | `#name` |
| Wins a conflict | Loses to an id | Beats a class |

## Why it works

An element name says what a thing *is*. Very often you need to say which
*kind* of it this one is — this article is featured, this button is
dangerous — and no element name can carry that. A class is that second
label, kept out of the element name so both can be true at once.

An id answers a different question: *which one*. A URL ending `#delivery`
has to mean one place in the page, and a label's `for` has to mean one
field. Those only work if the name is unique, which is why the rule exists
even though nothing enforces it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Styling with ids | The rule outranks your classes, so each override needs a heavier selector than the last | Style with classes; keep ids for naming |
| Repeating an id | CSS styles them all, JavaScript finds only the first, and nothing reports it | One id, one element, once per page |
| Class names that describe the look, like `red-text` | The day it turns blue, the name is a lie in every file that uses it | Name what it is: `warning`, `featured` |
| Expecting class order to decide a conflict | `class="a b"` and `class="b a"` behave identically | The stylesheet's order and specificity decide |
| A space inside one name | `class="my class"` is two classes, not one | Join words with a hyphen: `my-class` |

## Practice

**Two elements share an id. What does CSS do?** Predict before reading.

```html index.html
<style>#dup { color: rgb(200, 0, 0); }</style>
<p id="dup" data-label="first dup" data-measure="prop.id,color">One</p>
<p id="dup" data-label="second dup" data-measure="prop.id,color">Two</p>
```

```output
element    | property | value
-----------+----------+---------------
first dup  | prop.id  | dup
first dup  | color    | rgb(200, 0, 0)
second dup | prop.id  | dup
second dup | color    | rgb(200, 0, 0)
```

CSS styled both, without complaint. That is the trap: the page looks right,
so nothing tells you the document is invalid. The damage shows up elsewhere
— a lookup by id in JavaScript hands back the first element only, and the
second one cannot be reached at all.

:::keypoints
- A class labels any number of elements, and an element can carry any number of classes, separated by spaces.
- An id names exactly one element and must appear once in the document.
- An id selector beats a class selector, which is the reason to style with classes and name with ids.
- CSS happily styles duplicate ids, so nothing warns you that the page is invalid.
- Name a class for what the thing is, not for how it currently looks.
:::
