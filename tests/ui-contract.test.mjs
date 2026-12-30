import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const launchpad = html.match(/<section\b[^>]*id="launchpad"[\s\S]*?<\/section>/i)?.[0] ?? '';

test('Bloodstream branding and drop icon are the product identity', () => {
  assert.match(html, /<title>Bloodstream\b/);
  assert.match(html, /bloodstream-drop\.svg/);
  assert.match(html, /class="brand-drop"/);
  assert.match(html, /\.brand small\{[^}]*margin-left:6px/);
});

test('startup launchpad offers server discovery, nickname sign-in, and an optional unsaved network password', () => {
  assert.match(launchpad, /role="dialog"/);
  assert.match(launchpad, /id="serverList"/);
  assert.match(launchpad, /id="serverSearch"/);
  assert.match(launchpad, /id="nickField"/);
  assert.match(launchpad, /id="serverPasswordField"/);
  assert.match(launchpad, /id="firstChannelField"/);
  assert.match(launchpad, /id="launchConnect"/);
  assert.match(launchpad, /never saved/);
});

test('launchpad keeps Connect and its status note visible while the form scrolls', () => {
  const styles = html.match(/<style>([\s\S]*?)<\/style>/i)?.[1] ?? '';
  assert.match(launchpad, /<div class="launch-actions"[\s\S]*?id="launchConnect"[\s\S]*?id="launchFootnote"[\s\S]*?<\/div>/);
  assert.match(styles, /\.launch-actions\s*\{[^}]*position:\s*sticky/);
  assert.match(styles, /\.launch-form\s*\{[^}]*overflow-y:\s*auto/);
});

test('short windows constrain the launchpad grid instead of clipping its form', () => {
  const styles = html.match(/<style>([\s\S]*?)<\/style>/i)?.[1] ?? '';
  assert.match(styles, /\.launchpad\s*\{[^}]*height:\s*min\(790px,\s*calc\(100dvh\s*-\s*48px\)\)/);
  assert.match(styles, /\.launchpad\s*\{[^}]*grid-template-rows:\s*minmax\(0,\s*1fr\)/);
  assert.match(styles, /\.launch-story\s*\{[^}]*min-height:\s*0/);
});

test('mobile navigation exposes map, channels, chat, and settings as distinct screens', () => {
  assert.match(html, /id="mobileNav"/);
  for (const screen of ['map', 'channels', 'chat', 'more']) {
    assert.match(html, new RegExp(`data-screen="${screen}"`));
  }
  assert.match(html, /@media\s*\(max-width:\s*760px\)/);
});

test('catch-up and share controls are present and named accessibly', () => {
  assert.match(html, /id="catchUpBtn"[^>]*aria-label="Catch up on this channel"/);
  assert.match(html, /id="shareChannelBtn"[^>]*aria-label="Share this channel"/);
});

test('local identity persistence is scoped to a device profile, not credentials', () => {
  assert.match(html, /bloodstream\.profile/);
  assert.match(html, /No Bloodstream account required/i);
  assert.match(html, /localStorage\.setItem\("bloodstream\.profile"/);
});

test('controls use a glass surface with tactile and visible focus states', () => {
  const styles = html.match(/<style>([\s\S]*?)<\/style>/i)?.[1] ?? '';
  assert.match(styles, /--glass-surface:\s*rgba/);
  assert.match(styles, /button:active:not\(:disabled\)/);
  assert.match(styles, /#app :focus-visible/);
  assert.match(styles, /:focus-visible\s*\{[^}]*box-shadow/s);
  assert.match(styles, /backdrop-filter:\s*blur\(/);
});

test('mobile settings button styling is scoped to the settings panel', () => {
  const styles = html.match(/<style>([\s\S]*?)<\/style>/i)?.[1] ?? '';
  assert.match(styles, /#mobileMore button/);
  assert.doesNotMatch(styles, /\.mobile-more button/);
});

test('planet inspector shows channel topic and top users, with summaries only when AI is enabled', () => {
  assert.match(html, /id="bodyInspector"/);
  assert.match(html, /id="inspectorTopic"/);
  assert.match(html, /id="inspectorUsers"/);
  assert.match(html, /id="inspectorSummary"/);
  assert.match(html, /function renderBodyInspector\(/);
  assert.match(html, /function positionBodyInspector\(/);
  assert.match(html, /function syncBodyInspector\(/);
  assert.match(html, /const aiOn = cfg\.enabled/);
  assert.match(html, /Built-in demo summariser · sample transcript/);
  assert.match(html, /No provider call made yet · refresh is user-triggered/);
  assert.match(html, /renderBodyInspector\(it\)/);
  assert.match(html, /setMobileScreen\("map"\)/);
  assert.match(html, /aria-label="Close planet details"/);
});
