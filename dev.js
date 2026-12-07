/**
 * Lightweight native development runner for StreamHorse Network.
 * Spawns both Backend (5000) and Frontend Vite (5173) in parallel,
 * streaming outputs with colored prefixes and handling clean termination.
 */

const { spawn } = require('child_process');
const path = require('path');

const rootDir = __dirname;
const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

console.log('\x1b[36m===================================================\x1b[0m');
console.log('\x1b[36m     StreamHorse Network - Unified Dev Runner     \x1b[0m');
console.log('\x1b[36m===================================================\x1b[0m');

function spawnService(name, color, cwd, args) {
  const child = spawn(npmCmd, args, {
    cwd,
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: true,
    env: { ...process.env, FORCE_COLOR: '1' }
  });

  const prefix = `${color}[${name}]\x1b[0m `;

  child.stdout.on('data', (chunk) => {
    const lines = chunk.toString().split('\n');
    for (const line of lines) {
      if (line.trim()) {
        process.stdout.write(`${prefix}${line}\n`);
      }
    }
  });

  child.stderr.on('data', (chunk) => {
    const lines = chunk.toString().split('\n');
    for (const line of lines) {
      if (line.trim()) {
        process.stderr.write(`${prefix}${line}\n`);
      }
    }
  });

  child.on('exit', (code, signal) => {
    if (signal) {
      console.log(`${prefix}Exited with signal ${signal}`);
    } else if (code !== null && code !== 0) {
      console.log(`${prefix}Exited with code ${code}`);
    }
  });

  return child;
}

const backend = spawnService('backend', '\x1b[36m', path.join(rootDir, 'backend'), ['run', 'dev']);
const frontend = spawnService('frontend', '\x1b[35m', path.join(rootDir, 'frontend'), ['run', 'dev']);

function cleanup() {
  console.log('\n\x1b[33m-> Shutting down backend and frontend dev servers...\x1b[0m');
  try {
    if (isWindows) {
      if (backend.pid) spawn('taskkill', ['/pid', backend.pid, '/f', '/t']);
      if (frontend.pid) spawn('taskkill', ['/pid', frontend.pid, '/f', '/t']);
    } else {
      backend.kill('SIGINT');
      frontend.kill('SIGINT');
    }
  } catch (e) {}
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
