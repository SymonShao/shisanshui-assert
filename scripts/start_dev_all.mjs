#!/usr/bin/env node
/**
 * Starts both the Node.js Multiplayer WebSocket Server (:3001) and Vite Dev Server (:5173) concurrently.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const backend = spawn('node', ['server/index.mjs'], { cwd: ROOT, stdio: 'inherit' });
const frontend = spawn('npx', ['vite', '--port', '5173', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'inherit' });

function shutdown() {
  backend.kill('SIGTERM');
  frontend.kill('SIGTERM');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
