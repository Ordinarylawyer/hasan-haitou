// すべてのテストを順に実行する: node tests/run.mjs
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
let ok = true;
for (const t of ['engine.mjs', 'excel.mjs', 'privacy.mjs']) {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL(t, import.meta.url))], { stdio: 'inherit', env: process.env });
  if (r.status !== 0) ok = false;
}
{
  // 設例の計算過程（docs/設例の計算過程.md）が設例と一致していること
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('../tools/setsurei/gen.mjs', import.meta.url)), '--check'], { stdio: 'inherit', env: process.env });
  if (r.status !== 0) ok = false;
}
console.log(ok ? 'ALL PASS' : 'FAILED');
process.exit(ok ? 0 : 1);
