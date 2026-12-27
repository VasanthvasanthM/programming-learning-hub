---
title: Equality, GetHashCode and ToString in C#
description: Why two identical objects are unequal, how to fix it properly, and why a string's hash code is a different number every time you run the program.
kind: lesson
track: csharp
block: F · Classes and objects
order: 40
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: A class compares by identity, so two objects with identical contents are unequal. Override Equals and GetHashCode together to change that, or use a record. Never print or store a hash code — a string's differs on every run of the program.
faq:
  - question: Why must Equals and GetHashCode be overridden together?
    answer: Because a Dictionary uses the hash to pick a bucket and Equals to find the entry in it. Equal objects with different hashes land in different buckets and are never found, so the lookup silently fails.
  - question: Why is a string's hash code different every run?
    answer: Because .NET randomises the seed per process, deliberately, to prevent hash-collision denial-of-service attacks. It is stable within one run and nothing more.
  - question: Do I need to override the == operator too?
    answer: Only if you want == to agree with Equals. Overriding Equals alone leaves == comparing identity, which means the two disagree — confusing enough that analysers warn about it.
  - question: Is a record always the better choice?
    answer: For a value compared by contents, yes — it generates all of this correctly. Write the overrides by hand only when you need equality to mean something other than all-properties-equal.
---

A class compares by **identity**. Two objects with identical contents are not equal.

## The default behaviour

```csharp Program.cs
var a = new Money(10, "GBP");
var b = new Money(10, "GBP");

Console.WriteLine($"==      {a == b}");
Console.WriteLine($"Equals  {a.Equals(b)}");
Console.WriteLine($"ToString {a}");

class Money
{
    public Money(decimal amount, string currency)
    {
        Amount = amount;
        Currency = currency;
    }

    public decimal Amount { get; }
    public string Currency { get; }
}
```

```output
==      False
Equals  False
ToString Money
```

Three disappointments in one example. `==` and `Equals` both say the objects differ, and
`ToString` prints the **type name** rather than anything useful.

That is what every plain class does by default.

## The record does it all

```csharp Program.cs
var a = new Money(10, "GBP");
var b = new Money(10, "GBP");
var c = new Money(20, "GBP");

Console.WriteLine($"==       {a == b}");
Console.WriteLine($"Equals   {a.Equals(b)}");
Console.WriteLine($"different {a == c}");
Console.WriteLine($"ToString {a}");
Console.WriteLine($"hashes agree: {a.GetHashCode() == b.GetHashCode()}");

record Money(decimal Amount, string Currency);
```

```output
==       True
Equals   True
different False
ToString Money { Amount = 10, Currency = GBP }
hashes agree: True
```

One keyword changed and all four problems are gone. **If value equality is what you
mean, use a record** — the rest of this page is for when you cannot.

## Doing it by hand

```csharp Program.cs
var a = new Money(10, "GBP");
var b = new Money(10, "GBP");
var c = new Money(20, "GBP");

Console.WriteLine($"==      {a == b}");
Console.WriteLine($"!=      {a != c}");
Console.WriteLine($"Equals  {a.Equals(b)}");
Console.WriteLine($"hashes agree: {a.GetHashCode() == b.GetHashCode()}");
Console.WriteLine($"ToString {a}");

var seen = new HashSet<Money> { a };
Console.WriteLine($"found by value: {seen.Contains(b)}");

class Money : IEquatable<Money>
{
    public Money(decimal amount, string currency)
    {
        Amount = amount;
        Currency = currency;
    }

    public decimal Amount { get; }
    public string Currency { get; }

    public bool Equals(Money? other)
        => other is not null && Amount == other.Amount && Currency == other.Currency;

    public override bool Equals(object? obj) => Equals(obj as Money);

    public override int GetHashCode() => HashCode.Combine(Amount, Currency);

    public override string ToString() => $"{Amount:F2} {Currency}";

    public static bool operator ==(Money? left, Money? right) => Equals(left, right);
    public static bool operator !=(Money? left, Money? right) => !Equals(left, right);
}
```

```output
==      True
!=      True
Equals  True
hashes agree: True
ToString 10.00 GBP
found by value: True
```

Six members to replicate what `record` gives for free. The full set is:

- `IEquatable<T>.Equals(T?)` — the typed, allocation-free comparison.
- `Equals(object?)` — the inherited one, delegating to the above.
- `GetHashCode()` — **must** agree with `Equals`.
- `ToString()` — so logs are readable.
- `operator ==` and `operator !=` — so the operators agree with `Equals`.

`HashCode.Combine(...)` is the right way to build a hash. Writing your own with
multiplications and XORs is a solved problem you should not re-solve.

## Why both, together

```csharp Program.cs
var dict = new Dictionary<Broken, string>();
var key = new Broken(1);

dict[key] = "stored";

Console.WriteLine($"found with the same object:      {dict.ContainsKey(key)}");
Console.WriteLine($"found with an equal object:      {dict.ContainsKey(new Broken(1))}");
Console.WriteLine($"but they compare equal:          {key.Equals(new Broken(1))}");

class Broken
{
    public Broken(int value) => Value = value;

    public int Value { get; }

    public override bool Equals(object? obj) => obj is Broken b && b.Value == Value;
}
```

```output
Program.cs(10,7): warning CS0659: 'Broken' overrides Object.Equals(object o) but does not override Object.GetHashCode()
found with the same object:      True
found with an equal object:      False
but they compare equal:          True
```

Read the last three lines together. The objects **are** equal, and the dictionary cannot
find one by the other.

`Equals` was overridden and `GetHashCode` was not, so two equal objects produce different
hashes, land in different buckets, and `Equals` is never even consulted.

The compiler saw it coming. That `CS0659` is exactly this bug, reported before the program
ever ran.

:::warning
Overriding `Equals` without `GetHashCode` produces a type that is broken as a dictionary
key or set element. At **runtime** it fails silently — no exception, just lookups that
miss. `CS0659` is only a warning, so the build succeeds; treat it as an error.
:::

## Never print a hash code

This is the one genuinely surprising fact on the page:

```csharp Program.cs
Console.WriteLine($"two equal strings agree within a run: {"x".GetHashCode() == "x".GetHashCode()}");
Console.WriteLine($"an int's hash is its own value:       {42.GetHashCode() == 42}");
```

```output
two equal strings agree within a run: True
an int's hash is its own value:       True
```

Both lines are safe because they compare hashes rather than printing one. Printing one is
not reproducible at all — running `Console.WriteLine("x".GetHashCode())` four times gave:

```text
922181672
-1007990730
172502160
-942563105
```

Four runs, four values, same input. Those figures are **quoted rather than verified**,
because no page could claim them.

:::warning
`string.GetHashCode()` is **randomised per process** in .NET Core and later. It is stable
within one run and meaningless between runs. Never persist one, never send one over a
network, and never write a test that expects a particular value.
:::

The reason is security. A hash table degrades to a linear scan when many keys collide, so
an attacker who can predict the hash function can send colliding keys and exhaust the
server. Randomising the seed per process makes that impossible to prepare.

For a hash you can store, use a cryptographic one — `SHA256` — which is defined by its
specification and identical everywhere.

## ToString, and why records win on logs

```csharp Program.cs
var asClass = new PlainOrder(1, "Ada");
var asRecord = new RecordOrder(1, "Ada");
var withOverride = new NiceOrder(1, "Ada");

Console.WriteLine(asClass);
Console.WriteLine(asRecord);
Console.WriteLine(withOverride);

class PlainOrder
{
    public PlainOrder(int id, string customer) { Id = id; Customer = customer; }
    public int Id { get; }
    public string Customer { get; }
}

record RecordOrder(int Id, string Customer);

class NiceOrder
{
    public NiceOrder(int id, string customer) { Id = id; Customer = customer; }
    public int Id { get; }
    public string Customer { get; }
    public override string ToString() => $"Order #{Id} for {Customer}";
}
```

```output
PlainOrder
RecordOrder { Id = 1, Customer = Ada }
Order #1 for Ada
```

A plain class logs as its own name, which is useless. A record logs its properties. An
override logs whatever you choose.

Any class that appears in a log or an error message deserves a `ToString`.

## Why it works

`Equals` and `GetHashCode` are inherited from `object`, where they mean "the same object"
and "something derived from the reference". That is correct for an entity — two customers
with the same name are not the same customer — and wrong for a value.

The contract between them is what makes the dictionary work:

- Equal objects **must** have equal hashes.
- Unequal objects *may* share a hash — that is a collision, and the bucket scan resolves
  it with `Equals`.

So a hash that disagrees with equality breaks the first rule, and the structure has no way
to detect it. The lookup simply looks in the wrong bucket and reports nothing found.

`IEquatable<T>` exists for performance. Without it, a `List<Money>.Contains` calls
`Equals(object?)`, which **boxes** a struct argument on every comparison. Implementing the
typed version lets the collection call it directly.

On randomisation: before .NET Core the string hash was stable across runs, and code grew
up persisting it. Making it random was a deliberate breaking change in the name of
security, and it broke a lot of caches — which is why it is worth knowing before you write
one.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `Equals` without `GetHashCode` | Silent dictionary and set lookup failures | Override both |
| Printing or persisting a hash code | Different on every run | `SHA256` for a stable hash |
| Overriding `Equals` but not `==` | The two disagree | Override the operators too |
| No `ToString` on a logged type | The log shows the type name | Override it, or use a record |
| Hand-writing all six for a value type | Six chances to get it wrong | `record` |

## Practice

```csharp Program.cs
var set = new HashSet<Key>();

set.Add(new Key(1));
set.Add(new Key(1));

Console.WriteLine(set.Count);

record Key(int Value);
```

<details><summary>How many entries are there?</summary>

`1`.

A `record` generates `Equals` and `GetHashCode` from its properties, so the two `Key(1)`
objects are equal, hash the same, and the second `Add` was a no-op.

Changing `record` to `class` gives `2` — two objects, two identities, two entries — which
is the silent duplicate-key bug from lesson 18.

</details>

```csharp Program.cs
var a = new Thing(1);
var b = new Thing(1);

Console.WriteLine($"Equals: {a.Equals(b)}");
Console.WriteLine($"==:     {a == b}");

class Thing
{
    public Thing(int value) => Value = value;
    public int Value { get; }

    public override bool Equals(object? obj) => obj is Thing t && t.Value == Value;
    public override int GetHashCode() => HashCode.Combine(Value);
}
```

<details><summary>Why do Equals and == disagree?</summary>

```
Equals: True
==:     False
```

`Equals` was overridden and **`operator ==` was not**, so `==` still compares identity.

Two methods that mean "equal" now give different answers on the same pair, which is
exactly the sort of inconsistency that produces a bug nobody can reproduce. Either
override the operators as well, or use a record.

</details>

:::keypoints
- A class compares by identity; a `record` compares by contents.
- Override `Equals` and `GetHashCode` **together**, or dictionary lookups fail silently.
- `HashCode.Combine(...)` is the correct way to build a hash.
- `string.GetHashCode()` is randomised **per process** — never print or persist one.
- Give any logged type a `ToString`, or use a record.
:::
