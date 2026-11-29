<?php
declare( strict_types = 1 );

namespace MHMUiCore\Tests;

use PHPUnit\Framework\TestCase;

/**
 * What a WordPress.org reviewer greps for is not in the files a consumer's ZIP keeps.
 *
 * PurityScanner reads the token stream, where a docblock is whitespace. A
 * reviewer greps raw text, and reads "The Pro add-on calls this." in a comment
 * the same as in code: on 2026-11-29 a consumer resubmitting to WordPress.org
 * had Guideline 5 flag exactly those docblocks in src/Seam/ (v0.29.1). This is
 * the raw-text gate for this package's half of that ZIP.
 *
 * The file set is tests/shipped-files.txt minus what README.md's "What a free
 * core must keep out of its ZIP" table tells a consumer to leave out, and minus
 * LICENSE (the GPL text itself, which a reviewer expects to find). Words in
 * that excluded set are expected (the purity scanner's vocabulary IS this list).
 *
 * Code literals that predate this gate and are public API stay: the `'pro'`
 * kit surface and its handle (`mhmuicore_kit_handle()` callers pass it). They
 * are stripped before matching, so prose naming them still has to be neutral.
 */
final class ShippedWordingTest extends TestCase {

	/** Path prefixes the README tells a WordPress.org consumer to keep out of its ZIP. */
	private const KEPT_OUT = array(
		'src/Cli/',
		'src/Component/ComponentScaffolder.php',
		'src/Seam/PurityScanner.php',
		'src/Kit/IconConceptScanner.php',
		'src-react/',
		'assets/react/pro.css',
		'README.md',
		'README-tr.md',
		'package.json',
		'LICENSE',
	);

	/** Public-API literals removed before matching. */
	private const ALLOWED_LITERALS = array( "'pro'", 'mhmuicore-pro' );

	/** Case-insensitive patterns a reviewer reads as a paid edition or a locked feature. */
	private const VOCABULARY = array(
		'/\bpro\b/i',
		// Identifier spellings \b misses: is_pro, pro_only, isPro, ProLock.
		'/(?:is|has|get)_?pro\b|pro_only|[a-z]Pro\b|\bPro[A-Z]/',
		'/\badd-?ons?\b/i',
		'/\bfree[ -](core|plugin|version|edition|build)\b/i',
		'/\beditions?\b/i',
		'/\bfreemium\b/i',
		'/\bsubscription/i',
		'/\bpaid\b/i',
		'/\bpremium\b/i',
		'/\bupgrade\b/i',
		'/\bunlock/i',
		'/\bcrippleware\b/i',
		'/\btrial\b/i',
		'/\blite\b/i',
		'/\btiers?\b|\btier-/i',
		'/\blicen[cs](?:e|es|ed|ing)\b/i',
	);

	/**
	 * Every vocabulary hit in a text, as "line: text".
	 *
	 * @return list<string>
	 */
	private function findings( string $text ): array {
		$out = array();
		foreach ( preg_split( '/\R/', $text ) as $i => $line ) {
			// The one licence line a kept file carries: composer.json's SPDX field.
			if ( 1 === preg_match( '/^\s*"license":\s*"GPL-[0-9.]+-or-later",?\s*$/', $line ) ) {
				continue;
			}
			$probe = str_replace( self::ALLOWED_LITERALS, '', $line );
			foreach ( self::VOCABULARY as $pattern ) {
				if ( 1 === preg_match( $pattern, $probe ) ) {
					$out[] = ( $i + 1 ) . ': ' . trim( $line );
					break;
				}
			}
		}
		return $out;
	}

	/** @return list<string> */
	private function zip_files(): array {
		$list  = (array) file( __DIR__ . '/shipped-files.txt', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES );
		$files = array();
		foreach ( $list as $path ) {
			foreach ( self::KEPT_OUT as $prefix ) {
				if ( 0 === strpos( $path, $prefix ) ) {
					continue 2;
				}
			}
			$files[] = $path;
		}
		return $files;
	}

	public function test_the_matcher_flags_edition_prose_and_spares_the_api_literals(): void {
		// Negative control: the exact v0.29.1 docblocks the review flagged.
		$this->assertCount( 1, $this->findings( ' * Capabilities a Pro add-on grants to a free core.' ) );
		$this->assertCount( 1, $this->findings( "\t * Fill a declared slot. The Pro add-on calls this." ) );
		$this->assertCount( 1, $this->findings( ' * component reads as crippleware' ) );
		$this->assertCount( 1, $this->findings( ' * Component factory and tier seam facades' ) );
		// A GPL mention does not excuse the rest of its line.
		$this->assertCount( 1, $this->findings( ' * GPL core; an add-on adds more.' ) );
		$this->assertCount( 1, $this->findings( ' * licensed per site' ) );
		// Identifier spellings \b alone misses.
		$this->assertCount( 1, $this->findings( 'if ( is_pro() ) {' ) );
		$this->assertCount( 1, $this->findings( 'Mode::isPro()' ) );
		$this->assertCount( 1, $this->findings( '<ProLock />' ) );
		$this->assertCount( 1, $this->findings( 'return pro_only;' ) );
		// The API literals alone are not findings; the license header is not either.
		$this->assertSame( array(), $this->findings( "\t\t\t'pro'   => 'mhmuicore-pro'," ) );
		$this->assertSame( array(), $this->findings( "\t\tif ( 'pro' === \$surface ) {" ) );
		$this->assertSame( array(), $this->findings( '    "license": "GPL-2.0-or-later",' ) );
		// Words that merely contain a vocabulary item are not findings.
		$this->assertSame( array(), $this->findings( ' * process the product, property, provide' ) );
	}

	public function test_the_zip_set_is_the_shipped_list_minus_the_readme_table(): void {
		$files = $this->zip_files();
		// The two files whose wording started this gate must be in the set it reads.
		$this->assertContains( 'src/Seam/Capabilities.php', $files );
		$this->assertContains( 'src/Seam/SlotRegistry.php', $files );
		$this->assertContains( 'bootstrap.php', $files );
		$this->assertContains( 'assets/react/admin.css', $files );
		$this->assertNotContains( 'src/Seam/PurityScanner.php', $files );

		$readme = (string) file_get_contents( dirname( __DIR__ ) . '/README.md' );
		foreach ( array( 'src/Cli/', 'src/Seam/PurityScanner.php', 'src/Kit/IconConceptScanner.php', 'src-react/', 'assets/react/pro.css', 'src/Component/ComponentScaffolder.php' ) as $kept_out ) {
			$this->assertStringContainsString( '`' . $kept_out . '`', $readme, "README no longer tells consumers to keep $kept_out out; this gate's exclusion is stale." );
		}
	}

	public function test_no_file_a_wordpress_org_zip_keeps_reads_as_a_paid_edition(): void {
		$root = dirname( __DIR__ );
		$all  = array();
		foreach ( $this->zip_files() as $path ) {
			foreach ( $this->findings( (string) file_get_contents( $root . '/' . $path ) ) as $hit ) {
				$all[] = $path . ':' . $hit;
			}
		}
		$this->assertSame( array(), $all, "Neutral wording only in files a WordPress.org ZIP keeps:\n" . implode( "\n", $all ) );
	}
}
