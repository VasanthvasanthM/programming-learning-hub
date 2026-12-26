---
title: switch statements and switch expressions in C#
description: The switch statement that needs a break on every case, the switch expression that replaces it, and the patterns that make both far more capable than a value test.
kind: lesson
track: csharp
block: B · Control flow
order: 14
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: A switch statement needs break on every case because C# forbids silent fall-through. A switch expression uses arrow syntax, returns a value, needs no break, and is what modern C# reaches for — both support patterns rather than only constants.
faq:
  - question: Statement or expression — which should I use?
    answer: The expression, whenever you are producing a value. It is shorter, cannot fall through, and the compiler warns if you have not covered every case. Use the statement when each branch does several things.
  - question: Why does C# require break when it forbids fall-through?
    answer: A historical wart. C# inherited break from C and then banned implicit fall-through, so the keyword is required and does nothing you did not already want. The switch expression exists partly to escape it.
  - question: What is the discard in a switch expression?
    answer: The underscore, which matches anything — the equivalent of default. Without it the compiler warns that a value might match no arm, and an unmatched value throws at runtime.
  - question: Can a case test a range?
    answer: Yes, with relational patterns — case > 100, or >= 70 and < 80 in an expression. Before C# 9 this needed an if chain or a switch on true.
---

C# has two switches, and the newer one is what you will mostly write.

:::syntax
```csharp
switch (value)                 // statement: each case needs break
{
    case 1: … break;
    default: … break;
}

var result = value switch      // expression: returns a value, no break
{
    1 => "one",
    _ => "other"
};
```
:::

## The switch statement

```csharp Program.cs
int day = 3;

switch (day)
{
    case 1:
        Console.WriteLine("Monday");
        break;
    case 3:
        Console.WriteLine("Wednesday");
        break;
    case 6:
    case 7:
        Console.WriteLine("Weekend");
        break;
    default:
        Console.WriteLine("Some other day");
        break;
}
```

```output
Wednesday
```

Every case ends with `break`. Cases 6 and 7 share a body, which is allowed because
neither has statements of its own — **empty** cases may stack, but a case with code
may not run into the next.

:::warning
C# forbids silent fall-through. A case with statements that lacks `break`, `return`,
`goto` or `throw` is the compile error `CS0163: Control cannot fall through from one
case label to another`. That is the opposite of C, where it is legal and is the usual
bug.
:::

## The switch expression

```csharp Program.cs
int day = 3;

string name = day switch
{
    1 => "Monday",
    3 => "Wednesday",
    6 or 7 => "Weekend",
    _ => "Some other day"
};

Console.WriteLine(name);
Console.WriteLine(2 switch { 1 => "one", 2 => "two", _ => "many" });
```

```output
Wednesday
two
```

Shorter, and it **produces a value**. Note the differences from the statement:

- The value comes **before** the `switch` keyword.
- Arms use `=>` and are separated by commas.
- `_` is the discard, replacing `default`.
- There is no `break`, because each arm is an expression rather than statements.
- The whole thing ends with a semicolon.

## Patterns, not just constants

This is what makes both forms worth using:

```csharp Program.cs
int score = 75;

string band = score switch
{
    >= 90 => "A",
    >= 80 => "B",
    >= 70 => "C",
    >= 60 => "D",
    _ => "F"
};

Console.WriteLine(band);

object value = "hello";

string described = value switch
{
    null => "nothing",
    int n when n > 100 => $"a big int: {n}",
    int n => $"an int: {n}",
    string { Length: > 3 } s => $"a long string: {s}",
    string s => $"a short string: {s}",
    _ => $"something else: {value.GetType().Name}"
};

Console.WriteLine(described);
```

```output
C
a long string: hello
```

| Pattern | Matches |
| --- | --- |
| `>= 90` | a range |
| `6 or 7` | one of several |
| `int n` | a type, binding `n` |
| `int n when n > 100` | a type plus a condition |
| `string { Length: > 3 } s` | a type and a property |
| `null` | null specifically |
| `_` | anything |

**Order matters.** Arms are tested top to bottom and the first match wins, so
`>= 70` must come after `>= 80` or every high score would be a C.

## The compiler checks your coverage

```csharp Program.cs
int n = 99;

string result = n switch
{
    1 => "one",
    2 => "two"
};

Console.WriteLine(result);
```

```output
Program.cs(3,19): warning CS8509: The switch expression does not handle all possible values of its input type (it is not exhaustive). For example, the pattern '0' is not covered.
Unhandled exception. System.Runtime.CompilerServices.SwitchExpressionException: Non-exhaustive switch expression failed to match its input.
Unmatched value was 99.
   at <PrivateImplementationDetails>.ThrowSwitchExpressionException(Object unmatchedValue)
   at Program.<Main>$(String[] args) in Program.cs:line 3
```

Two things happened. The compiler **warned** that the expression is not exhaustive and
even named an uncovered value — `'0'` — and then at runtime the unmatched input threw
`SwitchExpressionException`, which helpfully reports the value it could not match.

That warning is the whole argument for the expression form over the statement: a
`switch` statement with no `default` silently does nothing instead.

Adding `_ => "many"` fixes both.

## Switching on an enum

```csharp Program.cs
Console.WriteLine(Describe(Status.Active));
Console.WriteLine(Describe(Status.Archived));

string Describe(Status s) => s switch
{
    Status.Draft => "not published yet",
    Status.Active => "live",
    Status.Archived => "put away",
    _ => "unknown"
};

enum Status { Draft, Active, Archived }
```

```output
live
put away
```

Note the `_` arm even though every enum member is covered. It is needed because an
`enum` is really an `int` — `(Status)99` is a legal value of the type, so without the
discard the compiler warns.

## Why it works

A `switch` statement is a jump table over labels, which is why it inherited `break`
from C: in C, a label's body runs into the next unless you leave. C# kept the keyword
and banned the fall-through, leaving `break` mandatory and redundant.

The `switch` **expression** was added to escape that. It is not statements with
labels; it is a single expression with arms, so there is nothing to fall through from
and nothing to break out of.

That difference drives everything else:

- **It must produce a value on every path**, which is why the compiler can check
  exhaustiveness and warn when you have missed a case.
- **It cannot contain statements**, so an arm that needs to log and then return a
  value belongs in a statement switch or a method.
- **It is an expression**, so it can be assigned, returned, or passed as an argument
  directly.

Patterns are shared by both forms and by `if`. They are the same feature in three
places, which is why learning them once pays off everywhere.

The practical rule: **producing a value, use the expression; doing several things,
use the statement.**

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Omitting `break` in a statement case | `CS0163`, a compile error | `break`, `return`, `goto` or `throw` |
| Expecting C-style fall-through | Not allowed with a non-empty case | Stack empty cases, or `goto case` |
| Loosest pattern first | Stricter arms become unreachable | Order strictest to loosest |
| No `_` arm in an expression | `CS8509` warning, then a runtime throw | Add `_` |
| `break` inside a switch inside a loop | Leaves the switch, not the loop | Lesson 12 |

## Practice

```csharp Program.cs
int temp = 35;

string advice = temp switch
{
    > 0 => "above freezing",
    > 30 => "hot",
    _ => "cold"
};

Console.WriteLine(advice);
```

<details><summary>Why is the answer wrong?</summary>

It prints `above freezing`.

Both arms match 35, and arms are tested top to bottom, so the loosest one wins and
`> 30` is unreachable in practice. Swapping the first two lines fixes it.

The compiler does not warn here, because `> 30` *is* reachable in principle — for a
value that is above 30 and not above 0, which cannot exist. Ordering is your
responsibility.

</details>

```csharp Program.cs
object thing = 42;

string result = thing switch
{
    int n when n > 100 => "big",
    int n => $"int {n}",
    _ => "not an int"
};

Console.WriteLine(result);
```

<details><summary>Why does the second arm not conflict with the first?</summary>

It prints `int 42`.

The first arm is a type pattern **with a guard** — `when n > 100` — so it only matches
ints above 100. The second matches any remaining int. Having the general case after
the guarded one is the normal shape, and reversing them would make the guard
unreachable.

</details>

:::keypoints
- A `switch` statement requires `break`; fall-through is a compile error.
- A `switch` expression uses `=>`, returns a value, and needs no `break`.
- Both support patterns: ranges, types, properties, `or`, and `when` guards.
- Arms are tested in order — put the strictest first.
- The expression form warns when it is not exhaustive; the statement form does not.
:::
