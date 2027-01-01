---
title: Details, summary and dialog
description: Two interactive elements that need no JavaScript. Why a dialog without the open attribute is display none, and what a closed details still contains.
kind: lesson
track: html
block: F · Interactive elements
order: 310
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: details and summary give you a disclosure widget with no JavaScript at all, open by presence of the open attribute. A dialog without open is display none, and the content inside a closed details stays in the document even though it is not part of the rendered text.
faq:
  - question: Do details and summary need JavaScript?
    answer: None. The browser handles the toggling, the keyboard and the announced state. Script is needed only if you want to react to the toggle event.
  - question: Why is my dialog invisible?
    answer: A dialog with no open attribute is display none. Add open for a dialog that is always there, or call showModal from JavaScript for a real modal with a backdrop.
  - question: Is text inside a closed details findable by the browser's find command?
    answer: Modern Chrome and Firefox will search it and open the element to show a match. It is in the document either way, so treat it as published content.
  - question: Can I put anything inside a summary?
    answer: Text and inline content, yes. Keep interactive elements out of it — the summary is itself the control, and a button inside a button cannot be activated unambiguously.
---

`<details>` is a disclosure widget with no JavaScript at all.

```html index.html
<style>body { margin: 0; }</style>
<details data-label="details, closed" data-measure="prop.open,display,children">
  <summary data-label="the summary" data-measure="display">More information</summary>
  <p>Hidden text.</p>
</details>
<details open data-label="details, open" data-measure="prop.open,attr.open">
  <summary>Open already</summary>
  <p>Visible text.</p>
</details>
```

```output
element         | property  | value
----------------+-----------+---------------
details, closed | prop.open | false
details, closed | display   | block
details, closed | children  | summary p
the summary     | display   | list-item
details, open   | prop.open | true
details, open   | attr.open | (empty string)
```

`open` is a boolean attribute like any other — present means open, and the
attribute's value is an empty string. The browser toggles it for you when
the reader clicks, so the markup always reflects the current state.

Note the summary's display: `list-item`. That is where the little triangle
comes from — it is a marker, the same mechanism a list item uses, which is
why `list-style` is how you change or remove it.

The first child must be the `<summary>`. Anything else inside is the content
that the widget shows and hides.

## A dialog is hidden until it is opened

```html index.html
<dialog data-label="dialog, no open attribute" data-measure="display,prop.open"></dialog>
<dialog open data-label="dialog with open" data-measure="display,prop.open"></dialog>
```

```output
element                   | property  | value
--------------------------+-----------+------
dialog, no open attribute | display   | none
dialog, no open attribute | prop.open | false
dialog with open          | display   | block
dialog with open          | prop.open | true
```

A `<dialog>` with no `open` attribute is `display: none`. Not transparent,
not off-screen — absent, exactly like an [audio element without
controls](/html/video-and-audio/).

That is the whole answer to "why can I not see my dialog". It is also why
you cannot simply style it into view: the browser's own stylesheet is
hiding it.

| How you open it | Gives you |
| --- | --- |
| The `open` attribute | A plain, non-modal dialog that sits in the page |
| `showModal()` | A real modal: a backdrop, focus trapped inside, Escape closes it |
| `show()` | Non-modal, opened from script |

`showModal()` is the one worth knowing. It is the only way to get the
backdrop and the trapped focus, and both of those are what make a modal a
modal rather than a box drawn on top.

## Why it works

Both elements move work the browser can do better out of your JavaScript.

A disclosure widget sounds trivial until you list what it owes a reader: a
control that takes focus, activates on Enter *and* Space, announces whether
it is expanded or collapsed, and keeps that state in the markup. Every
hand-built version gets at least one of those wrong, usually the announced
state.

A modal owes even more: the backdrop, focus moved inside and trapped there,
Escape to close, and the rest of the page made inert. `showModal()` is a
single call that does all of it correctly.

`display: none` as the default for a dialog is deliberate. A dialog's
content is usually not meant to be read in page order, so the browser hides
it until something opens it rather than making you hide it yourself.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Styling a `<dialog>` to make it visible | The browser's stylesheet hides it; you are fighting the wrong thing | Use `open`, or `showModal()` |
| Using `open` where you wanted a modal | No backdrop, no focus trap, no Escape | `showModal()` |
| A `<summary>` that is not the first child | The browser supplies its own summary and yours becomes content | Put `<summary>` first |
| A button or link inside a `<summary>` | The summary is already the control, and the nesting is ambiguous | Keep it to text |
| Putting secrets in a closed `<details>` | The content is in the document and the browser can search it | Do not send what must not be read |
| Removing the triangle with `display` | It is a list marker | `list-style: none`, or style the marker |

## Practice

**Is the content of a closed `<details>` part of the page's text?** Predict
both readings.

```html index.html
<details data-label="closed details" data-measure="prop.open,dom.text,text">
  <summary>Show the answer</summary>
  <p>The answer is 42.</p>
</details>
```

```output
element        | property  | value
---------------+-----------+-------------------------------------------
closed details | prop.open | false
closed details | dom.text  | \n  Show the answer\n  The answer is 42.\n
closed details | text      | Show the answer
```

Two different answers, which is the point. `dom.text` — what the parser
stored — holds the whole thing, answer included. `text`, the rendered
reading, is only the summary.

So the hidden content is genuinely in the document. It was downloaded, it is
in the source, and the browser's find command will search it. Hidden from
view is not hidden from the reader.

:::keypoints
- `<details>` and `<summary>` are a complete disclosure widget with no JavaScript.
- `open` is a boolean attribute, and the browser updates it as the reader toggles.
- A `<summary>` is `display: list-item`, which is where the triangle comes from.
- A `<dialog>` with no `open` attribute is `display: none`.
- `showModal()` is the only way to get a backdrop, trapped focus and Escape to close.
- The content of a closed `details` is in the document and searchable — hidden from view is not hidden.
:::
