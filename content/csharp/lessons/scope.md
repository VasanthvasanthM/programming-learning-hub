---
title: Scope in C#
description: Which names are visible where, why C# forbids the shadowing that catches Go programmers, and what a captured variable's lifetime really is.
kind: lesson
track: csharp
block: D · Methods
order: 26
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: A name is visible from its declaration to the end of its enclosing braces. Unlike Go, C# forbids declaring a local that hides another local in an enclosing block, which removes a whole class of silent bug.
faq:
  - question: Can I shadow a variable in C#?
    answer: Not a local with another local — that is a compile error. You can shadow a FIELD with a local, which is why constructors often write this.name = name.
  - question: Why does Go allow what C# forbids?
    answer: Go scopes by block and permits an inner declaration of the same name. It is occasionally useful and is the cause of its most expensive quiet bug — a shadowed err that leaves the outer one nil.
  - question: How long does a captured variable live?
    answer: As long as the lambda that captured it. The compiler moves it to a heap object, so it outlives the method that declared it — which is what makes closures work and what can leak memory.
  - question: Is a loop variable captured per iteration?
    answer: In foreach yes, since C# 5. In a classic for loop the variable is shared across all iterations, so a lambda capturing i sees its final value.
---

A name is visible from where it is declared to the closing brace of its block.

## Block scope

```csharp Program.cs
int atMethodLevel = 1;

if (true)
{
    int insideIf = 2;
    Console.WriteLine($"{atMethodLevel} {insideIf}");
}

for (int i = 0; i < 2; i++)
{
    Console.WriteLine($"loop sees {i} and {atMethodLevel}");
}

Console.WriteLine(atMethodLevel);
```

```output
1 2
loop sees 0 and 1
loop sees 1 and 1
1
```

`insideIf` and `i` do not exist after their closing braces. Referring to either below is
a compile error, not a null.

## C# forbids local shadowing

This is the big difference from Go:

```csharp Program.cs
int count = 1;

if (true)
{
    int count = 99;
    Console.WriteLine(count);
}

Console.WriteLine(count);
```

```output
Program.cs(5,9): error CS0136: A local or parameter named 'count' cannot be declared in this scope because that name is used in an enclosing local scope to define a local or parameter
```

The compiler refuses. `CS0136` is long-winded and is doing you a favour.

:::warning
The equivalent Go code **compiles** and silently leaves the outer variable unchanged.
That is Go's most expensive quiet bug — a shadowed `err` that leaves the outer one
`nil`, so a failure appears never to have happened. C# makes it impossible.
:::

To change the outer variable, just assign to it:

```csharp Program.cs
int count = 1;

if (true)
{
    count = 99;
    Console.WriteLine($"inside: {count}");
}

Console.WriteLine($"outside: {count}");
```

```output
inside: 99
outside: 99
```

No `int` on the second line. One keyword's absence is the whole difference, and C#
will not let you get it wrong.

## Fields can be shadowed, deliberately

```csharp Program.cs
var p = new Person("Ada");
Console.WriteLine(p.Describe());

class Person
{
    private readonly string name;

    public Person(string name)
    {
        this.name = name;
    }

    public string Describe()
    {
        var name = this.name.ToUpper();
        return $"field: {this.name}, local: {name}";
    }
}
```

```output
field: Ada, local: ADA
```

A **local** may hide a **field**, which is why `this.name = name` in a constructor is
idiomatic rather than a mistake. The rule only forbids a local hiding another local.

Many teams avoid the ambiguity entirely by naming private fields `_name`, which is the
.NET runtime's own convention.

## Captured variables outlive their method

```csharp Program.cs
var counter = MakeCounter();

Console.WriteLine($"{counter()} {counter()} {counter()}");

var other = MakeCounter();
Console.WriteLine(other());

Func<int> MakeCounter()
{
    int n = 0;
    return () => ++n;
}
```

```output
1 2 3
1
```

`n` is a local of `MakeCounter`, which has returned — and the lambda still has it. The
compiler noticed `n` escapes and moved it onto the heap.

Each call to `MakeCounter` creates a fresh `n`, which is why `other` starts again at 1.

## The loop-variable capture difference

```csharp Program.cs
var fromForeach = new List<Func<int>>();
foreach (var i in new[] { 0, 1, 2 })
{
    fromForeach.Add(() => i);
}

var fromFor = new List<Func<int>>();
for (int i = 0; i < 3; i++)
{
    fromFor.Add(() => i);
}

Console.WriteLine($"foreach: {string.Join(",", fromForeach.Select(f => f()))}");
Console.WriteLine($"for:     {string.Join(",", fromFor.Select(f => f()))}");
```

```output
foreach: 0,1,2
for:     3,3,3
```

Read both lines. `foreach` captures a **new** variable per iteration, so each lambda has
its own. A classic `for` loop has **one** `i` for the whole loop, so all three lambdas
share it — and by the time they run it is 3.

:::warning
`foreach` was changed to capture per iteration in C# 5. A `for` loop was **not**, and
still shares its variable. Go made the same change for all loops in 1.22, so Go code
translated to a C# `for` loop will behave differently.
:::

The fix in a `for` loop is a local copy:

```csharp Program.cs
var captured = new List<Func<int>>();

for (int i = 0; i < 3; i++)
{
    int copy = i;
    captured.Add(() => copy);
}

Console.WriteLine(string.Join(",", captured.Select(f => f())));
```

```output
0,1,2
```

## Why it works

Scope resolution looks outwards: the current block, then each enclosing block, then the
class, then the namespace. The first match wins.

`CS0136` exists because C#'s designers judged that a local hiding another local is
always a mistake. There is no case where you want two different variables with one name
in nested scopes — you would just use two names. Forbidding it costs nothing and removes
the bug entirely.

Field shadowing is allowed because it is genuinely useful: a constructor parameter
named after the field it sets reads better than `nameParam`.

Capture works by **lifting**. When a lambda refers to a local, the compiler moves that
local into a generated class and rewrites every use of it to go through an instance of
that class. The lambda holds a reference to the instance, so the variable lives as long
as the lambda does.

That is why a captured variable can outlive its method, and why a long-lived lambda
holding a large object keeps it alive — a real cause of memory growth in event handlers
that are never unsubscribed.

The `for`-versus-`foreach` difference follows from where the variable is declared.
`foreach`'s variable is logically declared **inside** the loop body, so there is one
per iteration. A `for` loop's initialiser runs once, so there is one for the whole loop.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Redeclaring a local in a nested block | `CS0136` | Assign, or use a different name |
| Using a loop variable after the loop | `CS0103: does not exist` | Declare it before the loop |
| Capturing a `for` loop variable in a lambda | All lambdas see the final value | Copy it inside the body |
| A lambda outliving what it captured | The captured object is never collected | Unsubscribe, or do not capture |
| Expecting Go's shadowing to work | C# rejects it | Assign to the outer variable |

## Practice

```csharp Program.cs
string name = "outer";

if (true)
{
    name = "inner";
}

Console.WriteLine(name);
```

<details><summary>What is printed, and what would Go do differently?</summary>

`inner`. The assignment changed the one `name` there is.

Writing `string name = "inner";` inside the block would be `CS0136` in C#. In **Go**,
`name := "inner"` compiles, creates a second variable, and leaves the outer one as
`"outer"` — the shadowing bug C# prevents.

</details>

```csharp Program.cs
var actions = new List<Action>();

for (int i = 0; i < 3; i++)
{
    actions.Add(() => Console.Write($"{i} "));
}

foreach (var action in actions)
{
    action();
}
Console.WriteLine();
```

<details><summary>What is printed?</summary>

`3 3 3 `.

There is one `i` for the whole `for` loop, and all three lambdas captured that same
variable. By the time they run, the loop has finished and `i` is 3.

Declaring `int copy = i;` inside the body and capturing `copy` gives `0 1 2`. A
`foreach` loop would also give `0 1 2`, because its variable is per-iteration.

</details>

:::keypoints
- A name lives from its declaration to its closing brace.
- A local **cannot** hide another local — `CS0136`, unlike Go.
- A local **can** hide a field, which is why `this.name = name` is idiomatic.
- A captured variable is moved to the heap and outlives its method.
- `foreach` captures per iteration; a classic `for` loop shares one variable.
:::
