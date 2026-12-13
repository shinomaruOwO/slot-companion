import { db } from '../../db/database';
import type { DayGroupSettlement, SessionRecord } from '../../db/types';
import { groupSessionsByEffectiveDay, toDateKey } from '../session/calculations';
import {
  formatConfirmedSettingLabel,
  formatEstimatedSettingLabel,
} from '../session/settingTags';

function escapeCsvCell(value: string | number): string {
  if (typeof value === 'number') {
    return String(value);
  }
  let s = String(value ?? '');
  // Excel/スプレッドシートでの数式誤解釈（CSVインジェクション）を防止
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildSessionsCsvString(
  sessions: SessionRecord[],
  settlements: DayGroupSettlement[]
): string {
  const effectiveDays = groupSessionsByEffectiveDay(sessions, settlements);

  const header = [
    '日付',
    '店舗',
    '機種名',
    '投資(円)',
    '回収(円)',
    '台収支(円)',
    '日単位ノリ打ち精算差額(円)',
    '確定設定',
    '推定設定',
    'メモ',
  ];
  const rows = [header.join(',')];

  for (const day of effectiveDays) {
    const plays = [...day.playSessions].sort((a, b) => a.startedAt - b.startedAt);
    if (plays.length === 0 && day.daySettlement) {
      rows.push(
        [
          escapeCsvCell(day.dateKey),
          escapeCsvCell(''),
          escapeCsvCell('ノリ打ち精算のみ'),
          escapeCsvCell(0),
          escapeCsvCell(0),
          escapeCsvCell(0),
          escapeCsvCell(day.transferAmount),
          escapeCsvCell(''),
          escapeCsvCell(''),
          escapeCsvCell(day.daySettlement.memo),
        ].join(',')
      );
      continue;
    }

    plays.forEach((s, idx) => {
      const personalProfit = s.groupSettlement ? s.myRecovery - s.myInvestment : s.netProfit;
      const legacyTransfer =
        !day.daySettlement && s.groupSettlement ? s.netProfit - personalProfit : '';
      const transferCell: string | number =
        idx === 0 && day.daySettlement ? day.transferAmount : legacyTransfer;
      rows.push(
        [
          escapeCsvCell(s.dateKey),
          escapeCsvCell(s.hallSnapshot.name),
          escapeCsvCell(s.machineName),
          escapeCsvCell(s.myInvestment),
          escapeCsvCell(s.myRecovery),
          escapeCsvCell(personalProfit),
          escapeCsvCell(transferCell),
          escapeCsvCell(formatConfirmedSettingLabel(s.confirmedSetting)),
          escapeCsvCell(formatEstimatedSettingLabel(s.estimatedSetting)),
          escapeCsvCell(s.memo),
        ].join(',')
      );
    });
  }

  return `\uFEFF${rows.join('\r\n')}`;
}

export async function downloadSessionsCsv(): Promise<void> {
  const [sessions, settlements] = await Promise.all([
    db.sessions.toArray(),
    db.dayGroupSettlements.toArray(),
  ]);

  const csvContent = buildSessionsCsvString(sessions, settlements);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const stamp = toDateKey(new Date());
  const a = document.createElement('a');
  a.href = url;
  a.download = `slot-companion-sessions-${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
