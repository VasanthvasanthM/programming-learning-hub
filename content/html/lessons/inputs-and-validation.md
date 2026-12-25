---
title: Inputs, types and built-in validation
description: An unknown input type silently becomes text, and the browser already validates required, email, number and pattern. What validity reports, and what it cannot.
kind: lesson
track: html
block: D · Forms
order: 15
runtime: html
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: The type attribute changes the keyboard, the picker and the validation a control gets, and an unrecognised type falls back to text without any warning. The browser exposes its own verdict through a validity object, so client-side validation is mostly a matter of reading what is already there.
faq:
  - question: What happens if I misspell an input type?
    answer: It becomes a text input. The attribute keeps the typo and the property reports text, so a type="nubmer" field accepts anything and nothing warns you.
  - question: Is type="email" validation strict enough?
    answer: No, and it is not meant to be. It checks the shape, not whether the address exists. Only sending a message proves an address works.
  - question: Does novalidate turn off validation?
    answer: It stops the browser blocking submission and showing its bubbles. The validity object is still populated, so your own code can still read it.
  - question: Should I still validate on the server?
    answer: Always. Every client-side check can be bypassed with one request that never touches your page, so the browser's validation is for the reader's benefit, not for safety.
---

The `type` attribute does more than any other attribute in HTML: it changes
the keyboard on a phone, the picker on a desktop, and what counts as valid.
It also fails more quietly than any other attribute.

On this page you will learn:

- why a misspelled `type` becomes a plain text box and says nothing
- what the browser has already checked before you write a line of JavaScript
- which controls are exempt from validation altogether
- why none of it is security

:::syntax
```html
<input type="email" name="email" required>
```

`type` changes the keyboard, the picker and what counts as valid. `required`
and its companions state the constraint; the browser does the checking.
:::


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

Read the last two rows. The attribute keeps exactly what was typed and the
property reports `text`. A misspelled type is not an error, it is a plain text
box: no numeric keyboard, no spinner, no range checking, and nothing anywhere
saying so. `type="colour"` is the same trap with better spelling — the
attribute is `color`.

| `type` | Gives you | Validates |
| --- | --- | --- |
| `text` | A plain box — **and the fallback for anything misspelled** | Only `required`, `pattern`, `minlength`, `maxlength` |
| `email` | An email keyboard on a phone | The shape of an address, never its existence |
| `url` | A URL keyboard | That it parses as an absolute URL |
| `number` | A numeric keyboard and a spinner | `min`, `max`, `step` |
| `tel` | A telephone keypad | Nothing — numbers vary too much worldwide |
| `date`, `time` | The platform's own picker | `min`, `max`, `step` |
| `color` | A colour picker — note the spelling | Always valid |
| `checkbox`, `radio` | A box or a button | `required`, on radios per group |
| `file` | A file chooser | `required`, `accept` |
| `hidden` | No interface at all | **Nothing — it is exempt** |

:::warning
A misspelled `type` is not an error. `type="nubmer"` and `type="colour"` are
both plain text boxes with no keyboard, no picker and no range checking, and
nothing anywhere says so. Check `prop.type`, never the attribute you typed.
:::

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

Five controls judged with no JavaScript at all, four of them rejected. Each
rejection names *why*, which is what lets you write one message per reason
rather than one generic "invalid input". This is the part most hand-written
validation reimplements without needing to.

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
Disabled, readonly and hidden controls are all excluded, so a `required`
attribute on any of them does nothing whatsoever.

Note that `valueMissing` reports `false` for them too, not "true but
ignored". An exempt control is not failing a constraint it is exempt from.

`readonly` is the surprise in that list. It reads like "the reader cannot
change it, so of course it still counts", and the opposite is true.

A readonly field is exempt from validation and still submitted. `disabled` is
the exact reverse: exempt from validation and **not** submitted. The two are
swapped for each other constantly, and they differ on both counts.

| Flag | Set when | Typical message |
| --- | --- | --- |
| `valueMissing` | `required` and empty | "This field is required" |
| `typeMismatch` | Wrong shape for its `type` | "Enter an email address" |
| `rangeUnderflow`, `rangeOverflow` | Below `min`, above `max` | "Choose a number up to 100" |
| `tooShort`, `tooLong` | Outside `minlength`/`maxlength` | "Use at least 8 characters" |
| `stepMismatch` | Off the `step` | "Choose a multiple of 5" |
| `patternMismatch` | Fails the `pattern` | "Use four digits" |
| `valid` | None of the above is set | — |

:::tip
Because the flags are separate, the message can be specific. "Enter an email
address" and "This field is required" are different problems, and a reader told
the right one fixes it in a second.
:::

| Control | `willValidate` | Submitted |
| --- | --- | --- |
| An ordinary control | Yes | Yes |
| `disabled` | No | No |
| `readonly` | No | **Yes** |
| `type="hidden"` | No | Yes |

:::note
Need the value sent but not edited? That is `readonly`, every time. Reach for
`disabled` and the value never arrives.
:::

## Why it works

Constraint validation is a small state machine the browser runs on every
control. The `validity` object is a window into it, and each flag answers one
question.

Is it empty when required? That is `valueMissing`. Wrong shape for its type?
`typeMismatch`. Outside a `min` or `max`? `rangeUnderflow` or `rangeOverflow`.
Wrong length? `tooShort` or `tooLong`. Off a `step`? `stepMismatch`. Failing a
`pattern`? `patternMismatch`. And `valid` simply says none of them is set.

Because the flags are separate, the message can be specific. "Enter an email
address" and "This field is required" are different problems, and a reader who
is told the right one fixes it in a second.

Two boundaries are worth being clear about.

**The type checks shape, not truth.** `type="email"` asks whether the string
looks like an address. It cannot know whether anybody reads mail there. A
stricter regular expression does not help either; it only starts rejecting
valid addresses, which are far stranger than most people expect. The only
test for an address is sending something to it.

**None of it is security.** Every constraint here lives in the reader's
browser. It can be removed by editing the page, or skipped entirely by
sending the request directly.

Client-side validation exists to tell a reader about a mistake immediately,
instead of after a round trip. The server must check the same things again,
every time. It is the only place the check cannot be bypassed.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A misspelled `type` | The control is a plain text box with no validation, silently | Check `prop.type`, not the attribute |
| `required` on a disabled or hidden field | It is excluded from validation, so the requirement has no effect | Put the constraint on a control that takes part |
| Trusting `type="email"` as proof of an address | It is a shape check and cannot know whether anybody reads mail there | Send a message if you need to know |
| A stricter `pattern` for email addresses | It starts rejecting valid addresses, which are stranger than most people expect | Leave the shape check to the browser |
| Replacing the native messages without replacing the association | A screen-reader user hears nothing when the field is rejected | Link the message with `aria-describedby` |
| Treating client-side validation as security | Every constraint can be removed by editing the page or skipped entirely | Check the same things again on the server, every time |

:::warning
`novalidate` switches off the browser's own blocking and its bubble. It changes
nothing about the verdict — `willValidate` stays true and the flags are still
reported — which is exactly the combination you want when presenting errors
yourself.
:::

## Practice

**Does `novalidate` change the validity object?** Predict it before reading —
the answer decides whether your own code can still rely on it.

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
bubble. It changes nothing about the verdict: `willValidate` is still true,
and `valueMissing` is still reported.

That is the useful combination. Switch off the browser's interface, keep its
reasoning, and present the errors yourself in the page, where they can be
styled and announced properly.

:::keypoints
- A misspelled `type` silently becomes `text`, with no keyboard, no picker and no validation.
- The browser has already judged every control, and `validity` names the reason rather than just "invalid".
- Separate flags let you write one message per reason, which is most of what hand-written validation reimplements.
- `disabled`, `readonly` and `hidden` controls are exempt: a `required` on any of them does nothing.
- `readonly` is exempt from validation and still submitted; `disabled` is exempt and not submitted.
- `type="email"` checks shape, not existence — and none of this is security, because the server is the only place a check cannot be bypassed.
:::
