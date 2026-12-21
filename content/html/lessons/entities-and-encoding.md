---
title: Entities, encoding and invisible characters
description: Which characters must be escaped in HTML, what a numeric reference really produces, and why two strings that look identical can be different text.
kind: lesson
track: html
block: A · The document the browser builds
order: 4
runtime: html
version: Chrome 159
tested: yes
reviewed: 2026-12-21
answer: Only three characters must be escaped in HTML text — the ampersand, the less-than sign and, inside attribute values, the quote you delimited with. Everything else can be written directly once the document declares UTF-8, and a character reference produces exactly one specific character.
faq:
  - question: Do I need to escape every accented character?
    answer: No. With a UTF-8 document you write them directly. Named references such as &eacute; exist for the days before reliable encoding and only make the source harder to read now.
  - question: Why does my ampersand sometimes work unescaped?
    answer: Because the parser only treats it as the start of a reference when what follows could be one. That recovery is for old documents; relying on it means one day the text after it becomes a valid entity name.
  - question: Is &nbsp; just a space?
    answer: No. It is U+00A0, a different character that happens to look like a space. It does not collapse and lines do not break at it, which is the entire reason it exists.
  - question: Why do two identical-looking strings compare as different?
    answer: Almost always because one uses a single precomposed character and the other uses a letter plus a combining accent. They render the same and are different text.
---

HTML needs to escape very little. Three characters are special, and the rest
of this lesson is about what happens when you escape things that are not.

```html index.html
<p data-measure="text,codepoints">&amp; &lt; &gt;</p>
```

```output
element | property   | value
--------+------------+-------------------------
p       | text       | & < >
p       | codepoints | U+26 U+20 U+3C U+20 U+3E
```

Three references in, three characters out. Note that `&gt;` was not strictly
necessary — a bare `>` in text is fine — but escaping it costs nothing and
avoids a judgement call.

## A reference produces one specific character

```html index.html
<p data-measure="codepoints">&#8212;</p>
<p data-measure="codepoints">&#x2014;</p>
<p data-measure="codepoints">&mdash;</p>
<p data-measure="codepoints">&nbsp;</p>
```

```output
element | property   | value
--------+------------+-------
p       | codepoints | U+2014
p       | codepoints | U+2014
p       | codepoints | U+2014
p       | codepoints | U+A0
```

The first three are three spellings of the same character: decimal,
hexadecimal and named. The fourth is the one people describe wrongly — it is
not a space, it is U+00A0, which looks like a space and behaves differently.

## The parser forgives a missing semicolon, and that is the trap

```html index.html
<p data-measure="text">&copy 2026</p>
<p data-measure="text">&notit;</p>
<p data-measure="text">&ampersand;</p>
```

```output
element | property | value
--------+----------+---------
p       | text     | © 2026
p       | text     | ¬it;
p       | text     | &ersand;
```

Read the third row twice. The first line produced a copyright sign, because a
short list of legacy references is recognised without a semicolon. The second
is the famous one: `&not` is such a reference, so `&notit;` is the not-sign
followed by the literal text `it;`. And the third, which looks like a harmless
invented name, lost four characters — `&amp` is also on the legacy list, so
`&ampersand;` is an ampersand followed by `ersand;`.

That third line is worth the whole page. The author wrote something that is
not an entity, and still did not get back what they typed. All three are
recovery behaviour for documents written decades ago, and the rule that
follows is simple: **always write the semicolon, and always escape a literal
ampersand as `&amp;`.** A query string containing `&copy=1` or `&amp=1` is
the real-world version of exactly this.

## Two strings that look the same and are not

```html index.html
<p data-measure="text,codepoints">caf&#233;</p>
<p data-measure="text,codepoints">caf&#101;&#769;</p>
```

```output
element | property   | value
--------+------------+--------------------------
p       | text       | café
p       | codepoints | U+63 U+61 U+66 U+E9
p       | text       | café
p       | codepoints | U+63 U+61 U+66 U+65 U+301
```

Both render as the same word. The first is four characters, the last of them a
precomposed `é`. The second is five: a plain `e` followed by a combining acute
accent that draws on top of it. They are different text, they compare as
unequal, they have different lengths, and no amount of looking at the page
will tell them apart. Measuring the code points will.

## Why it works

An HTML document is a sequence of bytes. The encoding declaration says how to
turn those bytes into characters; character references are an escape hatch for
when you cannot, or do not want to, write a character directly.

The ampersand is special because it starts a reference, so a literal one is
ambiguous by definition. The less-than sign is special because it starts a tag.
Inside an attribute value the delimiting quote is special for the same reason.
That is the complete list — three cases, each because the character already
has a structural job.

Everything else is a matter of encoding, and with UTF-8 the question mostly
disappears: there is a byte sequence for every character in Unicode, so you
can type the character. That is why named references for accented letters are
a historical artefact rather than good practice. They were essential when a
document might be decoded as one of a dozen single-byte encodings; they are
noise now.

The combining-accent example is a different problem wearing the same clothes.
Unicode often offers two encodings of the same visual result: one precomposed
code point, or a base letter plus a combining mark. Both are correct. Nothing
in HTML will reconcile them, so if you compare, sort or deduplicate text you
normalise it first — in JavaScript, `String.prototype.normalize('NFC')` —
because "looks identical" and "is identical" are genuinely different
questions.

## Common mistakes

**Writing a bare `&` in a URL.** `?from=a&copy=b` contains `&copy`, which the
parser turns into a copyright sign even without the semicolon. Write `&amp;`.

**Using `&nbsp;` for spacing.** It is a character, not a layout tool. Several
of them in a row is a sign that the real fix is a margin or a gap.

**Escaping accented letters out of habit.** With UTF-8 declared, write them
directly: the source stays readable and the output is identical.

**Comparing user-entered text without normalising it.** Two spellings of the
same accented word are different strings until you normalise, and search that
ignores this quietly fails for a large part of the world.

## Practice

**What does a tab in the source become?** Predict what is measured before
reading it — the text here contains a tab, a newline and two leading spaces.

```html index.html
<p data-measure="dom.codepoints,codepoints">one	two
  three</p>
<pre data-measure="dom.codepoints,codepoints">one	two
  three</pre>
```

```output
element | property       | value
--------+----------------+-------------------------------------------------------------------------
p       | dom.codepoints | U+6F U+6E U+65 U+9 U+74 U+77 U+6F U+A U+20 U+20 U+74 U+68 U+72 U+65 U+65
p       | codepoints     | U+6F U+6E U+65 U+20 U+74 U+77 U+6F U+20 U+74 U+68 U+72 U+65 U+65
pre     | dom.codepoints | U+6F U+6E U+65 U+9 U+74 U+77 U+6F U+A U+20 U+20 U+74 U+68 U+72 U+65 U+65
pre     | codepoints     | U+6F U+6E U+65 U+9 U+74 U+77 U+6F U+A U+20 U+20 U+74 U+68 U+72 U+65 U+65
```

Read the two rows for each element. `dom.codepoints` is what the parser
stored, and it is **identical for both**: the tab (U+9), the newline (U+A) and
both leading spaces are in the DOM either way. `codepoints` is what the
browser rendered, and only there do they differ — the paragraph collapsed that
whole run into one U+20, while the `<pre>` kept every character.

Whitespace collapsing is therefore not a parsing rule at all. It is
`white-space: normal` in the browser's default stylesheet, and `<pre>` only
differs by carrying `white-space: pre` instead. The text never changed; the
rendering of it did.
