import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

export async function verifyTinaAdmin(adminDir, env = process.env) {
  const clientId = env.PUBLIC_TINA_CLIENT_ID?.trim();
  const branch = env.GITHUB_BRANCH || env.WORKERS_CI_BRANCH || 'main';
  if (!clientId) {
    throw new Error('PUBLIC_TINA_CLIENT_ID is required to verify the production TinaCMS admin.');
  }

  const html = await readFile(join(adminDir, 'index.html'), 'utf8');
  // Development HTML loads Vite directly instead of the compiled admin SPA.
  const entries = [...html.matchAll(/<script\b[^>]*\bsrc=["'](?:\/admin\/|\.\/)?(assets\/[^"'?#]+\.js)["'][^>]*>/gi)];
  if (entries.length === 0 || /@vite\/client|@react-refresh/.test(html)) {
    throw new Error('TinaCMS admin is not a production SPA. Run npm run build, not npm run dev or build:local.');
  }
  for (const [, entry] of entries) {
    await readFile(join(adminDir, entry), 'utf8');
  }

  const assetDir = join(adminDir, 'assets');
  const files = await readdir(assetDir);
  const expectedSuffix = '/content/' + clientId + '/github/' + branch;
  // Tina CLI embeds __API_URL__ in the admin SPA at build time.
  const urls = /https:\/\/content\.tinajs\.io\/\d+\.\d+\/content\/[^"'\s`<>\\]+/g;
  for (const file of files.filter((name) => name.endsWith('.js'))) {
    const source = await readFile(join(assetDir, file), 'utf8');
    if ([...source.matchAll(urls)].some(([url]) => url.endsWith(expectedSuffix))) {
      return;
    }
  }
  throw new Error('The compiled TinaCMS admin does not contain the expected TinaCloud project and branch URL. Check the build environment and rebuild.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const onCloudflare = process.env.DEPLOY_ADAPTER === 'cloudflare' || Boolean(process.env.WORKERS_CI);
  if (process.argv.includes('--local-build')) {
    if (onCloudflare) {
      throw new Error('Local TinaCMS builds must not be used on Cloudflare. Use npm run build.');
    }
  } else {
    await verifyTinaAdmin(join(root, 'public/admin'));
    console.log('Verified compiled TinaCMS admin targets the configured TinaCloud project and branch.');
  }
}
