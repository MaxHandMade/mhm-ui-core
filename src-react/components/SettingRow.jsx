/** @typedef {import('react').ReactNode} ReactNode */

/**
 * One setting: label and help on the left, the control on the right; one
 * column at 782px and below. Rows that are direct siblings are separated by a
 * divider.
 *
 * The consumer renders the control and owns its wiring: give it `id`, and
 * `aria-describedby={ `${ id }-help` }` when `help` is set -- the row cannot
 * reach into its children.
 *
 * `group` is for a setting made of several controls (a set of checkboxes, a
 * number beside a unit): `<label>` can name only one, so the row itself
 * becomes a named and described `role="group"` and `id` names no control.
 *
 * @param {Object}    props
 * @param {string}    props.id       The control's id; also the prefix of `${ id }-label` and `${ id }-help`.
 * @param {string}    props.label    Consumer-translated.
 * @param {string}    [props.help]   Consumer-translated; no paragraph when empty.
 * @param {boolean}   [props.group]  The row holds several controls.
 * @param {ReactNode} props.children The control or controls.
 */
export default function SettingRow( {
	id,
	label,
	help,
	group = false,
	children,
} ) {
	const labelId = `${ id }-label`;
	const helpId = help ? `${ id }-help` : undefined;
	const Label = group ? 'span' : 'label';

	return (
		<div
			className="mhmui-setting-row"
			role={ group ? 'group' : undefined }
			aria-labelledby={ group ? labelId : undefined }
			aria-describedby={ group ? helpId : undefined }
		>
			<div className="mhmui-setting-row__text">
				<Label
					className="mhmui-setting-row__label"
					id={ labelId }
					htmlFor={ group ? undefined : id }
				>
					{ label }
				</Label>
				{ help ? (
					<p className="mhmui-setting-row__help" id={ helpId }>
						{ help }
					</p>
				) : null }
			</div>
			<div className="mhmui-setting-row__control">{ children }</div>
		</div>
	);
}
