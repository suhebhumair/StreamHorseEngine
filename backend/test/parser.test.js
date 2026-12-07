const test = require('node:test');
const assert = require('node:assert/strict');
const {
  extractCleanHandle,
  extractPlatformAccounts,
  formatProfileUrl,
  parseFollowerNumber,
  parseImpressions,
  deriveCategory
} = require('../src/parser');

test('extractCleanHandle - extracts handle from conversational strings and noise', () => {
  assert.equal(
    extractCleanHandle('Yes, 149k @hanginghorses - 2 million on average', 'instagram'),
    'hanginghorses'
  );
  assert.equal(
    extractCleanHandle('kristinstewart_ 5025k 500k - 1m+', 'instagram'),
    'kristinstewart_'
  );
  assert.equal(
    extractCleanHandle('https://www.instagram.com/hanginghorses/', 'instagram'),
    'hanginghorses'
  );
  assert.equal(
    extractCleanHandle('https://www.tiktok.com/@creator_horse?lang=en', 'tiktok'),
    'creator_horse'
  );
  assert.equal(extractCleanHandle('@clean_handle', 'instagram'), 'clean_handle');
});

test('extractCleanHandle - returns null for empty/negative phrases', () => {
  assert.equal(extractCleanHandle('n/a', 'instagram'), null);
  assert.equal(extractCleanHandle('none', 'instagram'), null);
  assert.equal(extractCleanHandle('no', 'instagram'), null);
  assert.equal(extractCleanHandle('-', 'instagram'), null);
  assert.equal(extractCleanHandle('', 'instagram'), null);
  assert.equal(extractCleanHandle(null, 'instagram'), null);
});

test('formatProfileUrl - builds deterministic platform URLs', () => {
  assert.equal(
    formatProfileUrl('hanginghorses', 'instagram'),
    'https://www.instagram.com/hanginghorses/'
  );
  assert.equal(
    formatProfileUrl('@hanginghorses', 'instagram'),
    'https://www.instagram.com/hanginghorses/'
  );
  assert.equal(
    formatProfileUrl('equine_creator', 'tiktok'),
    'https://www.tiktok.com/@equine_creator'
  );
  assert.equal(
    formatProfileUrl('equine_channel', 'youtube'),
    'https://www.youtube.com/@equine_channel'
  );
  assert.equal(
    formatProfileUrl('https://custom.url/user', 'instagram'),
    'https://custom.url/user'
  );
});

test('parseFollowerNumber - extracts numbers and multipliers while ignoring noise', () => {
  assert.equal(parseFollowerNumber('Yes, 149k @hanginghorses - 2 million on average'), 149000);
  assert.equal(parseFollowerNumber('kristinstewart_ 5025k 500k - 1m+'), 5025);
  assert.equal(parseFollowerNumber('1.2M followers'), 1200000);
  assert.equal(parseFollowerNumber('50,000 followers'), 50000);
  assert.equal(parseFollowerNumber('None'), 0);
  assert.equal(parseFollowerNumber(''), 0);
  assert.equal(parseFollowerNumber('3,6k'), 3600);
  assert.equal(parseFollowerNumber('25,6k'), 25600);
  assert.equal(parseFollowerNumber('20k abonnés'), 20000);
  assert.equal(parseFollowerNumber('Followers 4,441 impressions 83k'), 4441);
  assert.equal(parseFollowerNumber('https://www.instagram.com/x.maria.pires.x/\n3529\n55k', true), 3529);
});

test('parseImpressions - parses impression numbers with fallback', () => {
  assert.equal(parseImpressions('2.5M impressions'), 2500000);
  assert.equal(parseImpressions('500k monthly reach'), 500000);
  assert.equal(parseImpressions(''), 10000); // Default fallback
});

test('deriveCategory - categorizes creators based on disciplines and names', () => {
  assert.equal(deriveCategory('Horse rescue and rehabilitation shelter', 'Kindness Barn'), 'Charity, Rescue & Therapy');
  assert.equal(deriveCategory('Equestrian magazine editor and podcast host', 'Equine Media'), 'Media, Photography & Publishing');
  assert.equal(deriveCategory('Rodeo barrel racing and showjumping', 'Cowgirl Athlete'), 'Rodeo & Western Performance');
  assert.equal(deriveCategory('Horsemanship clinician and liberty training', 'Master Trainer'), 'Training & Horsemanship');
  assert.equal(deriveCategory('Lifestyle vlogger and social content creator', 'Horse Journey'), 'Creator / Influencer');
});

test('extractPlatformAccounts - extracts multiple accounts without @ symbols', () => {
  const accounts = extractPlatformAccounts('equestriankasiabukowska (55k), kasia_bukowska_art (14.6k)', 'instagram');
  assert.equal(accounts.length, 2);
  assert.equal(accounts[0].handle, 'equestriankasiabukowska');
  assert.equal(accounts[0].followers, 55000);
  assert.equal(accounts[1].handle, 'kasia_bukowska_art');
  assert.equal(accounts[1].followers, 14600);
});
