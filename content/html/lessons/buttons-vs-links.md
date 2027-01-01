---
title: Buttons against links, and the clickable div
description: A link goes somewhere, a button does something, and a div with a click handler does neither for a keyboard. Measured: focus, default type and inherited font.
kind: lesson
track: html
block: D · Links, images and embeds
order: 210
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A link goes somewhere and a button does something: if activating it changes the URL it is a link, and if it acts on this page it is a button. A div with a click handler is neither — it has no role, no place in the tab order and no keyboard activation, so it works only for a pointer.
faq:
  - question: Can I style a link to look like a button?
    answer: Yes, and that is fine. Choose the element by what activating it does, then make it look however the design needs.
  - question: Why does my button reload the page?
    answer: Because a button inside a form defaults to type="submit". Write type="button" on anything that is not the control meant to submit.
  - question: Does tabindex="0" make a div accessible?
    answer: It adds the tab stop and nothing else. There is still no role announced, no Enter or Space handling and no disabled state, and no attribute brings those back.
  - question: Is aria-disabled the same as disabled?
    answer: No. aria-disabled changes only what is announced; the control stays focusable and still works. Only the real disabled attribute stops it.
---

**A link goes somewhere. A button does something.** If activating it changes
the URL it is a link; if it acts on this page it is a button.

```html index.html
<a href="/html/links/" data-label="link" data-measure="focusable,display">A link</a>
<button data-label="button" data-measure="focusable,display,prop.type">A button</button>
<div data-label="div with a click handler" data-measure="focusable,display">Looks clickable</div>
<div tabindex="0" data-label="div with tabindex" data-measure="focusable">Focusable div</div>
```

```output
element                  | property  | value
-------------------------+-----------+-------------
link                     | focusable | yes
link                     | display   | inline
button                   | focusable | yes
button                   | display   | inline-block
button                   | prop.type | submit
div with a click handler | focusable | no
div with a click handler | display   | block
div with tabindex        | focusable | yes
```

The div is not focusable. It can be styled to look exactly like the button
beside it, and for anyone using a keyboard, a switch or a screen reader it
does not exist as a control.

| | `<a href>` | `<button>` | `<div>` with a click handler |
| --- | --- | --- | --- |
| Role announced | `link` | `button` | `generic` — none |
| In the tab order | Yes | Yes | No, until `tabindex="0"` |
| Activated by Enter | Yes | Yes | Only if you write it |
| Activated by Space | No | Yes | Only if you write it |
| Can be disabled | No | Yes | No |
| Submits a form | No | Yes, by default | No |
| Offers "open in a new tab" | Yes | No | No |

`tabindex="0"` fixes exactly one row of that last column. The role, the
keyboard activation and the disabled state are all still missing.

## A button in a form submits unless you say otherwise

```html index.html
<form>
  <input name="query">
  <button data-label="button with no type" data-measure="prop.type,attr.type">Search</button>
  <button type="button" data-label="explicit type=button" data-measure="prop.type,attr.type">Clear</button>
</form>
```

```output
element              | property  | value
---------------------+-----------+---------
button with no type  | prop.type | submit
button with no type  | attr.type | (absent)
explicit type=button | prop.type | button
explicit type=button | attr.type | button
```

The attribute is absent and the property is `submit`, because that is the
default. So a "clear" or "show more" button inside a form submits it, and
the page appears to reload for no reason.

This is the commonest bug in hand-written forms, and `type="button"` is the
whole fix.

| `type` | What it does |
| --- | --- |
| `submit` | Submits the owning form — **the default** |
| `button` | Nothing at all until you add a handler |
| `reset` | Clears the form back to its initial values; readers hit it by accident |

## Form controls do not inherit your font

```html index.html
<style>
  body { font-family: Arial; font-size: 16px; }
  .inherits { font: inherit; }
</style>
<p data-measure="font-size">Body text</p>
<button data-label="button, untouched" data-measure="font-size">Untouched</button>
<button class="inherits" data-label="button with font: inherit" data-measure="font-size">Inheriting</button>
```

```output
element                   | property  | value
--------------------------+-----------+----------
p                         | font-size | 16px
button, untouched         | font-size | 13.3333px
button with font: inherit | font-size | 16px
```

The page asked for 16px and the button is 13.3333px, because the browser's
stylesheet sets a font on form controls. A rule always beats inheritance —
an inherited value is used only when no rule sets the property at all.

That is why `font: inherit` appears in every CSS reset.

## Why it works

The three elements differ in what the browser knows about them, not in how
they look. A `button` and an `a href` each say what they are, so the browser
supplies everything that follows: the role, the tab stop, the keyboard keys,
the disabled state, the form submission. The table above is that list.

A `div` says nothing, and the browser cannot work it out. A click handler is
JavaScript, which the browser cannot read; from the outside the div is a box
with text in it. So the fix is never "add the missing piece" but "use the
element that already has them all".

Space is where a rebuilt button fails. On a real `button` the browser turns
a Space press into a click, so one handler covers both keys. On a div it
does not — the rebuilt control passes a mouse test and fails the exact case
it was built for.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A `<div>` with a click handler | Invisible to every input method except a pointer | If it acts, make it a `<button>` |
| A `<button>` with no `type` in a form | It submits, so "show more" appears to reload the page | `type="button"` on anything that is not the submit control |
| A link that performs an action | Pollutes history, offers "open in new tab" on something that cannot be, ignores Space | A `<button>` when it acts on this page |
| Removing a button's focus ring | A keyboard user loses the only sign of where they are | Replace the indicator; never just remove it |
| Expecting `aria-disabled` to disable | It changes what is announced; the control still works | The real `disabled` attribute |

## Practice

**Is a disabled button still in the tab order?** Predict it, then read all
three.

```html index.html
<button data-label="enabled" data-measure="focusable,prop.disabled">Save</button>
<button disabled data-label="disabled" data-measure="focusable,prop.disabled,attr.disabled">Save</button>
<a href="/html/links/" data-label="link with aria-disabled" aria-disabled="true" data-measure="focusable">Save</a>
```

```output
element                 | property      | value
------------------------+---------------+---------------
enabled                 | focusable     | yes
enabled                 | prop.disabled | false
disabled                | focusable     | no
disabled                | prop.disabled | true
disabled                | attr.disabled | (empty string)
link with aria-disabled | focusable     | yes
```

A disabled button leaves the tab order entirely, which is what you want for
a control nobody can use.

Now the third row. A link with `aria-disabled="true"` is **still focusable
and still works**. The attribute changes what is announced and disables
nothing. If a link must not be followed, remove its `href` or use a button,
which can genuinely be disabled.

:::keypoints
- A link goes somewhere; a button does something. Appearance is a separate decision.
- A `div` with a click handler has no role, no tab stop and no keyboard activation; `tabindex` restores one of the three.
- A `button` inside a form defaults to `type="submit"` — the commonest bug in hand-written forms.
- A real button activates on Enter and Space; a link on Enter only.
- `disabled` removes a control from the tab order; `aria-disabled` only changes what is announced.
- Form controls do not inherit your font, which is why every reset carries `font: inherit`.
:::
