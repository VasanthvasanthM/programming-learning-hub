---
title: Buttons against links, and the clickable div
description: A link goes somewhere, a button does something, and a div with a click handler does neither for a keyboard. Measured: focus, default type and inherited font.
kind: lesson
track: html
block: C · Links, images and embeds
order: 10
runtime: html
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Use a link when activating it takes the reader somewhere, and a button when it performs an action on this page. A div with a click handler is neither: it cannot be focused, has no role and cannot be activated from a keyboard, which the measurements below show directly.
faq:
  - question: What type is a button inside a form by default?
    answer: Submit. A button with no type attribute submits the form, which is why a "show more" button inside a form reloads the page unexpectedly.
  - question: Can I make a div accessible with tabindex and a click handler?
    answer: Partly. tabindex makes it focusable, but you still have to add a role, handle Enter and Space yourself, and manage the disabled state. A button does all of it already.
  - question: Why does my button not inherit the page font?
    answer: Form controls do not inherit font by default; the browser gives them their own. The fix is one line, font: inherit, and it is in every reset for this reason.
  - question: Should a link ever be styled as a button?
    answer: Yes, and that is fine. The appearance is a design choice; the element should still match what activating it does.
---

The rule is short. **A link goes somewhere. A button does something.** If
activating it changes the URL, it is a link; if it acts on this page, it is a
button. Everything else on this page is the evidence for why the choice
matters more than the appearance.

On this page you will learn:

- what a `<button>` arrives with that a styled `<div>` never will
- why a button inside a form submits it unless you say otherwise
- why form controls ignore the font you set on the page
- what `disabled` does that `aria-disabled` does not

:::syntax
```html
<a href="/orders/">Go to orders</a>
<button type="button">Clear the form</button>
```

The element follows from what activating it does, never from how it looks.
Styling a link as a button is fine; using the wrong element is not.
:::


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
beside it. For anyone using a keyboard, a switch or a screen reader, it does
not exist as a control at all. Adding `tabindex="0"` fixes the focus and
nothing else: no role, no Enter or Space handling, no disabled state.

| | `<a href>` | `<button>` | `<div>` with a click handler |
| --- | --- | --- | --- |
| Role announced | `link` | `button` | `generic` — none |
| In the tab order | Yes | Yes | No, until you add `tabindex="0"` |
| Activated by Enter | Yes | Yes | Only if you write the handler |
| Activated by Space | No | Yes | Only if you write the handler |
| Can be disabled | No | Yes, with `disabled` | No |
| Submits a form | No | Yes, by default | No |
| Offers "open in a new tab" | Yes | No | No |
| Changes the URL | Yes | No | No |

:::note
Read the last column downwards. `tabindex="0"` fixes exactly one row of it.
The role, the keyboard activation, the disabled state and the form
participation are all still missing, and no attribute brings them back.
:::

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

Read the first pair. The attribute is absent and the property is `submit`,
because that is the default. So a "clear" or "show more" button inside a form
submits it. The page appears to reload for no reason. This is one of the
commonest bugs in hand-written forms, and `type="button"` is the whole fix.

| `type` | What it does | Use it for |
| --- | --- | --- |
| `submit` | Submits the owning form — **the default** | The one control that submits |
| `button` | Nothing at all until you add a handler | Every other button inside a form |
| `reset` | Clears the form back to its initial values | Almost never; readers hit it by accident |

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

The page asked for 16px. The button is 13.3333px, because the browser's own
stylesheet sets a font on form controls. A rule always beats inheritance: an
inherited value is used only when no rule sets the property at all. That is
why `font: inherit` appears in every CSS reset.

## Why it works

The three elements differ in what the browser knows about them, not in what
they look like.

A `<button>` and an `<a href>` each say what they are. The browser can then
supply everything that follows. The role. The tab stop. The keyboard keys.
The disabled state, the form submission, the "open in a new tab" menu. The
table above is simply that list.

A `<div>` says nothing, and the browser cannot work it out. A click handler is
JavaScript, which the browser cannot read. From the outside the div is a box
with text in it. That is why the fix is never "add the missing piece" but "use
the element that already has them all".

Enter and Space are where a rebuilt button fails. On a real `<button>` the
browser turns a Space press into a click, so one `click` handler covers both
keys. On a div it does not. The rebuilt control passes a mouse test and fails
the exact case it was built for.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A `<div>` or `<span>` with a click handler | Invisible to every input method except a pointer | If it acts, make it a `<button>` |
| A `<button>` with no `type` inside a form | It submits, so "show more" appears to reload the page for no reason | Write `type="button"` on anything that is not the submit control |
| A link that performs an action | Pollutes history, offers "open in new tab" on something that cannot be opened, and ignores Space | Use a `<button>` when it acts on this page |
| Removing a button's styling and forgetting the focus ring | A keyboard user loses the only indication of where they are | Replace the focus indicator; never simply remove it |
| Expecting `aria-disabled` to disable something | It changes only what is announced — the control is still focusable and still works | Use the real `disabled` attribute, on an element that supports it |
| Leaving a control's font alone | The default stylesheet sets 13.3333px, and inheritance cannot override a rule | Add `font: inherit`, which is why every reset contains it |

## Practice

**Is a disabled button still in the tab order?** Predict it, then read both
measurements.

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

A disabled button leaves the tab order entirely. That is what you want for a
control nobody can use.

Now read the third row. A link with `aria-disabled="true"` is **still
focusable and still works**. The attribute changes what is announced and
disables nothing. If a link must not be followed, remove its `href` or use a
button, which can genuinely be disabled.

:::keypoints
- A link goes somewhere; a button does something. The appearance is a separate decision.
- A `<div>` with a click handler has no role, no tab stop and no keyboard activation, and `tabindex` restores only one of the three.
- A `<button>` inside a form defaults to `type="submit"` — the commonest bug in hand-written forms.
- A real button activates on both Enter and Space; a link activates on Enter only.
- `disabled` removes a control from the tab order; `aria-disabled` only changes what is announced.
- Form controls do not inherit your font, because the default stylesheet sets one — hence `font: inherit`.
:::
