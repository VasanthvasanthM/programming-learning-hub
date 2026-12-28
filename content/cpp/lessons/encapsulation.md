---
title: C++ encapsulation and access control
description: What private actually protects, why a getter and setter pair is not encapsulation, and the one keyword that lets an outsider reach inside on purpose.
kind: lesson
track: cpp
block: F · Objects
order: 39
runtime: cpp
version: GCC 16
tested: yes
reviewed: 2026-12-28
answer: Make fields private and expose the operations that keep them consistent. Access control protects an invariant — a rule that is always true of a valid object — and a getter and setter for every field protects nothing at all.
faq:
  - question: What is an invariant?
    answer: A rule that is true of every valid object of the type, such as "balance is never negative" or "size is never larger than capacity". Private data exists to keep one.
  - question: Is a getter and setter for every field good practice?
    answer: No. It is a public field with extra typing. If every field can be read and written freely, use a struct and be honest about it.
  - question: What is protected for?
    answer: Members a derived class may use but outsiders may not. It is a weaker boundary than private and is often a sign the base class is doing too much.
  - question: Does private stop someone reading the memory?
    answer: No. Access control is a compile-time rule, not a security measure. A cast or a pointer can reach anything; the point is to catch mistakes, not attackers.
  - question: When should I use friend?
    answer: Rarely, and for a function that is conceptually part of the class — an operator<< or an equality operator that needs the private fields.
---

Make fields private, and expose the operations that keep them valid.

```cpp main.cpp
#include <iostream>
#include <stdexcept>

class Account {
public:
    explicit Account(int opening) {
        if (opening < 0) {
            throw std::invalid_argument{"opening balance cannot be negative"};
        }
        balance_ = opening;
    }

    void deposit(int amount) {
        if (amount <= 0) {
            throw std::invalid_argument{"deposit must be positive"};
        }
        balance_ += amount;
    }

    bool withdraw(int amount) {
        if (amount <= 0 || amount > balance_) {
            return false;
        }
        balance_ -= amount;
        return true;
    }

    int balance() const { return balance_; }

private:
    int balance_ = 0;
};

int main() {
    Account account{100};

    account.deposit(50);
    std::cout << account.balance() << '\n';

    std::cout << account.withdraw(30) << ' ' << account.balance() << '\n';
    std::cout << account.withdraw(1000) << ' ' << account.balance() << '\n';

    try {
        account.deposit(-5);
    } catch (const std::exception& e) {
        std::cout << e.what() << '\n';
    }
}
```

```output
150
1 120
0 120
deposit must be positive
```

There is no way to make the balance negative. Every path that changes it checks
first, and `balance_` is private so there is no other path.

That rule — the balance is never negative — is the **invariant**, and it is the
whole reason the field is private. Access control exists to protect a rule, not
to hide data for its own sake.

## A getter and setter pair protects nothing

```cpp main.cpp
#include <iostream>

class PretendEncapsulated {
public:
    int getValue() const { return value_; }
    void setValue(int value) { value_ = value; }

private:
    int value_ = 0;
};

struct Honest {
    int value = 0;
};

int main() {
    PretendEncapsulated a;
    a.setValue(-999);
    std::cout << a.getValue() << '\n';

    Honest b;
    b.value = -999;
    std::cout << b.value << '\n';

    std::cout << sizeof(a) << ' ' << sizeof(b) << '\n';
}
```

```output
-999
-999
4 4
```

Identical behaviour, identical size, and one of them took six extra lines.

A setter that accepts anything is a public field with a longer name. If every
field of your class can be read and written freely then the class has no
invariant, and a `struct` with public fields says so clearly.

Write an accessor when there is something to say: a check, a computed value, a
name that is better than the field's.

| Keep private when | Make it public when |
| --- | --- |
| a rule must hold between fields | the fields are independent values |
| the representation may change | the type is a plain record |
| changing it must do something else | nothing else needs to happen |

## public, protected, private

```cpp main.cpp
#include <iostream>

class Base {
public:
    int publicValue = 1;

protected:
    int protectedValue = 2;

private:
    int privateValue = 3;

public:
    int sum() const { return publicValue + protectedValue + privateValue; }
};

class Derived : public Base {
public:
    int visibleToMe() const {
        return publicValue + protectedValue;
    }
};

int main() {
    Derived derived;

    std::cout << derived.publicValue << '\n';
    std::cout << derived.visibleToMe() << '\n';
    std::cout << derived.sum() << '\n';
    std::cout << "derived.protectedValue is not accessible from main\n";
}
```

```output
1
3
6
derived.protectedValue is not accessible from main
```

Three levels, and the middle one is the awkward member of the family.

| Specifier | The class | A derived class | Everyone else |
| --- | --- | --- | --- |
| `public` | yes | yes | yes |
| `protected` | yes | yes | no |
| `private` | yes | no | no |

`protected` data is shared mutable state across every class that will ever derive
from yours, which is a wider contract than it looks. Prefer `private` fields with
`protected` functions when a derived class genuinely needs access.

## friend

```cpp main.cpp
#include <iostream>

class Temperature {
public:
    explicit Temperature(double celsius) : celsius_{celsius} {}

    friend std::ostream& operator<<(std::ostream& out, const Temperature& t) {
        return out << t.celsius_ << "C";
    }

    friend bool operator==(const Temperature& a, const Temperature& b) {
        return a.celsius_ == b.celsius_;
    }

private:
    double celsius_;
};

int main() {
    Temperature warm{21.5};
    Temperature same{21.5};
    Temperature cold{4};

    std::cout << warm << '\n';
    std::cout << (warm == same) << ' ' << (warm == cold) << '\n';
}
```

```output
21.5C
1 0
```

`friend` grants one named function access to the private members.

It is needed here because `operator<<` cannot be a member function — its
left-hand operand is the stream, not your class — and it wants to read
`celsius_`.

That is the legitimate use: a function that is conceptually part of the class but
cannot be written inside it. A `friend` that lets an unrelated class rummage
around is a design problem wearing a keyword.
## Hiding the representation

```cpp main.cpp
#include <iostream>
#include <string>
#include <vector>

class Playlist {
public:
    void add(const std::string& track) {
        tracks_.push_back(track);
    }

    std::size_t size() const { return tracks_.size(); }

    const std::string& at(std::size_t index) const { return tracks_.at(index); }

    bool contains(const std::string& track) const {
        for (const auto& existing : tracks_) {
            if (existing == track) {
                return true;
            }
        }
        return false;
    }

private:
    std::vector<std::string> tracks_;
};

int main() {
    Playlist playlist;
    playlist.add("one");
    playlist.add("two");

    std::cout << playlist.size() << '\n';
    std::cout << playlist.at(0) << '\n';
    std::cout << playlist.contains("two") << ' ' << playlist.contains("nine") << '\n';
}
```

```output
2
one
1 0
```

Nothing outside `Playlist` knows there is a `std::vector` inside it.

That is the second reason for private data: the representation can change. Swap
the vector for a `std::deque` or add an index for `contains`, and every caller
keeps working because none of them ever touched `tracks_`.

A public `std::vector<std::string> tracks;` would have frozen that choice
permanently.

:::warning
Returning `std::vector<std::string>& tracks()` would undo all of it — the caller
can then clear it, reorder it, or hold a reference across a `push_back`. If you
must expose the collection, return it by `const&`, or return `begin()` and
`end()`.
:::

## Why it works

Access control is enforced entirely by the **compiler**, at the point where a
name is used. It changes nothing about the object's layout, costs nothing at run
time, and provides no protection against anything but a mistake.

```cpp main.cpp
#include <iostream>

class Hidden {
public:
    explicit Hidden(int value) : value_{value} {}
private:
    int value_;
};

int main() {
    Hidden hidden{42};

    int copied = *reinterpret_cast<const int*>(&hidden);

    std::cout << sizeof(Hidden) << '\n';
    std::cout << copied << '\n';
    std::cout << "the private field is right there in memory\n";
}
```

```output
4
42
the private field is right there in memory
```

The private field is the object's only content, at its first byte, and a cast
reads it.

So `private` is a statement about **who may use a name**, not about who can reach
the bytes. It exists to stop a colleague — or you in six months — writing code
that the class cannot keep correct. It is not a security boundary, and anybody
who tells you otherwise is thinking of a different language.

| | Checked | Costs |
| --- | --- | --- |
| `private` | at compile time | nothing |
| `const` | at compile time | nothing |
| `at()` bounds | at run time | a comparison |
| a cast past either | not at all | your afternoon |

## Common mistakes

**A getter and setter for every field.** That is a public field with ceremony.

**`protected` data.** Every future derived class becomes a co-owner of it.

**Returning a non-`const` reference to a private container.** It gives away
everything.

**No invariant, but everything private.** A `struct` is clearer.

**`friend` to avoid designing an interface.** Only for operators that cannot be
members.

**Thinking `private` protects secrets.** It protects correctness.

## Practice

```cpp main.cpp
#include <iostream>
#include <vector>

class Stack {
public:
    void push(int value) { values_.push_back(value); }

    bool pop(int& out) {
        if (values_.empty()) {
            return false;
        }
        out = values_.back();
        values_.pop_back();
        return true;
    }

    bool empty() const { return values_.empty(); }
    std::size_t size() const { return values_.size(); }

private:
    std::vector<int> values_;
};

int main() {
    Stack stack;
    stack.push(1);
    stack.push(2);

    int value = 0;
    std::cout << stack.pop(value) << ' ' << value << '\n';
    std::cout << stack.pop(value) << ' ' << value << '\n';
    std::cout << stack.pop(value) << ' ' << value << '\n';
    std::cout << stack.empty() << ' ' << stack.size() << '\n';
}
```

<details><summary>pop returns a bool and writes through a reference. Why not return the value?</summary>

```output
1 2
1 1
0 1
1 0
```

Look at the third line. The pop failed, returned 0, and `value` kept the 1 from
the previous call.

That is the cost of this signature: the caller must check the `bool` or read a
stale value. It is still better than the alternatives — returning `int` would
have to invent a value for "empty", and throwing turns an ordinary condition into
an exception.

`std::optional<int> pop()` is the modern answer, and it makes the empty case
impossible to ignore. The standard library's own `std::stack` separates `top()`
and `pop()` instead, for reasons of exception safety that predate `optional`.

</details>

```cpp main.cpp
#include <iostream>
#include <vector>

class Readings {
public:
    void add(int value) { values_.push_back(value); }

    const std::vector<int>& values() const { return values_; }

private:
    std::vector<int> values_;
};

int main() {
    Readings readings;
    readings.add(1);
    readings.add(2);

    const std::vector<int>& view = readings.values();
    std::cout << view.size() << ' ' << view[0] << '\n';

    readings.add(3);
    std::cout << view.size() << '\n';
    std::cout << "view.push_back(4) would not compile\n";
}
```

<details><summary>A const reference to the private vector, handed out.</summary>

```output
2 1
3
view.push_back(4) would not compile
```

The `const&` is read-only, so no caller can modify the collection — that much is
safe.

The second line is the part to notice: `view` reported 3 after the class added an
element. It is a live reference, not a snapshot, which is usually what you want
and occasionally a surprise.

The real hazard is the one not shown: a `push_back` that reallocates invalidates
every reference **into** the vector. `view` itself stays valid because it refers
to the vector, not to its elements, but `&view[0]` would dangle. Hand out a
`const&` if you must, and never hold a reference to an element across a change.

</details>

:::keypoints
- Private data exists to protect an invariant, not to hide information.
- A getter and setter for every field is a public field with extra typing.
- `protected` data makes every derived class a co-owner; prefer `private`.
- `friend` is for operators that cannot be member functions.
- Access control is a compile-time check, not a security boundary.
:::
