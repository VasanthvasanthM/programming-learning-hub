---
title: Helm hooks and debugging — commands with examples
description: Run a Job before an upgrade with hooks, order them with weights, and debug a chart with lint, template and dry-run. Real output, including failures.
kind: lesson
track: devops
block: F · Helm
order: 52
runtime: helm
version: Helm 4.1
tested: yes
reviewed: 2026-12-26
answer: A hook is an ordinary manifest with a helm.sh/hook annotation, run at a point in the release lifecycle rather than as part of it. Order them with hook-weight and clean them up with hook-delete-policy. Debug with helm lint, helm template and helm install --dry-run, in that order.
faq:
  - question: How is a hook different from a normal manifest?
    answer: A hook is applied at a named point in the lifecycle and is not part of the release manifest, so helm rollback does not restore it and helm uninstall does not necessarily remove it. It runs outside the thing it belongs to.
  - question: In what order do hooks run?
    answer: By hook-weight, lowest first, then by resource kind, then by name. The weight is a string in the annotation but is compared as a number, so minus five runs before zero.
  - question: Why is my old hook Job blocking the next upgrade?
    answer: Because a completed Job is not deleted by default and a Job's template is immutable, so creating it again fails. Add hook-delete-policy before-hook-creation, which removes the previous one first.
  - question: Which debugging command should I reach for first?
    answer: helm lint for syntax, then helm template to see the rendered manifests, then helm install --dry-run to validate them against the real API server. Each one catches a different class of problem.
  - question: Does helm template validate against the cluster?
    answer: No. It renders locally and never contacts the API server, so it cannot see quotas, admission webhooks, missing CRDs or whether a resource kind exists. Use --dry-run for that.
---

Two separate subjects, joined because they meet in practice. **Hooks** run work
at points in the release lifecycle. They are also among the hardest parts of a
chart to debug.

On this page you will learn how to:

- run a Job at a lifecycle point with a `helm.sh/hook` annotation
- order several hooks with `hook-weight`, and clean them up with a delete policy
- see why a rollback cannot undo a hook
- reach for `lint`, `template` and `--dry-run` in the right order
- diff a pending upgrade against the live release

:::syntax
```yaml
  annotations:
    "helm.sh/hook": pre-upgrade
    "helm.sh/hook-weight": "-5"
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
```

Three annotations on an ordinary manifest: when it runs, in what order, and when
it is removed.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `helm lint <chart>` | Static checks — syntax, required fields, conventions |
| `helm template <chart>` | Render locally. **No cluster, no validation.** |
| `helm template --no-hooks` | Render only what the release itself contains |
| `helm install --dry-run --debug` | Render **and** validate against the API server |
| `helm get manifest <release>` | What a release actually applied |
| `helm get hooks <release>` | Its hook manifests |
| `helm diff upgrade` | Line-by-line diff against the live release (plugin) |
| `helm test <release>` | Run the chart's test pods |

## The hook points

| Hook | When it runs |
| --- | --- |
| `pre-install` | Before any manifest, on install |
| `post-install` | After everything is applied, on install |
| `pre-upgrade` | Before any manifest, on upgrade |
| `post-upgrade` | After, on upgrade |
| `pre-delete` / `post-delete` | Around an uninstall |
| `pre-rollback` / `post-rollback` | Around a rollback |
| `test` | Only on `helm test` |

:::note
`hook-weight` orders them, lowest first. It is written as a string and compared
as a number, so `"-5"` runs before `"0"`. Within the same weight, Helm sorts by
kind and then by name.
:::

**`hook-delete-policy` cleans them up:**

| Policy | Effect |
| --- | --- |
| `before-hook-creation` | Delete the previous one before creating this (**the default**) |
| `hook-succeeded` | Delete it after it succeeds |
| `hook-failed` | Delete it after it fails |

:::tip
The combination `before-hook-creation,hook-succeeded` is the one worth copying.
It tidies up after a success. It also clears a stale object left behind by a
previous failure.
:::

## Hooks, rendered

**What they do.** An annotation moves an ordinary manifest out of the release and
into a lifecycle point. Here is a chart with three of them — snapshot, migrate,
warm — rendered with and without hooks:

```helm
mkdir -p shop/templates
cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
YAML
cat > shop/values.yaml <<'YAML'
image:
  repository: shop-api
  tag: "1.0"
YAML
cat > shop/templates/cm.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-config
data:
  tag: {{ .Values.image.tag | quote }}
YAML
cat > shop/templates/backup.yaml <<'YAML'
apiVersion: batch/v1
kind: Job
metadata:
  name: {{ .Release.Name }}-backup
  annotations:
    "helm.sh/hook": pre-upgrade
    "helm.sh/hook-weight": "-10"
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
spec:
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: backup
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          command: ["npm", "run", "backup"]
YAML
cat > shop/templates/migrate.yaml <<'YAML'
apiVersion: batch/v1
kind: Job
metadata:
  name: {{ .Release.Name }}-migrate
  annotations:
    "helm.sh/hook": pre-upgrade
    "helm.sh/hook-weight": "-5"
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
spec:
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: migrate
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          command: ["npm", "run", "migrate"]
YAML
cat > shop/templates/warm-cache.yaml <<'YAML'
apiVersion: batch/v1
kind: Job
metadata:
  name: {{ .Release.Name }}-warm-cache
  annotations:
    "helm.sh/hook": post-upgrade
    "helm.sh/hook-weight": "10"
    "helm.sh/hook-delete-policy": hook-succeeded
spec:
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: warm
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          command: ["npm", "run", "warm-cache"]
YAML
helm lint shop
helm template shop shop
helm template shop shop --no-hooks
```

```output
$ mkdir -p shop/templates
$ cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
YAML
$ cat > shop/values.yaml <<'YAML'
image:
  repository: shop-api
  tag: "1.0"
YAML
$ cat > shop/templates/cm.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Release.Name }}-config
data:
  tag: {{ .Values.image.tag | quote }}
YAML
$ cat > shop/templates/backup.yaml <<'YAML'
apiVersion: batch/v1
kind: Job
metadata:
  name: {{ .Release.Name }}-backup
  annotations:
    "helm.sh/hook": pre-upgrade
    "helm.sh/hook-weight": "-10"
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
spec:
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: backup
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          command: ["npm", "run", "backup"]
YAML
$ cat > shop/templates/migrate.yaml <<'YAML'
apiVersion: batch/v1
kind: Job
metadata:
  name: {{ .Release.Name }}-migrate
  annotations:
    "helm.sh/hook": pre-upgrade
    "helm.sh/hook-weight": "-5"
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
spec:
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: migrate
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          command: ["npm", "run", "migrate"]
YAML
$ cat > shop/templates/warm-cache.yaml <<'YAML'
apiVersion: batch/v1
kind: Job
metadata:
  name: {{ .Release.Name }}-warm-cache
  annotations:
    "helm.sh/hook": post-upgrade
    "helm.sh/hook-weight": "10"
    "helm.sh/hook-delete-policy": hook-succeeded
spec:
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: warm
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          command: ["npm", "run", "warm-cache"]
YAML
$ helm lint shop
==> Linting shop
[INFO] Chart.yaml: icon is recommended

1 chart(s) linted, 0 chart(s) failed
$ helm template shop shop
---
# Source: shop/templates/cm.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-config
data:
  tag: "1.0"
---
# Source: shop/templates/backup.yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: shop-backup
  annotations:
    "helm.sh/hook": pre-upgrade
    "helm.sh/hook-weight": "-10"
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
spec:
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: backup
          image: "shop-api:1.0"
          command: ["npm", "run", "backup"]
---
# Source: shop/templates/migrate.yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: shop-migrate
  annotations:
    "helm.sh/hook": pre-upgrade
    "helm.sh/hook-weight": "-5"
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
spec:
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: migrate
          image: "shop-api:1.0"
          command: ["npm", "run", "migrate"]
---
# Source: shop/templates/warm-cache.yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: shop-warm-cache
  annotations:
    "helm.sh/hook": post-upgrade
    "helm.sh/hook-weight": "10"
    "helm.sh/hook-delete-policy": hook-succeeded
spec:
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: warm
          image: "shop-api:1.0"
          command: ["npm", "run", "warm-cache"]
$ helm template shop shop --no-hooks
---
# Source: shop/templates/cm.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: shop-config
data:
  tag: "1.0"
```

Two things that output settles.

**`helm template` renders hooks alongside normal manifests**, so you can read
them without a cluster. The annotations survive into the rendered object, which
is where Helm reads them from.

**`--no-hooks` leaves only the ConfigMap.** That is how you see what the release
itself will contain. The two renders together tell you which objects belong to
the release and which do not.

The weights decide the sequence. `backup` at `-10` runs before `migrate` at `-5`.
Both run before the release manifests, and `warm-cache` at `10` runs after:

```text
   pre-upgrade    weight -10   shop-backup
   pre-upgrade    weight  -5   shop-migrate
   ...the release manifests are applied...
   post-upgrade   weight  10   shop-warm-cache
```

That is how you sequence "snapshot, then migrate, then deploy, then warm".

## A hook is not part of the release

**This is the thing to understand.** Hooks are rendered with your chart but they
are not in the release manifest:

```bash
$ helm get manifest shop -n shop | grep -c "kind: Job"
0
$ helm get hooks shop -n shop | grep -c "kind: Job"
3
```

Three consequences, all of which surprise people:

- **`helm rollback` does not undo a hook.** It restores the release manifest, and
  the hook was never in it. A migration run by a `pre-upgrade` hook stays
  applied.
- **`helm uninstall` may leave hook objects behind**, unless a delete policy
  removed them.
- **A failed hook fails the whole operation.** With `pre-upgrade`, nothing is
  applied at all — which is exactly what you want from a migration that did not
  work.

:::warning
The first consequence is the expensive one. Helm cannot give you
transactionality across the database and the cluster, and no annotation changes
that.
:::

## Why it works — render, then validate

The three debugging commands answer three different questions. Reaching for them
in the wrong order wastes time.

```text
   helm lint        Is the chart well formed?
                    Catches: bad YAML, missing Chart.yaml fields, nil values
                    Does NOT catch: anything needing a cluster

   helm template    What manifests does this produce?
                    Catches: wrong indentation, missing values, bad templating
                    Does NOT catch: quotas, webhooks, missing CRDs, RBAC

   install --dry-run  Will the cluster accept them?
                    Catches: everything above, plus admission and schema
                    Needs: a live cluster
```

`lint` is the cheapest, and it catches more than syntax. Here it is on a chart
that dereferences a value that is not there:

```helm
mkdir -p shop/templates
cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
YAML
printf 'image:\n  tag: "1.0"\n' > shop/values.yaml
cat > shop/templates/broken.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Values.nope.deep }}
YAML
helm lint shop
```

```output
$ mkdir -p shop/templates
$ cat > shop/Chart.yaml <<'YAML'
apiVersion: v2
name: shop
version: 0.1.0
YAML
$ printf 'image:\n  tag: "1.0"\n' > shop/values.yaml
$ cat > shop/templates/broken.yaml <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Values.nope.deep }}
YAML
$ helm lint shop
==> Linting shop
[INFO] Chart.yaml: icon is recommended
[ERROR] templates/: shop/templates/broken.yaml:4:18
  executing "shop/templates/broken.yaml" at <.Values.nope.deep>:
    nil pointer evaluating interface {}.deep

Error: 1 chart(s) linted, 1 chart(s) failed
```

Two things to note.

**It names the template, the line and the column**, then says exactly what went
wrong: `nil pointer evaluating interface {}.deep`. That is the class of bug
`lint` is for, and it costs a second to check.

**It exits non-zero on `[ERROR]`** — the `1 chart(s) linted, 1 chart(s) failed`
line — which is what makes it usable in CI. `[INFO]` and `[WARNING]` do not fail
it, as the first session's clean lint shows.

Reach for the three checks in this order, cheapest first:

| Step | Command | Catches | Misses |
| --- | --- | --- | --- |
| 1 | `helm lint` | Syntax, nil dereferences, missing required fields | Anything semantic — a `targetPort` that matches no container port |
| 2 | `helm template --debug` | Template errors, and YAML of the wrong shape | Everything the cluster would object to |
| 3 | `helm install --dry-run --debug` | Quotas, missing CRDs, admission webhooks, unknown fields | Nothing that happens after the manifests are accepted |

## helm test and helm diff

**`helm test`** runs pods annotated `helm.sh/hook: test` against a deployed
release. Both of these need a cluster, so they are transcripts.

```bash
$ helm test shop -n shop
NAME: shop
LAST DEPLOYED: Tue Dec 23 11:02:18 2026
STATUS: deployed
TEST SUITE:     shop-test-connection
Last Started:   Tue Dec 23 11:48:03 2026
Last Completed: Tue Dec 23 11:48:09 2026
Phase:          Succeeded
```

It is a smoke test, not a unit test. It proves the release answers, which is worth
having in a pipeline straight after `helm upgrade --atomic`.

**`helm diff`** is a plugin, and the one worth installing. It renders the new
manifest and diffs it against the live release.

```bash
$ helm diff upgrade shop ./shop -n shop -f values-prod.yaml
shop, shop, Deployment (apps) has changed:
  spec:
    template:
      spec:
        containers:
        - name: api
-         image: "shop-api:1.0"
+         image: "shop-api:1.1"
```

:::tip
In a review-before-deploy workflow this is the output people actually read.
`helm template` shows you everything; a diff shows you only what changes.
:::

## Real-world scenarios

**"The upgrade fails saying the Job already exists."**

```bash
Error: UPGRADE FAILED: rendered manifests contain a resource that already exists.
Unable to continue with update: Job "shop-migrate" in namespace "shop" exists
```

A previous hook Job was not deleted, and a Job's pod template is immutable. It
cannot be updated in place. Add
`"helm.sh/hook-delete-policy": before-hook-creation`.

**"We rolled back and the migration is still applied."**

Correct, and by design. A hook is not in the release manifest, so a rollback
cannot reverse it. Migrations need their own down-path, or must be written so an
older version still works against the newer schema.

**"`helm lint` passes on a chart that cannot install."**

Expected. `lint` is static, so it cannot know that your Service's `targetPort`
does not match the container's port. Both are valid YAML. Lint, then template,
then dry-run.

**"A `post-install` hook ran before the pods were ready."**

`post-install` fires once the manifests are applied, not once they are *ready*,
unless the install used `--wait`. For a hook that needs a running application,
use `--wait` or make the hook retry.

**"How do I see what a deployed release actually contains?"**

`helm get manifest <release>` for the objects, `helm get hooks` for the hooks.
Both read the stored revision, so they show what Helm applied — not what the
repository says now.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No `hook-delete-policy` on a Job hook | The second upgrade fails with `Job "shop-migrate" ... exists`, because a Job's pod template is immutable | `"helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded` |
| Expecting `rollback` to undo a hook | The migration stays applied — hooks are outside the release manifest | Write migrations the previous version can run against, or own a tested down-path |
| Trusting `helm template` as validation | It renders; it never contacts the API server | `helm install --dry-run --debug` |
| Assuming `post-install` means "ready" | It fires once the manifests are *applied*, not once the pods are running | Pass `--wait`, or make the hook retry |
| Treating `lint` as sufficient | It is static and cannot see that a `targetPort` matches no container port | Lint, then template, then dry-run |
| A long migration in a `pre-upgrade` hook with no timeout | The whole upgrade waits on it, and a hung hook blocks the release | Bound the Job with `activeDeadlineSeconds` and set `--timeout` |
| Looking in `helm get manifest` for a hook | It returns nothing, because hooks are stored separately | `helm get hooks <release>` |

## Practice

A chart has a `pre-upgrade` hook Job that runs database migrations. The first
upgrade works. The second fails with "Job already exists". Why, and what are the
two things you would change?

A completed Job is **not** deleted by default, and a Job's `spec.template` is
immutable. So the second upgrade renders the same Job name, finds the old object
still there, and cannot patch it into the new shape.

**First change: a delete policy.** Add
`"helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded`. That removes
the previous Job before creating the new one and tidies up after a success.
`before-hook-creation` alone fixes the error; `hook-succeeded` stops completed
Jobs accumulating.

**Second change, and the more important one: do not rely on rollback.** This hook
runs *before* the manifests. If the upgrade later fails and rolls back, the
migration has already been applied and is not reversed.

So write migrations the previous version can still run against: add a column, do
not rename one. The alternative is owning a tested down-migration.

No annotation gives you transactionality across the database and the cluster.

:::keypoints
- A hook is a normal manifest with a `helm.sh/hook` annotation, run outside the release.
- `helm template` renders hooks; `--no-hooks` shows what the release itself contains.
- `hook-weight` orders them lowest first, as a number, then by kind and name.
- `helm rollback` cannot undo a hook, because the hook was never in the release manifest.
- A Job hook needs `before-hook-creation`, or the second upgrade fails on an immutable pod template.
- Lint, then template, then `--dry-run`. Only the last one talks to the cluster.
:::
