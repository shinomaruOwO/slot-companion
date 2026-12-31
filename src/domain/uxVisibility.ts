/**
 * 段階的開示（Progressive Disclosure）・条件付き表示（Contextual UI）の純粋判定ロジック
 *
 * 初見ユーザーの認知負荷を下げつつ、機能を利用する文脈（ノリ打ち・貯メダル・パチンコ等）が
 * 発生した瞬間だけ自動で UI を展開するための判定を集約する。
 */

export function shouldShowAppAnnouncementBanner(sessionCount: number): boolean {
  return sessionCount > 0;
}

export function shouldShowGroupSettlementButton(params: {
  hasDaySettlement: boolean;
  hasDayGroupSession: boolean;
  hasAnyGroupSession: boolean;
  memberCount: number;
}): boolean {
  return (
    params.hasDaySettlement ||
    params.hasDayGroupSession ||
    params.hasAnyGroupSession ||
    params.memberCount > 0
  );
}

export function shouldShowFinishGroupSettleCta(isGroupDay: boolean): boolean {
  return isGroupDay;
}

export function shouldShowStoredMedalKeypadToggle(params: {
  source: 'cash' | 'stored' | 'carry';
  hallStoredMedals: number | null;
  sessionStoredInvestment: number;
  carryInMedals?: number | null;
}): boolean {
  return (
    params.source === 'stored' ||
    params.source === 'carry' ||
    (params.hallStoredMedals ?? 0) > 0 ||
    params.sessionStoredInvestment > 0 ||
    (params.carryInMedals ?? 0) > 0
  );
}

export function shouldAutoOpenFinishStoredSection(params: {
  storedMedalInvestment: number;
  parsedMedals: number | null;
  carryInMedals: number | null;
  hallStoredMedals: number | null;
}): boolean {
  return (
    params.storedMedalInvestment > 0 ||
    (params.parsedMedals ?? 0) > 0 ||
    (params.carryInMedals ?? 0) > 0 ||
    (params.hallStoredMedals ?? 0) > 0
  );
}

export function shouldAutoOpenFinishDetailsSection(params: {
  hasExistingDetail: boolean;
  rememberedUsed: boolean;
}): boolean {
  return params.hasExistingDetail || params.rememberedUsed;
}

export function shouldShowAnalyticsMediaFilter(
  hasPachinkoSessions: boolean,
  currentFilter: 'all' | 'slot' | 'pachinko'
): boolean {
  return hasPachinkoSessions || currentFilter !== 'all';
}

export function shouldShowAnalyticsGroupControls(params: {
  hasGroupData: boolean;
  memberCount: number;
  profitBasis: 'settled' | 'personal';
  styleFilter: 'all' | 'solo' | 'group';
}): boolean {
  return (
    params.hasGroupData ||
    params.memberCount > 0 ||
    params.profitBasis !== 'settled' ||
    params.styleFilter !== 'all'
  );
}
