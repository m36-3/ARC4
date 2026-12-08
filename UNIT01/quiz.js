/* =============================================================
   quiz.js — محرّك اختبار فهم المقال
   - 5 أسئلة اختيار من متعدد مكتوبة مسبقاً من نص المقال (quiz-data.js)
   - سؤال سادس استنتاجي يولّده Gemini من نص المقال نفسه عند توفر المفتاح،
     وإلا يُعرض السؤال الاحتياطي المكتوب مسبقاً.
   ============================================================= */
(function () {
  'use strict';

  const PROGRESS_KEY = 'research_quiz_results';
  const USER_KEY_STORE = 'research_user_gemini_key';

  const currentFile = (window.location.pathname.split('/').pop() || '').toLowerCase();
  const bank = (window.QUIZ_BANK || {})[currentFile];

  if (!bank) return; // لا يوجد بنك أسئلة لهذا المقال

  // ---------------------------------------------------------
  // أدوات مساعدة
  // ---------------------------------------------------------
  const cfg = window.AI_CONFIG || {};

  function getApiKey() {
    if (cfg.PROXY_ENDPOINT) return '__PROXY__';
    if (cfg.GEMINI_API_KEY) return cfg.GEMINI_API_KEY;
    if (cfg.ALLOW_USER_KEY) {
      try { return localStorage.getItem(USER_KEY_STORE) || ''; } catch (e) { return ''; }
    }
    return '';
  }

  function saveResult(score, total) {
    try {
      const all = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
      all[currentFile] = { score, total, at: new Date().toISOString() };
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(all));
    } catch (e) { /* تجاهل */ }
  }

  function getArticleText() {
    const body = document.querySelector('.article-body') || document.querySelector('main');
    if (!body) return '';
    const clone = body.cloneNode(true);
    clone.querySelectorAll('script, style, .quiz-panel').forEach(n => n.remove());
    return (clone.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 6000);
  }

  function escapeHtml(str) {
    const d = document.createElement('div');
    d.textContent = String(str == null ? '' : str);
    return d.innerHTML;
  }

  // ترتيب عشوائي ثابت لكل جلسة حتى لا تتغير الإجابات أثناء الحل
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ---------------------------------------------------------
  // توليد السؤال الاستنتاجي عبر Gemini
  // ---------------------------------------------------------
  async function generateInferenceQuestion() {
    const key = getApiKey();
    if (!key) return null;

    const articleText = getArticleText();
    if (!articleText) return null;

    const prompt =
      'أنت أستاذ جامعي تعدّ سؤال فهم استنتاجياً واحداً باللغة العربية من نص المقال التالي.\n' +
      'الشرط: يجب ألّا تكون إجابة السؤال منصوصة حرفياً في المقال، بل تُستنتج من مضمونه.\n' +
      'أعد ردّك بصيغة JSON فقط، بلا أي نص إضافي وبلا علامات تنسيق، بهذا الشكل بالضبط:\n' +
      '{"q":"نص السؤال","options":["أ","ب","ج","د"],"answer":0,"why":"سبب صحة الإجابة"}\n' +
      'حيث answer هو فهرس الإجابة الصحيحة في المصفوفة (رقم من 0 إلى 3).\n\n' +
      'نص المقال:\n' + articleText;

    const body = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.8, maxOutputTokens: 800, responseMimeType: 'application/json' }
    };

    let url, options;
    if (key === '__PROXY__') {
      url = cfg.PROXY_ENDPOINT;
      options = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    } else {
      const model = cfg.MODEL || 'gemini-2.5-flash';
      url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
        encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key);
      options = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    }

    const res = await fetch(url, options);
    if (!res.ok) throw new Error('استجابة غير ناجحة من الخدمة (' + res.status + ')');

    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) throw new Error('لم تُرجع الخدمة نصاً صالحاً');

    const cleaned = raw.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    const parsed = JSON.parse(cleaned);

    if (!parsed || !parsed.q || !Array.isArray(parsed.options) || parsed.options.length < 2) {
      throw new Error('صيغة السؤال المُولَّد غير صالحة');
    }
    parsed.answer = Number(parsed.answer) || 0;
    parsed.aiGenerated = true;
    return parsed;
  }

  // ---------------------------------------------------------
  // بناء واجهة الاختبار
  // ---------------------------------------------------------
  let panel = null;
  let state = null;

  function buildPanel() {
    panel = document.createElement('div');
    panel.className = 'quiz-overlay';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'اختبار فهم المقال');
    panel.innerHTML =
      '<div class="quiz-panel">' +
        '<header class="quiz-header">' +
          '<div>' +
            '<h2 class="quiz-title">اختبر فهمك</h2>' +
            '<p class="quiz-subtitle">' + escapeHtml(bank.title) + '</p>' +
          '</div>' +
          '<button class="quiz-close" type="button" aria-label="إغلاق الاختبار">&times;</button>' +
        '</header>' +
        '<div class="quiz-progress"><div class="quiz-progress-fill"></div></div>' +
        '<div class="quiz-body"></div>' +
        '<footer class="quiz-footer"></footer>' +
      '</div>';

    document.body.appendChild(panel);

    panel.querySelector('.quiz-close').addEventListener('click', closeQuiz);
    panel.addEventListener('click', (e) => { if (e.target === panel) closeQuiz(); });
    document.addEventListener('keydown', onEsc);
  }

  function onEsc(e) { if (e.key === 'Escape' && panel) closeQuiz(); }

  function closeQuiz() {
    if (!panel) return;
    panel.remove();
    panel = null;
    document.removeEventListener('keydown', onEsc);
    document.body.classList.remove('quiz-open');
  }

  function renderQuestion() {
    const body = panel.querySelector('.quiz-body');
    const footer = panel.querySelector('.quiz-footer');
    const fill = panel.querySelector('.quiz-progress-fill');
    const item = state.questions[state.index];
    const total = state.questions.length;

    fill.style.width = Math.round((state.index / total) * 100) + '%';

    const isLast = state.index === total - 1;
    const aiBadge = item.aiGenerated
      ? '<span class="quiz-ai-badge">سؤال استنتاجي مُولَّد بالذكاء الاصطناعي</span>'
      : (item.isInference ? '<span class="quiz-ai-badge quiz-ai-badge--static">سؤال استنتاجي</span>' : '');

    body.innerHTML =
      '<div class="quiz-step">السؤال ' + (state.index + 1) + ' من ' + total + '</div>' +
      aiBadge +
      '<h3 class="quiz-question">' + escapeHtml(item.q) + '</h3>' +
      '<ul class="quiz-options">' +
        item.options.map((opt, i) =>
          '<li><button class="quiz-option" type="button" data-i="' + i + '">' +
          '<span class="quiz-option-marker">' + String.fromCharCode(1571 + 0) + '</span>' +
          '<span class="quiz-option-text">' + escapeHtml(opt) + '</span>' +
          '</button></li>').join('') +
      '</ul>' +
      '<div class="quiz-feedback" hidden></div>';

    footer.innerHTML = '';

    const buttons = body.querySelectorAll('.quiz-option');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.answered) return;
        state.answered = true;

        const chosen = Number(btn.dataset.i);
        const correct = Number(item.answer);
        if (chosen === correct) state.score += 1;
        state.answers.push({ chosen, correct });

        buttons.forEach((b, i) => {
          b.disabled = true;
          if (i === correct) b.classList.add('is-correct');
          else if (i === chosen) b.classList.add('is-wrong');
        });

        const fb = body.querySelector('.quiz-feedback');
        fb.hidden = false;
        fb.className = 'quiz-feedback ' + (chosen === correct ? 'is-correct' : 'is-wrong');
        fb.innerHTML =
          '<strong>' + (chosen === correct ? 'إجابة صحيحة' : 'إجابة غير صحيحة') + '</strong>' +
          (item.why ? '<p>' + escapeHtml(item.why) + '</p>' : '');

        footer.innerHTML =
          '<button class="quiz-btn quiz-btn-primary" type="button" id="quiz-next">' +
          (isLast ? 'عرض النتيجة' : 'السؤال التالي') + '</button>';

        footer.querySelector('#quiz-next').addEventListener('click', () => {
          if (isLast) { renderResult(); }
          else { state.index += 1; state.answered = false; renderQuestion(); }
        });
      });
    });
  }

  function renderResult() {
    const body = panel.querySelector('.quiz-body');
    const footer = panel.querySelector('.quiz-footer');
    panel.querySelector('.quiz-progress-fill').style.width = '100%';

    const total = state.questions.length;
    const pct = Math.round((state.score / total) * 100);
    saveResult(state.score, total);

    let verdict, cls;
    if (pct >= 80) { verdict = 'ممتاز — استوعبت المقال جيداً'; cls = 'great'; }
    else if (pct >= 60) { verdict = 'جيد — راجع النقاط التي أخطأت فيها'; cls = 'ok'; }
    else { verdict = 'يُنصح بإعادة قراءة المقال قبل الانتقال'; cls = 'low'; }

    body.innerHTML =
      '<div class="quiz-result quiz-result--' + cls + '">' +
        '<div class="quiz-score">' + state.score + ' / ' + total + '</div>' +
        '<div class="quiz-score-pct">' + pct + '%</div>' +
        '<p class="quiz-verdict">' + verdict + '</p>' +
      '</div>';

    footer.innerHTML =
      '<button class="quiz-btn quiz-btn-secondary" type="button" id="quiz-retry">إعادة الاختبار</button>' +
      '<button class="quiz-btn quiz-btn-primary" type="button" id="quiz-done">إنهاء</button>';

    footer.querySelector('#quiz-retry').addEventListener('click', () => startQuiz(true));
    footer.querySelector('#quiz-done').addEventListener('click', closeQuiz);
  }

  function renderLoading(message) {
    panel.querySelector('.quiz-body').innerHTML =
      '<div class="quiz-loading"><div class="quiz-spinner"></div><p>' + escapeHtml(message) + '</p></div>';
    panel.querySelector('.quiz-footer').innerHTML = '';
  }

  // ---------------------------------------------------------
  // تشغيل الاختبار
  // ---------------------------------------------------------
  async function startQuiz(reuse) {
    if (!panel) buildPanel();
    document.body.classList.add('quiz-open');

    const base = bank.questions.map(q => Object.assign({}, q));
    let inference = Object.assign({ isInference: true }, bank.inferenceFallback);

    if (!reuse && getApiKey()) {
      renderLoading('جارٍ توليد السؤال الاستنتاجي من نص المقال...');
      try {
        const generated = await generateInferenceQuestion();
        if (generated) inference = Object.assign({ isInference: true }, generated);
      } catch (err) {
        console.warn('تعذّر توليد السؤال الاستنتاجي، سيُستخدم السؤال الاحتياطي:', err);
      }
    }

    state = {
      questions: base.concat([inference]),
      index: 0,
      score: 0,
      answered: false,
      answers: []
    };

    renderQuestion();
  }

  // ---------------------------------------------------------
  // زر فتح الاختبار داخل الصفحة
  // ---------------------------------------------------------
  function mountButton() {
    const host = document.getElementById('article-quiz-slot');
    if (!host) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary quiz-launch-btn';
    btn.id = 'btn-open-quiz';
    btn.innerHTML = '<i class="fas fa-circle-question"></i> اختبر فهمك للمقال';
    btn.addEventListener('click', () => startQuiz(false));
    host.appendChild(btn);

    // عرض آخر نتيجة إن وُجدت
    try {
      const all = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
      const prev = all[currentFile];
      if (prev) {
        const note = document.createElement('span');
        note.className = 'quiz-last-result';
        note.textContent = 'آخر نتيجة: ' + prev.score + ' / ' + prev.total;
        host.appendChild(note);
      }
    } catch (e) { /* تجاهل */ }

    // خيار إدخال مفتاح شخصي عند السماح به وعدم وجود مفتاح عام
    if (cfg.ALLOW_USER_KEY && !cfg.GEMINI_API_KEY && !cfg.PROXY_ENDPOINT) {
      const keyBtn = document.createElement('button');
      keyBtn.type = 'button';
      keyBtn.className = 'quiz-key-btn';
      const hasKey = !!getApiKey();
      keyBtn.textContent = hasKey ? 'تغيير مفتاح الذكاء الاصطناعي' : 'تفعيل السؤال الاستنتاجي بالذكاء الاصطناعي';
      keyBtn.title = 'يُحفظ المفتاح في متصفحك فقط ولا يُرسل لأي جهة غير Google';
      keyBtn.addEventListener('click', () => {
        const entered = window.prompt(
          'أدخل مفتاح Gemini الخاص بك.\nيُحفظ في متصفحك فقط. اتركه فارغاً لحذف المفتاح المحفوظ.',
          ''
        );
        if (entered === null) return;
        try {
          if (entered.trim()) {
            localStorage.setItem(USER_KEY_STORE, entered.trim());
            keyBtn.textContent = 'تغيير مفتاح الذكاء الاصطناعي';
          } else {
            localStorage.removeItem(USER_KEY_STORE);
            keyBtn.textContent = 'تفعيل السؤال الاستنتاجي بالذكاء الاصطناعي';
          }
        } catch (e) {
          console.warn('تعذّر حفظ المفتاح:', e);
        }
      });
      host.appendChild(keyBtn);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountButton);
  } else {
    mountButton();
  }
})();
