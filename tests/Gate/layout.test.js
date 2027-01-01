const { readFileSync } = require( 'node:fs' );
const { join } = require( 'node:path' );
const postcss = require( 'postcss' );
const { ruleBody, mediaBlock } = require( './helpers' );

const ROOT = join( __dirname, '..', '..' );
const read = ( f ) => readFileSync( join( ROOT, 'assets', 'react', f ), 'utf8' );

/**
 * Every rule selector in the sheet that names `cls` as a whole class,
 * at any depth (inside @media / @supports too); comments are not rules.
 * @param {string} css
 * @param {string} cls e.g. '.mhmui-section'
 * @return {string[]} The selectors.
 */
function selectorsNaming( css, cls ) {
	const re = new RegExp(
		cls.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ) + '(?![\\w-])'
	);
	const found = [];
	postcss.parse( css ).walkRules( ( rule ) => {
		if ( re.test( rule.selector ) ) {
			found.push( rule.selector );
		}
	} );
	return found;
}

/** No `width` declaration on the admin shell: it sits on the SAME element as
 * WP core's own `.wrap` (margin: 10px 20px 0 2px), and a block box already
 * fills its container's content box on its own while respecting its own
 * margins -- that IS "flows full width". Forcing `width: 100%` on top of
 * that margin pushes the box past its container by exactly the horizontal
 * margins (measured 2026-09-18, Chrome 1905px: .wrap.mhmui-admin.mhmui-admin-page
 * grew to 1907, the fourth KPI card clipped, page grew a horizontal
 * scrollbar). The lookbehind excludes `max-width` (and would exclude
 * `min-width`), whose hyphen sits directly before "width:". */
function adminPageFlows( css ) {
	const body = ruleBody( css, '.mhmui-admin-page' );
	return body !== null
		&& /max-width:\s*none/.test( body )
		&& ! /container/.test( body )
		&& ! /(?<!-)width:/.test( body );
}

function frontPageCentresAndContains( css ) {
	const body = ruleBody( css, '.mhmui-front-page' );
	return body !== null && /margin-inline:\s*auto/.test( body ) && /container:\s*mhmui-page\s*\/\s*inline-size/.test( body ) && /max-width:\s*var\(\s*--mhmui-page-max\s*\)/.test( body );
}

/** The plain (untoned) emphasis rule sets the accent colour -- not just present
 * as a substring of the tone-override selector, which also contains this text. */
function emphasisPlainRuleSetsAccent( css ) {
	const body = ruleBody( css, '.mhmui-stat-card--emphasis .mhmui-stat-card__value' );
	return body !== null && /color:\s*var\(\s*--mhmui-accent-strong\s*\)/.test( body );
}

/** The stat-card dashicon carries the accent colour -- the defect this gate
 * exists to catch (admin.css:311 had no colour at all before the fix, so the
 * icon silently inherited --mhmui-text instead of standing out in the
 * accent). */
function statCardIconIsAccent( css ) {
	const body = ruleBody( css, '.mhmui-stat-card .dashicons' );
	return body !== null && /color:\s*var\(\s*--mhmui-accent\s*\)/.test( body );
}

/** The delta line is green climbing, red falling. The non-colour cue WCAG
 * 1.4.1 requires no longer lives in the stylesheet -- it lives in the
 * consumer's own delta text (an arrow or a sign, per the `delta` docblock /
 * README), so the falling rule must NOT reintroduce an underline (or any
 * other text-decoration) on top of that. */
function statCardDeltaHasDirectionColour( css ) {
	const up = ruleBody( css, '.mhmui-stat-card__delta--up' );
	const down = ruleBody( css, '.mhmui-stat-card__delta--down' );
	return up !== null && down !== null
		&& /color:\s*var\(\s*--mhmui-success-strong\s*\)/.test( up )
		&& /color:\s*var\(\s*--mhmui-danger-strong\s*\)/.test( down )
		&& ! /text-decoration/.test( down );
}

/** The direction mark (StatCard's aria-hidden ↑/↓) inherits the delta line's
 * colour and keeps a small gap from the text -- it must not disappear
 * (display:none / visibility:hidden) or lose its colour, either of which
 * would silently drop the non-colour cue WCAG 1.4.1 needs even though the
 * coloured delta line still renders fine. */
function deltaMarkInheritsColourAndHasSpacing( css, selector ) {
	const body = ruleBody( css, selector );
	return body !== null
		&& /color:\s*inherit/.test( body )
		&& /margin/.test( body )
		&& ! /display:\s*none/.test( body )
		&& ! /visibility:\s*hidden/.test( body );
}

/** The delta line's accessible-name span (StatCard's optional `delta.label`,
 * 0.13.0+) must be visually hidden but stay IN the accessibility tree: the
 * standard clip-to-1px pattern (position:absolute, 1x1px, clipped, no
 * wrapping), never display:none / visibility:hidden -- either of those
 * removes it from the accessibility tree too, which defeats the entire
 * point of adding it (P1: direction invisible to assistive technology). */
function deltaSrIsVisuallyHidden( css, selector ) {
	const body = ruleBody( css, selector );
	return body !== null
		&& /position:\s*absolute/.test( body )
		&& /width:\s*1px/.test( body )
		&& /height:\s*1px/.test( body )
		&& /overflow:\s*hidden/.test( body )
		&& /clip(-path)?:/.test( body )
		&& ! /display:\s*none/.test( body )
		&& ! /visibility:\s*hidden/.test( body );
}

/** The grid rule itself wraps from the --mhmui-columns ceiling via auto-fit,
 * not merely present somewhere else in the file. */
function gridWrapsFromColumns( css, selector ) {
	const body = ruleBody( css, selector );
	return body !== null && /repeat\(\s*auto-fit/.test( body ) && /var\(\s*--mhmui-columns\s*\)/.test( body );
}

/** Splits a comma-separated selector list on its TOP-LEVEL commas only --
 * one inside a pseudo-class's parentheses (e.g. `:is( a, b )`) does not end
 * the selector it is part of. */
function splitTopLevelCommas( selectorList ) {
	const parts = [];
	let depth = 0;
	let current = '';
	for ( const ch of selectorList ) {
		if ( ch === '(' ) {
			depth++;
		} else if ( ch === ')' ) {
			depth--;
		}
		if ( ch === ',' && depth === 0 ) {
			parts.push( current );
			current = '';
		} else {
			current += ch;
		}
	}
	parts.push( current );
	return parts;
}

/** True only when `selector` is `:where( ... )` in its entirety -- the
 * :where(...) opens at the very first character and its matching close is
 * the very last, so nothing trails outside it (which would carry its own,
 * non-zero specificity: `:where( .mhmui-front ) .x` is 0-1-0, not 0-0-0). */
function isFullyWrappedInWhere( selector ) {
	if ( ! selector.startsWith( ':where(' ) ) {
		return false;
	}
	let depth = 0;
	for ( let i = 6; i < selector.length; i++ ) {
		if ( selector[ i ] === '(' ) {
			depth++;
		} else if ( selector[ i ] === ')' ) {
			depth--;
			if ( depth === 0 ) {
				return i === selector.length - 1;
			}
		}
	}
	return false;
}

/** Gate for item 1 of the audit: every `:where(` skin selector in the
 * stylesheet must wrap its WHOLE selector, not just the `.mhmui-front`
 * ancestor -- `:where( .mhmui-front ) .x` is 0-1-0 per MDN's :where()
 * specificity rule, not the zero specificity the header comment promises.
 *
 * `minCount` guards the check from passing vacuously: a stylesheet with zero
 * `:where(` selectors used to read as "every one of them is fully wrapped"
 * (true over an empty set) even though the six skin rules this gate exists
 * to police had silently gone missing. Default 1 rejects that empty case for
 * any caller; the real front.css assertion below raises it to 6, the actual
 * count of skin rules (measured 2026-09-17).
 * Reads through rules() (B-3), so a rule inside an at-rule is seen too. */
function allWhereSelectorsFullyWrapped( css, minCount = 1 ) {
	let found = 0;
	for ( const [ sel ] of rules( css ) ) {
		if ( ! sel.includes( ':where(' ) ) {
			continue;
		}
		found++;
		if ( ! isFullyWrappedInWhere( sel ) ) {
			return false;
		}
	}
	return found >= minCount;
}

/** Every UNWRAPPED rule (selector text, after stripping comments, matched
 * EXACTLY as one top-level item of a possibly comma-separated selector list)
 * whose selector equals `selector` -- ALL of them, in source order, not just
 * the first. Reused by `hierarchyDeclaredExactlyOnce` below; see that
 * function's comment for why "just the first" was the bug.
 * Reads through rules() (B-3), so a rule inside an at-rule is seen too. */
function unwrappedRuleBodiesForSelector( css, selector ) {
	return rules( css )
		.filter( ( [ sel ] ) => sel === selector )
		.map( ( [ , body ] ) => body );
}

/** L2 (2026-09-18), fix round 1 / F1 (reviewer-found regression in the gate
 * itself, 2026-09-18): the front-end hierarchy typography -- the value
 * dominating its label, the thing that makes a KPI card a KPI card -- must
 * live OUTSIDE :where(), at normal specificity (0-2-0), not inside the
 * zero-specificity skin block. Measured on a real page (Astra, WooCommerce
 * My Account): a same-page CSS reset at 0-0-1 (Astra's own `main.min.css`,
 * `address, blockquote, body, dd, …, p, … { font-size: 100%; font-weight:
 * inherit }`) beats a 0-0-0 :where() rule every time, so
 * .mhmui-stat-card__value rendered 16px / weight 400 -- identical to its
 * label -- until the declarations moved here.
 *
 * The first version of this check used `ruleBody()`, which relies on
 * `String.match()` WITHOUT the `g` flag -- it only ever sees the FIRST rule
 * with a given selector. A SECOND, later
 * `.mhmui-front .mhmui-stat-card__value { font-size: 1rem; font-weight: 400; }`
 * -- a plausible bad-merge / bad-rebase reintroduction of the original bug --
 * left that version green, because the first (correct) rule still matched.
 * But a browser resolves an equal-specificity tie by SOURCE ORDER: the LATER
 * rule wins, and the value renders identically to its label again. This
 * version collects EVERY unwrapped rule for the selector and requires the
 * one that declares the hierarchy properties to appear EXACTLY ONCE --
 * zero means the declaration is missing (or still inside :where()), two or
 * more means a later rule can silently overrule the first regardless of what
 * it says. A rule that merely GROUPS this selector for something unrelated
 * -- the margin reset `.mhmui-front .mhmui-stat-card__label, … .mhmui-stat-
 * card__delta { margin: 0; }` -- does not count: it declares none of
 * `properties`, so it is filtered out before counting (exercised below). */
function hierarchyDeclaredExactlyOnce( css, selector, properties ) {
	const bodies = unwrappedRuleBodiesForSelector( css, selector );
	const declaring = bodies.filter( ( body ) => properties.some( ( prop ) => new RegExp( `${ prop }\\s*:` ).test( body ) ) );
	return declaring.length === 1 && properties.every( ( prop ) => new RegExp( `${ prop }\\s*:` ).test( declaring[ 0 ] ) );
}

function frontHierarchyOutsideWhere( css ) {
	return hierarchyDeclaredExactlyOnce( css, '.mhmui-front .mhmui-stat-card__value', [ 'font-size', 'font-weight' ] )
		&& hierarchyDeclaredExactlyOnce( css, '.mhmui-front .mhmui-stat-card__label', [ 'font-size' ] )
		&& hierarchyDeclaredExactlyOnce( css, '.mhmui-front .mhmui-stat-card__sub', [ 'font-size' ] )
		&& hierarchyDeclaredExactlyOnce( css, '.mhmui-front .mhmui-stat-card__delta', [ 'font-size' ] );
}

describe( 'page layout standard (spec §3.5)', () => {
	const admin = read( 'admin.css' );
	const front = read( 'front.css' );

	test( 'admin page shell flows full width and is not a query container', () => {
		expect( adminPageFlows( admin ) ).toBe( true );
	} );

	test( 'front page shell centres, caps at page-max and is the mhmui-page container', () => {
		expect( frontPageCentresAndContains( front ) ).toBe( true );
	} );

	test( 'both stats grids wrap from the --mhmui-columns ceiling, not a fixed track list', () => {
		expect( gridWrapsFromColumns( admin, '.mhmui-stats-grid' ) ).toBe( true );
		expect( gridWrapsFromColumns( front, '.mhmui-front .mhmui-stats-grid' ) ).toBe( true );
	} );

	/* 0.21.0 "4 or 2, never 3" (spec 2026-11-10 §3): the --pairs track is the
	 * base track plus a clamp() half-row bound, and both sheets carry the SAME
	 * declaration -- a one-sided edit would split the twins' look by surface. */
	test( 'both stats grids carry the same --pairs track, derived from the three variables', () => {
		const a = ruleBody( admin, '.mhmui-stats-grid.mhmui-stats-grid--pairs' );
		const f = ruleBody( front, '.mhmui-front .mhmui-stats-grid.mhmui-stats-grid--pairs' );
		expect( a ).not.toBeNull();
		expect( f ).not.toBeNull();
		const track = ( body ) => ( body.match( /grid-template-columns:\s*([^;]+);/ ) || [] )[ 1 ];
		// Pinned whole, not by regex fragments: a flipped sign (rule fires on
		// WIDE screens), a dropped factor (a sub-pixel band of 3+1 below the
		// threshold), or one broken `/ 2` would each survive a fragment match.
		const N = 'var( --mhmui-columns )';
		const MIN = 'var( --mhmui-card-min )';
		const GAP = 'var( --mhmui-gap )';
		const expected = `repeat( auto-fit, minmax( max( ${ MIN }, calc( ( 100% - ( ${ N } - 1 ) * ${ GAP } ) / ${ N } ), clamp( 0px, calc( ( ${ N } * ${ MIN } + ( ${ N } - 1 ) * ${ GAP } - 100% ) * 100000 ), calc( ( 100% - ( ${ N } / 2 - 1 ) * ${ GAP } ) / ( ${ N } / 2 ) ) ) ), 1fr ) )`;
		expect( track( a ) ).toBe( expected );
		expect( track( f ) ).toBe( expected );
	} );

	test( 'front.css declares no font-family and nothing !important', () => {
		const code = front.replace( /\/\*[\s\S]*?\*\//g, '' );
		expect( code ).not.toMatch( /font-family/ );
		expect( code ).not.toMatch( /!important/ );
	} );

	test( 'emphasis has a rule in BOTH stylesheets, and it is the rule that sets the accent colour', () => {
		expect( emphasisPlainRuleSetsAccent( admin ) ).toBe( true );
		expect( emphasisPlainRuleSetsAccent( front ) ).toBe( true );
	} );

	test( 'admin.css stat-card icon is the accent colour and the delta line is coloured by direction', () => {
		expect( statCardIconIsAccent( admin ) ).toBe( true );
		expect( statCardDeltaHasDirectionColour( admin ) ).toBe( true );
	} );

	test( 'the delta direction mark inherits the delta colour and keeps a gap from the text, in both stylesheets', () => {
		expect( deltaMarkInheritsColourAndHasSpacing( admin, '.mhmui-stat-card__delta-mark' ) ).toBe( true );
		expect( deltaMarkInheritsColourAndHasSpacing( front, '.mhmui-front .mhmui-stat-card__delta-mark' ) ).toBe( true );
	} );

	test( 'the delta accessible-name span is visually hidden but stays in the accessibility tree, in both stylesheets', () => {
		expect( deltaSrIsVisuallyHidden( admin, '.mhmui-stat-card__delta-sr' ) ).toBe( true );
		expect( deltaSrIsVisuallyHidden( front, '.mhmui-front .mhmui-stat-card__delta-sr' ) ).toBe( true );
	} );

	test( 'front.css skin rules wrap the WHOLE selector in :where(), not just the .mhmui-front ancestor', () => {
		// minCount 6: the actual count of skin rules (measured 2026-09-17) --
		// not just "every :where( selector found is fully wrapped", which is
		// vacuously true if the six rules themselves went missing.
		expect( allWhereSelectorsFullyWrapped( front, 6 ) ).toBe( true );
	} );

	test( 'front.css hierarchy declarations (value font-size/font-weight, label/sub/delta font-size) live OUTSIDE :where() at 0-2-0, EXACTLY ONCE each', () => {
		expect( frontHierarchyOutsideWhere( front ) ).toBe( true );
	} );

	test( 'the checks are not vacuous: a capped admin shell and an uncontained front shell go red', () => {
		expect( adminPageFlows( '.mhmui-admin-page { max-width: 1200px; }' ) ).toBe( false );
		expect( adminPageFlows( '.mhmui-admin-page { max-width: none; container: x / inline-size; }' ) ).toBe( false );
		// The regression this gate was added for (2026-09-18): `width: 100%`
		// on the SAME element as WP core's own `.wrap` (non-zero horizontal
		// margin) overflows the container by exactly that margin.
		expect( adminPageFlows( '.mhmui-admin-page { width: 100%; max-width: none; box-sizing: border-box; }' ) ).toBe( false );
		expect( frontPageCentresAndContains( '.mhmui-front-page { max-width: var(--mhmui-page-max); margin-inline: auto; }' ) ).toBe( false );

		// Only the tone-override selector present (no plain emphasis rule) --
		// this contains the same ".mhmui-stat-card--emphasis .mhmui-stat-card__value"
		// substring, which is exactly what made the old substring-regex test vacuous.
		expect( emphasisPlainRuleSetsAccent(
			':is( .mhmui-stat-card--info ).mhmui-stat-card--emphasis .mhmui-stat-card__value { color: inherit; }'
		) ).toBe( false );

		// Icon rule present but the colour got dropped -- would silently
		// go back to inheriting page text instead of the accent.
		expect( statCardIconIsAccent( '.mhmui-stat-card .dashicons { font-size: 28px; }' ) ).toBe( false );

		// Neither delta direction has a colour at all.
		expect( statCardDeltaHasDirectionColour(
			'.mhmui-stat-card__delta--up { } .mhmui-stat-card__delta--down { }'
		) ).toBe( false );

		// Up has its colour, but down lost its -- still fails, both directions
		// are required.
		expect( statCardDeltaHasDirectionColour(
			'.mhmui-stat-card__delta--up { color: var( --mhmui-success-strong ); } .mhmui-stat-card__delta--down { }'
		) ).toBe( false );

		// Both colours present, but an underline crept back onto --down --
		// the non-colour cue now lives in the consumer's delta text (an arrow
		// or sign), not the stylesheet, so a reintroduced text-decoration
		// must fail this check.
		expect( statCardDeltaHasDirectionColour(
			'.mhmui-stat-card__delta--up { color: var( --mhmui-success-strong ); } .mhmui-stat-card__delta--down { color: var( --mhmui-danger-strong ); text-decoration: underline; }'
		) ).toBe( false );

		// Direction mark rule present but the colour dropped -- would silently
		// lose the WCAG 1.4.1 cue even though the coloured delta line itself
		// still renders fine.
		expect( deltaMarkInheritsColourAndHasSpacing(
			'.mhmui-stat-card__delta-mark { margin-right: 4px; }',
			'.mhmui-stat-card__delta-mark'
		) ).toBe( false );

		// Colour present but the mark is hidden -- it must never be able to
		// disappear, that IS the non-colour cue.
		expect( deltaMarkInheritsColourAndHasSpacing(
			'.mhmui-stat-card__delta-mark { color: inherit; margin-right: 4px; display: none; }',
			'.mhmui-stat-card__delta-mark'
		) ).toBe( false );
		expect( deltaMarkInheritsColourAndHasSpacing(
			'.mhmui-stat-card__delta-mark { color: inherit; margin-right: 4px; visibility: hidden; }',
			'.mhmui-stat-card__delta-mark'
		) ).toBe( false );

		// The rule for the mark itself is missing entirely -- only the delta
		// line's own colour rule is present.
		expect( deltaMarkInheritsColourAndHasSpacing(
			'.mhmui-stat-card__delta { color: red; }',
			'.mhmui-stat-card__delta-mark'
		) ).toBe( false );

		// Grid rule present but fixed tracks, not auto-fit -- would still wrap
		// nothing, since it never yields to the container's available space.
		expect( gridWrapsFromColumns(
			'.mhmui-stats-grid { grid-template-columns: repeat( 4, 1fr ); }',
			'.mhmui-stats-grid'
		) ).toBe( false );

		// Only the .mhmui-front ancestor is zeroed; the descendant compound
		// trails outside the :where(...) and still carries its own
		// specificity (0-1-0) -- exactly the bug this gate exists to catch.
		expect( allWhereSelectorsFullyWrapped(
			':where( .mhmui-front ) .x { }'
		) ).toBe( false );

		// No :where( selector at all -- "every one of them is fully wrapped"
		// used to be true over an empty set, so a stylesheet that lost all
		// six skin rules would have passed this gate silently.
		expect( allWhereSelectorsFullyWrapped(
			'.mhmui-front .mhmui-stat-card__label { color: red; }'
		) ).toBe( false );

		// L2 regression, mutated: the value's font-size put back inside
		// :where() only, leaving nothing but font-weight on the unwrapped
		// rule -- the reset that motivated this gate would beat font-size
		// again, so this must go red. (label/sub/delta given valid rules so
		// the failure is attributable to the value mutation specifically.)
		expect( frontHierarchyOutsideWhere(
			'.mhmui-front .mhmui-stat-card__value { font-weight: 600; } '
			+ ':where( .mhmui-front .mhmui-stat-card__value ) { font-size: 1.75rem; } '
			+ '.mhmui-front .mhmui-stat-card__label { font-size: 0.8125rem; } '
			+ '.mhmui-front .mhmui-stat-card__sub, .mhmui-front .mhmui-stat-card__delta { font-size: 0.75rem; }'
		) ).toBe( false );

		// F1 (reviewer-found, 2026-09-18): a SECOND, LATER value rule --
		// e.g. a bad merge/rebase reintroducing the pre-fix declaration --
		// appended after the correct one. The old ruleBody()-based check
		// (String.match without the `g` flag) only ever saw the first match
		// and stayed green here; a browser resolves the equal-specificity
		// tie by source order and renders the LATER rule, so the value goes
		// back to looking identical to its label. This must go red.
		expect( frontHierarchyOutsideWhere(
			'.mhmui-front .mhmui-stat-card__value { font-size: 1.75rem; font-weight: 600; } '
			+ '.mhmui-front .mhmui-stat-card__label { font-size: 0.8125rem; } '
			+ '.mhmui-front .mhmui-stat-card__sub, .mhmui-front .mhmui-stat-card__delta { font-size: 0.75rem; } '
			+ '.mhmui-front .mhmui-stat-card__value { font-size: 1rem; font-weight: 400; }'
		) ).toBe( false );

		// The margin-reset rule groups all four part selectors together for
		// an UNRELATED property -- it must not be mistaken for a second
		// hierarchy-declaring rule. A single, correct hierarchy rule
		// alongside it still reads as "exactly once" and must pass.
		expect( frontHierarchyOutsideWhere(
			'.mhmui-front .mhmui-stat-card__label, .mhmui-front .mhmui-stat-card__value, .mhmui-front .mhmui-stat-card__sub, .mhmui-front .mhmui-stat-card__delta { margin: 0; } '
			+ '.mhmui-front .mhmui-stat-card__value { font-size: 1.75rem; font-weight: 600; } '
			+ '.mhmui-front .mhmui-stat-card__label { font-size: 0.8125rem; } '
			+ '.mhmui-front .mhmui-stat-card__sub, .mhmui-front .mhmui-stat-card__delta { font-size: 0.75rem; }'
		) ).toBe( true );

		// The rule is missing entirely.
		expect( deltaSrIsVisuallyHidden(
			'.mhmui-stat-card__delta { color: red; }',
			'.mhmui-stat-card__delta-sr'
		) ).toBe( false );

		// Not clipped/positioned at all -- would render as plain visible text.
		expect( deltaSrIsVisuallyHidden(
			'.mhmui-stat-card__delta-sr { color: red; }',
			'.mhmui-stat-card__delta-sr'
		) ).toBe( false );

		// display:none -- hides it from the accessibility tree too, defeating
		// the entire point of an accessible-name span.
		expect( deltaSrIsVisuallyHidden(
			'.mhmui-stat-card__delta-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); display: none; }',
			'.mhmui-stat-card__delta-sr'
		) ).toBe( false );

		// visibility:hidden -- same defect as display:none, via a different
		// property.
		expect( deltaSrIsVisuallyHidden(
			'.mhmui-stat-card__delta-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); visibility: hidden; }',
			'.mhmui-stat-card__delta-sr'
		) ).toBe( false );
	} );
} );

describe( 'vertical rhythm is owned by the page shell (0.14.0)', () => {
	const admin = read( 'admin.css' );
	const front = read( 'front.css' );

	// 0.24.0: `.mhmui-toolbar` joins -- the button row under a KPI band was
	// spaced by no rule at all (Rentiva measured 0px, 2026-11-25) -- and so
	// does DataTable's `.mhmui-table-card`, the block that usually follows it.
	const MEMBERS = [
		'.mhmui-stats-grid',
		'.mhmui-widget',
		'.mhmui-pagination',
		'.mhmui-notice',
		'.mhmui-tabs',
		'.mhmui-page-header',
		'.mhmui-detail-layout',
		'.mhmui-toolbar',
		'.mhmui-table-card',
		// 0.27.0: the tabs bar was a direct child of the shell spaced by no
		// package rule (Rentiva measured 20px and 24px, 2026-11-25), and an
		// app's own block had no member class to wear at all.
		'.mhmui-tabs-bar',
		'.mhmui-section',
	];

	/** `.mhmui-section` is a rhythm hook and nothing else: any rule of its own
	 * in either kit would put a box model on every app block that wears it. */
	test( 'the section class carries no rule of its own in either kit', () => {
		for ( const [ name, css ] of [
			[ 'admin.css', admin ],
			[ 'front.css', front ],
		] ) {
			const own = selectorsNaming( css, '.mhmui-section' );
			// Exactly one selector names it: the shell's rhythm rule.
			expect( [ name, own.length ] ).toEqual( [ name, 1 ] );
			expect( own[ 0 ] ).toMatch( /-page > \* \+ :is\(/ );
		}
	} );

	/** Runs the same function the check above runs (Fable 0.27.0: an inline
	 * copy stayed green while the real parser missed rules inside @media). */
	test( 'the section-class check is not vacuous: a rule of its own is counted, inside @media too', () => {
		const css = `.x > * + :is( .mhmui-section ) { a: b; }
.mhmui-section { margin: 0; }
@media ( max-width: 600px ) { .y .mhmui-section { padding: 0; } }
/* .mhmui-section in a comment is not a rule */
.mhmui-section-x { a: b; }`;
		expect( selectorsNaming( css, '.mhmui-section' ) ).toHaveLength( 3 );
	} );

	const RHYTHM = `> * + :is( ${ MEMBERS.join( ', ' ) } )`;

	test( 'the stats grid no longer carries its own outer margin', () => {
		const body = ruleBody( admin, '.mhmui-stats-grid' );
		expect( body ).not.toBeNull();
		expect( body ).not.toMatch( /margin(-top|-block-start)?\s*:/ );
	} );

	test( 'the toolbar has a rule in both kits and carries no outer margin of its own', () => {
		for ( const [ name, css, sel ] of [
			[ 'admin.css', admin, '.mhmui-toolbar' ],
			[ 'front.css', front, '.mhmui-front .mhmui-toolbar' ],
		] ) {
			const body = ruleBody( css, sel );
			expect( [ name, body ] ).not.toEqual( [ name, null ] );
			expect( body ).toMatch( /display:\s*flex/ );
			expect( body ).toMatch( /flex-wrap:\s*wrap/ );
			expect( body ).toMatch( /gap:\s*var\(\s*--mhmui-space-2\s*\)/ );
			expect( body ).not.toMatch( /margin[a-z-]*\s*:/ );
		}
	} );

	/** The member list is written in three places a consumer reads: the two
	 * shells' selectors and the README table. A member added to one and not
	 * the others is the gap this release closes, so the README list is pinned
	 * to the same array as the CSS. */
	test( 'both READMEs list exactly the shell rhythm members', () => {
		for ( const file of [ 'README.md', 'README-tr.md' ] ) {
			const text = readFileSync( join( __dirname, '..', '..', file ), 'utf8' );
			const line = text.split( '\n' ).find( ( l ) => l.startsWith( 'Rhythm members:' ) || l.startsWith( 'Ritim üyeleri:' ) );
			expect( [ file, line ] ).not.toEqual( [ file, undefined ] );
			const listed = [ ...line.matchAll( /`([^`]+)`/g ) ].map( ( m ) => m[ 1 ] );
			expect( [ file, listed ] ).toEqual( [ file, MEMBERS ] );
		}
	} );

	test( 'both shells space their kit-member children with --mhmui-space-3', () => {
		for ( const [ name, css, shell ] of [
			[ 'admin.css', admin, '.mhmui-admin-page' ],
			[ 'front.css', front, '.mhmui-front-page' ],
		] ) {
			const body = ruleBody( css, `${ shell } ${ RHYTHM }` );
			expect( [ name, body ] ).not.toEqual( [ name, null ] );
			expect( body ).toMatch( /margin-block-start:\s*var\(\s*--mhmui-space-3\s*\)/ );
		}
	} );

	/** Branch audit 2026-09-23 (M-5, re-graded Important): a sticky aside
	 * taller than the viewport stays pinned at its top, so its bottom -- the
	 * decision buttons under an open reason field -- sits off screen until the
	 * main column ends, and keyboard focus landing there is not scrolled into
	 * view. The aside is capped at the viewport and scrolls on its own. */
	test( 'the sticky detail aside never outgrows the viewport', () => {
		const body = ruleBody( admin, '.mhmui-detail-layout__aside' );
		expect( body ).not.toBeNull();
		expect( body ).toMatch( /position:\s*sticky/ );
		expect( body ).toMatch( /max-height:\s*calc\(\s*100vh\s*-/ );
		expect( body ).toMatch( /overflow-y:\s*auto/ );
	} );

	/** rentiva-dev 2026-11-26 (Places screen, 390px): stacked at <= 782px,
	 * an aside placed BEFORE main (a form above its table) stayed sticky and,
	 * once a collapsed Widget left it short, covered the toolbar while the
	 * table scrolled under it. Stacked, there is nothing to pin beside; the
	 * aside flows, and the viewport cap goes with the pin. */
	test( 'the stacked detail aside does not pin at 782px and below', () => {
		const body = ruleBody(
			mediaBlock( admin, '( max-width: 782px )' ),
			'.mhmui-detail-layout__aside'
		);
		expect( body ).not.toBeNull();
		expect( body ).toMatch( /position:\s*static/ );
		expect( body ).toMatch( /max-height:\s*none/ );
		expect( body ).toMatch( /overflow-y:\s*visible/ );
	} );

	/** README "Known limit" until 0.29.3: above 782px the columns also stack
	 * in a container under ~800px (a folded menu, a sidebar), and the aside
	 * kept pinning there. The layout is a named inline-size container; the
	 * query's width is exactly where the columns wrap -- main basis + gap +
	 * aside basis, read from the sheet and the token, so a changed basis or
	 * --mhmui-space-4 turns this red instead of leaving the pin a few pixels
	 * off. The query comes after the base aside rule (same selector). */
	test( 'the aside stops pinning where the columns wrap, at any viewport (0.29.4)', () => {
		const px = ( s ) => Number( ( s.match( /(\d+(?:\.\d+)?)px/ ) || [] )[ 1 ] );
		const basis = ( sel ) => px( ( ruleBody( admin, sel ).match( /flex:\s*[\d.]+\s+[\d.]+\s+([^;]+);/ ) || [] )[ 1 ] || '' );
		const space4 = px( ( admin.match( /--mhmui-space-4:\s*([^;]+);/ ) || [] )[ 1 ] || '' );
		const wrapAt = basis( '.mhmui-detail-layout__main' ) + space4 + basis( '.mhmui-detail-layout__aside' );
		expect( wrapAt ).toBe( 800 );

		const layout = ruleBody( admin, '.mhmui-detail-layout' );
		expect( layout ).toMatch( /container:\s*mhmui-detail\s*\/\s*inline-size/ );
		// Not the side-by-side width: the intrinsic size is also the
		// minimum, and 800px there pushed a 600px parent off the page (Fable
		// 0.29.4). The aside's basis, and min-width: 0 for flex/grid items.
		expect( layout ).toMatch(
			new RegExp(
				'contain-intrinsic-inline-size:\\s*' +
					basis( '.mhmui-detail-layout__aside' ) +
					'px\\s*;'
			)
		);
		expect( layout ).toMatch( /min-width:\s*0\s*;/ );
		expect( layout ).toMatch( /gap:\s*var\(\s*--mhmui-space-4\s*\)/ );

		const queries = [];
		postcss.parse( admin ).walkAtRules( 'container', ( at ) => {
			if ( /^mhmui-detail\b/.test( at.params ) ) {
				queries.push( at );
			}
		} );
		expect( queries.map( ( q ) => q.params.replace( /\s+/g, ' ' ) ) ).toEqual( [
			`mhmui-detail (width < ${ wrapAt }px)`,
		] );
		const inside = [];
		queries[ 0 ].walkRules( '.mhmui-detail-layout__aside', ( r ) => inside.push( r.toString() ) );
		expect( inside.length ).toBe( 1 );
		expect( inside[ 0 ] ).toMatch( /position:\s*static/ );
		expect( inside[ 0 ] ).toMatch( /max-height:\s*none/ );
		expect( inside[ 0 ] ).toMatch( /overflow-y:\s*visible/ );

		let baseOffset = null;
		postcss.parse( admin ).walkRules( '.mhmui-detail-layout__aside', ( r ) => {
			if ( r.parent.type === 'root' && null === baseOffset ) {
				baseOffset = r.source.start.offset;
			}
		} );
		expect( queries[ 0 ].source.start.offset ).toBeGreaterThan( baseOffset );
	} );

	/** Fable 0.27.3: the narrow rule overrides by ORDER (same selector), so a
	 * move above the base rule would leave the text test green and the
	 * override dead. And since the table scroll box is positioned, the pinned
	 * aside needs its own layer, or a table under it paints over it where the
	 * columns stack above 782px. */
	test( 'the narrow aside rule comes after the base rule; the pinned aside has a layer', () => {
		const at = [];
		postcss.parse( admin ).walkRules( '.mhmui-detail-layout__aside', ( rule ) => {
			at.push( { media: rule.parent.type === 'atrule', offset: rule.source.start.offset, rule } );
		} );
		const base = at.find( ( r ) => ! r.media );
		const narrow = at.find( ( r ) => r.media );
		expect( base ).toBeDefined();
		expect( narrow ).toBeDefined();
		expect( narrow.offset ).toBeGreaterThan( base.offset );
		// Above every positioned box in main that sets its own layer, not tied
		// with one: on a tie the later box paints over an aside written first
		// (0.29.2 -- a collapsible Widget's actions are at z-index 1).
		const zOf = ( rule ) => {
			let z = null;
			rule.walkDecls( 'z-index', ( d ) => {
				z = Number( d.value );
			} );
			return z;
		};
		const asideZ = zOf( base.rule );
		expect( asideZ ).toBeGreaterThanOrEqual( 2 );
		// Every other z-index the kit sets, not only the one known today.
		const others = [];
		postcss.parse( admin ).walkRules( ( rule ) => {
			if ( ! rule.selector.includes( '__aside' ) && null !== zOf( rule ) ) {
				others.push( zOf( rule ) );
			}
		} );
		expect( others.length ).toBeGreaterThan( 0 ); // .mhmui-widget__actions today.
		expect( asideZ ).toBeGreaterThan( Math.max( ...others ) );
	} );

	test( 'ConfirmButton targets are at least 44px (WCAG 2.2 2.5.8 asks 24; the kit asks 44)', () => {
		const body = ruleBody(
			admin,
			'.mhmui-confirm:is( .mhmui-confirm--primary, .mhmui-confirm--secondary, .mhmui-confirm--danger ) button[type="button"].mhmui-confirm__trigger,\n.mhmui-confirm:is( .mhmui-confirm--primary, .mhmui-confirm--secondary, .mhmui-confirm--danger ) button[type="button"].mhmui-confirm__confirm,\n.mhmui-confirm:is( .mhmui-confirm--primary, .mhmui-confirm--secondary, .mhmui-confirm--danger ) button[type="button"].mhmui-confirm__cancel'
		);
		expect( body ).not.toBeNull();
		expect( body ).toMatch( /min-height:\s*44px/ );
	} );

	/** Finding 7 (2026-09-20, final fix wave): the OLD check only banned the
	 * literal shape `> * + *`, so `.mhmui-admin-page > * + p` or
	 * `> *:not(h1) + *` still targeted a core-owned element (any `p`, any
	 * unwrapped `*`) while staying green -- the gate's name promised more than
	 * its regex measured. Narrowed the name, widened the ban: whatever the
	 * LAST combinator in a shell-prefixed selector introduces must be a
	 * `:is(...)` group -- exactly the shape the real rhythm rule already uses
	 * (`.mhmui-admin-page > * + :is( .mhmui-stats-grid, … )`). Comments are
	 * stripped first (ruleBody()'s own habit, and kit-parity.test.js's
	 * classUniverse()) so a docblock describing the ban is never mistaken for
	 * a violation of it.
	 * Reads through rules() (B-3), so a rule inside an at-rule is seen too. */
	function rhythmTargetsAreWrapped( css ) {
		let found = 0;
		for ( const [ sel ] of rules( css ) ) {
			const shellMatch = sel.match( /mhmui-(?:admin|front)-page\s*>\s*[^+{}]*\+\s*(.*)$/ );
			if ( ! shellMatch ) {
				continue;
			}
			found++;
			if ( ! shellMatch[ 1 ].startsWith( ':is(' ) ) {
				return false;
			}
		}
		return found >= 1;
	}

	test( 'the rhythm never targets core-owned elements', () => {
		// The real rule wraps its target in :is(...) -- this must stay green
		// for both shipped stylesheets.
		for ( const css of [ admin, front ] ) {
			expect( rhythmTargetsAreWrapped( css ) ).toBe( true );
		}
	} );

	test( 'M15 mutation: `> * + p` (an unwrapped tag, the bypass the finding named) goes red', () => {
		expect( rhythmTargetsAreWrapped(
			'.mhmui-admin-page > * + p { margin-block-start: var( --mhmui-space-3 ); }'
		) ).toBe( false );
	} );

	test( 'M15 mutation: `> * + *` (the OLD literal ban, still unwrapped) goes red', () => {
		expect( rhythmTargetsAreWrapped(
			'.mhmui-admin-page > * + * { margin-block-start: var( --mhmui-space-3 ); }'
		) ).toBe( false );
	} );

	test( 'M15 baseline: the shipped shape (`+ :is(...)`) is green', () => {
		expect( rhythmTargetsAreWrapped(
			'.mhmui-admin-page > * + :is( .mhmui-stats-grid, .mhmui-widget ) { margin-block-start: var( --mhmui-space-3 ); }'
		) ).toBe( true );
	} );

	test( 'the check is not vacuous: ruleBody finds nothing for an absent selector', () => {
		expect( ruleBody( admin, '.mhmui-admin-page > * + * + *' ) ).toBeNull();
	} );

	test( 'rhythmTargetsAreWrapped is not vacuous: no shell-prefixed combinator selector at all', () => {
		expect( rhythmTargetsAreWrapped( '.mhmui-stats-grid { margin: 0; }' ) ).toBe( false );
	} );
} );

/**
 * Specificity [ids, classes, types] of one complex selector. :where() counts
 * zero; :is()/:not()/:has() count their most specific argument; any other
 * pseudo-class counts as a class; pseudo-elements count as a type.
 */
function specificity( selector ) {
	let s = selector;
	const score = [ 0, 0, 0 ];
	const add = ( v ) => {
		score[ 0 ] += v[ 0 ];
		score[ 1 ] += v[ 1 ];
		score[ 2 ] += v[ 2 ];
	};
	const re = /:(where|is|not|has)\(/;
	let m;
	while ( ( m = re.exec( s ) ) !== null ) {
		let depth = 1;
		let i = m.index + m[ 0 ].length;
		for ( ; i < s.length && depth > 0; i++ ) {
			depth += s[ i ] === '(' ? 1 : s[ i ] === ')' ? -1 : 0;
		}
		const inner = s.slice( m.index + m[ 0 ].length, i - 1 );
		if ( m[ 1 ] !== 'where' ) {
			const best = splitTopLevelCommas( inner )
				.map( ( a ) => specificity( a.trim() ) )
				.sort( compareSpecificity )
				.pop();
			add( best );
		}
		s = s.slice( 0, m.index ) + ' ' + s.slice( i );
	}
	s = s.replace( /\[[^\]]*\]/g, () => {
		score[ 1 ]++;
		return ' ';
	} );
	s = s.replace( /::[\w-]+/g, () => {
		score[ 2 ]++;
		return ' ';
	} );
	score[ 0 ] += ( s.match( /#[\w-]+/g ) || [] ).length;
	score[ 1 ] += ( s.match( /\.[\w-]+/g ) || [] ).length;
	score[ 1 ] += ( s.match( /:[\w-]+/g ) || [] ).length;
	score[ 2 ] += ( s.replace( /[#.:][\w-]+/g, ' ' ).match( /(^|[\s>+~])[a-z][\w-]*/gi ) || [] ).length;
	return score;
}

function compareSpecificity( a, b ) {
	return a[ 0 ] - b[ 0 ] || a[ 1 ] - b[ 1 ] || a[ 2 ] - b[ 2 ];
}

/**
 * Every [ selector, body, atRules ] triple in a stylesheet, in source order.
 *
 * Reads through postcss (audit of #36, B-3; plan audit Codex F2): a rule
 * inside @media / @container / @supports / @keyframes comes back with the
 * at-rule chain in `atRules`, outermost first; an unconditional rule has
 * `[]`. `body` is the rule's declarations as `prop: value;`, one space apart,
 * `!important` kept. CSS postcss cannot parse, and a style rule nested in
 * another (CSS nesting, which this package does not write), THROW: a gate
 * that cannot read its input fails loudly instead of measuring nothing.
 */
function rules( css ) {
	let root;
	try {
		root = postcss.parse( css );
	} catch ( error ) {
		throw new Error( `rules(): ${ error.message }` );
	}
	const out = [];
	root.walkRules( ( rule ) => {
		const atRules = [];
		for ( let p = rule.parent; p && p.type !== 'root'; p = p.parent ) {
			if ( p.type === 'rule' ) {
				throw new Error(
					`rules(): nested style rule under "${ p.selector }" is not supported`
				);
			}
			atRules.unshift( `@${ p.name } ${ p.params }`.trim() );
		}
		const body = rule.nodes
			.filter( ( n ) => n.type === 'decl' )
			.map(
				( d ) =>
					`${ d.prop }: ${ d.value }${ d.important ? ' !important' : '' };`
			)
			.join( ' ' );
		for ( const sel of rule.selectors ) {
			out.push( [ sel.trim(), body, atRules ] );
		}
	} );
	return out;
}

/**
 * ConfirmButton renders WordPress's `.button` and lives in wp-admin, so every
 * rule the kit sets on it competes with core's buttons.css. Measured on WP
 * 7.1.2 (wp-includes/css/buttons.css): `.wp-core-ui .button` (0,2,0) sets
 * min-height 40px and a transparent background; `.wp-core-ui .button:hover`,
 * `:focus`, `:active` (0,3,0) set background, border and colour. The 0.15.0
 * kit rules were (0,1,0) and (0,2,0): in the browser the targets measured 40px
 * and a focused primary confirm lost its fill (Rentiva consumer check,
 * 2026-09-24). The layout test above read the CSS TEXT and stayed green.
 * These tests read what decides the cascade: specificity.
 */
describe( 'ConfirmButton wins the cascade against WordPress core buttons', () => {
	const admin = read( 'admin.css' );
	const all = rules( admin );
	const CORE_STATE = [ 0, 3, 0 ]; // .wp-core-ui .button:focus (and :hover, :active)
	// The heaviest rule core sizes a .button with, measured on WP 7.1.2:
	// `.wp-core-ui .button-group.button-{compact,small,large,hero} .button`
	// (buttons.css:74-104) at (0,4,0) -- the small group sets 24px. Below
	// that: `.wp-core-ui .tablenav .button` (forms.css:564, 32px; 40px under
	// 782px, :1774) and `.wp-core-ui .button.button-small` (buttons.css:82)
	// at (0,3,0). A ConfirmButton in a list table's tablenav fell to 32px at
	// (0,2,1) (audit of #36, B-6; plan audit, Codex F1).
	const CORE_CONTEXT = [ 0, 4, 0 ];

	test( 'the specificity helper agrees with the spec on known selectors', () => {
		expect( specificity( '.wp-core-ui .button' ) ).toEqual( [ 0, 2, 0 ] );
		expect( specificity( '.wp-core-ui .button:focus' ) ).toEqual( [ 0, 3, 0 ] );
		expect( specificity( '.a :is( .b, #c )' ) ).toEqual( [ 1, 1, 0 ] );
		expect( specificity( ':where( .a ) .b' ) ).toEqual( [ 0, 1, 0 ] );
		expect( specificity( 'input#publish' ) ).toEqual( [ 1, 0, 1 ] );
		expect( specificity( '.wp-core-ui .tablenav .button' ) ).toEqual( [ 0, 3, 0 ] );
		expect( specificity( '.wp-core-ui .button-group.button-small .button' ) ).toEqual( [ 0, 4, 0 ] );
		expect(
			specificity(
				'.mhmui-confirm:is( .mhmui-confirm--primary, .mhmui-confirm--danger ) button[type="button"].mhmui-confirm__trigger'
			)
		).toEqual( [ 0, 4, 1 ] );
	} );

	// A rule inside @media/@container wins only under its condition, so it
	// never counts as the rule that beats core everywhere (B-3).
	test( 'every 44px target outranks core, in every context core sizes a .button', () => {
		const targets = all.filter(
			( [ sel, body, at ] ) =>
				at.length === 0 &&
				/min-height:\s*44px/.test( body ) &&
				/mhmui-confirm__/.test( sel )
		);
		for ( const part of [
			'mhmui-confirm__trigger',
			'mhmui-confirm__confirm',
			'mhmui-confirm__cancel',
		] ) {
			expect( [ part, targets.some( ( [ sel ] ) => sel.includes( part ) ) ] ).toEqual( [ part, true ] );
		}
		for ( const [ sel ] of targets ) {
			expect( [ sel, compareSpecificity( specificity( sel ), CORE_CONTEXT ) > 0 ] ).toEqual( [ sel, true ] );
		}
	} );

	test.each( [
		[ 'primary', 'background' ],
		[ 'primary', 'border-color' ],
		[ 'danger', 'color' ],
		[ 'danger', 'border-color' ],
		// Core tints a hovered/active .button with the theme colour; a danger
		// button must not turn blue-ish (audit of #36, B-2).
		[ 'danger', 'background' ],
	] )( 'the %s variant keeps its %s on :focus, :hover and :active', ( variant, prop ) => {
		for ( const state of [ 'focus', 'hover', 'active' ] ) {
			const winners = all.filter(
				( [ sel, body, at ] ) =>
					at.length === 0 &&
					sel.includes( `mhmui-confirm--${ variant }` ) &&
					sel.includes( 'mhmui-confirm__confirm' ) &&
					sel.includes( `:${ state }` ) &&
					new RegExp( `(^|[;\\s])${ prop }\\s*:` ).test( body ) &&
					compareSpecificity( specificity( sel ), CORE_STATE ) > 0
			);
			expect( [ variant, state, winners.length > 0 ] ).toEqual( [ variant, state, true ] );
		}
	} );

	// The ring is the visible half of focus: core's :focus box-shadow (0,3,0)
	// must not win (audit of #36, B-4).
	test.each( [ [ 'primary' ], [ 'danger' ] ] )( 'the %s focus ring outranks core', ( variant ) => {
		const ring = all.filter(
			( [ sel, body, at ] ) =>
				at.length === 0 &&
				sel.includes( `mhmui-confirm--${ variant }` ) &&
				sel.includes( 'mhmui-confirm__confirm' ) &&
				sel.includes( ':focus' ) &&
				/(^|[;\s])box-shadow\s*:/.test( body ) &&
				compareSpecificity( specificity( sel ), CORE_STATE ) > 0
		);
		expect( [ variant, ring.length > 0 ] ).toEqual( [ variant, true ] );
	} );

	/**
	 * Busy and locked buttons are aria-disabled, focusable, and show busyText.
	 * Core forces their text to #8a8a8a !important (buttons.css:224-228) --
	 * a !important the kit cannot and must not fight. So the fill has to move
	 * instead, as core does for .button-primary[disabled]: grey text on the
	 * accent fill measured 1.50:1, and 1.26:1 under the old opacity (audit of
	 * #36, B-1/B-5).
	 */
	test( 'an aria-disabled button carries no opacity', () => {
		const faded = all.filter( ( [ sel, body ] ) => sel.includes( 'aria-disabled' ) && /(^|[;\s])opacity\s*:/.test( body ) );
		expect( faded.map( ( [ sel ] ) => sel ) ).toEqual( [] );
	} );

	test( 'a locked primary drops its fill, and that rule wins over the primary state rules', () => {
		const order = all.map( ( [ sel ] ) => sel );
		const stateRules = all.filter(
			( [ sel, body ] ) => sel.includes( 'mhmui-confirm--primary' ) && ! sel.includes( 'aria-disabled' ) && /(^|[;\s])background\s*:/.test( body )
		);
		const locked = all.filter(
			( [ sel, body, at ] ) =>
				at.length === 0 &&
				sel.includes( 'mhmui-confirm--primary' ) &&
				sel.includes( 'aria-disabled="true"' ) &&
				/(^|[;\s])background\s*:\s*var\(\s*--mhmui-surface\s*\)/.test( body )
		);
		expect( locked.length ).toBeGreaterThan( 0 );
		expect( stateRules.length ).toBeGreaterThan( 0 );
		const [ lockedSel ] = locked[ locked.length - 1 ];
		for ( const [ sel ] of stateRules ) {
			const cmp = compareSpecificity( specificity( lockedSel ), specificity( sel ) );
			const later = order.lastIndexOf( lockedSel ) > order.indexOf( sel );
			expect( [ sel, cmp > 0 || ( cmp === 0 && later ) ] ).toEqual( [ sel, true ] );
		}
	} );

	/**
	 * A locked danger confirm kept the danger border and differed from the
	 * live one by text colour alone (core's #8a8a8a). The border goes neutral
	 * too, so the lock has a second cue (audit of #36 round 2, N-2). The
	 * danger state rules are (0,4,1) as well, so the locked rule must come
	 * later in the source.
	 */
	test( 'a locked danger drops its border colour, and that rule wins over the danger state rules', () => {
		const order = all.map( ( [ sel ] ) => sel );
		const stateRules = all.filter(
			( [ sel, body, at ] ) =>
				at.length === 0 &&
				sel.includes( 'mhmui-confirm--danger' ) &&
				! sel.includes( 'aria-disabled' ) &&
				/(^|[;\s])border-color\s*:/.test( body )
		);
		const locked = all.filter(
			( [ sel, body, at ] ) =>
				at.length === 0 &&
				sel.includes( 'mhmui-confirm--danger' ) &&
				sel.includes( 'mhmui-confirm__confirm' ) &&
				sel.includes( 'aria-disabled="true"' ) &&
				/(^|[;\s])border-color\s*:\s*var\(\s*--mhmui-border\s*\)/.test( body )
		);
		expect( locked.length ).toBeGreaterThan( 0 );
		expect( stateRules.length ).toBeGreaterThan( 0 );
		const [ lockedSel ] = locked[ locked.length - 1 ];
		for ( const [ sel ] of stateRules ) {
			const cmp = compareSpecificity( specificity( lockedSel ), specificity( sel ) );
			const later = order.lastIndexOf( lockedSel ) > order.indexOf( sel );
			expect( [ sel, cmp > 0 || ( cmp === 0 && later ) ] ).toEqual( [ sel, true ] );
		}
	} );

	/**
	 * Core greys only the text of an aria-disabled .button (buttons.css:224);
	 * its blue border stays (fill transparent, see above). A locked secondary trigger
	 * therefore looked live next to a locked kit Button (grey fill, divider
	 * border) on the same screen (Temzilo 1.2.0 review, 2026-11-30). Every
	 * button the kit does not fill -- the secondary trigger and confirm, and
	 * the default-size cancel -- takes the kit Button's locked look, and that
	 * rule outranks core's (0,3,0) :hover / :focus. Focused, the border is
	 * left to core: the divider grey shrank the focus cue to core's 1px
	 * ring (Fable, 0.29.3 audit).
	 */
	test( 'a locked unfilled button takes the kit Button locked look (0.29.3)', () => {
		const cases = [
			[ 'mhmui-confirm--secondary', 'mhmui-confirm__trigger' ],
			[ 'mhmui-confirm--secondary', 'mhmui-confirm__confirm' ],
			[ ':not( .mhmui-confirm--compact )', 'mhmui-confirm__cancel' ],
		];
		const find = ( scope, part, decl ) =>
			all.filter(
				( [ sel, body, at ] ) =>
					at.length === 0 &&
					sel.includes( scope ) &&
					sel.includes( part ) &&
					sel.includes( 'aria-disabled="true"' ) &&
					decl.test( body )
			);
		for ( const [ scope, part ] of cases ) {
			const fill = find( scope, part, /(^|[;\s])background\s*:\s*var\(\s*--mhmui-neutral-soft\s*\)/ );
			const border = find( scope, part, /(^|[;\s])border-color\s*:\s*var\(\s*--mhmui-border-divider\s*\)/ );
			expect( [ scope, part, fill.length, border.length ] ).toEqual( [ scope, part, 1, 1 ] );
			expect( border[ 0 ][ 0 ] ).toContain( ':not( :focus )' );
			for ( const [ sel ] of [ ...fill, ...border ] ) {
				expect(
					compareSpecificity( specificity( sel ), CORE_STATE )
				).toBeGreaterThan( 0 );
			}
		}
	} );
} );

describe( 'ConfirmButton compact size (0.16.0)', () => {
	const all = rules( read( 'admin.css' ) );
	const MOBILE = '@media ( max-width: 782px )';
	const PARTS = [ 'trigger', 'confirm', 'cancel' ];
	const minHeightRows = ( part, at ) =>
		all.filter(
			( [ sel, body, a ] ) =>
				a.join( '|' ) === at.join( '|' ) &&
				sel.includes( 'mhmui-confirm--compact' ) &&
				sel.includes( 'mhmui-confirm__' + part ) &&
				/min-height:/.test( body )
		);

	test( 'compact confirm targets are 36px on desktop and 44px at 782px and below, and outrank core', () => {
		for ( const part of PARTS ) {
			const desk = minHeightRows( part, [] );
			const mob = minHeightRows( part, [ MOBILE ] );
			expect( [ part, desk.length > 0, mob.length > 0 ] ).toEqual( [ part, true, true ] );
			for ( const [ sel, body ] of desk ) {
				expect( /min-height:\s*36px/.test( body ) ).toBe( true );
				expect( [ sel, compareSpecificity( specificity( sel ), [ 0, 4, 1 ] ) >= 0 ] ).toEqual( [ sel, true ] );
			}
			for ( const [ sel, body ] of mob ) {
				expect( /min-height:\s*44px/.test( body ) ).toBe( true );
				expect( [ sel, compareSpecificity( specificity( sel ), [ 0, 4, 1 ] ) >= 0 ] ).toEqual( [ sel, true ] );
			}
		}
	} );

	test( 'compact desktop rules outrank the 44px base rules, so 36px wins', () => {
		const base = all.filter(
			( [ sel, body, at ] ) => at.length === 0 && ! sel.includes( '--compact' ) && /min-height:\s*44px/.test( body )
		);
		for ( const part of PARTS ) {
			const [ [ csel ] ] = minHeightRows( part, [] );
			for ( const [ bsel ] of base.filter( ( [ s ] ) => s.includes( 'mhmui-confirm__' + part ) ) ) {
				expect( [ bsel, compareSpecificity( specificity( csel ), specificity( bsel ) ) > 0 ] ).toEqual( [ bsel, true ] );
			}
		}
	} );

	test( 'compact root aligns to the start and the prompt is a box', () => {
		const root = all.find( ( [ s, , a ] ) => a.length === 0 && s === '.mhmui-confirm.mhmui-confirm--compact' );
		expect( root && /align-items:\s*flex-start/.test( root[ 1 ] ) ).toBe( true );
		const box = all.find( ( [ s, , a ] ) => a.length === 0 && s.includes( '--compact' ) && s.includes( 'mhmui-confirm__prompt' ) );
		expect( box ).toBeTruthy();
		expect( box[ 1 ] ).toMatch( /padding:\s*12px/ );
		expect( box[ 1 ] ).toMatch( /background:\s*var\(\s*--mhmui-neutral-soft\s*\)/ );
		expect( box[ 1 ] ).toMatch( /border:\s*1px solid var\(\s*--mhmui-border-divider\s*\)/ );
	} );

	test( 'the compact prompt box stretches while the root keeps the trigger at the start', () => {
		const box = all.find( ( [ s, , a ] ) => a.length === 0 && s.includes( '--compact' ) && s.includes( 'mhmui-confirm__prompt' ) );
		expect( box[ 1 ] ).toMatch( /align-self:\s*stretch/ );
	} );

	test( 'a focused filled danger confirm has a ring that is not the fill colour alone', () => {
		const focus = all.filter(
			( [ s, b, a ] ) =>
				a.length === 0 &&
				s.includes( 'mhmui-confirm--compact' ) &&
				s.includes( 'mhmui-confirm--danger' ) &&
				s.includes( 'mhmui-confirm__confirm' ) &&
				/:focus$/.test( s ) &&
				/box-shadow:\s*0 0 0 2px var\(\s*--mhmui-surface\s*\),\s*0 0 0 4px var\(\s*--mhmui-danger-ink\s*\)/.test( b )
		);
		expect( focus.length ).toBeGreaterThan( 0 );
		const rival = all.filter(
			( [ s, b, a ] ) =>
				a.length === 0 &&
				s.includes( 'mhmui-confirm--danger' ) &&
				! s.includes( '--compact' ) &&
				s.includes( ':focus' ) &&
				/box-shadow/.test( b )
		);
		const order = all.map( ( [ s ] ) => s );
		for ( const [ r ] of rival ) {
			const cmp = compareSpecificity( specificity( focus[ 0 ][ 0 ] ), specificity( r ) );
			expect( [ r, cmp > 0 || ( cmp === 0 && order.indexOf( focus[ 0 ][ 0 ] ) > order.indexOf( r ) ) ] ).toEqual( [ r, true ] );
		}
	} );
} );

describe( 'Button sizes (0.16.0)', () => {
	const all = rules( read( 'admin.css' ) );
	const MOBILE = '@media ( max-width: 782px )';
	const minHeight = ( sel, at ) => {
		const row = all.find( ( [ s, b, a ] ) => s === sel && a.join( '|' ) === at.join( '|' ) && /min-height:/.test( b ) );
		return row ? /min-height:\s*([\d.]+px)/.exec( row[ 1 ] )[ 1 ] : null;
	};

	test( 'button sizes: md 36px, sm 32px, both 44px at 782px and below', () => {
		expect( minHeight( '.mhmui-button--md', [] ) ).toBe( '36px' );
		expect( minHeight( '.mhmui-button--sm', [] ) ).toBe( '32px' );
		expect( minHeight( '.mhmui-button--md', [ MOBILE ] ) ).toBe( '44px' );
		expect( minHeight( '.mhmui-button--sm', [ MOBILE ] ) ).toBe( '44px' );
	} );

	test( 'a natively disabled button is drawn like an aria-disabled one', () => {
		for ( const state of [ ':disabled', '[aria-disabled="true"]' ] ) {
			const row = all.find( ( [ s, , a ] ) => a.length === 0 && s.includes( 'mhmui-button--secondary' ) && s.includes( state ) );
			expect( [ state, !! row ] ).toEqual( [ state, true ] );
		}
	} );
} );


/**
 * The parser every cascade check below stands on (audit of #36, B-3). The
 * first version matched `sel { body }` with one flat regex: a rule inside
 * @media/@container came back as the "selector" `@media ( … )` with a torn
 * body, and the rule itself vanished from every check -- measured 2026-09-26
 * on the two legacy .mhm-stats-grid rules in admin.css. A hand-counted
 * replacement was then measured wrong on braces inside strings and a stray
 * `}` (plan audit, Codex F2 / Fable m-1), so this reads through postcss.
 */
describe( 'rules() reads the stylesheet the way the cascade does', () => {
	test( 'a rule inside an at-rule comes back, with the at-rule prelude', () => {
		const css =
			'.a { color: red; }\n@container ( min-width: 1px ) {\n\t.b, .c { min-height: 44px; }\n}\n.d { color: blue; }';
		expect( rules( css ) ).toEqual( [
			[ '.a', 'color: red;', [] ],
			[ '.b', 'min-height: 44px;', [ '@container ( min-width: 1px )' ] ],
			[ '.c', 'min-height: 44px;', [ '@container ( min-width: 1px )' ] ],
			[ '.d', 'color: blue;', [] ],
		] );
	} );

	test( 'nested at-rules stack outermost first', () => {
		expect(
			rules(
				'@media print { @supports ( display: grid ) { .a { x: y; } } }'
			).map( ( [ sel, , at ] ) => [ sel, at ] )
		).toEqual( [
			[ '.a', [ '@media print', '@supports ( display: grid )' ] ],
		] );
	} );

	test( 'a statement at-rule before a rule is not part of its selector', () => {
		expect(
			rules( '@import url( x.css );\n.a { color: red; }' ).map(
				( [ sel ] ) => sel
			)
		).toEqual( [ '.a' ] );
	} );

	test( 'a brace inside a string is text, not structure', () => {
		expect(
			rules( '.a { content: "}"; min-height: 44px; }\n.b { content: "{"; }' )
		).toEqual( [
			[ '.a', 'content: "}"; min-height: 44px;', [] ],
			[ '.b', 'content: "{";', [] ],
		] );
	} );

	test( '@keyframes steps come back inside their at-rule, so they never count as unconditional', () => {
		expect(
			rules( '@keyframes spin { from { x: 0; } to { x: 1; } }' ).map(
				( [ sel, , at ] ) => [ sel, at ]
			)
		).toEqual( [
			[ 'from', [ '@keyframes spin' ] ],
			[ 'to', [ '@keyframes spin' ] ],
		] );
	} );

	test( 'the shipped stylesheets: no at-rule is read as a selector', () => {
		for ( const f of [ 'admin.css', 'front.css', 'pro.css' ] ) {
			const torn = rules( read( f ) )
				.map( ( [ sel ] ) => sel )
				.filter( ( sel ) => sel.startsWith( '@' ) );
			expect( [ f, torn ] ).toEqual( [ f, [] ] );
		}
		const inMedia = rules( read( 'admin.css' ) )
			.filter( ( [ , , at ] ) => at.length > 0 )
			.map( ( [ sel, , at ] ) => [ sel, at ] );
		expect( inMedia ).toEqual(
			expect.arrayContaining( [
				[ '.mhm-stats-grid', [ '@media ( max-width: 782px )' ] ],
				[ '.mhm-stats-grid', [ '@media ( max-width: 480px )' ] ],
			] )
		);
	} );

	test.each( [
		[ 'an unclosed block', '.a { color: red;' ],
		[ 'a stray closing brace', '.a { color: red; } }' ],
		[ 'a nested style rule', '.a { color: red; .b { color: blue; } }' ],
	] )( '%s throws instead of measuring nothing', ( _name, css ) => {
		expect( () => rules( css ) ).toThrow( /rules\(\)/ );
	} );
} );

describe( 'mediaBlock() lets ruleBody() read inside an @media block', () => {
	const css =
		'.a { x: 1; }\n@media ( max-width: 782px ) {\n\t.b { min-height: 44px; }\n\t.c { y: 2; }\n}\n@media print { .b { z: 3; } }\n@media (max-width:782px) { .d { w: 4; } }';

	test( 'the first rule of a block is readable, and blocks with the same query are joined', () => {
		expect( ruleBody( css, '.b' ) ).toBeNull(); // the gap this helper closes
		const block = mediaBlock( css, '( max-width: 782px )' );
		expect( ruleBody( block, '.b' ).trim() ).toBe( 'min-height: 44px;' );
		expect( ruleBody( block, '.d' ).trim() ).toBe( 'w: 4;' );
		expect( ruleBody( block, '.a' ) ).toBeNull();
	} );

	test( 'an absent query is empty, not the whole sheet', () => {
		expect( mediaBlock( css, '( prefers-reduced-motion: reduce )' ) ).toBe( '' );
	} );
} );

describe( 'collapsible Widget (0.17.0)', () => {
	const admin = read( 'admin.css' );

	test( 'collapsible toggle is a 44px target at 782px and below', () => {
		const body = ruleBody(
			mediaBlock( admin, '( max-width: 782px )' ),
			'.mhmui-widget__toggle'
		);
		expect( body ).not.toBeNull();
		expect( body ).toMatch( /min-height:\s*44px/ );
	} );

	test( 'chevron turns without motion under prefers-reduced-motion', () => {
		// Not vacuous: the chevron does animate by default, and it does turn.
		expect( ruleBody( admin, '.mhmui-widget__chevron' ) ).toMatch(
			/transition:\s*transform/
		);
		expect(
			ruleBody(
				admin,
				'.mhmui-widget__toggle[aria-expanded="true"] .mhmui-widget__chevron'
			)
		).toMatch( /transform:\s*rotate\(\s*180deg\s*\)/ );
		const reduced = ruleBody(
			mediaBlock( admin, '( prefers-reduced-motion: reduce )' ),
			'.mhmui-widget__chevron'
		);
		expect( reduced ).not.toBeNull();
		expect( reduced ).toMatch( /transition:\s*none/ );
	} );

	test( 'a hidden widget body is not displayed', () => {
		const body = ruleBody( admin, '.mhmui-widget__body[hidden]' );
		expect( body ).not.toBeNull();
		expect( body ).toMatch( /display:\s*none/ );
		// It must out-rank every rule that gives the body a display value, or
		// a later card rule would show a closed body again.
		const all = rules( admin );
		const guard = all.findIndex(
			( [ sel, b, at ] ) =>
				sel === '.mhmui-widget__body[hidden]' &&
				at.length === 0 &&
				/display:\s*none/.test( b )
		);
		const rivals = all.filter(
			( [ sel, b ], i ) =>
				i !== guard &&
				/\.mhmui-widget__body(?![\w-])/.test( sel ) &&
				/(^|\s)display:/.test( b )
		);
		for ( const [ sel ] of rivals ) {
			const cmp = compareSpecificity(
				specificity( '.mhmui-widget__body[hidden]' ),
				specificity( sel )
			);
			const later = all.findIndex( ( [ s ] ) => s === sel ) > guard;
			expect( [ sel, cmp > 0 || ( cmp === 0 && ! later ) ] ).toEqual( [ sel, true ] );
		}
	} );
} );

describe( 'the whole collapsible header row toggles', () => {
	const admin = read( 'admin.css' );
	const all = rules( admin );

	test( 'the toggle stretches a ::after over a positioned header, and actions sit above it', () => {
		expect(
			ruleBody( admin, '.mhmui-widget--collapsible .mhmui-widget__header' )
		).toMatch( /position:\s*relative/ );
		const overlay = ruleBody(
			admin,
			'.mhmui-widget--collapsible .mhmui-widget__toggle::after'
		);
		expect( overlay ).toMatch( /content:\s*""/ );
		expect( overlay ).toMatch( /position:\s*absolute/ );
		expect( overlay ).toMatch( /inset:\s*0/ );
		const actions = ruleBody(
			admin,
			'.mhmui-widget--collapsible .mhmui-widget__actions'
		);
		expect( actions ).toMatch( /position:\s*relative/ );
		expect( actions ).toMatch( /z-index:\s*[1-9]/ );
	} );

	test( 'nothing between the header and the overlay is positioned (title, toggle)', () => {
		const positioned = all.filter(
			( [ sel, body ] ) =>
				/mhmui-widget__(title|toggle)(?![\w-])(?!::after)\s*$/.test( sel ) &&
				/(^|\s)position:\s*(relative|absolute|fixed|sticky)/.test( body )
		);
		expect( positioned.map( ( [ sel ] ) => sel ) ).toEqual( [] );
	} );
} );

describe( 'page header and underline tabs fit the admin screen', () => {
	const admin = read( 'admin.css' );

	test( 'page-level h1 cancels the core .wrap h1 padding', () => {
		// WP core common.css: `.wrap h1` (0,1,1) sets padding 9px 0 4px.
		// `h1.mhmui-page-header__title.mhmui-page-header__title` is (0,2,1) and wins.
		const body = ruleBody( admin, 'h1.mhmui-page-header__title.mhmui-page-header__title' );
		expect( body ).not.toBeNull();
		expect( body ).toMatch( /padding:\s*0\s*;/ );
	} );

	test( 'underline tabs scroll inside their bar on narrow containers', () => {
		const nav = ruleBody( admin, '.mhmui-tabs--underline' );
		expect( nav ).toMatch( /overflow-x:\s*auto/ );
		const tab = ruleBody( admin, '.mhmui-tabs--underline .mhmui-tabs__tab' );
		expect( tab ).toMatch( /flex-shrink:\s*0/ );
	} );

	test( 'no negative tab margin under the scroll box; the strip owns the bar-rule overlap', () => {
		const tab = ruleBody( admin, '.mhmui-tabs--underline .mhmui-tabs__tab' );
		expect( tab ).not.toMatch( /margin-bottom:/ );
		const nav = ruleBody( admin, '.mhmui-tabs--underline' );
		expect( nav ).toMatch( /margin-bottom:\s*-1px/ );
	} );

	test( 'the underline tab focus ring is inset so the scroll box cannot clip it', () => {
		const ring = ruleBody( admin, '.mhmui-tabs--underline .mhmui-tabs__tab:focus-visible' );
		expect( ring ).toMatch( /outline:\s*2px solid/ );
		expect( ring ).toMatch( /outline-offset:\s*-2px/ );
	} );
} );

/**
 * DataTable (0.19.0, spec v2.1 §4). The stacked layout lives in a container
 * query; ruleBody() cannot see a block's first rule (it follows the block's
 * `{`), so the block is read with a leading `}`.
 *
 * @param {string} css   Stylesheet text.
 * @param {string} query The container query, whitespace-insensitive.
 * @return {string} The block's inside, '' when absent.
 */
function containerBlock( css, query ) {
	const code = css.replace( /\/\*[\s\S]*?\*\//g, '' );
	const want = String( query ).replace( /\s+/g, '' );
	const re = /@container([^{]*)\{/g;
	let m;
	while ( ( m = re.exec( code ) ) !== null ) {
		let depth = 1;
		let i = re.lastIndex;
		for ( ; i < code.length && depth > 0; i++ ) {
			if ( code[ i ] === '{' ) {
				depth++;
			} else if ( code[ i ] === '}' ) {
				depth--;
			}
		}
		if ( m[ 1 ].replace( /\s+/g, '' ) === want ) {
			return '}' + code.slice( re.lastIndex, i - 1 );
		}
		re.lastIndex = i;
	}
	return '';
}

describe( 'DataTable (0.19.0)', () => {
	const css = read( 'admin.css' );
	const stack = containerBlock( css, 'mhmui-table (max-width: 40rem)' );
	const HIDDEN_HEADERS =
		'.mhmui-table--stack thead th:not( .mhmui-table__th--sortable ):not( .mhmui-table__select )';

	test( 'the stack wrapper is a named inline-size container', () => {
		const body = ruleBody( css, '.mhmui-table-wrap--stack' );
		expect( body ).toMatch( /container-type:\s*inline-size/ );
		expect( body ).toMatch( /container-name:\s*mhmui-table/ );
	} );

	test( 'the stacked block exists', () => {
		expect( stack ).not.toBe( '' );
	} );

	/*
	 * 0.28.0: DataTable sets --no-fit on the wrap when the rows do not fit
	 * above the 40rem floor. The stacked block is repeated for it, rule for
	 * rule; a property edited in one and not the other would draw two
	 * different stacked layouts depending on why the table stacked.
	 */
	test( 'the --no-fit twin repeats the stacked block exactly, specificity unchanged', () => {
		const PREFIX = ':where( .mhmui-table-wrap--no-fit ) ';
		const all = rules( css );
		const floor = all
			.filter( ( [ , , at ] ) =>
				at.some( ( a ) => a.replace( /\s+/g, '' ) === '@containermhmui-table(max-width:40rem)' )
			)
			.map( ( [ sel, body ] ) => [ sel, body ] );
		const twin = all
			.filter( ( [ sel, , at ] ) => sel.startsWith( PREFIX ) && at.length === 0 )
			.map( ( [ sel, body ] ) => [ sel.slice( PREFIX.length ), body ] );
		expect( floor.length ).toBeGreaterThan( 20 );
		expect( twin ).toEqual( floor );
		for ( const [ sel ] of floor ) {
			expect( specificity( PREFIX + sel ) ).toEqual( specificity( sel ) );
		}
		// Nothing else names the class: the twin is its only use.
		expect(
			all.filter( ( [ sel ] ) => sel.includes( 'mhmui-table-wrap--no-fit' ) )
		).toHaveLength( twin.length );
	} );

	test( 'non-sortable column headers are clipped, never display:none, and only in thead', () => {
		const body = ruleBody( stack, HIDDEN_HEADERS );
		expect( body ).not.toBeNull();
		expect( body ).toMatch( /clip:\s*rect/ );
		expect( stack ).not.toMatch( /thead th[^{]*\{[^}]*display:\s*none/ );
	} );

	test( 'stacked targets are 44px and the boxes 20px', () => {
		expect( ruleBody( stack, '.mhmui-table--stack .mhmui-table__sort' ) ).toMatch(
			/min-height:\s*44px/
		);
		const hit = ruleBody( stack, '.mhmui-table--stack .mhmui-table__select-hit' );
		expect( hit ).toMatch( /min-width:\s*44px/ );
		expect( hit ).toMatch( /min-height:\s*44px/ );
		expect(
			ruleBody( stack, '.mhmui-table--stack .mhmui-table__select-hit input' )
		).toMatch( /width:\s*20px/ );
	} );

	/*
	 * WP core forms.css draws the checked mark as an oversized ::before sized
	 * for its own box (1.3125rem on 1rem; at <=782px 1.875rem on 1.5625rem).
	 * The kit sizes the box, so it must size the mark too, or at <=782px a
	 * 30px mark spills off a 16px box (measured in the Lite pilot, 0.19.0).
	 * The selector outranks WP's `input[type=checkbox]:checked::before`
	 * (0,2,1) on specificity, not on stylesheet order.
	 */
	const MARK = '.mhmui-table__select-hit input[type="checkbox"]:checked::before';
	test( 'the checked mark keeps WP proportions on the 16px box (0.19.1)', () => {
		const body = ruleBody( css, MARK );
		expect( body ).toMatch( /width:\s*21px/ );
		expect( body ).toMatch( /height:\s*21px/ );
		expect( body ).toMatch( /margin:\s*-3px 0 0;/ );
	} );

	/*
	 * The mark's offset is written with logical properties so it mirrors in
	 * RTL, where WP's forms-rtl.css floats the mark right (0.20.1): a physical
	 * `margin-left: -4px` shifted it about 4px off the box there.
	 */
	test( 'the checked mark offset is logical, so it mirrors in RTL (0.20.1)', () => {
		const wide = ruleBody( css, MARK );
		expect( wide ).toMatch( /margin:\s*-3px 0 0;/ );
		expect( wide ).toMatch( /margin-inline-start:\s*-4px/ );
		expect( wide ).not.toMatch( /margin-left/ );
		const tall = ruleBody( stack, `.mhmui-table--stack ${ MARK }` );
		expect( tall ).toMatch( /margin:\s*-4px 0 0;/ );
		expect( tall ).toMatch( /margin-inline-start:\s*-5px/ );
	} );

	/*
	 * The whole DataTable section is written in logical directions (0.20.2),
	 * so an RTL admin (forms-rtl.css, `dir="rtl"` on <html>) mirrors it with
	 * no RTL stylesheet. physicalSides() is the gate; its scope is exactly:
	 *  - a property NAMED by a side (`margin-left`, `border-top-right-radius`,
	 *    `left`, `right`, ...), and any `direction`/`unicode-bidi`, which
	 *    would switch the mirroring off; custom properties (`--x`) are skipped;
	 *  - a `left`/`right` keyword token in text-align(-last), float, clear,
	 *    caption-side, justify-*, background(-position), object-position,
	 *    mask-position, transform-origin, perspective-origin. A length offset
	 *    in those (`background-position: 4px center`) is NOT checked;
	 *  - a four-side shorthand (margin, padding, inset, border-width/-color/
	 *    -style, scroll-margin, scroll-padding) whose inline sides differ, and
	 *    a border-radius whose left and right corners differ;
	 *  - a non-zero horizontal translate (translate, translateX(), translate())
	 *    or box-shadow x offset.
	 * Parenthesised groups (`var( --x )`, `calc( var( --a ) + 1px )`) count as
	 * one token, however deeply nested.
	 * The section runs from its header comment to the next versioned section
	 * header (`/* Name (0.x`) or the end of admin.css.
	 */
	const FOUR_SIDES = /^(margin|padding|inset|border-(width|color|style)|scroll-(margin|padding))$/;
	const SIDE_KEYWORD = /^(text-align(-last)?|float|clear|caption-side|justify-(content|items|self)|background(-position(-x)?)?|object-position|mask-position|transform-origin|perspective-origin)$/;
	// Innermost group first; its parentheses become `[]` so the enclosing
	// group matches `[^()]*` on the next pass (nested calc( var() ) etc.).
	const tokens = ( value ) => {
		let v = value;
		for ( let prev = ''; prev !== v; ) {
			prev = v;
			v = v.replace( /[\w-]*\([^()]*\)/g, ( m ) =>
				m.replace( /\s+/g, '' ).replace( /\(/g, '[' ).replace( /\)/g, ']' )
			);
		}
		return v.split( /\s+/ ).filter( Boolean );
	};
	const isZero = ( t ) => /^[-+]?0(\.0+)?([a-z%]+)?$/.test( t );
	function physicalSides( text ) {
		const found = [];
		postcss.parse( text ).walkDecls( ( d ) => {
			const prop = d.prop.toLowerCase();
			const value = d.value.replace( /!important/i, '' ).trim().toLowerCase();
			const parts = tokens( value );
			const hit = () => found.push( `${ d.parent.selector || d.parent.params } { ${ prop }: ${ value } }` );
			if ( prop.startsWith( '--' ) ) {
				return;
			}
			if ( /(^|-)(left|right)(-|$)/.test( prop ) || prop === 'direction' || prop === 'unicode-bidi' ) {
				return hit();
			}
			if ( SIDE_KEYWORD.test( prop ) && parts.some( ( t ) => /^(left|right),?$/.test( t ) ) ) {
				return hit();
			}
			if ( FOUR_SIDES.test( prop ) && parts.length === 4 && parts[ 1 ] !== parts[ 3 ] ) {
				return hit();
			}
			if ( prop === 'border-radius' ) {
				const r = value.split( '/' ).map( ( h ) => tokens( h ) );
				if ( r.some( ( c ) => ( c.length === 2 && c[ 0 ] !== c[ 1 ] ) || ( c.length === 3 && ( c[ 0 ] !== c[ 1 ] || c[ 1 ] !== c[ 2 ] ) ) || ( c.length === 4 && ( c[ 0 ] !== c[ 1 ] || c[ 2 ] !== c[ 3 ] ) ) ) ) {
					return hit();
				}
			}
			if ( prop === 'translate' && parts.length && ! isZero( parts[ 0 ] ) ) {
				return hit();
			}
			const tx = value.match( /translate(x|3d)?\(\s*([^,)\s]+)/ );
			if ( prop === 'transform' && tx && ! isZero( tx[ 2 ] ) ) {
				return hit();
			}
			if ( prop === 'box-shadow' && value !== 'none' ) {
				const xs = value.split( /,(?![^()]*\))/ ).map( ( s ) => tokens( s ).filter( ( t ) => /^[-+]?[\d.]/.test( t ) )[ 0 ] );
				if ( xs.some( ( x ) => x && ! isZero( x ) ) ) {
					return hit();
				}
			}
		} );
		return found;
	}
	function dataTableSection( text ) {
		const start = text.indexOf( '/* DataTable (0.19.0' );
		if ( start < 0 ) {
			return null;
		}
		const rest = text.slice( start + 1 );
		const next = rest.search( /^\/\* [A-Z][\w-]* \(\d+\.\d+/m );
		return next < 0 ? text.slice( start ) : text.slice( start, start + 1 + next );
	}

	test( 'the DataTable section names no physical side, so it mirrors in RTL (0.20.2)', () => {
		const section = dataTableSection( css );
		expect( section ).not.toBeNull();
		expect( section ).toMatch( /mhmui-table--stack/ );
		expect( physicalSides( section ) ).toEqual( [] );
	} );

	test( 'the physical-side gate catches each shape it claims, and only those (0.20.2)', () => {
		const caught = [
			'text-align: left', 'text-align: RIGHT !important', 'float: left', 'caption-side: right',
			'justify-content: left', 'background-position: right 4px top', 'transform-origin: left center',
			'margin-left: 4px', 'padding-right: 0', 'left: 0', 'border-top-left-radius: 4px',
			'margin: -10px 0 0 -12px', 'padding: 0 var( --mhmui-gap ) 0 0', 'inset: 0 calc( 1px + 2px ) 0 0',
			'border-width: 0 1px 0 0', 'border-radius: 4px 0', 'border-radius: 4px 4px 0 4px',
			'translate: 4px 0', 'transform: translateX( -2px )', 'transform: translate( 3px, 0 )',
			'box-shadow: 2px 0 0 var( --mhmui-border )', 'box-shadow: 0 1px 2px red, -1px 0 red',
			'padding: 0 calc( var( --a ) + 1px ) 0 0', 'margin: 0 calc( var( --a ) * 2 ) 0 calc( var( --b ) * 3 )',
			'background: url( x.png ) left top', 'text-align-last: right', 'perspective-origin: left',
			'mask-position: right, left', 'direction: ltr', 'unicode-bidi: isolate',
		];
		const clean = [
			'text-align: start', 'text-align: end', 'text-align: center', 'margin-inline-start: -12px',
			'margin: -10px 0 0', 'margin: 0 12px', 'padding: 10px 12px 4px', 'padding: 0 var( --x ) 0 var( --x )',
			'border-radius: 4px', 'border-radius: 4px 4px 0 0', 'translate: 0 4px', 'transform: translateY( 2px )',
			'box-shadow: 0 1px 2px red', 'box-shadow: none', 'justify-content: flex-end',
			'margin: 0 calc( var( --a ) * 2 ) 0 calc( var( --a ) * 2 )', '--mhmui-offset-left: 4px',
			'transform-origin: var( --mhmui-origin-right )', 'background: var( --mhmui-surface )',
			'content: "left"',
		];
		for ( const decl of caught ) {
			expect( [ decl, physicalSides( `.x { ${ decl }; }` ).length ] ).toEqual( [ decl, 1 ] );
		}
		for ( const decl of clean ) {
			expect( [ decl, physicalSides( `.x { ${ decl }; }` ).length ] ).toEqual( [ decl, 0 ] );
		}
		const file = [
			'/* DataTable (0.19.0; x) */',
			'.a { text-align: start; }',
			'/* Pagination (0.21.0; y) */',
			'.b { margin-left: 4px; }',
		].join( '\n' );
		expect( dataTableSection( file ) ).toMatch( /text-align: start/ );
		expect( dataTableSection( file ) ).not.toMatch( /margin-left/ );
		expect( dataTableSection( '/* DataTable (0.19.0 */\n.a{}' ) ).toMatch( /\.a\{\}/ );
	} );

	/*
	 * The stacked sort chip is a pill with its own border; the approved
	 * artboard (Narrow.dc.html) draws its focus ring 2px OUTSIDE it. The wide
	 * header keeps -2px (the cell edge would clip an outer ring there).
	 */
	test( 'the stacked sort chip draws its focus ring outside the pill (0.20.1)', () => {
		const body = ruleBody(
			stack,
			'.mhmui-table--stack .mhmui-table__sort:focus-visible'
		);
		expect( body ).toMatch( /outline-offset:\s*2px/ );
		expect( ruleBody( css, '.mhmui-table__sort:focus-visible' ) ).toMatch(
			/outline-offset:\s*-2px/
		);
	} );

	test( 'the checked mark scales with the stacked 20px box (0.19.1)', () => {
		const body = ruleBody( stack, `.mhmui-table--stack ${ MARK }` );
		expect( body ).toMatch( /width:\s*26px/ );
		expect( body ).toMatch( /height:\s*26px/ );
		expect( body ).toMatch( /margin:\s*-4px 0 0;/ );
	} );

	/*
	 * WP's mobile `input[type=checkbox]` (0,1,1) sizes the box at 1.5625rem;
	 * a (0,1,1) kit rule would win only by stylesheet order, and the mark and
	 * the dash are both sized for the kit's box (audit of 0.19.1).
	 */
	test( 'the box size outranks WP on specificity (0.19.1)', () => {
		const body = ruleBody( css, '.mhmui-table__select-hit input[type="checkbox"]' );
		expect( body ).toMatch( /width:\s*16px/ );
		expect( body ).toMatch( /margin:\s*0/ );
	} );

	test( 'the desktop mark rule is not filed inside the container block', () => {
		expect( ruleBody( stack, MARK ) ).toBeNull();
	} );

	/*
	 * WP forms.css has no :indeterminate rule and draws checkboxes with
	 * `appearance: none`, so a mixed SelectAll looked exactly like an empty
	 * box in wp-admin (Fable audit of 0.19.1). The kit draws it: WP's checked
	 * fill and a centred white dash.
	 */
	const MIXED = '.mhmui-table__select-hit input[type="checkbox"]:indeterminate';
	test( 'a mixed box is filled like a checked one (0.19.1)', () => {
		const body = ruleBody( css, MIXED );
		expect( body ).toMatch( /background:\s*var\(\s*--wp-admin-theme-color/ );
		expect( body ).toMatch( /border-color:\s*var\(\s*--wp-admin-theme-color/ );
	} );

	test( 'a mixed box draws a dash, sized for 16px and the stacked 20px (0.19.1)', () => {
		const wide = ruleBody( css, `${ MIXED }::before` );
		expect( wide ).toMatch( /content:\s*""/ );
		expect( wide ).toMatch( /width:\s*8px/ );
		expect( wide ).toMatch( /height:\s*2px/ );
		expect( wide ).toMatch( /background:\s*#fff/ );
		expect( wide ).toMatch( /display:\s*block/ );
		expect( wide ).toMatch( /margin:\s*6px auto 0/ );
		expect( ruleBody( stack, MIXED ) ).toBeNull();
		expect( ruleBody( stack, `${ MIXED }::before` ) ).toBeNull();
		const tall = ruleBody( stack, `.mhmui-table--stack ${ MIXED }::before` );
		expect( tall ).toMatch( /width:\s*10px/ );
		expect( tall ).toMatch( /margin:\s*8px auto 0/ );
	} );

	test( 'the stacked cell label is spoken (no alt-text form)', () => {
		const body = ruleBody( stack, '.mhmui-table--stack td[data-label]::before' );
		expect( body ).toMatch( /content:\s*attr\(\s*data-label\s*\)/ );
		expect( body ).not.toMatch( /\// );
	} );

	test( 'the select-all label shows when stacked', () => {
		const body = ruleBody( stack, '.mhmui-table--stack .mhmui-table__select-label' );
		expect( body ).toMatch( /position:\s*static/ );
		expect( body ).toMatch( /clip:\s*auto/ );
	} );

	/** 0.27.1: a table with no SortHeader drew a ~20px header (the row took its
	 * height from the sort buttons only). A plain header cell is pinned to the
	 * sort button's own minimum, read from the same stylesheet, at both widths;
	 * stacked, the cells are blocks and the height is released. */
	test( 'a plain header cell is as tall as a sortable one, wide and below 782px', () => {
		const px = ( body, prop ) => {
			const m = body && body.match( new RegExp( `(?:^|[;{\\s])${ prop }:\\s*(\\d+)px` ) );
			return m ? Number( m[ 1 ] ) : null;
		};
		const wideSort = px( ruleBody( css, '.mhmui-table__sort' ), 'min-height' );
		expect( wideSort ).toBe( 40 );
		expect( px( ruleBody( css, '.mhmui-table thead th' ), 'height' ) ).toBe( wideSort );

		const narrow = '}' + mediaBlock( css, '( max-width: 782px )' );
		const narrowSort = px( ruleBody( narrow, '.mhmui-table__sort' ), 'min-height' );
		expect( narrowSort ).toBe( 44 );
		expect( px( ruleBody( narrow, '.mhmui-table thead th' ), 'height' ) ).toBe( narrowSort );

		expect( ruleBody( stack, '.mhmui-table--stack thead th' ) ).toMatch( /height:\s*auto/ );

		// Fable 0.27.1: the release only holds while (a) the clipped plain
		// header keeps its 1px (it wins on specificity, 0,3,2) and (b) the
		// stacked `height: auto` comes AFTER the 782px `height: 44px` -- same
		// specificity, so source order decides.
		expect( ruleBody( stack, HIDDEN_HEADERS ) ).toMatch( /(?:^|[;{\s])height:\s*1px/ );
		const narrowAt = css.search( /\.mhmui-table thead th\s*\{\s*height:\s*44px/ );
		const stackAt = css.indexOf( '@container mhmui-table' );
		expect( narrowAt ).toBeGreaterThan( -1 );
		expect( stackAt ).toBeGreaterThan( narrowAt );
	} );

	test( 'wide hit area is at least 24px; 44px below 782px', () => {
		const body = ruleBody( css, '.mhmui-table__select-hit' );
		expect( body ).toMatch( /min-width:\s*24px/ );
		expect( body ).toMatch( /min-height:\s*24px/ );
		const narrow = '}' + mediaBlock( css, '( max-width: 782px )' );
		expect( ruleBody( narrow, '.mhmui-table__select-hit' ) ).toMatch(
			/min-height:\s*44px/
		);
		expect( ruleBody( narrow, '.mhmui-table__sort' ) ).toMatch(
			/min-height:\s*44px/
		);
	} );

	test( 'a checked row is tinted by the kit', () => {
		expect(
			ruleBody( css, '.mhmui-table tbody tr:has( .mhmui-table__row-select:checked )' )
		).toMatch( /var\(\s*--mhmui-info-soft\s*\)/ );
	} );

	test.each( [
		'.mhmui-table__caption--hidden',
		'.mhmui-table__select-label',
		'.mhmui-table__row-select-label',
	] )( '%s is clipped, never display:none', ( selector ) => {
		const body = ruleBody( css, selector );
		expect( body ).toMatch( /clip:\s*rect/ );
		expect( body ).not.toMatch( /display:\s*none/ );
	} );

	test( 'an info badge keeps its pill on a selected row (same fill as the row tint)', () => {
		expect(
			ruleBody(
				css,
				'.mhmui-table tbody tr:has( .mhmui-table__row-select:checked ) .mhmui-status--info'
			)
		).toMatch( /background:\s*var\(\s*--mhmui-surface\s*\)/ );
	} );

	test( 'a neutral badge keeps its pill on a hovered row (same fill as the hover tint)', () => {
		expect(
			ruleBody( css, '.mhmui-table tbody tr:hover .mhmui-status--neutral' )
		).toMatch( /background:\s*var\(\s*--mhmui-surface\s*\)/ );
	} );

	test( 'a stacked card reserves no gutter when the table has no select column', () => {
		expect( ruleBody( stack, '.mhmui-table--stack tbody tr' ) ).toMatch(
			/grid-template-columns:\s*auto\s+minmax/
		);
	} );

	test( 'stacked value rows run the full card width (Narrow artboard)', () => {
		expect(
			ruleBody(
				stack,
				'.mhmui-table--stack tbody td:not( .mhmui-table__select ):not( .mhmui-table__primary )'
			)
		).toMatch( /grid-column:\s*1\s*\/\s*-1/ );
	} );

	test( 'the select cell never shows a stacked label', () => {
		expect(
			ruleBody( stack, '.mhmui-table--stack tbody .mhmui-table__select::before' )
		).toMatch( /content:\s*none/ );
	} );

	test( 'the scroll layout scrolls sideways', () => {
		expect( ruleBody( css, '.mhmui-table-wrap' ) ).toMatch( /overflow-x:\s*auto/ );
	} );

	/** rentiva-dev 2026-11-28 (Pro Export, simulator): a header cell's
	 * `.screen-reader-text` is WP core's `position: absolute`. With no
	 * positioned ancestor its containing block is the page, not the scroll
	 * box, so a table wider than the screen placed that text past the box and
	 * the whole page scrolled sideways (360px: scrollX 45, 384px: 21). The
	 * scroll box is the containing block, so what overflows stays inside it. */
	test( 'the scroll box contains its absolutely positioned descendants', () => {
		expect( ruleBody( css, '.mhmui-table-wrap' ) ).toMatch( /position:\s*relative/ );
	} );

	/* 0.27.4 (break-ui 2026-11-28): an unbroken value in a stacked cell (an
	 * e-mail with no hyphen) overflowed it by 118px at 320px and the stacked
	 * card scrolled sideways. Every body cell may break anywhere and shrink. */
	test( 'stacked body cells break long unbroken values and may shrink (0.27.4)', () => {
		const decls = {};
		postcss.parse( stack.replace( /^\}/, '' ) ).walkRules( ( rule ) => {
			if (
				rule.selectors.includes( '.mhmui-table--stack tbody td' ) &&
				rule.selectors.includes( '.mhmui-table--stack tbody th' )
			) {
				rule.walkDecls( ( d ) => {
					decls[ d.prop ] = d.value;
				} );
			}
		} );
		expect( decls[ 'overflow-wrap' ] ).toBe( 'anywhere' );
		expect( decls[ 'min-width' ] ).toBe( '0' );
		// The label must not inherit it: "IBAN" split into "IBA / N".
		expect(
			ruleBody( stack, '.mhmui-table--stack td[data-label]::before' )
		).toMatch( /overflow-wrap:\s*normal/ );
		// Nor a figure or a pill: a squeezed amount split between digits.
		let reset = '';
		postcss.parse( stack.replace( /^\}/, '' ) ).walkRules( ( rule ) => {
			if (
				rule.selectors.includes( '.mhmui-table--stack tbody td.mhmui-table__num' ) &&
				rule.selectors.includes( '.mhmui-table--stack tbody .mhmui-status' )
			) {
				reset = rule.toString();
			}
		} );
		expect( reset ).toMatch( /overflow-wrap:\s*normal/ );
	} );

	/* 0.27.4: placed by order, a labelled cell written before the title took
	 * row 2 and the title fell to row 3 (Rentiva Pro's payout table). */
	test( 'the stacked title cell is pinned to the checkbox row (0.27.4)', () => {
		expect(
			ruleBody( stack, '.mhmui-table--stack tbody .mhmui-table__primary' )
		).toMatch( /grid-row:\s*1\s*;/ );
	} );
} );

/*
 * 0.28.1 (break-ui #4): in the inline DetailList the label and the value
 * shared a flex row, and the value breaks anywhere, so a long value took the
 * row and the label shrank to its narrowest -- "E-Mail-Adresse" to 42px in
 * two lines at 320px. A 50% cap on the label (the first fix) wrapped a long
 * label beside a short value for nothing (Fable). Now a two-track grid: both
 * tracks start at 0 and share the free space up to their max-content.
 */
describe( 'Inline DetailList shares the row fairly (0.28.1)', () => {
	const css = read( 'admin.css' );
	const ITEM = '.mhmui-detail-list--inline .mhmui-detail-list__item';
	const LABEL = '.mhmui-detail-list--inline .mhmui-detail-list__label';

	test( 'the item is a two-track grid, both tracks minmax( 0, auto ), pushed apart', () => {
		const body = ruleBody( css, ITEM );
		expect( body ).toMatch( /display:\s*grid\s*;/ );
		expect( body ).toMatch(
			/grid-template-columns:\s*minmax\(\s*0,\s*auto\s*\)\s+minmax\(\s*0,\s*auto\s*\)\s*;/
		);
		expect( body ).toMatch( /justify-content:\s*space-between\s*;/ );
	} );

	test( 'the label breaks only a word too wide for its track, and has no width cap', () => {
		const body = ruleBody( css, LABEL );
		expect( body ).toMatch( /overflow-wrap:\s*break-word\s*;/ );
		expect( body ).not.toMatch( /max-width|flex:/ );
	} );

	// ruleBody() reads the first matching rule only: a later rule for the
	// same selector, or one inside @media, would override unseen.
	test( 'each of the two selectors is set by exactly one rule', () => {
		const all = rules( css );
		expect( all.filter( ( [ sel ] ) => sel === ITEM ) ).toHaveLength( 1 );
		expect( all.filter( ( [ sel ] ) => sel === LABEL ) ).toHaveLength( 1 );
	} );
} );

/*
 * 0.29.1 (break-ui, Pagination): the footer strip was one unwrapping flex
 * row. The buttons do not shrink, so the summary and the status took the
 * squeeze -- "1–20 / 1.284" in four lines at 320px -- and with Spanish
 * labels the Next button left the strip by 64px. The strip now wraps: the
 * controls move to their own line at the end, the summary keeps one line.
 */
describe( 'Pagination footer wraps instead of squeezing (0.29.1)', () => {
	const css = read( 'admin.css' );

	test( 'the footer strip wraps, with a row gap', () => {
		const body = ruleBody( css, '.mhmui-pagination.mhmui-pagination--footer' );
		expect( body ).toMatch( /flex-wrap:\s*wrap\s*;/ );
		expect( body ).toMatch( /row-gap:\s*8px\s*;/ );
	} );

	test( 'the controls keep to the end, also on their own line', () => {
		const body = ruleBody( css, '.mhmui-pagination__controls' );
		expect( body ).toMatch( /margin-inline-start:\s*auto\s*;/ );
		expect( body ).toMatch( /min-width:\s*0\s*;/ );
	} );

	test( 'the footer status centres between the buttons when it wraps', () => {
		expect(
			ruleBody( css, '.mhmui-pagination--footer .mhmui-pagination__status' )
		).toMatch( /text-align:\s*center\s*;/ );
	} );
} );

/*
 * 0.29.0 (break-ui #5): in a table only `overflow-wrap: anywhere` lowers a
 * cell's min-content (`break-word` does not -- measured: the table stayed
 * 865px either way). One unbroken e-mail held its column at 324px and the
 * table scrolled 82px at 1024px. Not every cell: on demo data at 360px that
 * split ordinary e-mails into 3-4 lines while the table still scrolled. So
 * an opt-in cell class, with a 10em floor (without it the column fell to
 * 69px, 11 lines). :where() keeps it under the stacked layout's own
 * `min-width: 0` on cells, so a stacked card is never held at 10em.
 */
describe( 'DataTable break cell (0.29.0)', () => {
	const css = read( 'admin.css' );
	const BREAK = ':where( .mhmui-table ) .mhmui-table__break';

	test( 'breaks anywhere, with a 10em floor, at (0,1,0)', () => {
		const body = ruleBody( css, BREAK );
		expect( body ).not.toBeNull();
		expect( body ).toMatch( /overflow-wrap:\s*anywhere\s*;/ );
		expect( body ).toMatch( /min-width:\s*10em\s*;/ );
		expect( specificity( BREAK ) ).toEqual( [ 0, 1, 0 ] );
	} );

	test( 'the stacked cell rule outranks it, so a card resets the floor', () => {
		const stacked = '.mhmui-table--stack tbody td';
		// rules(): the selector is grouped with `tbody th`, which ruleBody()
		// does not match. Both stacked blocks (floor and --no-fit twin).
		const bodies = rules( css )
			.filter( ( [ sel ] ) => sel === stacked || sel === `:where( .mhmui-table-wrap--no-fit ) ${ stacked }` )
			.map( ( [ , body ] ) => body );
		expect( bodies ).toHaveLength( 2 );
		bodies.forEach( ( body ) => expect( body ).toMatch( /min-width:\s*0\s*;/ ) );
		expect( compareSpecificity( specificity( stacked ), specificity( BREAK ) ) ).toBeGreaterThan( 0 );
	} );

	test( 'the class is set by exactly one rule', () => {
		expect(
			rules( css ).filter( ( [ sel ] ) => sel.includes( 'mhmui-table__break' ) )
		).toHaveLength( 1 );
	} );

	// At (0,1,0) the class loses to the base `.mhmui-table tbody td` (0,1,2):
	// a min-width or overflow-wrap added there would silently disable it.
	test( 'no unconditional table cell rule sets min-width or overflow-wrap', () => {
		const cells = rules( css ).filter(
			( [ sel, , at ] ) =>
				at.length === 0 &&
				/^\.mhmui-table (tbody |thead )?t[dh]$/.test( sel )
		);
		expect( cells.length ).toBeGreaterThan( 0 );
		cells.forEach( ( [ , body ] ) =>
			expect( body ).not.toMatch( /min-width|overflow-wrap/ )
		);
	} );
} );

/*
 * 0.27.5 (rentiva-dev 2026-11-28): at 390px the two-column grid gave a card
 * body of 94px and "152.050,00 ₺" needed 118px, so the value overflowed by
 * 24px (the symbol fell to its own line). With the no-break space alone it
 * overflowed by 44px. The card wraps its icon above the body when the body
 * cannot keep 8rem beside it, and the value scales with the body's own width
 * (an inline-size container: the body's width comes from its flex basis,
 * never from its content, so the containment cannot collapse it).
 */
describe( 'StatCard keeps a long value inside a narrow card (0.27.5)', () => {
	const css = read( 'admin.css' );

	test( 'the card wraps, and the body keeps an 8rem basis beside the icon', () => {
		expect( ruleBody( css, '.mhmui-stat-card' ) ).toMatch( /flex-wrap:\s*wrap/ );
		const body = ruleBody( css, '.mhmui-stat-card__body' );
		expect( body ).toMatch( /flex:\s*1 1 8rem/ );
		expect( body ).toMatch( /min-width:\s*0/ );
		expect( body ).toMatch( /container-type:\s*inline-size/ );
		// Outside a grid the card sized to an empty body (84px, 42px without
		// an icon) until the container got an intrinsic width (Fable 0.27.5).
		expect( body ).toMatch(
			/contain-intrinsic-inline-size:\s*var\(\s*--mhmui-card-min\s*\)/
		);
	} );

	test( 'the value scales with the body between 16px and 24px', () => {
		expect( ruleBody( css, '.mhmui-stat-card__value' ) ).toMatch(
			/font-size:\s*clamp\(\s*16px,\s*14cqi,\s*24px\s*\)/
		);
	} );
} );

/*
 * The front-end twin (0.29.4). A fixed 1.75rem value pushed "₺1.234.567,89"
 * 25px out of a 176px card and split "R$ 1.234.567,89" after its sign
 * (Chrome, 2026-11-30). The body is an inline-size container with an
 * intrinsic width, and the value follows it between 1rem and 1.75rem; the
 * fixed 1.75rem stays first, as the fallback.
 */
describe( 'Front StatCard keeps a long value inside a narrow card (0.29.4)', () => {
	const front = read( 'front.css' );

	test( 'the body is a container that cannot collapse to empty', () => {
		const body = ruleBody( front, '.mhmui-front .mhmui-stat-card__body' );
		expect( body ).toMatch( /min-width:\s*0/ );
		expect( body ).toMatch( /container-type:\s*inline-size/ );
		expect( body ).toMatch(
			/contain-intrinsic-inline-size:\s*var\(\s*--mhmui-card-min\s*\)/
		);
	} );

	test( 'the value scales between 1rem and 1.75rem, the fixed size first', () => {
		expect(
			ruleBody( front, '.mhmui-front .mhmui-stat-card__value' )
		).toMatch(
			/font-size:\s*1\.75rem;\s*font-size:\s*clamp\(\s*1rem,\s*13cqi,\s*1\.75rem\s*\)/
		);
	} );
} );

/*
 * House rule (react-admin-ui.md §6b, user-approved 2026-11-28): a text field
 * never gets a font-size under 16px -- iOS Safari zooms the page into a field
 * under 16px on focus (WP core sets 16px at <=782px for the same reason).
 * Every rule of the three stylesheets, inside @media/@container too, whose
 * selector targets a text field (input that is not a checkbox, radio, range,
 * button-like or hidden; textarea; select) is read: today that includes
 * SettingRow's select and input (0.30.0). A type named inside `:not()` is one
 * the rule does NOT target, so `:not()` is dropped before NOT_TEXT is tested.
 */
describe( 'Text fields never under 16px (house rule)', () => {
	const TEXT_FIELD =
		/(^|[\s>+~(,])(input|textarea|select)(?=$|[\s.:#[>+~),])/;
	const NOT_TEXT =
		/type=["']?(checkbox|radio|range|submit|button|reset|color|file|hidden|image)/;

	const SHEETS = [ 'admin.css', 'front.css', 'pro.css' ];

	/**
	 * [ selector, font-size ] of every text-field rule under 16px. The gate
	 * and its control below both read through here.
	 * @param {string} css
	 * @return {string[][]} The offenders.
	 */
	const undersized = ( css ) =>
		rules( css )
			.filter(
				( [ sel ] ) =>
					TEXT_FIELD.test( sel ) &&
					// `[^()]*`: the nesting test below keeps this exact.
					! NOT_TEXT.test( sel.replace( /:not\([^()]*\)/g, '' ) )
			)
			.map( ( [ sel, body ] ) => [ sel, ( body.match( /font-size:\s*([^;]+);/ ) || [] )[ 1 ] ] )
			.filter( ( [ , size ] ) => size !== undefined )
			.filter( ( [ , size ] ) => {
				const px = /^(\d+(?:\.\d+)?)px$/.exec( size.trim() );
				// A non-px size (em, rem, %, var()) cannot be checked here: flag it.
				return ! px || parseFloat( px[ 1 ] ) < 16;
			} );

	test.each( SHEETS )( '%s gives no text field a font-size under 16px', ( file ) => {
		expect( undersized( read( file ) ) ).toEqual( [] );
	} );

	test( 'control: a type excluded by :not() is still read, a targeted checkbox is not', () => {
		expect( undersized( '.x input:not( [type="checkbox"] ) { font-size: 13px; }' ) ).toEqual( [
			[ '.x input:not( [type="checkbox"] )', '13px' ],
		] );
		expect( undersized( '.x input[type="checkbox"] { font-size: 13px; }' ) ).toEqual( [] );
	} );

	test( 'no scanned selector nests parentheses inside :not()', () => {
		const nested = SHEETS.flatMap( ( file ) => rules( read( file ) ) )
			.map( ( [ sel ] ) => sel )
			.filter( ( sel ) => /:not\([^()]*\(/.test( sel ) );
		expect( nested ).toEqual( [] );
	} );
} );

describe( 'SettingRow (0.30.0)', () => {
	const css = read( 'admin.css' );
	const ROW = '.mhmui-setting-row';
	const SELECT = '.mhmui-setting-row .mhmui-setting-row__control select';
	const INPUT =
		'.mhmui-setting-row .mhmui-setting-row__control input:not( [type="checkbox"] ):not( [type="radio"] )';
	const TEXTAREA = '.mhmui-setting-row .mhmui-setting-row__control textarea';
	const narrow = '}' + mediaBlock( css, '( max-width: 782px )' );
	const declsAt782 = ( selector ) =>
		rules( css )
			.filter(
				( [ sel, , at ] ) =>
					sel === selector &&
					at.join() === '@media ( max-width: 782px )'
			)
			.map( ( [ , body ] ) => body )
			.join( ' ' );

	test( 'two columns, text then a 230px control', () => {
		const body = ruleBody( css, ROW );
		expect( body ).toMatch( /display:\s*grid/ );
		expect( body ).toMatch(
			/grid-template-columns:\s*minmax\(\s*0,\s*1fr\s*\)\s+230px/
		);
		expect( body ).toMatch( /gap:\s*16px/ );
		expect( body ).toMatch( /padding:\s*12px 0/ );
	} );

	test( 'the label is only as wide as its text', () => {
		// A full-width <label> would toggle a checkbox from the empty space.
		const body = ruleBody( css, `${ ROW }__label` );
		expect( body ).toMatch( /(?:^|[;{\s])width:\s*fit-content/ );
		expect( body ).toMatch( /max-width:\s*100%/ );
	} );

	test( 'a divider under every row but the last', () => {
		expect( ruleBody( css, `${ ROW }:not( :last-child )` ) ).toMatch(
			/border-bottom:\s*1px solid var\(\s*--mhmui-border-divider\s*\)/
		);
		// No other rule may draw a line on a row, the last one included.
		const bordered = rules( css )
			.filter(
				( [ sel, body ] ) =>
					/\.mhmui-setting-row(?![\w-])/.test( sel ) &&
					/border/.test( body )
			)
			.map( ( [ sel ] ) => sel );
		expect( bordered ).toEqual( [ `${ ROW }:not( :last-child )` ] );
	} );

	test( 'the width cap beats core on a select, and loses to a consumer class on an input', () => {
		const capped = rules( css )
			.filter(
				( [ sel, body ] ) =>
					sel.includes( 'mhmui-setting-row__control' ) &&
					/max-width:\s*100%/.test( body )
			)
			.map( ( [ sel ] ) => sel );
		const selects = capped.filter( ( sel ) => /\bselect$/.test( sel ) );
		const inputs = capped.filter( ( sel ) => /\binput$/.test( sel ) );
		expect( selects ).toEqual( [ SELECT ] );
		expect( inputs ).toHaveLength( 1 );
		const areas = capped.filter( ( sel ) => /\btextarea$/.test( sel ) );
		expect( areas ).toHaveLength( 1 );
		expect(
			compareSpecificity( specificity( areas[ 0 ] ), [ 0, 1, 0 ] )
		).toBeLessThan( 0 );
		// Core's `.wp-core-ui select` (0,1,1) sets max-width: 25rem.
		expect(
			compareSpecificity( specificity( SELECT ), [ 0, 1, 1 ] )
		).toBeGreaterThan( 0 );
		// One class, core's `.small-text` or the consumer's own, must win.
		expect(
			compareSpecificity( specificity( inputs[ 0 ] ), [ 0, 1, 0 ] )
		).toBeLessThan( 0 );
	} );

	test( 'one column with an 8px gap at 782px and below', () => {
		const body = ruleBody( narrow, ROW );
		expect( body ).toMatch(
			/grid-template-columns:\s*minmax\(\s*0,\s*1fr\s*\)\s*;/
		);
		expect( body ).toMatch( /gap:\s*8px/ );
	} );

	test.each( [ SELECT, INPUT, TEXTAREA ] )(
		'at 782px and below %s is 44px tall with 16px text, over core',
		( selector ) => {
			const body = declsAt782( selector );
			expect( body ).toMatch( /min-height:\s*44px/ );
			expect( body ).toMatch( /font-size:\s*16px/ );
			// Core forms.css: `.wp-core-ui select` / `input[type="text"]`.
			expect(
				compareSpecificity( specificity( selector ), [ 0, 1, 1 ] )
			).toBeGreaterThan( 0 );
		}
	);
} );
