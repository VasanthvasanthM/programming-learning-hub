---
title: Strings in C#
description: The string methods you will use constantly, why strings are immutable, when Length is not the character count, and what StringBuilder is for.
kind: lesson
track: csharp
block: C · Data structures
order: 15
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: A C# string is an immutable sequence of UTF-16 units. Every method that looks like it changes a string returns a new one. Length counts UTF-16 units, which equals the character count for most text and not for emoji.
faq:
  - question: Why does every string method return a new string?
    answer: Because strings are immutable — the original is never modified. s.ToUpper() gives you a new string and leaves s alone, which is why ignoring the return value is a common mistake.
  - question: When is Length not the number of characters?
    answer: When the text contains anything outside the Basic Multilingual Plane — emoji, mainly. Those are stored as two UTF-16 units, so "a😀b".Length is 4 while there are 3 characters.
  - question: When should I use StringBuilder?
    answer: When joining in a loop. Each += creates a whole new string, so a thousand appends allocate a thousand strings. Below about ten pieces it does not matter.
  - question: Is == on strings comparing contents?
    answer: Yes. C# overloads == for string to compare character by character, unlike Java where == compares references. ReferenceEquals is how you compare identity.
---

A C# string is **immutable**. Nothing you call on it changes it.

## The methods you will use

```csharp Program.cs
var s = "Hello, C#";

Console.WriteLine(s.ToUpper());
Console.WriteLine(s.Contains("C#"));
Console.WriteLine(s.IndexOf("C#"));
Console.WriteLine(s.Replace("Hello", "Hi"));
Console.WriteLine(s.StartsWith("He"));
Console.WriteLine($"[{"  padded  ".Trim()}]");
```

```output
HELLO, C#
True
7
Hi, C#
True
[padded]
```

| Method | Does |
| --- | --- |
| `ToUpper` / `ToLower` | change case |
| `Contains` | is this substring present |
| `IndexOf` | position, or `-1` |
| `Replace` | swap every occurrence |
| `StartsWith` / `EndsWith` | prefix or suffix |
| `Trim` | strip surrounding whitespace |
| `Split` / `string.Join` | string to array and back |
| `Substring` | a portion, by start and length |

## Immutability, and the mistake it causes

```csharp Program.cs
var original = "hello";

original.ToUpper();
Console.WriteLine($"ignored the result: {original}");

var upper = original.ToUpper();
Console.WriteLine($"used the result: {upper}");
Console.WriteLine($"original is still: {original}");
```

```output
ignored the result: hello
used the result: HELLO
original is still: hello
```

`original.ToUpper();` on its own does nothing useful — it computes a new string and
throws it away. The compiler does not warn, because computing a value and discarding
it is legal.

Every string method returns a new string. **Assign the result.**

## Splitting and joining

```csharp Program.cs
var parts = "a,b,c".Split(',');
Console.WriteLine($"{parts.Length}: {string.Join("|", parts)}");

var messy = "a, b ,  c".Split(',', StringSplitOptions.TrimEntries);
Console.WriteLine(string.Join("|", messy));

var empties = "a,,b".Split(',');
var noEmpties = "a,,b".Split(',', StringSplitOptions.RemoveEmptyEntries);
Console.WriteLine($"{empties.Length} vs {noEmpties.Length}");

Console.WriteLine(string.Join(" ", "  spaced   out  ".Split(' ', StringSplitOptions.RemoveEmptyEntries)));
```

```output
3: a|b|c
a|b|c
3 vs 2
spaced out
```

`StringSplitOptions` handles the two things people hand-roll: trimming each piece and
dropping empty ones.

## Length is not always the character count

```csharp Program.cs
using System.Globalization;

string[] samples = { "hello", "héllo", "日本", "a\U0001F600b" };

foreach (var s in samples)
{
    int runes = 0;
    foreach (var r in s.EnumerateRunes()) { runes++; }

    var info = new StringInfo(s);
    Console.WriteLine($"Length={s.Length} Runes={runes} TextElements={info.LengthInTextElements}");
}
```

```output
Length=5 Runes=5 TextElements=5
Length=5 Runes=5 TextElements=5
Length=2 Runes=2 TextElements=2
Length=4 Runes=3 TextElements=3
```

Read the last row. `"a😀b"` has **three** characters and `Length` says **4**.

A C# string is UTF-16, so most characters are one unit — including `é` and `日`, which
is why the middle rows agree. Emoji and some rarer scripts need **two** units, and
`Length` counts units.

:::tip
C# is in a better position than Go here, where `len("héllo")` is **6** because Go
counts bytes. C#'s count is right for almost all text and wrong for emoji;
`EnumerateRunes()` is right for all of it.
:::

## Building a string

```csharp Program.cs
using System.Text;

var builder = new StringBuilder();

for (int i = 0; i < 5; i++)
{
    builder.Append(i).Append(',');
}

Console.WriteLine(builder.ToString());
Console.WriteLine(builder.Length);

var joined = string.Join(",", Enumerable.Range(0, 5));
Console.WriteLine(joined);
```

```output
0,1,2,3,4,
10
0,1,2,3,4
```

Note `builder.Length` is **10** — the number of characters written, not the number of
`Append` calls.

Use `StringBuilder` when joining in a loop. Each `+=` on a string allocates a whole
new string, so a thousand appends make a thousand throwaway strings.

When you already have the pieces in a collection, `string.Join` is shorter and does
the same job — note it also avoids the trailing comma the loop produced.

## Comparing

```csharp Program.cs
var a = "hello";
var b = "hel" + "lo";
var c = string.Concat("hel", "lo");

Console.WriteLine(a == b);
Console.WriteLine(a == c);
Console.WriteLine(ReferenceEquals(a, c));
Console.WriteLine(string.Equals("HELLO", "hello", StringComparison.OrdinalIgnoreCase));
```

```output
True
True
False
True
```

`==` on strings compares **contents**. That is different from Java, where `==`
compares references and this kind of code is a classic bug.

`ReferenceEquals(a, c)` is `False`, which proves they are different objects with equal
contents — and that `==` genuinely looked at the characters.

For case-insensitive comparison, pass a `StringComparison`. Use `OrdinalIgnoreCase`
for identifiers and anything machine-readable; the culture-aware options are for text
a person reads.

## Why it works

A string is immutable because it is shared. The runtime **interns** string literals,
so every `"hello"` in your program can be one object — which is only safe if nothing
can modify it.

That one decision explains the rest:

- **Every method returns a new string**, since modifying is impossible.
- **`+=` in a loop is expensive**, because each pass allocates a new string and copies
  the old contents. `StringBuilder` keeps a growable buffer and produces the string
  once at the end.
- **`==` can safely compare contents**, because an immutable value's contents cannot
  change after the comparison.

UTF-16 is a historical choice, made when 16 bits looked like enough for every
character. It was not — Unicode outgrew it — so characters above U+FFFF are encoded as
a **surrogate pair** of two units. `Length` counts units, which is why it is right for
European and CJK text and wrong for emoji.

The modern tools for getting it right are `EnumerateRunes()` for code points and
`StringInfo` for **text elements** — what a person would call a character, including
cases where several code points combine into one visible glyph.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `s.ToUpper();` with no assignment | Nothing changes, no warning | `s = s.ToUpper();` |
| `+=` in a loop | Allocates a string per pass | `StringBuilder` or `string.Join` |
| Treating `Length` as a character count | Wrong for emoji | `EnumerateRunes()` |
| `Substring` with a bad length | `ArgumentOutOfRangeException` | Check, or use a range |
| Case-insensitive compare via `ToLower()` | Allocates, and is culture-dependent | `StringComparison.OrdinalIgnoreCase` |

## Practice

```csharp Program.cs
var name = "ada";
name.ToUpper();
Console.WriteLine(name);
```

<details><summary>What is printed?</summary>

`ada`.

`ToUpper()` returned a new string containing `ADA`, and nothing used it. The original
is untouched because strings cannot be modified at all.

This compiles without a warning, which is what makes it the most common string mistake
in C#.

</details>

```csharp Program.cs
var text = "a,,b";
var parts = text.Split(',');

Console.WriteLine(parts.Length);
Console.WriteLine($"[{parts[1]}]");
```

<details><summary>How many parts are there?</summary>

`3`, and the middle one is empty — `[]`.

`Split` finds two separators, so there are three pieces and the one between the commas
is the empty string. That is usually not what you wanted from a list of values.

`Split(',', StringSplitOptions.RemoveEmptyEntries)` gives two.

</details>

:::keypoints
- Strings are immutable: every method returns a new one, so assign the result.
- `Length` counts UTF-16 units — right for `é` and `日`, wrong for emoji.
- `EnumerateRunes()` for code points, `StringInfo` for what a person calls characters.
- `StringBuilder` or `string.Join` for building; `+=` in a loop allocates per pass.
- `==` compares contents, unlike Java.
:::
