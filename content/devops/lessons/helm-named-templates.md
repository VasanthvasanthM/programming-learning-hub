---
title: Helm named templates and helpers — with examples
description: Stop repeating the same label block in every manifest. define, include and _helpers.tpl explained, and why include beats template everywhere.
kind: lesson
track: devops
block: F · Helm
order: 48
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A named template is a reusable block defined with define and inserted with include. Put them in templates/_helpers.tpl, which Helm does not render as a manifest because the filename starts with an underscore. Use include rather than template, because only include can be piped into nindent.
faq:
  - question: What is the difference between include and template?
    answer: Both insert a named template, but include returns the result as a value so you can pipe it, and template writes it straight out. Since almost every insertion needs nindent, include is what you want nearly always.
  - question: Why does _helpers.tpl not produce a Kubernetes object?
    answer: Because Helm skips files whose names begin with an underscore when rendering manifests. The file is still parsed, so its define blocks are available everywhere, but nothing in it is sent to the cluster.
  - question: Why do I have to pass a dot to include?
    answer: Because a named template gets no context of its own. The second argument becomes the scope inside it, so passing the current dot gives it access to .Values, .Release and .Chart. Omit it and those are all empty.
  - question: Why are chart names truncated to 63 characters?
    answer: Because Kubernetes limits many names to 63 characters, so helpers truncate and then trim a trailing hyphen, which truncation can leave behind and which is not a valid ending for a name.
  - question: Can I share helpers between charts?
    answer: Yes, with a library chart. Set type library in Chart.yaml, put only define blocks in it, and declare it as a dependency. It renders nothing itself and its helpers become available to the parent.
---

Every manifest in a chart needs the same labels, and the same name prefix. Copied
into six templates, that is six places to change and five chances to forget one.

A **named template** is a reusable block. Define it once, include it everywhere.

On this page you will learn how to:

- define a helper and insert it with `include`
- write the four helpers that nearly every chart has
- see why `include` can be piped into `nindent` and `template` cannot
- pass the right scope, and recognise the silent bug when you pass the wrong one
- keep changing labels out of an immutable selector

:::syntax
```yaml
{{- include "shop.labels" . | nindent 4 }}
```

The template name first, then the scope. `include` returns a string, so it can
be piped.
:::

## The pieces at a glance

| Piece | What it does |
| --- | --- |
| `define "name"` | Declare a named template |
| `include "name" .` | Insert it, **as a value you can pipe** |
| `template "name" .` | Insert it, written straight out |
| `templates/_helpers.tpl` | Where they live. The `_` stops it being a manifest. |
| `printf` | Build the strings helpers usually return |
| `trunc 63 \| trimSuffix "-"` | Fit the Kubernetes name limit |

## The helpers every chart has

**What they do.** Three or four small templates that produce names and labels.

```go
{{/* The chart name, overridable, capped at 63 characters. */}}
{{- define "shop.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{/* A full name: release + chart, unless the release already contains it. */}}
{{- define "shop.fullname" -}}
{{- $name := default .Chart.Name .Values.nameOverride -}}
{{- if contains $name .Release.Name -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}

{{/* The labels every object should carry. */}}
{{- define "shop.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version }}
{{ include "shop.selectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{/* The subset used in selectors, which must never change. */}}
{{- define "shop.selectorLabels" -}}
app.kubernetes.io/name: {{ include "shop.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}
```

Four conventions in there, all worth copying:

| Convention | Why it is there |
| --- | --- |
| Namespace the names — `shop.labels`, not `labels` | Named templates are global across a chart *and all its subcharts*, so an unprefixed name collides with a dependency's |
| `{{- -}}` on every line | Helpers return strings, and a stray newline in a returned string lands in the middle of your YAML |
| `selectorLabels` kept separate from `labels` | A Deployment's `selector` is immutable after creation, so it may contain only labels that never change |
| `trunc 63 \| trimSuffix "-"` | Kubernetes caps many names at 63 characters, and truncating can leave a trailing hyphen, which is not a valid ending |

:::warning
The third row is the expensive one. `labels` includes the chart version, which
changes on every release. Put that in a selector and the Deployment becomes
un-upgradeable — and the only way out is to delete and recreate it.
:::

## include and template — use include

**What they do.** Both insert a named template. Only one can be piped.

```yaml
# works: include returns a value, so nindent can act on it
metadata:
  labels:
    {{- include "shop.labels" . | nindent 4 }}

# does not work: template writes directly and returns nothing
metadata:
  labels:
    {{- template "shop.labels" . | nindent 4 }}
```

`template` is an action, not a function, so there is nothing for the pipe to
receive:

| Behaviour | `include "name" .` | `template "name" .` |
| --- | --- | --- |
| What it gives back | A string | Nothing — it writes straight out |
| Can be piped into `nindent` | Yes | No |
| Can be stored in a variable | Yes | No |
| When to reach for it | Always | Effectively never |

:::tip
Since almost every insertion of a multi-line block needs `nindent`, the
practical rule is simply: always use `include`.
:::

## The dot is the scope

**What it does.** The second argument to `include` becomes `.` inside the named
template.

```yaml
{{- include "shop.labels" . }}
```

That trailing `.` is not decoration. A named template has **no context of its
own**, so whatever you pass becomes `.` inside it — pass nothing and `.Values`,
`.Release` and `.Chart` are unreachable. `include` requires both arguments, so
omitting the dot is caught with a clear arity error, as the rendered output
below shows.

:::warning
The quieter version of this bug is passing the **wrong** scope rather than none.
`include "shop.labels" .Values` is two valid arguments, so the arity check
passes — the helper then finds no `.Chart`, renders an empty string, and
complains about nothing at all.
:::

## Why it works — a helper is a function returning a string

Here is the whole mechanism, with the three failure modes rendered by Helm.

```python
import os, subprocess, tempfile

work = tempfile.mkdtemp()

def helm(*args):
    done = subprocess.run(["helm", *args], cwd=work, capture_output=True, text=True)
    return (done.stdout + done.stderr).replace("\r\n", "\n").rstrip()

def write(path, text):
    full = os.path.join(work, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", newline="\n", encoding="utf-8") as fh:
        fh.write(text)

write("shop/Chart.yaml", """apiVersion: v2
name: shop
version: 0.1.0
appVersion: "1.0.0"
""")
write("shop/values.yaml", "nameOverride: \"\"\n")

write("shop/templates/_helpers.tpl", """{{- define "shop.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "shop.fullname" -}}
{{- $name := default .Chart.Name .Values.nameOverride -}}
{{- if contains $name .Release.Name -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}

{{- define "shop.selectorLabels" -}}
app.kubernetes.io/name: {{ include "shop.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{- define "shop.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version }}
{{ include "shop.selectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}
""")

write("shop/templates/cm.yaml", """apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ include "shop.fullname" . }}
  labels:
    {{- include "shop.labels" . | nindent 4 }}
data:
  shortName: {{ include "shop.name" . | quote }}
""")

print("--- include with the dot, rendered ---")
print(helm("template", "shop", "--show-only", "templates/cm.yaml"))

print("\n--- fullname against three release names ---")
for release in ["autumn", "shop", "shop-production"]:
    out = helm("template", release, "shop", "--show-only", "templates/cm.yaml")
    name = next(l.split(":", 1)[1].strip() for l in out.split("\n")
                if l.startswith("  name:"))
    note = "release already contains the chart name" if "shop" in release else ""
    print(f"  release {release:18} -> {name:24} {note}")

print("\n--- the dot omitted ---")
write("shop/templates/bad.yaml", """apiVersion: v1
kind: ConfigMap
metadata:
  name: no-dot
data:
  shortName: {{ include "shop.name" | quote }}
""")
out = helm("template", "shop", "--show-only", "templates/bad.yaml")
for line in out.split("\n")[:3]:
    print("  " + line.strip())

print("\n--- template piped into nindent ---")
write("shop/templates/bad2.yaml", """apiVersion: v1
kind: ConfigMap
metadata:
  name: piped-template
  labels:
    {{- template "shop.labels" . | nindent 4 }}
""")
out = helm("template", "shop", "--show-only", "templates/bad2.yaml")
for line in out.split("\n")[:3]:
    print("  " + line.strip())
```

```output
--- include with the dot, rendered ---
---
# Source: shop/templates/cm.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: release-name-shop
  labels:
    helm.sh/chart: shop-0.1.0
    app.kubernetes.io/name: shop
    app.kubernetes.io/instance: release-name
    app.kubernetes.io/version: "1.0.0"
    app.kubernetes.io/managed-by: Helm
data:
  shortName: "shop"

--- fullname against three release names ---
  release autumn             -> autumn-shop
  release shop               -> shop                     release already contains the chart name
  release shop-production    -> shop-production          release already contains the chart name

--- the dot omitted ---
  Error: shop/templates/bad.yaml:6:16
  executing "shop/templates/bad.yaml" at <include>:
  wrong number of args for include: want 2 got 1

--- template piped into nindent ---
  Error: shop/templates/bad2.yaml:6:43
  executing "shop/templates/bad2.yaml" at <4>:
  wrong type for value; expected string; got common.Values
```

Four things that output settles.

**The labels render once, correctly indented**, from one definition shared by
every manifest in the chart.

**`fullname` is release-aware.** Installing as `autumn` gives
`autumn-shop`; installing as `shop` gives just `shop` rather than the stuttering
`shop-shop`. That `contains` check is why the generated charts look the way they
do.

**Omitting the dot is an arity error**, and the message says so exactly:
`wrong number of args for include: want 2 got 1`. `include` always takes the
template name *and* a scope, so leaving the dot off is caught immediately rather
than rendering something empty. That is a kinder failure than it could have
been.

**`template` piped into `nindent` fails with a type error** —
`expected string; got common.Values`. The reason is worth understanding: in
`{{- template "shop.labels" . | nindent 4 }}` the pipe binds to the **argument**,
not to the output, so Helm tries to compute `. | nindent 4` and hands `nindent`
the whole context object instead of a string. `template` is an action, so there
is no output for a pipe to take in the first place.

## Library charts — sharing helpers between charts

**What they do.** A chart of nothing but helpers, declared as a dependency.

```yaml
# common/Chart.yaml
apiVersion: v2
name: common
type: library
version: 1.0.0
```

```yaml
# shop/Chart.yaml
dependencies:
  - name: common
    version: 1.0.0
    repository: file://../common
```

```yaml
# in any shop template
metadata:
  labels:
    {{- include "common.labels" . | nindent 4 }}
```

:::note
`type: library` is what makes a chart render nothing of its own. Declare an
ordinary `application` chart as a dependency and you get all of its manifests
too, which is not what you wanted.
:::

## Real-world scenarios

**"My labels render at the wrong indentation."**

The helper is fine; the insertion is not. `{{- include "x" . | nindent 4 }}` on
an indented line, as the templates lesson covers.

**"A helper renders empty and nothing errors."**

The dot is missing, and the helper happens not to dereference anything that
would fail. Search for `include "` without a following `.` — it is a worthwhile
grep across a chart.

**"Two charts define a helper with the same name."**

Named templates are global across the chart *and its dependencies*, so the last
definition parsed wins and the behaviour depends on load order. Prefix every
helper with the chart name.

**"`helm upgrade` says the selector is immutable."**

```text
Error: UPGRADE FAILED: cannot patch "shop" with kind Deployment:
Deployment.apps "shop" is invalid: spec.selector: Invalid value: ...
field is immutable
```

The selector includes a label that changed — almost always `helm.sh/chart`,
which carries the chart version. Selectors must use only `selectorLabels`. Fixing
it means deleting and recreating the Deployment, which is why the split exists.

**"Can a helper take arguments?"**

Only one — the scope. The idiom is to pass a constructed dict:
`{{ include "shop.container" (dict "image" .Values.api "root" $) }}`, and inside
the helper you read `.image` and `.root`. It works and it is the point at which
charts start becoming hard to read.

**"Where do I put a helper used by only one template?"**

`_helpers.tpl` by convention, but any file starting with `_` works, and for a
large chart several of them are easier to navigate than one long file.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Using `template` where you need `include` | `wrong type for value; expected string; got common.Values` — the pipe bound to the argument, not the output | Use `include`; only it returns a value |
| Forgetting the trailing dot | `wrong number of args for include: want 2 got 1` | `include "shop.labels" .` — the name *and* a scope |
| Passing the wrong scope, such as `.Values` | The helper finds no `.Chart`, renders an empty string, and says nothing | Pass `.`, or `$` from inside a `range` |
| Unprefixed helper names | A subchart defines the same name, the last one parsed wins, and the result depends on load order | Prefix every helper with the chart name |
| Putting changing labels in `selectorLabels` | `spec.selector: field is immutable` on the next version bump | Keep only `app.kubernetes.io/name` and `/instance` there, then delete and recreate the Deployment |
| Missing `{{- -}}` in a helper | Stray newlines land inside your YAML | Trim both ends of every line in the helper |
| Declaring an `application` chart as a shared-helper dependency | You get all of its manifests as well as its helpers | `type: library` in the helper chart's `Chart.yaml` |
| Helper block indented in the template *and* piped through `nindent` | Double indentation breaks the YAML | `{{- include "x" . \| nindent 4 }}` — the dash trims, `nindent` supplies the spaces |

## Practice

A chart's `selectorLabels` helper was changed to include
`helm.sh/chart: {{ .Chart.Name }}-{{ .Chart.Version }}`. Everything installs
fine. What happens on the next chart version bump, and what is the fix?

The install works because the selector is only fixed at creation time. On the
next bump the chart version changes, so the rendered selector changes, and
`helm upgrade` fails with `spec.selector: field is immutable` — Kubernetes does
not allow a Deployment's selector to be edited after it exists.

The fix is twofold. Remove the changing label from `selectorLabels`, leaving only
`app.kubernetes.io/name` and `app.kubernetes.io/instance`, which are stable for
the life of the release. Then, because the live object still carries the bad
selector, the Deployment has to be **deleted and recreated** — there is no patch
that gets you out of it, which is exactly why charts split `labels` from
`selectorLabels` in the first place.

:::keypoints
- A named template is `define`d once and inserted with `include`; `templates/_helpers.tpl` is where they live.
- Use `include`, never `template` — only `include` returns a string you can pipe into `nindent`.
- The second argument is the scope. Omit it and you get an arity error; pass the wrong one and you get silence.
- Helper names are global across a chart and its subcharts, so prefix every one with the chart name.
- Keep `selectorLabels` free of anything that changes — a Deployment's selector is immutable after creation.
- A `type: library` chart shares helpers between charts and renders no manifests of its own.
:::
