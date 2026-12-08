/* =============================================================
   levels.js — منطق صفحة خريطة التعلم (المستويات التسعة)
   يعالج: التقدم، فتح/قفل المستويات، البحث، التصفية، الترتيب.
   ============================================================= */
document.addEventListener('DOMContentLoaded', () => {
  const levelsContainer = document.getElementById('levels-container');
  const levelCards = Array.from(document.querySelectorAll('.level-card'));
  const searchInput = document.getElementById('search-input');
  const clearSearchBtn = document.getElementById('clear-search');
  const statusFilter = document.getElementById('status-filter');
  const difficultyFilter = document.getElementById('difficulty-filter');
  const sortBySelect = document.getElementById('sort-by');
  const noResultsDiv = document.getElementById('no-results');
  const resetFiltersBtn = document.getElementById('reset-filters-btn');

  const overallPercentageEl = document.getElementById('overall-percentage');
  const overallProgressBarFill = document.querySelector('.overall-progress-card .progress-bar-fill');
  const overallCompletedMeta = document.getElementById('overall-completed-meta');
  const roadmapProgressFill = document.getElementById('roadmap-progress-fill');

  // ---------------------------------------------------------
  // إعدادات المنهج
  // ---------------------------------------------------------
  const STORAGE_KEY = 'educational_unit_2.2_progress';
  // عدد الأنشطة الفعلي داخل وحدة المستوى التمهيدي (unit1.html)
  // يجب أن يطابق عدد بطاقات .activity-row-card في تلك الصفحة.
  const UNIT1_TOTAL_ACTIVITIES = 8;
  const TOTAL_LEVELS = levelCards.length || 9;

  // حفظ الترتيب الأصلي للبطاقات لإمكانية استعادته
  levelCards.forEach((card, index) => {
    card.dataset.originalOrder = String(index);
  });

  const difficultyRank = { beginner: 1, intermediate: 2, advanced: 3, expert: 4 };

  // ---------------------------------------------------------
  // قراءة تقدم الوحدة الأولى من التخزين المحلي
  // ---------------------------------------------------------
  const readUnit1Percent = () => {
    let completedCount = 0;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const progress = JSON.parse(raw);
        if (progress && Array.isArray(progress.completedIds)) {
          // تجاهل أي معرّف خارج النطاق حتى لا تتجاوز النسبة 100%
          completedCount = progress.completedIds.filter(
            (id) => Number(id) >= 1 && Number(id) <= UNIT1_TOTAL_ACTIVITIES
          ).length;
        }
      }
    } catch (err) {
      console.warn('تعذّرت قراءة تقدم الوحدة من التخزين المحلي:', err);
    }
    const percent = Math.round((completedCount / UNIT1_TOTAL_ACTIVITIES) * 100);
    return Math.max(0, Math.min(100, percent));
  };

  // ---------------------------------------------------------
  // تحديث بطاقة مستوى واحدة
  // ---------------------------------------------------------
  const applyLevelState = (card, { percent, status }) => {
    const progressValEl = card.querySelector('.level-progress-section .progress-value');
    const progressBarFill = card.querySelector('.level-progress-section .progress-bar-fill');
    const badge = card.querySelector('.status-badge');
    const actionArea = card.querySelector('.dynamic-action-area');
    const marker = card.querySelector('.roadmap-node-marker');
    const levelNumber = card.dataset.level;

    if (progressValEl) progressValEl.textContent = `${percent}%`;
    if (progressBarFill) progressBarFill.style.width = `${percent}%`;

    card.dataset.status = status;
    card.classList.toggle('locked-level', status === 'locked');

    if (badge) {
      if (status === 'completed') {
        badge.className = 'status-badge badge-completed';
        badge.innerHTML = '<i class="fas fa-check-circle"></i> مكتمل';
      } else if (status === 'current') {
        badge.className = 'status-badge badge-current';
        badge.innerHTML = '<i class="fas fa-play-circle"></i> قيد الدراسة';
      } else if (card.dataset.soon === 'true') {
        badge.className = 'status-badge badge-locked';
        badge.innerHTML = '<i class="fas fa-hourglass-half"></i> قيد الإعداد';
      } else {
        badge.className = 'status-badge badge-locked';
        badge.innerHTML = '<i class="fas fa-lock"></i> مغلق';
      }
    }

    if (marker) {
      marker.className = 'roadmap-node-marker ' + status;
      if (status === 'current') {
        marker.innerHTML = `<div class="pulse-ring"></div><span class="node-number">${levelNumber}</span>`;
      } else if (status === 'completed') {
        marker.innerHTML = '<i class="fas fa-check"></i>';
      } else {
        marker.innerHTML = '<i class="fas fa-lock"></i>';
      }
    }

    if (!actionArea) return;

    // المستوى الأول فقط يملك محتوى فعلياً (unit1.html)
    const hasContent = levelNumber === '1';

    if (status === 'completed' && hasContent) {
      actionArea.innerHTML =
        '<a href="unit1.html" class="btn btn-primary-outline">مراجعة المنهج</a>';
    } else if (status === 'current' && hasContent) {
      actionArea.innerHTML =
        '<a href="unit1.html" class="btn btn-primary">استئناف التعلم <i class="fas fa-arrow-left"></i></a>';
    } else if (status === 'current' && !hasContent) {
      // المستوى مفتوح منطقياً لكن محتواه غير منشور بعد
      actionArea.innerHTML =
        '<button class="btn btn-disabled" type="button" disabled><i class="fas fa-hourglass-half"></i> المحتوى قيد الإعداد</button>';
    } else {
      actionArea.innerHTML =
        '<button class="btn btn-disabled" type="button" disabled><i class="fas fa-lock"></i> مغلق بانتظار المتطلبات</button>';
    }
  };

  // ---------------------------------------------------------
  // مزامنة كل المستويات (منطق عام وليس مرتبطاً بمستويين فقط)
  // ---------------------------------------------------------
  const syncProgress = () => {
    const level1Percent = readUnit1Percent();
    let completedLevels = 0;
    let percentSum = 0;
    let previousCompleted = true; // المستوى الأول مفتوح دائماً

    levelCards
      .slice()
      .sort((a, b) => Number(a.dataset.level) - Number(b.dataset.level))
      .forEach((card) => {
        const levelNumber = Number(card.dataset.level);
        const percent = levelNumber === 1 ? level1Percent : 0;

        let status;
        if (percent >= 100) {
          status = 'completed';
        } else if (previousCompleted) {
          status = 'current';
        } else {
          status = 'locked';
        }

        applyLevelState(card, { percent, status });

        percentSum += percent;
        if (percent >= 100) completedLevels += 1;
        previousCompleted = percent >= 100;
      });

    const overallPercent = Math.round(percentSum / TOTAL_LEVELS);

    if (overallPercentageEl) overallPercentageEl.textContent = `${overallPercent}%`;
    if (overallProgressBarFill) overallProgressBarFill.style.width = `${overallPercent}%`;
    if (roadmapProgressFill) roadmapProgressFill.style.height = `${overallPercent}%`;
    if (overallCompletedMeta) {
      overallCompletedMeta.innerHTML =
        `<strong>${completedLevels} / ${TOTAL_LEVELS}</strong> مستويات مكتملة`;
    }
  };

  syncProgress();

  // تحديث التقدم عند العودة للصفحة أو عند تغيّر التخزين في تبويب آخر
  window.addEventListener('pageshow', syncProgress);
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) syncProgress();
  });

  // ---------------------------------------------------------
  // توسيع وطيّ ملخص المنهج
  // ---------------------------------------------------------
  if (levelsContainer) {
    levelsContainer.addEventListener('click', (event) => {
      const toggleBtn = event.target.closest('.toggle-details-btn');
      if (!toggleBtn) return;

      const cardMain = toggleBtn.closest('.level-card-main');
      if (!cardMain) return;

      const expandedDetails = cardMain.querySelector('.level-expanded-details');
      const chevronIcon = toggleBtn.querySelector('.transition-icon');
      const textSpan = toggleBtn.querySelector('span');
      const isExpanded = toggleBtn.getAttribute('aria-expanded') === 'true';

      if (!expandedDetails) {
        // لا يوجد ملخص منشور لهذا المستوى بعد
        if (textSpan) {
          const original = textSpan.textContent;
          textSpan.textContent = 'ملخص المنهج غير متاح بعد';
          setTimeout(() => { textSpan.textContent = original; }, 1800);
        }
        return;
      }

      expandedDetails.style.display = isExpanded ? 'none' : 'block';
      toggleBtn.setAttribute('aria-expanded', isExpanded ? 'false' : 'true');
      if (chevronIcon) chevronIcon.classList.toggle('rotate-180', !isExpanded);
      if (textSpan) textSpan.textContent = isExpanded ? 'عرض ملخص المنهج' : 'إخفاء ملخص المنهج';
    });
  }

  // ---------------------------------------------------------
  // البحث والتصفية
  // ---------------------------------------------------------
  const filterLevels = () => {
    const searchTerm = searchInput ? searchInput.value.toLowerCase().trim() : '';
    const activeStatus = statusFilter ? statusFilter.value : 'all';
    const activeDifficulty = difficultyFilter ? difficultyFilter.value : 'all';

    let visibleCardsCount = 0;

    levelCards.forEach((card) => {
      const titleEl = card.querySelector('.level-title');
      const descEl = card.querySelector('.level-description');

      const cardTitle = titleEl ? titleEl.textContent.toLowerCase() : '';
      const cardDesc = descEl ? descEl.textContent.toLowerCase() : '';
      const cardStatus = card.dataset.status || '';
      const cardDifficulty = card.dataset.difficulty || '';

      const matchesSearch =
        searchTerm === '' || cardTitle.includes(searchTerm) || cardDesc.includes(searchTerm);
      const matchesStatus = activeStatus === 'all' || cardStatus === activeStatus;
      const matchesDifficulty = activeDifficulty === 'all' || cardDifficulty === activeDifficulty;

      const visible = matchesSearch && matchesStatus && matchesDifficulty;
      card.style.display = visible ? '' : 'none';
      if (visible) visibleCardsCount += 1;
    });

    if (noResultsDiv) {
      noResultsDiv.style.display = visibleCardsCount === 0 ? 'block' : 'none';
    }
  };

  // ---------------------------------------------------------
  // الترتيب (كان معطّلاً تماماً في النسخة السابقة)
  // ---------------------------------------------------------
  const sortLevels = () => {
    if (!levelsContainer || !sortBySelect) return;
    const mode = sortBySelect.value;

    const sorted = levelCards.slice().sort((a, b) => {
      const diffA = difficultyRank[a.dataset.difficulty] || 0;
      const diffB = difficultyRank[b.dataset.difficulty] || 0;
      const xpA = Number(a.dataset.xp) || 0;
      const xpB = Number(b.dataset.xp) || 0;
      const orderA = Number(a.dataset.originalOrder) || 0;
      const orderB = Number(b.dataset.originalOrder) || 0;

      switch (mode) {
        case 'difficulty-asc':
          return diffA - diffB || orderA - orderB;
        case 'difficulty-desc':
          return diffB - diffA || orderA - orderB;
        case 'xp':
          return xpB - xpA || orderA - orderB;
        default:
          return orderA - orderB;
      }
    });

    // إعادة إدراج البطاقات قبل عنصر "لا توجد نتائج" للحفاظ على موضعه في النهاية
    sorted.forEach((card) => {
      if (noResultsDiv) {
        levelsContainer.insertBefore(card, noResultsDiv);
      } else {
        levelsContainer.appendChild(card);
      }
    });

    // مسار الخريطة الجانبي يعبّر عن التسلسل الزمني فقط
    const roadmapColumn = document.querySelector('.roadmap-connector-column');
    if (roadmapColumn) {
      roadmapColumn.style.visibility = mode === 'sequence' ? '' : 'hidden';
    }
  };

  // ---------------------------------------------------------
  // إعادة ضبط كل الفلاتر (الزر كان بلا أي ربط)
  // ---------------------------------------------------------
  const resetAllFilters = () => {
    if (searchInput) searchInput.value = '';
    if (clearSearchBtn) clearSearchBtn.style.display = 'none';
    if (statusFilter) statusFilter.value = 'all';
    if (difficultyFilter) difficultyFilter.value = 'all';
    if (sortBySelect) sortBySelect.value = 'sequence';
    sortLevels();
    filterLevels();
  };

  // ---------------------------------------------------------
  // ربط الأحداث
  // ---------------------------------------------------------
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      if (clearSearchBtn) {
        clearSearchBtn.style.display = searchInput.value.length > 0 ? 'block' : 'none';
      }
      filterLevels();
    });
  }

  if (clearSearchBtn) {
    clearSearchBtn.addEventListener('click', () => {
      if (searchInput) {
        searchInput.value = '';
        searchInput.focus();
      }
      clearSearchBtn.style.display = 'none';
      filterLevels();
    });
  }

  if (statusFilter) statusFilter.addEventListener('change', filterLevels);
  if (difficultyFilter) difficultyFilter.addEventListener('change', filterLevels);
  if (sortBySelect) sortBySelect.addEventListener('change', sortLevels);
  if (resetFiltersBtn) resetFiltersBtn.addEventListener('click', resetAllFilters);
});
