---
title: Input types and the validation you already have
description: A misspelled type becomes a plain text box and says nothing. What the browser has already checked before you write any JavaScript, and why none of it is security.
kind: lesson
track: html
block: E · Forms
order: 300
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: The type attribute changes the keyboard, the picker and what counts as valid, and a misspelled one silently becomes a plain text box. The browser has already judged every control before you write a line of JavaScript, and its validity object names the reason rather than just reporting invalid.
faq:
  - question: What happens if I misspell an input type?
    answer: You get a plain text box with no keyboard, no picker and no range checking, and nothing anywhere reports it. Check prop.type rather than the attribute you typed.
  - question: Does type="email" prove an address is real?
    answer: No. It checks the shape of the string and cannot know whether anybody reads mail there. The only test for an address is sending something to it.
  - question: Why does required do nothing on my hidden field?
    answer: Hidden, disabled and readonly controls are all exempt from validation, so willValidate is false and the constraint never applies.
  - question: Is client-side validation enough?
    answer: Never. Every constraint lives in the reader's browser and can be removed by editing the page or skipped by sending the request directly. The server must check again.
---

The `type` attribute changes the keyboard, the picker and what counts as
valid. It also fails more quietly than any other attribute.

```html index.html
<input data-label="no type at all" data-measure="attr.type,prop.type">
<input type="email" data-label="email" data-measure="attr.type,prop.type">
<input type="nubmer" data-label="number, misspelled" data-measure="attr.type,prop.type">
<input type="colour" data-label="colour, the British spelling" data-measure="attr.type,prop.type">
```

```output
element                      | property  | value
-----------------------------+-----------+---------
no type at all               | attr.type | (absent)
no type at all               | prop.type | text
email                        | attr.type | email
email                        | prop.type | email
number, misspelled           | attr.type | nubmer
number, misspelled           | prop.type | text
colour, the British spelling | attr.type | colour
colour, the British spelling | prop.type | text
```

The attribute keeps exactly what was typed; the property reports `text`. A
misspelled type is not an error — it is a plain text box with no numeric
keyboard, no spinner and no range checking.

`type="colour"` is the same trap with better spelling. The attribute is
`color`.

| `type` | Gives you | Validates |
| --- | --- | --- |
| `text` | A plain box — **and the fallback for anything misspelled** | `required`, `pattern`, `minlength`, `maxlength` |
| `email` | An email keyboard on a phone | The shape of an address, never its existence |
| `url` | A URL keyboard | That it parses as an absolute URL |
| `number` | A numeric keyboard and a spinner | `min`, `max`, `step` |
| `tel` | A telephone keypad | Nothing — numbers vary too much worldwide |
| `date`, `time` | The platform's own picker | `min`, `max`, `step` |
| `color` | A colour picker — note the spelling | Always valid |
| `file` | A file chooser | `required`, `accept` |
| `hidden` | No interface at all | **Nothing — it is exempt** |

## The browser has already validated it

```html index.html
<input required data-label="required and empty"
       data-measure="prop.validity.valid,prop.validity.valueMissing">
<input type="email" value="not-an-address" data-label="email, wrong shape"
       data-measure="prop.validity.valid,prop.validity.typeMismatch">
<input type="number" value="150" max="100" data-label="number above max"
       data-measure="prop.validity.valid,prop.validity.rangeOverflow">
<input pattern="[0-9]{4}" value="12a4" data-label="pattern not matched"
       data-measure="prop.validity.valid,prop.validity.patternMismatch">
<input type="email" value="hello@example.com" data-label="email, correct"
       data-measure="prop.validity.valid">
```

```output
element             | property                      | value
--------------------+-------------------------------+------
required and empty  | prop.validity.valid           | false
required and empty  | prop.validity.valueMissing    | true
email, wrong shape  | prop.validity.valid           | false
email, wrong shape  | prop.validity.typeMismatch    | true
number above max    | prop.validity.valid           | false
number above max    | prop.validity.rangeOverflow   | true
pattern not matched | prop.validity.valid           | false
pattern not matched | prop.validity.patternMismatch | true
email, correct      | prop.validity.valid           | true
```

Five controls judged with no JavaScript, four rejected — and each rejection
names *why*. That is what lets you write one message per reason instead of
one generic "invalid input", and it is most of what hand-written validation
reimplements.

| Flag | Set when | Typical message |
| --- | --- | --- |
| `valueMissing` | `required` and empty | "This field is required" |
| `typeMismatch` | Wrong shape for its `type` | "Enter an email address" |
| `rangeUnderflow`, `rangeOverflow` | Below `min`, above `max` | "Choose a number up to 100" |
| `tooShort`, `tooLong` | Outside `minlength`/`maxlength` | "Use at least 8 characters" |
| `stepMismatch` | Off the `step` | "Choose a multiple of 5" |
| `patternMismatch` | Fails the `pattern` | "Use four digits" |

## Not every control is validated

```html index.html
<input required value="" data-label="required text" data-measure="prop.willValidate,prop.validity.valueMissing">
<input required value="" disabled data-label="required but disabled" data-measure="prop.willValidate,prop.validity.valueMissing">
<input required value="" readonly data-label="required but readonly" data-measure="prop.willValidate,prop.validity.valueMissing">
<input type="hidden" required value="" data-label="required but hidden" data-measure="prop.willValidate">
```

```output
element               | property                   | value
----------------------+----------------------------+------
required text         | prop.willValidate          | true
required text         | prop.validity.valueMissing | true
required but disabled | prop.willValidate          | false
required but disabled | prop.validity.valueMissing | false
required but readonly | prop.willValidate          | false
required but readonly | prop.validity.valueMissing | false
required but hidden   | prop.willValidate          | false
```

`willValidate` is the browser saying whether it will take part at all.
Disabled, readonly and hidden controls are all excluded, so `required` on
any of them does nothing whatsoever.

Note that `valueMissing` is `false` for them too, rather than "true but
ignored" — an exempt control is not failing a constraint it is exempt from.

`readonly` is the surprise. It reads like "the reader cannot change it, so
of course it counts", and the opposite is true: it is exempt from validation
and still submitted. [Forms](/html/forms/) has the rest of that comparison.

## Why it works

Constraint validation is a small state machine the browser runs on every
control, and `validity` is a window into it. Each flag answers one question,
which is why the message can be specific — "Enter an email address" and
"This field is required" are different problems, and a reader told the right
one fixes it in a second.

Two boundaries are worth being clear about.

**The type checks shape, not truth.** `type="email"` asks whether the string
looks like an address, and cannot know whether anybody reads mail there. A
stricter regular expression does not help; it only starts rejecting valid
addresses, which are far stranger than most people expect.

**None of it is security.** Every constraint here lives in the reader's
browser and can be removed by editing the page, or skipped by sending the
request directly. Client-side validation exists to report a mistake
immediately instead of after a round trip. The server must check the same
things again, every time.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A misspelled `type` | A plain text box with no validation, silently | Check `prop.type`, not the attribute |
| `required` on a disabled or hidden field | Excluded from validation, so the requirement has no effect | Put it on a control that takes part |
| Trusting `type="email"` as proof | A shape check that cannot know whether anybody reads mail there | Send a message if you need to know |
| A stricter `pattern` for email | It rejects valid addresses, which are stranger than most people expect | Leave the shape check to the browser |
| Treating client-side validation as security | Every constraint can be removed by editing the page | Check again on the server, every time |

## Practice

**Does `novalidate` change the validity object?** The answer decides whether
your own code can still rely on it.

```html index.html
<form novalidate data-measure="attr.novalidate,prop.noValidate">
  <input required value="" data-label="required, empty, inside novalidate"
         data-measure="prop.willValidate,prop.validity.valid,prop.validity.valueMissing">
</form>
```

```output
element                            | property                   | value
-----------------------------------+----------------------------+---------------
form                               | attr.novalidate            | (empty string)
form                               | prop.noValidate            | true
required, empty, inside novalidate | prop.willValidate          | true
required, empty, inside novalidate | prop.validity.valid        | false
required, empty, inside novalidate | prop.validity.valueMissing | true
```

`novalidate` stops the browser blocking the submission and showing its own
bubble. It changes nothing about the verdict: `willValidate` is still true
and `valueMissing` is still reported.

That is the useful combination — switch off the browser's interface, keep
its reasoning, and present the errors yourself where they can be styled and
announced properly.

:::keypoints
- A misspelled `type` silently becomes `text`, with no keyboard, no picker and no validation.
- The browser has already judged every control, and `validity` names the reason rather than just "invalid".
- Separate flags let you write one message per reason, which is most of hand-written validation.
- `disabled`, `readonly` and `hidden` controls are exempt: `required` on any of them does nothing.
- `readonly` is exempt from validation and still submitted.
- `type="email"` checks shape, not existence — and none of this is security.
:::
