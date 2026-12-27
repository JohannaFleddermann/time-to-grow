import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { verifyTinaAdmin } from './verify-tina-admin.mjs';

const env = { PUBLIC_TINA_CLIENT_ID: 'example-id', GITHUB_BRANCH: 'main' };
const productionHTML = '<script type="module" crossorigin src="/admin/assets/index.js"></script>';

async function fixture(t, html, js) {
  const dir = await mkdtemp(join(tmpdir(), 'tina-admin-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'assets'));
  await writeFile(join(dir, 'index.html'), html);
  if (js !== undefined) await writeFile(join(dir, 'assets/index.js'), js);
  return dir;
}

test('accepts a compiled TinaCloud admin for the expected project and branch', async (t) => {
  const dir = await fixture(t, productionHTML, 'const endpoint="https://content.tinajs.io/2.5/content/example-id/github/main";');
  await verifyTinaAdmin(dir, env);
});

test('rejects dev HTML', async (t) => {
  const dir = await fixture(t, '<script type="module" src="http://localhost:4001/admin/@vite/client"></script>');
  await assert.rejects(verifyTinaAdmin(dir, env), /not a production SPA/);
});

test('rejects local and wrong-project or wrong-branch endpoints', async (t) => {
  for (const endpoint of ['http://localhost:4001/graphql', 'https://content.tinajs.io/2.5/content/other-id/github/main', 'https://content.tinajs.io/2.5/content/example-id/github/preview']) {
    const dir = await fixture(t, productionHTML, 'const endpoint="' + endpoint + '";');
    await assert.rejects(verifyTinaAdmin(dir, env), /does not contain the expected/);
  }
});

test('rejects missing project configuration and missing JS', async (t) => {
  const dir = await fixture(t, productionHTML);
  await assert.rejects(verifyTinaAdmin(dir, {}), /PUBLIC_TINA_CLIENT_ID/);
  await assert.rejects(verifyTinaAdmin(dir, env), /ENOENT/);
});
