import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('NOVARA Mine launches Farming inside the same Worker Mini App origin', async () => {
  const [mineHtml, farmVite, farmApp, wranglerConfig, deployWorkflow] = await Promise.all([
    read('../index.html'),
    read('../apps/farming/vite.config.ts'),
    read('../apps/farming/src/App.tsx'),
    read('../wrangler.jsonc'),
    read('../.github/workflows/novara-production-deploy.yml')
  ]);

  assert.match(mineHtml, /class="farm-launch" href="\/farming\/"/);
  assert.match(farmVite, /base:\s*"\/farming\/"/);
  assert.match(farmVite, /outDir:\s*"\.\.\/\.\.\/farming"/);
  assert.match(farmApp, /href="\/" aria-label="Back to NOVARA Mine"/);
  assert.match(wranglerConfig, /"directory": "\."/);
  assert.match(deployWorkflow, /working-directory: apps\/farming/);
  const farmingBuild = deployWorkflow.indexOf('npm run build');
  const workerDeploy = deployWorkflow.indexOf('wrangler@4.170.0 deploy');
  assert.ok(farmingBuild >= 0 && workerDeploy > farmingBuild, 'Production must build Farming assets before deploying the Worker');
});

test('Mine and Farming authenticate the same verified Telegram player identity', async () => {
  const [mineClient, farmAuth, worker, farmApp] = await Promise.all([
    read('../scripts/novara-miniapp.js'),
    read('../apps/farming/src/game/auth.ts'),
    read('../worker/index.js'),
    read('../apps/farming/src/App.tsx')
  ]);

  assert.match(mineClient, /api\("\/api\/session",\s*\{\s*initData:\s*tg\.initData\s*\}\)/);
  assert.match(farmAuth, /postJson<\{ ok: true; sessionToken: string \}>\("\/api\/session", \{ initData: webApp\.initData \}\)/);
  assert.match(worker, /url\.pathname === "\/api\/session" && request\.method === "POST"/);
  assert.match(worker, /url\.pathname === "\/api\/farming\/state" && request\.method === "POST"/);
  assert.match(farmApp, /establishTelegramSession\(webApp\)/);
});

test('Mining and Farming display and spend one aggregate NOVARA token balance', async () => {
  const [worker, farmingEconomy] = await Promise.all([
    read('../worker/index.js'),
    read('../supabase/changes/20261213_novara_farming_token_economy.sql')
  ]);

  assert.match(worker, /async function addLegacyWalletAdjustments/);
  assert.match(worker, /return json\(await addLegacyWalletAdjustments\(env, session\.userId, result\)\)/);
  assert.match(worker, /supabaseRpc\(env, "novara_farm_wallet_adjustment", \{ p_telegram_user_id: userId \}\)/);
  assert.match(farmingEconomy, /select coalesce\(sum\(amount\),0\)\+public\.novara_farm_wallet_adjustment\(p_telegram_user_id\)/);
  assert.match(farmingEconomy, /from public\.novara_token_ledger/);
  assert.match(farmingEconomy, /from public\.novara_farm_token_ledger/);
});
