---
title: Forms, and what gets submitted
description: A form collects named controls and sends them somewhere. Which controls count, why a name is what makes a value exist, and what the method really changes.
kind: lesson
track: html
block: D · Forms
order: 13
runtime: html
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: A form gathers the controls inside it and submits their name and value pairs. A control with no name attribute is not submitted at all, however complete it looks, and the default method is GET, which puts every value in the URL.
faq:
  - question: Why is one of my fields missing from the submitted data?
    answer: Almost always a missing name attribute. An id is for labels and scripts; only name makes a control part of the submission.
  - question: Can a control sit outside its form?
    answer: Yes. Give the control a form attribute holding the form's id and it is submitted with it, wherever it is in the document.
  - question: GET or POST?
    answer: GET for anything repeatable and shareable, such as a search, because the values go in the URL. POST for anything that changes state, because a URL can be bookmarked, logged and re-sent.
  - question: Does a disabled field get submitted?
    answer: No. Disabled controls are excluded entirely. If you need the value sent but not edited, use readonly instead.
---

A form is a container with one job: collect the controls inside it and send
their values. The whole of that job happens through one attribute.

On this page you will learn:

- which controls are submitted, and which are silently left out
- why `disabled` and `readonly` are opposites rather than variations
- how a control can belong to a form it is not inside
- which methods a form really supports

:::syntax
```html
<form method="post" action="/orders">
  <input name="city" value="Lisbon">
  <button>Send</button>
</form>
```

`name` is what makes a value submittable — not `id`. `method` decides where the
values go, and `action` decides to whom.
:::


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

Four inputs, and only two of their values will arrive.

The second has an `id` and no `name`, so it is not part of the submission. An
`id` is for labels and scripts; it has nothing to do with sending data. The
third is disabled, which excludes it even though it has a name. The fourth is
`readonly`, which the reader cannot edit and which **is** submitted.

Note `elements.length` counts the button as well: the collection is every
control in the form, not only the ones with values.

| The control | Submitted? | Why |
| --- | --- | --- |
| Has a `name` | **Yes** | The pair is `name=value`, so there must be a name |
| Has only an `id` | No | An `id` is for labels and scripts, never for submission |
| `disabled` | No | Disabled means "not part of this form", a stronger claim than "not editable" |
| `readonly` | **Yes** | The reader cannot edit it; the browser still sends it |
| An unchecked checkbox or radio | No | There is no value to send, not even an empty string |
| `type="hidden"` with a `name` | **Yes** | Which is how a cleared checkbox still reports something |
| A `<button>` in the form | Only the one used to submit | `elements` counts them all; the submission does not |

:::warning
`disabled` and `readonly` get swapped for each other constantly, and they
differ on **both** counts. `disabled` is not submitted and not validated.
`readonly` is submitted and not validated. If you need the value sent but not
edited, the answer is always `readonly`.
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

The form element is empty and owns two controls. The `form` attribute names a
form by its id.

That is the way out of the one hard structural rule here: a form may not
contain another form. A page needing two independent submissions in the same
region uses this instead.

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

Read the last row. `method="put"` is written in the markup, and the property
reports `get`. HTML forms support only GET, POST and `dialog`. Anything else
falls back to GET, silently.

So a form meant to send a PUT sends a GET to the same URL, with the values in
the query string. Nothing anywhere reports a problem.

| `method` | What it does | Use it for |
| --- | --- | --- |
| `get` | Values go in the query string — **the default** | A search, a filter, anything safe to repeat or bookmark |
| `post` | Values go in the request body | Anything that changes state, and anything private |
| `dialog` | Submits nowhere; closes the surrounding `<dialog>` | A form inside a modal |
| Anything else | Silently falls back to `get` | Nothing — `put` and `delete` do not exist for forms |

:::note
A GET puts every value in the URL, where it lands in browser history, in server
logs and in any referrer sent onwards. That is the real reason a password field
never belongs in a GET form — not convention, but where the value ends up.
:::

## Why it works

A form submission is a serialisation. When the form is submitted the browser
walks its controls, builds a list of name and value pairs from the ones that
qualify, and encodes that list. Everything on this page follows from the
qualifying rules:

- **A name is required.** The pair is `name=value`, so a control without a
  name has no pair to contribute. This is why the missing-field bug is nearly
  always a missing `name` and almost never anything more interesting.
- **Disabled controls are excluded.** Disabled means "not currently part of
  this form", which is a stronger statement than "not editable". `readonly`
  is the weaker one, and it submits.
- **Unchecked checkboxes and radios are excluded.** There is no value to
  send, which is why a checkbox that must always report something is paired
  with a hidden input of the same name.
- **The ownership is by form owner, not by ancestry.** The `form` attribute
  sets the owner explicitly, so the DOM relationship and the tree position can
  differ.

The method difference is about the *meaning* of the request, not convenience.

A GET asks for a representation. It is safe to repeat, safe to bookmark, safe
to prefetch. Its values sit in the URL, where they turn up in browser history
and in server logs. A POST may change state, which is why browsers warn
before re-sending one.

So choosing GET for a search and POST for a password is not a convention. It
follows from what each one promises.

`method="dialog"` is the third, and it submits nowhere at all. Inside a
`<dialog>` it closes the dialog and reports the value of the button used. It
is the correct way to build a form in a modal.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No `name` on an input | The field is absent from the submission, and nothing warns you | Give every control you want submitted a `name` |
| Using `disabled` for a field that must still be sent | It is excluded entirely | Use `readonly`, which is submitted |
| A `<button>` with no `type` beside the submit button | It is also a submit button | `type="button"` on everything that is not the submit control |
| Expecting `method="put"` to work | It does not exist for forms; the value falls back to GET silently | Use `post`, and let the server route the intent |
| Relying on an unchecked checkbox to report "no" | It contributes nothing at all | Put a hidden input with the same `name` before it |
| Nesting a form inside a form to get two submissions | The inner element is deleted by the parser | Put the forms side by side and use the `form` attribute on the controls |

## Practice

**Is an unchecked checkbox submitted?** Predict it, then read what each one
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

Both checkboxes report a value of `yes`, and only the checked one is
submitted. An unchecked box contributes nothing, not even an empty string.

That is why the hidden input exists in the third row. Give it the same `name`
and put it before the checkbox. The server then receives `terms=no` when the
box is clear, and both values when it is ticked. Either way the answer is
unambiguous.

:::keypoints
- A form's whole job is to collect `name=value` pairs, so a control without a `name` contributes nothing.
- An `id` is for labels and scripts; it has nothing to do with submission.
- `disabled` is not submitted and not validated; `readonly` is submitted and not validated.
- An unchecked checkbox sends nothing — pair it with a hidden input when the server needs an answer either way.
- Ownership is by form owner, not ancestry: the `form` attribute lets a control sit outside the form it belongs to.
- Only `get`, `post` and `dialog` exist; anything else falls back to `get` without a word.
:::
