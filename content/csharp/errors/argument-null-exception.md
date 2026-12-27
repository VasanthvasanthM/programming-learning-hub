---
title: "C# ArgumentNullException: value cannot be null"
description: Why throwing at the boundary beats a NullReferenceException deeper in, how ThrowIfNull names the parameter for you, and the sibling exceptions for bad arguments.
kind: error
track: csharp
slug: argument-null-exception
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: A method was given null for a parameter that does not accept it. It is deliberately thrown by the method, naming the parameter, rather than letting a NullReferenceException appear further in.
related:
  - null-reference-exception
  - index-out-of-range-exception
  - format-exception
faq:
  - question: How is this different from NullReferenceException?
    answer: This one is thrown on purpose and names the parameter. A NullReferenceException is the runtime noticing a null was dereferenced, with no name and usually further from the real mistake.
  - question: Should I validate every parameter?
    answer: Validate at public boundaries — anything a caller outside your code can reach. Inside your own implementation, trust yourself and let nullable reference types do the work.
  - question: What does nameof do here?
    answer: It turns the parameter name into a string at compile time, so a rename updates the message. ThrowIfNull does it for you via the caller-argument-expression attribute.
  - question: Which exception for an argument that is not null but still wrong?
    answer: ArgumentOutOfRangeException for a number outside its range, and ArgumentException for anything else invalid. All three share the ParamName property.
---

```csharp Program.cs
Register(null!);

static void Register(string name)
{
    ArgumentNullException.ThrowIfNull(name);
    Console.WriteLine(name);
}
```

```output
Unhandled exception. System.ArgumentNullException: Value cannot be null. (Parameter 'name')
   at System.ArgumentNullException.Throw(String paramName)
   at System.ArgumentNullException.ThrowIfNull(Object argument, String paramName)
   at Program.<<Main>$>g__Register|0_0(String name) in Program.cs:line 5
   at Program.<Main>$(String[] args) in Program.cs:line 1
```

The message names the parameter — `(Parameter 'name')` — and the trace shows the throw
happening at the method's **first line**, before any of its logic ran.

That is the entire value of this exception. Compare a `NullReferenceException` twenty
frames deeper with no name attached.

## ThrowIfNull writes the name for you

```csharp Program.cs
Try(() => Register(null!));
Try(() => SetAge(-5));
Try(() => Describe(""));

static void Register(string name)
{
    ArgumentNullException.ThrowIfNull(name);
}

static void SetAge(int age)
{
    ArgumentOutOfRangeException.ThrowIfNegative(age);
}

static void Describe(string text)
{
    ArgumentException.ThrowIfNullOrWhiteSpace(text);
}

static void Try(Action action)
{
    try
    {
        action();
    }
    catch (ArgumentException ex)
    {
        Console.WriteLine($"{ex.GetType().Name,-32} param: {ex.ParamName}");
    }
}
```

```output
ArgumentNullException            param: name
ArgumentOutOfRangeException      param: age
ArgumentException                param: text
```

Three guard helpers, and none of them needed the parameter name written out. They use
`[CallerArgumentExpression]` to capture it from the call site, so a rename cannot leave a
stale string behind.

All three derive from `ArgumentException`, which is why one `catch` handled them and
`ParamName` worked for each.

:::tip
`ArgumentNullException.ThrowIfNull` replaced the old
`if (x is null) throw new ArgumentNullException(nameof(x));`. One line instead of two, and
no chance of naming the wrong parameter in a method with several.
:::

## The guard helpers worth knowing

```csharp Program.cs
Report("ThrowIfNull", () => ArgumentNullException.ThrowIfNull((string?)null));
Report("ThrowIfNullOrEmpty", () => ArgumentException.ThrowIfNullOrEmpty(""));
Report("ThrowIfNegative", () => ArgumentOutOfRangeException.ThrowIfNegative(-1));
Report("ThrowIfZero", () => ArgumentOutOfRangeException.ThrowIfZero(0));
Report("ThrowIfGreaterThan", () => ArgumentOutOfRangeException.ThrowIfGreaterThan(10, 5));

static void Report(string name, Action action)
{
    try
    {
        action();
        Console.WriteLine($"{name,-20} did not throw");
    }
    catch (ArgumentException ex)
    {
        Console.WriteLine($"{name,-20} {ex.GetType().Name}");
    }
}
```

```output
ThrowIfNull          ArgumentNullException
ThrowIfNullOrEmpty   ArgumentException
ThrowIfNegative      ArgumentOutOfRangeException
ThrowIfZero          ArgumentOutOfRangeException
ThrowIfGreaterThan   ArgumentOutOfRangeException
```

Five one-line guards covering most of what a public method needs to check. There are more,
including `ThrowIfLessThan`, `ThrowIfEqual` and `ThrowIfNullOrWhiteSpace`.

## Where to validate

```csharp Program.cs
var service = new OrderService();

Console.WriteLine(service.Describe("Ada"));

try
{
    service.Describe(null!);
}
catch (ArgumentNullException ex)
{
    Console.WriteLine($"rejected at the boundary: {ex.ParamName}");
}

class OrderService
{
    public string Describe(string customer)
    {
        ArgumentNullException.ThrowIfNull(customer);
        return Format(customer);
    }

    private string Format(string customer) => $"order for {customer}";
}
```

```output
order for Ada
rejected at the boundary: customer
```

`Describe` is public and validates. `Format` is private and does not — it trusts the only
code that can call it.

Validating everywhere reads as diligence and is mostly noise. The boundary is where a
caller you do not control hands you a value.

## Which exception to throw

| Problem with the argument | Throw |
| --- | --- |
| It is `null` | `ArgumentNullException` |
| A number outside its range | `ArgumentOutOfRangeException` |
| An empty or whitespace string | `ArgumentException` |
| An invalid enum value | `ArgumentOutOfRangeException` |
| Wrong for a reason specific to the method | `ArgumentException` |
| The object is in the wrong state, not the argument | `InvalidOperationException` |

The last row is the distinction people get wrong. If the argument is fine but the object
cannot do this *right now*, that is a state problem, not an argument problem.
