import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

interface UseDragReorderOptions {
  ids: readonly string[];
  enabled: boolean;
  onCommitOrder: (nextIds: string[]) => void;
}

/**
 * Pointer Events ベースの軽量ドラッグ＆ドロップ並び替えフック（iOS PWA / PC 両対応）。
 * ハンドル要素に getHandleProps(id) を渡し、各リスト項目に data-reorder-item-id={id} を付与して使用する。
 */
export function useDragReorder<T extends HTMLElement = HTMLUListElement>({
  ids,
  enabled,
  onCommitOrder,
}: UseDragReorderOptions) {
  const listRef = useRef<T | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [draftIds, setDraftIds] = useState<string[] | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const draftRef = useRef<string[] | null>(null);

  const orderedIds = useMemo(() => draftIds ?? [...ids], [draftIds, ids]);

  const finishDrag = () => {
    const finalIds = draftRef.current;
    const changed =
      finalIds !== null &&
      (finalIds.length !== ids.length || finalIds.some((id, idx) => id !== ids[idx]));
    activePointerIdRef.current = null;
    draggingIdRef.current = null;
    draftRef.current = null;
    setDraggingId(null);
    setDraftIds(null);
    if (changed && finalIds) {
      onCommitOrder(finalIds);
    }
  };

  const getHandleProps = (id: string) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (!enabled || e.button > 0) return;
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // 無視
      }
      const initial = [...ids];
      activePointerIdRef.current = e.pointerId;
      draggingIdRef.current = id;
      draftRef.current = initial;
      setDraggingId(id);
      setDraftIds(initial);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(12);
      }
    },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      const currentDraggingId = draggingIdRef.current;
      if (!enabled || activePointerIdRef.current !== e.pointerId || !currentDraggingId) return;
      const container = listRef.current;
      const current = draftRef.current;
      if (!container || !current) return;

      const elements = Array.from(
        container.querySelectorAll<HTMLElement>('[data-reorder-item-id]')
      );
      if (elements.length < 2) return;

      let targetId: string | null = null;
      for (const el of elements) {
        const rect = el.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        if (e.clientY < midY) {
          targetId = el.dataset.reorderItemId ?? null;
          break;
        }
      }
      if (!targetId) {
        targetId = elements[elements.length - 1]?.dataset.reorderItemId ?? null;
      }
      if (!targetId || targetId === currentDraggingId) return;

      const fromIdx = current.indexOf(currentDraggingId);
      const toIdx = current.indexOf(targetId);
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;

      const next = [...current];
      const [moved] = next.splice(fromIdx, 1);
      if (!moved) return;
      next.splice(toIdx, 0, moved);
      draftRef.current = next;
      setDraftIds(next);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(8);
      }
    },
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // 無視
      }
      finishDrag();
    },
    onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      finishDrag();
    },
  });

  return {
    listRef,
    orderedIds,
    draggingId,
    getHandleProps,
  };
}
