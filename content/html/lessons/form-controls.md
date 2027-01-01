---
title: Select, textarea and datalist
description: A select is never empty, an option without a value submits its text, and a textarea takes its value from between the tags rather than from an attribute.
kind: lesson
track: html
block: E · Forms
order: 280
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A single select always has something selected — the first option, unless another carries selected — so it is never empty and never makes the reader choose. An option with no value attribute submits its own text, and a textarea takes its value from between its tags rather than from a value attribute.
faq:
  - question: Why is my select already answered?
    answer: Because a single select selects its first option automatically. If the reader must make a deliberate choice, add a first option with an empty value and mark the select required.
  - question: What does an option submit if it has no value?
    answer: Its own text. That works until somebody rewrites the wording, at which point the submitted value changes with it, so write an explicit value.
  - question: Why does value not work on a textarea?
    answer: A textarea has no value attribute. Its initial value is the text between the opening and closing tags, which is why leading whitespace there ends up in the field.
  - question: Is a datalist the same as a select?
    answer: No. A select restricts the reader to the listed options; a datalist only suggests them, and the field accepts anything typed into it.
---

A single `<select>` is never empty.

```html index.html
<select data-label="no value attributes" data-measure="prop.type,prop.value,prop.selectedIndex,children">
  <option>Red</option>
  <option>Green</option>
</select>
<select data-label="with value attributes" data-measure="prop.value">
  <option value="r">Red</option>
  <option value="g">Green</option>
</select>
<select data-label="second one selected" data-measure="prop.value,prop.selectedIndex">
  <option value="r">Red</option>
  <option value="g" selected>Green</option>
</select>
<select multiple data-label="multiple" data-measure="prop.type,prop.value,prop.selectedIndex">
  <option value="r">Red</option>
</select>
```

```output
element               | property           | value
----------------------+--------------------+----------------
no value attributes   | prop.type          | select-one
no value attributes   | prop.value         | Red
no value attributes   | prop.selectedIndex | 0
no value attributes   | children           | option option
with value attributes | prop.value         | r
second one selected   | prop.value         | g
second one selected   | prop.selectedIndex | 1
multiple              | prop.type          | select-multiple
multiple              | prop.value         | (empty string)
multiple              | prop.selectedIndex | -1
```

Three things worth keeping.

The first select already has an answer — `Red`, index 0 — without the reader
touching it. That is the default for every single select, and it is why a
form asking "how did you hear about us?" so often receives the first option
from people who never looked.

An option with no `value` submits **its own text**. Rewrite "Red" as "Bright
red" and the submitted value changes with it.

And `multiple` is a different control: type `select-multiple`,
`selectedIndex` of -1, value empty. Nothing is selected by default, which is
the opposite of the single case.

| You want | Write |
| --- | --- |
| A deliberate choice | A first `<option value="">Choose…</option>` plus `required` |
| A stable submitted value | `value` on every option |
| A pre-selected option | `selected` on that one |
| Several answers | `multiple` — and nothing is selected to begin with |
| Grouped options | `<optgroup label="…">` around them |

## A textarea has no value attribute

```html index.html
<textarea data-label="textarea" data-measure="prop.value,prop.rows,prop.cols,attr.value">Typed between the tags</textarea>
<input value="Typed in the attribute" data-label="input" data-measure="prop.value,attr.value">
```

```output
element  | property   | value
---------+------------+-----------------------
textarea | prop.value | Typed between the tags
textarea | prop.rows  | 2
textarea | prop.cols  | 20
textarea | attr.value | (absent)
input    | prop.value | Typed in the attribute
input    | attr.value | Typed in the attribute
```

The textarea's value came from between its tags; `attr.value` is absent
because no such attribute exists. The input works the other way round.

That difference is why a textarea written across several lines for
readability arrives with leading spaces and a newline in it. Whatever sits
between the tags is the value, indentation included.

Note the defaults: `rows` is 2 and `cols` is 20. Both are real properties
even when you size the control in CSS, which you usually should.

## Why it works

A `<select>` is a list of choices where one is always current, in the same
way a radio group has a current answer. There is no "unset" state in the
single case, so the browser picks the first option rather than invent one.
If you need an unanswered state, you have to supply it yourself — an option
with an empty value — and that is what `required` then tests for.

A textarea holds multi-line text, and an attribute is a poor place for
newlines. So the element keeps its value where multi-line text belongs:
between the tags. The cost is that your indentation is content.

A `<datalist>` is a third thing again: suggestions, not a constraint.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Assuming an unanswered `select` | The first option is submitted by people who never looked | A first option with an empty value, plus `required` |
| Options with no `value` | The submitted value changes when somebody edits the wording | An explicit `value` on every option |
| `<textarea value="…">` | No such attribute; the field comes up empty | Put the text between the tags |
| Indenting a textarea's content | The whitespace is part of the value | Keep the tags tight around the text |
| `multiple` and expecting a default | Nothing is selected, and `value` is an empty string | Mark the defaults with `selected` |
| A `datalist` used to restrict input | It only suggests; anything can be typed | Use a `select`, or validate on the server |

## Practice

**What does a datalist render, and what is the input's value?**

```html index.html
<input list="colours" data-label="the input" data-measure="attr.list,prop.list,prop.value">
<datalist id="colours" data-label="the datalist" data-measure="display,children">
  <option value="Red"></option>
  <option value="Green"></option>
</datalist>
```

```output
element      | property   | value
-------------+------------+---------------
the input    | attr.list  | colours
the input    | prop.list  | the datalist
the input    | prop.value | (empty string)
the datalist | display    | none
the datalist | children   | option option
```

The datalist is `display: none` — it draws nothing of its own. The `list`
attribute holds an **id**, and `prop.list` resolves to the element itself,
the same attribute-to-property step as everywhere else.

And the input's value is empty. Unlike a select, a datalist selects nothing
and constrains nothing; it offers suggestions while the field stays an
ordinary text box.

:::keypoints
- A single `select` always has a selection — the first option unless another is marked `selected`.
- An option with no `value` submits its own text, so wording changes change the data.
- `multiple` selects nothing by default and reports `selectedIndex` of -1.
- A textarea has no `value` attribute; its value is the text between the tags, indentation included.
- A `datalist` is `display: none` and only suggests — the field still accepts anything.
- `list` holds an id, and `prop.list` resolves to the element.
:::
