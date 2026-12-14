for (const file of [
  '../server/tests/bridge.cjs', '../server/tests/pro-chains.cjs', '../server/tests/store-verification.cjs', '../server/tests/media-reposts.cjs',
  './bridge-privacy.cjs', './expandable-text.cjs', './feed-regressions.cjs', './focus-invites.cjs', './preview-isolation.cjs',
]) require(file);
require('./i18n.cjs');
require('../server/tests/chain-content.cjs');
require('../server/tests/ads.cjs');
require('./google-ads.cjs');
