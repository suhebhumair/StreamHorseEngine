const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseOgFollowerCount,
  extractMetaDescriptions,
  isLikelyHandle
} = require('../src/scrapers/instagram');

test('parseOgFollowerCount - standard formats with multipliers', () => {
  assert.equal(
    parseOgFollowerCount('28.4K Followers, 1,210 Following, 432 Posts - See Instagram photos and videos'),
    28400
  );
  assert.equal(parseOgFollowerCount('1.2M Followers, 500 Following'), 1200000);
  assert.equal(parseOgFollowerCount('3.5B Followers'), 3500000000);
  assert.equal(parseOgFollowerCount('100k+ followers'), 100000);
  assert.equal(parseOgFollowerCount('500K plus followers'), 500000);
});

test('parseOgFollowerCount - European decimal separators', () => {
  assert.equal(parseOgFollowerCount('28,4K Followers'), 28400);
  assert.equal(parseOgFollowerCount('1,2M Followers'), 1200000);
});

test('parseOgFollowerCount - plain numbers with and without commas', () => {
  assert.equal(parseOgFollowerCount('500 Followers'), 500);
  assert.equal(parseOgFollowerCount('1,250 Followers'), 1250);
  assert.equal(parseOgFollowerCount('1.250 Followers'), 1250);
  assert.equal(parseOgFollowerCount('45,678 followers'), 45678);
});

test('parseOgFollowerCount - invalid or zero returns null to preserve sheet data', () => {
  assert.equal(parseOgFollowerCount(''), null);
  assert.equal(parseOgFollowerCount(null), null);
  assert.equal(parseOgFollowerCount(undefined), null);
  assert.equal(parseOgFollowerCount('0 Followers'), null);
  assert.equal(parseOgFollowerCount('Welcome back to Instagram'), null);
  assert.equal(parseOgFollowerCount('Sign in to check out what friends are sharing'), null);
});

test('extractMetaDescriptions - parses various meta tag formats and decodes entities', () => {
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="description" content="28.4K Followers, 1,210 Following" />
      <meta property="og:description" content="1.2M Followers &amp; 500 Following" />
      <meta content="500K Followers &#039;Verified&#039;" property="og:description">
      <meta name="twitter:description" content="75K Followers" />
      <meta property="og:title" content="Kat Pickering" />
    </head>
    </html>
  `;

  const extracted = extractMetaDescriptions(html);
  assert.equal(extracted.length, 4);
  assert.equal(extracted[0], '28.4K Followers, 1,210 Following');
  assert.equal(extracted[1], '1.2M Followers & 500 Following');
  assert.equal(extracted[2], "500K Followers 'Verified'");
  assert.equal(extracted[3], '75K Followers');
});

test('isLikelyHandle - validates username structure', () => {
  assert.equal(isLikelyHandle('katpickeringhorses'), true);
  assert.equal(isLikelyHandle('@katpickeringhorses'), true);
  assert.equal(isLikelyHandle('john.doe_123'), true);

  // Invalid handles
  assert.equal(isLikelyHandle('a'), false); // Too short (< 2)
  assert.equal(isLikelyHandle('http://instagram.com/test'), false);
  assert.equal(isLikelyHandle('https://instagram.com/test'), false);
  assert.equal(isLikelyHandle(''), false);
  assert.equal(isLikelyHandle(null), false);
  assert.equal(isLikelyHandle('this_handle_is_way_too_long_and_exceeds_thirty_chars_limit'), false);
});
