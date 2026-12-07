const { test } = require('node:test');
const assert = require('node:assert');
const { parseSubscriberString, cleanYouTubeHandle } = require('../src/scrapers/youtube');
const { parseTikTokCount, cleanTikTokHandle } = require('../src/scrapers/tiktok');
const { isInvalidHandle } = require('../src/parser');

test('parseSubscriberString - YouTube subscriber counts with multipliers', () => {
  assert.strictEqual(parseSubscriberString('174K subscribers'), 174000);
  assert.strictEqual(parseSubscriberString('1.5M subscribers'), 1500000);
  assert.strictEqual(parseSubscriberString('500 subscribers'), 500);
  assert.strictEqual(parseSubscriberString('12.4K inscritos'), 12400);
  assert.strictEqual(parseSubscriberString('10,500 subscribers'), 10500);
  assert.strictEqual(parseSubscriberString('invalid'), null);
});

test('cleanYouTubeHandle - cleans URLs and handle strings', () => {
  assert.strictEqual(cleanYouTubeHandle('@HangingHorses'), 'HangingHorses');
  assert.strictEqual(cleanYouTubeHandle('https://www.youtube.com/@HangingHorses'), 'HangingHorses');
  assert.strictEqual(cleanYouTubeHandle('https://www.youtube.com/@HangingHorses/featured'), 'HangingHorses');
  assert.strictEqual(cleanYouTubeHandle('https://youtube.com/channel/UC1234567890123456789012'), 'UC1234567890123456789012');
  assert.strictEqual(cleanYouTubeHandle('https://youtube.com/channel/UC1234567890123456789012/videos'), 'UC1234567890123456789012');
});

test('parseTikTokCount - TikTok follower counts', () => {
  assert.strictEqual(parseTikTokCount('542.1K'), 542100);
  assert.strictEqual(parseTikTokCount('1.2M Followers'), 1200000);
  assert.strictEqual(parseTikTokCount('3'), 3);
  assert.strictEqual(parseTikTokCount(542100), 542100);
  assert.strictEqual(parseTikTokCount(0), null);
});

test('cleanTikTokHandle - handles URLs and clean usernames', () => {
  assert.strictEqual(cleanTikTokHandle('@dezmineann'), 'dezmineann');
  assert.strictEqual(cleanTikTokHandle('https://www.tiktok.com/@dezmineann'), 'dezmineann');
});

test('isInvalidHandle - rejects numbers with scale suffixes and impression words', () => {
  assert.strictEqual(isInvalidHandle('9mi'), true);
  assert.strictEqual(isInvalidHandle('6mi'), true);
  assert.strictEqual(isInvalidHandle('85k'), true);
  assert.strictEqual(isInvalidHandle('72k'), true);
  assert.strictEqual(isInvalidHandle('8mi'), true);
  assert.strictEqual(isInvalidHandle('100k'), true);
  assert.strictEqual(isInvalidHandle('2m'), true);
  assert.strictEqual(isInvalidHandle('12345'), true);

  // Real handles must NOT be rejected
  assert.strictEqual(isInvalidHandle('hanginghorses'), false);
  assert.strictEqual(isInvalidHandle('viniciusharasjv'), false);
  assert.strictEqual(isInvalidHandle('bootypoppinponies'), false);
  assert.strictEqual(isInvalidHandle('dezmineann'), false);
  assert.strictEqual(isInvalidHandle('faithfulminis'), false);
});
