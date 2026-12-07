const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cleanFacebookHandle, parseFacebookFollowers } = require('../src/scrapers/facebook');
const { cleanTwitterHandle, parseTwitterFollowers } = require('../src/scrapers/twitter');
const { verifyHandleLive } = require('../src/scrapers/enrich');

test('cleanFacebookHandle - cleans URLs and raw handles', () => {
  assert.equal(cleanFacebookHandle('https://www.facebook.com/outsidetheturn'), 'outsidetheturn');
  assert.equal(cleanFacebookHandle('https://www.facebook.com/outsidetheturn/'), 'outsidetheturn');
  assert.equal(cleanFacebookHandle('@outsidetheturn'), 'outsidetheturn');
  assert.equal(cleanFacebookHandle('https://facebook.com/profile.php?id=100063548291823'), 'profile.php?id=100063548291823');
  assert.equal(cleanFacebookHandle(''), null);
});

test('parseFacebookFollowers - extracts numbers and multipliers', () => {
  assert.equal(parseFacebookFollowers('Outside the Turn. 24,673 followers · 1,861 talking about this'), 24673);
  assert.equal(parseFacebookFollowers('Honey\'s Mini Therapy Adventures, Webster. 11,931 followers · 7,351 talking about this'), 11931);
  assert.equal(parseFacebookFollowers('1.5M followers'), 1500000);
  assert.equal(parseFacebookFollowers('50.5K likes'), 50500);
  assert.equal(parseFacebookFollowers('Invalid description'), null);
});

test('cleanTwitterHandle - cleans URLs and raw handles', () => {
  assert.equal(cleanTwitterHandle('https://x.com/HoneysMini'), 'HoneysMini');
  assert.equal(cleanTwitterHandle('https://twitter.com/HoneysMini/'), 'HoneysMini');
  assert.equal(cleanTwitterHandle('@HoneysMini'), 'HoneysMini');
  assert.equal(cleanTwitterHandle(''), null);
});

test('parseTwitterFollowers - extracts follower count strings', () => {
  assert.equal(parseTwitterFollowers('18.2K Followers'), 18200);
  assert.equal(parseTwitterFollowers('2,394 followers'), 2394);
  assert.equal(parseTwitterFollowers('1.2M followers'), 1200000);
  assert.equal(parseTwitterFollowers('No followers listed'), null);
});
