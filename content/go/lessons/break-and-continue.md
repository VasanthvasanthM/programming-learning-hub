---
title: break and continue in Go
description: How break leaves a loop and continue skips a pass, plus the trap where break inside a switch does not leave the loop around it.
kind: lesson
track: go
block: B · Control flow
order: 12
runtime: go
version: Go 1.27
tested: yes
reviewed: 2026-12-24
answer: break leaves the loop entirely and continue skips to the next pass. Both act on the innermost loop only — and inside a switch, break leaves the switch rather than the loop, which is the mistake to watch for.
faq:
  - question: Does break leave every loop it is inside?
    answer: No, only the innermost one. To leave an outer loop, put a label on it and write break outer. Lesson 13 covers that.
  - question: Why did my break not end the loop?
    answer: Because it was inside a switch. break belongs to the nearest switch or loop, and a switch counts. Use a labelled break to leave the loop from inside a switch.
  - question: Does continue re-run the loop's setup?
    answer: No. It skips the rest of the body and runs the step — the i++ part — then tests the condition again. The setup runs once, before the first pass.
  - question: Is continue worth using at all?
    answer: Yes, for skipping cases early. It keeps the main work at one level of indentation instead of wrapping it in an if, which is the same reason Go code returns early rather than nesting.
---

`break` ends the loop. `continue` skips the rest of this pass and starts the next.

| Statement | Leaves |
| --- | --- |
| `break` | The innermost `for` **or `switch` or `select`** |
| `continue` | The rest of this pass |
| `break Label` | The labelled loop |
| `return` | The function |

:::warning
`break` inside a `switch` inside a `for` leaves the **switch**. Go has no
fall-through, so the `break` you did not need for the switch is the one that
betrays you here. Use a labelled break.
:::

## break

```go main.go
package main

import "fmt"

func main() {
	for i := 1; i <= 10; i++ {
		if i > 3 {
			break
		}
		fmt.Println(i)
	}

	fmt.Println("after the loop")
}
```

```output
1
2
3
after the loop
```

The loop would have run to 10. `break` stops it immediately and carries on after
the closing brace.

## continue

```go main.go
package main

import "fmt"

func main() {
	for i := 1; i <= 6; i++ {
		if i%2 != 0 {
			continue
		}
		fmt.Println(i)
	}
}
```

```output
2
4
6
```

On odd numbers, `continue` skips the `Println` and goes straight to `i++`. The loop
is not stopped, only this pass.

Note that `continue` runs the **step** but not the **setup**. The `i := 1` happens
once, before the first pass.

## The trap: break inside a switch

This is the one to remember.

```go main.go
package main

import "fmt"

func main() {
	for i := range 3 {
		switch i {
		case 1:
			break
		}
		fmt.Println("loop still running:", i)
	}
}
```

```output
loop still running: 0
loop still running: 1
loop still running: 2
```

The `break` did nothing useful. It left the **switch**, not the loop, so the
`Println` ran anyway on every pass including `i == 1`.

`break` binds to the nearest enclosing `switch`, `select` or `for` — and a `switch`
counts. To leave the loop from inside a switch, label the loop:

```go main.go
package main

import "fmt"

func main() {
loop:
	for i := range 3 {
		switch i {
		case 1:
			break loop
		}
		fmt.Println("running:", i)
	}
	fmt.Println("done")
}
```

```output
running: 0
done
```

Now `i == 1` leaves the loop altogether.

## Why it works

`break` and `continue` are defined against the **innermost enclosing statement they
can apply to**, and `switch` is one of those statements for `break`.

That is not an accident. In C, `break` inside a switch is how you stop one case
falling into the next, so the behaviour is inherited. Go does not need it for that —
cases do not fall through — but the binding rule stayed, which leaves `break`
meaning two different things depending on where it sits.

This is worth knowing precisely because the symptom is silent. The code compiles,
the `break` looks deliberate, and the loop simply does not stop. Nothing in the
build or in `go vet` flags it.

`continue` does not have the problem — it only applies to loops, so a `continue`
inside a switch inside a loop continues the loop. The asymmetry is unfortunate and
it is the language as it is.

As for why `continue` is worth using: it keeps the real work unindented.

```
for _, r := range rows {
    if r.Skip { continue }
    process(r)          // at one level
}

for _, r := range rows {
    if !r.Skip {
        process(r)      // at two levels
    }
}
```

Both are correct. The first reads better once there are three conditions rather than
one, which is the same argument as returning early from a function.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `break` in a switch to leave the loop | It leaves the switch | A labelled break |
| Expecting `break` to leave every nested loop | Only the innermost | A label |
| `continue` in a bare `for` with the step in the body | The step is skipped, so it hangs | Step before the `continue` |
| `break` to leave a function | It only leaves the loop | `return` |

## Practice

```go main.go
package main

import "fmt"

func main() {
	sum := 0
	for i := 1; i <= 10; i++ {
		if i == 5 {
			break
		}
		sum += i
	}
	fmt.Println(sum)
}
```

<details><summary>What is printed?</summary>

`10`. The loop adds 1, 2, 3 and 4, then `i` reaches 5 and `break` fires before the
addition. So `1+2+3+4` is `10`, and 5 itself is never added.

</details>

```go main.go
package main

import "fmt"

func main() {
	i := 0
	for i < 5 {
		if i == 2 {
			continue
		}
		fmt.Println(i)
		i++
	}
}
```

<details><summary>What is wrong here?</summary>

It hangs. When `i` is 2 the `continue` skips the `i++` at the bottom of the body,
so `i` stays 2 and the condition is true forever.

In a three-part `for` the step would still run, so this bug only appears in the
condition-only form, where you own the increment.

</details>

:::keypoints
- `break` leaves the innermost `for`, `switch` or `select`.
- Inside a `switch` within a loop, that is the switch — use a labelled break.
- `continue` skips the rest of the pass, including a step written in the body.
- `return` is how you leave the function; `break` never does.
:::
