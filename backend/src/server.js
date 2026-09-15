const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const routes = require('./routes');
const { syncFromSheet } = require('./sync');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api', routes);

cron.schedule('0 2 * * *', async () => {
  console.log('[cron] Starting daily automated sheet sync...');
  try {
    const res = await syncFromSheet();
    console.log('[cron] Daily sync complete:', res);
  } catch (err) {
    console.error('[cron] Daily sync failed:', err.message);
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`[server] StreamHorse Network API listening on port ${PORT}`);
});
