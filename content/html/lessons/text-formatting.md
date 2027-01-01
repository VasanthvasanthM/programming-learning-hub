---
title: Bold, italic and the elements that mean something
description: strong and b look identical, and so do em and i. What the browser actually draws, what each element means underneath, and which one to reach for.
kind: lesson
track: html
block: A · Write your first page
order: 50
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: strong and b both come out bold, and em and i both come out italic, so the choice is never about appearance. strong marks importance and em marks emphasis, and both reach a screen reader; b and i only change the letters. Use mark, del, ins, code, sub and sup for the jobs their names describe.
faq:
  - question: If b and strong look the same, does the choice matter?
    answer: Not to the eye. strong says this text is important and that meaning travels to a screen reader and a search engine, while b only thickens the letters. Reach for strong unless you truly mean nothing more than bold.
  - question: Is i still allowed?
    answer: Yes, with a narrower meaning than it once had. It marks a span set apart from ordinary prose — a ship's name, a phrase in another language, a technical term. When you mean emphasis, use em.
  - question: What is the difference between del and s?
    answer: del marks text removed from the document and pairs with ins for text added. s marks something no longer accurate or relevant, such as a price that no longer applies.
  - question: Should I use code for any fixed-width text?
    answer: Only for code. kbd is what the reader should type, samp is what a program printed, and var is a variable name. Each one names what the text actually is.
---

Two pairs of elements. Both pairs look the same.

```html index.html
<p>
  <strong data-measure="font-weight,font-style">strong</strong>
  <b data-measure="font-weight,font-style">b</b>
  <em data-measure="font-weight,font-style">em</em>
  <i data-measure="font-weight,font-style">i</i>
</p>
```

```output
element | property    | value
--------+-------------+-------
strong  | font-weight | 700
strong  | font-style  | normal
b       | font-weight | 700
b       | font-style  | normal
em      | font-weight | 400
em      | font-style  | italic
i       | font-weight | 400
i       | font-style  | italic
```

`strong` and `b` are both weight 700. `em` and `i` are both italic. Nothing
on screen separates them.

The difference is meaning. `strong` says *this matters*; `em` says *stress
this word*. Both travel to a screen reader, which can change its voice.
`b` and `i` say only "draw it differently".

## Highlighting, removing, shrinking

```html index.html
<p>
  <mark data-measure="background-color,color">mark</mark>
  <small data-measure="font-size">small</small>
  <del data-measure="text-decoration-line">del</del>
  <ins data-measure="text-decoration-line">ins</ins>
</p>
```

```output
element | property             | value
--------+----------------------+-----------------
mark    | background-color     | rgb(255, 255, 0)
mark    | color                | rgb(0, 0, 0)
small   | font-size            | 13.3333px
del     | text-decoration-line | line-through
ins     | text-decoration-line | underline
```

These four carry their meaning in their appearance, and the browser supplies
it: a yellow highlight, smaller text, a line through, a line under.

## Code, keys and program output

```html index.html
<p>
  <code data-measure="font-family,font-size">code</code>
  <kbd data-measure="font-family,font-size">kbd</kbd>
  <samp data-measure="font-family,font-size">samp</samp>
</p>
```

```output
element | property    | value
--------+-------------+----------
code    | font-family | monospace
code    | font-size   | 16px
kbd     | font-family | monospace
kbd     | font-size   | 16px
samp    | font-family | monospace
samp    | font-size   | 16px
```

Identical again, and again the names are the point: `code` is source, `kbd`
is what the reader should type, `samp` is what a program printed back.

| Element | Means |
| --- | --- |
| `<strong>` | Important |
| `<em>` | Emphasised — stress this word |
| `<b>` | Draw it bold, and nothing more |
| `<i>` | Set apart from ordinary prose: a term, a name, another language |
| `<mark>` | Relevant to what the reader is doing right now |
| `<small>` | Side comment, small print |
| `<del>` / `<ins>` | Removed from, and added to, the document |
| `<code>` / `<kbd>` / `<samp>` | Source code / keys to press / program output |
| `<sub>` / `<sup>` | Below and above the line |

## Why it works

The browser needs to draw something, so every one of these has a default
look. That look is the least interesting thing about it, because CSS
overrides it in one line.

What CSS cannot add is the meaning. A screen reader can announce emphasis,
a search engine can weigh an important phrase, a translation tool can skip a
`code` span. All of that reads the element name. Choosing `b` because the
text should look bold throws the information away and keeps only the paint.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `<b>` for every bold thing | The bold is visual only, so nothing downstream knows the text matters | `<strong>` when it is important, `<b>` when it is only bold |
| `<em>` to make text italic | Every emphasised word is stressed aloud by a screen reader | Use `<i>`, or CSS, when you mean the slant |
| `<strong>` around a whole paragraph | If all of it is important, none of it stands out | Mark the few words that carry the weight |
| `<code>` for filenames and menu names | They are not source code, and a translator will skip them | Plain text, or `<kbd>` for something to type |
| Using these for layout | They are inline elements carrying meaning, not boxes | See [block and inline](/html/block-and-inline/) |

## Practice

**What does the browser do to make a subscript?** Two properties change.
Predict both.

```html index.html
<p data-measure="font-size">
  H<sub data-measure="vertical-align,font-size">2</sub>O and
  E=mc<sup data-measure="vertical-align,font-size">2</sup>
</p>
```

```output
element | property       | value
--------+----------------+----------
p       | font-size      | 16px
sub     | vertical-align | sub
sub     | font-size      | 13.3333px
sup     | vertical-align | super
sup     | font-size      | 13.3333px
```

The text moves off the baseline and shrinks, from 16px to 13.3333px. Both
happen automatically, which is why a chemical formula needs no CSS.

:::keypoints
- `strong` and `b` draw the same bold; `em` and `i` draw the same italic. Choose on meaning, never on looks.
- `strong` is importance and `em` is spoken stress; both reach a screen reader, and `b` and `i` do not.
- `mark`, `small`, `del` and `ins` get their look from the browser, and each names a real situation.
- `code`, `kbd` and `samp` all render monospace but mean source, keys to press, and program output.
- `sub` and `sup` shift off the baseline and shrink to 13.3333px with no CSS from you.
:::
