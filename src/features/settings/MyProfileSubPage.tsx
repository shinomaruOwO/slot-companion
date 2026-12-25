import { useState } from 'react';
import { ChevronDown, ChevronUp, MapPin, User } from 'lucide-react';
import { SubPageHeader } from '../../components/SubPageHeader';
import {
  DEFAULT_ACTIVITY_AREAS,
  formatActivityAreasSummary,
  getActivityAreas,
  getMyNickname,
  setActivityAreas,
  setMyNickname,
} from '../../db/uiPrefs';
import { PREFECTURE_ORDER } from '../../db/visitSchedule';

interface MyProfileSubPageProps {
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'error') => void;
  onProfileUpdated?: () => void;
}

const OTHER_PREFECTURES = PREFECTURE_ORDER.filter(
  (p) => !(DEFAULT_ACTIVITY_AREAS as readonly string[]).includes(p)
);

export function MyProfileSubPage({
  onBack,
  onNotify,
  onProfileUpdated,
}: MyProfileSubPageProps) {
  const [areas, setAreas] = useState<string[]>(() => getActivityAreas());
  const [nickname, setNickname] = useState<string>(() => getMyNickname());
  const [showOtherPrefectures, setShowOtherPrefectures] = useState(() =>
    getActivityAreas().some((p) => !(DEFAULT_ACTIVITY_AREAS as readonly string[]).includes(p))
  );

  const toggleArea = (pref: string) => {
    const exists = areas.includes(pref);
    const next = exists ? areas.filter((p) => p !== pref) : [...areas, pref];
    setAreas(next);
    setActivityAreas(next);
    onProfileUpdated?.();
  };

  const handleResetKanto = () => {
    const next = [...DEFAULT_ACTIVITY_AREAS];
    setAreas(next);
    setActivityAreas(next);
    onProfileUpdated?.();
    onNotify('活動エリアを東京・神奈川・埼玉に設定しました');
  };

  const handleClearAreas = () => {
    setAreas([]);
    setActivityAreas([]);
    onProfileUpdated?.();
    onNotify('活動エリアの絞り込みを解除しました（全国対象）');
  };

  const handleSaveNickname = () => {
    const trimmed = nickname.trim().slice(0, 24);
    setNickname(trimmed);
    setMyNickname(trimmed);
    onProfileUpdated?.();
    onNotify(trimmed ? `ニックネームを「${trimmed}」に設定しました` : 'ニックネームを未設定にしました');
  };

  return (
    <div className="fixed inset-0 z-[45] flex flex-col bg-obsidian">
      <div aria-hidden="true" className="safe-top shrink-0 bg-obsidian lg:hidden" />
      <SubPageHeader
        title="マイ設定"
        subtitle="活動エリア・ニックネーム"
        onBack={onBack}
      />

      <div className="flex-1 overflow-y-auto px-4 py-4 pb-28 lg:mx-auto lg:w-full lg:max-w-[860px] lg:px-6 lg:py-5">
        <div className="space-y-5">
          {/* 活動エリア */}
          <section className="rounded-[18px] bg-panel p-4 shadow-[var(--ios-card-shadow)]">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-brass/12 text-brass">
                  <MapPin className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-[14px] font-bold text-chalk">活動エリア（複数選択可）</h2>
                  <p className="text-[11px] text-pewter">
                    現在：{formatActivityAreasSummary(areas)}
                  </p>
                </div>
              </div>
            </div>

            <p className="mt-2.5 text-[12px] leading-relaxed text-pewter">
              ここで選んだ都道府県の取材・周年・オープン情報や来店スケジュール、店舗一覧が優先して表示されます。
            </p>

            {/* 関東主要3都県 */}
            <div className="mt-3 grid grid-cols-3 gap-2">
              {DEFAULT_ACTIVITY_AREAS.map((pref) => {
                const selected = areas.includes(pref);
                return (
                  <button
                    key={pref}
                    type="button"
                    onClick={() => toggleArea(pref)}
                    className={`h-10 rounded-[8px] border text-[13px] font-semibold transition-colors ${
                      selected
                        ? 'border-brass bg-brass text-on-brass'
                        : 'border-control-border bg-obsidian text-pewter active:text-chalk'
                    }`}
                  >
                    {pref}
                  </button>
                );
              })}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleResetKanto}
                className="h-9 rounded-[8px] border border-hairline bg-obsidian px-3 text-[12px] font-semibold text-chalk active:bg-panel-raised"
              >
                東京・神奈川・埼玉に戻す
              </button>
              <button
                type="button"
                onClick={handleClearAreas}
                className="h-9 rounded-[8px] border border-hairline bg-obsidian px-3 text-[12px] font-semibold text-pewter active:text-chalk"
              >
                すべて解除（全国）
              </button>
            </div>

            <div className="mt-3 border-t border-hairline pt-3">
              <button
                type="button"
                onClick={() => setShowOtherPrefectures((v) => !v)}
                className="flex h-9 w-full items-center justify-between rounded-[8px] px-1 text-[12.5px] font-semibold text-pewter active:text-chalk"
              >
                <span>その他の都道府県を選択（遠征・来店用）</span>
                {showOtherPrefectures ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              {showOtherPrefectures && (
                <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                  {OTHER_PREFECTURES.map((pref) => {
                    const selected = areas.includes(pref);
                    return (
                      <button
                        key={pref}
                        type="button"
                        onClick={() => toggleArea(pref)}
                        className={`h-9 rounded-[8px] border px-2 text-[12px] font-medium transition-colors ${
                          selected
                            ? 'border-brass bg-brass/18 font-semibold text-brass'
                            : 'border-hairline bg-obsidian text-pewter active:text-chalk'
                        }`}
                      >
                        {pref}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* ニックネーム */}
          <section className="rounded-[18px] bg-panel p-4 shadow-[var(--ios-card-shadow)]">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-jade/12 text-jade">
                <User className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-[14px] font-bold text-chalk">ニックネーム（任意）</h2>
                <p className="text-[11px] text-pewter">
                  空欄のままでも問題ありません（最大24文字）
                </p>
              </div>
            </div>

            <p className="mt-2.5 text-[12px] leading-relaxed text-pewter">
              入力すると、マイランキングのシェア画像などに名前を添えられます。友人への共有時に便利です。
            </p>

            <div className="mt-3 flex items-center gap-2">
              <input
                type="text"
                maxLength={24}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="例：しのまる（未設定OK）"
                className="h-10 min-w-0 flex-1 rounded-[8px] border border-control-border bg-obsidian px-3 text-[16px] text-chalk placeholder:text-pewter/50 focus:border-brass focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveNickname}
                className="h-10 shrink-0 rounded-[8px] bg-brass px-4 text-[13px] font-bold text-on-brass active:bg-brass-pressed"
              >
                保存
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
