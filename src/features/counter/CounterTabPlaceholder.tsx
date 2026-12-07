import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { SessionRecord } from '../../db/types';
import { updateActiveSessionMeta } from '../../db/repositories';
import { findCounterPluginForMachine } from './registry';

interface CounterTabPlaceholderProps {
  session: SessionRecord;
  onNotify: (text: string) => void;
}

export function CounterTabPlaceholder({ session, onNotify }: CounterTabPlaceholderProps) {
  const matchedPlugin = findCounterPluginForMachine(session.machineName);
  const [memo, setMemo] = useState(session.memo);
  const [saving, setSaving] = useState(false);

  if (matchedPlugin) {
    const PluginComponent = matchedPlugin.Component;
    return <PluginComponent session={session} />;
  }

  const handleSaveMemo = async () => {
    setSaving(true);
    try {
      await updateActiveSessionMeta(session.id, { memo });
      onNotify('実戦メモを保存しました');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col justify-between px-4 py-5">
      <div className="space-y-5">
        <div className="rounded-[8px] border border-hairline bg-panel p-4">
          <div className="flex items-center gap-2.5 text-chalk">
            <SlidersHorizontal className="h-4 w-4 text-brass" />
            <h3 className="text-[14px] font-semibold">設定判別・小役カウンター（拡張枠）</h3>
          </div>
          <p className="mt-2 text-[13px] leading-relaxed text-pewter">
            このタブは機種別の設定判別モジュール（例：モンキーターンVの小役・終了画面・シナリオ管理）を後から差し込める設計になっています。現在の実戦（
            <span className="text-chalk">{session.machineName}</span>
            ）に紐づく専用モジュールはまだ登録されていません。
          </p>
        </div>

        <div>
          <label
            htmlFor="active-session-memo"
            className="block text-[13px] font-medium text-pewter"
          >
            判別メモ・挙動メモ（即時保存）
          </label>
          <textarea
            id="active-session-memo"
            rows={6}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="例：弱チェ 1/82、AT終了画面デフォルト多め、天国移行2/4"
            className="mt-2 w-full rounded-[8px] border border-hairline bg-panel px-3 py-2.5 text-[14px] text-chalk placeholder:text-pewter/60 focus:border-brass focus:outline-none"
          />
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveMemo}
            className="mt-2.5 h-11 w-full rounded-[8px] border border-hairline bg-panel-raised text-[14px] font-medium text-chalk active:bg-panel"
          >
            {saving ? '保存中…' : 'メモを保存'}
          </button>
        </div>
      </div>
    </div>
  );
}
