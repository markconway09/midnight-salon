import { appendFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

/** While developing, the technical log goes to web/logs. The launcher does this job in the finished game. */
const backend = (): Plugin => ({
  name: 'salon-backend',
  configureServer(server) {
    const dir = fileURLToPath(new URL('./logs/', import.meta.url));
    server.middlewares.use('/backend/', (req, res) => {
      const [, what, name] = (req.url ?? '').split('/');
      const reply = (code: number, text = '') => { res.statusCode = code; res.end(text); };
      if (req.method !== 'POST' || req.headers['x-salon'] !== '1') return reply(403);
      if (what === 'open') return reply(200, dir);
      if (what !== 'log' || !/^[\w-]{1,60}$/.test(name ?? '')) return reply(400);
      const parts: Buffer[] = [];
      req.on('data', (x: Buffer) => parts.push(x));
      req.on('end', () => { 
        mkdirSync(dir, { recursive: true });
        const file = `${dir}${name}.log`, isNew = !existsSync(file);
        appendFileSync(file, Buffer.concat(parts));
        // Names carry the date, so the first ones are the oldest.
        if (isNew) for (const old of readdirSync(dir).filter((f) => /^match-.*\.log$/.test(f)).sort().slice(0, -60)) rmSync(dir + old);
        reply(204);
      });
    });
  },
});

export default defineConfig({
  base: './', build: { target: 'es2022', assetsInlineLimit: 0 }, plugins: [backend()],
  server: { port: 5173, strictPort: true, watch: { ignored: ['**/logs/**'] } },
});
