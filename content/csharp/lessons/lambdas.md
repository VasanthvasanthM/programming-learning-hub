---
title: Lambdas and delegates in C#
description: Writing a function as a value, the Func and Action types that hold one, and what a closure captures when you give it a variable.
kind: lesson
track: csharp
block: D · Methods
order: 28
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: A lambda is a function written as a value, using the arrow syntax. Store one in a Func when it returns something and an Action when it does not. A lambda captures variables by reference, so it sees their later changes.
faq:
  - question: Func or Action?
    answer: Func when the lambda returns a value — the last type parameter is the return type. Action when it returns nothing. Predicate exists too and is just Func with a bool result.
  - question: Does a lambda copy the variables it uses?
    answer: No, it captures the variable itself. If the variable changes after the lambda is created, the lambda sees the new value — which is the whole point of a closure and a classic source of surprise.
  - question: What is a delegate, exactly?
    answer: A type that describes a method signature. Func and Action are generic delegates the framework provides, so you rarely declare your own any more.
  - question: Is a lambda the same as a local function?
    answer: Nearly. A local function can recurse naturally and often avoids an allocation; a lambda can be stored, passed and returned as a value. Use a local function for a helper, a lambda for a value.
---

A lambda is a function written where a value is expected.

:::syntax
```csharp
x => x * 2                          // one parameter, one expression
(a, b) => a + b                     // two parameters
() => Console.WriteLine("hi")        // none
x => { var y = x * 2; return y; }   // a block body
```
:::

## Func and Action

```csharp Program.cs
Func<int, int> doubler = x => x * 2;
Func<int, int, int> add = (a, b) => a + b;
Func<string> greet = () => "hello";
Action<string> announce = message => Console.WriteLine($"-> {message}");
Action nothing = () => { };

Console.WriteLine(doubler(21));
Console.WriteLine(add(2, 3));
Console.WriteLine(greet());
announce("something");
nothing();

Console.WriteLine("done");
```

```output
42
5
hello
-> something
done
```

| Type | Means |
| --- | --- |
| `Func<int>` | takes nothing, returns `int` |
| `Func<int, string>` | takes `int`, returns `string` |
| `Func<int, int, bool>` | takes two `int`, returns `bool` |
| `Action` | takes nothing, returns nothing |
| `Action<string>` | takes `string`, returns nothing |

In `Func<...>` the **last** type parameter is the return type. That ordering is the one
thing to memorise.

## Passing a function to a method

```csharp Program.cs
var numbers = new[] { 1, 2, 3, 4, 5 };

Console.WriteLine(string.Join(",", Filter(numbers, n => n % 2 == 0)));
Console.WriteLine(string.Join(",", Filter(numbers, n => n > 3)));
Console.WriteLine(string.Join(",", Transform(numbers, n => n * 10)));

List<int> Filter(int[] source, Func<int, bool> predicate)
{
    var result = new List<int>();
    foreach (var item in source)
    {
        if (predicate(item))
        {
            result.Add(item);
        }
    }
    return result;
}

List<int> Transform(int[] source, Func<int, int> change)
    => source.Select(change).ToList();
```

```output
2,4
4,5
10,20,30,40,50
```

This is what LINQ is: `Where` takes a `Func<T, bool>` and `Select` takes a
`Func<T, TResult>`. Writing `Filter` by hand once makes the rest of LINQ obvious.

Note `source.Select(change)` — a `Func` variable can be passed straight where a lambda
is expected, because they are the same type.

## Returning a function

```csharp Program.cs
var triple = Multiplier(3);
var half = Multiplier(0.5);

Console.WriteLine(triple(7));
Console.WriteLine(half(7));

Func<double, double> Multiplier(double factor) => x => x * factor;
```

```output
21
3.5
```

`Multiplier` returns a lambda that **captured** `factor`. Each call produces a function
with its own captured value, which is why `triple` and `half` behave differently.

## Capture is by reference

```csharp Program.cs
int threshold = 1;

Func<int, bool> above = n => n > threshold;

Console.WriteLine(above(2));

threshold = 10;

Console.WriteLine(above(2));
```

```output
True
False
```

Same call, two answers. The lambda captured the **variable** `threshold`, not its value
at the time — so changing it later changed what the lambda does.

:::warning
A lambda sees later changes to what it captured. To capture a value instead, copy it
into a local first, or pass it as a parameter.
:::

```csharp Program.cs
int threshold = 1;

int captured = threshold;
Func<int, bool> above = n => n > captured;

Console.WriteLine(above(2));

threshold = 10;

Console.WriteLine(above(2));
```

```output
True
True
```

## A closure that keeps state

```csharp Program.cs
var next = Counter();

Console.WriteLine($"{next()} {next()} {next()}");

var other = Counter();
Console.WriteLine(other());

Func<int> Counter()
{
    int n = 0;
    return () => ++n;
}
```

```output
1 2 3
1
```

`n` is a local of `Counter`, which has already returned — and the lambda still has it.
The compiler saw that `n` escapes and moved it to the heap.

Each call to `Counter` makes a fresh `n`, which is why `other` starts again at 1.

## Declaring your own delegate

```csharp Program.cs
Transformer shout = text => text.ToUpper() + "!";
Transformer reverse = text => new string(text.Reverse().ToArray());

Console.WriteLine(Apply("hello", shout));
Console.WriteLine(Apply("hello", reverse));

string Apply(string input, Transformer transform) => transform(input);

delegate string Transformer(string input);
```

```output
HELLO!
olleh
```

A `delegate` declaration names a signature. `Transformer` is exactly
`Func<string, string>` with a more meaningful name.

You will rarely declare one. `Func` and `Action` cover almost everything, and a named
delegate only earns its place when the name genuinely documents something — or for an
`event`, where the convention persists.

## Why it works

A lambda is compiled into a method, plus an object if it captures anything.

When a lambda captures nothing, the compiler can make it a static method and cache a
single delegate instance — so `Where(n => n > 3)` in a loop allocates nothing after the
first use.

When it captures a variable, the compiler **lifts** that variable into a generated class
and rewrites every use of it — inside the lambda and outside — to go through an instance
of that class. The lambda holds a reference to the instance.

That lifting is the entire explanation for capture-by-reference. There is only one
`threshold` after the rewrite, living in the generated object, and both the lambda and
the enclosing method read it from there. Changing it through either is changing the same
field.

It is also why a captured variable can outlive its method, and why a long-lived lambda
keeps everything it captured alive. An event handler that captures a large object and is
never unsubscribed is a textbook .NET memory leak.

Two practical notes:

- **A lambda cannot recurse** without a declared variable first, because the name does
  not exist until the assignment completes. A local function can.
- **`Predicate<T>`** is an older alias for `Func<T, bool>`. They are different types and
  do not implicitly convert, which occasionally surprises people using `List.FindAll`.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting a lambda to snapshot a value | It sees later changes | Copy to a local, or pass a parameter |
| Getting `Func`'s type order wrong | `Func<int, string>` takes `int`, returns `string` | The **last** parameter is the return |
| Capturing a `for` loop variable | All lambdas see the final value | Copy it inside the body |
| A lambda that should recurse | Cannot refer to itself | A local function |
| Capturing a large object in a long-lived handler | It is never collected | Unsubscribe, or capture less |

## Practice

```csharp Program.cs
int multiplier = 2;

Func<int, int> scale = n => n * multiplier;

Console.WriteLine(scale(10));

multiplier = 5;

Console.WriteLine(scale(10));
```

<details><summary>What is printed?</summary>

`20` then `50`.

The lambda captured the variable `multiplier`, not the value `2`, so after the
reassignment it multiplies by 5.

To freeze the value, copy it: `int factor = multiplier;` and capture `factor` instead.

</details>

```csharp Program.cs
var operations = new Dictionary<string, Func<int, int, int>>
{
    ["add"] = (a, b) => a + b,
    ["multiply"] = (a, b) => a * b,
    ["max"] = (a, b) => a > b ? a : b,
};

foreach (var name in operations.Keys.OrderBy(k => k))
{
    Console.WriteLine($"{name}: {operations[name](3, 4)}");
}
```

<details><summary>What does this print, and why is it useful?</summary>

```
add: 7
max: 4
multiply: 12
```

A dictionary of functions replaces a `switch` over operation names, and new operations
can be added at runtime rather than by editing a `switch`.

The keys are sorted explicitly, because a `Dictionary`'s enumeration order is
unspecified.

</details>

:::keypoints
- A lambda is a function as a value; `Func` returns something, `Action` does not.
- In `Func<A, B, C>` the **last** type parameter is the return type.
- Capture is by **reference** — the lambda sees later changes.
- A captured local is moved to the heap and outlives its method.
- Use a local function when the helper should recurse or stay private.
:::
