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

Jenkins is a build server you run on your own machines. You give it a repository
and a file describing the steps, and it runs those steps whenever the code
changes.

That "your own machines" part is the whole reason it still exists. Hosted services
like GitHub Actions are easier, so when a team chooses Jenkins it is almost always
for one of these reasons:

- The build needs **hardware** — a specific device, a graphics card, a phone farm.
- The build needs a **licensed tool** that is tied to a machine.
- The build must reach a **private network** that is not open to the internet.
- The code or data **is not allowed to leave** the company's own servers.

If none of those apply to you, a hosted service will be less work. If one of them
does, Jenkins is the usual answer, and this block teaches the parts you will touch
every day.

## The three pieces

| Piece | What it is | What it does |
| --- | --- | --- |
| **Controller** | The Jenkins server itself | Stores jobs, credentials and build history; serves the web interface; decides what runs where |
| **Agent** | Another machine, connected to the controller | Runs the actual build steps |
| **Executor** | One build slot on an agent | Runs **one** build at a time |

The easiest way to picture it: the controller is the manager, agents are the
workers, and executors are how many jobs each worker can hold at once.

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

**A build never "runs on Jenkins".** It runs on an executor, on an agent. The
controller only decided which one.

## The commands you will actually use

Jenkins is mostly a web interface, but the command line is faster for the things
you repeat. Everything below goes through `jenkins-cli.jar`, which you download
from your own Jenkins at `/jnlpJars/jenkins-cli.jar`.

| Command | What it does |
| --- | --- |
| `who-am-i` | Check that your authentication works |
| `list-jobs` | List the jobs you can see |
| `build JOB -f -v` | Start a build, wait for it, print the log |
| `console JOB` | Print the last build's log |
| `declarative-linter` | Check a Jenkinsfile before you commit it |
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

**Use an API token, not your password.** You generate one in your user page under
*Configure* → *API Token*. A token can be revoked on its own, and it is the only
form that works when the login uses single sign-on.

### Running a build and watching it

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

| Option | Why you want it |
| --- | --- |
| `-f` | **Wait** for the build to finish, and exit non-zero if it fails |
| `-v` | Stream the console log as it happens |
| `-p KEY=VALUE` | Pass a build parameter |
| `-s URL` | Which Jenkins (or set `JENKINS_URL`) |

**Without `-f`, the command returns immediately and always succeeds**, because all
it did was put the build in the queue. That is the mistake to avoid when you call
Jenkins from a script: `-f` is what makes the exit code mean anything.

### Checking a Jenkinsfile before you commit

```bash
$ java -jar jenkins-cli.jar -s "$JENKINS_URL" -auth bhargav:$TOKEN \
    declarative-linter < Jenkinsfile
Errors encountered validating Jenkinsfile:
WorkflowScript: 7: Expected a stage @ line 7, column 9.
           steps {
           ^
```

This is worth wiring into your editor. A Jenkinsfile mistake otherwise costs you a
commit, a push, and a failed build to discover.

## Why it works — executors are what you are really buying

Here is the question every team gets wrong at least once: *builds are slow, should
we buy a bigger machine?* Usually no. Builds are not slow, they are **waiting**.

A build that takes 9 minutes but sits in the queue for 20 feels like a 29-minute
build. Adding CPU does nothing for the 20. Adding executors does.

Let's measure it. Fourteen builds arrive through one busy hour, each takes 9
minutes, and we try five different executor counts:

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

**Read the last four lines.** The first executor you add saves half an hour of
average wait. The second pair saves 8.6 minutes. **Everything after four
executors saves exactly nothing** — not "a little", nothing, because by then the
queue is already empty every time a build arrives.

That is the shape of every executor decision, and the saturation point is far
lower than people guess. Fourteen builds an hour were fully served by four
executors. Past that point the only way to make builds faster is to make the
build itself faster: cache dependencies, run tests in parallel, stop rebuilding
what did not change.

**Notice also what never improves.** "All done" barely moves from 65 minutes to
61 — because with 14 builds arriving over 52 minutes and the last one needing 9
minutes of its own, the hour was always going to end around then. Extra executors
fix *waiting*, not *total throughput time*. If someone promises you a faster
nightly by adding executors, that is the number to ask them about.

**The practical rule:** start with roughly 2 executors per CPU core on an agent,
watch the queue in Jenkins under *Build Executor Status*, and add executors only
while builds are visibly waiting. If the queue is usually empty and builds are
still slow, the problem is inside the build.

## Where builds should run

**Set the controller to 0 executors.** This is the first thing to change on a new
Jenkins, and the reason is worth understanding:

- A build running on the controller can **read the controller's disk** — which is
  where every credential, every job configuration and every build history lives.
- A build that eats all the memory takes **the web interface** down with it.
- A build that fills the disk takes **Jenkins** down with it.

Agents exist so that a badly behaved build only damages a machine you can throw
away. On a controller with 0 executors, `agent any` simply cannot pick it.

| Where | Use it for |
| --- | --- |
| Controller, 0 executors | Nothing. This is the goal. |
| A long-lived agent | Normal builds that benefit from a warm cache |
| A container agent | Builds that need a clean, exact environment |
| An on-demand cloud agent | Bursty load you do not want to pay for all day |

## Real-world scenarios

**"Our builds got slow after we hired three people."**

Your build did not change; the arrival rate did. Check *Build Executor Status* for
queue length. If builds are waiting, add executors — as measured above, that is
the cheap fix. If nothing waits, the build itself got slower.

**"Jenkins becomes unresponsive during the nightly build."**

The nightly is running on the controller. Give the controller 0 executors and move
it to an agent. The web interface and the build are competing for the same memory.

**"Our script calls Jenkins and always reports success."**

The `build` command was used without `-f`. It queued the build and exited. Add
`-f` so the command waits and the exit code reflects the result.

**"One team's builds block everyone else's."**

All builds are competing for one pool. Either add executors, or label the agents
and give that team its own, which is page
[Agents, labels and workspaces](/devops/jenkins-agents-and-labels/).

**"We have 16 executors and builds still take half an hour."**

Then the wait is near zero and the build is genuinely 30 minutes. More executors
cannot help. Look at what the build spends its time on — dependency installs are
usually the top of the list.

**"Should we run Jenkins in a container?"**

Yes, for the controller, as long as the home directory is on a volume that
survives restarts. Everything Jenkins knows — jobs, credentials, history — lives in
that directory, so losing it loses the server.

## Common mistakes

**Leaving executors on the controller.** Every build then has access to every
credential, and one runaway build takes down the interface.

**Buying a bigger machine when builds are queuing.** Measure wait separately from
runtime; they have different fixes.

**Using your password instead of an API token.** Tokens can be revoked
individually and work with single sign-on.

**Calling `build` without `-f` from a script.** The exit code means nothing.

**Clicking jobs together in the interface.** Put the pipeline in a `Jenkinsfile`
so it is reviewed and branched with the code.

**Installing plugins casually.** Each one is a thing that can break your next
upgrade.

**Keeping Jenkins home on a container's writable layer.** A restart loses the
whole server.

## Practice

Your Jenkins has one agent with 2 executors. Builds take 9 minutes. The team
complains that builds "take half an hour". You check *Build Executor Status* and
see 5 builds queued. What is actually wrong, and what do you change?

**The build is 9 minutes; the wait is the other 20.** Five builds queued against 2
executors means the next build to arrive sits behind roughly two and a half build
cycles before it even starts. The team is reporting the total — wait plus runtime
— and they are right that it is half an hour. They are just wrong about which part
is the build.

**Add executors, not CPU.** In the measurement above, the same workload at 2
executors waited 8.6 minutes on average and at 4 executors waited **zero** — the
queue drains between arrivals instead of growing through the hour. That is a
number in a text field on the agent's configuration page, not a purchase.

**Then stop and measure again.** If the queue is empty afterwards and builds are
still 9 minutes, you have hit the point where more executors do nothing — and the
next improvement has to come from the build itself. Caching the dependency install
is almost always the largest single win, and it costs nothing to try.
