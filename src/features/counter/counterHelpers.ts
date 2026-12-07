import type {
  CounterRecord,
  HitLogEntry,
  MachineCounterDef,
  SessionCounterItem,
  SessionCounterPayload,
} from '../../db/types';

export function parseSessionCounterPayload(
  record: CounterRecord | null | undefined
): SessionCounterPayload | null {
  if (!record || !record.payload || typeof record.payload !== 'object') return null;
  const raw = record.payload as Partial<SessionCounterPayload>;
  const hasItems = Array.isArray(raw.items);
  const hasHitLogs = Array.isArray(raw.hitLogs);
  if (!hasItems && !hasHitLogs) return null;

  const items: SessionCounterItem[] = hasItems
    ? raw.items!.map((item) => ({
        defId: String(item.defId ?? ''),
        label: String(item.label ?? ''),
        kind: item.kind === 'rate' ? 'rate' : 'count',
        denomLabel: item.denomLabel ? String(item.denomLabel) : undefined,
        numerLabel: item.numerLabel ? String(item.numerLabel) : undefined,
        showPerGame: Boolean(item.showPerGame),
        referenceText: String(item.referenceText ?? ''),
        count: Math.max(0, Number(item.count) || 0),
        hits: Math.max(0, Number(item.hits) || 0),
      }))
    : [];

  const hitLogs: HitLogEntry[] = hasHitLogs
    ? raw.hitLogs!.map((entry) => ({
        id: String(entry.id ?? ''),
        games:
          typeof entry.games === 'number' && Number.isFinite(entry.games)
            ? Math.max(0, Math.round(entry.games))
            : null,
        hitType: String(entry.hitType ?? ''),
        trigger: String(entry.trigger ?? ''),
        medals:
          typeof entry.medals === 'number' && Number.isFinite(entry.medals)
            ? Math.max(0, Math.round(entry.medals))
            : null,
        memo: String(entry.memo ?? ''),
        at: typeof entry.at === 'number' && Number.isFinite(entry.at) ? entry.at : Date.now(),
      }))
    : [];

  return {
    totalGames:
      typeof raw.totalGames === 'number' && Number.isFinite(raw.totalGames) ? raw.totalGames : null,
    items,
    hitLogs,
  };
}

/**
 * 機種プリセットの最新定義（counterDefs）と、保存済みの実戦カウント（saved）をマージする。
 * - 保存済みの count / hits / hitLogs は保持する
 * - プリセット側で項目名や参考解析メモを更新した場合は最新を反映する
 * - プリセットに追加された新項目も自動で末尾に並ぶ
 * - 実戦中に独自追加された項目（プリセットに無い defId）も消さずに残す
 */
export function mergeCounterDefsWithPayload(
  defs: MachineCounterDef[],
  saved: SessionCounterPayload | null
): SessionCounterPayload {
  const savedItems = saved?.items ?? [];
  const savedById = new Map(savedItems.map((i) => [i.defId, i]));
  const usedIds = new Set<string>();

  const merged: SessionCounterItem[] = defs.map((def) => {
    usedIds.add(def.id);
    const prev = savedById.get(def.id);
    return {
      defId: def.id,
      label: def.label,
      kind: def.kind,
      denomLabel: def.denomLabel,
      numerLabel: def.numerLabel,
      showPerGame: def.showPerGame,
      referenceText: def.referenceText,
      count: prev ? prev.count : 0,
      hits: prev ? (def.kind === 'rate' ? Math.min(prev.hits, prev.count) : 0) : 0,
    };
  });

  for (const prev of savedItems) {
    if (!usedIds.has(prev.defId)) {
      merged.push(prev);
    }
  }

  return {
    totalGames: saved?.totalGames ?? null,
    items: merged,
    hitLogs: saved?.hitLogs ?? [],
  };
}

export interface HitSuggestions {
  hitTypes: string[];
  triggers: string[];
}

export function getHitSuggestionsForMachine(machineName: string): HitSuggestions {
  const name = machineName.trim();
  if (name.includes('モンキーターン')) {
    return {
      hitTypes: ['SG RUSH', '超抜', '青島SG', '直撃AT'],
      triggers: ['規定pt', '超抜成功', '強レア役', '直撃', '天井', '引き戻し'],
    };
  }
  if (name.includes('戦国乙女')) {
    return {
      hitTypes: ['ボーナス', 'AT', '乙女アタック', 'エピボ'],
      triggers: ['規定G数', '乙女アタック', '2段階ロック', '強レア役', '直撃', '天井'],
    };
  }
  if (name.includes('カバネリ')) {
    return {
      hitTypes: ['ST', 'エピボ', '駿城ボーナス', 'CZ'],
      triggers: ['規定G数', '無名CZ', '生駒CZ', '美馬CZ', '天井', '直撃'],
    };
  }
  if (name.includes('マギアレコード')) {
    return {
      hitTypes: ['ボーナス', 'AT', 'マギアチャレンジ', 'エピボ'],
      triggers: ['規定pt', 'マギアチャレンジ', 'スイカCZ', '強レア役', '直撃', '天井'],
    };
  }
  if (name.includes('東京喰種') || name.includes('東京グール')) {
    return {
      hitTypes: ['AT', 'CZ', '大喰いの利世', 'エピボ'],
      triggers: ['規定G数', 'レミニセンス', '大喰いの利世', '強レア役', '直撃', '天井'],
    };
  }
  return {
    hitTypes: ['AT', 'ボーナス', 'CZ', '直撃', '引き戻し'],
    triggers: ['規定G数', '規定pt', 'CZ成功', '強チェリー', 'チャンス目', 'スイカ', '天井', '直撃'],
  };
}

export function calcAverageHitGames(hitLogs: HitLogEntry[]): number | null {
  const valid = hitLogs.filter((h) => h.games !== null && h.games >= 0);
  if (valid.length === 0) return null;
  const total = valid.reduce((sum, h) => sum + (h.games ?? 0), 0);
  return Math.round(total / valid.length);
}

export function formatRatePercent(hits: number, trials: number): string {
  if (trials <= 0) return '—';
  return `${((hits / trials) * 100).toFixed(1)}%`;
}

export function formatPerGameProb(count: number, totalGames: number | null): string | null {
  if (!totalGames || totalGames <= 0) return null;
  if (count <= 0) return '1/—';
  const denom = totalGames / count;
  return `1/${denom >= 100 ? denom.toFixed(1) : denom.toFixed(2)}`;
}
