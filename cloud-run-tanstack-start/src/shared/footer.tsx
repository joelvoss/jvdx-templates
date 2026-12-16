import { useTranslations } from "~/shared/i18n";

const CURRENT_YEAR = new Date().getFullYear();

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders the application footer with localized copyright text.
 */
export function Footer() {
	const t = useTranslations("shared.footer");

	return (
		<footer className="mt-12 border-t border-outline-variant bg-surface">
			<div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
				<p className="text-center text-sm text-on-surface-variant">
					{t("copy", { year: CURRENT_YEAR })}
				</p>
			</div>
		</footer>
	);
}
