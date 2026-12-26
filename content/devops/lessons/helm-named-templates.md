---
title: Helm named templates and helpers — with examples
description: Stop repeating the same label block in every manifest. define, include and _helpers.tpl explained, and why include beats template everywhere.
kind: lesson
track: devops
block: F · Helm
order: 48
runtime: helm
version: Helm 4.1
tested: yes
reviewed: 2026-12-26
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

The template name first, then the scope. `include` returns a string, so it can be
piped.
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

## The helpers every chart has, really rendered

**What they do.** Three or four small templates that produce names and labels.
Here they are, defined once and rendered against three different release names:

```helm
mkdir -p shop/templates
cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
appVersion: "1.0.0"
YAML
printf 'nameOverride: ""\n' > shop/values.yaml
cat > shop/templates/_helpers.tpl <<'TPL'
{{- define "shop.name" -}}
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
TPL
cat > shop/templates/cm.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ include "shop.fullname" . }}
  labels:
    {{- include "shop.labels" . | nindent 4 }}
data:
  shortName: {{ include "shop.name" . | quote }}
YAML
helm template autumn shop
helm template shop shop
helm template shop-production shop
```

```output
$ mkdir -p shop/templates
$ cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
appVersion: "1.0.0"
YAML
$ printf 'nameOverride: ""\n' > shop/values.yaml
$ cat > shop/templates/_helpers.tpl <<'TPL'
{{- define "shop.name" -}}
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
TPL
$ cat > shop/templates/cm.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ include "shop.fullname" . }}
  labels:
    {{- include "shop.labels" . | nindent 4 }}
data:
  shortName: {{ include "shop.name" . | quote }}
YAML
$ helm template autumn shop
---
# Source: shop/templates/cm.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: autumn-shop
  labels:
    helm.sh/chart: shop-0.1.0
    app.kubernetes.io/name: shop
    app.kubernetes.io/instance: autumn
    app.kubernetes.io/version: "1.0.0"
    app.kubernetes.io/managed-by: Helm
data:
  shortName: "shop"
$ helm template shop shop
---
# Source: shop/templates/cm.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop
  labels:
    helm.sh/chart: shop-0.1.0
    app.kubernetes.io/name: shop
    app.kubernetes.io/instance: shop
    app.kubernetes.io/version: "1.0.0"
    app.kubernetes.io/managed-by: Helm
data:
  shortName: "shop"
$ helm template shop-production shop
---
# Source: shop/templates/cm.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-production
  labels:
    helm.sh/chart: shop-0.1.0
    app.kubernetes.io/name: shop
    app.kubernetes.io/instance: shop-production
    app.kubernetes.io/version: "1.0.0"
    app.kubernetes.io/managed-by: Helm
data:
  shortName: "shop"
```

Two things that output settles.

**The labels render once, correctly indented**, from one definition shared by
every manifest in the chart.

**`fullname` is release-aware.** Installing as `autumn` gives `autumn-shop`.
Installing as `shop` gives just `shop`, not the stuttering `shop-shop`. That is
what the `contains` check is for, and why generated charts look the way they do.

Four conventions in those helpers, all worth copying:

| Convention | Why it is there |
| --- | --- |
| Namespace the names — `shop.labels`, not `labels` | Named templates are global across a chart *and all its subcharts*, so an unprefixed name collides with a dependency's |
| `{{- -}}` on every line | Helpers return strings, and a stray newline in a returned string lands in the middle of your YAML |
| `selectorLabels` kept separate from `labels` | A Deployment's `selector` is immutable after creation, so it may contain only labels that never change |
| `trunc 63 \| trimSuffix "-"` | Kubernetes caps many names at 63 characters, and truncating can leave a trailing hyphen, which is not a valid ending |

:::warning
The third row is the expensive one. `labels` includes the chart version, which
changes on every release. Put that in a selector and the Deployment becomes
un-upgradeable. The only way out is to delete and recreate it.
:::

## The dot is the scope

**What it does.** The second argument to `include` becomes `.` inside the named
template.

That trailing `.` is not decoration. A named template has **no context of its
own**, so whatever you pass becomes `.` inside it. Pass nothing and `.Values`,
`.Release` and `.Chart` are all unreachable:

```helm
mkdir -p shop/templates
cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
appVersion: "1.0.0"
YAML
printf 'nameOverride: ""\n' > shop/values.yaml
cat > shop/templates/_helpers.tpl <<'TPL'
{{- define "shop.name" -}}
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
TPL
cat > shop/templates/no-dot.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: no-dot
data:
  shortName: {{ include "shop.name" | quote }}
YAML
helm template shop shop
```

```output
$ mkdir -p shop/templates
$ cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
appVersion: "1.0.0"
YAML
$ printf 'nameOverride: ""\n' > shop/values.yaml
$ cat > shop/templates/_helpers.tpl <<'TPL'
{{- define "shop.name" -}}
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
TPL
$ cat > shop/templates/no-dot.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: no-dot
data:
  shortName: {{ include "shop.name" | quote }}
YAML
$ helm template shop shop
Error: shop/templates/no-dot.yaml:6:16
  executing "shop/templates/no-dot.yaml" at <include>:
    wrong number of args for include: want 2 got 1

Use --debug flag to render out invalid YAML
```

`wrong number of args for include: want 2 got 1`. `include` always takes the
template name *and* a scope. Leaving the dot off is therefore caught at once,
rather than rendering something empty.

:::warning
The quieter version of this bug is passing the **wrong** scope rather than none.
`include "shop.labels" .Values` is two valid arguments, so the arity check
passes. The helper then finds no `.Chart`, renders an empty string, and complains
about nothing at all.
:::

## Why it works — a helper is a function returning a string

**`include` returns a value; `template` writes straight out.** That one difference
decides everything, and it is why `template` cannot be piped:

```helm
mkdir -p shop/templates
cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
appVersion: "1.0.0"
YAML
printf 'nameOverride: ""\n' > shop/values.yaml
cat > shop/templates/_helpers.tpl <<'TPL'
{{- define "shop.name" -}}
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
TPL
cat > shop/templates/piped.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: piped-template
  labels:
    {{- template "shop.labels" . | nindent 4 }}
YAML
helm template shop shop
```

```output
$ mkdir -p shop/templates
$ cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
appVersion: "1.0.0"
YAML
$ printf 'nameOverride: ""\n' > shop/values.yaml
$ cat > shop/templates/_helpers.tpl <<'TPL'
{{- define "shop.name" -}}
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
TPL
$ cat > shop/templates/piped.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: piped-template
  labels:
    {{- template "shop.labels" . | nindent 4 }}
YAML
$ helm template shop shop
Error: shop/templates/piped.yaml:6:43
  executing "shop/templates/piped.yaml" at <4>:
    wrong type for value; expected string; got common.Values

Use --debug flag to render out invalid YAML
```

`wrong type for value; expected string; got common.Values`. The reason is worth
understanding. In `{{- template "shop.labels" . | nindent 4 }}` the pipe binds to
the **argument**, not to the output. So Helm computes `. | nindent 4` and hands
`nindent` the whole context object instead of a string.

`template` is an action, not a function. There is no output for a pipe to take.

| Behaviour | `include "name" .` | `template "name" .` |
| --- | --- | --- |
| What it gives back | A string | Nothing — it writes straight out |
| Can be piped into `nindent` | Yes | No |
| Can be stored in a variable | Yes | No |
| When to reach for it | Always | Effectively never |

:::tip
Since almost every insertion of a multi-line block needs `nindent`, the practical
rule is simply: always use `include`.
:::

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

:::note
`type: library` is what makes a chart render nothing of its own. Declare an
ordinary `application` chart as a dependency and you get all of its manifests
too.
:::

## Real-world scenarios

**"A helper renders empty and nothing errors."**

The dot is missing, and the helper happens not to dereference anything that would
fail. Search for `include "` without a following `.` across the chart.

**"Two charts define a helper with the same name."**

Named templates are global across the chart *and its dependencies*. The last
definition parsed wins, so the behaviour depends on load order. Prefix every
helper with the chart name.

**"`helm upgrade` says the selector is immutable."**

```text
Error: UPGRADE FAILED: cannot patch "shop" with kind Deployment:
Deployment.apps "shop" is invalid: spec.selector: Invalid value: ...
field is immutable
```

The selector includes a label that changed, almost always `helm.sh/chart`. That
label carries the chart version. Selectors must use only `selectorLabels`, and
fixing one means deleting and recreating the Deployment.

**"Can a helper take arguments?"**

Only one — the scope. The idiom is to pass a constructed dict:
`{{ include "shop.container" (dict "image" .Values.api "root" $) }}`. Inside the
helper you read `.image` and `.root`. It works, and it is the point at which
charts start becoming hard to read.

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

## Practice

A chart's `selectorLabels` helper was changed to include
`helm.sh/chart: {{ .Chart.Name }}-{{ .Chart.Version }}`. Everything installs fine.
What happens on the next chart version bump, and what is the fix?

The install works because the selector is only fixed at creation time. On the
next bump the chart version changes, so the rendered selector changes.

`helm upgrade` then fails with `spec.selector: field is immutable`. Kubernetes
does not allow a Deployment's selector to be edited after it exists.

The fix is twofold. Remove the changing label from `selectorLabels`, leaving only
`app.kubernetes.io/name` and `app.kubernetes.io/instance`, which are stable for
the life of the release.

Then, because the live object still carries the bad selector, the Deployment has
to be **deleted and recreated**. No patch gets you out of it, which is exactly why
charts split `labels` from `selectorLabels` in the first place.

:::keypoints
- Define a helper once with `define`, insert it with `include`, and keep them in `templates/_helpers.tpl`.
- `include` returns a string and can be piped; `template` writes straight out and cannot. Always use `include`.
- The trailing `.` is the scope. Without it a helper sees no `.Values`, `.Release` or `.Chart`.
- Omitting the dot is a clear arity error. Passing the **wrong** scope fails silently.
- Prefix helper names with the chart name: they are global across the chart and every subchart.
- Keep changing labels out of `selectorLabels`, or the next version bump makes the Deployment un-upgradeable.
:::
