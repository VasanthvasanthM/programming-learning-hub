---
title: Printing and reading input in C#
description: Console.WriteLine and string interpolation, the format specifiers worth memorising, and why every formatted number needs a culture.
kind: lesson
track: csharp
block: A · Getting started
order: 5
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-25
answer: Use Console.WriteLine with an interpolated string — a dollar sign before the quotes lets you put values in braces. Read a line with Console.ReadLine, which returns null at the end of input, and pass CultureInfo.InvariantCulture whenever you format a number.
faq:
  - question: Interpolation or string.Format?
    answer: Interpolation, nearly always. It is checked at compile time and reads in order, while string.Format uses numbered placeholders that are easy to mismatch. Use string.Format when the template comes from outside the code.
  - question: Why does Console.ReadLine return a nullable string?
    answer: Because it returns null at the end of input — a closed pipe, a redirected file that ran out, or Ctrl+Z. With nullable warnings on, the compiler makes you handle that.
  - question: Why do I need to pass a culture to format a number?
    answer: Because the default is the machine's culture, and grouping and decimal separators differ between them. The same code prints 1,234,567 on one machine and 12,34,567 on another.
  - question: What is the difference between Write and WriteLine?
    answer: WriteLine appends a newline, Write does not. There is no automatic space between arguments, unlike Go's Println — WriteLine takes one value, so you compose the string yourself.
---

Printing in C# is one method and one piece of syntax.

:::syntax
```csharp
Console.WriteLine("plain text");
Console.WriteLine($"interpolated {value}");
Console.Write("no newline");
Console.WriteLine($"{value:F2}");           // 2 decimal places
Console.WriteLine($"{value,8}");            // right-aligned in 8 columns
```
:::

## Interpolation

```csharp Program.cs
var name = "Ada";
var count = 7;

Console.WriteLine($"{name} has {count} items");
Console.WriteLine($"{count} doubled is {count * 2}");
Console.WriteLine($"Nested: {(count > 5 ? "many" : "few")}");
Console.Write("no newline here, ");
Console.WriteLine("then this.");
```

```output
Ada has 7 items
7 doubled is 14
Nested: many
no newline here, then this.
```

The `$` before the quotes is what makes braces live. Anything inside them is an
expression, including a method call or a conditional.

`WriteLine` takes **one** value, so you build the string. There is no automatic space
between arguments the way Go's `Println` inserts one.

## Alignment and format specifiers

```csharp Program.cs
Console.WriteLine($"[{7,5}] [{7,-5}]");
Console.WriteLine($"[{3.14159:F2}] [{3.14159:F0}]");
Console.WriteLine($"[{42:D5}] [{255:X}] [{0.85:P0}]");
```

```output
[    7] [7    ]
[3.14] [3]
[00042] [FF] [85%]
```

The syntax inside the braces is `{value,alignment:format}`:

| Written | Means | Example |
| --- | --- | --- |
| `{x,5}` | right-align in 5 columns | `    7` |
| `{x,-5}` | left-align in 5 columns | `7    ` |
| `{x:F2}` | fixed point, 2 decimals | `3.14` |
| `{x:D5}` | integer, 5 digits, zero-padded | `00042` |
| `{x:X}` | hexadecimal | `FF` |
| `{x:P0}` | percentage | `85%` |
| `{x:N0}` | with thousands separators | **culture-dependent** |

That last row is the one to be careful with.

## Every formatted number needs a culture

```csharp Program.cs
using System.Globalization;

int big = 1234567;

Console.WriteLine(CultureInfo.CurrentCulture.Name);
Console.WriteLine(big.ToString("N0", CultureInfo.InvariantCulture));
Console.WriteLine(big.ToString("N0", new CultureInfo("en-IN")));
Console.WriteLine(big.ToString("N0", new CultureInfo("de-DE")));
```

```output
en-IN
1,234,567
12,34,567
1.234.567
```

Three cultures, three different renderings of the same number. Note the second: the
Indian grouping puts two digits per group after the first three.

:::warning
This track was written on a machine whose culture is **en-IN**, so
`big.ToString("N0")` with no culture gives `12,34,567` here and `1,234,567` on a
machine in the United States. Any example that formats a number **must** pass
`CultureInfo.InvariantCulture`, or it is claiming something about one machine.
:::

The same applies to dates:

```csharp Program.cs
using System.Globalization;

var when = new DateTime(2026, 3, 5);

Console.WriteLine(when.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture));
Console.WriteLine(when.ToString("d", new CultureInfo("en-US")));
Console.WriteLine(when.ToString("d", new CultureInfo("en-GB")));
```

```output
2026-03-05
3/5/2026
05/03/2026
```

The last two are the same day written two ways, and either reads as the other. That
ambiguity is why anything stored or logged should use the first form.

## Reading input

```csharp Program.cs
Console.Write("Your name: ");
string? name = Console.ReadLine();

Console.WriteLine($"ReadLine returned null: {name is null}");
Console.WriteLine($"Hello, {name ?? "nobody"}");
```

```output
Your name: ReadLine returned null: True
Hello, nobody
```

`Console.ReadLine()` returns **`string?`** — a nullable string — because it returns
`null` at the end of input. Here nothing is typing, so it is `null` immediately.

That nullable return is the compiler being useful: with `Nullable` enabled you cannot
use the result without acknowledging it might be absent.

To read a number, parse it:

```csharp Program.cs
using System.Globalization;

string input = "42";

if (int.TryParse(input, NumberStyles.Integer, CultureInfo.InvariantCulture, out int value))
{
    Console.WriteLine($"parsed {value}");
}
else
{
    Console.WriteLine("not a number");
}

Console.WriteLine(int.TryParse("nope", out int failed) + " " + failed);
```

```output
parsed 42
False 0
```

`TryParse` returns whether it worked and puts the result in an `out` parameter. On
failure the result is `0` — a real-looking value, which is why you check the boolean.

## Why it works

An interpolated string is not built at runtime by searching for braces. The compiler
turns `$"{name} has {count}"` into either a `string.Concat` call or a
`DefaultInterpolatedStringHandler`, deciding at compile time.

That is why interpolation is both faster and safer than `string.Format`: the
placeholders are expressions the compiler checks, so a mismatched argument is a
compile error rather than a runtime one.

Formatting defers to `IFormatProvider`, and when you pass none it uses
`CultureInfo.CurrentCulture` — which comes from the operating system. That single
default is responsible for a large share of "works on my machine" bugs, and the
discipline is simple:

- **Showing a number to a person?** Use their culture, deliberately.
- **Writing a number to a file, a log, a database or an API?** Use
  `CultureInfo.InvariantCulture`, always.

The first is presentation and the second is data. Mixing them is how a CSV becomes
unreadable in another country.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting the `$` | Prints the literal `{name}` | Add it before the quotes |
| Formatting a number with no culture | Differs by machine | `CultureInfo.InvariantCulture` |
| Ignoring that `ReadLine` can be `null` | A nullable warning, then a crash | Check it, or use `??` |
| Using `int.Parse` on user input | Throws on anything unexpected | `int.TryParse` |
| Expecting `WriteLine` to space arguments | It takes one value | Interpolate |

## Practice

```csharp Program.cs
var items = 3;
Console.WriteLine("I have {items} items");
```

<details><summary>What is printed?</summary>

The literal text `I have {items} items`.

There is no `$` before the quotes, so the braces are just characters. The compiler
gives no warning, because a string containing braces is perfectly valid — which is
what makes this a quiet mistake rather than a loud one.

</details>

```csharp Program.cs
using System.Globalization;

double price = 1234.5;

Console.WriteLine(price.ToString("N2", CultureInfo.InvariantCulture));
Console.WriteLine(price.ToString("N2", new CultureInfo("de-DE")));
```

<details><summary>Why do these differ?</summary>

`1,234.50` then `1.234,50`.

German uses a full stop for grouping and a comma for the decimal separator — exactly
the opposite of the invariant culture. A number written one way and read the other is
off by a factor of a thousand, silently.

This is why a number crossing a machine boundary should always be invariant.

</details>

:::keypoints
- `$"..."` is interpolation; without the `$` the braces are literal text.
- `{value,alignment:format}` controls width and formatting.
- Formatting with no culture uses the machine's — pass `InvariantCulture` for data.
- `Console.ReadLine()` returns `string?` and is `null` at end of input.
- `int.TryParse` for input you do not control; `int.Parse` throws.
:::
