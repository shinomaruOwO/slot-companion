(function () {
  try {
    var pref = window.localStorage.getItem('slot-companion:theme-pref') || 'system';
    var isLight =
      pref === 'light' ||
      (pref === 'system' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: light)').matches);
    var theme = isLight ? 'light' : 'dark';
    var rawDesign = window.localStorage.getItem('slot-companion:design-pref');
    var design = rawDesign === 'refined' ? 'refined' : 'classic';
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.design = design;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      if (design === 'refined') {
        meta.setAttribute('content', isLight ? '#F3F5F8' : '#131518');
      } else {
        meta.setAttribute('content', isLight ? '#F4F6F9' : '#141619');
      }
    }
  } catch (e) {
    // ストレージアクセス不可環境ではデフォルトテーマを維持
  }
})();
