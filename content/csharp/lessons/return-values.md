---
title: Return values, out and tuples in C#
description: Returning one value, several with a tuple, the out parameter behind every TryParse, and why ref returns exist.
kind: lesson
track: csharp
block: D · Methods
order: 25
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: A method returns one value. For several, return a named tuple — which reads better than out parameters everywhere except the Try pattern, where out is the established convention.
faq:
  - question: Tuple or out parameters?
    answer: A tuple, except when writing a Try method. A tuple can be deconstructed, used in LINQ and returned from an expression-bodied method; an out parameter can do none of those.
  - question: Why does TryParse use out rather than a tuple?
    answer: History and performance. The pattern predates tuples by a decade, and an out parameter avoids allocating. It is now the recognised shape for "this might fail", so changing it would be worse than keeping it.
  - question: What is the difference between out, ref and in?
    answer: out must be assigned by the method and need not be set by the caller. ref must be set by the caller and may be changed. in passes by reference and forbids changing it, which avoids copying a large struct.
  - question: Can I ignore an out parameter?
    answer: Yes, with a discard — TryParse(s, out _). That says you care only whether it worked, and avoids declaring a variable you never read.
---

A C# method returns exactly one value. Several values means packaging them.

## One value

```csharp Program.cs
Console.WriteLine(Add(2, 3));
Console.WriteLine(Name());
Describe(5);

int Add(int a, int b) => a + b;
string Name() => "Ada";
void Describe(int n) => Console.WriteLine($"n is {n}");
```

```output
5
Ada
n is 5
```

`void` returns nothing and cannot be assigned. Everything else must be returned on
every path.

## Several values, with a tuple

```csharp Program.cs
Console.WriteLine(Divide(17, 5));

var (quotient, remainder) = Divide(17, 5);
Console.WriteLine($"{quotient} remainder {remainder}");

var result = Divide(9, 2);
Console.WriteLine($"{result.Quotient} {result.Remainder}");

(int Quotient, int Remainder) Divide(int a, int b) => (a / b, a % b);
```

```output
(3, 2)
3 remainder 2
4 1
```

A named tuple return gives the caller three choices: print it whole, deconstruct it, or
reach in by name. **Name the elements** — `(int, int)` would force callers to write
`Item1`.

## The out parameter

```csharp Program.cs
if (int.TryParse("42", out int parsed))
{
    Console.WriteLine($"parsed {parsed}");
}

Console.WriteLine(int.TryParse("nope", out int failed) + " " + failed);

Console.WriteLine(int.TryParse("7", out _));

if (TryHalve(10, out int half))
{
    Console.WriteLine($"half is {half}");
}

Console.WriteLine(TryHalve(7, out int odd) + " " + odd);

bool TryHalve(int n, out int result)
{
    result = n / 2;
    return n % 2 == 0;
}
```

```output
parsed 42
False 0
True
half is 5
False 3
```

The **Try pattern**: return a `bool` for success and put the value in an `out`
parameter. Three things to notice.

`out int parsed` declares the variable inline, at the call. You do not declare it
beforehand.

`out _` is a **discard** — use it when you only care whether it worked.

And the last line is the trap: `TryHalve(7, ...)` returned `False` and still set
`result` to `3`. An `out` parameter is always assigned, so a failed call leaves a
plausible value behind. **Check the boolean.**

## out, ref and in

```csharp Program.cs
int a = 1;
SetTo99(out a);
Console.WriteLine($"out: {a}");

int b = 5;
Double(ref b);
Console.WriteLine($"ref: {b}");

var big = new Big { Value = 7 };
Console.WriteLine($"in:  {Read(in big)}");

void SetTo99(out int x) => x = 99;
void Double(ref int x) => x *= 2;
int Read(in Big value) => value.Value;

struct Big
{
    public int Value;
}
```

```output
out: 99
ref: 10
in:  7
```

| Keyword | Caller must set it first | Method must assign it | Method may change it |
| --- | --- | --- | --- |
| `out` | no | **yes** | yes |
| `ref` | **yes** | no | yes |
| `in` | **yes** | no | **no** |

`out` is for returning extra values. `ref` is for modifying the caller's variable. `in`
passes a large struct by reference without allowing changes, purely to avoid the copy.

## Why tuples usually win

```csharp Program.cs
var people = new[] { "Ada", "Grace", "Alan" };

var stats = Summarise(people);
Console.WriteLine($"{stats.Count} names, longest {stats.Longest}");

var longestNames = people
    .Select(name => (Name: name, Length: name.Length))
    .OrderByDescending(x => x.Length)
    .Select(x => x.Name)
    .ToList();

Console.WriteLine(string.Join(",", longestNames));

(int Count, string Longest) Summarise(string[] names)
    => (names.Length, names.OrderByDescending(n => n.Length).First());
```

```output
3 names, longest Grace
Grace,Alan,Ada
```

A tuple can be returned from an expression-bodied method, deconstructed, and used
inside a LINQ chain. An `out` parameter can do none of those — it cannot appear in an
expression body at all.

That is why the guidance is: **tuple by default, `out` only for the Try pattern.**

## Why it works

A method returns one value because that is how the call stack works — the result goes
in one place. `out` and `ref` get round it by passing the **address** of the caller's
variable, so the method writes directly into the caller's storage.

That explains the rules in the table. `out` requires assignment because the caller's
variable may have been unassigned, and the compiler's definite-assignment analysis has
to be satisfied by the time the method returns. `ref` does not, because the caller
already set it.

A tuple is a different trick: `ValueTuple<T1, T2>` is one **struct** holding both
values, so returning it is still returning one thing. The names are compiler metadata,
which is why they do not survive into a serialised form — lesson 17 covers that.

The remaining reason `out` persists is the Try pattern, which predates tuples by about
a decade and is now a recognised shape. `int.TryParse` returning
`(bool Success, int Value)` would be tidier and would break a million call sites, so it
stays.

One newer option worth knowing: `ref` returns, which let a method hand back a reference
into a collection so the caller can modify it in place. They exist for performance work
and are rare in ordinary code.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Using an `out` value without checking the `bool` | A plausible value from a failed call | Check it |
| Unnamed tuple elements | Callers write `Item1` | Name them |
| `out` where a tuple would do | Cannot deconstruct or use in LINQ | Return a tuple |
| Not assigning an `out` parameter | `CS0177`, a compile error | Assign on every path |
| `ref` on a parameter you never change | Misleading; forces the caller to initialise | Pass by value, or `in` |

## Practice

```csharp Program.cs
Console.WriteLine(TryGet("a", out string found) + " " + found);
Console.WriteLine(TryGet("z", out string missing) + " [" + missing + "]");

bool TryGet(string key, out string value)
{
    var data = new Dictionary<string, string> { ["a"] = "apple" };
    return data.TryGetValue(key, out value!);
}
```

<details><summary>What is in the out parameter when the lookup fails?</summary>

```
True apple
False []
```

On failure `value` is `null`, which prints as nothing between the brackets — not left
unset, and not a previous value.

An `out` parameter is **always** assigned by the time the method returns. That is why
the boolean is the only thing that tells you whether the value means anything.

</details>

```csharp Program.cs
var (min, max) = Range(new[] { 5, 2, 9, 1 });
Console.WriteLine($"{min}..{max}");

(int Min, int Max) Range(int[] values) => (values.Min(), values.Max());
```

<details><summary>Why is a tuple better than two out parameters here?</summary>

It prints `1..9`.

With `out` parameters the method could not be expression-bodied, the caller would have
to declare both variables, and the result could not be passed on as a single value.

The tuple version is one line, deconstructs at the call site, and can be returned from
a LINQ `Select` if it ever needs to be.

</details>

:::keypoints
- A method returns one value; a named tuple packages several.
- `out` is for the Try pattern — it is **always** assigned, so check the `bool`.
- `out _` discards a value you do not need.
- `out` writes, `ref` modifies, `in` passes a large struct read-only.
- Prefer a tuple: it deconstructs, works in LINQ, and fits an expression body.
:::
