---
title: Input types and their defaults
description: A checkbox submits the word "on" unless you give it a value, a range starts at 50, and an empty number input reports an empty string rather than zero.
kind: lesson
track: html
block: E · Forms
order: 301
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: One element covers most of a form, and the type attribute decides the keyboard, the picker and the starting value. A checkbox with no value attribute submits the word on, a range starts halfway at 50, and an empty number input reports an empty string rather than a zero.
faq:
  - question: What does a checkbox submit if I give it no value?
    answer: The literal string "on". That is almost never what a server wants, so give every checkbox an explicit value.
  - question: Why is my empty number input not zero?
    answer: Because value is always a string, and an empty field is an empty string. Convert it yourself, and decide what an empty field should mean before you do.
  - question: Where does a range input start?
    answer: Halfway between its min and max, which with the defaults of 0 and 100 is 50. A reader who never touches it still submits 50.
  - question: Why are min and max empty when a range clearly has limits?
    answer: Because those properties reflect the attributes, and you wrote none. The 0 and 100 are the browser's own defaults and are not written back into the attributes.
---

The `type` attribute turns one element into most of a form — and each type
arrives with a starting value you did not choose.

```html index.html
<input type="text" data-label="text" data-measure="prop.type">
<input type="password" data-label="password" data-measure="prop.type">
<input type="range" data-label="range" data-measure="prop.type,prop.value,prop.min,prop.max">
<input type="checkbox" data-label="checkbox" data-measure="prop.type,prop.value,prop.checked">
<input type="number" data-label="number" data-measure="prop.type,prop.value">
<input type="date" data-label="date" data-measure="prop.type,prop.value">
```

```output
element  | property     | value
---------+--------------+---------------
text     | prop.type    | text
password | prop.type    | password
range    | prop.type    | range
range    | prop.value   | 50
range    | prop.min     | (empty string)
range    | prop.max     | (empty string)
checkbox | prop.type    | checkbox
checkbox | prop.value   | on
checkbox | prop.checked | false
number   | prop.type    | number
number   | prop.value   | (empty string)
date     | prop.type    | date
date     | prop.value   | (empty string)
```

Three of those rows are worth keeping.

**A checkbox's value is `on`.** Not `true`, not the field's name — the
literal word "on", which is what a ticked box submits when you gave it no
`value` attribute. Almost no server wants that.

**A range starts at 50.** It is halfway between a `min` of 0 and a `max` of
100, and a reader who never touches the slider still submits it. A range
has no empty state, which makes it a poor control for a question that has
not been answered.

**`min` and `max` report empty strings** even though the slider clearly has
limits. Those properties reflect the attributes, and no attributes were
written — the 0 and 100 are the browser's own defaults and are never
written back.

## Every value is a string

The `number` and `date` inputs both report an empty string, not a zero and
not a date. `value` is always text, whatever the type.

So a number input gives you `"42"`, and an empty one gives you `""` rather
than anything numeric. Converting is your job, and so is deciding what an
empty field means — zero and "not answered" are different answers, and only
one of them is safe to assume.

| Type | Keyboard or control | Starting value |
| --- | --- | --- |
| `text` | Plain | Empty string |
| `password` | Plain, masked | Empty string |
| `email`, `url`, `tel` | A matching phone keyboard | Empty string |
| `number` | Numeric, with a spinner | Empty string |
| `range` | A slider | **50**, halfway |
| `checkbox`, `radio` | A box or a button | **`on`**, unchecked |
| `date`, `time` | The platform's picker | Empty string |
| `color` | A colour picker | `#000000` |
| `file` | A file chooser | Empty string |
| `hidden` | None | Whatever you set |

## Why it works

An input is one element wearing many costumes, and the type chooses the
costume. That design is why a form needs almost no other elements, and why
a misspelled type falls back to a plain text box rather than failing — it
is the same element either way. [Input types and the validation you already
have](/html/inputs-and-validation/) measures that fallback.

The defaults follow from what each control can represent. A text box can be
empty, so it starts empty. A slider always points somewhere, so it starts
in the middle. A checkbox is either ticked or not, and "ticked" needs a
value to submit, so the browser supplies one.

`on` is a historical choice rather than a sensible one. It dates from the
earliest forms and has never changed, because changing it would alter what
millions of existing pages submit.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A checkbox with no `value` | The server receives `on` | Give every checkbox an explicit `value` |
| Treating an empty number input as 0 | `""` is not a number, and a missing answer is not zero | Convert deliberately and handle empty separately |
| A `range` for an optional question | It always has an answer, so you cannot tell whether it was touched | Use a control with an empty state |
| Expecting `min`/`max` to report the defaults | They reflect attributes, and you wrote none | Write them if you need to read them |
| `type="number"` for a phone number or card | Spinners, scroll-wheel changes, and leading zeros lost | `type="tel"` with a `pattern` |
| Relying on the date picker's format | What is displayed is the reader's locale; the value is always ISO | Read `value`, never the displayed text |

## Practice

**Which of these has an answer before the reader touches anything?** Look
at the output above and pick them out.

Two do. The `range` reports 50, and the `checkbox` reports a value of `on`
— though `checked` is false, so it contributes nothing to a submission
until it is ticked.

That distinction is the one to keep. A checkbox *has* a value and is not
*submitted*; a range has a value and **is** submitted. Of the six controls
above, the range is the only one that sends an answer nobody gave.

:::keypoints
- The `type` attribute decides the control, the keyboard and the starting value.
- A checkbox's default value is the literal string `on` — give every one an explicit `value`.
- A range starts at 50, halfway between the default min and max, and is always submitted.
- `min` and `max` report the attributes you wrote, not the browser's internal defaults.
- Every `value` is a string, so an empty number input is `""` and not zero.
- A date input displays the reader's locale format but its value is always ISO.
:::
