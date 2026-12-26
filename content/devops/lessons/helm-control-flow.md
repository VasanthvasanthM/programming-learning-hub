---
title: Helm control flow — if, range and with, with examples
description: Conditionals and loops in Helm templates, and the scope trap that makes .Values unreachable inside a range. Every example rendered by Helm.
kind: lesson
track: devops
block: F · Helm
order: 49
runtime: helm
version: Helm 4.1
tested: yes
reviewed: 2026-12-26
answer: Use if to include a block conditionally, range to loop over a list or map, and with to shorten a deep path. Inside range and with the dot is rebound to the current item, so .Values is unreachable — use the root dollar sign to reach back out.
faq:
  - question: Why is .Values empty inside a range loop?
    answer: Because range rebinds the dot to the current item, so .Values now means a field of that item. Use the dollar sign, which always refers to the root context, as in dollar dot Values.
  - question: What counts as false in a Helm if?
    answer: False, zero, an empty string, an empty list, an empty map and nil. That means a deliberate zero or an empty string is indistinguishable from an unset value, which is why charts test for nil explicitly when zero is meaningful.
  - question: What is the difference between if and with?
    answer: Both skip the block when the value is empty, but with also rebinds the dot to that value, so you can write shorter paths inside. That rebinding is also why with is a common source of scope confusion.
  - question: How do I loop over a map and get both the key and the value?
    answer: Write range with two variables, as in range dollar key, dollar value := . Values. env. With one variable you get only the value, and for a map that is usually not what you want.
  - question: How do I compare values in a condition?
    answer: With functions rather than operators — eq, ne, lt, gt, and, or, not. Helm templates have no infix comparison, so you write eq .Values.env "production" rather than an equals sign.
---

Templates need conditionals and loops. Include an Ingress only if it is enabled.
Produce one environment variable per entry in a map.

Helm has three constructs, and one shared trap — **two of them rebind the dot**.

On this page you will learn how to:

- guard a manifest or a block with `if`, and know what counts as false
- loop a list or a map with `range`, and get the key as well as the value
- use `with` to make an optional section disappear cleanly
- reach the root context with `$` when the dot has been rebound
- write comparisons as functions, because the language has no operators

:::syntax
```yaml
{{- if .Values.ingress.enabled }}
{{- range $key, $value := .Values.env }}
{{- with .Values.resources }}
```

Every one closes with `{{- end }}`. The leading dash trims the newline the action
would otherwise leave behind.
:::

## The constructs at a glance

| Construct | What it does |
| --- | --- |
| `if` / `else if` / `else` | Include a block conditionally |
| `range` | Loop over a list or a map |
| `with` | Skip if empty, **and rebind the dot** |
| `$` | The root context, always |
| `eq` `ne` `lt` `gt` | Comparison, as functions |
| `and` `or` `not` | Boolean logic, as functions |

## if — conditional blocks

**What it does.** Includes the block when the value is truthy.

```yaml
{{- if .Values.ingress.enabled }}
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: {{ .Release.Name }}-shop
spec:
  rules:
    - host: {{ .Values.ingress.host | quote }}
{{- end }}
```

What counts as false:

| Value | Truthy? |
| --- | --- |
| `false` | No |
| `0` | No — even when zero is deliberate |
| `""` | No — indistinguishable from "not set" |
| An empty list `[]` or map `{}` | No |
| `nil` (the key is absent) | No |
| Anything else | Yes |

:::warning
That table has a sharp edge. A deliberate `replicaCount: 0` is false, and so is
an intentionally empty string. So `if` cannot tell "set to zero" from "not set at
all".
:::

Where zero is meaningful, test for nil explicitly:

```yaml
{{- if not (kindIs "invalid" .Values.replicaCount) }}
replicas: {{ .Values.replicaCount }}
{{- end }}
```

Comparisons are **functions, not operators**, because Go templates have no infix
syntax:

```yaml
{{- if eq .Values.environment "production" }}
{{- if and .Values.ingress.enabled .Values.ingress.tls }}
{{- if or (eq .Values.tier "premium") .Values.forceCache }}
{{- if gt (int .Values.replicaCount) 1 }}
```

:::note
Note the `int`. A value from YAML may arrive as a float, and `gt` on mixed types
behaves unhelpfully, so coerce before comparing numbers.
:::

## range and with — three constructs, really rendered

**What they do.** `range` iterates a list or a map. `with` skips an empty value
and rebinds the dot to it. The key question for both is what `.` becomes.

| Form | Over a list | Over a map |
| --- | --- | --- |
| `range .Values.x` | `.` is each item | `.` is each **value**, key lost |
| `range $v := .Values.x` | `$v` is each item | `$v` is each **value**, key lost |
| `range $i, $v := .Values.x` | `$i` is the numeric index | `$i` is the **key** |

:::warning
One variable over a map gives you the value only, and silently drops the key.
That is rarely what you want. For maps, always use the two-variable form.
:::

Here are four templates in one chart, rendered in a single command:

```helm
mkdir -p shop/templates
cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
YAML
cat > shop/values.yaml <<'YAML'
registry: registry.example.com
env:
  LOG_LEVEL: debug
  REGION: eu-west-1
images:
  - api
  - worker
ingress:
  enabled: true
  host: shop.example.com
YAML
cat > shop/templates/env.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: env
data:
{{- range $key, $value := .Values.env }}
  {{ $key }}: {{ $value | quote }}
{{- end }}
YAML
cat > shop/templates/images.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: images
data:
{{- range .Values.images }}
  {{ . }}: "{{ $.Values.registry }}/{{ . }}:1.0"
{{- end }}
YAML
cat > shop/templates/ingress-info.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: ingress-info
data:
{{- with .Values.ingress }}
  enabled: {{ .enabled | quote }}
  host:    {{ .host | quote }}
  release: {{ $.Release.Name | quote }}
{{- end }}
YAML
cat > shop/templates/maybe.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: maybe
data:
  always: "present"
{{- with .Values.absent }}
  never: {{ .anything }}
{{- end }}
YAML
helm template shop
```

```output
$ mkdir -p shop/templates
$ cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
YAML
$ cat > shop/values.yaml <<'YAML'
registry: registry.example.com
env:
  LOG_LEVEL: debug
  REGION: eu-west-1
images:
  - api
  - worker
ingress:
  enabled: true
  host: shop.example.com
YAML
$ cat > shop/templates/env.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: env
data:
{{- range $key, $value := .Values.env }}
  {{ $key }}: {{ $value | quote }}
{{- end }}
YAML
$ cat > shop/templates/images.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: images
data:
{{- range .Values.images }}
  {{ . }}: "{{ $.Values.registry }}/{{ . }}:1.0"
{{- end }}
YAML
$ cat > shop/templates/ingress-info.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: ingress-info
data:
{{- with .Values.ingress }}
  enabled: {{ .enabled | quote }}
  host:    {{ .host | quote }}
  release: {{ $.Release.Name | quote }}
{{- end }}
YAML
$ cat > shop/templates/maybe.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: maybe
data:
  always: "present"
{{- with .Values.absent }}
  never: {{ .anything }}
{{- end }}
YAML
$ helm template shop
---
# Source: shop/templates/env.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: env
data:
  LOG_LEVEL: "debug"
  REGION: "eu-west-1"
---
# Source: shop/templates/images.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: images
data:
  api: "registry.example.com/api:1.0"
  worker: "registry.example.com/worker:1.0"
---
# Source: shop/templates/ingress-info.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: ingress-info
data:
  enabled: "true"
  host:    "shop.example.com"
  release: "release-name"
---
# Source: shop/templates/maybe.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: maybe
data:
  always: "present"
```

Three things that output settles.

**The two-variable `range` gives key and value**, which is what a map almost
always needs.

**`with` rebinds too**, which is its point. `.enabled` and `.host` are short
because the dot is now `.Values.ingress`, and `$.Release.Name` still reaches the
root from inside it.

**`with` on an absent value skips the block entirely** rather than erroring. That
makes it the idiomatic way to render an optional section. Note that
`always: "present"` survives — only the guarded block disappeared.

## Why it works — range rebinds the dot

This is the trap. Inside `range` and `with`, `.` is no longer the root context.
It is the current item. So `.Values` inside a loop means "the `Values` field of
this item", which does not exist.

Change `$.Values.registry` to `.Values.registry` in that same images template and
Helm says so:

```helm
mkdir -p oops/templates
cat > oops/Chart.yaml <<'YAML'
apiVersion: v2
name: oops
version: 0.1.0
YAML
cat > oops/values.yaml <<'YAML'
registry: registry.example.com
images:
  - api
  - worker
YAML
cat > oops/templates/images.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: images
data:
{{- range .Values.images }}
  {{ . }}: "{{ .Values.registry }}/{{ . }}:1.0"
{{- end }}
YAML
helm template o oops
```

```output
$ mkdir -p oops/templates
$ cat > oops/Chart.yaml <<'YAML'
apiVersion: v2
name: oops
version: 0.1.0
YAML
$ cat > oops/values.yaml <<'YAML'
registry: registry.example.com
images:
  - api
  - worker
YAML
$ cat > oops/templates/images.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: images
data:
{{- range .Values.images }}
  {{ . }}: "{{ .Values.registry }}/{{ . }}:1.0"
{{- end }}
YAML
$ helm template o oops
Error: oops/templates/images.yaml:7:22
  executing "oops/templates/images.yaml" at <.Values.registry>:
    can't evaluate field Values in type interface {}

Use --debug flag to render out invalid YAML
```

`can't evaluate field Values in type interface {}` — the dot is now one list
item, and a list item has no `Values` field. That is the whole trap, and `$` is
the whole fix.

That gives three constructs with three different jobs:

| Construct | Rebinds the dot? | Skips when empty? | Reach for it when |
| --- | --- | --- | --- |
| `if` | No | Yes | You are testing a flag and want `.Values` to still work inside |
| `with` | **Yes** | Yes | A whole optional section, key included, should vanish |
| `range` | **Yes** | Yes (zero iterations) | You need one block per item |

:::tip
Inside `with` and `range`, `$` is the only way back to the root. Make reaching for
`$.Values` and `$.Release` a reflex the moment you open either one.
:::

## The patterns you will write most

**An optional manifest, guarded at file level:**

```yaml
{{- if .Values.ingress.enabled }}
apiVersion: networking.k8s.io/v1
kind: Ingress
# ...
{{- end }}
```

If the condition is false the file renders to nothing, and Helm produces no
object from it.

**An optional block inside a manifest:**

```yaml
spec:
  containers:
    - name: api
      image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
      {{- with .Values.resources }}
      resources:
        {{- toYaml . | nindent 8 }}
      {{- end }}
```

:::tip
This is the idiom worth memorising. `with` skips the whole thing when `resources`
is empty, so no bare `resources:` key is ever emitted. Inside, `.` is the
resources map, so `toYaml .` renders exactly that.
:::

**Environment variables from a map:**

```yaml
      env:
        {{- range $key, $value := .Values.env }}
        - name: {{ $key }}
          value: {{ $value | quote }}
        {{- end }}
```

## Real-world scenarios

**"`.Values` is nil inside my loop."**

`range` rebound the dot. Use `$.Values`. This is the most common Helm templating
error after indentation.

**"My chart renders `resources: {}` and Kubernetes complains."**

An `if` where you needed `with`, or a `toYaml` on an empty map. Guard the key
itself with `{{- with .Values.resources }}` so the key disappears with its
contents.

**"`replicaCount: 0` is being ignored."**

Zero is false in a template condition, so `{{ if .Values.replicaCount }}` skips
it. Test with `kindIs "invalid"` when zero is a legitimate value.

**"Can I break out of a loop early?"**

No. Go templates have no `break` or `continue`. Filter the list before looping,
or guard the body with an `if`.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `.Values` inside `range` or `with` | `can't evaluate field Values in type interface {}` — the dot is the current item | `$.Values` reaches the root from anywhere |
| Treating `0` or `""` as set | The block is skipped, because both are false | `if not (kindIs "invalid" .Values.x)` |
| `if` where `with` is wanted | You emit a bare `resources:` key with nothing under it, and Kubernetes rejects it | `{{- with .Values.resources }}` so the key goes too |
| One variable over a map | You get the value and lose the key | `range $key, $value := .Values.env` |
| Using `==` or `>` | A parse error — Go templates have no infix operators | `eq`, `ne`, `lt`, `gt` are functions |
| Comparing numbers without `int` | A YAML float and an integer do not compare as you expect | `gt (int .Values.replicaCount) 1` |
| Missing `{{-` on `range` and `end` | A blank line between every item | Trim both: `{{- range ... }}` and `{{- end }}` |

## Practice

This template is meant to render one environment variable per entry, prefixed
with the registry. It fails. Why, and what are the two changes?

```yaml
      env:
        {{- range .Values.env }}
        - name: {{ . }}
          value: "{{ .Values.registry }}/{{ . }}"
        {{- end }}
```

Two faults, and they are the two traps on this page.

**One variable over a map** gives you only the value. So `{{ . }}` as the `name`
renders the value where the key should be. A map wants
`{{- range $key, $value := .Values.env }}`.

**`.Values.registry` inside the loop** does not exist, because `range` rebound the
dot. It needs `$.Values.registry`.

Corrected:

```yaml
      env:
        {{- range $key, $value := .Values.env }}
        - name: {{ $key }}
          value: "{{ $.Values.registry }}/{{ $value }}"
        {{- end }}
```

The habit this suggests: **the moment you open a `range` or a `with`, assume the
dot has changed.** Reach for `$` whenever you want anything from the chart as a
whole.

:::keypoints
- `if`, `range` and `with` all close with `{{- end }}`, and the dash trims the newline.
- `range` and `with` **rebind the dot**; `if` does not.
- `$` is the root context from anywhere. It is the fix for `can't evaluate field Values`.
- Over a map, one variable gives the value and loses the key. Use two.
- `0` and `""` are false, so `if` cannot tell a deliberate zero from an unset value.
- `with` skips an absent value cleanly, which is how an optional section disappears key and all.
:::
