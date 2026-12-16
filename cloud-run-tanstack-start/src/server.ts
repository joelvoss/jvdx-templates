import handler from "@tanstack/react-start/server-entry";
import { FastResponse } from "srvx";

////////////////////////////////////////////////////////////////////////////////

globalThis.Response = FastResponse;

export default {
	/**
	 * Delegates incoming HTTP requests to the TanStack Start SSR handler.
	 */
	async fetch(request: Request) {
		return handler.fetch(request);
	},
};
