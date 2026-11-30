/** @typedef {import('react').ReactNode} ReactNode */

/**
 * Two-column detail layout: main column and a sticky aside that drops below
 * the main column when the container gets narrow (flex-wrap, the same
 * wrap-by-basis idea as the StatsGrid formula; once wrapped, a container
 * query stops the aside pinning). Both columns stack their children with a gap, and a kit
 * Widget inside loses its own top margin here (the gap already spaces it).
 *
 * @param {Object}    props
 * @param {ReactNode} props.children     Main column.
 * @param {ReactNode} [props.aside]      Side column.
 * @param {string}    [props.asideLabel] Accessible name of the <aside>.
 */
export default function DetailLayout( { children, aside, asideLabel } ) {
	return (
		<div className="mhmui-detail-layout">
			<div className="mhmui-detail-layout__main">{ children }</div>
			{ aside && (
				<aside
					className="mhmui-detail-layout__aside"
					aria-label={ asideLabel ? asideLabel : undefined }
				>
					{ aside }
				</aside>
			) }
		</div>
	);
}
