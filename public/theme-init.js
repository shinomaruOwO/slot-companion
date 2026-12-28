(function () {
  try {
    var pref = window.localStorage.getItem('slot-companion:theme-pref') || 'system';
    var isLight =
      pref === 'light' ||
      (pref === 'system' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: light)').matches);
    var theme = isLight ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isLight ? '#F2F2F7' : '#000000');
    }
  } catch (e) {
    // ストレージアクセス不可環境ではデフォルトテーマを維持
  }

  // Google Fonts を描画非ブロッキングで読み込み（CSP script-src 'self' 準拠）
  try {
    var fontLink = document.createElement('link');
    fontLink.rel = 'stylesheet';
    fontLink.href =
      'https://fonts.googleapis.com/css2?family=Barlow+Semi+Condensed:wght@500;600;700&family=IBM+Plex+Sans+JP:wght@400;500;600;700&display=swap';
    fontLink.media = 'print';
    fontLink.addEventListener('load', function () {
      fontLink.media = 'all';
    });
    document.head.appendChild(fontLink);
  } catch (e) {
    // フォント読込失敗時はシステムフォントへフォールバック
  }
})();
