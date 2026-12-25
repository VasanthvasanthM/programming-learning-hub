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

On this page you will learn:

- the two ways to associate a label, and how each one fails
- why a placeholder is not a label, for three separate reasons
- that a `<select>` and a `<textarea>` are labelled exactly like an input
- what names a group of radio buttons

:::syntax
```html
<label for="email">Email</label>
<input id="email" name="email">
```

The `for` holds the control's `id` — not its `name`, and not its class. Wrapping
the control in the `<label>` instead works just as well.
:::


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

| How you name a control | Works? | Use it when |
| --- | --- | --- |
| `<label for="id">` beside the control | Yes | Almost always — the markup stays flat and the association is explicit |
| `<label>` wrapping the control | Yes | The two belong together visually, such as a checkbox and its text |
| `<legend>` inside a `<fieldset>` | Yes, for the group | A set of radio buttons or checkboxes answering one question |
| `aria-label` on the control | Yes, but invisible | The design genuinely has no room for visible text, such as a search icon |
| `aria-labelledby` pointing at other text | Yes | A heading already on the page names the field |
| `placeholder` | **No** | Never as the name — only to show the expected format |
| A `<span>` or a `<div>` next to the control | **No** | Never; it is text that happens to sit nearby |

:::tip
The association costs nothing to test: click the label text. If the field does
not take focus, the association is broken — which catches every mistyped `for`
without any tooling at all.
:::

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
labelled until somebody types. At that moment the only description of the
field disappears. The second input has both: a label that stays, and a
placeholder doing its real job, which is showing the expected *format*.

| Problem with using a placeholder as the name | Why it matters |
| --- | --- |
| It disappears as soon as the field has a value | A reader checking a long form can no longer tell what they answered |
| Its default contrast is low | It fails contrast requirements in most designs |
| Several browser and screen-reader combinations do not treat it as a name | The control is announced as unnamed |

Each of those is enough on its own. A placeholder is a hint about the
*format*: `name@example.com` sitting beneath a label that reads "Email". In a
design mock-up it looks just like a label, and that resemblance is the trap.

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
worth measuring, because the markup looks different enough that people reach
for a `<span>` and a caption instead.

## Why it works

The association answers one question: **what is this control called?**
Everything a label does follows from that answer being available.

A screen reader reads the name when focus arrives. The field is announced as
"Email, edit text" rather than "edit text". An automated audit checks the same
thing: a control either has a name or it does not.

The browser also extends the control's **hit area** to cover the label. The
name belongs to the control, so the words naming it are treated as part of it.
That is why clicking "I agree" ticks the checkbox beside it. On a phone it is
a real gain, because a checkbox on its own is a very small target.

It is also why the click test works. The hit area and the name come from the
same association, so when one is missing the other is missing too.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A `for` that does not match any `id` | The label is inert and the control is unnamed; the text still renders | Click the label text to test it — focus should move to the field |
| Pointing `for` at a `name` instead of an `id` | The same silent failure, and the markup looks right | `for` always holds the `id` |
| Using a placeholder as the label | It vanishes when it is most needed, and may never be announced | Use a real label; keep the placeholder for the format |
| Wrapping with a label and also setting `for` to something else | The `for` wins, and the wrapped control is left with no name | Use one method or the other, not both |
| Labelling a group with one `<label>` | `for` holds exactly one `id`, so it names one control and ignores the rest | A `<fieldset>` with a `<legend>` |
| Using a `<span>` with a caption class | It is text beside a control, not a name for it | A `<label>`; it is the only element with the association |

:::warning
Nothing in the browser reports a broken association. The label text renders
exactly as before, the layout is unchanged, and the control is simply unnamed
to everyone who cannot see where the words are sitting.
:::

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

Each radio has its own label naming that option. The `<legend>` names the
question all of them answer. A screen reader announces both together: "How
should we contact you? Email, radio button, 1 of 2". That pairing is the only
way the options make sense. One `<label>` on the group would name nothing,
because `for` holds exactly one id.

:::keypoints
- A `<label>` is an association, not a styling element — without the association it does nothing.
- `for` holds the control's `id`; wrapping the control works equally well.
- `prop.labels` and `prop.control` read the same relationship from either end, and `(null)` means it is broken.
- A placeholder is a format hint, never a name: it disappears, it is low contrast, and it may not be announced.
- `<select>` and `<textarea>` are labelled exactly like an `<input>`.
- A group of radio buttons is named by a `<legend>` inside a `<fieldset>`, because `for` points at exactly one control.
:::
