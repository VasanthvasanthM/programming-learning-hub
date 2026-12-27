---
title: "C# error CS0200: Property or indexer cannot be assigned to"
description: The read-only property, why init and required exist, and the record you are meant to copy with a with expression rather than change in place.
kind: error
track: csharp
slug: cs0200-property-cannot-be-assigned
runtime: csharp
version: .NET 9
tested: yes
reviewed: 2026-12-27
answer: The property has no setter. Assign it in the constructor, give it an init accessor so an object initialiser can set it, or use a with expression if it is a record.
related:
  - cs0029-cannot-implicitly-convert
  - cs0128-variable-already-defined
  - cs0103-name-does-not-exist
faq:
  - question: What is the difference between get-only and init?
    answer: A get-only property can be set only in the constructor. An init property can also be set in an object initialiser, which means a caller can build the object without a constructor parameter for every field.
  - question: Why would I make a property read-only at all?
    answer: Because an object that cannot change after construction is far easier to reason about — no caller can invalidate it behind your back, and it is safe to share across threads.
  - question: How do I change one value on a record?
    answer: You do not change it, you copy it. A with expression makes a new record with the named properties replaced, which is the whole point of a record being a value.
  - question: Does this apply to a computed property?
    answer: Yes, and there is no fix. An expression-bodied property has nothing to store, so there is nothing to assign — give it a backing field and a real setter if it needs one.
---

```csharp Program.cs
var order = new Order(1);
order.Id = 2;

Console.WriteLine(order.Id);

class Order
{
    public Order(int id) => Id = id;
    public int Id { get; }
}
```

```output
Program.cs(2,1): error CS0200: Property or indexer 'Order.Id' cannot be assigned to -- it is read only
```

`{ get; }` has no setter. The constructor may assign it; nothing else may.

## Fix 1 · init, for object initialisers

```csharp Program.cs
var order = new Order { Id = 1, Customer = "Ada" };

Console.WriteLine($"{order.Id} {order.Customer}");

class Order
{
    public int Id { get; init; }
    public string Customer { get; init; } = "";
}
```

```output
1 Ada
```

`init` permits assignment during construction — in a constructor **or** an object
initialiser — and forbids it afterwards.

That is how you get a settable-by-name object that is immutable once built, without a
constructor parameter for every property.

## Fix 2 · required, so the compiler checks

```csharp Program.cs
var order = new Order { Id = 1, Customer = "Ada" };

Console.WriteLine($"{order.Id} {order.Customer} {order.Note ?? "(none)"}");

class Order
{
    public required int Id { get; init; }
    public required string Customer { get; init; }
    public string? Note { get; init; }
}
```

```output
1 Ada (none)
```

`required` makes omitting the property a **compile error**, `CS9035`. It is the way to
have an initialiser-built object with no risk of a half-built one.

## Fix 3 · a with expression, for records

```csharp Program.cs
var original = new Order(1, "Ada", 10m);
var discounted = original with { Total = 9m };

Console.WriteLine($"original:   {original}");
Console.WriteLine($"discounted: {discounted}");
Console.WriteLine($"same object: {ReferenceEquals(original, discounted)}");

record Order(int Id, string Customer, decimal Total);
```

```output
original:   Order { Id = 1, Customer = Ada, Total = 10 }
discounted: Order { Id = 1, Customer = Ada, Total = 9 }
same object: False
```

A positional record's properties are `init` by default, so assigning one is `CS0200`.

`with` makes a **copy** with the named properties changed. The original is untouched,
which is the point — a record is a value, and you replace a value rather than editing it.

## Fix 4 · a real setter

```csharp Program.cs
var counter = new Counter();

counter.Count = 5;
counter.Increment();

Console.WriteLine($"{counter.Count}, doubled {counter.Doubled}");

class Counter
{
    public int Count { get; set; }

    public int Doubled => Count * 2;

    public void Increment() => Count++;
}
```

```output
6, doubled 12
```

If the value genuinely changes over the object's life, `{ get; set; }` is the honest
declaration.

Note `Doubled` is computed and therefore permanently unassignable — there is no storage
behind it to assign to.

## Which shape allows what

| Declaration | Constructor | Object initialiser | Later |
| --- | --- | --- | --- |
| `{ get; set; }` | yes | yes | yes |
| `{ get; init; }` | yes | yes | **no** |
| `{ get; }` | yes | **no** | **no** |
| `=> expression` | **no** | **no** | **no** |
| `required` + `init` | yes | **required** | **no** |

Reading down the "Later" column gives the design advice: pick the most restrictive row
that still works, and loosen it only when something actually needs to change.

## A private setter is a middle ground

```csharp Program.cs
var account = new Account(100);

account.Deposit(50);
Console.WriteLine(account.Balance);

class Account
{
    public Account(decimal balance) => Balance = balance;

    public decimal Balance { get; private set; }

    public void Deposit(decimal amount) => Balance += amount;
}
```

```output
150
```

`private set` lets the type change its own property while callers cannot. Assigning
`account.Balance = 0` from outside is still `CS0200`.

That is usually the right shape for something that changes only through methods that can
enforce the rules.
