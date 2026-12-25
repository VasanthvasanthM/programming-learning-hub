---
title: Embedding is not inheritance in Go
description: Go has no inheritance. Embedding promotes a struct's fields and methods, which looks the same until you need polymorphism — and then it is not.
kind: lesson
track: go
block: F · Structs and interfaces
order: 38
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: Go has no inheritance and no base classes. Embedding a struct promotes its fields and methods to the outer type, which covers code reuse — but the embedded type never calls the outer one's methods, so there is no overriding.
faq:
  - question: What does embedding actually do?
    answer: It adds a field with no name, and promotes that field's fields and methods so you can reach them directly on the outer type. It is composition with shorter spelling.
  - question: Can I override an embedded method?
    answer: You can shadow it — declare a method of the same name on the outer type and that is what callers get. What you cannot do is make the embedded type's own code call yours.
  - question: Is there any way to get polymorphism?
    answer: Yes, with interfaces, which is Go's answer to the whole problem. A function takes an interface, and any type with the right methods can be passed in.
  - question: What happens if two embedded types have the same method?
    answer: Nothing, until you call it. An ambiguous selector is a compile error at the call site, and you resolve it by naming the embedded type explicitly.
---

Go has no `extends`, no base class and no `super`. What it has is **embedding**, and
the difference matters the moment you expect overriding to work.

## Embedding promotes fields and methods

```go main.go
package main

import "fmt"

type Animal struct {
	Name string
}

func (a Animal) Speak() string {
	return a.Name + " makes a sound"
}

type Dog struct {
	Animal
	Breed string
}

func main() {
	d := Dog{Animal: Animal{Name: "Rex"}, Breed: "corgi"}

	fmt.Println(d.Name)
	fmt.Println(d.Breed)
	fmt.Println(d.Speak())
	fmt.Println(d.Animal.Name)
}
```

```output
Rex
corgi
Rex makes a sound
Rex
```

`Animal` is written with **no field name**. That is what makes it embedded, and it is
why `d.Name` and `d.Speak()` work as though they were declared on `Dog`.

The long form `d.Animal.Name` still works, because embedding really is just a field
whose name is its type.

## Shadowing looks like overriding

```go main.go
package main

import "fmt"

type Animal struct {
	Name string
}

func (a Animal) Speak() string {
	return a.Name + " makes a sound"
}

func (a Animal) Describe() string {
	return "I am " + a.Name + " and " + a.Speak()
}

type Dog struct {
	Animal
}

func (d Dog) Speak() string {
	return d.Name + " barks"
}

func main() {
	d := Dog{Animal{Name: "Rex"}}

	fmt.Println(d.Speak())
	fmt.Println(d.Animal.Speak())
	fmt.Println(d.Describe())
}
```

```output
Rex barks
Rex makes a sound
I am Rex and Rex makes a sound
```

Read the last line twice. `Describe` is `Animal`'s method, and it calls `a.Speak()` —
and it got **`Animal`'s** `Speak`, not `Dog`'s.

In a language with inheritance, `d.Describe()` would print "Rex barks". In Go it
cannot, because `Animal` has no idea `Dog` exists. There is no virtual dispatch and no
`super`.

:::warning
Declaring a method of the same name on the outer type **shadows** it for direct
calls, but the embedded type's own methods still call their own version. This is the
single biggest misunderstanding about embedding.
:::

## Interfaces are the actual answer

```go main.go
package main

import "fmt"

type Speaker interface {
	Speak() string
}

type Dog struct{ Name string }
type Cat struct{ Name string }

func (d Dog) Speak() string { return d.Name + " barks" }
func (c Cat) Speak() string { return c.Name + " meows" }

func describe(s Speaker) string {
	return "it says: " + s.Speak()
}

func main() {
	fmt.Println(describe(Dog{Name: "Rex"}))
	fmt.Println(describe(Cat{Name: "Mia"}))

	speakers := []Speaker{Dog{Name: "Rex"}, Cat{Name: "Mia"}}
	for _, s := range speakers {
		fmt.Println(s.Speak())
	}
}
```

```output
it says: Rex barks
it says: Mia meows
Rex barks
Mia meows
```

`describe` works on anything with a `Speak() string` method. No shared base type, no
declaration that `Dog` implements `Speaker` — it just has the method.

That is the polymorphism inheritance was wanted for, and it arrives without a
hierarchy.

## Two embedded types with the same method

```go main.go
package main

type A struct{}
type B struct{}

func (A) Hello() string { return "a" }
func (B) Hello() string { return "b" }

type C struct {
	A
	B
}

func main() {
	c := C{}
	_ = c.Hello()
}
```

```output
# command-line-arguments
./main.go:16:8: ambiguous selector c.Hello
```

Embedding both is legal. **Calling** the ambiguous method is the error, and you fix it
by naming which one you meant: `c.A.Hello()`.

## Why it works

Embedding is a compiler convenience over a plain field.

```
type Dog struct {
    Animal        // a field whose name is "Animal"
    Breed string
}
```

`d.Name` is rewritten to `d.Animal.Name`, and `d.Speak()` to `d.Animal.Speak()`. That
rewriting is the entire feature.

Everything follows from it:

- **Promotion is shorthand**, so the long form always works too.
- **Shadowing is just name resolution** — the outer type's own method is found first.
- **There is no dispatch**, because `Animal.Describe` was compiled against
  `Animal.Speak` and there is nothing to redirect.

Compare the two models honestly:

| | Inheritance | Go embedding |
|---|---|---|
| Reuse fields and methods | yes | yes |
| Call the child's override from the parent | yes | **no** |
| `super` | yes | no — name the embedded field |
| Substitute a child for a parent | yes | only via an interface |
| Multiple parents | usually not | yes, with ambiguity errors |

So Go splits what inheritance bundles together: **embedding for reuse, interfaces for
substitution.** Most of the trouble people have with Go's object model comes from
expecting the first to do the second.

A last practical note: embedding an interface in a struct is also legal and quite
common. `struct{ io.Reader }` gives you a type that satisfies `io.Reader` by
delegating, which is how test doubles that implement one method of a large interface
are written.

:::keypoints
- Embedding is a field with no name; promotion is shorthand for reaching through it.
- An embedded type's methods never call the outer type's — there is no overriding.
- A same-named method on the outer type shadows for direct calls only.
- Use interfaces for polymorphism; embedding is only for reuse.
- Ambiguous promoted methods fail at the call site, not the declaration.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting the embedded type to call your override | It calls its own | Pass an interface instead |
| Looking for `super` | There is none | `d.Animal.Speak()` |
| Passing `Dog` where `Animal` is wanted | Different types | Accept an interface |
| Embedding two types with a shared method name | `ambiguous selector` at the call | Name the embedded field |
| Giving the embedded field a name | No promotion; it is ordinary composition | Leave the name off |

## Practice

```go main.go
package main

import "fmt"

type Base struct{}

func (Base) Name() string  { return "base" }
func (b Base) Greet() string { return "hello from " + b.Name() }

type Derived struct{ Base }

func (Derived) Name() string { return "derived" }

func main() {
	fmt.Println(Derived{}.Name())
	fmt.Println(Derived{}.Greet())
}
```

<details><summary>What does Greet print?</summary>

`derived` then `hello from base`.

`Name()` called directly on `Derived` finds the shadowing method. `Greet` is
`Base`'s method, compiled against `Base.Name`, and nothing can redirect it — so it
prints `base`.

In Java or Python the second line would say "derived". This is the difference between
embedding and inheritance in one example.

</details>

```go main.go
package main

import "fmt"

type Logger struct{ Prefix string }

func (l Logger) Log(m string) string { return l.Prefix + m }

type Service struct {
	Logger
	Name string
}

func main() {
	s := Service{Logger: Logger{Prefix: "[svc] "}, Name: "api"}
	fmt.Println(s.Log("started"))
}
```

<details><summary>Why can Service call Log?</summary>

It prints `[svc] started`. `Logger` is embedded, so its `Log` method is promoted and
`s.Log(...)` is rewritten to `s.Logger.Log(...)`.

This is embedding used well: `Service` gains logging without any hierarchy, and
`Logger` neither knows nor cares what embedded it.

</details>
