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
    if (meta) meta.setAttribute('content', isLight ? '#F4F6F9' : '#141619');
  } catch (e) {
    // ストレージアクセス不可環境ではデフォルトテーマを維持
  }
})();
