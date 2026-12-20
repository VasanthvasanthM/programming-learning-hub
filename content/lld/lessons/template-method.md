---
title: Template method: an algorithm with holes in it
description: The base class fixes the order and subclasses fill the gaps. The three kinds of method a template has, and why the template itself must be sealed.
kind: lesson
track: lld
block: Patterns
order: 22
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A template method fixes the order of an algorithm in a base class and leaves named holes for subclasses to fill. It has three kinds of method — abstract steps that must be filled, hooks with a default that may be overridden, and the template itself, which must not be.
faq:
  - question: How is this different from strategy?
    answer: Template method varies steps by inheritance and keeps the order in the base class. Strategy varies whole algorithms by composition. Template method is the right shape when the order is the valuable part and only one or two steps differ.
  - question: What is a hook?
    answer: A step with a default implementation, often empty, that subclasses may override but usually do not. It is how a template offers an optional extension point without forcing every subclass to implement something it does not need.
  - question: Why must the template method be final?
    answer: Because overriding it discards the ordering that was the whole point, usually by accident, and no error is reported. Java can enforce this with final; Python cannot, so the convention is a comment and a code review.
  - question: Is this not the fragile base class problem?
    answer: It is exactly that mechanism, used deliberately. The difference is that the overridable steps are declared, documented and named, rather than being an accident of which internal method happened to call which.
---

## One order, two file formats

```python
from abc import ABC, abstractmethod


class Importer(ABC):
    """The template. The ORDER lives here and nowhere else."""

    def run(self, raw: str) -> str:
        rows = self.parse(raw)
        good = [row for row in rows if self.is_valid(row)]
        skipped = len(rows) - len(good)
        self.before_save(good)
        saved = self.save(good)
        return f"{type(self).__name__}: parsed {len(rows)}, saved {saved}, skipped {skipped}"

    @abstractmethod
    def parse(self, raw: str) -> list[dict[str, str]]:
        """A required step. Every format parses differently."""

    def is_valid(self, row: dict[str, str]) -> bool:
        """A hook with a useful default."""
        return bool(row.get("name"))

    def before_save(self, rows: list[dict[str, str]]) -> None:
        """An empty hook. Most subclasses ignore it."""

    def save(self, rows: list[dict[str, str]]) -> int:
        return len(rows)


class CsvImporter(Importer):
    def parse(self, raw: str) -> list[dict[str, str]]:
        lines = [line for line in raw.strip().split("\n") if line]
        header = lines[0].split(",")
        return [dict(zip(header, line.split(","))) for line in lines[1:]]


class PipeImporter(Importer):
    def parse(self, raw: str) -> list[dict[str, str]]:
        lines = [line for line in raw.strip().split("\n") if line]
        header = [part.strip() for part in lines[0].split("|")]
        return [
            dict(zip(header, [part.strip() for part in line.split("|")]))
            for line in lines[1:]
        ]

    def is_valid(self, row: dict[str, str]) -> bool:
        """This feed also requires an amount."""
        return super().is_valid(row) and bool(row.get("amount"))

    def before_save(self, rows: list[dict[str, str]]) -> None:
        self.audited = len(rows)


csv_raw = "name,amount\ncable,450\n,900\nadapter,1200\n"
pipe_raw = "name | amount\ncable | 450\nadapter |\nlamp | 700\n"

print(CsvImporter().run(csv_raw))
pipe = PipeImporter()
print(pipe.run(pipe_raw))
print("audited:", pipe.audited)
```

```output
CsvImporter: parsed 3, saved 2, skipped 1
PipeImporter: parsed 3, saved 2, skipped 1
audited: 2
```

`run` is written once. Neither subclass can change the order, neither repeats the
counting, and `PipeImporter` tightened validation by calling `super()` rather
than by reimplementing it.

## Why it works — the order is the asset, and it is protected

Every import in this system must parse, then validate, then save, then report.
Get that order wrong — save before validate — and you have written bad rows to
the database. The template method makes the order **unavailable for a subclass to
get wrong**, which is a different and stronger property than merely writing it
down once.

Three kinds of method make that work, and naming them is the quickest way to show
you understand the pattern rather than having seen it:

| Kind | Example above | Contract |
| --- | --- | --- |
| The template | `run` | Must not be overridden |
| Abstract step | `parse` | Must be implemented |
| Hook | `is_valid`, `before_save`, `save` | May be overridden; has a default |

The distinction that earns marks is between an **abstract step** and a **hook**.
An abstract step says "this algorithm is incomplete without you". A hook says
"there is an extension point here and ignoring it is normal". Make everything
abstract and every subclass carries methods it does not care about — the
fat-interface mistake arriving through inheritance. Make everything a hook and
nothing forces a subclass to supply the part that genuinely varies.

The inversion is the other half: **the subclass does not call the base class, the
base class calls the subclass.** Sometimes called the Hollywood principle — do not
call us, we will call you. That is what makes the ordering enforceable, and it is
also the risk, because this is the fragile base class mechanism from the
composition page, used on purpose. The protection is that the overridable points
are named and documented rather than being whichever internal method happened to
call which.

```text
   +----------------------------+
   |      <<abstract>>          |
   |        Importer            |
   +----------------------------+
   | run(raw)        <- FINAL   |----+  calls, in a fixed order:
   | parse(raw)      <- abstract|    |    parse -> is_valid -> before_save -> save
   | is_valid(row)   <- hook    |<---+
   | before_save()   <- hook    |
   | save(rows)      <- hook    |
   +----------------------------+
            ^              ^
            |              |
   +-------------+   +--------------+
   | CsvImporter |   | PipeImporter |
   | parse       |   | parse        |
   +-------------+   | is_valid     |
                     | before_save  |
                     +--------------+
```

## The same pattern in Java, where the seal is real

```java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class Importers {

    abstract static class Importer {

        /** final: a subclass cannot discard the ordering. */
        final String run(String raw) {
            List<Map<String, String>> rows = parse(raw);
            List<Map<String, String>> good = new ArrayList<>();
            for (Map<String, String> row : rows) {
                if (isValid(row)) { good.add(row); }
            }
            int skipped = rows.size() - good.size();
            beforeSave(good);
            int saved = save(good);
            return getClass().getSimpleName()
                + ": parsed " + rows.size() + ", saved " + saved + ", skipped " + skipped;
        }

        protected abstract List<Map<String, String>> parse(String raw);

        protected boolean isValid(Map<String, String> row) {
            String name = row.get("name");
            return name != null && !name.isEmpty();
        }

        protected void beforeSave(List<Map<String, String>> rows) { }

        protected int save(List<Map<String, String>> rows) { return rows.size(); }

        /** Shared helper: split a delimited document into maps. */
        protected static List<Map<String, String>> split(String raw, String delimiter) {
            List<Map<String, String>> out = new ArrayList<>();
            String[] lines = raw.strip().split("\n");
            String[] header = Arrays.stream(lines[0].split(delimiter, -1))
                .map(String::strip).toArray(String[]::new);
            for (int i = 1; i < lines.length; i++) {
                String[] cells = lines[i].split(delimiter, -1);
                Map<String, String> row = new HashMap<>();
                for (int c = 0; c < header.length; c++) {
                    row.put(header[c], c < cells.length ? cells[c].strip() : "");
                }
                out.add(row);
            }
            return out;
        }
    }

    static final class CsvImporter extends Importer {
        protected List<Map<String, String>> parse(String raw) { return split(raw, ","); }
    }

    static final class PipeImporter extends Importer {
        private int audited = -1;

        protected List<Map<String, String>> parse(String raw) {
            return split(raw, "\\|");
        }

        @Override
        protected boolean isValid(Map<String, String> row) {
            String amount = row.get("amount");
            return super.isValid(row) && amount != null && !amount.isEmpty();
        }

        @Override
        protected void beforeSave(List<Map<String, String>> rows) { audited = rows.size(); }

        int audited() { return audited; }
    }

    public static void main(String[] args) {
        System.out.println(new CsvImporter().run("name,amount\ncable,450\n,900\nadapter,1200\n"));
        PipeImporter pipe = new PipeImporter();
        System.out.println(pipe.run("name | amount\ncable | 450\nadapter |\nlamp | 700\n"));
        System.out.println("audited: " + pipe.audited());
    }
}
```

```output
CsvImporter: parsed 3, saved 2, skipped 1
PipeImporter: parsed 3, saved 2, skipped 1
audited: 2
```

Three Java details carry real weight here.

**`final String run(...)`** is the enforcement Python cannot offer. The ordering
is not a convention, it is a compile error to change.

**`protected`, not `public`** on the steps. They are an interface for subclasses,
not for callers. Making them public would let anyone skip `run` and call `save`
directly, which is the ordering escaping again through a different door.

**`split(raw, delimiter, -1)`** — the `-1` limit keeps trailing empty fields.
Without it, `"adapter |"` splits to one element, the amount key is never set, and
the row passes validation for the wrong reason. Java's default `split` silently
discards trailing empties, which is one of the most common quiet bugs in
file-parsing code.

## Common mistakes

**Overriding the template.** It discards the order and nothing reports it. Seal
it where the language allows, and say so in a comment where it does not.

**Steps that need different data.** If `parse` needs a file handle for one format
and a URL for another, the signature grows parameters nobody uses. Pass that to
the subclass's constructor instead.

**Too many holes.** A template with nine abstract steps is not an algorithm, it is
an interface with a loop. Past three or four, consider strategy — pass in objects
rather than subclassing.

**Hooks called in the constructor.** The base constructor runs before the
subclass's fields are set, so a hook called from it reads uninitialised state.
Call hooks from the template method, never from `__init__`.

**Using inheritance when the steps are independent.** If `parse` and `save` vary
independently, inheritance forces one class per combination — the class explosion.
Two injected collaborators handle it with none.

## Practice

Two importers share the whole algorithm, but one must run inside a database
transaction and the other must not. Hook, abstract step, or something else?

### Answer

Something else — this is the signal to stop subclassing. A transaction wraps the
whole of `run`, not one step inside it, so a hook cannot express it: you would
need `before_run` and `after_run` hooks plus error handling in between, which is
reimplementing a decorator badly. Wrap the importer instead:
`Transactional(CsvImporter(), connection)` implementing the same interface, so
the transaction composes with any importer and applies to the whole algorithm.
Recognising that a cross-cutting concern wants a wrapper while a varying step
wants a hook is most of the skill in choosing between these two patterns.
