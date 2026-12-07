const { scrapeTechnicalSignals } = require('../backend/src/scrapers/domain_authority');

async function testWebsite() {
  const result = await scrapeTechnicalSignals('patricktheminiaturehorse.com');
  console.log('Technical & social signals for patricktheminiaturehorse.com:');
  console.log(JSON.stringify(result, null, 2));
}

testWebsite();
