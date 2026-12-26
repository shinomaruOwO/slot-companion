import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const RETENTION_DAYS = 90;
const TARGET_FILES = [
  { path: join(ROOT, 'data', 'visits.json'), label: 'data/visits.json' },
  { path: join(ROOT, 'data', 'hall-events.json'), label: 'data/hall-events.json' },
];

const isDryRun = process.argv.includes('--dry-run');

function getJstDateKey(offsetDays = 0) {
  const now = new Date();
  const jstMs = now.getTime() + 9 * 60 * 60 * 1000 + offsetDays * 24 * 60 * 60 * 1000;
  const d = new Date(jstMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function main() {
  const todayKey = getJstDateKey(0);
  const cutoffKey = getJstDateKey(-RETENTION_DAYS);
  console.log(
    `[events:prune] 基準日(JST)=${todayKey}, 削除境界(${RETENTION_DAYS}日前)=${cutoffKey} より前${
      isDryRun ? ' [DRY-RUN]' : ''
    }`
  );

  let totalRemoved = 0;

  for (const target of TARGET_FILES) {
    if (!existsSync(target.path)) {
      console.log(`[events:prune] ${target.label}: ファイルが存在しないためスキップ`);
      continue;
    }
    const payload = JSON.parse(readFileSync(target.path, 'utf-8'));
    const items = Array.isArray(payload.items) ? payload.items : [];
    const kept = items.filter((item) => {
      const dk = typeof item?.dateKey === 'string' ? item.dateKey : '';
      return dk >= cutoffKey;
    });
    const removedCount = items.length - kept.length;
    totalRemoved += removedCount;

    if (removedCount === 0) {
      console.log(`[events:prune] ${target.label}: 削除対象なし（維持 ${items.length}件）`);
      continue;
    }

    console.log(
      `[events:prune] ${target.label}: ${removedCount}件を削除予定（残り ${kept.length}件）`
    );

    if (!isDryRun) {
      const nextPayload = {
        ...payload,
        updatedAt: todayKey,
        items: kept,
      };
      writeFileSync(target.path, `${JSON.stringify(nextPayload, null, 2)}\n`, 'utf-8');
    }
  }

  console.log(`[events:prune] 完了: 合計 ${totalRemoved}件${isDryRun ? '（dry-runのため未変更）' : 'を削除'}`);
}

main();
