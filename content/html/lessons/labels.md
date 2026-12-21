---
title: Labels, and the control they point at
description: A label is only a label when it is associated with a control. The two ways to do it, how to check which one worked, and why placeholder text is not a label.
kind: lesson
track: html
block: D · Forms
order: 14
runtime: html
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A label is associated with a control either by wrapping it or by a for attribute matching the control's id. When neither applies the element is still a label and labels nothing, which costs the control its name and makes its text area unclickable.
faq:
  - question: Which is better, wrapping or for?
    answer: The for attribute, in most layouts, because it survives the markup being rearranged for grid or flex. Wrapping is fine when the label and control genuinely stay together.
  - question: Can a placeholder replace a label?
    answer: No. It disappears as soon as there is a value, it has poor contrast by default, and several screen readers do not announce it. It is a hint, not a name.
  - question: Can one label point at two controls?
    answer: No. The for attribute holds one id. A group of controls is labelled with a fieldset and a legend instead.
  - question: Does a label have to contain visible text?
    answer: It has to provide a name somehow. Visible text is best; aria-label on the control is the fallback when the design genuinely has no room for it.
---

A `<label>` is not a styling element. It is an association, and if the
association is missing then the element does nothing at all.

```html index.html
<label for="email" data-label="label with for" data-measure="prop.control,prop.htmlFor">Email</label>
<input id="email" data-label="input with id" data-measure="prop.labels">

<label data-label="label wrapping the input" data-measure="prop.control">
  Postcode
  <input id="postcode">
</label>

<label for="phone" data-label="label pointing at nothing" data-measure="prop.control,prop.htmlFor">Phone</label>
<input id="telephone">
```

```output
element                   | property     | value
--------------------------+--------------+---------------
label with for            | prop.control | input with id
label with for            | prop.htmlFor | email
input with id             | prop.labels  | label with for
label wrapping the input  | prop.control | input#postcode
label pointing at nothing | prop.control | (null)
label pointing at nothing | prop.htmlFor | phone
```

Three labels, two of which work. The third points at `phone` and the input's
id is `telephone`, so `control` is `(null)` — the label is attached to
nothing. Nothing in the browser reports this; the text renders, it just is not
a label any more.

Note the second row: `prop.labels` on the input reports the labels pointing at
*it*, which is the same relationship read from the other end.

## A placeholder is not a name

```html index.html
<input placeholder="Email address" data-label="placeholder only" data-measure="attr.placeholder,prop.labels">
<label for="e2" data-label="a real label">Email address</label>
<input id="e2" placeholder="name@example.com" data-label="labelled, with a hint" data-measure="prop.labels,attr.placeholder">
```

```output
element               | property         | value
----------------------+------------------+-----------------
placeholder only      | attr.placeholder | Email address
placeholder only      | prop.labels      | (empty)
labelled, with a hint | prop.labels      | a real label
labelled, with a hint | attr.placeholder | name@example.com
```

The first input has no labels at all — `prop.labels` is empty. It looks
labelled on screen until somebody types, at which point the only description
of the field disappears. The second input has both: a label that stays, and a
placeholder doing the job it is for, which is showing the expected *format*.

## Labels work for every control, including the awkward ones

```html index.html
<label for="agree" data-label="checkbox label" data-measure="prop.control">I agree to the terms</label>
<input type="checkbox" id="agree">

<label for="colour" data-label="select label" data-measure="prop.control">Favourite colour</label>
<select id="colour" data-measure="prop.labels">
  <option>Blue</option>
</select>

<label for="notes" data-label="textarea label" data-measure="prop.control">Notes</label>
<textarea id="notes" data-measure="prop.labels"></textarea>
```

```output
element        | property     | value
---------------+--------------+---------------
checkbox label | prop.control | input#agree
select label   | prop.control | select#colour
select#colour  | prop.labels  | select label
textarea label | prop.control | textarea#notes
textarea#notes | prop.labels  | textarea label
```

`<select>` and `<textarea>` are labelled exactly like an `<input>`. That is
worth measuring because the markup looks different enough that people reach
for a `<span>` and a caption instead.

## Why it works

The association exists to answer one question: **what is this control called?**
Everything a label does follows from the answer being available.

A screen reader announces the name when focus arrives, so "Email, edit text"
instead of "edit text". An automated audit checks that every control has a
name. And the browser extends the control's **hit area** to cover the label,
which is why clicking the word "I agree" ticks the checkbox beside it — a real
usability gain on a phone, where a checkbox is otherwise a very small target.

That last effect is the one that makes a broken association visible without
any tooling. If clicking a label does not focus the field, the association is
wrong. It costs nothing to check and it catches every mistyped `for`.

A placeholder cannot do this job for three separate reasons, and each is
enough on its own: it vanishes when the field has a value, so a reader
reviewing a long form no longer knows what they answered; its default contrast
is low enough to fail contrast requirements in most designs; and several
screen-reader and browser combinations do not treat it as a name, so the
control is announced as unnamed. It is a hint about the format, and the fact
that it looks like a label in a design mock-up is exactly what makes it a trap.

## Common mistakes

**A `for` that does not match any `id`.** The label is inert and the control
is unnamed. Check by clicking the label text.

**Using a placeholder as the label.** It disappears when it is most needed,
and may not be announced at all.

**Wrapping with a label and also setting `for` to something else.** The `for`
wins, and the wrapped control is left without a name.

**Labelling a group with one `<label>`.** A set of radio buttons needs a
`<fieldset>` with a `<legend>`; a label can only point at one control.

## Practice

**What labels a group of radio buttons?** Predict what each element reports.

```html index.html
<fieldset data-measure="prop.elements.length,display">
  <legend data-measure="display,text">How should we contact you?</legend>
  <label for="by-email" data-label="label for the first radio" data-measure="prop.control">Email</label>
  <input type="radio" name="contact" id="by-email" value="email">
  <label for="by-post" data-label="label for the second radio" data-measure="prop.control">Post</label>
  <input type="radio" name="contact" id="by-post" value="post">
</fieldset>
```

```output
element                    | property             | value
---------------------------+----------------------+---------------------------
fieldset                   | prop.elements.length | 2
fieldset                   | display              | block
legend                     | display              | block
legend                     | text                 | How should we contact you?
label for the first radio  | prop.control         | input#by-email
label for the second radio | prop.control         | input#by-post
```

Each radio has its own label naming that option, and the `<legend>` names the
question all of them answer. A screen reader announces both together — "How
should we contact you? Email, radio button, 1 of 2" — which is the only way
the options make sense. One `<label>` on the group would name nothing, because
`for` holds exactly one id.
