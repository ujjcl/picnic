(() => {
  'use strict';
  let language = 'ar';
  try {
    if (localStorage.getItem('picnic.mk.language') === 'en') language = 'en';
  } catch {}

  const ar = {
    'Wallpaper mode': 'وضع الخلفية',
    'View controls': 'أدوات العرض',
    'Settings': 'الإعدادات',
    'Pause': 'إيقاف مؤقت',
    'Play': 'تشغيل',
    'Previous scene': 'المشهد السابق',
    'Next scene': 'المشهد التالي',
    'Choose scene': 'اختيار المشهد',
    'Playback controls': 'أدوات التشغيل',
    'Time of day': 'وقت اليوم',
    'Follow local time': 'حسب وقت الجهاز',
    'Exit wallpaper mode': 'إنهاء وضع الخلفية',
    'Close scenes': 'إغلاق المشاهد',
    'Close settings': 'إغلاق الإعدادات',
    'Scenes': 'المشاهد',
    'Playback': 'التشغيل',
    'Original': 'الأصلي',
    'Enhanced': 'المحسّن',
    'Artwork size': 'حجم المشهد',
    'Fit screen': 'ملاءمة الشاشة',
    'Language': 'اللغة',
    'Midnight': 'منتصف الليل',
    'Morning': 'الصباح',
    'Midday': 'الظهيرة',
    'Afternoon': 'العصر',
    'Sunset': 'الغروب',
    'Night': 'الليل',
    'Live': 'تلقائي',
    'Previous · ←': 'السابق · ←',
    'Next · →': 'التالي · →',
    'Wallpaper · W': 'الخلفية · W',
    'Pause · Space': 'إيقاف · المسافة',
    'Play · Space': 'تشغيل · المسافة',
    'Scenes · G': 'المشاهد · G',
    'Follow local time · L': 'حسب وقت الجهاز · L',
    'Exit wallpaper': 'إنهاء وضع الخلفية',
  };

  const sceneNamesEn = ['Midnight', 'Morning', 'Midday', 'Afternoon', 'Sunset', 'Night'];
  const sceneNamesAr = ['منتصف الليل', 'الصباح', 'الظهيرة', 'العصر', 'الغروب', 'الليل'];

  const textOriginals = new WeakMap();
  const attrOriginals = new WeakMap();
  const listeners = new Set();
  const root = document.documentElement;

  function t(key) {
    return language === 'ar' ? (ar[key] ?? key) : key;
  }

  function sceneName(index) {
    const list = language === 'ar' ? sceneNamesAr : sceneNamesEn;
    return list[index] || '';
  }

  function sceneAria(index) {
    const name = sceneName(index);
    if (!name) return 'Picnic';
    return language === 'ar' ? name + ' على الشاطئ' : name + ' at the beach';
  }

  function translateTextNode(node) {
    if (!node.nodeValue || !node.nodeValue.trim()) return;
    let saved = textOriginals.get(node);
    if (saved === undefined) {
      saved = node.nodeValue;
      textOriginals.set(node, saved);
    }
    const key = saved.trim();
    if (ar[key]) node.nodeValue = language === 'ar' ? saved.replace(key, ar[key]) : saved;
  }

  function setDynamicAttr(el, attr, englishKey) {
    if (!el) return;
    let map = attrOriginals.get(el);
    if (!map) {
      map = {};
      attrOriginals.set(el, map);
    }
    map[attr] = englishKey;
    el.setAttribute(attr, t(englishKey));
  }

  function translateStatic() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.parentElement?.closest('script,style,svg,.identity,#mode-detail,#flash-status,#clock,#scrub-tip,[data-lang]')) continue;
      translateTextNode(node);
    }
    document.querySelectorAll('[aria-label],[data-tip]').forEach(el => {
      if (el.id === 'stage') return;
      let map = attrOriginals.get(el);
      if (!map) {
        map = {};
        attrOriginals.set(el, map);
      }
      for (const attribute of ['aria-label', 'data-tip']) {
        if (!el.hasAttribute(attribute)) continue;
        if (!(attribute in map)) {
          const current = el.getAttribute(attribute);
          if (current && ar[current]) map[attribute] = current;
        }
        if (map[attribute]) el.setAttribute(attribute, t(map[attribute]));
      }
    });
  }

  function updateDynamic() {
    root.lang = language;
    root.dir = language === 'ar' ? 'rtl' : 'ltr';

    const original = root.dataset.mode === 'original';
    const modeDetail = document.getElementById('mode-detail');
    if (modeDetail) {
      modeDetail.textContent = language === 'ar'
        ? (original
          ? 'ملف الفلاش الأصلي عبر Ruffle مع محاكاة ساعة الهاتف لعرض جميع المشاهد الستة حسب الوقت.'
          : 'المشاهد الستة بحركة أنعم وتباين محسّن للنار والشواية والتوقيت المحلي.')
        : (original
          ? 'Original SWF through Ruffle with emulated phone clock for all six scenes and local time.'
          : 'Six scenes with smoother motion, richer fire contrast, and local time.');
    }

    const status = document.getElementById('flash-status');
    if (status) {
      const isError = status.dataset.state === 'error';
      const isFile = location.protocol === 'file:';
      status.textContent = language === 'ar'
        ? (isError
          ? (isFile ? 'لتشغيل الوضع الأصلي محلياً افتح الصفحة عبر سيرفر محلي أو استخدم المحسّن.' : 'تعذّر تشغيل الأصل. أعد فتح الصفحة.')
          : 'جارٍ تحميل الأصل…')
        : (isError
          ? (isFile ? 'To run Original locally, open via a local server or switch to Enhanced.' : 'Could not load the original. Reload the page.')
          : 'Loading the original…');
    }

    document.querySelectorAll('button[data-lang]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.lang === language));
    });
  }

  function translate() {
    updateDynamic();
    translateStatic();
  }

  function setLanguage(next) {
    if (next !== 'ar' && next !== 'en') return;
    if (next === language) return;
    language = next;
    try {
      localStorage.setItem('picnic.mk.language', language);
    } catch {}
    translate();
    listeners.forEach(fn => fn(language));
  }

  document.querySelectorAll('button[data-lang]').forEach(btn => {
    btn.onclick = () => setLanguage(btn.dataset.lang);
  });

  window.picnicI18n = {
    getLang: () => language,
    setLanguage,
    t,
    sceneName,
    sceneAria,
    setDynamicAttr,
    updateDynamic,
    translate,
    onChange(fn) {
      listeners.add(fn);
    },
  };
  window.picnicTranslate = updateDynamic;

  translate();
})();
