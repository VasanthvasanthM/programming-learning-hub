---
title: Attributes, and what the browser makes of them
description: An attribute is a name and a value on the start tag. What the browser stores, why a boolean attribute has no value, and the ones every element accepts.
kind: lesson
track: html
block: A · Write your first page
order: 30
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: An attribute is extra information written inside the start tag, as name="value". The browser keeps the text you typed and also builds a property from it, and the two often differ: a short href becomes a full web address. Boolean attributes such as disabled carry no value at all — being there is the value.
faq:
  - question: Do attribute values need quotes?
    answer: Always write them. The rules for when quotes may be left out are narrow, easy to get wrong, and not worth learning when two characters settle it.
  - question: What is the difference between the attribute and the property?
    answer: The attribute is the text you typed and does not change on its own. The property is what the DOM built from it, already resolved and given a type, which is why a relative href comes back as a full address.
  - question: Can I invent my own attributes?
    answer: Yes, as long as the name starts with data-. Any other name risks colliding with an attribute the browser already defines, or adds in a later version.
  - question: Does the order of attributes matter?
    answer: No. Write them in whatever order reads best, because the browser stores them by name rather than by position. Writing the same name twice is the one thing to avoid.
---

An attribute is extra information, written inside the start tag.

```html index.html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Attributes</title>
  <base href="https://example.com/docs/">
</head>
<body>
  <a href="help.html" title="How to get help" data-measure="attr.href,prop.href,attr.title">Help</a>
</body>
</html>
```

```output
element | property   | value
--------+------------+-----------------------------------
a       | attr.href  | help.html
a       | prop.href  | https://example.com/docs/help.html
a       | attr.title | How to get help
```

Two readings of one attribute. `attr.href` is the text you typed.
`prop.href` is what the browser made of it — a complete address. You write
the short form; the browser resolves it.

## Some attributes have no value

```html index.html
<button disabled data-label="disabled" data-measure="attr.disabled,prop.disabled">One</button>
<button disabled="false" data-label="disabled=false" data-measure="attr.disabled,prop.disabled">Two</button>
<button data-label="no attribute" data-measure="attr.disabled,prop.disabled">Three</button>
```

```output
element        | property      | value
---------------+---------------+---------------
disabled       | attr.disabled | (empty string)
disabled       | prop.disabled | true
disabled=false | attr.disabled | false
disabled=false | prop.disabled | true
no attribute   | attr.disabled | (absent)
no attribute   | prop.disabled | false
```

Look at the middle button. It says `disabled="false"` and it is **disabled**.

For a boolean attribute, only presence counts. Writing it switches the thing
on, whatever value you give it, and the only way to switch it off is to
delete the attribute. `disabled`, `required`, `checked`, `readonly` and
`multiple` all work this way.

## Attributes every element accepts

```html index.html
<p hidden data-measure="attr.hidden,display">You cannot see this</p>
<p lang="fr" data-measure="attr.lang,display">Un paragraphe</p>
```

```output
element | property    | value
--------+-------------+---------------
p       | attr.hidden | (empty string)
p       | display     | none
p       | attr.lang   | fr
p       | display     | block
```

`hidden` is another boolean, and it resolves to `display: none`. These are
**global attributes** — every element takes them.

| Attribute | What it does |
| --- | --- |
| `id` | Names one element, once, in the whole document |
| `class` | Labels the element so CSS and JavaScript can find it |
| `title` | Advisory text, usually shown as a tooltip on hover |
| `lang` | Names the language of this element's text |
| `hidden` | Takes the element off the page |
| `style` | Applies CSS to this one element |
| `data-*` | Your own information, which the browser ignores |

## Why it works

An element says what a thing is. Its attributes configure that thing. Keeping
the two apart is why there is no `<disabled-button>` element: there is a
button, and a switch on it.

The gap between attribute and property exists because the parser does work
for you. It resolves addresses, gives values types, and fills in defaults.
What you typed stays available, unchanged, for the times you need to know
what was actually written.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `disabled="false"` | The button is disabled — presence is what counts, not the value | Remove the attribute entirely |
| Leaving the quotes off a value | Legal only in narrow cases, and the rules are not worth carrying in your head | Quote every value |
| Inventing an attribute name | It may collide with one the browser defines now or in a later version | Start your own names with `data-` |
| Putting `style` on everything | Styles scattered through the markup cannot be reused, and outrank your stylesheet | Use `class` and write the CSS once |
| Expecting `title` to be an accessible label | It is advisory, and a touch screen never shows it | Use real text, or see [labels](/html/labels/) |

## Practice

**One `class` attribute, three readings.** Predict all three before reading.

```html index.html
<p class="note important" data-measure="attr.class,prop.className,prop.classList">Two classes</p>
```

```output
element          | property       | value
-----------------+----------------+---------------
p.note.important | attr.class     | note important
p.note.important | prop.className | note important
p.note.important | prop.classList | note important
```

One attribute holds two classes, separated by a space. `className` is the
raw string; `classList` is the same thing as a list you can add to and
remove from. There is no limit on how many classes an element carries.

:::keypoints
- An attribute is `name="value"` inside the start tag, and it configures the element rather than naming it.
- The attribute is what you typed; the property is what the DOM built from it, already resolved and typed.
- A boolean attribute has no value: `disabled="false"` still disables. Delete the attribute to switch it off.
- Global attributes — `id`, `class`, `title`, `lang`, `hidden`, `style`, `data-*` — work on every element.
- Quote every value, and start any attribute you invent with `data-`.
:::
