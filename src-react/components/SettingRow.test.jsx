import { render } from '@testing-library/react';
import { SettingRow } from '../index';

const root = ( container ) => container.querySelector( '.mhmui-setting-row' );

describe( 'SettingRow -- one setting: text beside its control', () => {
	test( 'label points at the control', () => {
		const { container } = render(
			<SettingRow id="x" label="Seat hold">
				<select id="x" />
			</SettingRow>
		);
		const label = container.querySelector( 'label[for="x"]' );
		expect( label.textContent ).toBe( 'Seat hold' );
		expect( label.id ).toBe( 'x-label' );
		expect( label.className ).toBe( 'mhmui-setting-row__label' );
		expect( label.control ).toBe( container.querySelector( 'select' ) );
	} );

	test( 'the text comes first, the control in its own cell', () => {
		const { container } = render(
			<SettingRow id="x" label="Seat hold" help="How long.">
				<select id="x" />
			</SettingRow>
		);
		expect(
			[ ...root( container ).children ].map( ( el ) => el.className )
		).toEqual( [
			'mhmui-setting-row__text',
			'mhmui-setting-row__control',
		] );
		expect(
			container.querySelector( '.mhmui-setting-row__control > select#x' )
		).not.toBeNull();
	} );

	test( 'help has the id x-help', () => {
		const { container } = render(
			<SettingRow id="x" label="Seat hold" help="How long.">
				<select id="x" aria-describedby="x-help" />
			</SettingRow>
		);
		const help = container.querySelector( '#x-help' );
		expect( help.tagName ).toBe( 'P' );
		expect( help.className ).toBe( 'mhmui-setting-row__help' );
		expect( help.textContent ).toBe( 'How long.' );
	} );

	test( 'no help draws no empty paragraph', () => {
		for ( const help of [ undefined, null, '', false ] ) {
			const { container, unmount } = render(
				<SettingRow id="x" label="Seat hold" help={ help }>
					<select id="x" />
				</SettingRow>
			);
			expect( container.querySelector( 'p' ) ).toBeNull();
			unmount();
		}
	} );

	test( 'a single control adds no group role', () => {
		const { container } = render(
			<SettingRow id="x" label="Seat hold" help="How long.">
				<select id="x" />
			</SettingRow>
		);
		expect( root( container ).hasAttribute( 'role' ) ).toBe( false );
		expect( root( container ).hasAttribute( 'aria-labelledby' ) ).toBe(
			false
		);
		expect( root( container ).hasAttribute( 'aria-describedby' ) ).toBe(
			false
		);
	} );

	test( 'a group is named by its label and described by its help', () => {
		const { container } = render(
			<SettingRow id="x" label="Days" help="Pick any." group>
				<input type="checkbox" />
			</SettingRow>
		);
		const row = root( container );
		expect( row.getAttribute( 'role' ) ).toBe( 'group' );
		expect( row.getAttribute( 'aria-labelledby' ) ).toBe( 'x-label' );
		expect( row.getAttribute( 'aria-describedby' ) ).toBe( 'x-help' );
		expect( container.querySelector( '#x-label' ).textContent ).toBe(
			'Days'
		);
		expect( container.querySelector( '#x-help' ).textContent ).toBe(
			'Pick any.'
		);
	} );

	test( 'a group without help describes itself with nothing', () => {
		const { container } = render(
			<SettingRow id="x" label="Days" group>
				<input type="checkbox" />
			</SettingRow>
		);
		expect( root( container ).hasAttribute( 'aria-describedby' ) ).toBe(
			false
		);
	} );

	test( 'a group has no label element', () => {
		const { container } = render(
			<SettingRow id="x" label="Days" group>
				<input type="checkbox" />
			</SettingRow>
		);
		expect( container.querySelector( 'label' ) ).toBeNull();
		expect(
			container.querySelector( 'span.mhmui-setting-row__label' ).id
		).toBe( 'x-label' );
	} );
} );
