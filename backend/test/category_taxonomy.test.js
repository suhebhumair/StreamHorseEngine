const { test } = require('node:test');
const assert = require('node:assert');
const { cleanCategory, deriveCategory } = require('../src/parser');

test('cleanCategory - maps Equine Health & Wellness accurately', () => {
  const c1 = cleanCategory(null, 'Yoga for Riders, Equestrian Wellness, Retreat Leading', 'Cathy Woods');
  assert.strictEqual(c1.category, 'Equine Health & Wellness');

  const c2 = cleanCategory(null, 'equine massage', 'Freely Forward Bodywork');
  assert.strictEqual(c2.category, 'Equine Health & Wellness');

  const c3 = cleanCategory(null, 'Chiropractic Care can benefit horses of any discipline', 'Peak Performance');
  assert.strictEqual(c3.category, 'Equine Health & Wellness');
});

test('cleanCategory - maps Tourism & Retreats accurately', () => {
  const c1 = cleanCategory(null, 'Trekking in New Zealand', 'Wanaka Horse Trekking');
  assert.strictEqual(c1.category, 'Tourism & Retreats');

  const c2 = cleanCategory(null, 'Horse Healing Retreats', 'Starr Horse Retreats');
  assert.strictEqual(c2.category, 'Tourism & Retreats');

  const c3 = cleanCategory(null, 'Tourism', 'Ruth Chamberlain');
  assert.strictEqual(c3.category, 'Tourism & Retreats');
});

test('cleanCategory - maps Charity, Rescue & Therapy accurately', () => {
  const c1 = cleanCategory(null, 'Miniature Therapy Horses', "Honey's Mini Therapy Adventures");
  assert.strictEqual(c1.category, 'Charity, Rescue & Therapy');

  const c2 = cleanCategory(null, 'Miniature Horse Therapy Training and Certification, trail riding, Mini Horse Children’s Book writer', 'Faithful Minis');
  assert.strictEqual(c2.category, 'Charity, Rescue & Therapy');

  const c3 = cleanCategory(null, 'Hippotherapy, equine assisted learning, equine assisted therapy, nonprofit', 'Stable Friendships Foundation');
  assert.strictEqual(c3.category, 'Charity, Rescue & Therapy');
});

test('cleanCategory - maps Equine Business & Products accurately', () => {
  const c1 = cleanCategory(null, 'Pet Treats for Horses & Dogs', 'Carrie Sarabella / Snaks 5th Avenchew');
  assert.strictEqual(c1.category, 'Equine Business & Products');

  const c2 = cleanCategory(null, 'Horse Auctions, Equine/Pet Products, Media and News', 'Kuhnekt LLC');
  assert.strictEqual(c2.category, 'Equine Business & Products');

  const c3 = cleanCategory(null, 'Equestrian real estate/show jumping/dressage wellington', 'Kirsten Kopp');
  assert.strictEqual(c3.category, 'Equine Business & Products');
});

test('cleanCategory - maps Rodeo & Western Performance accurately', () => {
  const c1 = cleanCategory(null, 'professional barrel racer, clinician, train barrel horses, start colts. commercial cow calf ranch', 'Jenn Zeller (Outside the Turn)');
  assert.strictEqual(c1.category, 'Rodeo & Western Performance');

  const c2 = cleanCategory(null, 'Barrel racing', 'Amy Smith');
  assert.strictEqual(c2.category, 'Rodeo & Western Performance');

  const c3 = cleanCategory(null, 'trick riding/rodeo/western disciplines', 'Bella Da Costa');
  assert.strictEqual(c3.category, 'Rodeo & Western Performance');
});

test('cleanCategory - maps Ranching & Working Equines accurately', () => {
  const c1 = cleanCategory(null, 'Driving horse teams and Mules / Single Draft Cross ride & Drive horses', 'Haste Draft Horses and MUles');
  assert.strictEqual(c1.category, 'Ranching & Working Equines');

  const c2 = cleanCategory(null, 'logging with horses, farming with horses, sawmill operation', 'James Gordon');
  assert.strictEqual(c2.category, 'Ranching & Working Equines');

  const c3 = cleanCategory(null, 'Farrier', 'Chris Niclas');
  assert.strictEqual(c3.category, 'Ranching & Working Equines');
});

test('cleanCategory - maps Media, Photography & Publishing accurately', () => {
  const c1 = cleanCategory(null, 'Equestrian Videography and Photography, Social Media', 'Elena Gaeta');
  assert.strictEqual(c1.category, 'Media, Photography & Publishing');

  const c2 = cleanCategory(null, 'Western Photography', 'Sage & Spur Photography');
  assert.strictEqual(c2.category, 'Media, Photography & Publishing');

  const c3 = cleanCategory(null, 'hunter/jumper, horse book author, adults who ride', 'Sarah Hickner');
  assert.strictEqual(c3.category, 'Media, Photography & Publishing');
});

test('cleanCategory - maps Sporting & Competition accurately', () => {
  const c1 = cleanCategory(null, 'Eventing /dressage', 'Victoria Rose');
  assert.strictEqual(c1.category, 'Sporting & Competition');

  const c2 = cleanCategory(null, 'Polo', 'Agustin Arellano');
  assert.strictEqual(c2.category, 'Sporting & Competition');

  const c3 = cleanCategory(null, 'Thoroughbred Racing', 'Sean Collins');
  assert.strictEqual(c3.category, 'Sporting & Competition');
});

test('cleanCategory - maps Training & Horsemanship accurately', () => {
  const c = cleanCategory(null, 'Liberty work, Clicker training, Positive reinforcement', 'Paulina Tufvesson');
  assert.strictEqual(c.category, 'Training & Horsemanship');
});

test('cleanCategory - word boundaries prevent false substring matches', () => {
  // "drafting legal contracts" should NOT match ranching
  const drafting = cleanCategory(null, 'drafting contracts and general legal', 'Legal Firm');
  assert.notStrictEqual(drafting.category, 'Ranching & Working Equines');

  // "filming video" should match Media
  const filming = cleanCategory(null, 'filming videos and shows', 'Video Team');
  assert.strictEqual(filming.category, 'Media, Photography & Publishing');
});

test('cleanCategory - fallback to Creator / Influencer when no keywords match', () => {
  const generic = cleanCategory(null, 'Just sharing my horse journey', 'Generic Creator');
  assert.strictEqual(generic.category, 'Creator / Influencer');
  assert.strictEqual(deriveCategory('Just sharing my horse journey', 'Generic Creator'), 'Creator / Influencer');
});
