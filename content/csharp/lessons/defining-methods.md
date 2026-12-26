---
title: Defining and calling methods in C#
description: Writing a method, the expression-bodied shorthand, local functions, and why the same name can exist several times with different parameters.
kind: lesson
track: csharp
block: D · Methods
order: 23
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-26
answer: Write the return type, the name, the parameters in brackets, then the body. Use an arrow for a one-expression method. Unlike Go, C# allows overloading — the same name with different parameter types is several distinct methods.
faq:
  - question: What is an expression-bodied method?
    answer: A method whose body is one expression, written with => instead of braces. int Double(int n) => n * 2; is the same as a braced version with a return.
  - question: What is a local function?
    answer: A method declared inside another method. It can see the enclosing method's variables, is invisible outside, and is the usual way to factor out a helper that nothing else needs.
  - question: Does declaration order matter?
    answer: Not for methods in a class or for local functions used from top-level statements — the compiler resolves names across the whole scope. Only local variables must be declared before use.
  - question: Why does C# allow overloading when Go does not?
    answer: Because C# resolves calls by argument types at compile time, which makes several same-named methods unambiguous. Go chose not to, on the grounds that distinct names read better.
---

A method is a return type, a name, parameters, and a body.

:::syntax
```csharp
int Add(int a, int b) { return a + b; }   // block body
int Add(int a, int b) => a + b;           // expression body
void Log(string message) { }              // returns nothing
static int Helper() => 1;                 // on a class, not an instance
```
:::

## Declaring and calling

```csharp Program.cs
Console.WriteLine(Add(2, 3));
Console.WriteLine(Describe(5));
Shout("hello");

int Add(int a, int b)
{
    return a + b;
}

string Describe(int n)
{
    if (n > 3)
    {
        return "big";
    }

    return "small";
}

void Shout(string message)
{
    Console.WriteLine(message.ToUpper() + "!");
}
```

```output
5
big
HELLO!
```

`void` means the method returns nothing. Every other return type must be returned on
every path — falling off the end is the compile error `CS0161: not all code paths
return a value`.

Note the methods are declared **after** they are used. In a file with top-level
statements, local functions go at the bottom and the compiler resolves them anyway.

## Expression-bodied methods

```csharp Program.cs
Console.WriteLine(Double(21));
Console.WriteLine(IsEven(4));
Console.WriteLine(Describe(10));

int Double(int n) => n * 2;
bool IsEven(int n) => n % 2 == 0;
string Describe(int n) => n > 5 ? "big" : "small";
```

```output
42
True
big
```

`=>` replaces the braces and the `return` when the body is a single expression. It is
the usual style for short methods, and it reads better for a one-liner than four lines
of braces.

## Overloading

C# allows the same name several times, as long as the parameters differ:

```csharp Program.cs
Console.WriteLine(Shape.Area(3));
Console.WriteLine(Shape.Area(3, 4));
Console.WriteLine(Shape.Area(3.5, 2.0));

static class Shape
{
    public static int Area(int side) => side * side;
    public static int Area(int width, int height) => width * height;
    public static double Area(double width, double height) => width * height;
}
```

```output
9
12
7
```

Three methods, one name. The compiler picks by the **number and types** of the
arguments, at compile time.

:::warning
Overloads must be **class** methods. Declaring two local functions with the same name
is `CS0128: A local variable or function named 'Area' is already defined in this
scope` — local functions are scoped like variables, and a scope holds one name once.
:::

:::warning
Go has no overloading at all — one name is one function. If you are moving between
the two, this is a real difference in how you design an API: C# code often has
`Parse(string)` and `Parse(string, IFormatProvider)`, where Go would need two names.
:::

What overloads cannot differ by is the **return type** alone. Two methods differing
only in what they return is `CS0111`, because a call like `Area(3)` would be
ambiguous.

## Local functions

```csharp Program.cs
Console.WriteLine(Process(new[] { 1, 2, 3, 4 }));

string Process(int[] numbers)
{
    int total = 0;

    foreach (var n in numbers)
    {
        if (IsWanted(n))
        {
            total += Weight(n);
        }
    }

    return $"total {total}";

    bool IsWanted(int n) => n % 2 == 0;
    int Weight(int n) => n * 10;
}
```

```output
total 60
```

`IsWanted` and `Weight` are **local functions** — declared inside `Process`, invisible
outside it, and placed after the `return` where they do not interrupt the reading.

They can also see the enclosing method's variables, which is what separates them from
a private method on the class.

## Methods on a class

```csharp Program.cs
var calc = new Calculator();

Console.WriteLine(calc.Add(2, 3));
Console.WriteLine(Calculator.Describe());

class Calculator
{
    public int Add(int a, int b) => a + b;

    public static string Describe() => "a calculator";
}
```

```output
5
a calculator
```

An **instance** method needs an object — `calc.Add(...)`. A **static** method belongs
to the type itself — `Calculator.Describe()`.

Forgetting that distinction gives `CS0120: An object reference is required for the
non-static field, method, or property`, which is one of the most common C# errors.

## Why it works

C# resolves a call by looking at every method with that name and picking the one whose
parameters best match the arguments. That happens entirely at compile time, so there is
no runtime cost and no ambiguity left by the time the program runs.

That resolution is what makes overloading possible, and it is also what makes it
subtle. When two overloads could both accept your arguments, the compiler applies a
"better conversion" rule — and `Area(3, 4)` picking the `int` version over the `double`
one is that rule choosing the conversion that loses nothing.

Local functions are a newer feature with two real advantages over a lambda:

- **They can be recursive**, naturally. A lambda cannot refer to itself without a
  declared variable first.
- **They do not allocate** unless they capture variables, because the compiler can
  often compile them as ordinary private methods.

On `void`: a method returning nothing is a statement, not an expression, so you cannot
assign its result or use it in a condition. That is the compiler stopping you from
using something that does not exist, and it is why `Shout("x") == true` does not
compile.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A path that does not return | `CS0161: not all code paths return a value` | Return on every path |
| Overloads differing only by return type | `CS0111` | Differ by parameters, or rename |
| Calling an instance method without an object | `CS0120` | Create one, or make it `static` |
| Using a `void` method's result | It has none | Return a value |
| A local function that should be a class method | Invisible to tests | Promote it |

## Practice

```csharp Program.cs
Console.WriteLine(Chooser.Pick(1));
Console.WriteLine(Chooser.Pick(1.0));
Console.WriteLine(Chooser.Pick("x"));

static class Chooser
{
    public static string Pick(int n) => "int";
    public static string Pick(double d) => "double";
    public static string Pick(object o) => "object";
}
```

<details><summary>Which overload is chosen for each call?</summary>

`int`, `double`, `object`.

Note they are **class** methods — written as local functions this would not compile at
all, for the reason given above.

`Pick(1)` matches `int` exactly. `Pick(1.0)` matches `double` exactly. `Pick("x")` has
no `string` overload, so it falls back to `object` — the only one a string can convert
to.

The compiler always prefers an exact match, then the conversion that loses least.

</details>

```csharp Program.cs
Console.WriteLine(Classify(5));

string Classify(int n)
{
    if (n > 0)
    {
        return "positive";
    }
    else if (n < 0)
    {
        return "negative";
    }
}
```

<details><summary>Why does this not compile?</summary>

`CS0161: 'Classify(int)': not all code paths return a value`.

Every branch written returns, but there is no `else` for zero — so the compiler sees a
path that reaches the closing brace with nothing returned.

Add `return "zero";` at the end. C# analyses the **shape** of the code, not whether
your conditions happen to cover everything, which is the same rule behind Go's
`missing return`.

</details>

:::keypoints
- Return type, name, parameters, body — and `=>` for a single expression.
- Every non-`void` path must return, checked by shape rather than logic.
- C# **allows overloading**; Go does not.
- Overloads cannot differ by return type alone.
- Local functions see the enclosing method's variables and can recurse.
:::
