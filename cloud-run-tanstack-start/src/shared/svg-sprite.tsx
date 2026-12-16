/**
 * Renders a hidden SVG symbol sprite referenced by icons via `<use>`.
 */
export function SvgSprite() {
	return (
		<svg
			className="hidden"
			aria-hidden="true"
			xmlns="http://www.w3.org/2000/svg"
			xmlnsXlink="http://www.w3.org/1999/xlink"
		>
			<symbol id="brand-mark" viewBox="0 0 24 24">
				<rect
					x="3.5"
					y="3.5"
					width="17"
					height="17"
					rx="3.5"
					fill="var(--primary-container)"
					stroke="var(--primary)"
					strokeWidth="1.75"
				/>
				<line
					x1="8.5"
					y1="3.5"
					x2="8.5"
					y2="20.5"
					stroke="var(--primary)"
					strokeWidth="1.75"
				/>
				<line
					x1="11.5"
					y1="10.5"
					x2="17"
					y2="10.5"
					stroke="var(--primary)"
					strokeWidth="1.75"
					strokeLinecap="round"
				/>
				<line
					x1="11.5"
					y1="14.5"
					x2="15.5"
					y2="14.5"
					stroke="var(--primary)"
					strokeWidth="1.75"
					strokeLinecap="round"
				/>
				<circle cx="17" cy="7" r="1.75" fill="var(--amber)" />
			</symbol>
			<symbol id="close" viewBox="0 0 24 24">
				<path
					fill="currentColor"
					d="M18.3 5.71c-.39-.39-1.02-.39-1.41 0L12 10.59 7.11 5.7c-.39-.39-1.02-.39-1.41 0-.39.39-.39 1.02 0 1.41L10.59 12 5.7 16.89c-.39.39-.39 1.02 0 1.41.39.39 1.02.39 1.41 0L12 13.41l4.89 4.89c.39.39 1.02.39 1.41 0 .39-.39.39-1.02 0-1.41L13.41 12l4.89-4.89c.38-.38.38-1.02 0-1.4z"
				/>
			</symbol>
			<symbol
				id="check"
				viewBox="0 0 16 16"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
			</symbol>
			<symbol
				id="plus"
				viewBox="0 0 16 16"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<path d="M8 3.25v9.5M3.25 8h9.5" />
			</symbol>
			<symbol
				id="arrow-left"
				viewBox="0 0 16 16"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<path d="M12.75 8H3.25M7.25 4 3.25 8l4 4" />
			</symbol>
			<symbol
				id="pencil"
				viewBox="0 0 16 16"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<path d="M11.25 2.75a1.5 1.5 0 0 1 2.12 2.12L5.5 12.75l-2.75.62.62-2.75 7.88-7.87Z" />
				<path d="M9.75 4.25l2 2" />
			</symbol>
			<symbol
				id="trash"
				viewBox="0 0 16 16"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<path d="M2.75 4.25h10.5M6 4.25V3a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.25M12 4.25l-.55 8.15a1.25 1.25 0 0 1-1.25 1.1H5.8a1.25 1.25 0 0 1-1.25-1.1L4 4.25" />
				<path d="M6.75 7v3.75M9.25 7v3.75" />
			</symbol>
			<symbol
				id="alert-circle"
				viewBox="0 0 16 16"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<circle cx="8" cy="8" r="6" />
				<path d="M8 5v3.5M8 11h.01" />
			</symbol>
			<symbol
				id="check-circle"
				viewBox="0 0 16 16"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<circle cx="8" cy="8" r="6" />
				<path d="M5.5 8.25 7.25 10 10.75 6" />
			</symbol>
			<symbol
				id="sun"
				viewBox="0 0 16 16"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<circle cx="8" cy="8" r="2.75" />
				<path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.58 3.58l1.06 1.06M11.36 11.36l1.06 1.06M12.42 3.58l-1.06 1.06M4.64 11.36l-1.06 1.06" />
			</symbol>
			<symbol
				id="moon"
				viewBox="0 0 16 16"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<path d="M13.25 9.75A5.5 5.5 0 0 1 6.25 2.75a5.5 5.5 0 1 0 7 7Z" />
			</symbol>
		</svg>
	);
}
