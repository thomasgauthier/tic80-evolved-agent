Here we use RLM to compare a competent agent trace (GPT 5.4 medium with pi) to a "shitty" one (Qwen 3.5 9B Q8 with pi)



relevant bits:

```
Q: why is @competent_agent.jsonl good?
A: ### Analysis of why this workflow is "Good":

**1. Efficient Tooling (tic80ctl):**
The "Good first-use sequence" (start -> load -> run -> eval) is effective because it provides immediate confirmation that the live TIC-80 session and the Lua runtime are active before deeper work begins.

**2. Robust Development Habits:**
- **External Editor Flow:** By saving as a `.lua` script, the agent can use a powerful editor for code while maintaining TIC-80's built-in editors for assets (sprites, SFX), avoiding the "syncing" headaches of manual data entry.
- **Reload-Friendly Pattern:** Using `_G.state` to preserve variables during `resume reload` allows for fixing bugs at runtime without restarting the entire game, which is high-signal for rapid iteration.

**3. Intentional Testing (Playtest Episodes):**
As defined in the `scripted_playtest_guide.md`, playtests are "good" because they:
- Provide a **deterministic input timeline**.
- Create **bounded experiments** rather than aimless simulation.
- Generate **stable evidence** (logs, console output, and screenshots) that allow an agent or human to compare revisions accurately.

**4. Visual Verification (The GIF Step):**
The process of capturing 180+ frames and assembling them into a `telescope.gif` is a "good" autonomous practice because:
- It **verifies playability** from start to finish as requested in the prompt.
- It provides a **condensed artifact** of the entire gameplay loop, proving the game isn't just a static screen but a functional 'Telescope' themed experience.

Based on the provided reference materials, the workflow and tools described are considered "good" because they prioritize stability, reproducibility, and efficiency in a development environment. Here is an analysis of why these specific practices are recommended:

### 1. The "Good First-Use Sequence" for `tic80ctl`
The sequence—**start, load, run, eval**—is considered good because it provides an immediate, incremental verification of the development stack.
*   **start:** Establishes a live session.
*   **load/run:** Confirms the cartridge is syntactically correct and can boot.
*   **eval:** Acts as a "quick proof" that the runtime is interactive.
By following this specific order, a developer ensures that the environment is fully functional before committing to complex code changes, reducing time spent troubleshooting basic setup issues.

### 2. "Good Habits" for External Editor Workflow
The workflow encourages using a text-based cart format (`.lua` instead of `.tic`) and keeping one session alive while iterating. These habits are "good" because:
*   **Integrity:** They prevent "split-brain" scenarios where assets are edited in two places at once, which could lead to data loss.
*   **Speed:** TIC-80 automatically detects file saves from external editors. Keeping the session alive allows for near-instant reloading.
*   **Visibility:** Using `trace()` to emit facts to the console while editing externally allows the developer to debug in real-time without constantly switching back to the TIC-80 internal code editor.

### 3. "Scripted Playtest Episodes" as the Preferred Abstraction
Playtest episodes are preferred over manual control calls because they provide **deterministic evidence**.
*   **Reproducibility:** They allow the agent or developer to rerun the exact same route after code changes to ensure no regressions occurred.
*   **Evidence Collection:** Instead of one-off screenshots, an episode creates a structured artifact directory (logs, console output, and frame-by-frame screenshots).
*   **Efficiency:** It is faster to validate complex gameplay logic (like traversal or progression) through an automated script than through repeated manual "pokes" to the live VM.

### 4. The "Good Pattern" for Playtest Scripts
The use of helper functions like `hold` and descriptive `log` labels is considered a standard for robust testing:
*   **Localization:** Descriptive logging (e.g., "reach exit," "jump final gap") makes it easy to localize failures. If a test fails, the developer can look at the log to see exactly which segment of the route was active.
*   **Abstraction:** The `hold` function simplifies the script API, allowing the developer to model "real routes" by holding inputs for specific frame spans. This reduces script complexity and makes the intended player behavior easier to read and modify.
*   **Debug Integration:** By using `DEBUG_MODE` during these episodes, scripts can automatically trigger debug-only rendering (like hitboxes or patrol paths), providing visual proof of the underlying logic.

In the context of the autonomous implementation mode, the assistant's decision to playtest the code and generate a GIF is considered a robust practice for several reasons:

*   **Empirical Validation:** Running a playtest ensures that the code doesn't just pass static analysis or unit tests, but actually functions correctly within the target environment (the TIC-80 console). It confirms that the game logic, rendering, and performance meet expectations.
*   **Visual Proof of Correctness:** Producing a GIF provides "ground truth" evidence of the work. For a visual medium like game development, a GIF captures the dynamic behavior, animations, and transitions that text logs or status codes cannot adequately describe.
*   **Non-Interactivity Management:** Since the assistant operates in an environment where the user cannot see a live screen, the GIF serves as an asynchronous reporting tool. It allows the user (or a supervising process) to audit the's implementation quality at a glance.
*   **Automated Tooling Integration:** The assistant demonstrates high-level proficiency by dynamically installing necessary dependencies (like `Pillow`) via `uv run` to create the artifact without needing a pre-configured environment, making the workflow self-contained and repeatable.
```

```
Q: contrast how competent agent could help out shitty agent do a better job
A: Based on the provided analyses, the agent's performance is characterized by high **procedural compliance** but low **architectural intuition**. It excelled at the "preparation" and "research" phases but suffered a catastrophic collapse in the "execution" and "debugging" phases.

### Contrast of Performance

| **Current Agent Behavior** | **"Better" Agent / Methodology** |
| :--- | :--- |
| **Linear Research:** Spends excessive tokens reading redundant documentation (4+ versions of the same API) before initializing the environment. | **Just-in-Time Research:** Establishes a "Hello World" connection immediately to verify the environment, then consults documentation only as specific needs arise. |
| **Superficial Debugging:** Treats the error `the code is empty` as a command-sequence failure, repeatedly restarting the service with the same parameters. | **First-Principles Debugging:** Analyzes the error as a data-mapping failure. Investigates if the source file meets TIC-80's metadata requirements (headers) or if the `load` command expects a different file format. |
| **Tool Reliance:** Blindly trusts `tic80ctl` and assumes a "success" message from the tool means the internal state of the VM is updated. | **State Verification:** Uses diagnostic commands like `cmd "edit"` or memory inspection to confirm the code actually resides in the VM's RAM after a load. |
| **Document Overload:** Risks context-window overflow by reading low-signal files like licenses and lengthy RAM specs before writing logic. | **Heuristic Extraction:** Uses targeted searches (grep) to find specific implementation details (e.g., palette formats) while keeping the context window clear for code. |

### Handling the "The Code is Empty" Roadblock

The current agent fell into a **"loop of insanity"**—repeating the same `stop -> start -> load` sequence five times, expecting a different result. A more competent agent would have adopted a **diagnostic, first-principles approach** as follows:

1.  **Fault Isolation:** Instead of just checking the file's ASCII integrity with `hexdump`, a better agent would have tested the `load` command with a known-good `.tic` cartridge (if available) to determine if the issue was the **content** (the Lua) or the **carrier** (the `tic80ctl` tool).
2.  **Metadata Hypothesis:** Recognizing that TIC-80 is an emulator for a "fantasy console," a better agent would have inferred that a raw `.lua` file might be rejected if it lacks the standard metadata header (e.g., `-- title:`, `-- script: lua`). It would have attempted to add these headers to see if the "empty code" error persisted.
3.  **Direct Interaction:** Rather than relying solely on the `tic80ctl` abstraction, it would have attempted to use `cmd "inject"` or similar lower-level commands to bypass potential bugs in the `load` wrapper.
4.  **Escalation Logic:** After two failed attempts with the same method, a better agent would have stopped entirely to re-read the specific section of the `tic80_practical_workflow.md` regarding how code is mapped to the RAM, looking for nuances it might have missed during its initial "passive reading" phase.

### Conclusion
The agent showed a high "floor" (it didn't make syntax errors and understood the math) but a low "ceiling" (it lacked the creative troubleshooting skills to escape a technical deadlock). The primary improvement would be a move away from **sequential instruction following** toward **incremental goal-setting**, where environment verification is prioritized over exhaustive documentation reading.
```


relevant files:

- competent agent trace: `competent_agent.jsonl`
- "shitty" agent trace: `shitty_agent.jsonl`