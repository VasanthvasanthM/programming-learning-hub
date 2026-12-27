---
title: "C# KeyNotFoundException: the given key was not present"
description: Why reading a missing key throws while writing one does not, the three safe ways to read, and the case sensitivity that causes most of them.
kind: error
track: csharp
slug: key-not-found-exception
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: You read a dictionary key that does not exist. Use TryGetValue when the key may be missing, GetValueOrDefault when a default is fine, and the indexer only when absence is genuinely a bug.
related:
  - index-out-of-range-exception
  - null-reference-exception
  - cs1061-no-definition-for
faq:
  - question: Why does writing a missing key work but reading one throw?
    answer: Because the indexer's setter means "add or replace" while its getter means "fetch". Writing has a sensible meaning for a key that does not exist; reading does not.
  - question: TryGetValue or ContainsKey?
    answer: TryGetValue. ContainsKey followed by the indexer hashes the key twice and leaves a race in concurrent code. TryGetValue does one lookup and hands you the value.
  - question: Why does my string key not match?
    answer: Dictionary keys are case sensitive by default. Pass StringComparer.OrdinalIgnoreCase to the constructor if you want case-insensitive lookups.
  - question: Does the exception name the key?
    answer: Yes, in modern .NET the message includes it in quotes. That makes the fix much faster, since the usual cause is a key that differs by case or whitespace.
---

```csharp Program.cs
var ages = new Dictionary<string, int> { ["Ada"] = 36 };

Console.WriteLine(ages["Grace"]);
```

```output
Unhandled exception. System.Collections.Generic.KeyNotFoundException: The given key 'Grace' was not present in the dictionary.
   at System.Collections.Generic.Dictionary`2.get_Item(TKey key)
   at Program.<Main>$(String[] args) in Program.cs:line 3
```

The message **names the key** — `'Grace'`. That is usually enough to spot the problem,
because the commonest cause is a key that differs only by case or a stray space.

## Reading throws, writing does not

```csharp Program.cs
var ages = new Dictionary<string, int>();

ages["Ada"] = 36;
ages["Ada"] = 37;

Console.WriteLine($"count {ages.Count}, Ada {ages["Ada"]}");

try
{
    Console.WriteLine(ages["Grace"]);
}
catch (KeyNotFoundException)
{
    Console.WriteLine("reading a missing key threw");
}
```

```output
count 1, Ada 37
reading a missing key threw
```

Two writes to the same key leave **one** entry holding the second value — the setter means
"add or replace".

That is the asymmetry. Writing a key that does not exist is normal and well defined. Its
**getter** means "fetch", and for a key that is not there, there is nothing to fetch.

## Fix 1 · TryGetValue

```csharp Program.cs
var ages = new Dictionary<string, int> { ["Ada"] = 36 };

if (ages.TryGetValue("Ada", out var found))
{
    Console.WriteLine($"Ada is {found}");
}

if (!ages.TryGetValue("Grace", out var missing))
{
    Console.WriteLine($"Grace absent, out was {missing}");
}
```

```output
Ada is 36
Grace absent, out was 0
```

One lookup, and the value comes back with the answer. When the key is absent the `out`
parameter is the type's default — `0` here, `null` for a reference type.

Prefer this to `ContainsKey` followed by the indexer, which hashes the key twice and, in
concurrent code, leaves a window where the answer changes in between.

## Fix 2 · GetValueOrDefault

```csharp Program.cs
var counts = new Dictionary<string, int> { ["pens"] = 2 };

Console.WriteLine(counts.GetValueOrDefault("pens"));
Console.WriteLine(counts.GetValueOrDefault("pads"));
Console.WriteLine(counts.GetValueOrDefault("pads", 10));

counts["pads"] = counts.GetValueOrDefault("pads") + 1;
Console.WriteLine($"pads now {counts["pads"]}");
```

```output
2
0
10
pads now 1
```

When a default is genuinely fine, this is the shortest form. The last two lines are the
counting idiom — no "have I seen this key before" branch at all.

## Fix 3 · case-insensitive keys

```csharp Program.cs
var sensitive = new Dictionary<string, int> { ["Ada"] = 36 };
var insensitive = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase)
{
    ["Ada"] = 36,
};

Console.WriteLine($"sensitive 'ada':   {sensitive.ContainsKey("ada")}");
Console.WriteLine($"insensitive 'ada': {insensitive.ContainsKey("ada")}");
Console.WriteLine($"insensitive 'ADA': {insensitive["ADA"]}");
```

```output
sensitive 'ada':   False
insensitive 'ada': True
insensitive 'ADA': 36
```

The same key, the same lookup, two different answers — the only difference is the comparer
passed to the constructor.

`StringComparer.OrdinalIgnoreCase` is the one to reach for with keys that came from
a file, a header or a user. Note the comparer is fixed at construction: you cannot change
it afterwards, so it belongs in the `new`.

## Which method to use

| You want | Use |
| --- | --- |
| The value, and absence is a bug | `dict[key]` — let it throw |
| The value, absence is normal | `TryGetValue` |
| The value or a default | `GetValueOrDefault` |
| Just to know if it is there | `ContainsKey` |
| To add only if absent | `TryAdd` |
| Case-insensitive string keys | `StringComparer.OrdinalIgnoreCase` |

The first row is real advice. If a missing key means your program is broken, the exception
is the correct outcome — do not paper over it with a default that lets the program
continue with wrong data.
