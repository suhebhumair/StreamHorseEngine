require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const routes = require('./routes');
const ooAnalyticsRoutes = require('./routes/ooAnalytics');
const { syncFromSheet } = require('./sync');
const { createCohortBackup } = require('./backup');

const app = express();
app.set('trust proxy', 1);
app.use(cors({
  origin: true,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'ngrok-skip-browser-warning']
}));
app.use(express.json());

app.use('/api/oo', ooAnalyticsRoutes);
app.use('/api', routes);

// Serve production frontend bundle when available
const distPath = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

cron.schedule('0 2 * * *', async () => {
  console.log('[cron] Starting daily automated sheet sync...');
  try {
    const res = await syncFromSheet();
    console.log('[cron] Daily sync complete:', res);
  } catch (err) {
    console.error('[cron] Daily sync failed:', err.message);
  }
});

// Weekly automated cohort backup (Sundays at 03:00)
cron.schedule('0 3 * * 0', async () => {
  console.log('[cron] Starting weekly automated cohort backup...');
  try {
    const res = await createCohortBackup();
    console.log('[cron] Weekly backup created successfully:', res.backupId);
  } catch (err) {
    console.error('[cron] Weekly backup failed:', err.message);
  }
});

const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
  console.log(`[server] StreamHorse Engine API listening on port ${PORT}`);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[server] Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[server] Uncaught Exception:', err);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n[server ERROR] Port ${PORT} is already in use by another process.`);
    console.error(`To terminate any lingering process on port ${PORT}, run:`);
    console.error(`  npm run clean:ports`);
    console.error(`Or manually in PowerShell:`);
    console.error(`  (Get-NetTCPConnection -LocalPort ${PORT} -ErrorAction SilentlyContinue).OwningProcess | ForEach-Object { Stop-Process -Id $_ -Force }\n`);
  } else {
    console.error('[server ERROR]', err.message);
  }
  process.exit(1);
});
