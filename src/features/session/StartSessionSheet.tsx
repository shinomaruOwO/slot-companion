import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { db } from '../../db/database';
import { buildHallSnapshotFromPreset, sortPresetsByOrder } from '../../db/normalize';
import {
  CATALOG_GROUP_OPTIONS,
  getCatalogCategoryGroup,
  getCatalogCategoryLabel,
  getCatalogGroupLabel,
  normalizeMachineCategory,
  type CanonicalMachineCategory,
  type CatalogMachineGroup,
} from '../../db/presetCatalog';
import { createHallPreset, createMachinePreset, startNewSession } from '../../db/repositories';
import type { MachineCategory, MachinePreset, SessionRecord } from '../../db/types';
import { BottomSheet } from '../../components/BottomSheet';
import {
  ExchangeRateSelector,
  parseMedalInputText,
  type ExchangeRateDraft,
} from '../../components/ExchangeRateSelector';
import { toDateKey } from './calculations';

interface StartSessionSheetProps {
  open: boolean;
  onClose: () => void;
  defaultDateKey?: string;
  initialHallId?: string | null;
  onStarted: (session: SessionRecord) => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

const EMPTY_RATE_DRAFT: ExchangeRateDraft = {
  type: 'none',
  loanText: '',
  exchangeText: '',
};

const MACHINE_GROUP_ORDER: readonly (CanonicalMachineCategory | 'uncategorized')[] = [
  'smart-at',
  'smart-bt',
  'smart-a-art',
  'juggler',
  'medal-normal',
  'medal-at',
  'pachinko-middle',
  'pachinko-light',
  'pachinko-ama',
  'uncategorized',
];

function getMachineOptgroupLabel(key: CanonicalMachineCategory | 'uncategorized'): string {
  if (key === 'uncategorized') return '未分類';
  const groupPrefix = `${getCatalogGroupLabel(getCatalogCategoryGroup(key))}：`;
  return `${groupPrefix}${getCatalogCategoryLabel(key)}`;
}

export function StartSessionSheet({
  open,
  onClose,
  defaultDateKey,
  initialHallId,
  onStarted,
  onNotify,
}: StartSessionSheetProps) {
  const rawHalls = useLiveQuery(() => db.halls.toArray(), []) ?? [];
  const rawMachines = useLiveQuery(() => db.machines.toArray(), []) ?? [];
  const allSessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];

  const halls = useMemo(() => sortPresetsByOrder(rawHalls), [rawHalls]);
  const machines = useMemo(() => sortPresetsByOrder(rawMachines), [rawMachines]);

  const [selectedHallId, setSelectedHallId] = useState<string>('none');
  const [creatingHall, setCreatingHall] = useState(false);
  const [newHallName, setNewHallName] = useState('');
  const [newHallRateDraft, setNewHallRateDraft] = useState<ExchangeRateDraft>(EMPTY_RATE_DRAFT);
  const [newHallReplayMemo, setNewHallReplayMemo] = useState('');

  const [machineGroupFilter, setMachineGroupFilter] = useState<'all' | CatalogMachineGroup>('all');
  const [selectedMachineChoice, setSelectedMachineChoice] = useState<string>('');
  const [manualMachineName, setManualMachineName] = useState('');
  const [manualMachineCategory, setManualMachineCategory] = useState<MachineCategory | ''>('');
  const [creatingMachine, setCreatingMachine] = useState(false);
  const [newMachineName, setNewMachineName] = useState('');
  const [newMachineCategory, setNewMachineCategory] = useState<MachineCategory | ''>('');
  const [newMachineMemo, setNewMachineMemo] = useState('');
  const [saveUnregisteredMachine, setSaveUnregisteredMachine] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  // シートが開いたタイミングで直近店舗・当日店舗を自動選択
  const [wasOpen, setWasOpen] = useState(false);
  const targetDateKey = defaultDateKey ?? toDateKey(new Date());

  const defaultHallId = useMemo(() => {
    if (initialHallId && halls.some((h) => h.id === initialHallId)) {
      return initialHallId;
    }
    const completed = allSessions
      .filter((s) => s.status === 'completed' && s.hallId)
      .sort((a, b) => b.startedAt - a.startedAt);
    const sameDay = completed.find((s) => s.dateKey === targetDateKey);
    if (sameDay?.hallId && halls.some((h) => h.id === sameDay.hallId)) {
      return sameDay.hallId;
    }
    const latest = completed[0];
    if (latest?.hallId && halls.some((h) => h.id === latest.hallId)) {
      return latest.hallId;
    }
    return 'none';
  }, [initialHallId, allSessions, halls, targetDateKey]);

  if (open && !wasOpen) {
    setWasOpen(true);
    setSelectedHallId(defaultHallId);
    setCreatingHall(false);
    setCreatingMachine(false);
    setMachineGroupFilter('all');
    setSelectedMachineChoice('');
    setManualMachineName('');
    setManualMachineCategory('');
    setNewMachineName('');
    setNewMachineCategory('');
    setNewMachineMemo('');
    setSaveUnregisteredMachine(false);
  } else if (!open && wasOpen) {
    setWasOpen(false);
  }

  const filteredMachines = useMemo(() => {
    if (machineGroupFilter === 'all') return machines;
    return machines.filter(
      (m) => m.category && getCatalogCategoryGroup(m.category) === machineGroupFilter
    );
  }, [machines, machineGroupFilter]);

  const groupedMachines = useMemo(() => {
    const map = new Map<CanonicalMachineCategory | 'uncategorized', MachinePreset[]>();
    for (const m of filteredMachines) {
      const key: CanonicalMachineCategory | 'uncategorized' = m.category
        ? normalizeMachineCategory(m.category)
        : 'uncategorized';
      const list = map.get(key);
      if (list) list.push(m);
      else map.set(key, [m]);
    }
    return MACHINE_GROUP_ORDER.filter((k) => (map.get(k)?.length ?? 0) > 0).map((k) => ({
      key: k,
      label: getMachineOptgroupLabel(k),
      items: map.get(k)!,
    }));
  }, [filteredMachines]);

  const selectedMachinePreset = useMemo(() => {
    if (!selectedMachineChoice.startsWith('preset:')) return null;
    const id = selectedMachineChoice.slice('preset:'.length);
    return machines.find((m) => m.id === id) ?? null;
  }, [selectedMachineChoice, machines]);

  const presetNameSet = useMemo(
    () => new Set(machines.map((m) => m.name.trim().toLowerCase())),
    [machines]
  );
  const isManualOther = selectedMachineChoice === 'other';
  const resolvedMachineName = isManualOther
    ? manualMachineName.trim()
    : (selectedMachinePreset?.name ?? '');
  const isUnregisteredMachine =
    isManualOther &&
    manualMachineName.trim().length > 0 &&
    !presetNameSet.has(manualMachineName.trim().toLowerCase());

  const selectedHall = useMemo(
    () => halls.find((h) => h.id === selectedHallId) ?? null,
    [halls, selectedHallId]
  );

  const handleQuickCreateHall = async () => {
    if (!newHallName.trim()) {
      onNotify('店舗名を入力してください', 'error');
      return;
    }
    const loanMedals = parseMedalInputText(newHallRateDraft.loanText);
    const exchangeMedals =
      newHallRateDraft.type === 'equal'
        ? loanMedals
        : parseMedalInputText(newHallRateDraft.exchangeText);
    const created = await createHallPreset({
      name: newHallName,
      exchangeRateType: newHallRateDraft.type,
      loanMedals,
      exchangeMedals,
      replayMemo: newHallReplayMemo,
    });
    setSelectedHallId(created.id);
    setCreatingHall(false);
    setNewHallName('');
    setNewHallRateDraft(EMPTY_RATE_DRAFT);
    setNewHallReplayMemo('');
    onNotify(`「${created.name}」をプリセットに追加しました`);
  };

  const handleQuickCreateMachine = async () => {
    const trimmed = newMachineName.trim();
    if (!trimmed) {
      onNotify('機種名を入力してください', 'error');
      return;
    }
    const existing = machines.find((m) => m.name.trim().toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      setMachineGroupFilter('all');
      setSelectedMachineChoice(`preset:${existing.id}`);
      setCreatingMachine(false);
      onNotify(`「${existing.name}」は登録済みのため選択しました`);
      return;
    }
    const created = await createMachinePreset({
      name: trimmed,
      category: newMachineCategory || undefined,
      memo: newMachineMemo,
      counterDefs: [],
    });
    setMachineGroupFilter('all');
    setSelectedMachineChoice(`preset:${created.id}`);
    setCreatingMachine(false);
    setNewMachineName('');
    setNewMachineCategory('');
    setNewMachineMemo('');
    onNotify(`「${created.name}」を機種プリセットに追加しました`);
  };

  const handleStart = async () => {
    const trimmedMachine = resolvedMachineName.trim();
    if (!trimmedMachine) {
      onNotify(
        isManualOther ? '機種名を入力してください' : '機種を選択してください',
        'error'
      );
      return;
    }
    setSubmitting(true);
    try {
      if (saveUnregisteredMachine && isUnregisteredMachine) {
        await createMachinePreset({
          name: trimmedMachine,
          category: manualMachineCategory || undefined,
          memo: '',
          counterDefs: [],
        });
      }

      const hallSnapshot = selectedHall
        ? buildHallSnapshotFromPreset(selectedHall)
        : {
            name: '店舗未設定',
            exchangeRateType: 'none' as const,
            loanMedals: null,
            exchangeMedals: null,
            exchangeRateLabel: '',
            replayMemo: '',
          };

      const session = await startNewSession({
        hallId: selectedHall?.id ?? null,
        hallSnapshot,
        machineId: selectedMachinePreset?.id ?? null,
        machineName: trimmedMachine,
        machineCategory: selectedMachinePreset?.category ?? (manualMachineCategory || undefined),
        playStyle: 'solo',
        dateKey: targetDateKey,
      });
      setSelectedMachineChoice('');
      setManualMachineName('');
      onStarted(session);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="実戦を開始"
      subtitle="各台ごとに記録・ノリ打ちは解散時に日単位でまとめて精算できます"
      footer={
        <button
          type="button"
          disabled={submitting}
          onClick={handleStart}
          className="tactile-brass h-13 w-full rounded-[10px] bg-brass text-[16px] font-bold text-on-brass active:bg-brass-pressed"
        >
          {submitting ? '開始中…' : 'この内容で実戦を開始'}
        </button>
      }
    >
      <div className="space-y-5">
        {/* 店舗選択 */}
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="start-hall" className="text-[13px] font-medium text-pewter">
              店舗
            </label>
            <button
              type="button"
              onClick={() => setCreatingHall((v) => !v)}
              className="flex items-center gap-1 text-[12px] font-medium text-brass"
            >
              <Plus className="h-3.5 w-3.5" />
              {creatingHall ? '一覧から選ぶ' : '新規店舗を登録'}
            </button>
          </div>

          {!creatingHall ? (
            <>
              <select
                id="start-hall"
                value={selectedHallId}
                onChange={(e) => setSelectedHallId(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk focus:border-brass focus:outline-none"
              >
                <option value="none">店舗を指定しない</option>
                {halls.map((hall) => (
                  <option key={hall.id} value={hall.id}>
                    {hall.exchangeRateLabel
                      ? `${hall.name}（${hall.exchangeRateLabel}）`
                      : hall.name}
                  </option>
                ))}
              </select>

              {selectedHall && (selectedHall.exchangeRateLabel || selectedHall.replayMemo) && (
                <div className="mt-2 rounded-[6px] border border-hairline bg-obsidian px-3 py-2 text-[12px]">
                  {selectedHall.exchangeRateLabel && (
                    <div className="flex items-center gap-2">
                      <span className="text-pewter">交換率</span>
                      <span className="font-medium text-brass">
                        {selectedHall.exchangeRateLabel}
                      </span>
                    </div>
                  )}
                  {selectedHall.replayMemo && (
                    <p
                      className={
                        selectedHall.exchangeRateLabel ? 'mt-1 text-pewter' : 'text-pewter'
                      }
                    >
                      {selectedHall.replayMemo}
                    </p>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="mt-2 space-y-2.5 rounded-[8px] border border-hairline bg-obsidian p-3">
              <input
                type="text"
                value={newHallName}
                onChange={(e) => setNewHallName(e.target.value)}
                placeholder="店舗名（例：アイランド秋葉原店）"
                className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
              <ExchangeRateSelector
                compact
                value={newHallRateDraft}
                onChange={setNewHallRateDraft}
              />
              <input
                type="text"
                value={newHallReplayMemo}
                onChange={(e) => setNewHallReplayMemo(e.target.value)}
                placeholder="再プレイメモ（例：上限500枚/日）"
                className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
              <button
                type="button"
                onClick={handleQuickCreateHall}
                className="h-10 w-full rounded-[6px] border border-brass/50 bg-brass/15 text-[13px] font-semibold text-brass"
              >
                この店舗をプリセット保存して選択
              </button>
            </div>
          )}
        </div>

        {/* 機種選択（カテゴリー別グループ＋その他手動入力） */}
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="start-machine-select" className="text-[13px] font-medium text-pewter">
              機種
            </label>
            <button
              type="button"
              onClick={() => {
                setCreatingMachine((v) => {
                  const next = !v;
                  if (next && !newMachineName && manualMachineName.trim()) {
                    setNewMachineName(manualMachineName.trim());
                  }
                  return next;
                });
              }}
              className="flex items-center gap-1 text-[12px] font-medium text-brass"
            >
              <Plus className="h-3.5 w-3.5" />
              {creatingMachine ? '一覧から選ぶ' : '新規機種を登録'}
            </button>
          </div>

          {!creatingMachine ? (
            <>
              {machines.length > 0 && (
                <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-[8px] border border-hairline bg-obsidian p-1">
                  {CATALOG_GROUP_OPTIONS.map((opt) => {
                    const active = machineGroupFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setMachineGroupFilter(opt.id);
                          if (
                            selectedMachinePreset &&
                            opt.id !== 'all' &&
                            (!selectedMachinePreset.category ||
                              getCatalogCategoryGroup(selectedMachinePreset.category) !== opt.id)
                          ) {
                            setSelectedMachineChoice('');
                          }
                        }}
                        className={`h-7 rounded-[6px] text-[11.5px] font-semibold transition-colors ${
                          active ? 'bg-brass text-on-brass' : 'text-pewter active:text-chalk'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              )}

              <select
                id="start-machine-select"
                value={selectedMachineChoice}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedMachineChoice(val);
                  if (val !== 'other') {
                    setSaveUnregisteredMachine(false);
                  }
                }}
                className="mt-1.5 h-11 w-full rounded-[8px] border border-hairline bg-obsidian px-3 text-[15px] text-chalk focus:border-brass focus:outline-none"
              >
                <option value="">以下から機種を選択</option>
                {groupedMachines.map((group) => (
                  <optgroup key={group.key} label={group.label}>
                    {group.items.map((m) => (
                      <option key={m.id} value={`preset:${m.id}`}>
                        {m.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
                <option value="other">その他（手動で入力）</option>
              </select>

              {selectedMachinePreset && selectedMachinePreset.memo && (
                <div className="mt-2 rounded-[6px] border border-hairline bg-obsidian px-3 py-2 text-[12px] text-pewter">
                  {selectedMachinePreset.memo}
                </div>
              )}

              {isManualOther && (
                <div className="mt-2.5 space-y-2 rounded-[8px] border border-hairline bg-obsidian p-3">
                  <input
                    id="start-machine-manual"
                    type="text"
                    value={manualMachineName}
                    onChange={(e) => setManualMachineName(e.target.value)}
                    placeholder="機種名を入力（例：スマスロ リコリス・リコイル）"
                    className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
                  />

                  {isUnregisteredMachine && (
                    <div className="space-y-2">
                      <label className="flex items-center gap-2 rounded-[6px] border border-brass/30 bg-brass/10 px-3 py-2 text-[12px] text-chalk">
                        <input
                          type="checkbox"
                          checked={saveUnregisteredMachine}
                          onChange={(e) => setSaveUnregisteredMachine(e.target.checked)}
                          className="h-4 w-4 accent-[var(--color-brass)]"
                        />
                        <span>「{manualMachineName.trim()}」を機種プリセットにも保存する</span>
                      </label>

                      {saveUnregisteredMachine && (
                        <select
                          value={manualMachineCategory}
                          onChange={(e) =>
                            setManualMachineCategory(e.target.value as MachineCategory | '')
                          }
                          className="h-9 w-full rounded-[6px] border border-hairline bg-panel px-2.5 text-[12.5px] text-chalk focus:border-brass focus:outline-none"
                        >
                          <option value="">カテゴリー：未分類</option>
                          <optgroup label="スマスロ">
                            <option value="smart-at">スマスロ AT</option>
                            <option value="smart-bt">スマスロ BT</option>
                            <option value="smart-a-art">スマスロ A+ART・介入</option>
                          </optgroup>
                          <optgroup label="メダル機">
                            <option value="juggler">ジャグラー</option>
                            <option value="medal-normal">メダル Aタイプ・介入</option>
                            <option value="medal-at">メダルAT</option>
                          </optgroup>
                          <optgroup label="パチンコ">
                            <option value="pachinko-middle">ミドル・LT</option>
                            <option value="pachinko-light">ライトミドル</option>
                            <option value="pachinko-ama">甘デジ・遊パチ</option>
                          </optgroup>
                        </select>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="mt-2 space-y-2.5 rounded-[8px] border border-hairline bg-obsidian p-3">
              <input
                type="text"
                value={newMachineName}
                onChange={(e) => setNewMachineName(e.target.value)}
                placeholder="機種名（例：スマスロ リコリス・リコイル）"
                className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
              <select
                value={newMachineCategory}
                onChange={(e) => setNewMachineCategory(e.target.value as MachineCategory | '')}
                className="h-10 w-full rounded-[6px] border border-hairline bg-panel px-3 text-[13.5px] text-chalk focus:border-brass focus:outline-none"
              >
                <option value="">カテゴリー：未分類</option>
                <optgroup label="スマスロ">
                  <option value="smart-at">スマスロ AT</option>
                  <option value="smart-bt">スマスロ BT</option>
                  <option value="smart-a-art">スマスロ A+ART・介入</option>
                </optgroup>
                <optgroup label="メダル機">
                  <option value="juggler">ジャグラー</option>
                  <option value="medal-normal">メダル Aタイプ・介入</option>
                  <option value="medal-at">メダルAT</option>
                </optgroup>
                <optgroup label="パチンコ">
                  <option value="pachinko-middle">ミドル・LT</option>
                  <option value="pachinko-light">ライトミドル</option>
                  <option value="pachinko-ama">甘デジ・遊パチ</option>
                </optgroup>
              </select>
              <textarea
                rows={2}
                value={newMachineMemo}
                onChange={(e) => setNewMachineMemo(e.target.value)}
                placeholder="機種メモ（任意：天井G数・リセット恩恵・判別ポイントなど）"
                className="w-full rounded-[6px] border border-hairline bg-panel px-3 py-2 text-[13px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
              <p className="text-[11px] text-pewter">
                ※小役カウンター項目は実戦中の「設定判別」タブやプリセット画面からいつでも追加できます。
              </p>
              <button
                type="button"
                onClick={handleQuickCreateMachine}
                className="h-10 w-full rounded-[6px] border border-brass/50 bg-brass/15 text-[13px] font-semibold text-brass"
              >
                この機種をプリセット保存して選択
              </button>
            </div>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
