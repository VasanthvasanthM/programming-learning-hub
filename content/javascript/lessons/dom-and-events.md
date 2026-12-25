---
title: The DOM and events
description: Selecting and changing elements, how events bubble, why delegation beats a listener per row, and the two habits that prevent most DOM bugs.
kind: lesson
track: javascript
block: G · In the browser
order: 43
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: The DOM is an object model of the page that JavaScript can read and change. Events travel down to the target and back up, and that bubbling is what lets one listener on a container handle every row inside it.
faq:
  - question: Why is querySelector returning null?
    answer: Because the element does not exist yet. A script in the head runs before the body is parsed — add defer to the script tag, or put it at the end of the body.
  - question: What is the difference between textContent and innerHTML?
    answer: textContent sets text and is safe. innerHTML parses the string as HTML, so any user-supplied content in it becomes a script injection risk. Default to textContent.
  - question: What is event delegation?
    answer: One listener on a parent that handles events from any child, using event.target to find which. It is less memory, and it keeps working for rows added later.
  - question: Why does my form reload the page?
    answer: Because a submit event's default action is to navigate. Call event.preventDefault() in the handler if you are handling the submission yourself.
---

The DOM only exists in a browser, so the snippets marked as page code below are
shown rather than executed. The **event mechanics** underneath them are the
standard `EventTarget` interface, which Node also implements — so those parts
on this page are run and verified like every other example.

**The everyday API**

| Job | Use |
| --- | --- |
| Find one element | `document.querySelector(".x")` |
| Find all of them | `document.querySelectorAll(".x")` |
| Set text **safely** | `el.textContent = value` |
| Add or remove a class | `el.classList.add/remove/toggle` |
| Listen | `el.addEventListener("click", fn)` |
| Read a form field | `input.value` — always a string |

:::warning
`innerHTML` with text a person typed is a script-injection hole. Use
`textContent`.
:::

## Selecting

```text
const title = document.querySelector("#title");        // first match, any CSS selector
const rows = document.querySelectorAll(".row");        // all matches, a static list
const byId = document.getElementById("title");         // marginally faster, id only

console.log(rows.length);
rows.forEach((row) => console.log(row.textContent));
```

`querySelectorAll` returns a `NodeList`, not an array. It has `forEach`, but
not `map` or `filter` — spread it when you need those: `[...rows].map(...)`.

## Changing

```text
title.textContent = "Safe: treated as text";
title.innerHTML = "<em>parsed as HTML</em>";            // only for trusted content

title.classList.add("active");
title.classList.toggle("open", isOpen);
title.dataset.userId = "42";                            // data-user-id="42"
title.setAttribute("aria-expanded", "true");

const row = document.createElement("li");
row.textContent = "new row";
list.append(row);
row.remove();
```

`textContent` is the default. `innerHTML` with anything a user typed is how
cross-site scripting happens.

## Why it works — events bubble

An event fires on the deepest element and then travels **up** through every
ancestor. That is the entire basis of delegation. Here it is with real
`EventTarget` objects, which behave the same way:

```javascript
class Node extends EventTarget {
  constructor(name, parent = null) {
    super();
    this.name = name;
    this.parent = parent;
  }

  // what a browser does for you: pass the event to each ancestor in turn
  emit(type, detail) {
    let current = this;
    while (current) {
      current.dispatchEvent(new CustomEvent(type, { detail }));
      current = current.parent;
    }
  }
}

const list = new Node("ul");
const row = new Node("li", list);

list.addEventListener("click", (event) => console.log("list heard:", event.detail));
row.addEventListener("click", (event) => console.log("row heard:", event.detail));

row.emit("click", "a click on the row");
```

```output
row heard: a click on the row
list heard: a click on the row
```

The row heard it first, then the list — target, then ancestors. In a real page
you attach **one** listener to the list and read `event.target` to find which
row was clicked.

## Delegation, and why it matters

```text
// One listener, works for rows that do not exist yet
list.addEventListener("click", (event) => {
  const row = event.target.closest("li");
  if (!row || !list.contains(row)) return;
  console.log("clicked row", row.dataset.id);
});
```

Compare with a listener per row: a thousand rows means a thousand listeners,
all of which must be removed when the rows are replaced, and none of which
exist for a row added a second later.

`event.target` is what was clicked; `event.currentTarget` is what the listener
is attached to. `closest` walks up from the target to the nearest matching
ancestor.

## Default actions and propagation

```text
form.addEventListener("submit", (event) => {
  event.preventDefault();          // stop the page navigating
  const data = Object.fromEntries(new FormData(form));
  console.log(data);
});

link.addEventListener("click", (event) => {
  event.stopPropagation();         // stop it reaching ancestors — use sparingly
});
```

`preventDefault` stops the browser's built-in response. `stopPropagation`
stops the event travelling, and it breaks delegation on any ancestor — reach
for it rarely.

## Removing listeners

```javascript
const target = new EventTarget();
const heard = [];
const handler = (event) => heard.push(event.type);

target.addEventListener("ping", handler);
target.dispatchEvent(new Event("ping"));

target.removeEventListener("handler-must-match", handler);   // wrong type: no effect
target.dispatchEvent(new Event("ping"));

target.removeEventListener("ping", handler);
target.dispatchEvent(new Event("ping"));

console.log(heard);

const once = new EventTarget();
let count = 0;
once.addEventListener("go", () => { count += 1; }, { once: true });
once.dispatchEvent(new Event("go"));
once.dispatchEvent(new Event("go"));
console.log("once fired", count, "time");
```

```output
[ 'ping', 'ping' ]
once fired 1 time
```

`removeEventListener` needs the **same function reference**, which is why an
inline arrow can never be removed. `{ once: true }` and an `AbortSignal` are
the modern alternatives:

```javascript
const target = new EventTarget();
const controller = new AbortController();
let fired = 0;

target.addEventListener("tick", () => { fired += 1; }, { signal: controller.signal });
target.dispatchEvent(new Event("tick"));

controller.abort();                 // removes every listener using this signal
target.dispatchEvent(new Event("tick"));

console.log("fired", fired, "time");
```

```output
fired 1 time
```

One `abort()` removes every listener registered with that signal — the tidiest
way to clean up a component.

## Reading a form

```text
const form = document.querySelector("#signup");

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(form));
  // every value is a string, even from type="number"
  const age = Number(values.age);
  if (Number.isNaN(age)) return showError("age must be a number");
  save({ ...values, age });
});
```

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A script without `defer` | Elements below it do not exist — `querySelector` gives `null` | Add `defer` |
| `innerHTML` with user content | Script injection | `textContent` |
| A listener per row | Thousands of listeners, and none on rows added later | Delegate to the container |
| Removing an inline arrow listener | There is no reference to remove | Keep a reference, or use `{ once: true }` / an `AbortSignal` |

## Practice

<details><summary>Why does this handler run for clicks on the whole page?</summary>

```text
document.addEventListener("click", (event) => {
  console.log(event.currentTarget === document);   // always true
  console.log(event.target.tagName);               // what was actually clicked
});
```

Because every click bubbles up to `document`. `currentTarget` is where the
listener lives and never changes; `target` is the element that was clicked and
is the one you want. Filtering with `event.target.closest(".row")` turns this
into delegation.

</details>

:::keypoints
- The DOM is an object model of the page that JavaScript reads and changes.
- An event travels **down** to the target and then **bubbles up** again.
- Bubbling is what makes delegation work: one listener on a container handles every row.
- `textContent` is safe; `innerHTML` with user input is not.
- `preventDefault` stops the browser's action; `stopPropagation` stops the bubbling.
:::
