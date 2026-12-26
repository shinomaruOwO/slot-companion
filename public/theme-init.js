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
    var rawUiStyle = window.localStorage.getItem('slot-companion:ui-style-pref');
    var uiStyle =
      rawUiStyle === 'liquid-glass' || rawUiStyle === 'm3-expressive' ? rawUiStyle : 'classic';
    document.documentElement.dataset.uiStyle = uiStyle;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      var themeColor =
        uiStyle === 'm3-expressive'
          ? isLight
            ? '#F4F6FB'
            : '#0E1117'
          : isLight
            ? '#F2F2F7'
            : '#000000';
      meta.setAttribute('content', themeColor);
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
