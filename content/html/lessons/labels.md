---
title: Labels, and the association that makes one work
description: A label with a mistyped for is inert and nothing reports it. The two ways to associate one, why a placeholder is not a name, and what names a radio group.
kind: lesson
track: html
block: E · Forms
order: 290
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A label is an association, not a styling element. Point its for attribute at the control's id, or wrap the control in it. When the association is missing the text still renders and the control is simply unnamed, and nothing in the browser reports it.
faq:
  - question: Does for hold the name or the id?
    answer: The id, always. Pointing it at a name looks right in the markup and fails silently, which is why the click test is worth doing.
  - question: Can I use a placeholder instead of a label?
    answer: No. It disappears as soon as the field has a value, its default contrast is low, and several browser and screen-reader combinations do not treat it as a name.
  - question: How do I label a group of radio buttons?
    answer: A fieldset with a legend names the question; each radio still needs its own label for its own option. A single label cannot name a group, because for holds exactly one id.
  - question: How do I test that a label works?
    answer: Click the label text. If focus does not move to the field, the association is broken. It catches every mistyped for with no tooling at all.
---

A `<label>` is an association. Without it, the element does nothing.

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

Three labels, two of which work. The third points at `phone` while the
input's id is `telephone`, so `control` is `(null)`. Nothing reports this —
the text renders, it simply is not a label any more.

The second row reads the same relationship from the other end: `prop.labels`
on the input lists the labels pointing at *it*.

| How you name a control | Works? | Use it when |
| --- | --- | --- |
| `<label for="id">` beside the control | Yes | Almost always — flat markup, explicit association |
| `<label>` wrapping the control | Yes | The two belong together visually, like a checkbox and its text |
| `<legend>` inside a `<fieldset>` | Yes, for the group | Radio buttons or checkboxes answering one question |
| `aria-label` on the control | Yes, but invisible | No room for visible text, such as a search icon |
| `aria-labelledby` pointing at other text | Yes | A heading already on the page names the field |
| `placeholder` | **No** | Only to show the expected format |
| A `<span>` beside the control | **No** | Never; it is text that happens to sit nearby |

:::tip
Click the label text. If the field does not take focus, the association is
broken — which catches every mistyped `for` with no tooling at all.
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

The first input has no labels at all. It looks labelled until somebody
types — at which moment the only description of the field disappears.

Three separate problems, each enough on its own: it vanishes when the field
has a value, its default contrast is low, and several browser and
screen-reader combinations do not treat it as a name.

A placeholder is a hint about the *format* — `name@example.com` beneath a
label reading "Email". In a design mock-up it looks just like a label, and
that resemblance is the trap.

## Every control is labelled the same way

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

`<select>` and `<textarea>` work exactly like an `<input>`. Worth measuring,
because the markup looks different enough that people reach for a `<span>`
and a caption instead.

## Why it works

The association answers one question: **what is this control called?**

A screen reader reads that name when focus arrives, so the field is
announced as "Email, edit text" rather than "edit text". An automated audit
checks the same thing — a control either has a name or it does not.

The browser also extends the control's **hit area** to cover the label,
because the words naming it are treated as part of it. That is why clicking
"I agree" ticks the checkbox, and on a phone it is a real gain against a
very small target.

It is also why the click test works: the hit area and the name come from the
same association, so when one is missing the other is too.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A `for` matching no `id` | The label is inert and the control unnamed; the text still renders | Click the label to test it |
| Pointing `for` at a `name` | The same silent failure, and the markup looks right | `for` always holds the `id` |
| A placeholder as the label | It vanishes when most needed, and may never be announced | A real label; keep the placeholder for the format |
| Wrapping *and* setting `for` elsewhere | The `for` wins, and the wrapped control is left unnamed | One method or the other |
| One `<label>` for a whole group | `for` holds exactly one `id`, so it names one control | A `<fieldset>` with a `<legend>` |

:::warning
Nothing in the browser reports a broken association. The text renders as
before, the layout is unchanged, and the control is simply unnamed to
everyone who cannot see where the words are sitting.
:::

## Practice

**What names a group of radio buttons?** Predict what each element reports.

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

Each radio has its own label naming that option, and the `<legend>` names
the question they all answer. A screen reader announces both: "How should we
contact you? Email, radio button, 1 of 2."

One `<label>` across the group would name nothing, because `for` holds
exactly one id.

:::keypoints
- A `<label>` is an association, not a styling element — without it the element does nothing.
- `for` holds the control's `id`; wrapping the control works equally well.
- `prop.labels` and `prop.control` read the same relationship from either end, and `(null)` means it is broken.
- A placeholder is a format hint, never a name: it disappears, it is low contrast, and it may not be announced.
- `<select>` and `<textarea>` are labelled exactly like an `<input>`.
- A radio group is named by a `<legend>` in a `<fieldset>`, because `for` points at exactly one control.
:::
