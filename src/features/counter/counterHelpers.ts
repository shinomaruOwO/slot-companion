import type {
  CounterRecord,
  MachineCounterDef,
  SessionCounterItem,
  SessionCounterPayload,
} from '../../db/types';

export function parseSessionCounterPayload(
  record: CounterRecord | null | undefined
): SessionCounterPayload | null {
  if (!record || !record.payload || typeof record.payload !== 'object') return null;
  const raw = record.payload as Partial<SessionCounterPayload>;
  if (!Array.isArray(raw.items)) return null;
  return {
    totalGames: typeof raw.totalGames === 'number' && Number.isFinite(raw.totalGames) ? raw.totalGames : null,
    items: raw.items.map((item) => ({
      defId: String(item.defId ?? ''),
      label: String(item.label ?? ''),
      kind: item.kind === 'rate' ? 'rate' : 'count',
      denomLabel: item.denomLabel ? String(item.denomLabel) : undefined,
      numerLabel: item.numerLabel ? String(item.numerLabel) : undefined,
      showPerGame: Boolean(item.showPerGame),
      referenceText: String(item.referenceText ?? ''),
      count: Math.max(0, Number(item.count) || 0),
      hits: Math.max(0, Number(item.hits) || 0),
    })),
  };
}

/**
 * 機種プリセットの最新定義（counterDefs）と、保存済みの実戦カウント（saved）をマージする。
 * - 保存済みの count / hits は保持する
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
  };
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
