// 複数モーダル/BottomSheetが重なった際に最前面のみ Escape キーで閉じるための共有スタック
const overlayStack: symbol[] = [];

export function pushOverlay(token: symbol): void {
  overlayStack.push(token);
}

export function removeOverlay(token: symbol): void {
  const idx = overlayStack.lastIndexOf(token);
  if (idx >= 0) {
    overlayStack.splice(idx, 1);
  }
}

export function isTopOverlay(token: symbol): boolean {
  return overlayStack[overlayStack.length - 1] === token;
}
