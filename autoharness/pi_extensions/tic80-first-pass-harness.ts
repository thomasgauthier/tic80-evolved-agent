import type { ExtensionAPI, ExtensionContext, ToolCallEvent, ToolResultEvent } from "@mariozechner/pi-coding-agent";
import { lstat, readFile, readdir } from "node:fs/promises";
import path from "node:path";

type NotifyLevel = "info" | "warning" | "error";
type LuaSnapshot = Map<string, string>;
type LuaChange = { path: string; absolutePath: string; kind: "created" | "modified" | "deleted" };

type HarnessState = {
	sessionStarted: boolean;
	minimalCartLoaded: boolean;
	minimalCartRan: boolean;
	gameCartLoaded: boolean;
	gameCartRan: boolean;
	runtimeProbePassed: boolean;
	pipelineVerified: boolean;
	minimalVerificationSuggested: boolean;
	playtestPassed: boolean;
	lastFailureKind?: "startup" | "syntax" | "playtest" | "runtime-probe";
	lastCommand?: string;
	activeCartPath?: string;
	lastLoadedCartPath?: string;
	lastRunCartPath?: string;
	lastPlaytestCommand?: string;
	lastProbeCommand?: string;
	lastLuaPath?: string;
	lastVerifiedCartPath?: string;
};

type LuaInspection = {
	path: string;
	isLikelyCart: boolean;
	warnings: string[];
};

const harnessStates = new Map<string, HarnessState>();
const bashSnapshots = new Map<string, LuaSnapshot>();

const SNAPSHOT_IGNORED_DIRS = new Set([".git", "node_modules", ".pi", ".local", "playtest", "sessions"]);
const MAX_BASH_INSPECT_FILES = 8;

const RUNTIME_PALETTE_PATTERNS = [
	/\bpoke(?:4)?\s*\(\s*(?:0x)?3f[c-f][0-9a-f]\b/i,
	/\bpoke(?:4)?\s*\(\s*16(?:32[0-9]|3[3-7][0-9]|38[0-3])\b/i,
];
const TRAILING_PALETTE_HEADER_PATTERN =
	/\n-- <PALETTE>\n-- 000:[0-9a-fA-F]{96}\n-- <\/PALETTE>\s*$/;
const TIC80_KEYWORDS = /\btic80ctl\b|\bTIC-80\b|\btic80\b|\bplaytest\b|\bpalette\b/i;
const LOAD_SUCCESS_PATTERN = /loaded!/i;
const RUN_HINT_PATTERN = /use RUN command to run it/i;
const SYNTAX_ERROR_PATTERN = /syntax error|expected\b|parse error/i;
const PLAYTEST_FAILURE_PATTERN = /timeout|timed out|failed|failure|error/i;
const PLAYTEST_SUCCESS_PATTERN = /success|passed|complete|completed|win|won/i;
const ACCEPTED_RUNTIME_PROBE_PATTERN = /\btype\s*\(\s*TIC\s*\)|trace\s*\(\s*type\s*\(\s*TIC\s*\)\s*\)/i;
const LIKELY_CART_PATTERN = /-- script:\s*lua\b|function\s+TIC\s*\(/i;
const MINIMAL_CART_PATTERN = /minimal test|pipeline verification|print\s*\(\s*["']OK["']/i;
const LIKELY_CART_FILENAME_PATTERN = /(^|\/)(main|game|cart|minimal|verify|verification|smoke|test)\.lua$/i;
const WRONG_TIC_CALLBACK_PATTERN = /\bfunction\s+(tick|step|update|draw)\s*\(/i;

function createInitialState(): HarnessState {
	return {
		sessionStarted: false,
		minimalCartLoaded: false,
		minimalCartRan: false,
		gameCartLoaded: false,
		gameCartRan: false,
		runtimeProbePassed: false,
		pipelineVerified: false,
		minimalVerificationSuggested: true,
		playtestPassed: false,
	};
}

function getStateKey(ctx: ExtensionContext): string {
	const sessionFile = ctx.sessionManager.getSessionFile?.();
	return sessionFile ?? ctx.cwd;
}

function getState(ctx: ExtensionContext): HarnessState {
	const key = getStateKey(ctx);
	let state = harnessStates.get(key);
	if (!state) {
		state = createInitialState();
		harnessStates.set(key, state);
	}
	return state;
}

function isLuaPath(pathValue: unknown): pathValue is string {
	return typeof pathValue === "string" && pathValue.endsWith(".lua");
}

function normalizeCommand(value: string): string {
	return value.trim().replace(/\s+/g, " ");
}

function normalizeRelative(cwd: string, filePath: string): string {
	const absolutePath = path.isAbsolute(filePath) ? filePath : path.join(cwd, filePath);
	return path.relative(cwd, absolutePath) || path.basename(absolutePath);
}

function containsRuntimePaletteMutation(content: string): boolean {
	return RUNTIME_PALETTE_PATTERNS.some((pattern) => pattern.test(content));
}

function hasTrailingPaletteHeader(content: string): boolean {
	return TRAILING_PALETTE_HEADER_PATTERN.test(content);
}

function isLikelyCartContent(content: string): boolean {
	return LIKELY_CART_PATTERN.test(content);
}

function isLikelyCartPath(filePath: string): boolean {
	return LIKELY_CART_FILENAME_PATTERN.test(filePath);
}

function looksLikeMinimalVerificationCart(content: string, filePath: string): boolean {
	return MINIMAL_CART_PATTERN.test(content) || /\bminimal|verify|verification|smoke|test\b/i.test(filePath);
}

function readTextContent(event: ToolResultEvent): string {
	return event.content
		.filter((part) => part.type === "text")
		.map((part) => ("text" in part && typeof part.text === "string" ? part.text : ""))
		.join("\n")
		.trim();
}

function getWriteTargetPath(event: ToolCallEvent | ToolResultEvent): string | undefined {
	const pathValue = event.input?.path;
	return typeof pathValue === "string" ? pathValue : undefined;
}

function getWriteContent(event: ToolCallEvent | ToolResultEvent): string | undefined {
	const contentValue = event.input?.content;
	if (typeof contentValue === "string") return contentValue;

	const newTextValue = event.input?.newText;
	if (typeof newTextValue === "string") return newTextValue;

	return undefined;
}

function getBashCommand(event: ToolCallEvent | ToolResultEvent): string | undefined {
	const commandValue = event.input?.command;
	return typeof commandValue === "string" ? commandValue : undefined;
}

function commandTouchesLua(command: string): boolean {
	return /\.lua\b/i.test(command) || /cat\s+>|>\s*[^|\n]*\.lua\b|tee\s+[^|\n]*\.lua\b/i.test(command);
}

function commandLooksTic80(command: string): boolean {
	return TIC80_KEYWORDS.test(command);
}

function commandLooksLikeAcceptedRuntimeProbe(command: string): boolean {
	return ACCEPTED_RUNTIME_PROBE_PATTERN.test(command);
}

function commandLooksLikePlaytestSuccess(output: string): boolean {
	if (!output) return false;
	return PLAYTEST_SUCCESS_PATTERN.test(output) && !PLAYTEST_FAILURE_PATTERN.test(output);
}

function commandLooksLikePlaytestFailure(output: string): boolean {
	return PLAYTEST_FAILURE_PATTERN.test(output);
}

function shouldInspectBashResult(command: string): boolean {
	return commandTouchesLua(command) || commandLooksTic80(command);
}

function buildHarnessStatus(state: HarnessState): string {
	const bits = [
		state.sessionStarted ? "started" : "not-started",
		state.pipelineVerified ? "verified" : "not-verified",
		state.playtestPassed ? "playtested" : "not-playtested",
	];
	return `tic80 ${bits.join(" | ")}`;
}

function addText(event: ToolResultEvent, text: string) {
	return {
		content: [...event.content, { type: "text" as const, text: `\n\n[harness] ${text}` }],
		isError: event.isError,
		details: event.details,
	};
}

function maybeNotify(ctx: ExtensionContext, message: string, level: NotifyLevel): void {
	if (ctx.hasUI) {
		ctx.ui.notify(`[harness] ${message}`, level);
	}
}

function updateStatus(ctx: ExtensionContext): void {
	ctx.ui.setStatus("tic80-harness", buildHarnessStatus(getState(ctx)));
}

function buildLuaInspection(pathValue: string, content: string, state: HarnessState): LuaInspection {
	const warnings: string[] = [];
	const likelyCart = isLikelyCartContent(content) || isLikelyCartPath(pathValue);

	if (containsRuntimePaletteMutation(content)) {
		warnings.push("Runtime palette mutation detected. Use a static TIC-80 palette header comment block instead of poke().");
	}

	if (likelyCart && WRONG_TIC_CALLBACK_PATTERN.test(content) && !/\bfunction\s+TIC\s*\(/.test(content)) {
		warnings.push("Likely cart defines a non-TIC callback like `tick()` or `step()` instead of the required `function TIC()` entrypoint.");
	}

	if (likelyCart && !hasTrailingPaletteHeader(content)) {
		warnings.push("Likely TIC-80 cart does not end with a valid static palette header for bank 000 yet.");
	}

	if (likelyCart && !state.pipelineVerified) {
		warnings.push("Pipeline is not verified in this session yet. Prove tic80ctl start/load/run/eval on a minimal cart before scaling the game.");
	}

	return {
		path: pathValue,
		isLikelyCart: likelyCart,
		warnings,
	};
}

async function inspectLuaFile(cwd: string, filePath: string, state: HarnessState): Promise<LuaInspection | undefined> {
	const absolutePath = path.isAbsolute(filePath) ? filePath : path.join(cwd, filePath);
	try {
		const content = await readFile(absolutePath, "utf8");
		return buildLuaInspection(normalizeRelative(cwd, absolutePath), content, state);
	} catch {
		return undefined;
	}
}

async function collectLuaSnapshot(root: string): Promise<LuaSnapshot> {
	const snapshot = new Map<string, string>();

	async function walk(dir: string): Promise<void> {
		let entries;
		try {
			entries = await readdir(dir, { withFileTypes: true });
		} catch {
			return;
		}

		for (const entry of entries) {
			if (entry.name === "." || entry.name === "..") continue;
			if (entry.isDirectory() && SNAPSHOT_IGNORED_DIRS.has(entry.name)) continue;

			const absolutePath = path.join(dir, entry.name);
			if (entry.isDirectory()) {
				await walk(absolutePath);
				continue;
			}

			if (!entry.isFile() || !entry.name.endsWith(".lua")) continue;

			try {
				const stat = await lstat(absolutePath);
				snapshot.set(absolutePath, `${stat.size}:${stat.mtimeMs}`);
			} catch {
				// Ignore racing file changes.
			}
		}
	}

	await walk(root);
	return snapshot;
}

function diffLuaSnapshots(before: LuaSnapshot, after: LuaSnapshot, cwd: string): LuaChange[] {
	const changes: LuaChange[] = [];
	const allPaths = new Set([...before.keys(), ...after.keys()]);

	for (const absolutePath of allPaths) {
		const oldSig = before.get(absolutePath);
		const newSig = after.get(absolutePath);
		if (oldSig === newSig) continue;

		let kind: LuaChange["kind"];
		if (oldSig == null) kind = "created";
		else if (newSig == null) kind = "deleted";
		else kind = "modified";

		changes.push({
			path: normalizeRelative(cwd, absolutePath),
			absolutePath,
			kind,
		});
	}

	return changes.sort((a, b) => a.path.localeCompare(b.path));
}

function renderLuaInspection(inspections: LuaInspection[]): string | undefined {
	const lines = inspections.flatMap((inspection) => {
		if (inspection.warnings.length === 0) return [];
		return [`${inspection.path}`, ...inspection.warnings.map((warning) => `- ${warning}`)];
	});

	if (lines.length === 0) return undefined;
	return lines.join("\n");
}

function handleLuaWriteState(state: HarnessState, filePath: string, content: string): void {
	state.lastLuaPath = filePath;
	const likelyCart = isLikelyCartContent(content) || isLikelyCartPath(filePath);
	if (!likelyCart) {
		return;
	}

	state.activeCartPath = filePath;
	if (looksLikeMinimalVerificationCart(content, filePath)) {
		state.lastVerifiedCartPath = filePath;
	}
}

async function handleLuaWriteResult(event: ToolResultEvent, ctx: ExtensionContext) {
	if (event.isError) return;

	const filePath = getWriteTargetPath(event);
	if (!isLuaPath(filePath)) return;

	const content = getWriteContent(event);
	if (!content) return;

	const state = getState(ctx);
	handleLuaWriteState(state, filePath, content);
	updateStatus(ctx);

	const inspection = buildLuaInspection(normalizeRelative(ctx.cwd, filePath), content, state);
	if (inspection.warnings.length === 0) return;

	const level: NotifyLevel = inspection.warnings.some((note) => note.includes("Runtime palette mutation"))
		? "error"
		: "warning";
	maybeNotify(ctx, `${inspection.path}: ${inspection.warnings[0]}`, level);
	return addText(event, `${inspection.path}\n- ${inspection.warnings.join("\n- ")}`);
}

async function handleBashLuaInspection(event: ToolResultEvent, ctx: ExtensionContext, command: string) {
	const before = bashSnapshots.get(event.toolCallId);
	bashSnapshots.delete(event.toolCallId);
	if (!before) return;

	if (!shouldInspectBashResult(command)) return;

	const after = await collectLuaSnapshot(ctx.cwd);
	const changed = diffLuaSnapshots(before, after, ctx.cwd);
	const inspectable = changed.filter((change) => change.kind !== "deleted").slice(0, MAX_BASH_INSPECT_FILES);
	if (inspectable.length === 0) return;

	const state = getState(ctx);
	const inspections = (
		await Promise.all(inspectable.map((change) => inspectLuaFile(ctx.cwd, change.absolutePath, state)))
	).filter((inspection): inspection is LuaInspection => inspection !== undefined);

	const inspectionText = renderLuaInspection(inspections);
	if (!inspectionText) return;

	const header = changed.map((change) => `${change.kind}: ${change.path}`).join("\n");
	maybeNotify(ctx, `Bash changed Lua files. Reviewing ${inspectable.length} file(s).`, "warning");
	return addText(event, `Bash changed Lua files:\n${header}\n\n${inspectionText}`);
}

function maybeMarkPipelineVerified(state: HarnessState): boolean {
	const verified =
		state.sessionStarted &&
		(state.minimalCartLoaded || state.gameCartLoaded) &&
		(state.minimalCartRan || state.gameCartRan) &&
		state.runtimeProbePassed;
	state.pipelineVerified = verified;
	return verified;
}

function handleTic80CommandResult(
	event: ToolResultEvent,
	ctx: ExtensionContext,
	emitGuidance?: (text: string) => void,
) {
	const command = getBashCommand(event);
	if (!command) return;

	const normalized = normalizeCommand(command);
	if (!commandLooksTic80(normalized)) return;

	const state = getState(ctx);
	state.lastCommand = normalized;
	const output = readTextContent(event);

	if (/^\s*tic80ctl start\b/.test(normalized) && !event.isError) {
		state.sessionStarted = true;
		updateStatus(ctx);
		maybeNotify(ctx, "Session started. Next: load a minimal cart, run it, then eval trace(type(TIC)).", "info");
		return addText(event, "Session started. Next: load a minimal cart, run it, then eval trace(type(TIC)).");
	}

	if (/^\s*tic80ctl start\b/.test(normalized) && event.isError) {
		state.lastFailureKind = "startup";
		updateStatus(ctx);
		emitGuidance?.(
			"tic80ctl start failed. Do not churn on help screens yet. Check one concrete environment hypothesis, then retry the normal start/load/run/eval sequence.",
		);
		maybeNotify(
			ctx,
			"tic80ctl start failed. Do not churn on help screens yet. Check one concrete environment hypothesis, then retry the normal start/load/run/eval sequence.",
			"error",
		);
		return addText(
			event,
			"tic80ctl start failed. Do not churn on help screens yet. Check one concrete environment hypothesis, then retry the normal start/load/run/eval sequence.",
		);
	}

	if (/^\s*tic80ctl load\b/.test(normalized) && !event.isError && (LOAD_SUCCESS_PATTERN.test(output) || RUN_HINT_PATTERN.test(output))) {
		const loadPathMatch = normalized.match(/\btic80ctl load\s+(.+)$/i);
		if (loadPathMatch?.[1]) {
			const loadedPath = loadPathMatch[1].trim();
			state.lastLoadedCartPath = loadedPath;
			state.activeCartPath = loadedPath;
			if (/\bminimal|verify|verification|smoke|test\b/i.test(loadedPath)) {
				state.minimalCartLoaded = true;
			} else {
				state.gameCartLoaded = true;
			}
		}
		updateStatus(ctx);
		maybeNotify(ctx, "Cart loaded. Next: run it, then eval trace(type(TIC)).", "info");
		return addText(event, "Cart loaded. Next: run it, then eval trace(type(TIC)).");
	}

	if (/^\s*tic80ctl run\b/.test(normalized)) {
		if (event.isError || SYNTAX_ERROR_PATTERN.test(output)) {
			state.lastFailureKind = "syntax";
			updateStatus(ctx);
			emitGuidance?.("Run failed. Fix Lua or cart syntax first before debugging wrapper behavior.");
			maybeNotify(ctx, "Run failed. Fix Lua or cart syntax first before debugging wrapper behavior.", "error");
			return addText(event, "Run failed. Fix Lua or cart syntax first before debugging wrapper behavior.");
		}

		state.lastRunCartPath = state.activeCartPath ?? state.lastLoadedCartPath;
		if (state.lastRunCartPath && /\bminimal|verify|verification|smoke|test\b/i.test(state.lastRunCartPath)) {
			state.minimalCartRan = true;
		} else {
			state.gameCartRan = true;
		}
		updateStatus(ctx);
		maybeNotify(ctx, "Run succeeded. Next: eval trace(type(TIC)) to prove the runtime is alive.", "info");
		return addText(event, "Run succeeded. Next: eval trace(type(TIC)) to prove the runtime is alive.");
	}

	if (/^\s*tic80ctl eval\b/.test(normalized)) {
		if (!event.isError && commandLooksLikeAcceptedRuntimeProbe(normalized)) {
			state.runtimeProbePassed = true;
			state.lastProbeCommand = normalized;
			if (maybeMarkPipelineVerified(state)) {
				state.lastFailureKind = undefined;
				updateStatus(ctx);
				maybeNotify(ctx, "Pipeline verified. Now build the real game and keep playtests deterministic.", "info");
				return addText(event, "Pipeline verified. Now build the real game and keep playtests deterministic.");
			}
		}

		if (!event.isError) {
			state.lastFailureKind = "runtime-probe";
			updateStatus(ctx);
			return addText(
				event,
				"Eval succeeded, but the accepted runtime probe is specifically `trace(type(TIC))` or equivalent `type(TIC)` inspection.",
			);
		}
	}

	if (/^\s*tic80ctl playtest\b/.test(normalized)) {
		state.lastPlaytestCommand = normalized;
		if (event.isError || commandLooksLikePlaytestFailure(output)) {
			state.lastFailureKind = "playtest";
			updateStatus(ctx);
			emitGuidance?.("Playtest failed. Repair inside suspect files and rerun the same playtest.");
			maybeNotify(ctx, "Playtest failed. Repair inside suspect files and rerun the same playtest.", "error");
			return addText(event, "Playtest failed. Repair inside suspect files and rerun the same playtest.");
		}

		state.playtestPassed = true;
		state.lastFailureKind = undefined;
		updateStatus(ctx);
		const suffix = commandLooksLikePlaytestSuccess(output)
			? "Playtest emitted a success-like signal."
			: "Playtest returned cleanly; inspect artifacts before trusting completion.";
		maybeNotify(ctx, "Playtest succeeded. Completion is now backed by a real run artifact.", "info");
		return addText(event, `Playtest succeeded. ${suffix}`);
	}

	return;
}

export default function (pi: ExtensionAPI) {
	const sendHarnessGuidance = (text: string) => {
		pi.sendMessage(
			{
				customType: "tic80-harness",
				content: text,
				display: `[harness] ${text}`,
				details: { source: "tic80-first-pass-harness" },
			},
			{ deliverAs: "steer" },
		);
	};

	pi.on("session_start", async (_event, ctx) => {
		harnessStates.set(getStateKey(ctx), createInitialState());
		updateStatus(ctx);
	});

	pi.on("turn_start", async (_event, ctx) => {
		updateStatus(ctx);
	});

	pi.on("tool_call", async (event, ctx) => {
		if (event.toolName === "bash") {
			const bashCommand = getBashCommand(event);
			if (typeof bashCommand === "string" && shouldInspectBashResult(bashCommand)) {
				bashSnapshots.set(event.toolCallId, await collectLuaSnapshot(ctx.cwd));
			}
		}

		const content = getWriteContent(event);
		const bashCommand = getBashCommand(event);
		const targetPath = getWriteTargetPath(event);

		const luaWrite =
			(event.toolName === "write" || event.toolName === "edit") &&
			isLuaPath(targetPath) &&
			typeof content === "string" &&
			containsRuntimePaletteMutation(content);
		const bashLuaWrite =
			event.toolName === "bash" &&
			typeof bashCommand === "string" &&
			containsRuntimePaletteMutation(bashCommand) &&
			(commandTouchesLua(bashCommand) || commandLooksTic80(bashCommand));

		if (luaWrite || bashLuaWrite) {
			return {
				block: true,
				reason: "Runtime palette mutation is forbidden. Use a static TIC-80 palette header comment block instead of poke().",
			};
		}

		return;
	});

	pi.on("tool_result", async (event, ctx) => {
		updateStatus(ctx);

		if (event.toolName === "write" || event.toolName === "edit") {
			return handleLuaWriteResult(event, ctx);
		}

		if (event.toolName === "bash") {
			const command = getBashCommand(event);
			const inspectionResult = command ? await handleBashLuaInspection(event, ctx, command) : undefined;
			const tic80Result = handleTic80CommandResult(event, ctx, sendHarnessGuidance);
			return tic80Result ?? inspectionResult;
		}

		return;
	});
}
