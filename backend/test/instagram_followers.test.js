const test = require('node:test');
const assert = require('node:assert/strict');
const {
  extractCleanHandle,
  parseFollowerNumber,
  extractPlatformAccounts,
  parseRowWithHeaders,
  isInvalidHandle
} = require('../src/parser');
const { isLikelyHandle } = require('../src/scrapers/instagram');

test('extractCleanHandle - extracts handle from complex phrases and excludes junk English words', () => {
  // Elena Gaeta
  assert.equal(
    extractCleanHandle('Yes, Lanybiird is the username and I have 12,500 followers and 530,000 monthly impressions', 'instagram'),
    'Lanybiird'
  );

  // Cathy Woods
  assert.equal(
    extractCleanHandle('Cathywoodsyoga around 1500 followers.', 'instagram'),
    'Cathywoodsyoga'
  );

  // JSHORSEMANSHIP LLC
  assert.equal(
    extractCleanHandle('Yes, user jshorsemanship_ 2.5 million accounts reached in last 30 days, 27k followers', 'instagram'),
    'jshorsemanship_'
  );

  // Life Equestrian
  assert.equal(
    extractCleanHandle('life_equestrian.net 86,600 (33,000 min)', 'instagram'),
    'life_equestrian'
  );

  // Conversational text without handles should return null, NOT random words
  assert.equal(
    extractCleanHandle('I am getting back into the swing of things after starting my new position as a manager of the Disneyland horses. I am working on posting up to 7-8 times per month.', 'instagram'),
    null
  );

  assert.equal(
    extractCleanHandle("Equinium's page is a portfolio of our clients, total reach 100K permonth", 'instagram'),
    null
  );

  assert.equal(
    extractCleanHandle('Starr Horse Retreats', 'instagram'),
    null
  );

  assert.equal(
    extractCleanHandle('Yes. many', 'instagram'),
    null
  );

  assert.equal(
    extractCleanHandle('Yes', 'instagram'),
    null
  );

  assert.equal(
    extractCleanHandle('No', 'instagram'),
    null
  );
});

test('parseFollowerNumber - does not strip numbers preceding average or commas', () => {
  // Grace Malinski: 15,000 followed by comma and average
  assert.equal(
    parseFollowerNumber('Yes, @asf_air_attack, 15,000, average is in the million mark', true),
    15000
  );

  // Standard numbers
  assert.equal(parseFollowerNumber('12,500 followers and 530,000 monthly impressions', true), 12500);
  assert.equal(parseFollowerNumber('91,900 Followers\n619,000 Impressions', true), 91900);
});

test('extractPlatformAccounts - handles multi-account creators with individual follower counts', () => {
  // Carrie Sarabella
  const snaks = extractPlatformAccounts('@snaksqueen 3800+ / @snaks5thavenchew 53k+', 'instagram');
  assert.equal(snaks.length, 2);
  assert.equal(snaks[0].handle, 'snaksqueen');
  assert.equal(snaks[0].followers, 3800);
  assert.equal(snaks[1].handle, 'snaks5thavenchew');
  assert.equal(snaks[1].followers, 53000);

  // Jenn Zeller
  const jenn = extractPlatformAccounts(
    '@outsidetheturn 10.4k impressions 3900+ followers\n@thesdcowgirl - 112K impressions 28.6K followers\n@thedxranch 10.9K impressions 10.5 followers',
    'instagram'
  );
  assert.equal(jenn.length, 3);
  assert.equal(jenn[0].handle, 'outsidetheturn');
  assert.equal(jenn[0].followers, 3900);
  assert.equal(jenn[1].handle, 'thesdcowgirl');
  assert.equal(jenn[1].followers, 28600);

  // Babette Veenman
  const babette = extractPlatformAccounts('@bbpremiumhorses 5500 followers @babetteveenman 3700 followers', 'instagram');
  assert.equal(babette.length, 2);
  assert.equal(babette[0].handle, 'bbpremiumhorses');
  assert.equal(babette[0].followers, 5500);
  assert.equal(babette[1].handle, 'babetteveenman');
  assert.equal(babette[1].followers, 3700);
});

test('parseRowWithHeaders - attributes multi-platform breakdown from Col 8 to individual accounts', () => {
  // Louise Robson: @thoroughbred_dressage in IG cell, but breakdown in Col 8
  const headerMap = {
    name: 0,
    instagram: 1,
    facebook: 2,
    total_followers: 3,
    impressions: 4
  };

  const row = [
    'Louise Robson',
    '@thoroughbred_dressage',
    'https://www.facebook.com/thoroughbreddressage',
    '12k Facebook, 4k Instagram',
    '50k'
  ];

  const parsed = parseRowWithHeaders(row, headerMap, 89);
  const ig = parsed.socialAccounts.find(s => s.platform === 'instagram');
  assert.ok(ig);
  assert.equal(ig.handle, 'thoroughbred_dressage');
  assert.equal(ig.followers, 4000);

  const fb = parsed.socialAccounts.find(s => s.platform === 'facebook');
  assert.ok(fb);
  assert.equal(fb.followers, 12000);
});

test('isInvalidHandle & isLikelyHandle - prevents ghost/junk handles', () => {
  assert.equal(isInvalidHandle('yes'), true);
  assert.equal(isInvalidHandle('no'), true);
  assert.equal(isInvalidHandle('username'), true);
  assert.equal(isInvalidHandle('around'), true);
  assert.equal(isInvalidHandle('recommend'), true);
  assert.equal(isInvalidHandle('times'), true);
  assert.equal(isInvalidHandle('days'), true);
  assert.equal(isInvalidHandle('permonth'), true);

  assert.equal(isLikelyHandle('yes'), false);
  assert.equal(isLikelyHandle('no'), false);
  assert.equal(isLikelyHandle('username'), false);
  assert.equal(isLikelyHandle('lanybiird'), true);
  assert.equal(isLikelyHandle('asf_air_attack'), true);
  assert.equal(isLikelyHandle('equestriankasiabukowska'), true);
});
