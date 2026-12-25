---
title: Type conversion in C#
description: Implicit and explicit conversions, why casting a double to an int truncates, and the three ways to turn a string into a number — only one of which is safe.
kind: lesson
track: csharp
block: A · Getting started
order: 8
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-25
answer: C# converts quietly when no information can be lost and makes you write a cast when it can. Casting a double to an int truncates towards zero, and turning a string into a number needs Parse, TryParse or Convert — of which TryParse is the one that does not throw.
related:
  - data-types
faq:
  - question: When does C# convert without me asking?
    answer: When the target type can hold every possible value of the source — int to long, int to double, float to double. Those are implicit because nothing can be lost.
  - question: Parse, TryParse or Convert?
    answer: TryParse for anything you did not write yourself, because it returns false instead of throwing. Parse when a failure means your program is wrong. Convert mainly when the input might be null, which it turns into zero.
  - question: Does casting a double to an int round?
    answer: No, it truncates towards zero — 3.9 becomes 3 and -3.9 becomes -3. Use Math.Round for nearest, and note it rounds half to even by default.
  - question: What is boxing?
    answer: Putting a value type into an object, which allocates. int to object boxes, object back to int unboxes, and doing it in a loop is a classic performance mistake.
---

C# converts for you when nothing can be lost, and makes you write a cast when
something can.

## Implicit: no information lost

```csharp Program.cs
int small = 42;

long bigger = small;
double asDouble = small;
decimal asDecimal = small;

Console.WriteLine($"{bigger} {asDouble} {asDecimal}");
Console.WriteLine($"{bigger.GetType().Name} {asDouble.GetType().Name}");
```

```output
42 42 42
Int64 Double
```

No casts. A `long` holds every `int`, so the conversion is safe and the compiler
simply does it.

## Explicit: something could be lost

```csharp Program.cs
double value = 3.9;
double negative = -3.9;

Console.WriteLine($"{(int)value} {(int)negative}");
Console.WriteLine($"{Math.Round(value)} {Math.Floor(value)} {Math.Ceiling(value)}");
Console.WriteLine($"{Math.Round(2.5)} {Math.Round(3.5)}");

long big = 5_000_000_000;
Console.WriteLine(unchecked((int)big));
```

```output
3 -3
4 3 4
2 4
705032704
```

Three things worth noting.

**Casting truncates towards zero.** `3.9` becomes `3` and `-3.9` becomes `-3`, not
`-4`. For nearest, use `Math.Round`.

**`Math.Round` uses banker's rounding.** `Math.Round(2.5)` is `2`, not `3` — it rounds
half to **even**, which keeps large sums unbiased. Pass
`MidpointRounding.AwayFromZero` if you want the school rule.

**A narrowing cast wraps, silently.** The last line asked for `5_000_000_000` as an
`int` and got **`705032704`** — the low 32 bits of the original, with the rest
discarded and no complaint at all. `checked` makes that throw an `OverflowException`
instead, and it is worth turning on project-wide for anything handling sizes or
money.

## Strings to numbers

```csharp Program.cs
using System.Globalization;

int parsed = int.Parse("42", CultureInfo.InvariantCulture);
Console.WriteLine(parsed * 2);

bool worked = int.TryParse("42", NumberStyles.Integer, CultureInfo.InvariantCulture, out int good);
bool failed = int.TryParse("nope", NumberStyles.Integer, CultureInfo.InvariantCulture, out int bad);

Console.WriteLine($"{worked} {good}");
Console.WriteLine($"{failed} {bad}");

Console.WriteLine(Convert.ToInt32("17"));
Console.WriteLine(Convert.ToInt32((string?)null));
```

```output
84
True 42
False 0
17
0
```

| Method | On bad input | Use it when |
| --- | --- | --- |
| `int.Parse` | **throws** `FormatException` | a failure means your code is wrong |
| `int.TryParse` | returns `false`, result is `0` | the input came from outside |
| `Convert.ToInt32` | throws, but **`null` becomes `0`** | you are handling nullable data |

:::warning
`TryParse` sets the result to `0` on failure, and `Convert.ToInt32(null)` is `0` as
well. Both are real-looking values — check the boolean, or you will add a zero to a
total and never know.
:::

## Numbers to strings

```csharp Program.cs
using System.Globalization;

int n = 1234567;
double d = 3.14159;

Console.WriteLine(n.ToString(CultureInfo.InvariantCulture));
Console.WriteLine(n.ToString("N0", CultureInfo.InvariantCulture));
Console.WriteLine(d.ToString("F2", CultureInfo.InvariantCulture));
Console.WriteLine($"{n}");
```

```output
1234567
1,234,567
3.14
1234567
```

Always pass a culture when the output is **data**. Lesson 5 shows why: the same
`"N0"` gives `12,34,567` on this machine's own culture.

## Boxing

```csharp Program.cs
int number = 42;

object boxed = number;
int unboxed = (int)boxed;

Console.WriteLine($"{boxed} {unboxed} {boxed.GetType().Name}");
Console.WriteLine(boxed is int);

object wrong = "not a number";
Console.WriteLine(wrong is int ? "int" : "not an int");
```

```output
42 42 Int32
True
not an int
```

Putting an `int` into an `object` **boxes** it — allocating an object on the heap to
hold the value. Taking it out again unboxes it.

It is invisible and it is not free. Boxing in a loop is a classic performance mistake,
and generics exist largely to avoid it: `List<int>` stores unboxed integers where the
old `ArrayList` boxed every one.

Casting a boxed value to the **wrong** type throws `InvalidCastException`, which is
why `is` and `as` exist:

```csharp Program.cs
object value = "text";

if (value is int number)
{
    Console.WriteLine($"an int: {number}");
}
else if (value is string text)
{
    Console.WriteLine($"a string of length {text.Length}");
}

string? maybe = value as string;
int? notANumber = value as int?;

Console.WriteLine($"{maybe} {notANumber is null}");
```

```output
a string of length 4
text True
```

`is` with a pattern tests and assigns in one step. `as` returns `null` instead of
throwing when the type is wrong — and only works for types that can be null, which is
why `as int?` rather than `as int`.

## Why it works

The rule is **safety**, not convenience. A conversion is implicit when the target can
represent every value of the source, and explicit when it cannot. `int` to `long`
cannot lose anything; `long` to `int` can; so one is silent and the other needs a
cast you can see in review.

The cast is therefore a statement: *I know this narrows, and I accept it.* That is the
same reasoning as Go's rule that every numeric conversion is explicit — C# is simply
more permissive about the cases where nothing is at risk.

Strings are a separate matter, because turning `"42"` into `42` is **parsing**, not
converting. It can fail, and a cast has nowhere to report a failure. That is why
there are three methods with three different failure behaviours rather than a cast.

On boxing: a value type lives in the variable, and an `object` reference must point at
something on the heap. There is no way to make an `int` be a heap object without
allocating one, so the conversion allocates. The compiler does it silently, which is
why it is easy to do a million times by accident.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `(int)3.9` to round | It truncates to `3` | `Math.Round` |
| Expecting `Math.Round(2.5)` to be `3` | Banker's rounding gives `2` | `MidpointRounding.AwayFromZero` |
| `int.Parse` on user input | Throws on anything unexpected | `int.TryParse` |
| Ignoring `TryParse`'s boolean | You silently get `0` | Check it |
| Boxing in a loop | Allocates per iteration | Generic collections |

## Practice

```csharp Program.cs
double total = 7;
int count = 2;

Console.WriteLine(total / count);
Console.WriteLine((int)(total / count));
Console.WriteLine((int)total / count);
```

<details><summary>What are the three results?</summary>

`3.5`, `3`, `3`.

The first is floating-point division, because `total` is a `double` and `count` is
promoted implicitly. The second divides and then truncates. The third truncates
`total` to `7` first, then does **integer** division.

Only the first is what you usually want, and the other two differ in where the loss
happens.

</details>

```csharp Program.cs
string input = "12abc";

bool ok = int.TryParse(input, out int value);
Console.WriteLine($"{ok} {value}");
Console.WriteLine(value + 1);
```

<details><summary>What is printed, and why is that dangerous?</summary>

`False 0` then `1`.

`TryParse` is all-or-nothing — `"12abc"` is not a valid integer, so it returns `false`
and sets `value` to `0`. The third line then prints `1`, which looks like a real
answer computed from real data.

The boolean is the only thing that distinguishes "the number was zero" from "there was
no number".

</details>

:::keypoints
- Implicit when nothing can be lost; an explicit cast when it can.
- Casting a decimal to an integer **truncates** towards zero.
- `Math.Round` rounds half to even by default.
- `TryParse` for outside input; it returns `false` and leaves `0` behind.
- Boxing an `int` into an `object` allocates — generics exist to avoid it.
:::
