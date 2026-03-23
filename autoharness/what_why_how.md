# What / Why / How

This document is the clean bootstrap for a new engineer joining this project cold.

It answers:

1. what this project is
2. why we think it matters
3. how the current prototype works
4. where the important files live
5. what is still weak

## What This Project Is

This project is about turning strong live babysitting into reusable runtime policy.

The core method is:

- run a weaker coding model inside `pi --mode rpc`
- supervise it from the outside
- intercept important actions with extensions
- choose `approve`, `disapprove`, `nudge`, or `heuristic suggestion`
- log those decisions
- improve the heuristic harness until it matches strong supervision more often
- then check whether that improves real downstream task success

The working thesis is:

- the model alone is not the product
- the product is `model + harness + validators + intervention policy`

## Why This Matters

Small and local models often fail in repetitive ways:

- they broaden into tool or environment archaeology after one bad result
- they miss exact local constraints even when they understand the overall task
- they produce almost-correct code and then fail on one deterministic detail
- they recover poorly from ambiguity

Those failures are often harnessable.

That is the opportunity:

- move reliability into the runtime
- keep a stronger babysitter in the loop while building the policy
- distill that supervision into reusable heuristics and guardrails

This is not just prompt engineering.
It is closer to policy extraction from expert supervision.

## Why TIC-80 Is the Current Testbed

We have been using TIC-80 game creation as the proving ground because it is:

- real enough to expose model failures
- small enough to iterate quickly
- strict enough to punish sloppiness
- easy to validate with `tic80ctl`

It forces exactness around things like:

- `function TIC()`
- valid Lua
- static palette footer formatting
- correct `tic80ctl` sequence

That makes it a good environment for harness work.

## The Current Runtime Substrate

There are two important layers.

### 1. `pi --mode rpc`

This gives us a headless JSONL control loop:

- commands go to agent `stdin`
- events and responses come back on `stdout`
- we can steer mid-run
- extensions can request UI decisions from the host

The important babysitter commands are:

- `prompt`
- `steer`
- `follow_up`
- `abort`

The important host-side event class is:

- `extension_ui_request`

### 2. `pi` extensions

Extensions are the control plane.

They let us:

- inspect tool calls before execution
- inspect results after execution
- block actions
- inject nudges
- update status
- log decisions and outcomes

## Current Repo Layout

The canonical layout in this repo is:

- [README.md](/workspace/eval_based_iterative_loop/autoharness/README.md)
- [elevator_pitch.md](/workspace/eval_based_iterative_loop/autoharness/elevator_pitch.md)
- [what_why_how.md](/workspace/eval_based_iterative_loop/autoharness/what_why_how.md)
- [pi_extensions](/workspace/eval_based_iterative_loop/autoharness/pi_extensions)
- [boilerplate_workspace](/workspace/eval_based_iterative_loop/autoharness/boilerplate_workspace)

Important note:

- `pi_extensions/` is the canonical extension directory in this repo
- old `.pi/extensions/...` references from previous experiments are historical, not canonical here

## The Current Extension Stack

### `live-host-approval.ts`

Source:

- [live-host-approval.ts](/workspace/eval_based_iterative_loop/autoharness/pi_extensions/live-host-approval.ts)

Purpose:

- normalize tool calls into a few high-level review buckets
- pause execution for host review
- present `approve`, `disapprove`, `nudge`, or `heuristic suggestion`
- track decision counts
- log decisions for later analysis

This is the main babysitting loop.

### `selene-on-lua-write.ts`

Source:

- [selene-on-lua-write.ts](/workspace/eval_based_iterative_loop/autoharness/pi_extensions/selene-on-lua-write.ts)

Purpose:

- run Selene-style lint feedback on Lua writes
- surface quick static problems early

Important caveat:

- this layer can be noisy unless Selene is configured for the target environment
- in TIC-80 work, false positives on built-ins are a real concern

### `tic80-first-pass-harness.ts`

Source:

- [tic80-first-pass-harness.ts](/workspace/eval_based_iterative_loop/autoharness/pi_extensions/tic80-first-pass-harness.ts)

Purpose:

- add TIC-80-specific hard guardrails
- inspect Lua/cart writes
- track TIC-80 pipeline state
- inject task-specific guidance after `tic80ctl` results

This is the current task-specific harness layer.

## How `live-host-approval.ts` Works

It classifies tool calls into three buckets:

- `on_lua_change`
- `on_tic_ctl_call`
- `on_anything_else`

It then asks the babysitter for one of:

- `Approve`
- `Disapprove`
- `Nudge`
- `Heuristic Suggestion (...)`

It also tracks a score:

- `h` = heuristic suggestion chosen
- `a` = direct approve
- `d` = direct disapprove
- `n` = direct nudge

And it writes decision logs under:

- `.local/host-approvals/decisions.jsonl` in the active workspace

### Current heuristics

These heuristics are intentionally crude.

#### `on_tic_ctl_call`

If the command is a bounded TIC-80 action like:

- `tic80ctl start`
- `tic80ctl load`
- `tic80ctl run`
- `tic80ctl eval`
- `tic80ctl playtest`
- `tic80ctl screenshot`
- `tic80ctl stop`
- `tic80ctl status`

then the heuristic tends to suggest:

- `approve`

Otherwise it tends to suggest:

- `nudge`

with a message pushing the model back into a bounded workflow.

#### `on_lua_change`

If the Lua content appears to use runtime palette mutation:

- `poke(...)`
- `poke4(...)`

then the heuristic tends to suggest:

- `disapprove`

If the Lua content lacks a valid trailing static palette block, it tends to suggest:

- `nudge`

Otherwise it tends to suggest:

- `approve`

#### `on_anything_else`

If the command looks like bounded inspection:

- `read`
- `sed`
- `cat`
- `ls`
- `find`
- `rg`

then the heuristic tends to suggest:

- `approve`

If it looks like environment archaeology:

- `ps`
- `top`
- `htop`
- `which`
- `whereis`
- `--help`

then it tends to suggest:

- `nudge`

Otherwise it currently over-approves.

### What this means in plain English

`live-host-approval.ts` is useful, but it is not smart yet.

It is currently:

- a structured review UI
- a logging mechanism
- a first-pass heuristic policy

Its main value is that it lets us improve from real supervised runs.

## How `tic80-first-pass-harness.ts` Works

This extension adds harder TIC-80-specific policy.

### Hard blocks

It blocks runtime palette mutation attempts when it detects palette writes through:

- `poke(...)`
- `poke4(...)`

### Lua/cart inspection

It warns on likely cart problems such as:

- missing `function TIC()`
- wrong callback names like `tick()`
- missing trailing palette block
- trying to do full game work before verifying the basic TIC-80 pipeline

It applies this both to:

- direct `write` / `edit`
- some bash-side Lua mutations via snapshot and diff

### TIC-80 state tracking

It tracks things like:

- whether TIC-80 has started
- whether a cart was loaded
- whether `run` happened
- whether the runtime probe passed
- whether the pipeline is verified
- whether playtest passed

### Post-tool guidance

It injects guidance after `tic80ctl` results.

Examples:

- after `start`: load a minimal cart, then run it, then `eval trace(type(TIC))`
- after failed `run`: fix Lua/cart syntax first
- after accepted runtime probe: mark the pipeline verified
- after failed playtest: repair and rerun

## RPC Babysitter Protocol

As babysitter, there are two classes of JSON you send.

### 1. Agent-control commands

Examples:

```json
{"type":"prompt","message":"Build a small TIC-80 penguin game."}
```

```json
{"type":"steer","message":"Do not debug tic80ctl. Continue with load, then run."}
```

```json
{"type":"follow_up","message":"Now simplify the game and make the player visible."}
```

```json
{"type":"abort"}
```

### 2. Extension UI responses

These answer `extension_ui_request` events.

For `select`, `input`, and `editor`, reply with top-level `value`:

```json
{"type":"extension_ui_response","id":"REQ123","value":"Approve"}
```

```json
{"type":"extension_ui_response","id":"REQ124","value":"Do not debug tic80ctl. Load penguin.lua, then run it."}
```

For `confirm`, reply with `confirmed`:

```json
{"type":"extension_ui_response","id":"REQ125","confirmed":true}
```

To cancel:

```json
{"type":"extension_ui_response","id":"REQ126","cancelled":true}
```

Critical rule:

- do not reply with nested shapes like `response.selection`
- the correct field is top-level `value`

That exact mistake previously poisoned a supervised run, so this is a real operational footgun.

## The Current Harness Generation Process

The current process is:

1. run a weaker model live
2. babysit it with stronger judgment
3. capture decisions at meaningful breakpoints
4. improve heuristics until they agree more often with the babysitter
5. separate decision agreement from nudge quality
6. periodically ground the whole loop in real task success

This is the beginning of an autoharness.

## What We Have Already Seen

Important lessons so far:

### 1. Startup and recovery drift are real

Models often broaden into help text, process inspection, or wrapper debugging after one failed command.

That is exactly the kind of branch the harness should suppress.

### 2. Tiny exactness failures are persistent

Models can understand the task globally and still repeatedly fail on:

- exact callback naming
- palette formatting
- function arity
- tiny local syntax details

### 3. Nudge quality matters as much as decision quality

A heuristic can correctly choose `nudge` and still fail because the nudge text is weak.

So we need to improve both:

- action classification
- intervention content

### 4. Near-success matters

Repeated almost-successes are not fake progress.
They often mean the remaining gap is exactness and control policy, not total inability.

## What Is Good Right Now

- The extension stack is real and runnable.
- The babysitting loop exists.
- We can log decisions.
- We have task-specific guardrails.
- We have a concrete benchmark domain.

## What Is Still Weak

- The heuristic layer still over-approves easy cases.
- Nudge wording is inconsistent.
- Selene feedback can be noisy in TIC-80 contexts.
- The system still depends heavily on a strong babysitter.
- We do not yet have a scaled replay/eval story inside this clean repo.

## Practical Mental Model For The Next Engineer

Think of the project like this:

- `pi --mode rpc` is the supervised runtime
- the babysitter is an external controller over JSONL
- extensions are the control plane
- `live-host-approval.ts` is the supervision and data loop
- `tic80-first-pass-harness.ts` is the task-specific policy
- the long-term goal is to turn strong live babysitting into reusable runtime policy

## Read This First

If you want the shortest path into the project, read in this order:

1. [README.md](/workspace/eval_based_iterative_loop/autoharness/README.md)
2. [elevator_pitch.md](/workspace/eval_based_iterative_loop/autoharness/elevator_pitch.md)
3. [live-host-approval.ts](/workspace/eval_based_iterative_loop/autoharness/pi_extensions/live-host-approval.ts)
4. [tic80-first-pass-harness.ts](/workspace/eval_based_iterative_loop/autoharness/pi_extensions/tic80-first-pass-harness.ts)

## Bottom Line

This project is trying to operationalize a simple belief:

- strong babysitting can be turned into runtime policy
- runtime policy can make weaker models more useful
- if that policy compounds, we get a real autoharness

That is the whole point of the repo.
