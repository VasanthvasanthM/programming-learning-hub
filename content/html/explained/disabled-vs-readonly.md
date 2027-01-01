---
title: disabled vs readonly in HTML
description: They look the same to a reader and differ on everything that matters — one is submitted and focusable, the other is neither. Measured four ways.
kind: concept
track: html
slug: disabled-vs-readonly
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: Both stop a reader editing a field. A disabled control is removed from the tab order and is not submitted; a readonly control stays focusable and is submitted. Neither is validated. If the value has to reach the server but must not be changed, readonly is the only correct answer.
related:
  - div-vs-span
  - b-vs-strong
faq:
  - question: Which one should I use for a field the server must receive?
    answer: readonly, always. A disabled control is excluded from the submission entirely, so the value never arrives.
  - question: Does either one stop a determined user changing the value?
    answer: No. Both live in the reader's browser and can be removed from the page or bypassed by sending the request directly. The server must check.
  - question: Why does required do nothing on my readonly field?
    answer: Because readonly controls are exempt from validation. willValidate is false, so the constraint never applies.
  - question: Can a disabled field still be read by a screen reader?
    answer: It is announced as disabled where it is reached, but it is out of the tab order, so a keyboard user will not land on it at all.
---

They look identical to a reader. They differ on every mechanism underneath.

```html index.html
<form>
  <input name="a" value="kept" disabled data-label="disabled" data-measure="prop.disabled,prop.readOnly,prop.willValidate,focusable">
  <input name="b" value="kept" readonly data-label="readonly" data-measure="prop.disabled,prop.readOnly,prop.willValidate,focusable">
  <input name="c" value="kept" data-label="ordinary" data-measure="prop.willValidate,focusable">
</form>
```

```output
element  | property          | value
---------+-------------------+------
disabled | prop.disabled     | true
disabled | prop.readOnly     | false
disabled | prop.willValidate | false
disabled | focusable         | no
readonly | prop.disabled     | false
readonly | prop.readOnly     | true
readonly | prop.willValidate | false
readonly | focusable         | yes
ordinary | prop.willValidate | true
ordinary | focusable         | yes
```

The row that decides it is `focusable`. The disabled field is **out of the
tab order entirely**; the readonly one is still reached by Tab, still
selectable, still copyable.

And both report `willValidate: false`, while the ordinary field reports
true. Neither is validated.

## Side by side

| | `disabled` | `readonly` |
| --- | --- | --- |
| Reader can edit it | No | No |
| **Submitted with the form** | **No** | **Yes** |
| In the tab order | No | Yes |
| Can be selected and copied | No | Yes |
| Validated | No | No |
| `required` has any effect | No | No |
| Usually styled grey | Yes | No |
| Works on a `<button>` | Yes | No — buttons have no readonly |

## Choosing between them

The question is never "should the reader be able to type here". Both answer
that the same way. The question is **what should reach the server**.

| You want | Use |
| --- | --- |
| A value the server must receive, unchanged | `readonly` |
| A control that is not part of this form at all | `disabled` |
| A submit button the reader cannot press yet | `disabled` |
| A reference number the reader should be able to copy | `readonly` |
| A field that becomes editable later | `readonly`, removed by script |

The copy point is underrated. A disabled field cannot be selected, so a
reader cannot copy an order number out of one. Readonly can.

## Neither is security

Both are attributes in a page the reader controls. They can be deleted in
the browser's own tools, and the request can be sent without ever loading
the page.

So a readonly field is a convenience for honest readers, not a guarantee.
The server has to re-check that the value it received is one that reader was
allowed to send — the same rule as all
[client-side validation](/html/inputs-and-validation/).

## The rule

If the value must arrive, `readonly`. If the control is not part of this
form, `disabled`.

And if you need the value to arrive *and* be untouchable, the honest answer
is a `hidden` input plus a server-side check — because the visible readonly
field is a courtesy, not a lock.

:::keypoints
- `disabled` is not submitted and not focusable; `readonly` is submitted and stays focusable.
- Neither is validated — `willValidate` is false for both, so `required` has no effect.
- A disabled field cannot be selected or copied; a readonly one can.
- `readonly` does not exist on a button.
- Both are client-side only, so the server must re-check whatever it receives.
:::
