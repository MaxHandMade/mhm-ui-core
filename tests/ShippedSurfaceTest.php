<?php
declare( strict_types = 1 );

namespace MHMUiCore\Tests;

use PHPUnit\Framework\TestCase;

/**
 * The shipped surface is a contract, not an accident.
 *
 * This package installs into consumers' vendor/mhm/ui-core. What `git archive`
 * produces is an upper bound on what ships, not the shipped set itself.
 * Measured 2026-09-05 against v0.8.1: `git archive HEAD` yields 53 files and
 * the consumer's vendor/mhm/ui-core tree holds exactly those 53 -- export-ignore
 * survives a Composer VCS install, so tests/, bin/, docker/ and .github/ never
 * reach a consumer at all. The consumer-side build then filters README.md and
 * package.json out of the ZIP (assets/README.md stopped shipping in 0.23.6). A free core targeting
 * WordPress.org keeps more than that out, and README.md lists it by name: this
 * package ships a purity scanner whose vocabulary is the very words a reviewer
 * greps for, and a Pro-facing stylesheet.
 *
 * Keeping development tooling out of the archive is still the right guarantee --
 * it is the only half this package controls. The consumer-side half is measured
 * against the staged ZIP tree in the consumer's own plan.
 *
 * BLIND SPOT, MEASURED 2026-09-03
 *
 * `git archive HEAD` reads HEAD's .gitattributes, NOT the working tree's. An
 * uncommitted export-ignore edit is therefore invisible here: adding
 * "/.gitignore export-ignore" left this test green at 29 while the staged tree
 * already produced 28 (`git add .gitattributes && git archive $(git write-tree)`).
 * A local green before the commit proves nothing about a surface change, so
 * test_the_surface_has_the_expected_shape() refuses to report at all while
 * .gitattributes is dirty. Failing beats skipping: a skip reads as a pass.
 */
final class ShippedSurfaceTest extends TestCase {

	/** @return list<string> */
	private function shipped_files(): array {
		$root = dirname( __DIR__ );
		exec( 'git -C ' . escapeshellarg( $root ) . ' archive HEAD | tar -t', $out, $code );
		self::assertSame( 0, $code, 'git archive failed; the surface could not be measured' );

		return array_values( array_filter( $out, static fn( $p ) => ! str_ends_with( $p, '/' ) ) );
	}

	/**
	 * Whether .gitattributes carries uncommitted edits.
	 *
	 * Any porcelain output for the path means the file differs from HEAD, which
	 * is precisely when this test's measurement stops describing the edit.
	 */
	private function attributes_are_dirty(): bool {
		$root = dirname( __DIR__ );
		exec(
			'git -C ' . escapeshellarg( $root ) . ' status --porcelain -- .gitattributes',
			$out,
			$code
		);

		// A failed `git status` cannot vouch for a clean file: count it as dirty.
		return 0 !== $code || array() !== array_filter( $out, static fn( $l ) => '' !== trim( $l ) );
	}

	/**
	 * The export-ignore attribute git resolves for a path.
	 *
	 * `git check-attr` answers for paths that do not exist yet, which is the
	 * point: the allowlist must already exclude a file nobody has created.
	 */
	private function export_ignore_of( string $path ): string {
		$root = dirname( __DIR__ );
		exec(
			'git -C ' . escapeshellarg( $root ) . ' check-attr export-ignore -- ' . escapeshellarg( $path ),
			$out,
			$code
		);
		self::assertSame( 0, $code, "git check-attr failed for {$path}" );

		return trim( (string) substr( (string) ( $out[0] ?? '' ), strlen( "{$path}: export-ignore: " ) ) );
	}

	/**
	 * The root of the archive is an allowlist: a file or directory nobody has
	 * named stays out by default. Under the old blacklist each of these would
	 * have shipped to every consumer's vendor/mhm/ui-core in silence.
	 *
	 * Directories are asked by their own name: git archive checks the
	 * directory and skips it whole, while `check-attr newdir/x.php` reports
	 * the file's attribute, which `/*` (no slash inside) never sets.
	 */
	public function test_an_unnamed_root_entry_does_not_ship(): void {
		foreach ( array( 'NOTES.md', '.envrc', 'newdir', 'build', '.superpowers' ) as $path ) {
			self::assertSame( 'set', $this->export_ignore_of( $path ), "{$path} would ship: the root is not an allowlist" );
		}
	}

	/**
	 * Negative control for the allowlist: every root entry that must ship is
	 * still let through. Too broad an exclusion fails silently otherwise.
	 */
	public function test_the_allowlisted_root_entries_still_ship(): void {
		$must_ship = array(
			'LICENSE',
			'README.md',
			'README-tr.md',
			'bootstrap.php',
			'register.php',
			'composer.json',
			'package.json',
			// Directories by their own name, as git archive asks: a file
			// path inside them would read "unspecified" even with the
			// directory closed (mutation-checked: removing `/src
			// -export-ignore` left a file-path probe green).
			'src',
			'src-react',
			'assets',
		);
		foreach ( $must_ship as $path ) {
			self::assertNotSame( 'set', $this->export_ignore_of( $path ), "{$path} must ship" );
		}
	}

	/**
	 * The exact shipped list, by name. A count alone tells you the surface
	 * moved; this tells you which file moved it. Inside src/, src-react/ and
	 * assets/ this list IS the allowlist -- a git pattern like `/src/**`
	 * would also match the subdirectories and git archive would skip them
	 * whole, so the inner allowlist lives here instead of in .gitattributes.
	 *
	 * When it breaks: run `git archive HEAD | tar -t | grep -v '/$' | sort`,
	 * justify every new entry, then update tests/shipped-files.txt.
	 */
	public function test_the_shipped_files_match_the_manifest_by_name(): void {
		self::assertFalse( $this->attributes_are_dirty(), '.gitattributes has uncommitted changes; commit them first.' );

		$manifest = file( __DIR__ . '/shipped-files.txt', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES );
		self::assertIsArray( $manifest );

		$actual = $this->shipped_files();
		sort( $actual );
		sort( $manifest );

		self::assertSame( array(), array_values( array_diff( $actual, $manifest ) ), 'shipped but not in tests/shipped-files.txt' );
		self::assertSame( array(), array_values( array_diff( $manifest, $actual ) ), 'in tests/shipped-files.txt but no longer shipped' );
	}

	/**
	 * Composer's own archiver (`composer archive`, Satis, Private Packagist)
	 * does NOT run git archive: it parses .gitattributes itself, and its `/*`
	 * does not match dotfiles. Measured 2026-11-17 (Fable, PR #55): with only
	 * `/*` closing the root it shipped .github/, .eslintrc.js, .gitignore and
	 * friends -- 83 files where git archive gave 76. Only Composer can measure
	 * Composer, so this runs it on a clean clone of HEAD (no node_modules,
	 * no untracked files) and holds it to the same manifest.
	 */
	public function test_composer_archive_matches_the_manifest(): void {
		// The clone is of HEAD: an uncommitted attributes edit is invisible here.
		self::assertFalse( $this->attributes_are_dirty(), '.gitattributes has uncommitted changes; commit them first.' );

		$root  = dirname( __DIR__ );
		$work  = sys_get_temp_dir() . '/mhmui-surface-' . bin2hex( random_bytes( 4 ) );
		$clone = $work . '/clone';
		$out   = $work . '/out';

		try {
			exec( 'git clone -q --local ' . escapeshellarg( $root ) . ' ' . escapeshellarg( $clone ) . ' 2>&1', $log, $code );
			self::assertSame( 0, $code, 'git clone failed: ' . implode( "\n", $log ) );

			exec(
				'composer archive -q --format=tar --dir=' . escapeshellarg( $out ) . ' --file=a --working-dir=' . escapeshellarg( $clone ) . ' 2>&1',
				$log,
				$code
			);
			self::assertSame( 0, $code, 'composer archive failed: ' . implode( "\n", $log ) );

			// PharData, not tar: Windows tar reads "C:" as a remote host name.
			$tar    = new \PharData( $out . '/a.tar' );
			$prefix = 'phar://' . str_replace( '\\', '/', $tar->getPath() ) . '/';
			$listed = array();
			foreach ( new \RecursiveIteratorIterator( $tar ) as $file ) {
				$listed[] = substr( str_replace( '\\', '/', $file->getPathname() ), strlen( $prefix ) );
			}
			unset( $tar );
		} finally {
			exec( ( '\\' === DIRECTORY_SEPARATOR ? 'rmdir /s /q ' : 'rm -rf ' ) . escapeshellarg( $work ) );
		}

		$actual   = $listed;
		$manifest = file( __DIR__ . '/shipped-files.txt', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES );

		self::assertSame( array(), array_values( array_diff( $actual, $manifest ) ), 'composer archive ships what git archive does not' );
		self::assertSame( array(), array_values( array_diff( $manifest, $actual ) ), 'composer archive drops a shipped file' );
	}

	public function test_the_gate_scripts_do_not_ship(): void {
		foreach ( $this->shipped_files() as $path ) {
			self::assertStringStartsNotWith( 'bin/', $path, "bin/ must not ship: {$path}" );
			self::assertStringStartsNotWith( '.stylelintrc', $path, "stylelint config must not ship: {$path}" );
		}
	}

	public function test_the_surface_has_the_expected_shape(): void {
		self::assertFalse(
			$this->attributes_are_dirty(),
			'.gitattributes has uncommitted changes: git archive HEAD cannot see them, '
				. 'so this count would report the OLD surface as if it were current. '
				. 'Commit the attributes change, then re-run.'
		);

		$files = $this->shipped_files();

		$p1 = array_filter( $files, static fn( $p ) => (bool) preg_match( '/\.(css|js|jsx|php)$/', $p ) );
		$p2 = array_filter( $files, static fn( $p ) => str_ends_with( $p, '.css' ) );

		// 59/51/3 — src/Kit/StatCard.php and src/Kit/StatsGrid.php (the PHP kit
		// renderers, gate 6's PHP half) shipped in an earlier commit on this
		// branch (a794305) without this pin being moved; caught while running
		// `composer test` ahead of the gate-6 commit (Task 5). src-react/kit-
		// classes.json (gate 6's committed PHP/JSX class snapshot) does NOT
		// move this count: nothing at runtime reads it, only bin/dump-kit-
		// classes.php (writer) and the two gate tests (readers), so it is
		// export-ignored like the rest of that tooling. src/Kit/Icons.php
		// (the icon vocabulary's PHP half, Task 1) moved the pin from 56/48/3
		// to 57/49/3. src-react/icons.js (the icon vocabulary's JSX twin,
		// Task 2) moved it from 57/49/3 to 58/50/3, caught the same way.
		// src/Kit/IconConceptScanner.php (the icon-concept convergence gate's
		// engine, Task 4) moved it from 58/50/3 to 59/51/3 -- it ships because
		// a consumer's own CI must be able to `require` it directly (see its
		// class docblock); bin/check-icon-concepts.php (the CLI wrapper) and
		// tests/Fixtures/icon-concepts/ do NOT move this count, both are under
		// export-ignored paths (/bin/, /tests/). This pin is a tripwire, not a
		// target: it moves only with a commit that deliberately changes what
		// ships, and the commit says which file.
		// 0.15.0 src-react/components/Tabs.jsx moved it from 59/51/3 to 60/52/3
		// (one P1 file); src/Kit/Tabs.php (its PHP twin) to 61/53/3;
		// PageHeader.jsx to 62/54/3; DetailList.jsx to 63/55/3;
		// DetailLayout.jsx to 64/56/3; ConfirmButton.jsx to 65/57/3;
		// 0.16.0 Button.jsx to 66/58/3.
		// 0.17.0 src-react/hooks/usePersistentOpen.js and
		// src-react/hooks/useContainerWidth.js (two P1 files) to 68/60/3.
		// 0.18.0 src-react/plain-left-click.js (Tabs' and PageHeader's shared
		// click guard, one P1 file) to 69/61/3; 0.19.0 DataTable, SortHeader,
		// SelectAll, RowSelect and hooks/useTableSelection (five P1 files) to 74/66/3;
		// 0.20.0 hooks/useServerList and hooks/useDebouncedValue (two P1 files) to 76/68/3.
		// 0.23.6 assets/README.md export-ignored (developer note, not P1/P2) to 75/68/3.
		// 0.26.0 hooks/useBrowserLayoutEffect (internal, one P1 file) to 76/69/3.
		// 0.27.0 src/Kit/PageHeader.php (PageHeader's PHP twin, one P1 file) to 77/70/3.
		// 0.30.0 src-react/components/SettingRow.jsx (one P1 file) to 78/71/3.
		self::assertCount( 78, $files, 'shipped file count changed' );
		self::assertCount( 71, $p1, 'P1 file set changed' );
		self::assertCount( 3, $p2, 'P2 file set changed' );
	}
}
