import { spawn, type ChildProcess } from "node:child_process";

////////////////////////////////////////////////////////////////////////////////

/**
 * Stops a child process with `SIGTERM`, escalating to `SIGKILL` if it does not
 * exit within `timeoutMs`.
 */
export async function stopChildProcess(
	child: ChildProcess | undefined,
	timeoutMs = 5_000,
) {
	if (!child || child.exitCode !== null || child.signalCode !== null) return;
	await new Promise<void>((resolve) => {
		const timeout = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
		child.once("exit", () => {
			clearTimeout(timeout);
			resolve();
		});
		child.kill("SIGTERM");
	});
}

/**
 * Spawns a Node fixture server with an IPC channel, captures its stdout/stderr
 * logs, and resolves once the child sends its startup ready message.
 */
export async function spawnIpcServer<TReady extends { type: string }>(
	scriptPath: string,
	env: Record<string, string>,
	timeoutMs = 29_000,
) {
	const child = spawn("node", [scriptPath], {
		cwd: process.cwd(),
		env: { ...process.env, ...env },
		stdio: ["ignore", "pipe", "pipe", "ipc"],
	});

	let logs = "";
	child.stdout?.on("data", (chunk) => {
		logs += String(chunk);
	});
	child.stderr?.on("data", (chunk) => {
		logs += String(chunk);
	});

	const ready = await new Promise<TReady>((resolve, reject) => {
		const timeout = setTimeout(() => {
			reject(new Error(`${scriptPath} did not start\n${logs}`));
		}, timeoutMs);

		child.once("error", (error) => {
			clearTimeout(timeout);
			reject(error);
		});
		child.once("exit", (code) => {
			clearTimeout(timeout);
			reject(new Error(`${scriptPath} exited early (${code})\n${logs}`));
		});
		child.once("message", (message: TReady) => {
			clearTimeout(timeout);
			resolve(message);
		});
	});

	let nextId = 0;

	/**
	 * Sends a correlated IPC payload and resolves with the matching reply.
	 */
	function request<TResponse extends { id?: number }>(
		payload: Record<string, unknown>,
	) {
		const id = ++nextId;
		return new Promise<TResponse>((resolve, reject) => {
			const timeout = setTimeout(() => {
				child.off("message", onMessage);
				reject(new Error(`Timed out waiting for IPC reply\n${logs}`));
			}, 5_000);

			/**
			 * Matches the reply by correlation ID and cleans up the listener.
			 */
			function onMessage(message: TResponse) {
				if (message.id !== id) return;
				clearTimeout(timeout);
				child.off("message", onMessage);
				resolve(message);
			}

			child.on("message", onMessage);
			child.send({ id, ...payload });
		});
	}

	return {
		child,
		ready,
		request,
		stop: () => stopChildProcess(child, 6_000),
	};
}
