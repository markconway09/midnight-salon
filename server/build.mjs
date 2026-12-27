// Builds the match server into .cloudflare/output, in the form `cf deploy --prebuilt` puts online.
// Usage: node build.mjs, or `npm run server` and `npm run server:deploy` in web/.
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = fileURLToPath(new URL('./', import.meta.url)), out = `${here}.cloudflare/output/v1/`, worker = `${out}workers/default/`;
const NAME = 'midnight-salon';
const CONFIG = {
  name: NAME, compatibilityDate: '2026-12-01', workersDev: true, previewUrls: false, observability: { enabled: true },
  env: { MATCH: { type: 'durable-object', worker: NAME, exportName: 'Match' } },
  exports: { Match: { type: 'durable-object', storage: 'sqlite' } },
};

export async function build() {
  // The bundler comes with the game's own Vite.
  const { rolldown } = await import(pathToFileURL(createRequire(new URL('../web/package.json', import.meta.url)).resolve('rolldown')).href);
  await fs.rm(`${here}.cloudflare/output`, { recursive: true, force: true });
  const bundle = await rolldown({ input: `${here}worker.ts`, external: [/^cloudflare:/], platform: 'neutral', treeshake: true });
  const { output } = await bundle.write({ file: `${worker}bundle/worker.js`, format: 'esm', minify: true });
  await bundle.close();
  await fs.writeFile(`${worker}worker.config.json`, JSON.stringify({ ...CONFIG, manifest: { type: 'partial', mainModule: 'worker.js', modules: {} } }));
  await fs.writeFile(`${out}config.json`, JSON.stringify({ buildContext: { isPreview: false, mode: 'production' } }));
  return { config: CONFIG, code: output[0].code };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(`The match server is built: ${Math.round((await build()).code.length / 1024)} KB.`);
