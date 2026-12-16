// NOTE: Server function fixtures loaded via `vite.ssrLoadModule` so TanStack
// Start's Vite plugin transforms `createServerFn` and registers their routes.
import { createServerFn } from "@tanstack/react-start";
import * as v from "valibot";

import { recordMutation, recordRead } from "./auth-execution-state";

/**
 * Test GET server function that records reads in shared fixture state.
 */
export const readFixture = createServerFn({ method: "GET" }).handler(() =>
	Response.json(recordRead()),
);

/**
 * Test POST server function validating form input and recording mutations.
 */
export const mutationFixture = createServerFn({ method: "POST" })
	.validator(
		v.pipe(
			v.instance(FormData),
			v.transform((data) => ({ value: data.get("value") })),
			v.object({ value: v.pipe(v.string(), v.minLength(1)) }),
		),
	)
	.handler(({ data }) => Response.json(recordMutation(data.value)));
