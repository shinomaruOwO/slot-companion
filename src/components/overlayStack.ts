// 複数モーダル/BottomSheetが重なった際に最前面のみ Escape キーで閉じるための共有スタック
const overlayStack: symbol[] = [];
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function pushOverlay(token: symbol): void {
  overlayStack.push(token);
  notifyListeners();
}

export function removeOverlay(token: symbol): void {
  const idx = overlayStack.lastIndexOf(token);
  if (idx >= 0) {
    overlayStack.splice(idx, 1);
    notifyListeners();
  }
}

export function isTopOverlay(token: symbol): boolean {
  return overlayStack[overlayStack.length - 1] === token;
}

export function hasActiveOverlay(): boolean {
  return overlayStack.length > 0;
}

export function subscribeOverlayStack(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
