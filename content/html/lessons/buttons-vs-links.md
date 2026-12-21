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
beside it, and for anyone using a keyboard, a switch, or a screen reader it
does not exist as a control. Adding `tabindex="0"` fixes the focus and none of
the rest: no role, no Enter or Space handling, no disabled state.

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

Read the first pair. The attribute is absent and the property is `submit` —
the default. A "clear" or "show more" button inside a form with no `type`
submits the form and appears to reload the page for no reason. This is one of
the most common bugs in hand-written forms, and `type="button"` is the whole
fix.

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
default stylesheet sets a font on form controls and that beats inheritance —
an inherited value is only used when no rule sets the property at all. This
is exactly why `font: inherit` appears in every CSS reset.

## Why it works

The three elements differ in what the browser knows about them, not in what
they look like.

A `<button>` arrives with a role of `button`, a place in the tab order,
activation on both Enter and Space, a `disabled` state that removes it from
the tab order, and participation in form submission. A `<a href>` arrives with
a role of `link`, a place in the tab order, activation on Enter only, and a
context menu offering "open in new tab" — because the browser knows a link is
a navigation.

A `<div>` arrives with none of that, and crucially there is no way for the
browser to infer it. A click handler is JavaScript the browser cannot
introspect; from the outside, the div is a box with text in it. This is why
the fix is never "add the missing piece" but "use the element that has all of
them".

The Enter-and-Space difference is the one people trip over when they rebuild a
button. A screen-reader user pressing Space on a custom control expects it to
activate; if the handler only listens for `click`, it will, because browsers
synthesise a click from Space on real buttons — but not on a div. So the
rebuilt version works under testing with a mouse and fails under exactly the
condition it was supposedly built for.

## Common mistakes

**A `<div>` or `<span>` with a click handler.** Invisible to every input
method except a pointer. If it acts, it is a button.

**A `<button>` with no `type` inside a form.** It submits. Write
`type="button"` for anything that is not the submit control.

**A link that performs an action.** `<a href="#" onclick="deleteItem()">`
pollutes browser history, offers "open in new tab" on something that cannot be
opened, and activates on Enter but not Space.

**Removing a button's styling and forgetting the focus ring.** It is the only
indication a keyboard user has of where they are. Replace it, never just
remove it.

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

A disabled button is removed from the tab order entirely, which is the
behaviour you want for a control that cannot be used. Note the third row: a
link with `aria-disabled="true"` is **still focusable and still works** —
`aria-disabled` only changes what is announced, it does not disable anything.
If a link must not be followed, remove its `href`, or use a button that can
genuinely be disabled.
