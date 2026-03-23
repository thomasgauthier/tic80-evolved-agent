# Autoharness

This repo is a clean handoff for a specific method:

- run a weaker coding model inside `pi --mode rpc`
- supervise it live from a stronger babysitter
- intercept meaningful actions with extensions
- choose `approve`, `disapprove`, `nudge`, or `heuristic suggestion`
- log those choices
- improve the heuristic harness until it agrees with the babysitter more often
- periodically cash that out into real downstream task success

The current proving ground is TIC-80 game creation with `tic80ctl`, but the method is more general than TIC-80.

## Repo Layout

- [what_why_how.md](/workspace/eval_based_iterative_loop/autoharness/what_why_how.md)
  Complete bootstrap for a new engineer.
- [elevator_pitch.md](/workspace/eval_based_iterative_loop/autoharness/elevator_pitch.md)
  Short internal pitch.
- [pi_extensions](/workspace/eval_based_iterative_loop/autoharness/pi_extensions)
  The current extension stack.
- [boilerplate_workspace](/workspace/eval_based_iterative_loop/autoharness/boilerplate_workspace)
  Starter files for a supervised TIC-80 workspace.

## Current Extension Stack

- [live-host-approval.ts](/workspace/eval_based_iterative_loop/autoharness/pi_extensions/live-host-approval.ts)
  Host approval loop, heuristic suggestion, score tracking, and decision logging.
- [selene-on-lua-write.ts](/workspace/eval_based_iterative_loop/autoharness/pi_extensions/selene-on-lua-write.ts)
  Lua lint feedback on writes.
- [tic80-first-pass-harness.ts](/workspace/eval_based_iterative_loop/autoharness/pi_extensions/tic80-first-pass-harness.ts)
  TIC-80-specific guardrails, state tracking, and post-tool guidance.

## Canonical Launch Shape

Use repo-local extension paths, not `.pi/extensions/...`.

```sh
pi --mode rpc --no-extensions \
  -e /workspace/eval_based_iterative_loop/autoharness/pi_extensions/live-host-approval.ts \
  -e /workspace/eval_based_iterative_loop/autoharness/pi_extensions/selene-on-lua-write.ts \
  -e /workspace/eval_based_iterative_loop/autoharness/pi_extensions/tic80-first-pass-harness.ts
```

## Babysitter RPC Rule That Bit Us

When replying to `extension_ui_request` events:

- for `select`, `input`, and `editor`, send top-level `value`
- for `confirm`, send `confirmed`
- do not send nested shapes like `response.selection`

Correct:

```json
{"type":"extension_ui_response","id":"REQ123","value":"Approve"}
```

Incorrect:

```json
{"type":"extension_ui_response","id":"REQ123","response":{"selection":"Approve"}}
```

## Decision Tree

```mermaid
flowchart TD
    A["RPC stdout event arrives"] --> B{"event.type ?"}

    B -->|extension_ui_request| D{"request.method ?"}
    B -->|need to steer run| E["Send agent-control command on stdin"]
    B -->|everything else| C["Observe only<br/>No response required"]

    E --> E1["prompt<br/>{\"type\":\"prompt\",\"message\":\"...\"}"]
    E --> E2["steer<br/>{\"type\":\"steer\",\"message\":\"...\"}"]
    E --> E3["follow_up<br/>{\"type\":\"follow_up\",\"message\":\"...\"}"]
    E --> E4["abort<br/>{\"type\":\"abort\"}"]

    D -->|select| S["Respond with value<br/>{\"type\":\"extension_ui_response\",\"id\":\"REQ\",\"value\":\"Approve\"}"]
    D -->|input| I["Respond with value<br/>{\"type\":\"extension_ui_response\",\"id\":\"REQ\",\"value\":\"...\"}"]
    D -->|editor| ED["Respond with value<br/>{\"type\":\"extension_ui_response\",\"id\":\"REQ\",\"value\":\"...\"}"]
    D -->|confirm| F["Respond with confirmed<br/>{\"type\":\"extension_ui_response\",\"id\":\"REQ\",\"confirmed\":true}"]
    D -->|notify / setStatus / setWidget / setTitle / set_editor_text| O["No response required"]
```
