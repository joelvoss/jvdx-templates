// Shared execution state loaded via `vite.ssrLoadModule` so both
// `auth-http-server.mjs` and `auth-server-functions.ts` share one instance.
const state = {
	readCalls: 0,
	mutationCalls: 0,
	values: [] as string[],
};

/**
 * Increments the fixture read counter and returns a cloned state snapshot.
 */
export function recordRead() {
	state.readCalls++;
	return snapshot();
}

/**
 * Records a fixture mutation call and value, returning a state snapshot.
 */
export function recordMutation(value: string) {
	state.mutationCalls++;
	state.values.push(value);
	return snapshot();
}

/**
 * Resets recorded fixture counters and values between tests.
 */
export function reset() {
	state.readCalls = 0;
	state.mutationCalls = 0;
	state.values.length = 0;
}

/**
 * Returns a shallow clone of the current fixture execution state.
 */
export function snapshot() {
	return { ...state, values: [...state.values] };
}
