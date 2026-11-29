// 积木工坊的交卷程序 (Node 22, 只用标准库): 把本目录的 game/ 和 screenshots/
// 原样抄到 /output, 再用随附的 make.fun 库写出 /output/dossier.json, 也就是
// 评委读的那份摘要。game/ 是纯静态文件, 桌面浏览器离线就能打开玩。
// 本地调试时用 MAKEFUN_OUTPUT_DIR 代替 /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// 与评分器的上限一致: 文本 160 KiB, 最多 4 张截图各 256 KiB, game/ 最多
// 993 个文件共 48 MiB, 路径最长 1000 字节。超了 buildDossier 会拒绝。
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
