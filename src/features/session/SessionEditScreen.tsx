import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { createId, db } from '../../db/database';
import {
  buildHallSnapshotFromPreset,
  normalizeCompareKey,
  resolveExchangeMedalsPerThousand,
  sortPresetsByOrder,
} from '../../db/normalize';
import {
  createHallPreset,
  saveSessionCounterPayload,
  updateCompletedSession,
} from '../../db/repositories';
import type {
  ConfirmedSettingTag,
  EstimatedSetting,
  GroupSettlement,
  HitLogEntry,
  MachineCategory,
  MachineCounterDef,
  PlayStyle,
  SessionCounterItem,
  SessionCounterPayload,
  SessionRecord,
} from '../../db/types';
import { AmountText } from '../../components/AmountText';
import { isTopOverlay, pushOverlay, removeOverlay } from '../../components/overlayStack';
import { SessionPhotoGallery } from '../../components/SessionPhotoGallery';
import { SettingTagSelector } from '../../components/SettingTagSelector';
import { SubPageHeader } from '../../components/SubPageHeader';
import { mergeCounterDefsWithPayload } from '../counter/counterHelpers';
import { MachinePickerSheet, type MachineSelectionResult } from './MachinePickerSheet';
import {
  SessionEditBasicSection,
  type ExchangeRateDraft,
} from './SessionEditBasicSection';
import { SessionEditCountersSection } from './SessionEditCountersSection';
import {
  SessionEditFinanceSection,
  type GroupEditMode,
  type MemberDraft,
} from './SessionEditFinanceSection';
import { SessionEditHitLogsSection } from './SessionEditHitLogsSection';
import {
  applyMachineCounterDefsForEdit,
  buildEditHallOptions,
  mergeMissingCounterDefsForEdit,
  resolveInitialHallSelectValue,
} from './sessionEditHelpers';
import {
  calcDetailedGroupSettlement,
  calcRoughTotalSettlement,
  parseMedalsPerThousandYen,
} from './calculations';
import { parseNonNegativeInt, parseOptionalNonNegativeInt } from './formParsers';

const EMPTY_RATE_DRAFT: ExchangeRateDraft = {
  type: 'none',
  loanText: '',
  exchangeText: '',
};

function serializeCounterState(items: readonly SessionCounterItem[]): string {
  return JSON.stringify(items.map((i) => [i.defId, i.label, i.kind, i.count, i.hits]));
}

function serializeHitLogs(logs: readonly HitLogEntry[]): string {
  return JSON.stringify(logs.map((h) => [h.id, h.games, h.hitType, h.trigger, h.medals, h.memo]));
}

function serializeMembers(list: readonly MemberDraft[]): string {
  return JSON.stringify(list.map((m) => [m.id, m.memberId ?? '', m.name, m.sign, m.amountText]));
}

interface SessionEditScreenProps {
  session: SessionRecord;
  savedCounterPayload: SessionCounterPayload | null;
  onBack: () => void;
  onSaved: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
}

export function SessionEditScreen({
  session,
  savedCounterPayload,
  onBack,
  onSaved,
  onNotify,
}: SessionEditScreenProps) {
  const rawHalls = useLiveQuery(() => db.halls.toArray(), []) ?? [];
  const rawMachines = useLiveQuery(() => db.machines.toArray(), []) ?? [];
  const presetMembers =
    useLiveQuery(() => db.members.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const allSettlements = useLiveQuery(() => db.dayGroupSettlements.toArray(), []) ?? [];
  const allSessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];

  const halls = useMemo(() => sortPresetsByOrder(rawHalls), [rawHalls]);
  const machines = useMemo(() => sortPresetsByOrder(rawMachines), [rawMachines]);

  const [dateKey, setDateKey] = useState(session.dateKey);
  const [hallId, setHallId] = useState<string>(() => resolveInitialHallSelectValue(session, []));
  const hallTouchedRef = useRef(false);
  const [creatingHall, setCreatingHall] = useState(false);
  const [newHallName, setNewHallName] = useState('');
  const [newHallRateDraft, setNewHallRateDraft] = useState<ExchangeRateDraft>(EMPTY_RATE_DRAFT);
  const [newHallReplayMemo, setNewHallReplayMemo] = useState('');

  const [machineId, setMachineId] = useState<string | null>(session.machineId ?? null);
  const [machineName, setMachineName] = useState(session.machineName);
  const [machineCategory, setMachineCategory] = useState<MachineCategory | undefined>(
    session.machineCategory
  );
  const [machinePickerOpen, setMachinePickerOpen] = useState(false);
  const [pendingMachineDefs, setPendingMachineDefs] = useState<MachineCounterDef[]>([]);

  const [playStyle, setPlayStyle] = useState<PlayStyle>(session.playStyle);
  const [investmentText, setInvestmentText] = useState(String(session.myInvestment));
  const [recoveryText, setRecoveryText] = useState(String(session.myRecovery));
  const [carryInMedalsText, setCarryInMedalsText] = useState(() =>
    session.carryInMedals && session.carryInMedals > 0 ? String(session.carryInMedals) : ''
  );
  const [recoveryMedalsText, setRecoveryMedalsText] = useState(() =>
    session.recoveryMedals !== null && session.recoveryMedals !== undefined
      ? String(session.recoveryMedals)
      : ''
  );
  const [carriedOutToNext, setCarriedOutToNext] = useState(Boolean(session.carriedOutToNext));
  const [confirmedSetting, setConfirmedSetting] = useState<ConfirmedSettingTag | null>(
    session.confirmedSetting ?? null
  );
  const [estimatedSetting, setEstimatedSetting] = useState<EstimatedSetting | null>(
    session.estimatedSetting ?? null
  );
  const [memo, setMemo] = useState(session.memo);

  const [editTotalGamesText, setEditTotalGamesText] = useState(() =>
    savedCounterPayload?.totalGames !== null && savedCounterPayload?.totalGames !== undefined
      ? String(savedCounterPayload.totalGames)
      : ''
  );
  const [editCounterItems, setEditCounterItems] = useState<SessionCounterItem[]>(() =>
    (savedCounterPayload?.items ?? []).map((i) => ({ ...i }))
  );
  const counterInitDoneRef = useRef(false);
  const counterTouchedRef = useRef(false);

  const [editHitLogs, setEditHitLogs] = useState<HitLogEntry[]>(() =>
    (savedCounterPayload?.hitLogs ?? []).map((h) => ({ ...h }))
  );

  const [groupMode, setGroupMode] = useState<GroupEditMode>(() => {
    if (session.groupSettlement?.mode === 'detailed') return 'detailed';
    if (session.groupSettlement?.mode === 'rough_total') return 'rough_total';
    if (session.groupSettlement?.mode === 'rough_mine') return 'rough_mine';
    return 'detailed';
  });
  const [members, setMembers] = useState<MemberDraft[]>(() => {
    if (session.groupSettlement?.mode === 'detailed') {
      return session.groupSettlement.members.map((m) => ({
        id: m.id,
        memberId: m.memberId,
        name: m.name,
        sign: m.netProfit >= 0 ? 1 : -1,
        amountText: String(Math.abs(m.netProfit)),
      }));
    }
    return [{ id: createId(), name: '友達A', sign: 1, amountText: '' }];
  });
  const [roughTotalSign, setRoughTotalSign] = useState<1 | -1>(() =>
    session.groupSettlement?.mode === 'rough_total' && session.groupSettlement.groupTotalProfit < 0
      ? -1
      : 1
  );
  const [roughTotalText, setRoughTotalText] = useState(() =>
    session.groupSettlement?.mode === 'rough_total'
      ? String(Math.abs(session.groupSettlement.groupTotalProfit))
      : ''
  );
  const [roughHeadcountText, setRoughHeadcountText] = useState(() =>
    session.groupSettlement?.mode === 'rough_total'
      ? String(session.groupSettlement.headcount)
      : '2'
  );
  const [roughMineSign, setRoughMineSign] = useState<1 | -1>(() => {
    if (session.groupSettlement?.mode === 'rough_mine') {
      return session.groupSettlement.myFinalProfit >= 0 ? 1 : -1;
    }
    return session.netProfit >= 0 ? 1 : -1;
  });
  const [roughMineText, setRoughMineText] = useState(() => {
    if (session.groupSettlement?.mode === 'rough_mine') {
      return String(Math.abs(session.groupSettlement.myFinalProfit));
    }
    return String(Math.abs(session.netProfit));
  });

  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [saving, setSaving] = useState(false);

  // 店舗リスト読込後、未編集なら重複しない実IDまたは 'none' へ自動解決
  useEffect(() => {
    if (hallTouchedRef.current || halls.length === 0) return;
    setHallId(resolveInitialHallSelectValue(session, halls));
  }, [halls, session]);

  // 機種プリセット読込後、未編集のカウンター定義があれば1回だけ補完
  useEffect(() => {
    if (counterInitDoneRef.current || counterTouchedRef.current || machines.length === 0) return;
    counterInitDoneRef.current = true;
    const preset =
      (session.machineId ? machines.find((m) => m.id === session.machineId) : undefined) ??
      machines.find((m) => normalizeCompareKey(m.name) === normalizeCompareKey(session.machineName));
    if (preset?.counterDefs?.length) {
      const merged = mergeCounterDefsWithPayload(preset.counterDefs, savedCounterPayload);
      setEditCounterItems(merged.items.map((i) => ({ ...i })));
    }
  }, [machines, session.machineId, session.machineName, savedCounterPayload]);

  const initialHallId = useMemo(
    () => resolveInitialHallSelectValue(session, halls),
    [session, halls]
  );

  const initialMembersKey = useMemo(() => {
    if (session.groupSettlement?.mode === 'detailed') {
      return JSON.stringify(
        session.groupSettlement.members.map((m) => [
          m.id,
          m.memberId ?? '',
          m.name,
          m.netProfit >= 0 ? 1 : -1,
          String(Math.abs(m.netProfit)),
        ])
      );
    }
    return '';
  }, [session.groupSettlement]);

  const initialCounterItemsKey = useMemo(() => {
    const preset =
      (session.machineId ? machines.find((m) => m.id === session.machineId) : undefined) ??
      machines.find((m) => normalizeCompareKey(m.name) === normalizeCompareKey(session.machineName));
    if (preset?.counterDefs?.length) {
      const merged = mergeCounterDefsWithPayload(preset.counterDefs, savedCounterPayload);
      return serializeCounterState(merged.items);
    }
    return serializeCounterState(savedCounterPayload?.items ?? []);
  }, [machines, session.machineId, session.machineName, savedCounterPayload]);

  const isDirty = useMemo(() => {
    if (dateKey !== session.dateKey) return true;
    if (hallTouchedRef.current && hallId !== initialHallId) return true;
    if (machineName.trim() !== session.machineName.trim()) return true;
    if ((machineId ?? null) !== (session.machineId ?? null)) return true;
    if (playStyle !== session.playStyle) return true;
    if (parseNonNegativeInt(investmentText) !== session.myInvestment) return true;
    if (parseNonNegativeInt(recoveryText) !== session.myRecovery) return true;
    if (
      (parseOptionalNonNegativeInt(carryInMedalsText) || null) !==
      (session.carryInMedals && session.carryInMedals > 0 ? session.carryInMedals : null)
    ) {
      return true;
    }
    if (
      parseOptionalNonNegativeInt(recoveryMedalsText) !== (session.recoveryMedals ?? null)
    ) {
      return true;
    }
    if (carriedOutToNext !== Boolean(session.carriedOutToNext)) return true;
    if ((confirmedSetting ?? null) !== (session.confirmedSetting ?? null)) return true;
    if ((estimatedSetting ?? null) !== (session.estimatedSetting ?? null)) return true;
    if (memo !== session.memo) return true;

    const initTotalGames =
      savedCounterPayload?.totalGames !== null && savedCounterPayload?.totalGames !== undefined
        ? String(savedCounterPayload.totalGames)
        : '';
    if (editTotalGamesText !== initTotalGames) return true;
    if (serializeHitLogs(editHitLogs) !== serializeHitLogs(savedCounterPayload?.hitLogs ?? [])) {
      return true;
    }
    if (counterTouchedRef.current && serializeCounterState(editCounterItems) !== initialCounterItemsKey) {
      return true;
    }

    if (playStyle === 'group') {
      const initGroupMode = session.groupSettlement?.mode ?? 'detailed';
      if (groupMode !== initGroupMode) return true;
      if (groupMode === 'detailed' && serializeMembers(members) !== initialMembersKey) {
        return true;
      }
      if (groupMode === 'rough_total') {
        const initTotal =
          session.groupSettlement?.mode === 'rough_total'
            ? session.groupSettlement.groupTotalProfit
            : 0;
        const initCount =
          session.groupSettlement?.mode === 'rough_total'
            ? String(session.groupSettlement.headcount)
            : '2';
        if (roughTotalSign * parseNonNegativeInt(roughTotalText) !== initTotal) return true;
        if (roughHeadcountText !== initCount) return true;
      }
      if (groupMode === 'rough_mine') {
        const initMine =
          session.groupSettlement?.mode === 'rough_mine'
            ? session.groupSettlement.myFinalProfit
            : session.netProfit;
        if (roughMineSign * parseNonNegativeInt(roughMineText) !== initMine) return true;
      }
    }

    return false;
  }, [
    dateKey,
    session,
    hallId,
    initialHallId,
    machineName,
    machineId,
    playStyle,
    investmentText,
    recoveryText,
    carryInMedalsText,
    recoveryMedalsText,
    carriedOutToNext,
    confirmedSetting,
    estimatedSetting,
    memo,
    editTotalGamesText,
    savedCounterPayload,
    editHitLogs,
    editCounterItems,
    initialCounterItemsKey,
    groupMode,
    members,
    initialMembersKey,
    roughTotalSign,
    roughTotalText,
    roughHeadcountText,
    roughMineSign,
    roughMineText,
  ]);

  const requestBackRef = useRef<() => void>(() => {});
  requestBackRef.current = () => {
    if (isDirty) {
      setConfirmDiscard(true);
    } else {
      onBack();
    }
  };

  const overlayTokenRef = useRef<symbol>(Symbol('session-edit-screen'));
  useEffect(() => {
    const token = overlayTokenRef.current;
    pushOverlay(token);
    const handleKey = (e: KeyboardEvent) => {
      if (!isTopOverlay(token)) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        requestBackRef.current();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      removeOverlay(token);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  const hallOptions = useMemo(() => buildEditHallOptions(session, halls), [session, halls]);
  const selectedHall = useMemo(
    () => (hallId !== 'none' && hallId !== 'keep' ? halls.find((h) => h.id === hallId) ?? null : null),
    [halls, hallId]
  );

  const defaultRatePer1000 = useMemo(() => {
    if (selectedHall) {
      return (
        resolveExchangeMedalsPerThousand(selectedHall) ??
        parseMedalsPerThousandYen(selectedHall.exchangeRateLabel) ??
        50
      );
    }
    if (hallId === 'keep') {
      return (
        resolveExchangeMedalsPerThousand(session.hallSnapshot) ??
        parseMedalsPerThousandYen(session.hallSnapshot.exchangeRateLabel) ??
        50
      );
    }
    return 50;
  }, [selectedHall, hallId, session.hallSnapshot]);

  const currentSubtitleHall = useMemo(() => {
    if (hallId === 'none') return '店舗未設定';
    if (hallId === 'keep') return session.hallSnapshot.name || '店舗未設定';
    return selectedHall?.name ?? (session.hallSnapshot.name || '店舗未設定');
  }, [hallId, selectedHall, session.hallSnapshot.name]);

  const pendingMissingDefsCount = useMemo(() => {
    if (pendingMachineDefs.length === 0) return 0;
    const existingIds = new Set(editCounterItems.map((i) => i.defId));
    const existingLabels = new Set(
      editCounterItems.map((i) => normalizeCompareKey(i.label)).filter(Boolean)
    );
    return pendingMachineDefs.filter((def) => {
      const labelKey = normalizeCompareKey(def.label);
      return !existingIds.has(def.id) && !(labelKey && existingLabels.has(labelKey));
    }).length;
  }, [pendingMachineDefs, editCounterItems]);

  const myInvestment = parseNonNegativeInt(investmentText);
  const myRecovery = parseNonNegativeInt(recoveryText);

  const detailedCalc = useMemo(() => {
    const presetByName = new Map(
      presetMembers.map((pm) => [pm.name.trim().toLowerCase(), pm.id])
    );
    const parsedMembers = members.map((m) => {
      const cleanName = m.name.trim() || 'メンバー';
      const resolvedMemberId = m.memberId ?? presetByName.get(cleanName.toLowerCase());
      return {
        id: m.id,
        ...(resolvedMemberId ? { memberId: resolvedMemberId } : {}),
        name: cleanName,
        netProfit: m.sign * parseNonNegativeInt(m.amountText),
      };
    });
    return {
      parsedMembers,
      ...calcDetailedGroupSettlement(myInvestment, myRecovery, parsedMembers),
    };
  }, [myInvestment, myRecovery, members, presetMembers]);

  const roughTotalCalc = useMemo(() => {
    const total = roughTotalSign * parseNonNegativeInt(roughTotalText);
    const count = Math.max(2, parseNonNegativeInt(roughHeadcountText) || 2);
    return calcRoughTotalSettlement(total, count);
  }, [roughTotalSign, roughTotalText, roughHeadcountText]);

  const roughMineProfit = roughMineSign * parseNonNegativeInt(roughMineText);

  const editPreviewProfit = useMemo(() => {
    if (playStyle === 'solo') return myRecovery - myInvestment;
    if (groupMode === 'detailed') return detailedCalc.perPersonProfit;
    if (groupMode === 'rough_total') return roughTotalCalc.perPersonProfit;
    return roughMineProfit;
  }, [
    playStyle,
    myRecovery,
    myInvestment,
    groupMode,
    detailedCalc,
    roughTotalCalc,
    roughMineProfit,
  ]);

  const isEditGroupAdjustment = playStyle === 'group' && machineName.trim() === 'ノリ打ち精算';

  const handleQuickCreateHall = async () => {
    if (!newHallName.trim()) {
      onNotify('店舗名を入力してください', 'error');
      return;
    }
    const parseMedal = (raw: string): number | null => {
      const n = Number.parseFloat(raw.trim());
      return Number.isFinite(n) && n > 0 ? n : null;
    };
    const loanMedals = parseMedal(newHallRateDraft.loanText);
    const exchangeMedals =
      newHallRateDraft.type === 'equal' ? loanMedals : parseMedal(newHallRateDraft.exchangeText);
    const created = await createHallPreset({
      name: newHallName,
      exchangeRateType: newHallRateDraft.type,
      loanMedals,
      exchangeMedals,
      replayMemo: newHallReplayMemo,
    });
    hallTouchedRef.current = true;
    setHallId(created.id);
    setCreatingHall(false);
    setNewHallName('');
    setNewHallRateDraft(EMPTY_RATE_DRAFT);
    setNewHallReplayMemo('');
    onNotify(`「${created.name}」をマイリストに追加しました`);
  };

  const handleSelectMachine = (result: MachineSelectionResult) => {
    setMachineId(result.machineId);
    setMachineName(result.machineName);
    setMachineCategory(result.machineCategory);

    const nextDefs = result.counterDefs ?? [];
    if (nextDefs.length > 0) {
      const applied = applyMachineCounterDefsForEdit(editCounterItems, nextDefs);
      if (applied.replaced) {
        counterTouchedRef.current = true;
        setEditCounterItems(applied.items);
        setPendingMachineDefs([]);
        onNotify(`機種を「${result.machineName}」に変更し、判別項目を更新しました`);
        return;
      }
      setPendingMachineDefs(nextDefs);
      onNotify(`機種を「${result.machineName}」に変更しました（既存カウントは保持）`);
      return;
    }

    setPendingMachineDefs([]);
    onNotify(`機種を「${result.machineName}」に変更しました`);
  };

  const handleMergePendingDefs = () => {
    if (pendingMachineDefs.length === 0) return;
    counterTouchedRef.current = true;
    setEditCounterItems((prev) => mergeMissingCounterDefsForEdit(prev, pendingMachineDefs));
    setPendingMachineDefs([]);
    onNotify('変更後の機種の判別項目を追加しました');
  };

  const handleSaveEdit = async () => {
    if (saving) return;
    if (!machineName.trim()) {
      onNotify('機種を選択してください', 'error');
      return;
    }
    setSaving(true);
    try {
      let nextHallId = session.hallId;
      let nextSnapshot = session.hallSnapshot;
      if (isEditGroupAdjustment) {
        nextHallId = null;
        nextSnapshot = { name: '', exchangeRateLabel: '', replayMemo: '' };
      } else if (hallId === 'none') {
        nextHallId = null;
        nextSnapshot = { name: '店舗未設定', exchangeRateLabel: '', replayMemo: '' };
      } else if (hallId !== 'keep') {
        const found = halls.find((h) => h.id === hallId);
        if (found) {
          nextHallId = found.id;
          nextSnapshot = buildHallSnapshotFromPreset(found);
        }
      }

      let groupSettlement: GroupSettlement | null = null;
      let finalNetProfit = myRecovery - myInvestment;
      let finalRecovery = myRecovery;

      if (playStyle === 'group') {
        if (groupMode === 'detailed') {
          groupSettlement = {
            mode: 'detailed',
            members: detailedCalc.parsedMembers,
            groupTotalProfit: detailedCalc.groupTotalProfit,
            perPersonProfit: detailedCalc.perPersonProfit,
            myTransferAmount: detailedCalc.myTransferAmount,
          };
          finalNetProfit = detailedCalc.perPersonProfit;
        } else if (groupMode === 'rough_total') {
          groupSettlement = {
            mode: 'rough_total',
            groupTotalProfit: roughTotalCalc.groupTotalProfit,
            headcount: roughTotalCalc.headcount,
            perPersonProfit: roughTotalCalc.perPersonProfit,
          };
          finalNetProfit = roughTotalCalc.perPersonProfit;
          finalRecovery = Math.max(0, myInvestment + finalNetProfit);
        } else {
          groupSettlement = {
            mode: 'rough_mine',
            myFinalProfit: roughMineProfit,
          };
          finalNetProfit = roughMineProfit;
          finalRecovery = Math.max(0, myInvestment + finalNetProfit);
        }
      }

      await updateCompletedSession(session.id, {
        dateKey: dateKey || session.dateKey,
        hallId: nextHallId,
        hallSnapshot: nextSnapshot,
        machineId,
        machineName,
        machineCategory,
        playStyle,
        myInvestment,
        myRecovery: finalRecovery,
        carryInMedals: parseOptionalNonNegativeInt(carryInMedalsText),
        recoveryMedals: parseOptionalNonNegativeInt(recoveryMedalsText),
        carriedOutToNext,
        groupSettlement,
        netProfit: finalNetProfit,
        confirmedSetting,
        estimatedSetting,
        memo,
      });

      const parsedGames =
        editTotalGamesText.trim() === '' ? null : parseNonNegativeInt(editTotalGamesText);
      const cleanedHitLogs = editHitLogs
        .map((h) => ({
          ...h,
          hitType: h.hitType.trim(),
          trigger: h.trigger.trim(),
          memo: h.memo.trim(),
        }))
        .filter((h) => h.games !== null || h.hitType || h.trigger || h.memo);
      const hasAnyCounterInput =
        parsedGames !== null ||
        editCounterItems.length > 0 ||
        cleanedHitLogs.length > 0 ||
        Boolean(savedCounterPayload);
      if (hasAnyCounterInput) {
        const prevStart = savedCounterPayload?.startGames ?? null;
        const nextCurrent =
          parsedGames !== null
            ? prevStart !== null
              ? prevStart + parsedGames
              : savedCounterPayload?.totalGames === parsedGames
                ? (savedCounterPayload?.currentGames ?? null)
                : parsedGames
            : null;
        await saveSessionCounterPayload(session.id, {
          totalGames: parsedGames,
          startGames: parsedGames !== null ? prevStart : null,
          currentGames: nextCurrent,
          items: editCounterItems.map((i) => ({
            ...i,
            count: Math.max(0, i.count),
            hits: i.kind === 'rate' ? Math.min(Math.max(0, i.hits), Math.max(0, i.count)) : 0,
          })),
          hitLogs: cleanedHitLogs,
        });
      }

      onNotify('実戦記録を更新しました');
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="実戦記録を編集"
      className="fixed inset-0 z-50 flex flex-col bg-obsidian text-chalk"
    >
      <div aria-hidden="true" className="safe-top shrink-0 bg-panel lg:hidden" />

      <SubPageHeader
        title="実戦記録を編集"
        subtitle={
          isEditGroupAdjustment
            ? `${dateKey || session.dateKey} / ノリ打ち精算`
            : `${dateKey || session.dateKey} / ${currentSubtitleHall}${
                machineName.trim() ? ` / ${machineName.trim()}` : ''
              }`
        }
        onBack={() => requestBackRef.current()}
        maxWidthClass="max-w-[760px]"
        rightSlot={
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveEdit()}
            className="h-10 rounded-[10px] bg-brass px-4 text-[13px] font-bold text-on-brass active:bg-brass-pressed disabled:opacity-50"
          >
            {saving ? '保存中…' : '保存'}
          </button>
        }
      />

      {confirmDiscard && (
        <div className="shrink-0 border-b border-crimson/40 bg-crimson/12 px-4 py-2.5 lg:px-6">
          <div className="mx-auto flex w-full max-w-[760px] flex-wrap items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-chalk">
              未保存の変更があります
            </span>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="h-9 rounded-[8px] border border-hairline bg-panel px-3 text-[12px] font-semibold text-chalk active:bg-panel-raised"
              >
                このまま編集
              </button>
              <button
                type="button"
                onClick={onBack}
                className="h-9 rounded-[8px] bg-crimson px-3 text-[12px] font-bold text-on-brass"
              >
                破棄して戻る
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-4 lg:px-6">
        <div className="mx-auto w-full max-w-[760px] space-y-4 pb-6">
          <SessionEditBasicSection
            dateKey={dateKey}
            onChangeDateKey={setDateKey}
            isEditGroupAdjustment={isEditGroupAdjustment}
            playStyle={playStyle}
            hallId={hallId}
            onChangeHallId={(val) => {
              hallTouchedRef.current = true;
              setHallId(val);
            }}
            hallOptions={hallOptions}
            creatingHall={creatingHall}
            onToggleCreatingHall={() => setCreatingHall((v) => !v)}
            newHallName={newHallName}
            onChangeNewHallName={setNewHallName}
            newHallRateDraft={newHallRateDraft}
            onChangeNewHallRateDraft={setNewHallRateDraft}
            newHallReplayMemo={newHallReplayMemo}
            onChangeNewHallReplayMemo={setNewHallReplayMemo}
            onQuickCreateHall={() => void handleQuickCreateHall()}
            selectedHall={selectedHall}
            machineId={machineId}
            machineName={machineName}
            machineCategory={machineCategory}
            machines={machines}
            onOpenMachinePicker={() => setMachinePickerOpen(true)}
          />

          <SessionEditFinanceSection
            playStyle={playStyle}
            onChangePlayStyle={setPlayStyle}
            groupMode={groupMode}
            onChangeGroupMode={setGroupMode}
            investmentText={investmentText}
            onChangeInvestmentText={setInvestmentText}
            recoveryText={recoveryText}
            onChangeRecoveryText={setRecoveryText}
            carryInMedalsText={carryInMedalsText}
            onChangeCarryInMedalsText={setCarryInMedalsText}
            recoveryMedalsText={recoveryMedalsText}
            onChangeRecoveryMedalsText={setRecoveryMedalsText}
            carriedOutToNext={carriedOutToNext}
            onChangeCarriedOutToNext={setCarriedOutToNext}
            defaultRatePer1000={defaultRatePer1000}
            members={members}
            onChangeMembers={setMembers}
            presetMembers={presetMembers}
            allSettlements={allSettlements}
            allSessions={allSessions}
            roughTotalSign={roughTotalSign}
            onToggleRoughTotalSign={() => setRoughTotalSign((s) => (s === 1 ? -1 : 1))}
            roughTotalText={roughTotalText}
            onChangeRoughTotalText={setRoughTotalText}
            roughHeadcountText={roughHeadcountText}
            onChangeRoughHeadcountText={setRoughHeadcountText}
            roughMineSign={roughMineSign}
            onToggleRoughMineSign={() => setRoughMineSign((s) => (s === 1 ? -1 : 1))}
            roughMineText={roughMineText}
            onChangeRoughMineText={setRoughMineText}
            onNotify={onNotify}
          />

          <SessionEditHitLogsSection
            hitLogs={editHitLogs}
            machineName={machineName}
            machineCategory={machineCategory}
            onChange={setEditHitLogs}
          />

          <SessionEditCountersSection
            items={editCounterItems}
            totalGamesText={editTotalGamesText}
            onChangeTotalGamesText={setEditTotalGamesText}
            onChangeItems={(updater) => {
              counterTouchedRef.current = true;
              setEditCounterItems(updater);
            }}
            pendingMachineDefsCount={pendingMissingDefsCount}
            onMergeMachineDefs={handleMergePendingDefs}
          />

          <section className="rounded-[10px] border border-hairline bg-panel p-4">
            <SettingTagSelector
              compact
              confirmedSetting={confirmedSetting}
              estimatedSetting={estimatedSetting}
              onChange={(next) => {
                setConfirmedSetting(next.confirmedSetting);
                setEstimatedSetting(next.estimatedSetting);
              }}
            />
          </section>

          <section className="rounded-[10px] border border-hairline bg-panel p-4">
            <label htmlFor="edit-memo" className="block text-[12px] font-medium text-pewter">
              メモ
            </label>
            <textarea
              id="edit-memo"
              rows={3}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="設定示唆やヤメ時のメモなど"
              className="mt-1 w-full rounded-[8px] border border-hairline bg-obsidian px-3 py-2 text-[14px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
            />
          </section>

          <SessionPhotoGallery sessionId={session.id} compact onNotify={onNotify} />
        </div>
      </div>

      {/* 下部固定フッター */}
      <div className="safe-bottom shrink-0 border-t border-hairline bg-panel px-4 py-3 lg:px-6">
        <div className="mx-auto w-full max-w-[760px] space-y-2">
          <div className="flex items-baseline justify-between px-1">
            <span className="text-[12px] text-pewter">更新後の収支</span>
            <AmountText amount={editPreviewProfit} className="text-[24px] font-bold" />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => requestBackRef.current()}
              className="h-12 flex-1 rounded-[8px] border border-hairline bg-obsidian text-[14px] font-medium text-chalk active:bg-panel-raised"
            >
              戻る
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveEdit()}
              className="h-12 flex-[2] rounded-[8px] bg-brass text-[15px] font-bold text-on-brass active:bg-brass-pressed disabled:opacity-50"
            >
              {saving ? '保存中…' : '変更を保存'}
            </button>
          </div>
        </div>
      </div>

      <MachinePickerSheet
        open={machinePickerOpen}
        title="機種を選択・変更"
        currentMachineId={machineId}
        currentMachineName={machineName}
        allowCustomName
        confirmLabelPrefix="に変更"
        onClose={() => setMachinePickerOpen(false)}
        onSelect={handleSelectMachine}
        onNotify={onNotify}
      />
    </div>
  );
}
