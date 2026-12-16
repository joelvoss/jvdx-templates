import { createFileRoute, notFound, Outlet } from "@tanstack/react-router";

import { isValidLocale } from "~/lib/i18n";
import { Footer } from "~/shared/footer";
import { Navigation } from "~/shared/navigation";

////////////////////////////////////////////////////////////////////////////////

export const Route = createFileRoute("/{-$locale}")({
	beforeLoad: ({ params }) => {
		const locale = params.locale;
		if (locale && !isValidLocale(locale)) {
			throw notFound();
		}
	},
	component: RouteComponent,
});

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders the shared page shell with top navigation and footer.
 */
function RouteComponent() {
	return (
		<div className="flex min-h-screen flex-col bg-surface-dim text-on-surface">
			<Navigation />

			<main className="grow">
				<Outlet />
			</main>

			<Footer />
		</div>
	);
}
