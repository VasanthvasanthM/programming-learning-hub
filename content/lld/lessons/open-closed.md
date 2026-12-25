---
title: Open for extension, closed for modification
description: Why adding a branch to an if/elif chain is risky and adding a dictionary entry is not, and how to tell which axis of change is worth making pluggable.
kind: lesson
track: lld
block: Principles
order: 2
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Open/closed means you can add behaviour by adding code rather than by editing code that already works. The mechanism is moving the decision out of control flow and into data — a dictionary of rule objects instead of a chain of branches, so a new case cannot change an old one.
faq:
  - question: Does open/closed mean I can never edit a file again?
    answer: No. Fixing a bug means editing the code that has the bug. The principle is about adding new behaviour — a new country, a new payment type, a new export format — which should not require reopening the logic that already passes its tests.
  - question: Is an if/elif chain always wrong?
    answer: No. With two or three stable cases it is the clearest code there is. It becomes a problem when the list of cases grows from outside your team, because then every addition is an edit to shared control flow.
  - question: How do I know which axis to make pluggable?
    answer: Wait for the second variation. The first one tells you nothing about direction. When the second arrives you can see whether the two differ by country, by product type or by customer tier, and that difference is the axis.
  - question: Why a Protocol rather than an abstract base class?
    answer: A Protocol checks shape rather than ancestry, so a rule class does not have to import your base class to be usable. Use an abstract base class instead when you want shared code or a loud error the moment someone forgets a method.
---

Open/closed means you add behaviour by **adding** code, not by editing code that
already works. The mechanism is always the same: move the decision out of control
flow and into data.

On this page you will learn:

- what "closed for modification" actually protects
- why adding a dictionary key is safe when inserting a branch is not
- how to find the axis worth making pluggable, and why the first variation cannot tell you
- what a registry costs, and where it has to be populated

:::syntax
```python
RULES: dict[str, ShippingRule] = {"DE": FlatPlusPerKg(400, 50)}

def shipping_cost(country: str, weight_kg: int) -> int:
    return RULES[country].cost(weight_kg)
```

An interface, a registry keyed by the thing that varies, and a lookup where the
branch used to be.
:::

| What "add Brazil" costs | `if`/`elif` chain | Interface + registry |
| --- | --- | --- |
| What you edit | A function the other countries share | A new class, plus one registry line |
| Can it change an existing country? | Yes — branch order and prefix matches both bite | No: a new key cannot alter the value at another key |
| What must be re-tested | Every country in the chain | The new rule |
| Two teams, two countries, one week | A conflict in one function | Two independent additions |
| An unknown country | Raises at the point of use | `None` or `KeyError` from deeper, unless you check the boundary |

## The chain that every new country edits

```python
def shipping_cost(country: str, weight_kg: int) -> int:
    """Price in cents. Every new country edits this function."""
    if country == "DE":
        return 400 + 50 * weight_kg
    if country == "US":
        return 900 + 120 * weight_kg
    if country == "JP":
        return 1100 + 100 * weight_kg
    raise ValueError(f"no shipping rule for {country}")


for country in ("DE", "US", "JP"):
    print(country, shipping_cost(country, 2), "cents")

try:
    shipping_cost("BR", 2)
except ValueError as error:
    print("error:", error)
```

```output
DE 500 cents
US 1140 cents
JP 1300 cents
error: no shipping rule for BR
```

Prices are in whole cents rather than a float, which is worth copying: money in
a `float` gives you answers like `11.399999999999999` on the day someone adds a
discount.

## Why it works — the decision moved from control flow into data

Compare what "add Brazil" costs in each version.

In the chain, Brazil is a new branch inside a function other branches share. Three
things are now true at once, and all three are the reason this gets dangerous:

**The new branch changes where the old branches are reachable from.** Put the
Brazil test in the wrong place, or forget that an earlier branch already matched
on a prefix, and an existing country silently takes the wrong path.

**The whole function is re-tested.** A reviewer cannot look at the diff and prove
that `US` was unaffected, because `US` lives in the same block of control flow
that was just rewritten. So the test suite for every country runs again, and
somebody reads all of it.

**Everyone who needs a country edits the same lines.** Two teams adding two
countries in the same week conflict in one function.

Now the version where the decision lives in a dictionary:

```python
from typing import Protocol


class ShippingRule(Protocol):
    def cost(self, weight_kg: int) -> int: ...


class FlatPlusPerKg:
    def __init__(self, base: int, per_kg: int) -> None:
        self.base = base
        self.per_kg = per_kg

    def cost(self, weight_kg: int) -> int:
        return self.base + self.per_kg * weight_kg


class FreeOverThreshold:
    """A different *kind* of rule, not just different numbers."""

    def __init__(self, inner: ShippingRule, free_above_kg: int) -> None:
        self.inner = inner
        self.free_above_kg = free_above_kg

    def cost(self, weight_kg: int) -> int:
        return 0 if weight_kg > self.free_above_kg else self.inner.cost(weight_kg)


RULES: dict[str, ShippingRule] = {
    "DE": FlatPlusPerKg(400, 50),
    "US": FlatPlusPerKg(900, 120),
    "JP": FlatPlusPerKg(1100, 100),
}


def shipping_cost(country: str, weight_kg: int) -> int:
    rule = RULES.get(country)
    if rule is None:
        raise ValueError(f"no shipping rule for {country}")
    return rule.cost(weight_kg)


# Brazil arrives. Nothing above this line is touched.
RULES["BR"] = FreeOverThreshold(FlatPlusPerKg(1500, 200), free_above_kg=10)

print("country  2kg   11kg")
for country in ("DE", "US", "JP", "BR"):
    print(country, shipping_cost(country, 2), shipping_cost(country, 11))
```

```output
country  2kg   11kg
DE 500 950
US 1140 2220
JP 1300 2200
BR 1900 0
```

The difference is not style. **Adding a key to a dictionary cannot change the
value stored at another key.** That is a property of the data structure, so it
holds whether or not the person adding Brazil was careful. Inserting a branch
into a chain has no such property; it holds only while everyone is careful.

That is the mechanism, and it is the whole of the principle: find the thing that
varies, give it a name and an interface, and store the variants as data.

```text
            +---------------------+
            |   shipping_cost()   |
            +---------------------+
                      |
                      | looks up, then calls cost()
                      v
            +---------------------+
            |   <<Protocol>>      |
            |    ShippingRule     |
            +---------------------+
            | cost(weight): int   |
            +---------------------+
                 ^            ^
     implements  |            |  implements
     +-----------+            +-------------+
     |                                      |
+---------------------+        +-------------------------+
|   FlatPlusPerKg     |        |   FreeOverThreshold      |
+---------------------+        +-------------------------+
| base, per_kg        |        | inner: ShippingRule      |
+---------------------+        | free_above_kg            |
| cost(weight)        |        +-------------------------+
+---------------------+        | cost(weight)             |
                               +-------------------------+
```

`FreeOverThreshold` holds another `ShippingRule`, so rules compose. That
arrow back into the interface is what makes "free shipping over 10 kg in Brazil
only" one line rather than a special case in the chain.

## The same design in Java

```java
import java.util.HashMap;
import java.util.Map;

public class ShippingRules {

    interface ShippingRule {
        int cost(int weightKg);
    }

    record FlatPlusPerKg(int base, int perKg) implements ShippingRule {
        public int cost(int weightKg) {
            return base + perKg * weightKg;
        }
    }

    /** A different *kind* of rule, not just different numbers. */
    record FreeOverThreshold(ShippingRule inner, int freeAboveKg) implements ShippingRule {
        public int cost(int weightKg) {
            return weightKg > freeAboveKg ? 0 : inner.cost(weightKg);
        }
    }

    static final Map<String, ShippingRule> RULES = new HashMap<>();
    static {
        RULES.put("DE", new FlatPlusPerKg(400, 50));
        RULES.put("US", new FlatPlusPerKg(900, 120));
        RULES.put("JP", new FlatPlusPerKg(1100, 100));
    }

    static int shippingCost(String country, int weightKg) {
        ShippingRule rule = RULES.get(country);
        if (rule == null) {
            throw new IllegalArgumentException("no shipping rule for " + country);
        }
        return rule.cost(weightKg);
    }

    public static void main(String[] args) {
        // Brazil arrives. Nothing above this line is touched.
        RULES.put("BR", new FreeOverThreshold(new FlatPlusPerKg(1500, 200), 10));

        System.out.println("country  2kg   11kg");
        for (String country : new String[] {"DE", "US", "JP", "BR"}) {
            System.out.println(country + " " + shippingCost(country, 2)
                + " " + shippingCost(country, 11));
        }
    }
}
```

```output
country  2kg   11kg
DE 500 950
US 1140 2220
JP 1300 2200
BR 1900 0
```

Identical numbers, and one difference worth noticing: Java's `Map.get` returns
`null` rather than raising, so the boundary check in `shippingCost` is doing
more work here than it was in Python. Leave it out and an unknown country
becomes a `NullPointerException` three frames deeper, which is the confusing
failure the "Common mistakes" section below is about.

The `static` initialiser block is also where a real Java codebase would instead
use dependency injection — the registry would be a bean, populated by the
framework from whichever rule classes are on the classpath. That is the same
design with the composition root moved into configuration.

## Choosing the axis, which is the hard part

Open/closed only pays if you guessed correctly what varies. Make countries
pluggable and the next request is "add a surcharge for fragile items", and the
abstraction helps with nothing while still costing you four classes.

The practical rule: **the first variation teaches you nothing, the second
teaches you the axis.** When Germany was alone there was no axis. When the US
arrived, the difference between them was the country. Had the second variation
instead been "fragile goods cost more in Germany", the axis would have been the
product, not the country, and you would want a rule per product class.

This is why the principle is applied at the second or third variation, not at
the first. Guessing earlier is the mistake the next page but one is about.

Which second variation arrives decides the whole design:

| The second variation | The axis it reveals | What becomes pluggable |
| --- | --- | --- |
| "The US charges differently from Germany" | Country | One rule per country |
| "Fragile goods cost more, everywhere" | Product class | One rule per product class |
| "Members ship free" | Customer tier | A tier rule composed over the country rule |
| Nothing yet — one case only | None | Keep the `if` |

:::warning
A plugin system for something with exactly one implementation is pure cost: more
files, more indirection, more to read, and no change is cheaper yet. Guessing the
axis early is the mistake, not applying the principle late.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Putting the chain back inside the abstraction | `cost()` begins `if self.country == "US"` — the branch moved, it did not leave | One implementation per case, and no `isinstance` in the caller either |
| A string-keyed registry with no check at the edge | A clear `ValueError` becomes a `None` that fails three frames deeper | Validate at the boundary, as `shipping_cost` does |
| Extending by inheritance when the subclass needs the parent's internals | A change to how the parent stores its base rate breaks the child, so nothing is closed | Compose, as `FreeOverThreshold` does, and depend only on the published method |
| Making everything pluggable on day one | Four classes and no change is yet cheaper | Apply it at the second or third variation |
| Forgetting the registry has to be populated | Something still imports every rule module and looks like a mystery | Name that place — it is the composition root, and being coupled to all of them is its job |

## Practice

A notification service has `send(kind, user, text)` with branches for `"email"`,
`"sms"` and `"push"`. The next request is "send push and email together for
critical alerts". What does open/closed suggest, and what does the composite
look like?

### Answer

Give each channel an object with a `send(user, text)` method, keyed in a
registry, then add one more implementation that holds a list of channels and
forwards to each. A composite is itself a channel, so "push and email together"
becomes a registry entry rather than a fourth branch — and the branching code
never learns that a combined channel exists.

:::keypoints
- New behaviour should arrive as new code, not as an edit to code that already passes its tests.
- The mechanism is moving the decision from control flow into data: an interface plus a registry.
- Adding a key cannot change the value at another key. That is a property of the structure, not of the author's care.
- The first variation teaches you nothing. The second one tells you the axis.
- Rules that hold other rules compose, which is how "free over 10 kg in Brazil only" stays one line.
- A registry still needs a check at the boundary, or a clear failure becomes a confusing one.
:::
