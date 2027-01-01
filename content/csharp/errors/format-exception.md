---
title: "C# FormatException: the input string was not in a correct format"
description: Why Parse throws where TryParse returns false, the culture that silently parses the wrong number, and the whitespace that is allowed.
kind: error
track: csharp
slug: format-exception
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: The text could not be read as the type you asked for. Use TryParse for anything that came from outside your program, and pass InvariantCulture whenever the text is data rather than something a person typed.
related:
  - cs0029-cannot-implicitly-convert
  - null-reference-exception
  - index-out-of-range-exception
  - argument-null-exception
faq:
  - question: Parse or TryParse?
    answer: TryParse for input from a file, a user, a network or an environment variable. Parse only for text you control, such as a literal, where failure means your own code is wrong.
  - question: Why does my number parse to the wrong value instead of failing?
    answer: Because a separator means different things in different cultures. Under German conventions a full stop groups thousands, so "1026.15" parses successfully as 102615. Pin InvariantCulture for data.
  - question: Does Parse allow spaces?
    answer: Leading and trailing whitespace is allowed by default for numbers. Internal spaces are not. You can control this precisely with the NumberStyles overload.
  - question: What is the difference from OverflowException?
    answer: FormatException means the characters are not a number at all. OverflowException means they are a valid number that does not fit the type, such as "99999999999" for an int.
---

```csharp Program.cs
Console.WriteLine(int.Parse("twelve"));
```

```output
Unhandled exception. System.FormatException: The input string 'twelve' was not in a correct format.
   at System.Number.ThrowFormatException[TChar](ReadOnlySpan`1 value)
   at System.Int32.Parse(String s)
   at Program.<Main>$(String[] args) in Program.cs:line 1
```

The message **quotes the input** — `'twelve'`. When the text came from a file or a form,
that quoted value is usually the entire diagnosis.

## Fix · TryParse for anything from outside

```csharp Program.cs
foreach (var text in new[] { "12", "twelve", "", " 7 ", "3.5" })
{
    if (int.TryParse(text, out var value))
    {
        Console.WriteLine($"{$"'{text}'",-10} -> {value}");
    }
    else
    {
        Console.WriteLine($"{$"'{text}'",-10} -> could not parse");
    }
}
```

```output
'12'       -> 12
'twelve'   -> could not parse
''         -> could not parse
' 7 '      -> 7
'3.5'      -> could not parse
```

Four things that line up with the rules:

- `' 7 '` **succeeds**. Leading and trailing whitespace is allowed by default.
- `'3.5'` fails for an `int`, because a decimal point is not part of an integer.
- `''` fails rather than giving zero.
- No exception anywhere — `TryParse` reports failure as a `bool`.

:::tip
`TryParse` sets its `out` parameter to the type's default on failure, not to anything
meaningful. Always check the `bool` — do not read the value and assume `0` means failure,
because `"0"` parses successfully to `0`.
:::

## The culture trap

The dangerous case is not an exception. It is a success with the wrong value:

```csharp Program.cs
using System.Globalization;

const string field = "1026.15";

Console.WriteLine($"invariant: {decimal.Parse(field, CultureInfo.InvariantCulture)}");
Console.WriteLine($"de-DE:     {decimal.Parse(field, new CultureInfo("de-DE"))}");

Console.WriteLine($"invariant 1,5: {decimal.TryParse("1,5", NumberStyles.Number, CultureInfo.InvariantCulture, out var a)} -> {a}");
Console.WriteLine($"de-DE 1,5:     {decimal.TryParse("1,5", NumberStyles.Number, new CultureInfo("de-DE"), out var b)} -> {b}");
```

```output
invariant: 1026.15
de-DE:     102615
invariant 1,5: True -> 15
de-DE 1,5:     True -> 1.5
```

Four parses, four successes, and two of them are wrong by a factor of ten or more.

`"1026.15"` under German rules is a hundred thousand, because `.` groups thousands there.
`"1,5"` under invariant rules is fifteen, because `,` groups thousands there.

:::warning
No exception is thrown in any of these. A culture mismatch is a **silent** wrong answer,
which makes it far worse than a `FormatException`.

Pass `CultureInfo.InvariantCulture` for data from a file, an API or a database. Use the
user's culture only for text a person typed or will read.
:::

## Controlling what is allowed

```csharp Program.cs
using System.Globalization;

Console.WriteLine(int.TryParse("1,000", NumberStyles.AllowThousands, CultureInfo.InvariantCulture, out var grouped)
    ? $"with thousands:    {grouped}"
    : "with thousands:    rejected");

Console.WriteLine(int.TryParse("1,000", NumberStyles.None, CultureInfo.InvariantCulture, out var strict)
    ? $"strict:            {strict}"
    : "strict:            rejected");

Console.WriteLine(int.TryParse(" 42 ", NumberStyles.None, CultureInfo.InvariantCulture, out var spaced)
    ? $"spaces, strict:    {spaced}"
    : "spaces, strict:    rejected");

Console.WriteLine(int.TryParse("-5", NumberStyles.None, CultureInfo.InvariantCulture, out var negative)
    ? $"negative, strict:  {negative}"
    : "negative, strict:  rejected");
```

```output
with thousands:    1000
strict:            rejected
spaces, strict:    rejected
negative, strict:  rejected
```

`NumberStyles.None` rejects everything but bare digits — no spaces, no sign, no grouping.

That is the right setting for a strict data format, where accepting ` -1,000 ` where you
expected `1000` would hide a problem upstream.

## Which exception you get

| Input for an `int` | Result |
| --- | --- |
| `"twelve"` | `FormatException` |
| `"3.5"` | `FormatException` — not an integer |
| `""` or `null` | `FormatException` / `ArgumentNullException` |
| `"99999999999"` | `OverflowException` — valid, does not fit |
| `" 7 "` | **parses to 7** — whitespace is allowed |
| `"1026.15"` under `de-DE` | **parses to 102615** — no exception |

The bottom two rows are the ones to remember. Both succeed, and only one of them is what
you meant.
