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

Four inputs, and only two of their values will arrive. The second has an `id`
and no `name`, so it is not part of the submission — an `id` is for labels and
scripts and has nothing to do with sending data. The third is disabled, which
excludes it even though it has a name. The fourth is `readonly`, which the
reader cannot edit and which **is** submitted.

Note `elements.length` counts the button as well: the collection is every
control in the form, not only the ones with values.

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
form by its id, which is the way out of the one hard structural rule in this
area: a form may not contain another form, so a page needing two independent
submissions in the same region uses this instead.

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

Read the last row. `method="put"` is written in the markup and the property
reports `get` — HTML forms support only GET, POST and `dialog`, and anything
else falls back to GET silently. A form that was supposed to send a PUT sends
a GET to the same URL, with the values in the query string, and nothing
anywhere reports a problem.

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

The method difference is about the *meaning* of the request rather than
convenience. A GET is a request for a representation: safe to repeat, safe to
bookmark, safe to prefetch, and its values are in the URL where they will
appear in browser history and in server logs. A POST may change state, so
browsers warn before re-sending one. Choosing GET for a search and POST for a
password is not a convention; it follows from what each one promises.

`method="dialog"` is the third, and it does not submit anywhere at all: inside
a `<dialog>` it closes the dialog and reports the value of the button that was
used. It is the correct way to build a form in a modal.

## Common mistakes

**No `name` on an input.** The field is invisible to the submission. Nothing
in the browser warns about it.

**Using `disabled` to make a field uneditable but still sent.** It is not
sent. `readonly` is the one that is.

**A `<button>` with no `type` next to the submit button.** It is also a submit
button; see [buttons against links](/html/buttons-vs-links/).

**Expecting `method="put"` to work.** It does not exist for forms. The value
falls back to GET without a warning.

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

Both checkboxes report a value of `yes`, and only the checked one will be
submitted — the unchecked box contributes nothing, not even an empty string.
That is why the hidden input exists in the third row: with the same `name`
before the checkbox, the server receives `terms=no` when the box is clear and
both values when it is ticked, which is unambiguous either way.
