import type { LinkComponentProps } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";

import { useTranslations } from "~/shared/i18n";
import { LanguageSwitcher } from "~/shared/language-switcher";
import { ThemeToggle } from "~/shared/theme-toggle";

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders the top navigation bar with route links and language switcher.
 */
export function Navigation() {
	const t = useTranslations("shared.navigation");

	return (
		<nav className="sticky top-0 z-10 border-b border-outline-variant bg-surface-translucent backdrop-blur-md">
			<div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
				<div className="flex h-16 items-center justify-between gap-2 sm:gap-4">
					<div className="flex min-w-0 items-center">
						<Link
							to="/{-$locale}"
							className="inline-flex items-center gap-2 rounded-lg py-1 pe-1.5 text-base font-semibold tracking-tight whitespace-nowrap text-on-surface transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:gap-2.5 sm:pe-2 sm:text-lg"
						>
							<svg className="size-6 shrink-0 sm:size-7" aria-hidden="true">
								<use href="#brand-mark" />
							</svg>
							<span>{t("title")}</span>
						</Link>
						<div className="ms-2 flex items-center gap-1.5 sm:ms-8 sm:gap-2">
							<NavLink to="/{-$locale}/books">{t("nav.books")}</NavLink>
						</div>
					</div>

					<div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
						<ThemeToggle />
						<LanguageSwitcher />
					</div>
				</div>
			</div>
		</nav>
	);
}

////////////////////////////////////////////////////////////////////////////////

/**
 * Renders a navigation link with active and inactive pill styles.
 */
function NavLink(props: LinkComponentProps) {
	return (
		<Link
			{...props}
			className="inline-flex items-center rounded-full px-2.5 py-1 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-3.5 sm:py-1.5"
			inactiveProps={{
				className:
					"text-on-surface-variant hover:bg-surface-container hover:text-on-surface",
			}}
			activeProps={{
				className: "bg-primary-container text-on-primary-container",
			}}
		>
			{props.children}
		</Link>
	);
}
