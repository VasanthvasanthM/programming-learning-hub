---
title: Why infrastructure as code
description: Clicking in a console does not scale and cannot be reviewed. What IaC gives you, what drift is, and the honest costs of adopting it.
kind: lesson
track: devops
block: G · Terraform
order: 53
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: Infrastructure as code means your servers, networks and databases are described in files you commit, rather than created by hand. The gain is that infrastructure becomes reviewable, repeatable and recoverable. The cost is a state file to look after and a new failure mode called drift.
faq:
  - question: What is drift?
    answer: Drift is any difference between what your code says should exist and what actually exists. It happens when somebody changes something by hand, when a provider changes a default, or when something outside your code creates a resource.
  - question: Is infrastructure as code worth it for one server?
    answer: Usually not on its own. It becomes worth it when you need a second environment, when more than one person changes things, or when you would struggle to rebuild what you have. One server that nobody touches is not a strong case.
  - question: What is the difference between declarative and imperative?
    answer: An imperative script says do this, then that, and running it twice does it twice. A declarative tool says this is what should exist, and running it twice changes nothing the second time. Terraform is declarative.
  - question: Does IaC replace the cloud console?
    answer: No, and you still read it constantly to see what exists and what went wrong. What changes is that you stop using it to create or change things, because anything created by hand is invisible to your code.
  - question: What is the main hidden cost?
    answer: The state file. It is a real artefact that has to be stored, shared, locked and protected, and most serious Terraform problems are state problems rather than configuration problems.
---

Infrastructure created by clicking in a console has three problems: nobody can
review it, nobody can reproduce it, and nobody can tell you what changed.

Infrastructure as code means the servers, networks, databases and DNS records are
described in files you commit to Git. The files are the source of truth, and a
tool makes reality match them.

On this page you will learn how to:

- tell a declarative description from an imperative script
- read the loop — `init`, `plan`, `apply` — and why `plan` is the safe one
- name the three things Terraform compares, and what drift is
- decide when infrastructure as code is worth the state file it costs

:::syntax
```hcl
resource "<type>" "<name>" {
  <argument> = <value>
}
```

A resource block names a provider type and your own label, then sets arguments.
Nearly everything in Terraform is this shape.
:::

## What you actually get

| Property | Clicking in a console | Infrastructure as code |
| --- | --- | --- |
| Reviewable before it happens | No | Yes — a diff and a pull request |
| Reproducible in a second environment | By hand, differently | Yes, from the same files |
| A record of who changed what | Partial, in an audit log | Yes, in Git history |
| Recoverable after a disaster | From memory | Re-apply the files |
| Safe to let several people change | No | Yes, through review |
| Something extra to look after | No | **Yes — the state file** |

That last row is the honest cost, and it is why this block has a whole lesson
about state.

## Declarative, not a script

A shell script that creates infrastructure is **imperative** — it says what to
do, and running it twice does it twice:

```bash
# imperative: running this again makes a SECOND server
$ aws ec2 run-instances --image-id ami-0abc --instance-type t3.small
```

Terraform is **declarative** — the file says what should exist, and running it
again changes nothing:

```hcl
resource "aws_instance" "api" {
  ami           = "ami-0abc"
  instance_type = "t3.small"
}
```

```bash
$ terraform apply     # creates the server
$ terraform apply     # No changes. Your infrastructure matches the configuration.
```

:::note
That property is called **idempotence**, and it is the whole reason this
approach works. You can run it on every merge, from any machine, and the result
depends on the files rather than on how many times it has run.
:::

## The commands at a glance

The next lesson covers these properly; this is the shape of the loop.

| Command | What it does |
| --- | --- |
| `terraform init` | Prepare the directory — providers, modules, backend |
| `terraform fmt` | Format the files to the canonical style |
| `terraform validate` | Check the configuration is internally valid |
| `terraform plan` | **Show what would change, without changing it** |
| `terraform apply` | Make reality match the files |
| `terraform destroy` | Remove everything the files describe |

:::tip
`plan` is the command that makes this safe. It is a dry run that names every
create, change and destroy before anything happens, and it is the artefact a
colleague reviews.
:::

## Drift — the new failure mode

**What it is.** Any difference between what your code says and what exists.

Terraform knows three things, and drift is a disagreement between them:

```text
   CONFIGURATION    what your .tf files say should exist
          |
          |  terraform plan compares all three
          v
   STATE            what Terraform recorded last time it ran
          |
          v
   REALITY          what is actually in the cloud right now
```

Three ways they diverge:

| How it happens | What moved | What you see |
| --- | --- | --- |
| Somebody clicked | Reality — a colleague resized a database in the console. Configuration and state did not move | A plan proposing to put it back |
| Something outside created a resource | Reality only. Terraform has no record of it at all | Nothing. `terraform destroy` will not remove it and nothing will warn you |
| A provider changed a default | Nothing you wrote. A new provider version computes a field differently | A plan showing a change you did not make |

:::tip
`terraform plan` is how you detect all three, which is why running it on a
schedule — not only before a deploy — is a genuinely useful practice. A
non-empty plan that nobody requested is the clearest drift signal there is.
:::

## Why it works — a plan is a three-way comparison

Terraform does not diff your files against the cloud. It compares
**configuration against state** to find what you changed, and **state against
reality** to find what somebody else changed. The action it proposes depends on
both answers.

Here is that decision table, worked over a small estate:

```python
# Each resource: what the config asks for, what state recorded, what exists.
resources = {
    "aws_instance.api": {
        "config": {"type": "t3.small"},
        "state":  {"type": "t3.small"},
        "actual": {"type": "t3.small"},
    },
    "aws_instance.worker": {
        "config": {"type": "t3.medium"},   # we edited the file
        "state":  {"type": "t3.small"},
        "actual": {"type": "t3.small"},
    },
    "aws_db_instance.main": {
        "config": {"size": 20},
        "state":  {"size": 20},
        "actual": {"size": 100},           # somebody resized it by hand
    },
    "aws_s3_bucket.backups": {
        "config": None,                    # removed from the files
        "state":  {"versioning": True},
        "actual": {"versioning": True},
    },
    "aws_s3_bucket.rogue": {
        "config": None,
        "state":  None,
        "actual": {"versioning": False},   # created outside Terraform
    },
}

def decide(config, state, actual):
    if config is None and state is None:
        return "ignored", "Terraform has no record of it and will not touch it"
    if config is None:
        return "destroy", "removed from the configuration"
    if state is None:
        return "create", "in the configuration and not in state"
    if config != actual:
        if state == actual:
            return "update", "the configuration changed"
        return "update", "DRIFT -- reality no longer matches state"
    if state != actual:
        return "no change", "DRIFT -- state is stale but config already matches"
    return "no change", "configuration, state and reality agree"

print(f"{'resource':26} {'action':10} why")
print("-" * 78)
counts = {}
for name, r in resources.items():
    action, why = decide(r["config"], r["state"], r["actual"])
    counts[action] = counts.get(action, 0) + 1
    print(f"{name:26} {action:10} {why}")

print()
adds = counts.get("create", 0)
changes = counts.get("update", 0)
destroys = counts.get("destroy", 0)
print(f"Plan: {adds} to add, {changes} to change, {destroys} to destroy")
print()
print("The two rows worth staring at:")
print("  aws_db_instance.main  -- somebody resized it by hand. Terraform will")
print("                           put it BACK to 20 GB, because the file wins.")
print("  aws_s3_bucket.rogue   -- created outside Terraform, so it is invisible.")
print("                           No plan mentions it and no destroy removes it.")
```

```output
resource                   action     why
------------------------------------------------------------------------------
aws_instance.api           no change  configuration, state and reality agree
aws_instance.worker        update     the configuration changed
aws_db_instance.main       update     DRIFT -- reality no longer matches state
aws_s3_bucket.backups      destroy    removed from the configuration
aws_s3_bucket.rogue        ignored    Terraform has no record of it and will not touch it

Plan: 0 to add, 2 to change, 1 to destroy

The two rows worth staring at:
  aws_db_instance.main  -- somebody resized it by hand. Terraform will
                           put it BACK to 20 GB, because the file wins.
  aws_s3_bucket.rogue   -- created outside Terraform, so it is invisible.
                           No plan mentions it and no destroy removes it.
```

Those last two rows are the whole of what drift costs you.

:::warning
The hand-resized database gets reverted. Terraform is not asking whose change is
better — the configuration is the source of truth, so the next apply quietly
shrinks a production database back to 20 GB. That is correct behaviour and a
genuinely dangerous surprise.
:::

:::warning
The resource created outside Terraform is invisible. It is not in the
configuration and not in state, so no plan mentions it, no `destroy` removes it,
and it accrues cost indefinitely. Finding these is a separate exercise — cloud
provider inventory against `terraform state list`.
:::

## When it is worth it

| Signal | Why it tips the balance |
| --- | --- |
| Two or more environments | The moment staging has to resemble production, writing it twice by hand guarantees they differ |
| More than one person changing things | Review becomes possible, and "who changed the security group?" has an answer |
| You could not rebuild it | If losing a region would mean reconstructing from memory, the files are the recovery plan |
| Things are created and destroyed often | Per-branch preview environments are impractical by hand and routine in code |

## When it is not

| Situation | Why to skip it |
| --- | --- |
| One server nobody touches | The state file is a real cost and the benefit is small |
| A genuine one-off experiment | Click it, learn, delete it |
| Nobody will maintain it | Half-adopted IaC is worse than none — some resources are managed, some are not, and nobody knows which |

## Real-world scenarios

**"Someone changed a setting in the console and our deploy reverted it."**

Working as designed — the configuration is authoritative. The fix is process,
not tooling: change it in the code. If the console change was *right*, copy it
into the files before the next apply.

**"There are resources in our account that Terraform does not know about."**

They were created by hand, by another tool, or by an older project. Compare
`terraform state list` with the provider's own inventory. Either `terraform
import` them so they are managed, or delete them deliberately — leaving them is
how cloud bills grow.

**"`terraform plan` shows changes and we changed nothing."**

Usually a provider upgrade computing a default differently, or something
genuinely drifting. Read the diff carefully: a plan that says `~ update` on a
field nobody touched is information, not noise.

**"We have Terraform for networking and click for everything else."**

The common half-adopted state, and the worst of both. Pick a boundary you can
state out loud — "everything in this account is Terraform-managed" — and import
or delete what falls outside it.

**"Can we generate Terraform from what already exists?"**

Partly. `terraform import` brings an existing resource under management, and
some providers support generating configuration from it. It is useful and it is
not a one-click migration — expect to tidy the generated code substantially.

**"Who should be allowed to run apply?"**

In practice: a pipeline, not a person. Humans open pull requests and read plans;
CI holds the credentials and runs the apply. That also gives you a single audit
trail, which is most of the point.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Changing a managed resource in the console | The next `apply` reverts it, because the file is the source of truth | Change it in the code; if the console change was right, copy it into the files first |
| Adopting IaC for a single unchanging server | You pay the state-file cost for almost no benefit | Wait for the second environment or the second person |
| Managing half the estate | Nobody can tell which half is managed, so nobody trusts either | State a boundary out loud, then import or delete what falls outside it |
| Treating `apply` as the interesting command | Changes happen before anybody has read them | `plan` is where the thinking happens; review the plan, then apply |
| Forgetting that resources created outside are invisible | They never appear in a plan, are never destroyed, and accrue cost | Compare `terraform state list` with the provider's own inventory |
| Assuming IaC removes the need to understand the cloud | The configuration is rejected and the error means nothing to you | It describes cloud resources — you still need to know what a subnet is |
| Running `apply` without reading the plan | A hand-resized production database is quietly shrunk back | Read the `~` and `-` lines every time; treat a surprise plan as an incident |

## Practice

Your configuration declares a database with 20 GB of storage. Last month a
colleague resized it to 100 GB in the console because it filled up. Nobody
changed the code. What does the next `terraform plan` say, and what should you
do?

The plan says `~ update in-place` and proposes taking the storage **back down to
20 GB** — because the configuration is the source of truth and reality no longer
matches it. Run `apply` without reading the plan and you shrink a production
database that filled up for a reason.

What to do is a process answer rather than a technical one. The colleague's
change was almost certainly correct, so the fix is to **put 100 GB in the code**,
commit it, and let the next plan report no changes. Then ask why the change was
made by hand: if the answer is "the pipeline takes too long" or "I did not have
access", that is the actual problem, and it will produce the same incident again
next month.

The habit this suggests is running `terraform plan` on a schedule and alerting
when it is not empty. A non-empty plan that nobody requested is the clearest
drift signal you can get, and it finds this kind of thing within a day rather
than at the next deploy.

:::keypoints
- Infrastructure as code makes infrastructure reviewable, reproducible and recoverable, at the cost of a state file.
- Terraform is declarative: the file says what should exist, so running it twice changes nothing the second time.
- A plan is a three-way comparison — configuration against state, state against reality.
- Drift is any disagreement between those three, and `terraform plan` is how you detect it.
- Resources created outside Terraform are invisible: no plan mentions them and no `destroy` removes them.
- It becomes worth it at the second environment, the second person, or the first time you could not rebuild what you have.
:::
