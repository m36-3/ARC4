/* =============================================================
   site-nav.js — سلوك شريط التنقل الموحد لكل صفحات المنصة
   - تحديد الرابط النشط تلقائياً حسب الصفحة الحالية
   - عرض حالة الدخول (زائر / مستخدم مسجل) في الترويسة
   - تفعيل زر الخروج وقائمة الموبايل
   ملاحظة: الملف آمن للتحميل في أي صفحة؛ يتجاهل العناصر غير الموجودة.
   ============================================================= */
(function () {
  'use strict';

  const currentFile = (function () {
    const path = window.location.pathname.split('/').pop() || 'index.html';
    return path.toLowerCase();
  })();

  /* ---------- 1. تحديد الرابط النشط ---------- */
  function markActiveLink() {
    const links = document.querySelectorAll('[data-nav-link]');
    links.forEach(function (link) {
      const target = (link.getAttribute('data-nav-link') || '').toLowerCase();
      const isActive = target === currentFile ||
        (currentFile === '' && target === 'index.html');
      link.classList.toggle('active', isActive);
      if (isActive) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  /* ---------- 2. حالة الهوية في الترويسة ---------- */
  function getActiveEmail() {
    try {
      return sessionStorage.getItem('activeUserEmail') ||
        localStorage.getItem('active_user_email') ||
        localStorage.getItem('remembered_research_user') ||
        null;
    } catch (err) {
      return null;
    }
  }

  function logout() {
    try {
      sessionStorage.removeItem('activeUserEmail');
      localStorage.removeItem('active_user_email');
      localStorage.removeItem('remembered_research_user');
    } catch (err) { /* تجاهل */ }
    window.location.href = prefix() + 'index.html';
  }

  // تحديد البادئة الصحيحة للمسارات (الصفحات داخل UNIT01 تحتاج ../)
  function prefix() {
    return window.location.pathname.toLowerCase().indexOf('/unit01/') !== -1 ? '../' : '';
  }

  async function renderAuthState() {
    const container = document.getElementById('auth-nav-container');
    if (!container) return;

    const email = getActiveEmail();
    const p = prefix();

    if (!email) {
      container.innerHTML =
        '<a href="' + p + 'login.html" id="btn-login" class="btn btn-link">تسجيل الدخول</a>';
      return;
    }

    let displayName = 'حسابي';
    try {
      if (window.DatabaseEngine && typeof window.DatabaseEngine.getUserByEmail === 'function') {
        const user = await window.DatabaseEngine.getUserByEmail(email);
        if (user && user.name) displayName = user.name;
      }
    } catch (err) { /* يبقى الاسم الافتراضي */ }

    container.innerHTML =
      '<a href="' + p + 'profile.html" class="btn btn-secondary" id="btn-profile-link">' +
      '<span id="nav-user-name">' + displayName + '</span></a>' +
      '<button id="btn-logout" class="btn btn-link" type="button">خروج</button>';

    const logoutBtn = document.getElementById('btn-logout');
    if (logoutBtn) logoutBtn.addEventListener('click', logout);
  }

  /* ---------- 3. قائمة الموبايل ---------- */
  function setupMobileToggle() {
    const toggle = document.getElementById('nav-mobile-toggle');
    const menu = document.getElementById('desktop-nav');
    if (!toggle || !menu) return;
    toggle.addEventListener('click', function () {
      const open = menu.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  /* ---------- التشغيل ---------- */
  function init() {
    markActiveLink();
    setupMobileToggle();
    renderAuthState();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
