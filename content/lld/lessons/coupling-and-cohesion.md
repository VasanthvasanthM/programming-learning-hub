---
title: Coupling and cohesion, measured not felt
description: Both words have real definitions you can compute. Two short programs that measure them on actual code, and what the numbers tell you to do next.
kind: lesson
track: lld
block: Principles
order: 8
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Coupling is how many other modules one change forces you to open. Cohesion is whether the parts of a module are used together. Both are countable — group a class's methods by the fields they touch, and count who imports whom — so you can check a design instead of arguing about it.
faq:
  - question: Is low coupling always better?
    answer: Low coupling to volatile things is better. Everything depends on the standard library and that is fine, because it does not change. What you are minimising is coupling to things that change, not connections in general.
  - question: What does instability of zero mean?
    answer: Nothing depends on anything and many things depend on it. That is what you want for the module holding your rules: it is stable because changing it is expensive, so it had better not be forced to change by someone else's decision.
  - question: Is the cohesion metric a verdict?
    answer: No, a signal. It only sees fields, so two methods related by a call rather than by shared state look unrelated. Read the groups it prints and decide; a group with nothing in common with any other is the finding worth acting on.
  - question: Which kind of coupling is worst?
    answer: Content coupling — one module reaching into another's internals. It is worst because nothing in the other module's published interface protects you, so a refactor that changes no signatures can still break you.
---

Both words have real definitions you can compute. Cohesion asks whether a
module's parts belong together; coupling asks how many files one change forces
you to open.

On this page you will learn:

- how to count cohesion by grouping a class's methods by the fields they touch
- how to count coupling as instability, and what a score of zero is for
- the five kinds of coupling, worst first
- why the two measures trade against each other on purpose

:::syntax
```python
instability = uses / (uses + used_by)     # 0.00 = depended on, depends on nothing
```

Compute it per module. The module holding your rules should score `0.00`; the
one wiring everything together should score `1.00`.
:::

| Measure | What it asks | How to count it | What good looks like |
| --- | --- | --- | --- |
| Cohesion | Do this module's parts belong together? | Group the methods by the fields they touch | One group, or groups joined by calls rather than by nothing |
| Coupling | How many files must a person read and re-test? | Count imports in and imports out, per module | The rules depend on nothing; the wiring depends on everything |

:::note
What you are minimising is coupling to things that **change**, not connections in
general. Everything depends on the standard library and that is free, because it
does not change and does not need faking.
:::

## Two words with real definitions

**Cohesion** is about the inside of a module: do its parts belong together?
A class whose methods all touch the same data is cohesive. A class whose methods
split into groups that touch disjoint data is several classes wearing one name.

**Coupling** is about the outside: how many other modules does a change here
force you to open? Not how many lines connect them — how many *files a person has
to read and re-test*.

Both are usually discussed as feelings. Both can be counted, and counting takes
about twenty lines.

## Measuring cohesion with the code itself

This program reads a class with Python's own `inspect`, records which fields each
method mentions, then groups methods that share a field. Each group is a
candidate class.

```python
import inspect
import re


class Cart:
    def __init__(self) -> None:
        self.items: list[tuple[str, int]] = []
        self.coupon = ""
        self.printer_host = "printer.example.com"
        self.printer_port = 9100

    def add(self, name: str, cents: int) -> None:
        self.items.append((name, cents))

    def subtotal(self) -> int:
        return sum(cents for _, cents in self.items)

    def apply_coupon(self, code: str) -> None:
        self.coupon = code

    def total(self) -> int:
        return self.subtotal() - (500 if self.coupon else 0)

    def print_receipt(self) -> str:
        return f"{self.printer_host}:{self.printer_port} total={self.total()}"


def field_use(cls: type) -> dict[str, set[str]]:
    """Which self.<field> names each method mentions, methods excluded."""
    methods = {name for name, value in vars(cls).items() if callable(value)}
    out: dict[str, set[str]] = {}
    for name in sorted(methods):
        if name == "__init__":
            continue
        source = inspect.getsource(getattr(cls, name))
        out[name] = {f for f in re.findall(r"self\.(\w+)", source) if f not in methods}
    return out


usage = field_use(Cart)
for method, fields in usage.items():
    print(f"{method} -> {sorted(fields)}")

# Merge any two method groups that share a field. What is left cannot be merged.
groups: list[tuple[set[str], set[str]]] = []
for method, fields in usage.items():
    merged_methods, merged_fields, rest = {method}, set(fields), []
    for other_methods, other_fields in groups:
        if merged_fields & other_fields:
            merged_methods |= other_methods
            merged_fields |= other_fields
        else:
            rest.append((other_methods, other_fields))
    groups = [*rest, (merged_methods, merged_fields)]

print("groups:", len(groups))
for methods_in_group, fields_in_group in groups:
    print(" ", sorted(methods_in_group), "share", sorted(fields_in_group))
```

```output
add -> ['items']
apply_coupon -> ['coupon']
print_receipt -> ['printer_host', 'printer_port']
subtotal -> ['items']
total -> ['coupon']
groups: 3
  ['print_receipt'] share ['printer_host', 'printer_port']
  ['add', 'subtotal'] share ['items']
  ['apply_coupon', 'total'] share ['coupon']
```

Read the result rather than obeying it. Two of those groups are related by a call
— `total` calls `subtotal` — which a field-based measure cannot see, so they are
not really two classes. The finding that matters is the third: `print_receipt`
shares **nothing** with anything else, and it owns two fields that exist only for
it. A printer host has no business inside a shopping cart, and the metric found
that without any opinion about shopping.

That is the honest use of a cohesion number: not a score to improve, but a way to
spot the method that is only in this class because there was nowhere else to
put it.

## Why it works — coupling is the number of files a change opens

The reason these two measures matter more than most is that they predict the one
cost that dominates a long-lived codebase: **how much you must read to change one
thing safely.**

Low cohesion makes every change *local but confusing*: you open the cart to fix a
coupon and find printing. High coupling makes every change *clear but wide*: you
know exactly what to fix and eleven modules must move with it. The second is far
more expensive, because reading eleven modules is work that scales with the
codebase, while confusion inside one class scales with the class.

The two also trade against each other, which is why they are always taught
together. Split a class into eleven tiny ones and each is perfectly cohesive and
all eleven are coupled to each other — you have moved the complexity from inside a
class to between classes, where it is harder to see. The target is not the maximum
of one; it is the arrangement where **things that change together live together,
and nothing else knows about them.**

## Measuring coupling: stable things should depend on nothing

Count, for each module, how many modules it imports (its outgoing dependencies)
and how many import it (incoming). The ratio is a module's instability: 0 means
everyone depends on it and it depends on nobody, 1 means the reverse.

```python
GRAPH: dict[str, set[str]] = {
    "orders.policy": set(),
    "orders.store_sql": {"orders.policy"},
    "orders.notify_smtp": {"orders.policy"},
    "web.handlers": {"orders.policy", "orders.store_sql", "orders.notify_smtp"},
    "main": {"web.handlers", "orders.store_sql", "orders.notify_smtp"},
}


def instability(graph: dict[str, set[str]]) -> dict[str, tuple[int, int, float]]:
    out: dict[str, tuple[int, int, float]] = {}
    for module in graph:
        uses = len(graph[module])
        used_by = sum(1 for deps in graph.values() if module in deps)
        total = uses + used_by
        out[module] = (used_by, uses, 0.0 if total == 0 else uses / total)
    return out


for module, (used_by, uses, score) in sorted(instability(GRAPH).items()):
    print(f"{module}: used-by={used_by} uses={uses} instability={score:.2f}")
```

```output
main: used-by=0 uses=3 instability=1.00
orders.notify_smtp: used-by=2 uses=1 instability=0.33
orders.policy: used-by=3 uses=0 instability=0.00
orders.store_sql: used-by=2 uses=1 instability=0.33
web.handlers: used-by=1 uses=3 instability=0.75
```

This is the shape to aim for, and it is the dependency inversion page expressed as
numbers. The module holding the rules scores 0.00: three modules depend on it and
it depends on none, so no other team's decision can force it to change. `main`
scores 1.00: it knows everything and nothing knows it, so it is free to change
whenever the wiring changes.

The warning sign is a module with a low score that still imports volatile things
— many dependants *and* many dependencies. Every change below it propagates to
everything above it, and that is what people mean when they say a codebase is
hard to change.

## The same measurement in Java

The coupling half ports directly, because a dependency graph is just data:

```java
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

public class Instability {

    static final Map<String, Set<String>> GRAPH = new LinkedHashMap<>();
    static {
        GRAPH.put("orders.policy", Set.of());
        GRAPH.put("orders.store_sql", Set.of("orders.policy"));
        GRAPH.put("orders.notify_smtp", Set.of("orders.policy"));
        GRAPH.put("web.handlers",
            Set.of("orders.policy", "orders.store_sql", "orders.notify_smtp"));
        GRAPH.put("main",
            Set.of("web.handlers", "orders.store_sql", "orders.notify_smtp"));
    }

    public static void main(String[] args) {
        for (Map.Entry<String, Set<String>> entry : new TreeMap<>(GRAPH).entrySet()) {
            String module = entry.getKey();
            int uses = entry.getValue().size();
            int usedBy = (int) GRAPH.values().stream()
                .filter(deps -> deps.contains(module))
                .count();
            int total = uses + usedBy;
            double score = total == 0 ? 0.0 : (double) uses / total;
            // Locale.ROOT, not the default locale: half the world formats this
            // as "0,33" and the number would then differ by machine.
            System.out.printf(Locale.ROOT,
                "%s: used-by=%d uses=%d instability=%.2f%n", module, usedBy, uses, score);
        }
    }
}
```

```output
main: used-by=0 uses=3 instability=1.00
orders.notify_smtp: used-by=2 uses=1 instability=0.33
orders.policy: used-by=3 uses=0 instability=0.00
orders.store_sql: used-by=2 uses=1 instability=0.33
web.handlers: used-by=1 uses=3 instability=0.75
```

The cohesion half does **not** port, and the reason is worth knowing. Python's
`inspect.getsource` reads method bodies at run time; Java reflection exposes
signatures, annotations and record components but never a body, so there is
nothing to scan for field access. The equivalent in Java reads compiled classes
instead — `jdeps` ships with the JDK and reports exactly this dependency graph
for real code, and ArchUnit lets you write the rule as a failing test
("nothing in `orders.policy` may import `orders.store_sql`"), which is the
version worth having because it runs in CI rather than in an argument.

What to do about each reading:

| What the numbers show | What it means | What to do |
| --- | --- | --- |
| A method group that shares nothing with any other | A method that is here only because there was nowhere else to put it | Move it out — this is the finding worth acting on |
| Two groups joined only by a call | A field-based measure cannot see calls, so this is a false positive | Read it and leave it alone |
| Low instability *and* many outgoing dependencies | Every change below it propagates to everything above it | Invert the volatile dependencies |
| Instability `1.00` with no dependants | The composition root, doing its job | Correct — leave it |

## The kinds of coupling, worst first

Useful vocabulary, because an interviewer will recognise the names.

| Kind | What it looks like | Why it hurts |
| --- | --- | --- |
| Content | Module A reaches into B's private state | Nothing in B's interface protects you; a rename breaks A |
| Common | Both read and write the same global or singleton | Order of execution becomes part of the contract |
| Control | A passes a flag that selects B's behaviour | A must know how B is built inside |
| Stamp | A passes a whole object when B needs one field | B now depends on a type it does not use |
| Data | A passes exactly the values B needs | The one you want |

Most real code sits at stamp coupling without noticing: a function takes an
`Order` and reads only `order.total`, which quietly makes every caller construct
a full order and every change to `Order` a change to that function's blast radius.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Minimising connections instead of volatility | Effort spent wrapping `json`, `datetime` and `list`, none of which were going to change | Spend it on the dependencies that have a release cycle and an owner |
| Chasing the metric | A class refactored until every method touches every field is tangled, not cohesive | The number is a prompt to look, not a target |
| Splitting until everything is tiny | Eleven one-method classes calling each other in a fixed order — one procedure hidden inside a call graph | Keep the things that change together, together |
| Counting imports instead of knowledge | Two modules with no import between them still break together if both encode the same queue name or column order | That coupling has no arrow on any diagram, so write it down somewhere it will be seen |
| Passing a flag and calling it a parameter | Control coupling, the easiest to introduce and the hardest to see later, because it looks exactly like data | Split the function, or pass the behaviour instead of a selector for it |

## Practice

A `send_invoice(order, pdf_bytes, smtp_host, smtp_port, retries, use_tls)`
function exists. Which kinds of coupling are present, and what would you change
first?

### Answer

Stamp coupling on `order`, if it only reads the customer address. Data coupling on
the bytes, which is fine. And six parameters means two jobs: deciding where to
send and actually sending. Change the last part first — group the four transport
arguments into a `Mailer` object built once at the composition root, and the
signature becomes `send_invoice(address, pdf_bytes)` against an injected mailer.
The call sites stop knowing about TLS, and the retry policy stops being a
decision each caller makes differently.

:::keypoints
- Cohesion is about the inside of a module and coupling about the outside, and both are countable.
- Group a class's methods by the fields they touch: a group that shares nothing is the method to move out.
- Instability is `uses / (uses + used_by)` — the rules should score `0.00`, the wiring `1.00`.
- The warning sign is many dependants *and* many dependencies: every change below propagates above.
- Coupling kinds, worst first: content, common, control, stamp, data.
- The target is not the maximum of either measure — things that change together live together, and nothing else knows about them.
:::
