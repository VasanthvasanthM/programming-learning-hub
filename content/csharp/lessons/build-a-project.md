---
title: Build a small C# project end to end
description: One complete program that parses messy input, reports what it rejected and prints a formatted summary, then how to split it into files for a real project.
kind: lesson
track: csharp
block: G · Real code
order: 45
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: A working program that parses records, skips bad rows with a reason, groups and totals them with LINQ, and formats the result with a pinned culture. Then the same code split into a Program, a parser and a report.
faq:
  - question: Why pin the culture when parsing?
    answer: Because parsing is machine data, not user input. The same string can parse to a different number under a different culture and report success, which is a silent corruption rather than an error.
  - question: Why collect the skipped rows instead of throwing?
    answer: Because one bad row in a thousand should not lose the other 999. Returning both the results and the reasons lets the caller decide, and makes the failures visible rather than silent.
  - question: How many files should a small project have?
    answer: As many as there are responsibilities, which here is three. The rule worth following is that Program.cs should read like a summary of what the program does.
  - question: What should I learn after this?
    answer: Testing, with dotnet new xunit. It is the thing that changes how you write code rather than just what you know, and everything in this track is easier to verify than to remember.
---

One program, start to finish. It reads expense records, rejects the malformed ones with a
reason, and prints a summary table.

Everything in it has appeared earlier in the track: records, LINQ, `TryParse`, tuples,
collections and string formatting.

## The whole program

```csharp Program.cs
using System.Globalization;

const string data = """
    2026-01-03,groceries,42.50
    2026-01-05,transport,12.00
    2026-01-07,groceries,18.25
    2026-01-11,rent,950.00
    2026-01-12,transport,3.40
    2026-01-15,groceries,,
    not-a-date,transport,10.00
    """;

var (expenses, skipped) = Parse(data);

Console.WriteLine($"{expenses.Count} rows parsed, {skipped.Count} skipped");

foreach (var reason in skipped)
{
    Console.WriteLine($"  skipped: {reason}");
}

Console.WriteLine();
Console.WriteLine($"{"Category",-12}{"Total",10}{"Share",8}");
Console.WriteLine(new string('-', 30));

var total = expenses.Sum(e => e.Amount);

var byCategory = expenses
    .GroupBy(e => e.Category)
    .Select(g => new { Category = g.Key, Total = g.Sum(e => e.Amount) })
    .OrderByDescending(row => row.Total);

foreach (var row in byCategory)
{
    var share = row.Total / total;
    Console.WriteLine(
        $"{row.Category,-12}{row.Total.ToString("N2", CultureInfo.InvariantCulture),10}{share.ToString("P1", CultureInfo.InvariantCulture),8}");
}

Console.WriteLine(new string('-', 30));
Console.WriteLine($"{"Total",-12}{total.ToString("N2", CultureInfo.InvariantCulture),10}");

static (List<Expense>, List<string>) Parse(string input)
{
    var parsed = new List<Expense>();
    var skipped = new List<string>();

    foreach (var line in input.Split('\n'))
    {
        var trimmed = line.Trim();
        if (trimmed.Length == 0) continue;

        var parts = trimmed.Split(',');

        if (parts.Length != 3)
        {
            skipped.Add($"expected 3 fields, found {parts.Length} in \"{trimmed}\"");
            continue;
        }

        if (!DateOnly.TryParse(parts[0], CultureInfo.InvariantCulture, out var date))
        {
            skipped.Add($"bad date \"{parts[0]}\"");
            continue;
        }

        if (!decimal.TryParse(parts[2], NumberStyles.Number, CultureInfo.InvariantCulture, out var amount))
        {
            skipped.Add($"bad amount \"{parts[2]}\"");
            continue;
        }

        parsed.Add(new Expense(date, parts[1], amount));
    }

    return (parsed, skipped);
}

record Expense(DateOnly Date, string Category, decimal Amount);
```

```output
5 rows parsed, 2 skipped
  skipped: expected 3 fields, found 4 in "2026-01-15,groceries,,"
  skipped: bad date "not-a-date"

Category         Total   Share
------------------------------
rent            950.00  92.6 %
groceries        60.75   5.9 %
transport        15.40   1.5 %
------------------------------
Total         1,026.15
```

Seven rows in, five accepted, two rejected — each with a reason naming the row.

## Walking through it

**The data is a raw string literal.** The `"""` form keeps the text readable and strips
the common indentation, so the content starts at column one despite being indented in the
source.

**Parsing returns both outcomes.** `Parse` hands back a tuple of what worked and what did
not, so a bad row costs you that row and nothing else. Throwing on the first bad line
would have lost four good ones.

**`TryParse`, not `Parse`.** Each field is validated with the `Try` form, which returns
`false` rather than throwing. The malformed rows are expected input here, not exceptions.

**`decimal` for money.** Never `double` — lesson 5's point, and the reason the totals add
up exactly.

**The table is aligned with format specifiers.** `{value,-12}` left-aligns in 12
columns and `{value,10}` right-aligns in 10. No padding code.

**Every conversion names a culture.** That is the next section, and it is the part most
worth taking away.

## The bug this guards against

```csharp Program.cs
using System.Globalization;

decimal amount = 1026.15m;

Console.WriteLine($"invariant : {amount.ToString("N2", CultureInfo.InvariantCulture)}");
Console.WriteLine($"de-DE     : {amount.ToString("N2", new CultureInfo("de-DE"))}");
Console.WriteLine($"en-IN     : {amount.ToString("N2", new CultureInfo("en-IN"))}");

const string field = "1026.15";

Console.WriteLine($"parse invariant: {decimal.TryParse(field, NumberStyles.Number, CultureInfo.InvariantCulture, out var ok)} -> {ok}");
Console.WriteLine($"parse de-DE   : {decimal.TryParse(field, NumberStyles.Number, new CultureInfo("de-DE"), out var bad)} -> {bad}");
```

```output
invariant : 1,026.15
de-DE     : 1.026,15
en-IN     : 1,026.15
parse invariant: True -> 1026.15
parse de-DE   : True -> 102615
```

Read the last two lines carefully. The string `"1026.15"` parsed under German conventions
gives **102615** — ten thousand times too large — and `TryParse` returned **`True`**.

Nothing failed. In German a full stop is a thousands separator, so `1026.15` is a
perfectly valid way of writing 102,615, and the parser believed you.

:::warning
This is the strongest argument for pinning the culture on anything that is not shown to a
human. A `CultureInfo` mismatch does not usually throw — it silently returns a different
answer, and the program carries on with a wrong number.

Pin `InvariantCulture` for data. Use the user's culture only for display.
:::

## Splitting it up

The program above is one file because it is small enough to read in one go. A real
project separates the parts that change for different reasons:

```text
expenses/
├── expenses.csproj
├── Program.cs          what the program does
├── Expense.cs          the data
└── ExpenseReport.cs    the formatting
```

`Program.cs` then shrinks to a summary of the whole job:

```csharp
var result = ExpenseParser.Parse(data);

Console.WriteLine($"{result.Expenses.Count} rows parsed, {result.Skipped.Count} skipped");

foreach (var reason in result.Skipped)
{
    Console.WriteLine($"  skipped: {reason}");
}

Console.WriteLine();
Console.Write(ExpenseReport.Render(result.Expenses));
```

Eight lines, and you can tell what the program does from them. The parsing moves to
`ExpenseParser` with a private `TryParseLine` per row, and the table moves to
`ExpenseReport.Render`, which returns a `string` instead of writing to the console.

That last choice is the one that matters most. A `Render` that **returns** its output can
be tested with an assertion; one that calls `Console.WriteLine` can only be tested by
capturing the console. Keep the I/O at the edges and the logic in the middle.

:::tip
Adding a file is all it takes — the SDK compiles every `.cs` file under the project
folder, as lesson 42 showed. There is no file list to update.
:::

## Why it works

Three mechanisms here do something that is not obvious from reading the code.

**The raw string literal dedents itself.** The compiler takes the indentation of the
*closing* delimiter as the margin and strips that much from every line. Indent the closing
delimiter further than the content and it is a compile error, not a runtime surprise.

**`decimal` carries a scale.** It is an integer plus a decimal exponent, not a binary
fraction like `double` — so `12.00` and `12` are equal in value and distinguishable in
representation, and arithmetic keeps the larger scale. That is why the money is exact, and
why the practice answer prints `12.00`.

**`GroupBy` yields keys in encounter order** and buffers as it goes. It must read the
whole sequence before emitting the first group, since a later element might belong to it —
one of the few LINQ operators that is not lazy in the usual sense. Irrelevant for seven
rows; worth knowing for seven million.

The shape of `Parse` is the part to carry into your own code. It returns the successes
*and* the reasons for the failures, so a caller cannot quietly ignore them — they are a
value, not a side effect written to a log. An exception would have been right if a
malformed row were unexpected. Here it is expected, so it is data.

## Where to go next

**Testing.** `dotnet new xunit` gives you a test project, and the `Parse` and `Render`
methods above are designed to be easy to test — they take input and return output. This
is the single most valuable next step.

**A real input source.** Replace the embedded string with `File.ReadAllLinesAsync`, from
lessons 32 and 43. The parsing does not change, which is the benefit of having kept it
separate.

**Arguments.** `args` is available in top-level statements. Take the file path from the
command line rather than hard-coding it.

**`System.CommandLine`** once the arguments grow past one, so that `--help` and
validation come for free.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `double` for money | Totals that end in `.00000000000001` | `decimal` |
| `Parse` instead of `TryParse` | One bad row throws away the whole file | `TryParse`, and collect reasons |
| No culture on a conversion | A silently different number | `CultureInfo.InvariantCulture` |
| Logic that writes to the console | Cannot be tested without capturing output | Return a `string` |
| Everything in `Program.cs` | Nothing can be reused or tested | One file per responsibility |

## Practice

```csharp Program.cs
const string data = """
    groceries,42.50
    transport,12.00
    groceries,18.25
    """;

var totals = new Dictionary<string, decimal>();

foreach (var line in data.Split('\n'))
{
    var parts = line.Trim().Split(',');
    var category = parts[0];
    var amount = decimal.Parse(parts[1], System.Globalization.CultureInfo.InvariantCulture);

    totals[category] = totals.GetValueOrDefault(category) + amount;
}

foreach (var (category, total) in totals)
{
    Console.WriteLine($"{category,-12}{total,8}");
}
```

<details><summary>What does GetValueOrDefault save you here?</summary>

```
groceries      60.75
transport      12.00
```

It removes the "is this the first time I have seen this key" branch. A missing key returns
`0m` for a `decimal`, so the first `+ amount` starts from zero without a `ContainsKey`
check or a `TryGetValue`.

Now look at `12.00`, printed with no format specifier at all. A `decimal` stores its
**scale** along with its value: parsing `"12.00"` keeps two decimal places, and
`0m + 12.00m` keeps them too, so `ToString()` prints them back.

That is a `decimal`-only behaviour, and it is why the full program formats with `N2`
rather than trusting the input. `42.50 + 18.25` happens to give `60.75` either way, but a
column of figures where one row was written `12` and another `12.00` would otherwise print
ragged.

</details>

```csharp Program.cs
var rows = new[]
{
    new { Category = "rent", Amount = 950m },
    new { Category = "food", Amount = 60.75m },
    new { Category = "rent", Amount = 50m },
};

var grouped = rows
    .GroupBy(r => r.Category)
    .Select(g => new { Category = g.Key, Total = g.Sum(r => r.Amount), Count = g.Count() });

foreach (var g in grouped)
{
    Console.WriteLine($"{g.Category,-8}{g.Count,3}{g.Total,10}");
}
```

<details><summary>What order do the groups come out in?</summary>

```
rent      2      1000
food      1     60.75
```

**Encounter order** — the order each key was first seen, not alphabetical and not by
total. `rent` appeared first in the input, so it is first in the output.

That is a documented guarantee of LINQ-to-Objects `GroupBy`, which is why the main program
could add `OrderByDescending` and rely on getting a predictable result. The same query
against a database makes no such promise, because the server decides the order unless you
ask for one.

</details>

:::keypoints
- `TryParse` plus a collected list of reasons beats throwing on the first bad row.
- Pin `InvariantCulture` for data; a mismatch returns a wrong number rather than failing.
- `decimal` for money, always.
- Return strings from logic and keep `Console` at the edges, so it can be tested.
- Add a `.cs` file and the SDK compiles it — split by responsibility.
:::
