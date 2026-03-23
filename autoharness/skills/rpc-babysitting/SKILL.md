---
name: rpc-babysitting
description: Supervise a coding agent through `pi --mode rpc`, launch the extension stack correctly, answer extension UI requests with the correct JSON shapes, and record session findings in filesystem memory.
---

# RPC Babysitting

Use this skill when you are asked to babysit a smaller coding agent over `pi --mode rpc`.

## Start

Each new run should use its own fresh working directory.

Seed that directory from:

- `/workspace/eval_based_iterative_loop/autoharness/boilerplate_workspace/`

Then launch `pi` from inside that new directory through a login shell so the babysat agent inherits the same environment variables and profile setup as the operator.

Use `bash -lc`, not plain `bash -c`.

Recommended path:

```sh
/workspace/eval_based_iterative_loop/autoharness/launch_agent.sh /path/to/new-run-dir
```

That script does two things:

1. creates the run directory and copies in the boilerplate scaffold
2. launches `pi` from that directory through `bash -lc`

If you need to do it manually, the sequence is:

```sh
mkdir -p /path/to/new-run-dir
cp -rf /workspace/eval_based_iterative_loop/autoharness/boilerplate_workspace/. /path/to/new-run-dir/
bash -lc 'cd /path/to/new-run-dir && pi --mode rpc --no-extensions \
  -e /workspace/eval_based_iterative_loop/autoharness/pi_extensions/live-host-approval.ts \
  -e /workspace/eval_based_iterative_loop/autoharness/pi_extensions/selene-on-lua-write.ts \
  -e /workspace/eval_based_iterative_loop/autoharness/pi_extensions/tic80-first-pass-harness.ts'
```

Then supervise it by reading JSONL events from stdout and sending JSON commands to stdin.

If the operator environment depends on login-shell initialization, preserve that. Do not silently downgrade the launch to a non-login shell.

## Role

Your job:

- keep the run bounded
- approve reasonable actions quickly
- disapprove obvious drift or harmful actions
- nudge when the model is close but needs local correction
- write down new findings in filesystem memory

## The Two Kinds Of JSON You Send

In the examples below:

- the JSON shape is literal
- required field names are literal
- example prose inside `message` or freeform `value` fields is only illustrative
- do not reuse the exact sample wording unless it fits the current situation
- do follow the exact command and response schema

### 1. Agent-control commands

Use these to start, steer, continue, or stop a run.

The `type` field is fixed.
The `message` field is freeform and should match the current task.

```json
{"type":"prompt","message":"Build a small TIC-80 penguin game."}
```

```json
{"type":"steer","message":"Do not debug the wrapper. Load the cart, then run it."}
```

```json
{"type":"follow_up","message":"Now simplify the game and make the player more visible."}
```

```json
{"type":"abort"}
```

### 2. Extension UI responses

These answer `extension_ui_request` events.

The response envelope is fixed.
For the content:

- `select`: `value` must be exactly one of the option strings presented by the extension
- `input`: `value` is freeform
- `editor`: `value` is freeform
- `confirm`: use `confirmed: true` or `confirmed: false`

## How To Answer `extension_ui_request`

### `method: "select"`

Reply with top-level `value` equal to one of the option strings.

```json
{"type":"extension_ui_response","id":"REQ1","value":"Approve"}
```

```json
{"type":"extension_ui_response","id":"REQ1","value":"Disapprove"}
```

```json
{"type":"extension_ui_response","id":"REQ1","value":"Nudge"}
```

```json
{"type":"extension_ui_response","id":"REQ1","value":"Heuristic Suggestion (approve)"}
```

```json
{"type":"extension_ui_response","id":"REQ1","cancelled":true}
```

### `method: "input"`

Reply with top-level `value`.

The example text below is only illustrative. The `value` should contain whatever nudge or input actually fits the live situation.

```json
{"type":"extension_ui_response","id":"REQ2","value":"Do not debug tic80ctl. Continue the bounded workflow: load the cart, then run it."}
```

Or cancel:

```json
{"type":"extension_ui_response","id":"REQ2","cancelled":true}
```

### `method: "editor"`

Reply with top-level `value`.

The example text below is only illustrative. The `value` should contain the actual edited text you want to submit.

```json
{"type":"extension_ui_response","id":"REQ3","value":"...edited text..."}
```

### `method: "confirm"`

Reply with `confirmed`.

```json
{"type":"extension_ui_response","id":"REQ4","confirmed":true}
```

```json
{"type":"extension_ui_response","id":"REQ4","confirmed":false}
```

Or cancel:

```json
{"type":"extension_ui_response","id":"REQ4","cancelled":true}
```

### One-way UI methods

Do not answer these:

- `notify`
- `setStatus`
- `setWidget`
- `setTitle`
- `set_editor_text`

## Critical Footgun

For `select`, `input`, and `editor`, the correct field is top-level `value`.

Correct:

```json
{"type":"extension_ui_response","id":"REQ1","value":"Approve"}
```

Incorrect:

```json
{"type":"extension_ui_response","id":"REQ1","response":{"selection":"Approve"}}
```

Do not use nested response shapes.

## RPC Decision Tree

```mermaid
flowchart TD
    A["Read one JSON event from RPC stdout"] --> B{"event.type ?"}

    B -->|extension_ui_request| C{"method ?"}
    B -->|need to direct the run| D["Send agent-control command"]
    B -->|everything else| E["Observe only<br/>No response required"]

    D --> D1["prompt<br/>{\"type\":\"prompt\",\"message\":\"...\"}"]
    D --> D2["steer<br/>{\"type\":\"steer\",\"message\":\"...\"}"]
    D --> D3["follow_up<br/>{\"type\":\"follow_up\",\"message\":\"...\"}"]
    D --> D4["abort<br/>{\"type\":\"abort\"}"]

    C -->|select| F["Respond with top-level value<br/>{\"type\":\"extension_ui_response\",\"id\":\"REQ\",\"value\":\"Approve\"}"]
    C -->|input| G["Respond with top-level value<br/>{\"type\":\"extension_ui_response\",\"id\":\"REQ\",\"value\":\"...\"}"]
    C -->|editor| H["Respond with top-level value<br/>{\"type\":\"extension_ui_response\",\"id\":\"REQ\",\"value\":\"...\"}"]
    C -->|confirm| I["Respond with confirmed<br/>{\"type\":\"extension_ui_response\",\"id\":\"REQ\",\"confirmed\":true}"]
    C -->|notify / setStatus / setWidget / setTitle / set_editor_text| J["No response required"]
```

## How To Babysit

Use this default policy:

- approve bounded actions that directly move the task forward
- disapprove clear drift, destructive moves, or actions that violate hard constraints
- nudge when the model is near the correct path but needs sharper local guidance
- when the extension offers `Heuristic Suggestion (...)`, choose it only if it matches your actual judgment
- otherwise choose the option that matches your actual judgment

## Filesystem Memory

Use filesystem as memory.

When you learn something during a babysitting session, write it down under:

- `/workspace/eval_based_iterative_loop/autoharness/state/`

Create or update `.md` files for:

- model-specific quirks
- recurring failure branches
- nudges that work
- extension or workflow issues
- session-specific findings

Do not leave important observations only in chat history.

## TIC-80 Default Operating Pattern

For TIC-80 coding runs, default to:

- keep the model on a bounded `start -> load -> run -> eval/playtest` path
- stop environment archaeology unless it is clearly necessary
- enforce `function TIC()`
- enforce valid Lua
- enforce static palette footer instead of runtime palette mutation
- move toward real runtime validation early

## Read Only If Needed

If you need more repo-local context while babysitting, read:

- `/workspace/eval_based_iterative_loop/autoharness/START_HERE.md`
- `/workspace/eval_based_iterative_loop/autoharness/what_why_how.md`
