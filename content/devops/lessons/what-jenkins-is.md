---
title: What Jenkins is — controller, agents and executors
description: Jenkins runs builds on machines you own. How the controller, agents and executors fit together, and how many executors a team actually needs.
kind: lesson
track: devops
block: H · Jenkins
order: 59
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: Jenkins is a build server you host yourself. The controller holds the configuration and the web interface, agents are the machines that run the work, and an executor is one build slot on an agent. The number of executors is what decides how long builds wait in the queue.
faq:
  - question: What is the difference between a controller and an agent?
    answer: The controller stores jobs, credentials and history and serves the web interface. Agents are separate machines that actually run build steps. Running builds on the controller works but makes the interface slow and gives every build access to the controller's disk.
  - question: What is an executor?
    answer: One build slot. An agent with four executors can run four builds at once. Builds beyond that wait in the queue, which is why the executor count, not the agent count, is what you tune first.
  - question: Why would anyone use Jenkins instead of a hosted service?
    answer: Because the build needs something the hosted runners cannot reach — hardware, a licensed tool, a private network, or data that is not allowed to leave. Jenkins is the answer when you must own the machine.
  - question: Do I need to install plugins?
    answer: Pipeline, Git and Credentials Binding are effectively required, and most teams add a handful more. Plugins are also where most Jenkins upgrade pain comes from, so add them deliberately rather than by habit.
  - question: Where do I write the build steps?
    answer: In a file called Jenkinsfile at the root of your repository. Keeping the pipeline in the repository means it is reviewed, versioned and branched with the code, which is the single biggest improvement over clicking jobs together in the interface.
---

Jenkins is a build server that runs on your own machines.

You give it a repository and a file of steps. It runs those steps whenever the
code changes.

On this page you will learn how to:

- tell the controller, an agent and an executor apart
- read a build log and know which machine ran it
- drive Jenkins from the command line with an API token
- work out how many executors a team actually needs
- keep builds off the controller, and why that matters

:::syntax
```bash
java -jar jenkins-cli.jar -s <url> -auth <user>:<token> <command>
```

Every command below is that line with a different `<command>`.
:::

## Why pick Jenkins?

Hosted services like GitHub Actions are easier. Teams choose Jenkins when they
have to own the machine:

- The build needs **hardware** — a device, a graphics card, a phone farm.
- The build needs a **licensed tool** tied to one machine.
- The build must reach a **private network**.
- The code **is not allowed to leave** the company's servers.

If none of those apply, use a hosted service. It is less work.

## The three pieces

| Piece | What it is | What it does |
| --- | --- | --- |
| **Controller** | The Jenkins server | Stores jobs, credentials and history. Serves the web page. |
| **Agent** | Another machine | Runs the build steps |
| **Executor** | One build slot on an agent | Runs **one** build at a time |

Think of it as a workplace:

- The controller is the manager.
- Agents are the workers.
- Executors are how many jobs each worker can hold.

```text
                    ┌──────────────┐
                    │  Controller  │   jobs, credentials, history, web UI
                    └──────┬───────┘
                           │
            ┌──────────────┼──────────────┐
            │              │              │
     ┌──────┴─────┐  ┌─────┴──────┐  ┌───┴────────┐
     │  agent-1   │  │  agent-2   │  │  agent-mac │
     │ linux      │  │ linux      │  │ macos      │
     │ 4 executors│  │ 4 executors│  │ 2 executors│
     └────────────┘  └────────────┘  └────────────┘
```

:::note
A build never "runs on Jenkins". It runs on an executor, on an agent. The
controller only chose which one.
:::

## The commands

Jenkins is mostly a web page. The command line is faster for things you repeat.

Download the tool from your own Jenkins at `/jnlpJars/jenkins-cli.jar`.

| Command | What it does |
| --- | --- |
| `who-am-i` | Check your login works |
| `list-jobs` | List the jobs you can see |
| `build JOB -f -v` | Start a build, wait, print the log |
| `console JOB` | Print the last build's log |
| `declarative-linter` | Check a Jenkinsfile before committing |
| `safe-restart` | Restart once running builds finish |
| `groovy =` | Run a Groovy script on the controller |

### Setting it up once

```bash
$ export JENKINS_URL=https://ci.example.com/
$ curl -sO "$JENKINS_URL/jnlpJars/jenkins-cli.jar"

$ java -jar jenkins-cli.jar -s "$JENKINS_URL" -auth bhargav:$TOKEN who-am-i
Authenticated as: bhargav
Authorities:
  authenticated
  developers
```

:::tip
Authenticate with an API token, not your password. Create one in your user page
under *Configure* → *API Token*. A token can be revoked on its own, and it is the
only thing that works with single sign-on.
:::

### Running a build

```bash
$ java -jar jenkins-cli.jar -s "$JENKINS_URL" -auth bhargav:$TOKEN \
    build shop-api/main -f -v
Started shop-api/main #184
[Pipeline] Start of Pipeline
[Pipeline] stage (Build)
+ npm ci
added 412 packages in 9s
[Pipeline] stage (Test)
+ npm test
Tests: 418 passed, 418 total
[Pipeline] End of Pipeline
Finished: SUCCESS
Completed shop-api/main #184 : SUCCESS
```

| Option | Why |
| --- | --- |
| `-f` | **Wait** for the build, and fail if it fails |
| `-v` | Show the log as it happens |
| `-p KEY=VALUE` | Pass a build parameter |
| `-s URL` | Which Jenkins |

:::warning
Never leave out `-f` in a script. Without it the command queues the build and
exits, so it always succeeds — even when the build fails.
:::

### Checking a Jenkinsfile

```bash
$ java -jar jenkins-cli.jar -s "$JENKINS_URL" -auth bhargav:$TOKEN \
    declarative-linter < Jenkinsfile
Errors encountered validating Jenkinsfile:
WorkflowScript: 7: Expected a stage @ line 7, column 9.
           steps {
           ^
```

:::tip
Wire the linter into your editor. Otherwise a typo costs you a commit, a push and
a failed build to find.
:::

## Why it works

Every team asks this once: *builds are slow, should we buy a bigger machine?*

Usually no. Builds are not slow. They are **waiting**.

A 9-minute build that waits 20 minutes feels like a 29-minute build. More CPU does
nothing for the 20. More executors do.

Here are 14 builds arriving through one busy hour:

```python
# Fourteen builds arrive during one busy hour, at these minutes past the hour.
arrivals = [0, 2, 3, 7, 11, 12, 15, 18, 22, 25, 31, 33, 40, 52]
build_minutes = 9

def simulate(executors):
    """Jenkins hands each queued build to the first free executor."""
    free_at = [0] * executors     # when each executor becomes available
    waits = []
    for arrived in arrivals:
        slot = min(range(executors), key=lambda i: free_at[i])
        started = max(arrived, free_at[slot])
        waits.append(started - arrived)
        free_at[slot] = started + build_minutes
    return waits, max(free_at)

print(f"{len(arrivals)} builds, {build_minutes} minutes each")
print()
print(f"{'executors':>9}  {'avg wait':>8}  {'worst wait':>10}  {'all done':>8}  what the team feels")
print("-" * 76)

for executors in (1, 2, 4, 8, 16):
    waits, done = simulate(executors)
    avg = sum(waits) / len(waits)
    worst = max(waits)
    # A build "feels" like its wait plus its runtime.
    felt = avg + build_minutes
    if worst == 0:
        feeling = "instant -- never queues"
    elif felt < build_minutes * 1.5:
        feeling = f"fine: feels like {felt:.0f} minutes"
    else:
        feeling = f"slow: feels like {felt:.0f} minutes"
    print(f"{executors:>9}  {avg:>7.1f}m  {worst:>9}m  {done:>7}m  {feeling}")

print()
# The thing worth noticing: where the money stops helping.
for a, b in ((1, 2), (2, 4), (4, 8), (8, 16)):
    gain = sum(simulate(a)[0]) / len(arrivals) - sum(simulate(b)[0]) / len(arrivals)
    print(f"  {a:>2} -> {b:<2} executors saves {gain:>5.1f} minutes of average wait")
```

```output
14 builds, 9 minutes each

executors  avg wait  worst wait  all done  what the team feels
----------------------------------------------------------------------------
        1     39.1m         68m      126m  slow: feels like 48 minutes
        2      8.6m         14m       65m  slow: feels like 18 minutes
        4      0.0m          0m       61m  instant -- never queues
        8      0.0m          0m       61m  instant -- never queues
       16      0.0m          0m       61m  instant -- never queues

   1 -> 2  executors saves  30.5 minutes of average wait
   2 -> 4  executors saves   8.6 minutes of average wait
   4 -> 8  executors saves   0.0 minutes of average wait
   8 -> 16 executors saves   0.0 minutes of average wait
```

Read the last four lines.

| Change | Saves |
| --- | --- |
| 1 → 2 executors | **30.5 minutes** of average wait |
| 2 → 4 executors | 8.6 minutes |
| 4 → 8 executors | **nothing** |
| 8 → 16 executors | **nothing** |

:::note
Everything past four executors saves exactly zero. Not "a little" — zero. By then
the queue is already empty whenever a build arrives, and the saturation point is
lower than people guess: fourteen builds an hour were fully served by four.
:::

After that, the only way to speed things up is to make the build itself faster —
cache dependencies, run tests in parallel, stop rebuilding what did not change.

### What never improves

Look at "all done". It barely moves: 65 minutes down to 61.

The last build arrives at minute 52 and takes 9 minutes. The hour was always going
to end around then.

:::note
Extra executors fix waiting, not total time. If somebody promises a faster nightly
by adding executors, "all done" is the number to ask about.
:::

:::tip
A practical starting point is about 2 executors per CPU core. Then watch *Build
Executor Status* and add more only while builds are visibly queuing.
:::

## Where builds should run

Set the controller to 0 executors. Do this first on any new Jenkins.

:::warning
A build on the controller can read the controller's disk — where every credential
and job config lives. A build that eats all the memory takes the web page down
with it, and one that fills the disk takes Jenkins down with it. Agents exist so
a bad build only damages a machine you can throw away.
:::

| Where | Use it for |
| --- | --- |
| Controller, 0 executors | Nothing. That is the goal. |
| A long-lived agent | Normal builds that want a warm cache |
| A container agent | Builds needing a clean, exact environment |
| An on-demand cloud agent | Busy periods you do not want to pay for all day |

## Real-world scenarios

**"Builds got slow after we hired three people."**

The build did not change. The arrival rate did. Check the queue length — if builds
are waiting, add executors.

**"Jenkins freezes during the nightly build."**

The nightly is running on the controller. Give the controller 0 executors.

**"Our script calls Jenkins and always reports success."**

No `-f`. It queued the build and exited.

**"One team's builds block everyone else."**

Everyone shares one pool. Add executors, or label the agents and give that team
its own — see [Agents, labels and workspaces](/devops/jenkins-agents-and-labels/).

**"We have 16 executors and builds still take half an hour."**

Then the wait is zero and the build really is 30 minutes. More executors cannot
help. Look at the dependency install first.

**"Should we run Jenkins in a container?"**

Yes, as long as the home directory is on a volume that survives restarts. Lose
that directory and you lose the whole server.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Leaving executors on the controller | Every build can read every credential and job config | Set the controller to 0 executors |
| Buying a bigger machine while builds queue | The wait is unchanged, because CPU was never the problem | Measure wait and runtime separately, then add executors |
| Using your password instead of an API token | It cannot be revoked on its own, and fails under single sign-on | Create a token under *Configure* → *API Token* |
| `build JOB` without `-f` from a script | The build is queued, the command exits 0, failures go unnoticed | `build JOB -f -v` |
| Clicking jobs together in the web page | Nothing is reviewed, versioned or branched with the code | Write a `Jenkinsfile` in the repository |
| Installing plugins casually | Each one is another thing that can break the next upgrade | Add them deliberately, and remove what you stopped using |
| Keeping Jenkins home inside the container | A restart loses jobs, credentials and history | Put the home directory on a volume that survives restarts |
| Adding executors to speed up a nightly | Total time barely moves — only the queue shortens | Make the build faster: cache dependencies, parallelise tests |

## Practice

Your Jenkins has one agent with 2 executors. Builds take 9 minutes.

The team says builds "take half an hour". You check and see 5 builds queued.

What is wrong?

**The build is 9 minutes. The wait is the other 20.**

Five builds queued against 2 executors means the next build sits through about two
and a half build cycles before it even starts.

The team is right about the total. They are wrong about which part is the build.

**Add executors, not CPU.** In the measurement above, the same workload waited 8.6
minutes at 2 executors and **zero** at 4.

That is a number in a text field on the agent's config page. Not a purchase.

**Then measure again.** If the queue is empty and builds are still 9 minutes, you
have hit the point where executors stop helping. Caching the dependency install is
usually the next biggest win.

:::keypoints
- The controller holds jobs, credentials and history; agents run the work; an executor is one build slot.
- A build never runs "on Jenkins" — it runs on an executor, on an agent the controller picked.
- Slow builds are usually **queuing**. Measure wait and runtime separately before buying hardware.
- Extra executors remove waiting, not runtime, and stop helping once the queue is empty.
- Give the controller **0 executors**: a build there can read every credential it stores.
- Authenticate with an API token, and never call `build` without `-f` from a script.
:::
