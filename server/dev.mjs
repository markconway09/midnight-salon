// Runs the match server on this computer, the way Cloudflare would. Usage: node dev.mjs [port], or `npm run server:dev` in web/.
// It uses the simulator that comes with Cloudflare's own command line tool, `cf`, so that has to be installed.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { build } from './build.mjs';

const port = Number(process.argv[2] ?? 8787), cf = `${execSync('npm root -g').toString().trim()}/cf/package.json`;
if (!fs.existsSync(cf)) { console.error('Install cf first: npm install --global cf'); process.exit(1); }
const { Miniflare } = await import(pathToFileURL(createRequire(cf).resolve('miniflare')).href);
const { config, code } = await build(), root = process.cwd();
const server = new Miniflare({
  port, host: '127.0.0.1',
  workers: [{ config: { ...config, manifest: { mainModule: 'worker.js', modulesRoot: root, modules: { 'worker.js': { type: 'esm', contents: code } } } }, dev: { rootPath: root } }],
});
await server.ready;
console.log(`The match server is at ws://127.0.0.1:${port}`);
for (const end of ['SIGINT', 'SIGTERM']) process.on(end, () => { void server.dispose().then(() => process.exit(0)); });
