---
title: C# cheat sheet
description: The C# syntax you look up most often — collections, records, LINQ, exceptions, async and the format specifiers — on one page, with output you can check.
kind: reference
track: csharp
slug: csharp-cheat-sheet
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: One page of the C# you reach for weekly. Every block was compiled and run against .NET 9, so the output under each one is what it actually printed rather than what it ought to have.
faq:
  - question: Is this everything in C#?
    answer: No, deliberately. It is the subset you look up often. Anything you need once a year is better found in the official documentation than half-remembered from a sheet.
  - question: Why do some examples sort before printing?
    answer: Because the enumeration order of a dictionary or a set is not guaranteed. Any example whose order matters sorts first, which is what your own code should do too.
  - question: Can I paste these straight into a file?
    answer: Yes. Each block is a complete top-level-statements program, which is exactly how it was verified — compiled and run as printed.
  - question: Which version is this for?
    answer: .NET 9 and C# 13. Several things here are newer than much of the material online, including collection expressions, primary constructors on classes, and required members.
---

One page, every block executed. Nothing here is from memory.

## Declaring things

```csharp Program.cs
var inferred = 42;
int explicitly = 42;
const int Constant = 42;

int? nullable = null;
string text = "hello";
var list = new List<int> { 1, 2, 3 };
int[] array = [4, 5, 6];
(string Name, int Age) tuple = ("Ada", 36);

Console.WriteLine($"{inferred} {explicitly} {Constant}");
Console.WriteLine($"{nullable?.ToString() ?? "(null)"} {text}");
Console.WriteLine($"{string.Join(",", list)} / {string.Join(",", array)}");
Console.WriteLine($"{tuple.Name} is {tuple.Age}");
Console.WriteLine($"{new Point(1, 2)}");

readonly record struct Point(int X, int Y);
```

```output
42 42 42
(null) hello
1,2,3 / 4,5,6
Ada is 36
Point { X = 1, Y = 2 }
```

`int[] array = [4, 5, 6]` is a **collection expression**, from C# 12. It works for arrays,
lists and spans.

## Default values

```csharp Program.cs
Console.WriteLine($"int      {default(int)}");
Console.WriteLine($"double   {default(double)}");
Console.WriteLine($"bool     {default(bool)}");
Console.WriteLine($"char     {(int)default(char)} (the NUL character)");
Console.WriteLine($"string   {default(string) ?? "(null)"}");
Console.WriteLine($"int?     {default(int?)?.ToString() ?? "(null)"}");
Console.WriteLine($"DateTime {default(DateTime):yyyy-MM-dd}");
Console.WriteLine($"decimal  {default(decimal)}");
```

```output
int      0
double   0
bool     False
char     0 (the NUL character)
string   (null)
int?     (null)
DateTime 0001-01-01
decimal  0
```

A value type defaults to zeroed; a reference type to `null`.

`default(char)` is printed as a number here on purpose. It is the NUL character, which
renders as nothing or as a blank — so a page claiming its output has to show the code
point rather than the character itself.

## Strings

```csharp Program.cs
var text = "Hello, World";

Console.WriteLine($"length      {text.Length}");
Console.WriteLine($"upper       {text.ToUpperInvariant()}");
Console.WriteLine($"contains    {text.Contains("World")}");
Console.WriteLine($"replace     {text.Replace("World", "C#")}");
Console.WriteLine($"split       {string.Join("|", text.Split(", "))}");
Console.WriteLine($"substring   {text.Substring(7)}");
Console.WriteLine($"range       {text[7..]}");
Console.WriteLine($"last char   {text[^1]}");
Console.WriteLine($"starts      {text.StartsWith("Hello")}");
Console.WriteLine($"trim        '{"  padded  ".Trim()}'");
Console.WriteLine($"empty       {string.IsNullOrWhiteSpace("   ")}");
Console.WriteLine($"join        {string.Join("-", new[] { "a", "b", "c" })}");
Console.WriteLine($"repeat      {new string('=', 10)}");
```

```output
length      12
upper       HELLO, WORLD
contains    True
replace     Hello, C#
split       Hello|World
substring   World
range       World
last char   d
starts      True
trim        'padded'
empty       True
join        a-b-c
repeat      ==========
```

## Lists and arrays

```csharp Program.cs
var list = new List<int> { 3, 1, 2 };

list.Add(4);
list.Insert(0, 0);
list.Remove(1);

Console.WriteLine($"items    {string.Join(",", list)}");
Console.WriteLine($"count    {list.Count}");
Console.WriteLine($"contains {list.Contains(2)}");
Console.WriteLine($"index of {list.IndexOf(2)}");
Console.WriteLine($"sorted   {string.Join(",", list.OrderBy(n => n))}");
Console.WriteLine($"reversed {string.Join(",", Enumerable.Reverse(list))}");
Console.WriteLine($"slice    {string.Join(",", list.GetRange(1, 2))}");

int[] array = [1, 2, 3];
Console.WriteLine($"array    {string.Join(",", array)}, length {array.Length}");
Console.WriteLine($"2D       {new int[2, 3].GetLength(1)}");
```

```output
items    0,3,2,4
count    4
contains True
index of 2
sorted   0,2,3,4
reversed 4,2,3,0
slice    3,2
array    1,2,3, length 3
2D       3
```

`Count` for a list, `Length` for an array. `OrderBy` returns a new sequence; `list.Sort()`
sorts in place.

## Dictionaries and sets

```csharp Program.cs
var ages = new Dictionary<string, int>
{
    ["Ada"] = 36,
    ["Grace"] = 45,
};

ages["Alan"] = 41;

Console.WriteLine($"count      {ages.Count}");
Console.WriteLine($"has Ada    {ages.ContainsKey("Ada")}");
Console.WriteLine($"try get    {ages.TryGetValue("Grace", out var found)} -> {found}");
Console.WriteLine($"or default {ages.GetValueOrDefault("Nobody", -1)}");
Console.WriteLine($"sorted     {string.Join(", ", ages.OrderBy(kv => kv.Key).Select(kv => $"{kv.Key}={kv.Value}"))}");

var set = new HashSet<int> { 1, 2, 3 };

Console.WriteLine($"added again {set.Add(2)}");
Console.WriteLine($"set         {string.Join(",", set.OrderBy(n => n))}");
Console.WriteLine($"overlap     {string.Join(",", set.Intersect(new[] { 2, 3, 4 }).OrderBy(n => n))}");
```

```output
count      3
has Ada    True
try get    True -> 45
or default -1
sorted     Ada=36, Alan=41, Grace=45
added again False
set         1,2,3
overlap     2,3
```

Both examples sort before printing. Enumeration order is not part of the contract for
either type.

## Classes, records and structs

```csharp Program.cs
var person = new Person("Ada", 36);
var older = person with { Age = 37 };

Console.WriteLine(person);
Console.WriteLine($"equal by value: {person == new Person("Ada", 36)}");
Console.WriteLine($"copied:         {older}");

var account = new Account("Ada");
account.Deposit(50);
Console.WriteLine($"{account.Owner}: {account.Balance}");

Console.WriteLine($"struct: {new Point(1, 2)}");

record Person(string Name, int Age);

record struct Point(int X, int Y);

class Account(string owner)
{
    public string Owner => owner;
    public decimal Balance { get; private set; }

    public void Deposit(decimal amount) => Balance += amount;
}
```

```output
Person { Name = Ada, Age = 36 }
equal by value: True
copied:         Person { Name = Ada, Age = 37 }
Ada: 50
struct: Point { X = 1, Y = 2 }
```

`class Account(string owner)` is a **primary constructor**, from C# 12.

## Control flow

```csharp Program.cs
var n = 7;

if (n > 5) Console.WriteLine("if");
else if (n > 2) Console.WriteLine("else if");
else Console.WriteLine("else");

Console.WriteLine(n switch
{
    < 0 => "negative",
    0 => "zero",
    > 0 and < 10 => "single digit",
    _ => "large",
});

Console.WriteLine(n is > 5 and < 10 ? "pattern in a condition" : "no");

for (var i = 0; i < 3; i++) Console.Write($"{i} ");
Console.WriteLine();

foreach (var item in new[] { "a", "b" }) Console.Write($"{item} ");
Console.WriteLine();

var count = 0;
while (count < 2) { Console.Write($"w{count} "); count++; }
Console.WriteLine();

do { Console.Write("once "); } while (false);
Console.WriteLine();
```

```output
if
single digit
pattern in a condition
0 1 2 
a b 
w0 w1 
once 
```

## Methods

```csharp Program.cs
Console.WriteLine(Add(2, 3));
Console.WriteLine(Greet("Ada"));
Console.WriteLine(Greet("Ada", "Hi"));
Console.WriteLine(Describe(name: "Ada", age: 36));
Console.WriteLine(Sum(1, 2, 3, 4));
Console.WriteLine($"{TryHalf(10, out var half)} -> {half}");

var (quotient, remainder) = Divide(17, 5);
Console.WriteLine($"{quotient} remainder {remainder}");

static int Add(int a, int b) => a + b;

static string Greet(string name, string greeting = "Hello") => $"{greeting}, {name}";

static string Describe(string name, int age) => $"{name} is {age}";

static int Sum(params int[] numbers) => numbers.Sum();

static bool TryHalf(int value, out int result)
{
    result = value / 2;
    return value % 2 == 0;
}

static (int Quotient, int Remainder) Divide(int a, int b) => (a / b, a % b);
```

```output
5
Hello, Ada
Hi, Ada
Ada is 36
10
True -> 5
3 remainder 2
```

## LINQ

```csharp Program.cs
int[] numbers = [5, 3, 8, 1, 9, 2];

Console.WriteLine($"where    {string.Join(",", numbers.Where(n => n > 3))}");
Console.WriteLine($"select   {string.Join(",", numbers.Select(n => n * 2))}");
Console.WriteLine($"ordered  {string.Join(",", numbers.OrderBy(n => n))}");
Console.WriteLine($"desc     {string.Join(",", numbers.OrderByDescending(n => n))}");
Console.WriteLine($"take     {string.Join(",", numbers.Take(3))}");
Console.WriteLine($"skip     {string.Join(",", numbers.Skip(4))}");
Console.WriteLine($"first    {numbers.First(n => n > 4)}");
Console.WriteLine($"any/all  {numbers.Any(n => n > 8)} {numbers.All(n => n > 0)}");
Console.WriteLine($"sum/max  {numbers.Sum()} {numbers.Max()}");
Console.WriteLine($"average  {numbers.Average()}");
Console.WriteLine($"count    {numbers.Count(n => n % 2 == 0)}");
Console.WriteLine($"distinct {string.Join(",", new[] { 1, 1, 2 }.Distinct())}");
Console.WriteLine($"chunked  {string.Join(" | ", numbers.Chunk(2).Select(c => string.Join(",", c)))}");

var grouped = new[] { "apple", "avocado", "banana" }
    .GroupBy(w => w[0])
    .Select(g => $"{g.Key}:{g.Count()}");

Console.WriteLine($"grouped  {string.Join(" ", grouped)}");
```

```output
where    5,8,9
select   10,6,16,2,18,4
ordered  1,2,3,5,8,9
desc     9,8,5,3,2,1
take     5,3,8
skip     9,2
first    5
any/all  True True
sum/max  28 9
average  4.666666666666667
count    2
distinct 1,2
chunked  5,3 | 8,1 | 9,2
grouped  a:2 b:1
```

## Exceptions

```csharp Program.cs
try
{
    throw new InvalidOperationException("something went wrong");
}
catch (ArgumentException ex)
{
    Console.WriteLine($"more specific first: {ex.Message}");
}
catch (InvalidOperationException ex) when (ex.Message.Contains("wrong"))
{
    Console.WriteLine($"with a filter: {ex.Message}");
}
catch (Exception ex)
{
    Console.WriteLine($"catch-all: {ex.Message}");
}
finally
{
    Console.WriteLine("finally always runs");
}

Console.WriteLine(Guard(null));

static string Guard(string? value)
{
    try
    {
        ArgumentNullException.ThrowIfNull(value);
        return value;
    }
    catch (ArgumentNullException ex)
    {
        return $"guarded: {ex.ParamName}";
    }
}
```

```output
with a filter: something went wrong
finally always runs
guarded: value
```

`when` is an **exception filter**. It decides whether this `catch` applies at all, without
unwinding the stack first.

## async

```csharp Program.cs
Console.WriteLine(await GetAsync());

var all = await Task.WhenAll(GetAsync(), GetAsync());
Console.WriteLine($"both: {string.Join(",", all)}");

using var cts = new CancellationTokenSource();
cts.Cancel();

try
{
    await Task.Delay(1000, cts.Token);
}
catch (OperationCanceledException)
{
    Console.WriteLine("cancelled");
}

await foreach (var item in StreamAsync())
{
    Console.Write($"{item} ");
}

Console.WriteLine();

static async Task<int> GetAsync()
{
    await Task.Delay(10);
    return 42;
}

static async IAsyncEnumerable<int> StreamAsync()
{
    for (var i = 1; i <= 3; i++)
    {
        await Task.Delay(5);
        yield return i;
    }
}
```

```output
42
both: 42,42
cancelled
1 2 3 
```

## Format specifiers

```csharp Program.cs
using System.Globalization;

var culture = CultureInfo.InvariantCulture;
var value = 1234.5678m;

Console.WriteLine($"N2      {value.ToString("N2", culture)}");
Console.WriteLine($"F0      {value.ToString("F0", culture)}");
Console.WriteLine($"E2      {value.ToString("E2", culture)}");
Console.WriteLine($"P1      {0.256m.ToString("P1", culture)}");
Console.WriteLine($"X       {255.ToString("X")}");
Console.WriteLine($"D5      {42.ToString("D5")}");
Console.WriteLine($"pad     '{"ab",6}' '{"ab",-6}'");
Console.WriteLine($"date    {new DateTime(2026, 3, 7):yyyy-MM-dd}");
Console.WriteLine($"time    {new TimeSpan(1, 30, 0)}");
Console.WriteLine($"escaped {{braces}}");
```

```output
N2      1,234.57
F0      1235
E2      1.23E+003
P1      25.6 %
X       FF
D5      00042
pad     '    ab' 'ab    '
date    2026-03-07
time    01:30:00
escaped {braces}
```

Every numeric format here names a culture. Without one, the separators follow the
machine's settings — which is the bug the project lesson ends on.

## Conversions

```csharp Program.cs
using System.Globalization;

var culture = CultureInfo.InvariantCulture;

Console.WriteLine($"to string {42.ToString(culture)}");
Console.WriteLine($"parse     {int.Parse("42", culture)}");
Console.WriteLine($"try parse {int.TryParse("nope", out var n)} -> {n}");
Console.WriteLine($"to double {double.Parse("3.5", culture)}");
Console.WriteLine($"cast      {(int)3.9}");
Console.WriteLine($"round     {Math.Round(3.5)}");
Console.WriteLine($"convert   {Convert.ToInt32("42")}");
Console.WriteLine($"to char   {(char)65}");
Console.WriteLine($"to int    {(int)'A'}");
Console.WriteLine($"bool      {bool.Parse("true")}");
Console.WriteLine($"enum      {Enum.Parse<DayOfWeek>("Monday")}");
```

```output
to string 42
parse     42
try parse False -> 0
to double 3.5
cast      3
round     4
convert   42
to char   A
to int    65
bool      True
enum      Monday
```

`Math.Round(3.5)` gives **4**, and `Math.Round(2.5)` gives **2** — banker's rounding, which
rounds a halfway value to the even neighbour.

## The commands

| Command | Does |
| --- | --- |
| `dotnet new console -o name` | Create a project |
| `dotnet run` | Restore, build and run |
| `dotnet build` | Compile only |
| `dotnet test` | Run tests |
| `dotnet add package Name` | Add a dependency |
| `dotnet list package --outdated` | Show what has moved on |
| `dotnet publish -c Release` | Produce something deployable |
| `dotnet format` | Apply the formatting rules |
| `dotnet --info` | Show SDKs and runtimes |
