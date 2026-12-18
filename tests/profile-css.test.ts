import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeProfileCss } from '../backend/profile-css';

test('scopes ordinary CSS to the profile root', () => {
  assert.equal(
    sanitizeProfileCss('.profile-card { border-radius: 20px; color: white; }'),
    '.vexra-profile-root .profile-card { border-radius: 20px; color: white; }',
  );
});

test('accepts safe media queries and keyframes', () => {
  const result = sanitizeProfileCss('@media (max-width: 640px) { .profile-card { padding: 8px; } } @keyframes glow { from { opacity: .5; } to { opacity: 1; } }');
  assert.ok(result);
  assert.match(result, /@media \(max-width: 640px\)/);
  assert.match(result, /\.vexra-profile-root \.profile-card/);
  assert.match(result, /@keyframes glow/);
  assert.match(result, /from \{ opacity: \.5; \}/);
});

test('preserves VEXRA feature markers', () => {
  assert.equal(sanitizeProfileCss('/* VEXRA_CARD_LAYOUT_SPLIT */'), '/* VEXRA_CARD_LAYOUT_SPLIT */');
});

test('rejects external resources, scripts and global selectors', () => {
  assert.equal(sanitizeProfileCss('.profile-card { background: url(https://example.com/a.png); }'), null);
  assert.equal(sanitizeProfileCss('@import url(https://example.com/a.css);'), null);
  assert.equal(sanitizeProfileCss('body { display: none; }'), null);
  assert.equal(sanitizeProfileCss('.profile-card { background: expression(alert(1)); }'), null);
});

test('rejects malformed or unsupported at-rules', () => {
  assert.equal(sanitizeProfileCss('@font-face { font-family: x; }'), null);
  assert.equal(sanitizeProfileCss('.profile-card { color: red; '), null);
});
