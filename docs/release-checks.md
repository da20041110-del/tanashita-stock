# Release checks
- The existing required GitHub check still runs JavaScript and PWA validation, stock and catalog unit tests, and the Firestore rules emulator on every PR.
- The live catalog freshness and official sitemap check still uses the existing 72-hour guard. It is required if the tested merge candidate changes data, catalog behavior, deployment, or anything not recognized as an isolated camera/UI change. Missing or ambiguous change scope and non-PR runs require this check.
- Changes isolated to the check policy itself can be reviewed without live catalog data. Do not combine policy changes with feature or data changes.
- The Pages deployment and scheduled catalog refresh still validate the source before generating the feed. This policy does not change data, Firestore rules, deployment configuration, or the freshness limit.
