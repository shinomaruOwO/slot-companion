import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, ExternalLink, Search } from 'lucide-react';
import { db } from '../../db/database';
import {
  type CatalogMachineEntry,
  fetchMachineCatalog,
  getCachedMachineCatalog,
  getCatalogCategoryGroup,
  resolveCatalogEntry,
} from '../../db/presetCatalog';
import { CUSTOM_COUNTER_PLUGIN_ID } from '../../db/repositories';
import type { SessionRecord } from '../../db/types';
import {
  buildMachineInfoUrl,
  getMachineInfoOpenMode,
  getMachineInfoSite,
} from '../../db/uiPrefs';
import { MachineQuickSpecCard } from '../../components/MachineQuickSpecCard';
import { mergeCounterDefsWithPayload, parseSessionCounterPayload } from '../counter/counterHelpers';

interface MachineSpecTabProps {
  session: SessionRecord;
}

/**
 * 実戦中画面の「解析・台詳細」タブ
 * 押しやすい外部解析サイトボタン（ちょんぼりすた / DMMぱちタウン）と、
 * 簡易スペック（コイン単価・初当り・小役確率等）・機種メモ・カウンター参考値を一覧表示する
 */
export function MachineSpecTab({ session }: MachineSpecTabProps) {
  const matchedMachine = useLiveQuery(async () => {
    if (session.machineId) {
      const byId = await db.machines.get(session.machineId);
      if (byId) return byId;
    }
    return db.machines.filter((m) => m.name.trim() === session.machineName.trim()).first();
  }, [session.machineId, session.machineName]);

  const counterRecord = useLiveQuery(
    () =>
      db.counterRecords
        .where('[sessionId+pluginId]')
        .equals([session.id, CUSTOM_COUNTER_PLUGIN_ID])
        .first(),
    [session.id]
  );

  const [catalogEntry, setCatalogEntry] = useState<CatalogMachineEntry | undefined>(() =>
    resolveCatalogEntry(session.machineName, matchedMachine?.catalogId)
  );

  useEffect(() => {
    const cached = getCachedMachineCatalog();
    if (cached) {
      setCatalogEntry(resolveCatalogEntry(session.machineName, matchedMachine?.catalogId));
      return;
    }
    let cancelled = false;
    void fetchMachineCatalog()
      .then(() => {
        if (!cancelled) {
          setCatalogEntry(resolveCatalogEntry(session.machineName, matchedMachine?.catalogId));
        }
      })
      .catch(() => {
        // カタログ読込失敗時は外部検索リンクのみ表示
      });
    return () => {
      cancelled = true;
    };
  }, [session.machineName, matchedMachine?.catalogId]);

  const itemsWithRef = useMemo(() => {
    const saved = parseSessionCounterPayload(counterRecord);
    const merged = mergeCounterDefsWithPayload(
      matchedMachine?.counterDefs ?? catalogEntry?.counterDefs ?? [],
      saved
    );
    return merged.items.filter((i) => i.referenceText.trim().length > 0);
  }, [counterRecord, matchedMachine?.counterDefs, catalogEntry?.counterDefs]);

  const preferredSite = getMachineInfoSite();
  const openMode = getMachineInfoOpenMode();
  const linkTargetProps =
    openMode === 'chrome' ? {} : { target: '_blank' as const, rel: 'noopener noreferrer' };

  const chonboHref = buildMachineInfoUrl(
    session.machineName,
    'chonborista',
    catalogEntry?.infoUrls,
    openMode
  );
  const dmmHref = buildMachineInfoUrl(
    session.machineName,
    'dmm',
    catalogEntry?.infoUrls,
    openMode
  );
  const googleHref = buildMachineInfoUrl(
    session.machineName,
    'google',
    catalogEntry?.infoUrls,
    openMode
  );

  const isPachinko = catalogEntry
    ? getCatalogCategoryGroup(catalogEntry.category) === 'pachinko'
    : matchedMachine?.category
      ? getCatalogCategoryGroup(matchedMachine.category) === 'pachinko'
      : false;

  const memoText = matchedMachine?.memo?.trim() || catalogEntry?.memo?.trim() || '';

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 pb-8">
      <div className="mx-auto max-w-[680px] space-y-3">
        {/* 外部解析サイトへの大きな押しやすいボタン群 */}
        <section className="rounded-[10px] border border-hairline bg-panel p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-chalk">外部解析サイトで詳しく見る</span>
            <span className="text-[11px] text-pewter">
              {openMode === 'chrome' ? 'Chromeで直接開く' : 'アプリ内表示'}
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <a
              href={chonboHref}
              {...linkTargetProps}
              className={`flex h-12 items-center justify-center gap-1.5 rounded-[8px] border px-3 text-[13px] font-bold transition-colors ${
                preferredSite === 'chonborista'
                  ? 'border-brass bg-brass text-on-brass active:bg-brass-pressed'
                  : 'border-control-border bg-obsidian text-chalk active:border-brass active:text-brass'
              }`}
            >
              <span>ちょんぼりすた</span>
              <ExternalLink className="h-4 w-4 shrink-0" />
            </a>

            <a
              href={dmmHref}
              {...linkTargetProps}
              className={`flex h-12 items-center justify-center gap-1.5 rounded-[8px] border px-3 text-[13px] font-bold transition-colors ${
                preferredSite === 'dmm'
                  ? 'border-brass bg-brass text-on-brass active:bg-brass-pressed'
                  : 'border-control-border bg-obsidian text-chalk active:border-brass active:text-brass'
              }`}
            >
              <span>DMMぱちタウン</span>
              <ExternalLink className="h-4 w-4 shrink-0" />
            </a>
          </div>

          <a
            href={googleHref}
            {...linkTargetProps}
            className={`mt-2 flex h-9 items-center justify-center gap-1.5 rounded-[7px] border text-[12px] font-semibold transition-colors ${
              preferredSite === 'google'
                ? 'border-brass bg-brass/15 text-brass'
                : 'border-hairline bg-obsidian text-pewter active:text-chalk'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            <span>Googleで検索</span>
            <ExternalLink className="h-3 w-3 opacity-70" />
          </a>
        </section>

        {/* 簡易スペック・台詳細（コイン単価・初当り・機械割/ボーダー・天井・小役確率） */}
        {catalogEntry?.quickSpec && (
          <MachineQuickSpecCard quickSpec={catalogEntry.quickSpec} isPachinko={isPachinko} />
        )}

        {/* 機種メモ */}
        {memoText && (
          <section className="rounded-[10px] border border-brass/30 bg-panel px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-brass">
              <BookOpen className="h-3.5 w-3.5" />
              <span>機種メモ</span>
            </div>
            <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-chalk">
              {memoText}
            </p>
          </section>
        )}

        {/* カウンター各項目の参考解析値 */}
        {itemsWithRef.length > 0 && (
          <section className="overflow-hidden rounded-[10px] border border-hairline bg-panel">
            <div className="border-b border-hairline px-3.5 py-2 text-[12px] font-semibold text-chalk">
              カウンター項目の参考解析値
            </div>
            <div className="divide-y divide-hairline">
              {itemsWithRef.map((item) => (
                <div key={item.defId} className="px-3.5 py-2.5">
                  <div className="text-[13px] font-semibold text-chalk">{item.label}</div>
                  <p className="mt-0.5 font-num text-[12px] leading-relaxed text-pewter">
                    {item.referenceText}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {!catalogEntry?.quickSpec && !memoText && itemsWithRef.length === 0 && (
          <div className="rounded-[10px] border border-hairline bg-panel px-4 py-6 text-center text-[12.5px] text-pewter">
            この機種の簡易スペックはまだ登録されていません。上のボタンから解析サイトを確認できます。
          </div>
        )}
      </div>
    </div>
  );
}
