# DESIGN.md — mhm-ui-core

House taste rules for the kit's UI. Each rule records the user's decision and
its reason; the gate that enforces it, where one exists, is named.

## Interaction

- **A kit button with no fill of its own (ConfirmButton's secondary trigger and
  confirm, the default-size cancel) takes the kit `Button`'s locked look when
  `aria-disabled="true"`: background `--mhmui-neutral-soft`, border
  `--mhmui-border-divider`. Greying only the border is not enough. While
  focused, the border stays WordPress core's blue focus border.** Primary and
  danger keep their own locked looks (primary: `--mhmui-surface` fill; danger:
  `--mhmui-border` border) -- chosen in audit #36 so core's forced grey text
  stays readable; this rule does not cover them.
  Why: two locked buttons on one screen must not look different; the lock has
  to read at a glance (WordPress core greys only the text and leaves a live-
  looking blue border).
  Gate: `tests/Gate/layout.test.js` › "a locked unfilled button takes the kit
  Button locked look (0.29.3)".
  <!-- 2026-11-30: "gri zeminli olsun" (offered: grey border only, or grey fill + grey border) -->
