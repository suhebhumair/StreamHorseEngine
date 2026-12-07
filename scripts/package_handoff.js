const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const sqlite = require('node:sqlite');

const ROOT_DIR = path.resolve(__dirname, '..');
const HANDOFF_BASE = path.join(ROOT_DIR, 'dist_handoff');
const TARGET_DIR = path.join(HANDOFF_BASE, 'StreamHorse-Engine-Handoff');
const ZIP_PATH = path.join(HANDOFF_BASE, 'StreamHorse-Engine-Handoff.zip');

const ROOT_FILES = [
  'package.json',
  'package-lock.json',
  'dev.js',
  'launch.ps1',
  'StreamHorse Engine.bat',
  'Stop-StreamHorse.bat',
  'Create-Desktop-Shortcut.bat',
  'HANDOFF_GUIDE.md',
  'DATA_VERIFICATION_AUDIT.md',
  'README'
];

const EXCLUDED_NAMES = new Set([
  'node_modules',
  '.git',
  '.env',
  'backups',
  'dist_handoff',
  'archive',
  '__pycache__',
  '.DS_Store',
  'Thumbs.db'
]);

function copyFilteredRecursive(src, dest, relFromRoot = '') {
  if (!fs.existsSync(src)) return 0;
  const stat = fs.statSync(src);
  const baseName = path.basename(src);

  if (EXCLUDED_NAMES.has(baseName)) return 0;
  if (relFromRoot === path.join('backend', 'data')) {
    // Database is exported cleanly via SQLite backup API separately
    return 0;
  }
  if (baseName.endsWith('.db-wal') || baseName.endsWith('.db-shm') || baseName.endsWith('.log')) {
    return 0;
  }

  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    let count = 0;
    for (const child of fs.readdirSync(src)) {
      count += copyFilteredRecursive(
        path.join(src, child),
        path.join(dest, child),
        relFromRoot ? path.join(relFromRoot, child) : child
      );
    }
    return count;
  }

  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  return 1;
}

async function main() {
  console.log('[package_handoff] Preparing portable handoff package...');
  if (fs.existsSync(TARGET_DIR)) {
    fs.rmSync(TARGET_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(TARGET_DIR, { recursive: true });

  let copiedFiles = 0;

  // 1. Copy root configuration, launchers, and documentation
  for (const fileName of ROOT_FILES) {
    const src = path.join(ROOT_DIR, fileName);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(TARGET_DIR, fileName));
      copiedFiles++;
    }
  }

  // 2. Copy clean backend, frontend, and scripts trees (without node_modules or .env secrets)
  for (const dirName of ['backend', 'frontend', 'scripts']) {
    copiedFiles += copyFilteredRecursive(
      path.join(ROOT_DIR, dirName),
      path.join(TARGET_DIR, dirName),
      dirName
    );
  }

  // 3. Export clean, single-file checkpointed network.db into backend/data/network.db
  const liveDbPath = path.join(ROOT_DIR, 'backend', 'data', 'network.db');
  const snapshotDbPath = path.join(ROOT_DIR, 'backups', 'streamhorse_handoff_ready.db');
  const destDbDir = path.join(TARGET_DIR, 'backend', 'data');
  const destDbPath = path.join(destDbDir, 'network.db');
  fs.mkdirSync(destDbDir, { recursive: true });

  if (fs.existsSync(liveDbPath)) {
    const srcDb = new sqlite.DatabaseSync(liveDbPath, { readOnly: true });
    try {
      await sqlite.backup(srcDb, destDbPath);
    } finally {
      srcDb.close();
    }
    copiedFiles++;
  } else if (fs.existsSync(snapshotDbPath)) {
    fs.copyFileSync(snapshotDbPath, destDbPath);
    copiedFiles++;
  }

  // Copy supporting JSON seed files inside backend/data/ if present
  const srcDataDir = path.join(ROOT_DIR, 'backend', 'data');
  if (fs.existsSync(srcDataDir)) {
    for (const file of fs.readdirSync(srcDataDir)) {
      if (file.endsWith('.json')) {
        fs.copyFileSync(path.join(srcDataDir, file), path.join(destDbDir, file));
        copiedFiles++;
      }
    }
  }

  // Ensure empty backups directory exists
  fs.mkdirSync(path.join(TARGET_DIR, 'backend', 'backups'), { recursive: true });

  // 4. Create ZIP archive when PowerShell Compress-Archive is available
  let zipCreated = false;
  if (process.platform === 'win32') {
    try {
      if (fs.existsSync(ZIP_PATH)) fs.rmSync(ZIP_PATH, { force: true });
      execFileSync(
        'powershell',
        [
          '-NoProfile',
          '-Command',
          `Compress-Archive -Path '${TARGET_DIR}\\*' -DestinationPath '${ZIP_PATH}' -Force`
        ],
        { stdio: 'pipe' }
      );
      zipCreated = fs.existsSync(ZIP_PATH);
    } catch (err) {
      console.warn('[package_handoff] ZIP compression skipped:', err.message);
    }
  }

  const dbSizeMb = fs.existsSync(destDbPath)
    ? (fs.statSync(destDbPath).size / (1024 * 1024)).toFixed(2)
    : '0.00';

  console.log(`[package_handoff] Portable handoff directory ready: ${TARGET_DIR}`);
  console.log(`[package_handoff] Total files packaged: ${copiedFiles} (network.db snapshot: ${dbSizeMb} MB)`);
  if (zipCreated) {
    const zipMb = (fs.statSync(ZIP_PATH).size / (1024 * 1024)).toFixed(2);
    console.log(`[package_handoff] ZIP archive created: ${ZIP_PATH} (${zipMb} MB)`);
  }
}

main().catch((err) => {
  console.error('[package_handoff] Failed:', err);
  process.exitCode = 1;
});
