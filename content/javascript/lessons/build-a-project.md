---
title: Build one small project
description: Put the whole track together — a task list with a data layer, validation, storage, rendering and tests that run with nothing installed.
kind: lesson
track: javascript
block: G · In the browser
order: 45
runtime: javascript
version: Node 24 / ES2024
tested: yes
reviewed: 2026-12-19
answer: This lesson builds a working task list in four modules, using what the track covered — pure functions for the data, validation that throws, storage behind an interface, event delegation for the UI, and tests with no framework.
faq:
  - question: Why separate the logic from the DOM?
    answer: Because logic that never touches the DOM can be tested in Node, reasoned about, and reused. Keep the rendering as a thin layer that takes state and produces markup.
  - question: Why not use a framework?
    answer: For something this size a framework adds more to learn than it saves. The structure here — state, pure updates, render — is what every framework implements, so learning it first makes the framework make sense.
  - question: Should state be mutable or replaced?
    answer: Replace it. Returning a new array from each operation makes the change obvious, makes undo trivial, and avoids the class of bug where something changed and nothing knows why.
  - question: What should I build after this?
    answer: Something with real input you did not choose — a public API, a file you export from an app you use, a form with awkward validation. Real data is what teaches error handling.
---

A task list, in four modules. Every block below runs.

What this uses from the track:

| Piece | Lesson it comes from |
| --- | --- |
| Pure functions over state | Array methods |
| Validation that throws | Throwing errors |
| Storage behind an interface | Modules |
| Event delegation | The DOM and events |
| Tests with no framework | — |

The shape that makes it testable: **logic in modules, a thin DOM layer**.

## The layout

```text
tasks/
├── src/
│   ├── model.js      what a task is, and what makes it valid
│   ├── store.js      loading and saving
│   ├── render.js     state -> markup
│   └── app.js        wiring, the only file that touches the DOM
├── tests/
│   └── model.test.js
└── package.json
```

The only file that knows about the DOM is `app.js`. Everything else is
testable in Node — which is why every example on this page can be run.

## The model: pure functions

```javascript model.js
const VALID_STATUS = new Set(["todo", "doing", "done"]);

export const makeTask = ({ title, status = "todo" }) => {
  const text = String(title ?? "").trim();
  if (text === "") throw new RangeError("title must not be empty");
  if (!VALID_STATUS.has(status)) {
    throw new RangeError(`status must be one of ${[...VALID_STATUS].join(", ")}, got ${status}`);
  }
  return Object.freeze({ id: crypto.randomUUID(), title: text, status, created: Date.now() });
};

export const addTask = (tasks, task) => [...tasks, task];
export const removeTask = (tasks, id) => tasks.filter((t) => t.id !== id);
export const setStatus = (tasks, id, status) =>
  tasks.map((t) => (t.id === id ? { ...t, status } : t));
export const countByStatus = (tasks) =>
  tasks.reduce((counts, t) => ({ ...counts, [t.status]: (counts[t.status] ?? 0) + 1 }), {});

const first = makeTask({ title: "  write the lesson  " });
console.log(first.title, first.status, typeof first.id);

for (const bad of [{ title: "" }, { title: "x", status: "nope" }]) {
  try {
    makeTask(bad);
  } catch (error) {
    console.log(`${error.name}: ${error.message}`);
  }
}
```

```output
write the lesson todo string
RangeError: title must not be empty
RangeError: status must be one of todo, doing, done, got nope
```

Three decisions worth copying: validate once at construction, `Object.freeze`
so nothing can change a task behind your back, and every operation returns a
**new** array rather than mutating the old one.

## Operations are pure

```javascript
const makeTask = ({ title, status = "todo" }) =>
  Object.freeze({ id: `id-${title}`, title, status });

const addTask = (tasks, task) => [...tasks, task];
const setStatus = (tasks, id, status) =>
  tasks.map((t) => (t.id === id ? { ...t, status } : t));
const removeTask = (tasks, id) => tasks.filter((t) => t.id !== id);

const empty = [];
const one = addTask(empty, makeTask({ title: "a" }));
const two = addTask(one, makeTask({ title: "b" }));
const done = setStatus(two, "id-a", "done");
const fewer = removeTask(done, "id-b");

console.log(empty.length, one.length, two.length);
console.log(done.map((t) => `${t.title}:${t.status}`));
console.log(fewer.map((t) => t.title));
console.log("the original list never changed:", two.map((t) => t.status));
```

```output
0 1 2
[ 'a:done', 'b:todo' ]
[ 'a' ]
the original list never changed: [ 'todo', 'todo' ]
```

Every earlier version still exists and is unchanged. Undo is one line, and no
part of the program can be surprised by a list changing under it.

## Storage behind an interface

```javascript store.js
const makeStore = (backend) => ({
  load() {
    const raw = backend.getItem("tasks");
    if (!raw) return [];                     // first run is not an error
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];                             // corrupt data is not a crash
    }
  },
  save(tasks) {
    backend.setItem("tasks", JSON.stringify(tasks));
  },
});

// A stand-in for localStorage, which is also how you test the real thing
const memory = new Map();
const fakeBackend = {
  getItem: (k) => memory.get(k) ?? null,
  setItem: (k, v) => memory.set(k, v),
};

const store = makeStore(fakeBackend);
console.log(store.load());

store.save([{ id: "1", title: "a", status: "todo" }]);
console.log(store.load());

memory.set("tasks", "<html>not json</html>");
console.log("corrupt data:", store.load());
```

```output
[]
[ { id: '1', title: 'a', status: 'todo' } ]
corrupt data: []
```

Taking the backend as an argument is what makes this testable: the real app
passes `localStorage`, the test passes a `Map`.

## Rendering is a pure function too

```javascript render.js
const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );

const renderTask = (task) =>
  `<li class="task task--${task.status}" data-id="${task.id}">` +
  `<span>${escapeHtml(task.title)}</span>` +
  `<button data-action="toggle">${task.status === "done" ? "undo" : "done"}</button>` +
  `</li>`;

export const renderList = (tasks) =>
  tasks.length === 0
    ? `<p class="empty">Nothing yet.</p>`
    : `<ul class="tasks">${tasks.map(renderTask).join("")}</ul>`;

console.log(renderList([]));
console.log(renderList([{ id: "1", title: "write <script>", status: "todo" }]));
```

```output
<p class="empty">Nothing yet.</p>
<ul class="tasks"><li class="task task--todo" data-id="1"><span>write &lt;script&gt;</span><button data-action="toggle">done</button></li></ul>
```

Note the escaping. The title came from a person, so `<script>` must arrive as
text — this is the one line between a task list and a cross-site scripting
hole.

## The DOM layer, which is deliberately thin

```text
// app.js — the only file that touches the DOM
import { makeTask, addTask, setStatus } from "./model.js";
import { makeStore } from "./store.js";
import { renderList } from "./render.js";

const store = makeStore(localStorage);
const list = document.querySelector("#list");
const form = document.querySelector("#new-task");

let state = store.load();

const update = (next) => {
  state = next;
  store.save(state);
  list.innerHTML = renderList(state);     // our own markup, already escaped
};

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const input = form.elements.title;
  try {
    update(addTask(state, makeTask({ title: input.value })));
    input.value = "";
  } catch (error) {
    form.querySelector(".error").textContent = error.message;
  }
});

// one listener for every row, now and in future
list.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action='toggle']");
  if (!button) return;
  const id = button.closest("[data-id]").dataset.id;
  const task = state.find((t) => t.id === id);
  update(setStatus(state, id, task.status === "done" ? "todo" : "done"));
});

update(state);
```

Four jobs only: read input, call the model, save, re-render. All the thinking
happens in files that never mention `document`.

## Tests, with nothing installed

```javascript model.test.js
const checks = [];
const check = (name, condition) => checks.push(`${condition ? "PASS" : "FAIL"} ${name}`);

const makeTask = ({ title, status = "todo" }) => {
  const text = String(title ?? "").trim();
  if (text === "") throw new RangeError("title must not be empty");
  return { id: `id-${text}`, title: text, status };
};
const setStatus = (tasks, id, status) =>
  tasks.map((t) => (t.id === id ? { ...t, status } : t));

check("trims the title", makeTask({ title: "  a  " }).title === "a");
check("defaults to todo", makeTask({ title: "a" }).status === "todo");

try {
  makeTask({ title: "   " });
  check("rejects an empty title", false);
} catch {
  check("rejects an empty title", true);
}

const tasks = [makeTask({ title: "a" }), makeTask({ title: "b" })];
const updated = setStatus(tasks, "id-a", "done");
check("sets one status", updated[0].status === "done");
check("leaves the others alone", updated[1].status === "todo");
check("does not mutate the input", tasks[0].status === "todo");

console.log(checks.join("\n"));
```

```output
PASS trims the title
PASS defaults to todo
PASS rejects an empty title
PASS sets one status
PASS leaves the others alone
PASS does not mutate the input
```

That is a real test suite. Node's built-in `node --test`, or Vitest, gives you
better output — the value is in the six cases, not the framework.

## Why it works

Every decision here exists to keep the thinking out of the DOM layer:

- **`model.js` knows nothing about storage or the page.** You can validate and
  update tasks in a test.
- **`store.js` takes its backend as an argument.** The test passes a `Map`.
- **`render.js` is a pure function from state to a string.** You can assert on
  its output without a browser.
- **`app.js` wires them together** and is the only place a selector appears.

Push the logic down into importable functions and keep the entry point thin.
That one habit is the difference between a project you can change in six
months and one you rewrite.

## Common mistakes

| Mistake | What it costs | The fix |
| --- | --- | --- |
| All the logic inside the event handler | Nothing can be imported or tested, and the handler grows until nobody will touch it | Functions in modules, a thin handler |
| `innerHTML` with text a person typed | Script injection | Escape it, or build nodes with `textContent` |
| Mutating the state array in place | Nothing can tell what changed, and undo becomes impossible | Return a new array |
| Crashing on missing or corrupt stored data | First run always fails | Both are normal — return an empty list |

## Practice

Extend it, roughly in order of difficulty: add a filter for status; persist the
filter in the URL hash so a reload keeps it; add an undo by keeping the
previous state; add a due date and sort by it; then replace `localStorage` with
a small API using `fetch`, which changes `store.js` and nothing else — which is
the point of having written it that way.

:::keypoints
- Keep the logic in modules and the DOM layer thin — that is what makes it testable.
- Pure functions that return new state make rendering and undo straightforward.
- Put storage behind an interface so it can be swapped or faked in a test.
- One delegated listener beats one listener per row.
- Missing or corrupt stored data is a normal state, not an error.
:::
