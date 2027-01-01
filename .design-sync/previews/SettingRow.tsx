import { useState } from 'react';
import { SettingRow, Widget } from '@mhm/ui-core';

/** Rows in a card: the label names the control, the consumer wires `aria-describedby` to `<id>-help`. */
export const InACard = () => (
	<Widget title="Rentals" level={ 3 }>
		<SettingRow id="buffer" label="Buffer between rentals" help="Time kept free for cleaning and checks.">
			<select id="buffer" aria-describedby="buffer-help" defaultValue="2"><option value="1">1 hour</option><option value="2">2 hours</option><option value="4">4 hours</option></select>
		</SettingRow>
		<SettingRow id="min-age" label="Minimum driver age">
			<input id="min-age" type="number" className="small-text" defaultValue={ 21 } />
		</SettingRow>
	</Widget>
);

/** `group`: several controls share one name, so the row itself is the named group. */
export const Group = () => {
	const [ on, setOn ] = useState< Record< string, boolean > >( { Saturday: true } );
	return (
		<SettingRow id="closed-days" label="Closed on" help="No pick-up or return on these days." group>
			{ [ 'Friday', 'Saturday', 'Sunday' ].map( ( day ) => (
				<label key={ day } style={ { display: 'block', margin: '0.35em 0 0.5em' } }>
					<input type="checkbox" checked={ !! on[ day ] } onChange={ () => setOn( { ...on, [ day ]: ! on[ day ] } ) } /> { day }
				</label>
			) ) }
		</SettingRow>
	);
};
