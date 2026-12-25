---
title: Abstract factory: families that must match
description: Use it when two objects are only correct together. How it makes a mismatched pair unrepresentable, and the one direction it is deliberately bad at.
kind: lesson
track: lld
block: Patterns
order: 13
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: An abstract factory creates a family of related objects that are only correct when used together. Its value is not that it creates things — it is that choosing the family once makes a mismatched combination impossible to express, so the bug cannot be written rather than being caught in review.
faq:
  - question: How is this different from factory method?
    answer: A factory method creates one product and the choice comes from a subclass. An abstract factory creates several products that belong to one family, and its whole purpose is keeping them consistent with each other.
  - question: When is it the wrong choice?
    answer: When new products get added more often than new families. Adding a third product to the family means editing every factory, so if the product list is still growing, the pattern fights you.
  - question: Is a dictionary of factories enough?
    answer: Often, yes. The pattern is about grouping, not about classes — a dictionary from region to a small object holding the right pieces is the same design. Reach for the interface when you want the compiler to enforce that every family is complete.
  - question: How do I spot the need in an interview?
    answer: Listen for two nouns that are always qualified by the same adjective. A German tax rule and a German address format, a dark-theme button and a dark-theme panel. The repeated adjective is the family.
---

An abstract factory creates a family of objects that are only correct together.
Its value is not that it creates things — it is that a mismatched pair stops
being expressible.

On this page you will learn:

- the three signals that you are looking at a family rather than a grab bag
- why removing the place a bug lived beats detecting the bug
- the one direction this pattern is deliberately bad at
- when a dictionary of pieces is the honest answer instead

:::syntax
```python
class RegionKit(Protocol):
    """One method per product, all for one region."""

    def tax(self) -> TaxRule: ...
    def address(self) -> AddressFormat: ...
```

One interface, one method per product in the family. Choosing the kit chooses
every part at once.
:::

| Participant | Here | Its job |
| --- | --- | --- |
| Abstract factory | `RegionKit` | Declares one method per product in the family |
| Concrete factories | `GermanyKit`, `JapanKit` | Hand out matched parts, and only their own family's |
| Abstract products | `TaxRule`, `AddressFormat` | All the client is allowed to call |
| Concrete products | `GermanyTax`, `JapanAddress`, … | One per product, per family |
| Client | `checkout` | Takes a kit and names no country |

| Problem it solves | When to use it | When not to |
| --- | --- | --- |
| Two objects that are each individually correct and wrong together — the error review always misses, because either line alone looks fine | Families are added often and the product list has settled | New products arrive more often than new families: adding one means editing every factory |

## Two products, one region, never mixed

```python
from typing import Protocol


class TaxRule(Protocol):
    def tax_cents(self, subtotal_cents: int) -> int: ...


class AddressFormat(Protocol):
    def format(self, city: str, code: str) -> str: ...


class RegionKit(Protocol):
    """The abstract factory: one method per product, all for one region."""

    def tax(self) -> TaxRule: ...
    def address(self) -> AddressFormat: ...


class GermanyTax:
    def tax_cents(self, subtotal_cents: int) -> int:
        return subtotal_cents * 19 // 100


class GermanyAddress:
    def format(self, city: str, code: str) -> str:
        return f"{code} {city}"


class JapanTax:
    def tax_cents(self, subtotal_cents: int) -> int:
        return subtotal_cents * 10 // 100


class JapanAddress:
    def format(self, city: str, code: str) -> str:
        return f"{city} {code}"


class GermanyKit:
    def tax(self) -> TaxRule:
        return GermanyTax()

    def address(self) -> AddressFormat:
        return GermanyAddress()


class JapanKit:
    def tax(self) -> TaxRule:
        return JapanTax()

    def address(self) -> AddressFormat:
        return JapanAddress()


def checkout(kit: RegionKit, subtotal_cents: int, city: str, code: str) -> str:
    tax = kit.tax().tax_cents(subtotal_cents)
    where = kit.address().format(city, code)
    return f"{where} | tax {tax} | total {subtotal_cents + tax}"


print(checkout(GermanyKit(), 10_000, "Berlin", "10115"))
print(checkout(JapanKit(), 10_000, "Kyoto", "600-8216"))
```

```output
10115 Berlin | tax 1900 | total 11900
Kyoto 600-8216 | tax 1000 | total 11000
```

`checkout` is written once, names no country, and cannot be given a German tax
rate with a Japanese address layout. That last clause is the entire point.

## Why it works — the bad combination stops being expressible

Imagine the same code with two separate factories:

```text
  tax     = make_tax("DE")
  address = make_address("JP")      # nothing anywhere objects
```

That compiles, passes every unit test of both pieces, and produces a plausible
looking invoice with the wrong tax on it. Each factory is individually correct.
The error lives in the *relationship*, which is exactly the kind of error that
review misses, because a reviewer reading either line sees nothing wrong.

An abstract factory moves the decision up one level: you choose a **family**,
once, and the family hands out matched parts. There is no longer a place to put
the inconsistency. This is the same move as making an illegal state
unrepresentable in a type — you are not detecting the bug, you are removing the
place it lived.

Three practical signals that you are looking at this situation:

**Two or more nouns always carry the same adjective.** German tax, German
address. Dark button, dark panel. Postgres connection, Postgres dialect.

**The products call each other, or share assumptions.** A query builder that
emits placeholders as `$1` is only correct beside a driver that expects `$1`.

**Adding a family is routine; adding a product is rare.** A new country arrives
every quarter; a third per-country concept arrives once a year.

That last one is also the pattern's known weakness, and it is worth saying before
an interviewer says it: **abstract factory is open to new families and closed to
new products.** Add `currency()` to `RegionKit` and every kit must implement it.
With two kits that is a minute; with twenty it is a migration. If your product
list is still growing, use a dictionary of pieces and accept the looser checking
until the shape settles.

```text
            +--------------------+          creates
            |   <<Protocol>>     |- - - - - - - - - - - +
            |     RegionKit      |                      |
            +--------------------+                      v
            | tax(): TaxRule     |            +--------------------+
            | address(): Address |            |  <<Protocol>>      |
            +--------------------+            |     TaxRule        |
                 ^            ^               +--------------------+
                 |            |                   ^            ^
         +-------+            +------+            |            |
         |                           |       GermanyTax     JapanTax
  +--------------+          +--------------+
  | GermanyKit   |          |  JapanKit    |   each kit creates only its own
  +--------------+          +--------------+   family's products
```

Three signals that this is the situation:

| Signal | Example |
| --- | --- |
| Two or more nouns always carrying the same adjective | German tax and German address; dark button and dark panel |
| Products that share assumptions, or call each other | A query builder emitting `$1` is only correct beside a driver expecting `$1` |
| Families arrive often; products rarely | A new country each quarter, a third per-country concept once a year |

:::warning
Abstract factory is open to new **families** and closed to new **products**. Add
`currency()` to `RegionKit` and every kit must implement it — a minute with two
kits, a migration with twenty.
:::

## The same pattern in Java

```java
public class RegionKits {

    interface TaxRule {
        int taxCents(int subtotalCents);
    }

    interface AddressFormat {
        String format(String city, String code);
    }

    /** The abstract factory. */
    interface RegionKit {
        TaxRule tax();
        AddressFormat address();
    }

    record GermanyKit() implements RegionKit {
        public TaxRule tax() { return subtotal -> subtotal * 19 / 100; }
        public AddressFormat address() { return (city, code) -> code + " " + city; }
    }

    record JapanKit() implements RegionKit {
        public TaxRule tax() { return subtotal -> subtotal * 10 / 100; }
        public AddressFormat address() { return (city, code) -> city + " " + code; }
    }

    static String checkout(RegionKit kit, int subtotalCents, String city, String code) {
        int tax = kit.tax().taxCents(subtotalCents);
        String where = kit.address().format(city, code);
        return where + " | tax " + tax + " | total " + (subtotalCents + tax);
    }

    public static void main(String[] args) {
        System.out.println(checkout(new GermanyKit(), 10000, "Berlin", "10115"));
        System.out.println(checkout(new JapanKit(), 10000, "Kyoto", "600-8216"));
    }
}
```

```output
10115 Berlin | tax 1900 | total 11900
Kyoto 600-8216 | tax 1000 | total 11000
```

Because both products are single-method interfaces, the concrete products
disappear into lambdas and each kit is three lines. That is worth noticing: the
classic drawing of this pattern has eight boxes, and most of them are only boxes
because the language of 1994 had no other way to pass behaviour. The *shape* that
matters — one choice, matched parts — survives the simplification entirely.

In a real Java service the kit itself is usually what gets injected, chosen once
at start-up from configuration, which is the abstract factory and the composition
root meeting in one line.

Against the pattern on the previous page:

| Question | Factory method | Abstract factory |
| --- | --- | --- |
| How many products? | One | Several, belonging to one family |
| Where the choice comes from | A subclass overriding a method | Which factory object you were handed |
| What it protects | An algorithm from naming its product | A pair of products from being mismatched |
| It grows easily in | New products | New families |

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Calling any class with several `create` methods an abstract factory | A grab bag: the products have nothing to do with each other | Ask whether mixing products from two factories would be a bug. If not, use separate factories |
| Letting a product know which family it came from | `GermanyTax` reading a global region setting makes the family implicit, so two regions cannot coexist in one process | Hand the product what it needs; never let it look the family up |
| Growing the interface for one family's needs | A `reverse_name_order()` that only Japan uses forces every other kit into a no-op | That is the fat-interface mistake arriving through a factory — keep it out |
| Using it when there is exactly one family | One kit, one implementation and four extra interfaces | Wait for the second region |
| Creating a new product on every call | Harmless for a stateless rule, wasteful for an expensive one | Return the same instance — the family is usually immutable, so sharing is safe |

## Practice

A reporting service must support Postgres and SQLite. Each needs a connection, a
dialect that writes the right placeholder syntax, and a type mapper for dates.
Abstract factory, or three separate factories?

### Answer

Abstract factory, because all three are only correct together: a Postgres
connection with SQLite's `?` placeholders produces a syntax error at run time,
and a SQLite connection with Postgres's date type mapping silently stores the
wrong value — which is worse. One `Database` interface with `connect()`,
`dialect()` and `types()`, chosen once at start-up. And since the product list
here is genuinely fixed — every SQL database needs exactly those three — the
pattern's weakness does not apply, which is what makes it a good fit rather than
just a defensible one.

:::keypoints
- Choose the family once and it hands out matched parts, so the inconsistency has nowhere left to live.
- The test is whether mixing products from two factories would be a bug. If not, you want separate factories.
- Listen for two nouns that always carry the same adjective — the repeated adjective is the family.
- The pattern is open to new families and closed to new products, so reach for it once the product list has settled.
- A product that reads a global setting to learn its own family defeats the whole arrangement.
- With single-method products the concrete classes collapse into lambdas: the shape survives, the eight boxes do not.
:::
