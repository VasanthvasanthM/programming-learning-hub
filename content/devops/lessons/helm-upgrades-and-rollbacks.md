---
title: Helm upgrades and rollbacks — commands with examples
description: How helm upgrade decides what changed, why --atomic is worth using, and what rollback can and cannot put back. With the revision history explained.
kind: lesson
track: devops
block: F · Helm
order: 50
reviewed: 2026-12-26
answer: helm upgrade renders the chart again and applies the difference, storing the result as a new revision. helm rollback reinstates an earlier revision because Helm kept its manifest. Use --atomic so a failed upgrade rolls itself back instead of leaving the release half applied.
faq:
  - question: Does helm upgrade keep the values I set last time?
    answer: No, not by default. Each upgrade starts from the chart defaults plus whatever you pass this time, so a value supplied only with --set last time is lost. Pass --reuse-values to carry them forward, or keep values in a committed file.
  - question: What does --atomic do?
    answer: It makes a failed upgrade roll itself back automatically, so you are never left with a half-applied release. It implies --wait, so the command only succeeds once the new pods are actually ready.
  - question: How far back can I roll back?
    answer: As far as the stored history, which defaults to the last ten revisions. helm history shows what is available, and helm rollback with no number goes back exactly one.
  - question: Does rollback restore my database?
    answer: No. It reinstates the Kubernetes objects from an earlier revision. Anything those objects changed outside Kubernetes, such as a schema migration, is untouched, which is why migrations need their own reversal plan.
  - question: Why did an upgrade fail saying another operation is in progress?
    answer: Because a previous command left the release in a pending state, usually after a timeout or an interrupted run. helm rollback to the last good revision clears it, and on Helm 3.12 and later there is also a flag to take over a stuck release.
---

An upgrade is not "apply the new manifests". Helm renders the chart again,
compares it with **the manifest it stored last time**, and applies the
difference. Then it records the result as a new revision.

That stored history is what makes rollback possible, and it explains every
surprising thing on this page.

On this page you will learn how to:

- upgrade a release, and read `helm history` afterwards
- stop losing `--set` values on the next upgrade
- make a failed rollout roll itself back with `--atomic`
- roll back to an earlier revision, and know what a rollback cannot restore
- clear a release stuck in `pending-upgrade`

:::note
Every command on this page needs a live cluster. All of them are therefore
**transcripts**, not captured output.

The other Helm lessons render charts locally and show real captured runs. Nothing
here can be checked without an API server, and this page does not pretend
otherwise.
:::

:::syntax
```bash
helm upgrade --install <release> <chart> -f values.yaml --atomic --timeout 5m
```

`--install` creates it on the first run. `--atomic` undoes it if the rollout
fails.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `helm upgrade <release> <chart>` | Render again and apply the difference |
| `helm upgrade --install` | Install if absent, upgrade if present |
| `helm upgrade --atomic` | **Roll back automatically if it fails** |
| `helm upgrade --wait --timeout 5m` | Wait for pods to become ready |
| `helm upgrade --reuse-values` | Carry forward the previous overrides |
| `helm history <release>` | The revisions you can roll back to |
| `helm rollback <release> [revision]` | Reinstate an earlier revision |
| `helm uninstall --keep-history` | Remove it but keep the revisions |

## Upgrading

**What it does.** Produces a new revision.

```bash
$ helm upgrade shop ./shop --namespace shop --set image.tag=1.1
Release "shop" has been upgraded. Happy Helming!
NAME: shop
LAST DEPLOYED: Tue Dec 23 11:02:18 2026
NAMESPACE: shop
STATUS: deployed
REVISION: 2
```

```bash
$ helm history shop -n shop
REVISION  UPDATED                  STATUS      CHART       APP VERSION  DESCRIPTION
1         2026-12-23 09:14:02 UTC  superseded  shop-0.1.0  1.0.0        Install complete
2         2026-12-23 11:02:18 UTC  deployed    shop-0.1.0  1.0.0        Upgrade complete
```

`superseded` is not a failure. Every status you will see in that column:

| Status | What it means | Is it a problem? |
| --- | --- | --- |
| `deployed` | The current revision | No — exactly one revision should have this |
| `superseded` | Replaced by a later revision | No |
| `failed` | The upgrade did not complete | Yes — and it blocks the next one |
| `pending-upgrade` | A command was interrupted and never finished | Yes — the release is locked |
| `pending-install` | A first install timed out | Yes — and there is nothing to roll back to |
| `uninstalled` | Removed with `--keep-history` | No — it can still be rolled back |

:::tip
`helm upgrade --install` is what belongs in a pipeline. It installs on the first
run and upgrades afterwards. The deploy script never has to know which case it is
in.
:::

## The flag that catches everyone: values are not remembered

**What it does.** Nothing — and that is the surprise. Each upgrade starts from
the **chart defaults** plus whatever you pass *this time*.

```bash
$ helm install shop ./shop -n shop --set replicaCount=5
$ helm upgrade shop ./shop -n shop --set image.tag=1.1
$ helm get values shop -n shop
USER-SUPPLIED VALUES:
image:
  tag: 1.1
```

:::warning
`replicaCount: 5` is gone. It was never in a file, so the second command had no
way to know about it. The release went back to the chart's default of 2, and
nothing in the output says so.
:::

Three ways out, in increasing order of soundness:

| Approach | Effect |
| --- | --- |
| `--reuse-values` | Merge the previous overrides with the new ones |
| `--reset-values` | Explicitly start from chart defaults (the default behaviour) |
| **A committed values file** | The values live in Git and are passed every time |

:::warning
`--reuse-values` has a sharp edge. It also carries forward values the *chart* no
longer uses. Upgrade to a version that renamed a value, and the old key sits in
the release for ever.
:::

## --atomic and --wait

**What they do.** `--wait` blocks until the new pods are ready. `--atomic` adds
automatic rollback if they are not.

```bash
$ helm upgrade shop ./shop -n shop --set image.tag=broken --atomic --timeout 2m
Error: UPGRADE FAILED: timed out waiting for the condition
Error: release shop failed, and has been rolled back due to atomic being set
```

```bash
$ helm history shop -n shop
REVISION  UPDATED                  STATUS      CHART       DESCRIPTION
1         2026-12-23 09:14:02 UTC  superseded  shop-0.1.0  Install complete
2         2026-12-23 11:02:18 UTC  superseded  shop-0.1.0  Upgrade complete
3         2026-12-23 11:19:40 UTC  failed      shop-0.1.0  Upgrade "shop" failed: timed out
4         2026-12-23 11:21:44 UTC  deployed    shop-0.1.0  Rollback to 2
```

:::note
Note revision 4. A rollback is itself a new revision, not a deletion. Helm never
rewrites history, it only appends. The failure at revision 3 stays on the record,
where you want it.
:::

What each flag buys you:

| Flag | What it waits for | What happens on failure |
| --- | --- | --- |
| Neither | Nothing — success means the API server accepted the manifests | The release is `deployed` while pods crash-loop |
| `--wait` | Every new pod to become ready | The command fails and the release is left `failed` |
| `--atomic` | The same as `--wait` (it implies it) | Helm rolls back automatically and the release is `deployed` again |

:::warning
Without `--atomic`, a failed upgrade leaves revision 3 as `failed` and the cluster
holding a mixture. The new ReplicaSet is created and not ready, the old one is
still serving. The next `helm upgrade` then refuses to run at all.
:::

## Rolling back

```bash
$ helm rollback shop -n shop
Rollback was a success! Happy Helming!
$ helm rollback shop 2 -n shop
Rollback was a success! Happy Helming!
```

With no number it goes back exactly one revision. With a number it goes to that
revision. Either way it is applied as a new revision on top.

**What rollback does *not* restore:**

- **Data.** It reinstates Kubernetes objects. A database migration that ran
  during the bad upgrade has not been reversed.
- **Anything outside the release.** Objects created by a hook with
  `hook-delete-policy`, or by something else entirely, are not in the manifest.
- **PersistentVolumeClaims whose contents changed.** The claim is restored; the
  bytes inside it are whatever the application last wrote.

:::warning
That first point matters most in practice. A rollback is not a restore. A chart
that runs migrations needs its own reversal plan, because Helm has no idea the
migration happened.
:::

## Why it works — Helm diffs against what it stored

Helm keeps every revision's rendered manifest in a Secret. On upgrade it performs
a **three-way merge** between:

```text
   1. the OLD manifest   -- what revision N-1 applied
   2. the NEW manifest   -- what the chart renders now
   3. the LIVE object    -- what is in the cluster right now
```

That third input is why a `kubectl edit` is not overwritten blindly. It is also
why removing a field from your chart actually deletes it: Helm can tell "I never
set this" from "I set this and have now stopped".

Each revision stores the chart **and** the values that produced it. Follow one
release through four commands and the consequence becomes clear:

```text
   rev  status      chart   command
   ---------------------------------------------------------
    1   superseded  0.1.0   install --set replicaCount=5
    2   superseded  0.1.0   upgrade --set image.tag=1.1
    3   failed      0.2.0   upgrade --set image.tag=bad
    4   deployed    0.1.0   rollback 2

   values in force at revision 4:  image.tag=1.1
   replicaCount=5 is NOT in force
```

**Rolling back to revision 2 restores revision 2's values, not the values you
remember setting at revision 1.** Revision 2 passed only `--set image.tag`. An
upgrade starts from chart defaults, so `replicaCount=5` was already dropped
there. The rollback restored revision 2 faithfully, including that loss.

:::tip
This is the strongest practical argument for keeping values in a committed file.
The release history then matches the repository history. "What was deployed" has
one answer rather than two.
:::

:::note
History is capped by `--history-max`, which defaults to 10. After fifteen
upgrades the earliest revisions are gone for good, however clearly `helm history`
once listed them.
:::

## What this looks like when it breaks

**Another operation is in progress.**

```bash
$ helm upgrade shop ./shop -n shop
Error: UPGRADE FAILED: another operation (install/upgrade/rollback) is in progress
```

A previous command was interrupted or timed out, leaving the release
`pending-upgrade`. Check with `helm history`, then roll back to the last
`deployed` revision to clear it. On Helm 3.12 and later, `--take-ownership` on the
upgrade can also break the lock.

**The release is stuck in `pending-install`.**

A first install that timed out leaves no good revision, so `helm rollback` has
nowhere to go. `helm uninstall` and install again is the usual answer. It is safe
precisely because the install never completed.

**`cannot patch ... field is immutable`.**

```bash
Error: UPGRADE FAILED: cannot patch "shop" with kind Deployment:
Deployment.apps "shop" is invalid: spec.selector: field is immutable
```

Some fields cannot change after creation: a Deployment's selector, a Service's
`clusterIP`, a Job's template. No upgrade strategy fixes this. The object has to
be deleted and recreated.

**`helm rollback` says there is nothing to roll back to.**

Usually because somebody ran `helm uninstall` without `--keep-history`, which
deletes the revisions along with the release.

## Real-world scenarios

**"The upgrade reported success and the pods are crash-looping."**

Without `--wait`, Helm reports success as soon as the API server accepts the
manifests. It does not wait for pods. Add `--atomic`, which implies `--wait`.

**"A value we set months ago disappeared."**

It was passed with `--set` and never put in a file, so the next upgrade dropped
it. Move it into a committed values file. `helm get values --all` shows what is
actually in force now.

**"We rolled back and the application still misbehaves."**

Check whether the bad revision changed anything outside Kubernetes. A migration,
a feature flag, a queued message. Rollback restores objects, not state.

**"Can we roll back to a different chart version?"**

Yes. A revision records the chart it used. Rolling back to revision 2 reinstates
chart 0.1.0 even if the current one is 0.2.0, which is why `helm history` has a
chart column.

**"Our deploy pipeline sometimes times out on a slow image pull."**

Raise `--timeout` above the realistic worst-case pull, and keep `--atomic`. A
timeout with `--atomic` rolls back cleanly. A timeout without it leaves a `failed`
revision that blocks the next deploy.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `--set` values to persist | Each upgrade starts from chart defaults, and the override silently vanishes | Keep values in a committed file and pass it with `-f` every time |
| Upgrading without `--atomic` | A failure leaves the release `failed`, half applied, and blocks the next deploy | `--atomic --timeout 5m` on every pipeline deploy |
| Treating `--wait` as implied | Success means "the API server accepted it", not "the pods are running" | `--wait`, or `--atomic` which implies it |
| `helm uninstall` without `--keep-history` | The revisions go with the release, so there is nothing to roll back to | `--keep-history` when a rollback may still be wanted |
| Assuming rollback restores data | Objects come back; migrations, feature flags and queued messages do not | Give any chart that migrates a reversal plan of its own |
| Relying on `--reuse-values` long term | Keys the chart stopped using are carried forward for ever | A values file in version control |
| Retrying an upgrade on a locked release | `another operation (install/upgrade/rollback) is in progress` | `helm rollback` to the last `deployed` revision to clear it |
| A `--timeout` shorter than a realistic image pull | A slow pull reads as a failed rollout | Raise the timeout above the worst-case pull, and keep `--atomic` |

## Practice

A release is at revision 5. Someone runs `helm upgrade` without `--atomic`, the
new pods never become ready, and the command eventually times out. What state is
the release in, what does the cluster look like, and what do you run?

The release is at **revision 6 with status `failed`**, and revision 5 is marked
`superseded`. So there is no `deployed` revision at all.

In the cluster both ReplicaSets exist. The old one still serves traffic; the new
one has pods that never became ready. Nothing was rolled back, because nothing
asked for that.

The next `helm upgrade` will refuse with "another operation is in progress", so
the first move is `helm rollback shop 5 -n shop`. That appends revision 7 as a
copy of revision 5 and gives you a `deployed` release again.

Then fix the cause. `kubectl describe` on a pod from the new ReplicaSet will say
why it never became ready. Redeploy **with `--atomic --timeout 5m`**, so the same
failure next time rolls itself back.

:::keypoints
- An upgrade is a three-way merge against the manifest Helm stored, not a blind re-apply.
- Values are **not** remembered. Each upgrade starts from chart defaults plus what you pass now.
- A rollback restores the target revision's values, which may already have lost an earlier `--set`.
- `--atomic` implies `--wait` and rolls back automatically. Without it a failure blocks the next deploy.
- A rollback is itself a new revision. Helm appends and never rewrites history.
- Rollback restores objects, not data. Migrations need their own reversal plan.
:::
