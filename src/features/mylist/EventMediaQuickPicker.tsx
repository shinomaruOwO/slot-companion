import { Flame, Sparkles } from 'lucide-react';
import {
  detectStrongMediaKind,
  STRONG_MEDIA_PRESETS,
  togglePerformerInEventTitle,
} from './hallEvents';

interface EventMediaQuickPickerProps {
  value: string;
  onChange: (nextTitle: string) => void;
}

/**
 * 強取材媒体（スロパチ・セブンズTV等）と演者名のワンタップ入力ピッカー
 */
export function EventMediaQuickPicker({ value, onChange }: EventMediaQuickPickerProps) {
  const detected = detectStrongMediaKind(value);
  const activePreset = detected
    ? STRONG_MEDIA_PRESETS.find((preset) => preset.id === detected) ?? null
    : null;

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-1.5">
        {STRONG_MEDIA_PRESETS.map((preset) => {
          const active = detected === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChange(active ? '' : preset.label)}
              className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-[8px] border px-3 text-[12px] font-bold transition-colors ${
                preset.id === 'slopachi'
                  ? active
                    ? 'border-crimson bg-crimson/20 text-crimson'
                    : 'border-crimson/40 bg-crimson/10 text-crimson active:bg-crimson/20'
                  : active
                    ? 'border-brass bg-brass/25 text-brass'
                    : 'border-brass/45 bg-brass/12 text-brass active:bg-brass/20'
              }`}
            >
              {preset.id === 'slopachi' ? (
                <Flame className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">{preset.label}</span>
            </button>
          );
        })}
      </div>

      {activePreset ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {activePreset.performers.map((performer) => {
            const active = value.includes(performer);
            return (
              <button
                key={`${activePreset.id}-${performer}`}
                type="button"
                onClick={() =>
                  onChange(togglePerformerInEventTitle(value, activePreset.label, performer))
                }
                className={`h-9 rounded-[8px] border px-3 text-[12px] font-medium transition-colors ${
                  active
                    ? activePreset.id === 'slopachi'
                      ? 'border-crimson/60 bg-crimson/18 text-crimson'
                      : 'border-brass/60 bg-brass/20 text-brass'
                    : 'border-hairline bg-panel text-pewter active:border-brass active:text-chalk'
                }`}
              >
                {performer}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-[11px] text-pewter/75">
          媒体を選ぶと演者名もワンタップで追加できます
        </p>
      )}
    </div>
  );
}
