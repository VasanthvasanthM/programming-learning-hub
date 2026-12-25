---
title: Command: a request you can store, queue and undo
description: Turning a method call into an object. Why the undo information has to live in the command, and what that buys beyond an undo button.
kind: lesson
track: lld
block: Patterns
order: 20
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A command turns a method call into an object, so a request can be stored, queued, logged, retried or undone. The design detail that matters is that each command captures the information needed to reverse itself, because once the action has run the document no longer knows what was there.
faq:
  - question: Why not just keep snapshots of the whole document?
    answer: Because it costs memory proportional to document size for every edit. Commands store only the difference, which is why real editors use them. Snapshots are a reasonable fallback for small state, and the two are often combined.
  - question: Why must a new command clear the redo stack?
    answer: Because redo replays commands recorded after the current position. Once you edit from that position, those commands were computed against a document that no longer exists, so replaying them would apply changes at the wrong offsets.
  - question: Is a command the same as a function?
    answer: A function with no arguments is the simplest command, and in Python it is often enough. You need the object when the request must also carry its reverse, its name for an audit log, or its arguments for serialising into a queue.
  - question: Where does this pattern appear outside editors?
    answer: Every job queue is this pattern: a serialised command, stored, picked up by a worker, retried on failure. So is every migration framework, where up() and down() are do and undo.
---

A command turns a method call into an object, so a request can be stored,
queued, logged, retried or undone.

On this page you will learn:

- why the undo information has to live in the command and not in the receiver
- what having the request as an object buys beyond an undo button
- why a new edit must clear the redo stack
- which commands can be immutable, and which cannot be

:::syntax
```python
@dataclass
class Delete(Command):
    at: int
    length: int
    removed: str = ""        # filled in by do(), and needed by undo()

    def do(self, document: Document) -> None:
        self.removed = document.delete(self.at, self.length)

    def undo(self, document: Document) -> None:
        document.insert(self.at, self.removed)
```

Two methods and one field. That field is what makes the request reversible,
because after `do` runs the deleted text exists nowhere else.
:::

| Participant | Here | Its job |
| --- | --- | --- |
| Command interface | `Command` | `do` and `undo`, both taking the receiver |
| Concrete commands | `Insert`, `Delete` | Carry their arguments, and whatever `undo` will need |
| Invoker | `Editor` | Runs commands and keeps the two stacks |
| Receiver | `Document` | Does the work, and knows nothing about history |

| Because the request is an object | You get |
| --- | --- |
| It can go in a list, a queue, or a broker | Every background job system: a serialised command, stored, picked up, retried |
| It can be written to a log | An audit trail that reads as intent rather than as state diffs — replaying it is event sourcing |
| It can hold other commands | A `Macro` whose `do` runs forwards and whose `undo` runs **backwards**: multi-step undo in nine lines, and it nests |
| It carries its own reverse | Undo that costs the size of the *change*, not the size of the document |

## An editor with undo and redo

```python
from abc import ABC, abstractmethod
from dataclasses import dataclass


class Document:
    def __init__(self) -> None:
        self.text = ""

    def insert(self, at: int, value: str) -> None:
        self.text = self.text[:at] + value + self.text[at:]

    def delete(self, at: int, length: int) -> str:
        removed = self.text[at : at + length]
        self.text = self.text[:at] + self.text[at + length :]
        return removed


class Command(ABC):
    @abstractmethod
    def do(self, document: Document) -> None: ...

    @abstractmethod
    def undo(self, document: Document) -> None: ...


@dataclass
class Insert(Command):
    at: int
    value: str

    def do(self, document: Document) -> None:
        document.insert(self.at, self.value)

    def undo(self, document: Document) -> None:
        document.delete(self.at, len(self.value))


@dataclass
class Delete(Command):
    at: int
    length: int
    removed: str = ""        # filled in by do(), and needed by undo()

    def do(self, document: Document) -> None:
        self.removed = document.delete(self.at, self.length)

    def undo(self, document: Document) -> None:
        document.insert(self.at, self.removed)


class Editor:
    def __init__(self) -> None:
        self.document = Document()
        self._done: list[Command] = []
        self._undone: list[Command] = []

    def run(self, command: Command) -> None:
        command.do(self.document)
        self._done.append(command)
        self._undone.clear()          # a new edit invalidates the redo stack

    def undo(self) -> None:
        if self._done:
            command = self._done.pop()
            command.undo(self.document)
            self._undone.append(command)

    def redo(self) -> None:
        if self._undone:
            command = self._undone.pop()
            command.do(self.document)
            self._done.append(command)


editor = Editor()
editor.run(Insert(0, "hello world"))
print("after insert:", repr(editor.document.text))
editor.run(Delete(5, 6))
print("after delete:", repr(editor.document.text))
editor.undo()
print("after undo:  ", repr(editor.document.text))
editor.undo()
print("after undo:  ", repr(editor.document.text))
editor.redo()
print("after redo:  ", repr(editor.document.text))
```

```output
after insert: 'hello world'
after delete: 'hello'
after undo:   'hello world'
after undo:   ''
after redo:   'hello world'
```

## Why it works — the document cannot undo anything

Look at `Delete.removed`. Before `do` runs, the deleted text exists in the
document. Afterwards it exists nowhere, so `undo` has to have kept it.

That single field is the whole reason this is a pattern rather than a pair of
stacks. **Undo is not a property of the receiver, it is a property of the
request**, because only the request knows what the world looked like before it
ran. Push the responsibility into the document and you get a document that must
keep a history of everything — which is the snapshot approach, and it costs the
size of the document per edit.

Three further things fall out of having the request as an object, and they are
what make this worth more than an undo button:

**It can be queued.** A command is data plus behaviour, so it can go into a list,
a priority queue, or — once serialised — a message broker. Every background job
system is this pattern with the command written to a database.

**It can be logged.** A list of commands is an audit trail that reads as intent
("inserted 11 characters at 0") rather than as state diffs. Replaying the log
reconstructs the document, which is the basis of event sourcing.

**It can be composed.** A `Macro` command holding a list of commands, whose `do`
runs them forwards and whose `undo` runs them **backwards**, is a complete
multi-step undo in nine lines — and it is itself a `Command`, so it nests.

```text
   invoker                command                      receiver
  +--------+   do()      +------------------+   edits  +----------+
  | Editor |------------>| <<abstract>>     |--------->| Document |
  +--------+   undo()    |     Command      |          +----------+
  | _done  |             +------------------+          | insert   |
  | _undone|             | do(doc)          |          | delete   |
  +--------+             | undo(doc)        |          +----------+
      |                  +------------------+
      | holds                 ^        ^
      v                       |        |
  [ Insert, Delete, ... ]  Insert    Delete
                                     (carries `removed`)
```

The redo stack being cleared by `run` is the other detail worth keeping. Those
recorded commands were computed against offsets in a document that no longer
exists; replaying them after a new edit would apply changes in the wrong places.
Clearing is not laziness, it is correctness.

## The same pattern in Java

```java
import java.util.ArrayDeque;
import java.util.Deque;

public class EditorCommands {

    static final class Document {
        private final StringBuilder text = new StringBuilder();

        void insert(int at, String value) { text.insert(at, value); }

        String delete(int at, int length) {
            String removed = text.substring(at, at + length);
            text.delete(at, at + length);
            return removed;
        }

        String text() { return text.toString(); }
    }

    interface Command {
        void doIt(Document document);
        void undo(Document document);
    }

    record Insert(int at, String value) implements Command {
        public void doIt(Document document) { document.insert(at, value); }
        public void undo(Document document) { document.delete(at, value.length()); }
    }

    /** Not a record: `removed` is discovered by doIt(), so it must be mutable. */
    static final class Delete implements Command {
        private final int at;
        private final int length;
        private String removed = "";

        Delete(int at, int length) { this.at = at; this.length = length; }

        public void doIt(Document document) { removed = document.delete(at, length); }
        public void undo(Document document) { document.insert(at, removed); }
    }

    static final class Editor {
        final Document document = new Document();
        private final Deque<Command> done = new ArrayDeque<>();
        private final Deque<Command> undone = new ArrayDeque<>();

        void run(Command command) {
            command.doIt(document);
            done.push(command);
            undone.clear();
        }

        void undo() {
            if (!done.isEmpty()) {
                Command command = done.pop();
                command.undo(document);
                undone.push(command);
            }
        }

        void redo() {
            if (!undone.isEmpty()) {
                Command command = undone.pop();
                command.doIt(document);
                done.push(command);
            }
        }
    }

    public static void main(String[] args) {
        Editor editor = new Editor();
        editor.run(new Insert(0, "hello world"));
        System.out.println("after insert: '" + editor.document.text() + "'");
        editor.run(new Delete(5, 6));
        System.out.println("after delete: '" + editor.document.text() + "'");
        editor.undo();
        System.out.println("after undo:   '" + editor.document.text() + "'");
        editor.undo();
        System.out.println("after undo:   '" + editor.document.text() + "'");
        editor.redo();
        System.out.println("after redo:   '" + editor.document.text() + "'");
    }
}
```

```output
after insert: 'hello world'
after delete: 'hello'
after undo:   'hello world'
after undo:   ''
after redo:   'hello world'
```

Note that `Insert` is a record and `Delete` is not. A record's fields are final,
and `Delete` has to store what it found during `do`, so it cannot be one. That is
a small, honest signal worth noticing in a design: **a command that captures state
during execution is mutable, and a command that knows everything up front is
not.** Where you can, compute the undo information in the constructor and keep
the command immutable — it makes the history safe to share between threads.

`ArrayDeque` is the right stack here; `java.util.Stack` is a legacy class that
extends `Vector` and synchronises every call, which is both slower and an example
of the inheritance mistake the composition page describes.

Which commands can be frozen:

| The command | Mutable? | Why |
| --- | --- | --- |
| Knows everything up front (`Insert`) | No — keep it frozen | Safe to store, and safe to share between threads |
| Discovers state while running (`Delete`) | Yes, necessarily | It must keep what it found, and it found it during `do` |
| Could read what it needs before running | No | Prefer this wherever you can: compute the undo information in the constructor |

:::warning
`run` must clear the redo stack. Those recorded commands were computed against
offsets in a document that no longer exists, so replaying them after a new edit
applies changes in the wrong places. Clearing is correctness, not laziness.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Undo that recomputes instead of remembering | "To undo a delete, re-read the file" works until the file has changed | Capture what undo needs at the moment `do` runs |
| Commands that hold the receiver | `Insert(document, 0, "x")` makes the history unusable against another document, and unserialisable, because the document goes with it | Pass the receiver to `do` |
| Forgetting to clear the redo stack | An edit history that applies changes at stale offsets, producing corruption that looks random | Clear `_undone` in `run` |
| A command that is not reversible but pretends to be | Sending an email has no undo, and the macro reports success anyway | Declare it irreversible, or make `undo` a compensating action and say so |
| Using it for everything | A command object for a request with no undo, no queue and no log is a function with ceremony | Use it when at least one of storing, queueing, logging or reversing is a requirement |

## Practice

You are asked to add "undo" to a system where one user action triggers a database
write, a search-index update, and an email. What does the command look like?

### Answer

It does not look like one command — it looks like three, with three different
answers. The database write is reversible with a compensating update. The index
update is reversible by reindexing from the database, so its undo need not store
anything. The email is not reversible at all. So the honest design is a macro
command of three, where the email step either moves outside the undoable window
(send it after a delay, and cancel instead of undoing) or declares itself
irreversible so the macro's `undo` can report that it partly succeeded. The
general lesson is the valuable one: **undo is only as good as the least
reversible step**, and discovering which step that is usually changes the
product decision, not just the code.

:::keypoints
- Undo is a property of the request, not of the receiver — only the request knows what the world looked like before it ran.
- Storing the difference costs the size of the change; snapshotting costs the size of the document, per edit.
- Pass the receiver to `do` rather than storing it, or the command cannot be serialised or replayed elsewhere.
- A new command must clear the redo stack, or later commands replay at stale offsets.
- A `Macro` runs forwards and undoes backwards, and is itself a command, so it nests.
- Undo is only as good as the least reversible step, and finding that step often changes the product decision.
:::
