---
title: Forms, and what actually gets submitted
description: Which controls are sent and which are silently left out, why disabled and readonly are opposites, and the one method value that falls back to GET without a word.
kind: lesson
track: html
block: E · Forms
order: 270
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A form collects name and value pairs from the controls it owns and sends them. A control with no name contributes nothing, a disabled control is excluded, and a readonly one is still submitted. Only get, post and dialog exist as methods; anything else falls back to get silently.
faq:
  - question: Why is my field missing from the submission?
    answer: Almost always a missing name attribute. An id is for labels and scripts and has nothing to do with what gets sent.
  - question: What is the difference between disabled and readonly?
    answer: They differ on both counts. Disabled is neither submitted nor validated; readonly is submitted but not editable. If the value must be sent but not changed, readonly is the answer.
  - question: Can a control sit outside the form it belongs to?
    answer: Yes. The form attribute names a form by its id, which is also the way round the rule that a form may not contain another form.
  - question: Can a form send a PUT or a DELETE?
    answer: No. HTML forms support get, post and dialog only, and any other value falls back to get with nothing reported anywhere.
---

A form has one job: collect the controls it owns and send their values.

```html index.html
<form data-measure="prop.method,prop.elements.length">
  <input name="city" value="Lisbon" data-label="has a name" data-measure="attr.name">
  <input id="country" value="Portugal" data-label="only an id" data-measure="attr.name,attr.id">
  <input name="note" value="hidden from submission" disabled data-label="disabled" data-measure="attr.name,prop.disabled">
  <input name="ref" value="kept" readonly data-label="readonly" data-measure="prop.readOnly,prop.disabled">
  <button>Send</button>
</form>
```

```output
element    | property             | value
-----------+----------------------+---------
form       | prop.method          | get
form       | prop.elements.length | 5
has a name | attr.name            | city
only an id | attr.name            | (absent)
only an id | attr.id              | country
disabled   | attr.name            | note
disabled   | prop.disabled        | true
readonly   | prop.readOnly        | true
readonly   | prop.disabled        | false
```

Four inputs, and only two values will arrive. The second has an `id` and no
`name`. The third is disabled. The fourth is `readonly` — not editable, and
**submitted**.

| The control | Submitted? | Why |
| --- | --- | --- |
| Has a `name` | **Yes** | The pair is `name=value`, so there must be a name |
| Has only an `id` | No | An `id` is for labels and scripts, never submission |
| `disabled` | No | "Not part of this form", a stronger claim than "not editable" |
| `readonly` | **Yes** | The reader cannot edit it; the browser still sends it |
| An unchecked checkbox or radio | No | There is no value to send, not even an empty string |
| `type="hidden"` with a `name` | **Yes** | Which is how a cleared checkbox still reports something |

:::warning
`disabled` and `readonly` get swapped constantly, and they differ on
**both** counts. If you need the value sent but not edited, the answer is
always `readonly`.
:::

## A control does not have to be inside the form

```html index.html
<form id="search" data-measure="prop.elements.length"></form>
<input name="query" form="search" value="outside the form" data-measure="prop.form">
<button form="search" data-measure="prop.form">Search</button>
```

```output
element     | property             | value
------------+----------------------+------------
form#search | prop.elements.length | 2
input       | prop.form            | form#search
button      | prop.form            | form#search
```

The form element is empty and owns two controls. The `form` attribute names
a form by its id.

That is the way round the one hard structural rule: a form may not contain
another form. Two independent submissions in the same region use this.

## The method decides where the values go

```html index.html
<form data-label="default method" data-measure="attr.method,prop.method"></form>
<form method="post" data-label="post" data-measure="attr.method,prop.method"></form>
<form method="dialog" data-label="dialog" data-measure="prop.method"></form>
<form method="put" data-label="put, which is not a thing here" data-measure="attr.method,prop.method"></form>
```

```output
element                        | property    | value
-------------------------------+-------------+---------
default method                 | attr.method | (absent)
default method                 | prop.method | get
post                           | attr.method | post
post                           | prop.method | post
dialog                         | prop.method | dialog
put, which is not a thing here | attr.method | put
put, which is not a thing here | prop.method | get
```

Read the last row. `method="put"` is in the markup and the property reports
`get`. Forms support GET, POST and `dialog` only, and anything else falls
back to GET silently — so a form meant to send a PUT sends a GET to the same
URL with the values in the query string.

| `method` | What it does | Use it for |
| --- | --- | --- |
| `get` | Values go in the query string — **the default** | A search or filter, safe to repeat or bookmark |
| `post` | Values go in the request body | Anything that changes state, and anything private |
| `dialog` | Submits nowhere; closes the surrounding `<dialog>` | A form inside a modal |
| Anything else | Silently falls back to `get` | Nothing |

A GET puts every value in the URL, where it lands in history, in server logs
and in any referrer sent onwards. That, not convention, is why a password
field never belongs in one.

## Why it works

A submission is a serialisation: the browser walks the form's controls,
builds a list of name and value pairs from the ones that qualify, and
encodes it. Everything here follows from the qualifying rules.

**A name is required**, because the pair is `name=value` — which is why the
missing-field bug is nearly always a missing `name` and almost never
anything more interesting. **Disabled controls are excluded**, because
disabled means "not currently part of this form". **Unchecked boxes are
excluded**, because there is no value to send. And **ownership is by form
owner, not ancestry**, which is what the `form` attribute sets.

The method difference is about the meaning of the request. A GET asks for a
representation: safe to repeat, bookmark and prefetch. A POST may change
state, which is why browsers warn before re-sending one.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No `name` on an input | The field is absent from the submission, with no warning | Name every control you want sent |
| `disabled` on a field that must still be sent | Excluded entirely | `readonly` |
| A `<button>` with no `type` beside the submit button | It is also a submit button | `type="button"` on everything else |
| Expecting `method="put"` to work | Falls back to GET silently | Use `post` and let the server route the intent |
| Relying on an unchecked checkbox to report "no" | It contributes nothing at all | A hidden input with the same `name` before it |

## Practice

**Is an unchecked checkbox submitted?** Predict it, then read what each
reports.

```html index.html
<form>
  <input type="checkbox" name="subscribe" value="yes" checked data-label="checked box" data-measure="prop.checked,prop.value">
  <input type="checkbox" name="terms" value="yes" data-label="unchecked box" data-measure="prop.checked,prop.value">
  <input type="hidden" name="terms" value="no" data-label="hidden fallback" data-measure="prop.value,prop.type">
</form>
```

```output
element         | property     | value
----------------+--------------+-------
checked box     | prop.checked | true
checked box     | prop.value   | yes
unchecked box   | prop.checked | false
unchecked box   | prop.value   | yes
hidden fallback | prop.value   | no
hidden fallback | prop.type    | hidden
```

Both boxes report a value of `yes`, and only the checked one is submitted.
An unchecked box contributes nothing, not even an empty string.

That is what the hidden input is for. Same `name`, placed before the
checkbox: the server receives `terms=no` when the box is clear and both
values when it is ticked, so the answer is never ambiguous.

:::keypoints
- A form collects `name=value` pairs, so a control without a `name` contributes nothing.
- An `id` is for labels and scripts; it has nothing to do with submission.
- `disabled` is neither submitted nor validated; `readonly` is submitted and not editable.
- An unchecked checkbox sends nothing — pair it with a hidden input when the server needs an answer either way.
- Ownership is by form owner, not ancestry: the `form` attribute puts a control outside its form.
- Only `get`, `post` and `dialog` exist; anything else falls back to `get` without a word.
:::
