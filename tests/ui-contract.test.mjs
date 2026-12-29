import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const launchpad = html.match(/<section\b[^>]*id="launchpad"[\s\S]*?<\/section>/i)?.[0] ?? '';

test('Bloodstream branding and drop icon are the product identity', () => {
  assert.match(html, /<title>Bloodstream\b/);
  assert.match(html, /bloodstream-drop\.svg/);
  assert.match(html, /class="brand-drop"/);
});

test('startup launchpad offers server discovery and nickname-only demo entry', () => {
  assert.match(launchpad, /role="dialog"/);
  assert.match(launchpad, /id="serverList"/);
  assert.match(launchpad, /id="serverSearch"/);
  assert.match(launchpad, /id="nickField"/);
  assert.match(launchpad, /id="launchConnect"/);
  assert.doesNotMatch(launchpad, /type="password"/i);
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
