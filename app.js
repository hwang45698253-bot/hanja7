/* 한자능력검정 7급Ⅱ 기출문제 풀이 — 바닐라 JS, 서버 불필요 */
(function () {
  'use strict';

  const EXAMS = (window.EXAMS || []).slice().sort((a, b) => b.round - a.round);
  const TOTAL = 60;
  const PASS = 42;               // 70%
  const LIMIT = 50 * 60;         // 50분
  const CIRC = '①②③④⑤⑥⑦⑧⑨⑩';
  const STORE = 'hanja7b-v1:';

  const SECTIONS = [
    { types: ['read'],   title: '한자어 독음',        desc: '다음 밑줄 친 漢字語(한자어)의 音(음:소리)을 쓰세요.', ex: '漢字 → 한자', short: '독음' },
    { types: ['hunum'],  title: '한자 훈음',          desc: '다음 漢字(한자)의 訓(훈:뜻)과 音(음:소리)을 쓰세요.', ex: '漢 → 한나라 한', short: '훈음' },
    { types: ['word'],   title: '밑줄 친 한자어 찾기', desc: '다음 밑줄 친 漢字語(한자어)를 <보기>에서 골라 그 번호를 고르세요.', short: '한자어' },
    { types: ['char'],   title: '훈음에 맞는 한자',    desc: '다음 訓(훈:뜻)과 音(음:소리)에 맞는 漢字(한자)를 <보기>에서 골라 그 번호를 고르세요.', short: '한자' },
    { types: ['anto'],   title: '상대·반대 한자',      desc: '다음 漢字(한자)의 상대 또는 반대되는 漢字(한자)를 <보기>에서 골라 그 번호를 고르세요.', short: '반대자' },
    { types: ['def'],    title: '뜻에 맞는 한자어',    desc: '다음 뜻에 맞는 漢字語(한자어)를 <보기>에서 찾아 그 번호를 고르세요.', short: '뜻풀이' },
    { types: ['stroke'], title: '획순',               desc: '다음 漢字(한자)의 진하게 표시한 획은 몇 번째 쓰는지 <보기>에서 찾아 그 번호를 고르세요.', short: '획순' },
  ];

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- storage ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(STORE + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(STORE + k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
  };
  const blankState = (round, best) => ({ round, answers: {}, checked: [], submitted: false, elapsed: 0, score: null, best: best == null ? null : best, startedAt: null });
  const loadState = (round) => Object.assign(blankState(round), store.get('exam:' + round, {}));

  /* ---------- grading ---------- */
  const norm = (s) => String(s == null ? '' : s).normalize('NFC').replace(/[\s·.,]/g, '');
  function expandHunum(ans) {
    const t = ans.split(' '); const eum = t.pop(); const hun = t.join(' ');
    const m = eum.match(/^(.)\((.)\)$/);
    const eums = m ? [m[1], m[2], eum] : [eum];
    const base = hun.replace(/\([一-鿿]+\)/g, '');
    const p = base.match(/\(([가-힣]+)\)/);
    const bases = p ? [base.replace(/\([가-힣]+\)/, p[1]), base.replace(/\([가-힣]+\)/, '')] : [base];
    return bases.flatMap((b) => eums.map((e) => b + ' ' + e));
  }
  const isTyped = (q) => q.type === 'read' || q.type === 'hunum';
  function isCorrect(q, v) {
    if (v == null || v === '') return false;
    if (q.type === 'read') return q.answer.some((a) => norm(a) === norm(v));
    if (q.type === 'hunum') return q.answer.flatMap(expandHunum).some((a) => norm(a) === norm(v));
    return Number(v) === q.answer;
  }
  const answerText = (q) => {
    if (isTyped(q)) return q.answer.join(' / ');
    return CIRC[q.answer - 1] + ' ' + q.options[q.answer - 1];
  };
  const hasAnswer = (v) => v !== undefined && v !== null && String(v).trim() !== '';

  /* ---------- helpers ---------- */
  const fmtTime = (sec) => {
    const s = Math.abs(sec); const m = Math.floor(s / 60); const r = s % 60;
    return (sec < 0 ? '+' : '') + String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  };
  function confirmDialog(title, body, okText, cancelText) {
    const dlg = $('#dlg');
    $('#dlg-title').textContent = title; $('#dlg-body').innerHTML = body;
    $('#dlg-ok').textContent = okText || '확인';
    const c = $('#dlg-cancel'); c.textContent = cancelText || '취소'; c.hidden = cancelText === null;
    return new Promise((resolve) => {
      const done = () => { dlg.removeEventListener('close', done); resolve(dlg.returnValue === 'ok'); };
      dlg.addEventListener('close', done);
      dlg.returnValue = '';
      dlg.showModal();
    });
  }

  /* ---------- home ---------- */
  function statusOf(ex) {
    const st = loadState(ex.round);
    const n = Object.values(st.answers).filter(hasAnswer).length;
    if (st.submitted) return { cls: st.score >= PASS ? 'pass' : 'fail', label: (st.score >= PASS ? '합격 ' : '불합격 ') + st.score + '/' + TOTAL, st };
    if (n > 0) return { cls: 'progress', label: '진행 중 ' + n + '/' + TOTAL, st };
    return { cls: '', label: '미응시', st };
  }
  function renderHome() {
    const grid = $('#exam-grid');
    grid.innerHTML = EXAMS.map((ex) => {
      const s = statusOf(ex);
      const best = s.st.best != null ? `<span class="best">최고 ${s.st.best}/${TOTAL}</span>` : '';
      return `<button class="exam-card" type="button" data-round="${ex.round}">
        <span class="go">${s.cls === 'progress' ? '이어 풀기 →' : '풀기 →'}</span>
        <span class="round">${ex.round}<small>회</small></span>
        <span class="date">${esc(ex.date)} 시행</span>
        ${best}
        <span class="status ${s.cls}">${s.label}</span>
      </button>`;
    }).join('');
    const done = EXAMS.filter((e) => loadState(e.round).submitted).length;
    $('#home-summary').textContent = done ? `${EXAMS.length}회 중 ${done}회 완료` : `${EXAMS.length}회분 수록 (제${EXAMS[EXAMS.length - 1].round}회 ~ 제${EXAMS[0].round}회)`;
  }

  /* ---------- exam ---------- */
  let ex = null;          // 현재 시험 데이터
  let st = null;          // 현재 상태
  let timerId = null;
  let saveTimer = null;
  let dirty = false;

  const prefs = Object.assign({ instant: false, hideTimer: false }, store.get('prefs', {}));
  const savePrefs = () => store.set('prefs', prefs);

  function save() {
    if (!st) return;
    if (!st.startedAt && (Object.keys(st.answers).length || st.elapsed)) st.startedAt = Date.now();
    store.set('exam:' + st.round, st); dirty = false;
  }
  const saveSoon = () => { dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(save, 400); };

  const locked = (q) => st.submitted || st.checked.includes(q.no);

  function targetHTML(text, ko) {
    return esc(text).replace(/\{\{(.+?)\}\}/g, (_, t) => `<span class="tg${ko ? ' ko' : ''}">${t}</span>`);
  }
  function numsHTML(q, lock) {
    const cur = st.answers[q.no];
    return `<div class="nums" role="radiogroup" aria-label="${q.no}번 보기 번호">` + q.options.map((o, i) => {
      const n = i + 1; let cls = 'num';
      if (lock) { if (n === q.answer) cls += ' right'; else if (Number(cur) === n) cls += ' wrong'; }
      else if (Number(cur) === n) cls += ' sel';
      const sel = Number(cur) === n;
      return `<button type="button" class="${cls}" data-act="pick" data-n="${n}" role="radio" aria-checked="${sel}" aria-label="${CIRC[i]} ${esc(o)}" title="${esc(o)}" ${lock ? 'disabled' : ''}>${CIRC[i]}</button>`;
    }).join('') + '</div>';
  }
  function inputHTML(q, v, lock, ph) {
    return `<input class="qinput" type="text" lang="ko" inputmode="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"
      data-no="${q.no}" placeholder="${ph}" aria-label="${q.no}번 답" value="${esc(v || '')}" ${lock ? 'disabled' : ''}>`;
  }
  function qHTML(q) {
    const lock = locked(q); const v = st.answers[q.no];
    const ok = lock && isCorrect(q, v);
    const lab = `<span class="qlab">[${q.no}]</span>`;
    let main = '';
    switch (q.type) {
      case 'read':
        main = `<div class="qline">${lab}<span class="qtext">${targetHTML(q.text)}</span></div><div class="qans">${inputHTML(q, v, lock, '독음')}</div>`; break;
      case 'hunum':
        main = `<div class="qline row">${lab}<span class="bigchar">${esc(q.text)}</span>${inputHTML(q, v, lock, '훈 음')}</div>`; break;
      case 'word':
        main = `<div class="qline">${lab}<span class="qtext">${targetHTML(q.text, true)}</span></div>` + numsHTML(q, lock); break;
      case 'char':
      case 'anto':
        main = `<div class="qline row">${lab}<span class="qprompt">${esc(q.text)}</span></div>` + numsHTML(q, lock); break;
      case 'def':
        main = `<div class="qline">${lab}<span class="qtext">${esc(q.text)}</span></div>` + numsHTML(q, lock); break;
      case 'stroke':
        main = `<div class="qline row">${lab}<img class="stroke-img" src="img/${ex.round}-${q.no}.png" alt="${q.no}번 한자 (진하게 표시된 획)"></div>` + numsHTML(q, lock); break;
      default: break;
    }
    let fb = '';
    if (lock) {
      fb = `<div class="feedback ${ok ? 'ok' : 'bad'}"><span class="mark">${ok ? '○ 정답' : '✕ 오답'}</span>` +
        (ok ? '' : `<span class="ans">정답: <b>${esc(answerText(q))}</b></span>`) +
        (!ok && isTyped(q) ? `<span class="mine">내 답: ${hasAnswer(v) ? esc(v) : '(미입력)'}</span>` : '') +
        (!ok && !isTyped(q) && !hasAnswer(v) ? '<span class="mine">(미선택)</span>' : '') + '</div>';
    } else if (prefs.instant) {
      fb = `<button type="button" class="btn btn-ghost btn-sm check" data-act="check">정답 확인</button>`;
    }
    return `<div class="q type-${q.type}${lock ? (ok ? ' is-ok' : ' is-bad') : ''}" id="q${q.no}" data-no="${q.no}">${main}${fb}</div>`;
  }

  /* 인쇄본처럼: 한 장(시트) 단위로 묶는다 */
  const SHEETS = [['read'], ['hunum', 'word', 'char'], ['anto', 'def', 'stroke']];
  const BOGI_COLS = { word: 2, char: 5, anto: 4, def: 2, stroke: 4 };
  function bogiHTML(sec, qs) {
    const t = sec.types[0];
    if (sec.ex) return `<div class="bogi-box"><div class="bogi-label">보기</div><div class="bogi-body ex">${esc(sec.ex).replace('→', '<i>→</i>')}</div></div>`;
    const opts = qs[0].options;
    return `<div class="bogi-box"><div class="bogi-label">보기</div><div class="bogi-body grid${t === 'stroke' ? ' ko' : ''}" style="--cols:${BOGI_COLS[t] || 4}">` +
      opts.map((o, i) => `<span><i>${CIRC[i]}</i>${esc(o)}</span>`).join('') + '</div></div>';
  }
  function headerHTML() {
    return `<header class="paper-head">
      <div class="paper-grade">7級<small>Ⅱ</small></div>
      <div class="paper-title">
        <h1>한자능력검정시험 7급Ⅱ 문제지 <span class="tag">${ex.round}회</span></h1>
        <div class="paper-info"><span><b>시험 문항</b>60문항</span><span><b>시험 시간</b>50분</span><span><b>시험 일자</b>${esc(ex.date)}</span></div>
      </div></header>`;
  }
  function renderQuestions() {
    const out = [];
    SHEETS.forEach((types, pi) => {
      let html = pi === 0 ? headerHTML() : '';
      for (const sec of SECTIONS.filter((s) => types.includes(s.types[0]))) {
        const qs = ex.questions.filter((q) => sec.types.includes(q.type));
        if (!qs.length) continue;
        const from = qs[0].no, to = qs[qs.length - 1].no;
        const cols = (sec.types[0] === 'read' || sec.types[0] === 'hunum') ? ' cols-2' : '';
        html += `<section class="psec" data-sec="${sec.short}">
          <h2 class="phead"><b>[${from}${to > from ? '~' + to : ''}]</b> ${esc(sec.desc)}</h2>
          ${bogiHTML(sec, qs)}
          <div class="qgrid${cols}">${qs.map(qHTML).join('')}</div></section>`;
      }
      out.push(`<article class="sheet">${html}<footer class="sheet-foot"><span>한자능력검정시험 7급Ⅱ · 제${ex.round}회 문제지</span><b>${pi + 1} / ${SHEETS.length}</b></footer></article>`);
    });
    $('#questions').innerHTML = out.join('');
  }

  function repaintQuestion(no) {
    const q = ex.questions[no - 1]; const el = $('#q' + no);
    if (!el) return;
    const tmp = document.createElement('div'); tmp.innerHTML = qHTML(q);
    el.replaceWith(tmp.firstElementChild);
    updateNav();
  }

  function renderNav() {
    $('#nav-grid').innerHTML = ex.questions.map((q) => `<button type="button" class="nav-btn" data-no="${q.no}" aria-label="${q.no}번 문항으로 이동">${q.no}</button>`).join('');
  }
  function updateNav() {
    const answered = Object.values(st.answers).filter(hasAnswer).length;
    $('#stat-progress').textContent = answered + '/' + TOTAL;
    $('#progress-fill').style.width = (answered / TOTAL * 100) + '%';
    $$('.nav-btn').forEach((b) => {
      const q = ex.questions[+b.dataset.no - 1]; const v = st.answers[q.no];
      b.className = 'nav-btn';
      if (locked(q)) b.classList.add(isCorrect(q, v) ? 'ok' : 'bad');
      else if (hasAnswer(v)) b.classList.add('done');
    });
  }

  function updateTimer() {
    const el = $('#stat-timer'); const rem = LIMIT - st.elapsed;
    el.textContent = fmtTime(rem);
    el.classList.toggle('over', rem < 0);
    el.classList.toggle('hidden-time', prefs.hideTimer);
    el.title = prefs.hideTimer ? '타이머 숨김 (눌러서 표시)' : '남은 시간 (50분) · 눌러서 숨기기';
  }
  function startTimer() {
    stopTimer();
    if (st.submitted) return;
    timerId = setInterval(() => {
      if (document.hidden || st.submitted) return;
      st.elapsed += 1; updateTimer();
      if (st.elapsed % 10 === 0) save();
    }, 1000);
  }
  function stopTimer() { clearInterval(timerId); timerId = null; }

  function openExam(round) {
    ex = EXAMS.find((e) => e.round === round);
    if (!ex) { location.hash = '#/'; return; }
    st = loadState(round);
    $('#home').hidden = true; $('#exam').hidden = false;
    $('#exam-title').textContent = `제 ${ex.round}회 7급Ⅱ`;
    $('#exam-date').textContent = ex.date + ' 시행';
    document.title = `제${ex.round}회 한자 7급Ⅱ 기출문제`;
    $('#opt-instant').checked = prefs.instant;
    $('#opt-wrong').checked = false; $('#questions').classList.remove('only-wrong');
    renderNav(); renderQuestions(); renderResult(); applySubmittedUI(); updateNav(); updateTimer(); startTimer();
    window.scrollTo(0, 0);
  }
  function closeExam() {
    save(); stopTimer(); ex = null; st = null;
    $('#exam').hidden = true; $('#home').hidden = false; $('#navigator').classList.remove('open');
    document.title = '한자능력검정 7급Ⅱ 기출문제 풀이';
    document.body.classList.remove('is-submitted');
    renderHome(); window.scrollTo(0, 0);
  }

  function gradeAll() {
    const per = {}; let correct = 0;
    for (const q of ex.questions) {
      const ok = isCorrect(q, st.answers[q.no]);
      if (ok) correct++;
      const sec = SECTIONS.find((s) => s.types.includes(q.type));
      per[sec.short] = per[sec.short] || { ok: 0, n: 0 }; per[sec.short].n++; if (ok) per[sec.short].ok++;
    }
    return { correct, per };
  }
  function renderResult() {
    const box = $('#result');
    if (!st.submitted) { box.hidden = true; return; }
    const { correct, per } = gradeAll(); const pass = correct >= PASS; const pct = Math.round(correct / TOTAL * 100);
    const mins = Math.floor(st.elapsed / 60);
    box.hidden = false;
    box.innerHTML = `
      <div class="score-ring" style="--p:${pct};--ringc:${pass ? 'var(--ok)' : 'var(--bad)'}"><div><b>${correct}</b><span>/ ${TOTAL}</span></div></div>
      <div>
        <h2 class="${pass ? 'pass' : 'fail'}">${pass ? '합격 기준을 넘었어요! 🎉' : `합격까지 ${PASS - correct}문항 더!`}</h2>
        <p>정답률 ${pct}% · 합격 기준 ${PASS}문항(70%) · 소요 ${mins}분${st.best != null ? ` · 최고 ${st.best}/${TOTAL}` : ''}</p>
        <div class="sec-scores">${SECTIONS.filter((s) => per[s.short]).map((s) => `<span>${s.short} <b>${per[s.short].ok}/${per[s.short].n}</b></span>`).join('')}</div>
        <div class="result-actions">
          <button class="btn btn-ghost btn-sm" type="button" data-act="only-wrong">틀린 문제만 보기</button>
          <button class="btn btn-ghost btn-sm" type="button" data-act="retry">다시 풀기</button>
          <button class="btn btn-ghost btn-sm" type="button" data-act="home">다른 회차 고르기</button>
        </div>
      </div>`;
  }
  function applySubmittedUI() {
    document.body.classList.toggle('is-submitted', st.submitted);
    $('#opt-wrong-wrap').hidden = !st.submitted;
    $('#btn-submit').hidden = st.submitted; $('#btn-submit-2').hidden = st.submitted;
    $('.exam-bottom').hidden = st.submitted;
    $('#opt-instant').closest('label').hidden = st.submitted;
  }

  async function submit() {
    const unanswered = ex.questions.filter((q) => !hasAnswer(st.answers[q.no])).length;
    const ok = await confirmDialog('제출할까요?', unanswered ? `아직 <b>${unanswered}문항</b>을 풀지 않았어요. 이대로 제출하면 오답 처리됩니다.` : '모든 문항에 답했어요. 제출하고 채점할까요?', '제출하고 채점');
    if (!ok) return;
    st.submitted = true;
    const { correct } = gradeAll(); st.score = correct;
    st.best = st.best == null ? correct : Math.max(st.best, correct);
    save(); stopTimer();
    renderQuestions(); renderResult(); applySubmittedUI(); updateNav();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function retry(ask) {
    if (ask) {
      const ok = await confirmDialog('처음부터 다시 풀까요?', '지금까지 입력한 답안과 시간이 지워집니다. (최고 점수 기록은 유지돼요)', '다시 풀기');
      if (!ok) return;
    }
    st = blankState(ex.round, st.best);
    save();
    $('#opt-wrong').checked = false; $('#questions').classList.remove('only-wrong');
    renderQuestions(); renderResult(); applySubmittedUI(); updateNav(); updateTimer(); startTimer();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function goTo(no) {
    const el = $('#q' + no); if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    const inp = $('.qinput:not(:disabled)', el); if (inp) setTimeout(() => inp.focus({ preventScroll: true }), 350);
    $('#navigator').classList.remove('open');
  }

  /* ---------- events ---------- */
  $('#exam-grid').addEventListener('click', (e) => {
    const b = e.target.closest('.exam-card'); if (b) location.hash = '#/exam/' + b.dataset.round;
  });
  $('#btn-random').addEventListener('click', () => {
    const pool = EXAMS.filter((x) => !loadState(x.round).submitted); const list = pool.length ? pool : EXAMS;
    location.hash = '#/exam/' + list[Math.floor(Math.random() * list.length)].round;
  });
  $('#btn-back').addEventListener('click', () => { location.hash = '#/'; });
  $('#btn-submit').addEventListener('click', submit);
  $('#btn-submit-2').addEventListener('click', submit);
  $('#btn-reset').addEventListener('click', () => retry(true));
  $('#fab-nav').addEventListener('click', () => $('#navigator').classList.toggle('open'));
  const toggleTimer = () => { prefs.hideTimer = !prefs.hideTimer; savePrefs(); updateTimer(); };
  $('#btn-timer-toggle').addEventListener('click', toggleTimer);
  $('#stat-timer').addEventListener('click', toggleTimer);
  $('#nav-grid').addEventListener('click', (e) => { const b = e.target.closest('.nav-btn'); if (b) goTo(+b.dataset.no); });
  $('#opt-instant').addEventListener('change', (e) => { prefs.instant = e.target.checked; savePrefs(); if (st) renderQuestions(); });
  $('#opt-wrong').addEventListener('change', (e) => {
    $('#questions').classList.toggle('only-wrong', e.target.checked);
    $$('#questions .psec').forEach((s) => { s.hidden = e.target.checked && !s.querySelector('.is-bad'); });
    $$('#questions .sheet').forEach((s) => { s.hidden = e.target.checked && !s.querySelector('.is-bad'); });
  });

  $('#result').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'retry') retry(false);
    else if (b.dataset.act === 'home') location.hash = '#/';
    else if (b.dataset.act === 'only-wrong') {
      const c = $('#opt-wrong'); c.checked = !c.checked; c.dispatchEvent(new Event('change'));
      $('#questions').scrollIntoView({ behavior: 'smooth' });
    }
  });

  const qs = $('#questions');
  qs.addEventListener('input', (e) => {
    const i = e.target.closest('.qinput'); if (!i) return;
    st.answers[+i.dataset.no] = i.value; saveSoon(); updateNav();
  });
  qs.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const card = b.closest('.q'); const q = ex.questions[+card.dataset.no - 1];
    if (b.dataset.act === 'pick') {
      if (locked(q)) return;
      const n = +b.dataset.n;
      if (Number(st.answers[q.no]) === n) delete st.answers[q.no]; else st.answers[q.no] = n;
      saveSoon();
      $$('.num', card).forEach((c) => { const on = Number(st.answers[q.no]) === +c.dataset.n; c.classList.toggle('sel', on); c.setAttribute('aria-checked', on); });
      updateNav();
    } else if (b.dataset.act === 'check') {
      if (!st.checked.includes(q.no)) st.checked.push(q.no);
      save(); repaintQuestion(q.no);
    }
  });
  qs.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
    const i = e.target.closest('.qinput'); if (!i) return;
    e.preventDefault();
    const q = ex.questions[+i.dataset.no - 1];
    if (prefs.instant && !locked(q)) { if (!st.checked.includes(q.no)) st.checked.push(q.no); save(); repaintQuestion(q.no); }
    const all = $$('.qinput:not(:disabled)'); const idx = all.indexOf(i);
    const next = all[idx + 1] || null;
    if (next) next.focus(); else if (!prefs.instant) i.blur();
  });

  window.addEventListener('pagehide', () => { if (st && dirty) save(); else if (st) save(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && st) save(); });

  /* ---------- routing ---------- */
  function route() {
    const m = location.hash.match(/^#\/exam\/(\d+)/);
    if (m) { if (st) { save(); stopTimer(); } openExam(+m[1]); }
    else if (ex) closeExam();
    else { renderHome(); }
  }
  window.addEventListener('hashchange', route);
  route();
})();
