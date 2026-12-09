/* =========================================================
   내 독서록 · READING LOG
   모든 기록은 이 기기의 localStorage('reading-log.v1')에만 저장됩니다.
   ========================================================= */
'use strict';

(function () {

  /* ── 상수 ─────────────────────────────────────────── */
  const LS_KEY = 'reading-log.v1';
  const MEDIA_LABEL = { paper: '종이', audio: '오디오', ebook: '전자' };
  const MEDIA_ORDER = ['paper', 'audio', 'ebook'];
  const GENRES = ['기독교·신학', '한국소설', '외국소설', '시·에세이', '인문·철학',
    '역사·사회·정치', '자기계발·경제', '가정·육아', '만화·그래픽노블', '기타'];
  const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

  /* 책등 색 — 파스텔 톤 */
  const SPINE_COLORS = ['#F19CB4', '#F2B27C', '#B9A7E6', '#A6D19B', '#8FBDE4',
    '#7FCBC4', '#EFAE9E', '#CBB08C', '#9FB4D8', '#E7A6C4'];
  /* 표지 없을 때 쓰는 그라데이션 */
  const COVER_GRADS = [
    ['#7C97C6', '#4B628C'], ['#C68C9C', '#955A69'], ['#8AA98C', '#5A7A5D'],
    ['#B58F63', '#87633B'], ['#8392AB', '#4F5F78'], ['#A188B3', '#6C4F7E'],
    ['#C2946C', '#8E643D'], ['#749FA4', '#456E73'], ['#9C8FA8', '#63566F']
  ];

  /* ── 작은 도구들 ──────────────────────────────────── */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const pad2 = (n) => String(n).padStart(2, '0');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  };
  const curYear = () => new Date().getFullYear();
  const curMonth = () => new Date().getMonth() + 1;

  function parseISO(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  const isISO = (s) => !!parseISO(s);

  function fmtShort(iso) {
    const d = parseISO(iso);
    return d ? `${d.getMonth() + 1}/${d.getDate()}` : '';
  }
  function fmtLong(iso) {
    const d = parseISO(iso);
    return d ? `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}. (${WEEKDAYS[d.getDay()]})` : '—';
  }
  function fmtFull(iso) {
    const d = parseISO(iso);
    return d ? `${d.getFullYear()}. ${pad2(d.getMonth() + 1)}. ${pad2(d.getDate())}` : '';
  }

  const uid = () => 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  /* ── 저장 ─────────────────────────────────────────── */
  function normalizeBook(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const title = String(raw.title == null ? '' : raw.title).trim().slice(0, 160);
    if (!title) return null;
    const rating = Math.max(0, Math.min(5, parseInt(raw.rating, 10) || 0));
    return {
      id: String(raw.id || uid()),
      title,
      author: String(raw.author || '').trim().slice(0, 120),
      publisher: String(raw.publisher || '').trim().slice(0, 120),
      cover: typeof raw.cover === 'string' ? raw.cover.slice(0, 900000) : '',
      media: MEDIA_LABEL[raw.media] ? raw.media : 'paper',
      genre: GENRES.indexOf(raw.genre) >= 0 ? raw.genre : '기타',
      finishedAt: isISO(raw.finishedAt) ? raw.finishedAt : todayISO(),
      rating,
      memo: String(raw.memo || '').slice(0, 500),
      createdAt: String(raw.createdAt || new Date().toISOString())
    };
  }

  function normalizeState(raw) {
    const s = { version: 1, books: [], prefs: { coverView: true, monthGroup: true } };
    if (raw && typeof raw === 'object') {
      if (Array.isArray(raw.books)) {
        s.books = raw.books.map(normalizeBook).filter(Boolean);
      }
      if (raw.prefs && typeof raw.prefs === 'object') {
        s.prefs.coverView = raw.prefs.coverView !== false;
        s.prefs.monthGroup = raw.prefs.monthGroup !== false;
      }
    }
    return s;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      return normalizeState(raw ? JSON.parse(raw) : null);
    } catch (e) {
      return normalizeState(null);
    }
  }

  let state = loadState();

  function persist() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      toast('저장 공간이 부족해요. 표지 사진을 줄이거나 백업 후 정리해 주세요.');
      return false;
    }
  }

  /* ── 화면 상태 ────────────────────────────────────── */
  const ui = { year: 'all', q: '', media: 'all', genre: 'all' };

  /* ── 모달 관리 ────────────────────────────────────── */
  const openStack = [];
  let savedScroll = 0;

  function lockScroll() {
    savedScroll = window.scrollY || window.pageYOffset || 0;
    document.body.style.top = `-${savedScroll}px`;
    document.body.classList.add('modal-open');
  }
  function unlockScroll() {
    document.body.classList.remove('modal-open');
    document.body.style.top = '';
    window.scrollTo(0, savedScroll);
  }

  let confirmResolve = null;

  function openModal(id) {
    const el = document.getElementById(id);
    if (!el || !el.hidden) return;
    el.hidden = false;
    openStack.push(id);
    if (openStack.length === 1) lockScroll();
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el || el.hidden) return;
    el.hidden = true;
    const i = openStack.lastIndexOf(id);
    if (i >= 0) openStack.splice(i, 1);
    if (!openStack.length) unlockScroll();
    if (id === 'confirmModal' && confirmResolve) {
      const r = confirmResolve;
      confirmResolve = null;
      r(false);
    }
  }

  function closeTop() {
    if (openStack.length) closeModal(openStack[openStack.length - 1]);
  }

  function askConfirm(title, text, okLabel, danger) {
    return new Promise((resolve) => {
      $('#confirmTitle').textContent = title;
      $('#confirmText').textContent = text;
      const ok = $('#confirmOk');
      ok.textContent = okLabel || '확인';
      ok.className = danger === false ? 'primary-btn' : 'danger-solid';
      confirmResolve = resolve;
      openModal('confirmModal');
    });
  }

  $('#confirmOk').addEventListener('click', () => {
    const r = confirmResolve;
    confirmResolve = null;
    closeModal('confirmModal');
    if (r) r(true);
  });
  $('#confirmCancel').addEventListener('click', () => closeModal('confirmModal'));

  /* ── 토스트 ───────────────────────────────────────── */
  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2300);
  }

  /* ── 통계 도우미 ──────────────────────────────────── */
  const yearOf = (b) => b.finishedAt.slice(0, 4);
  const yearsPresent = () => {
    const set = new Set(state.books.map(yearOf));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  };
  const byDateDesc = (a, b) =>
    b.finishedAt.localeCompare(a.finishedAt) || String(b.createdAt).localeCompare(String(a.createdAt));
  const byDateAsc = (a, b) =>
    a.finishedAt.localeCompare(b.finishedAt) || String(a.createdAt).localeCompare(String(b.createdAt));

  /* ── 머리말 ───────────────────────────────────────── */
  function renderHeader() {
    const total = state.books.length;
    $('#heroSub').textContent = `책장에 꽂힌 ${total}권의 기록`;
    $('#exlibrisCount').textContent = `${total}권`;

    const years = yearsPresent();
    const eyebrow = $('#heroEyebrow');
    if (!years.length) {
      eyebrow.textContent = 'READING LOG';
    } else {
      const first = years[years.length - 1];
      const last = years[0];
      eyebrow.textContent = first === last ? `READING LOG · ${first}` : `READING LOG · ${first} – ${last}`;
    }
  }

  /* ── 요약 카드 ────────────────────────────────────── */
  function renderStats() {
    const y = String(curYear());
    const months = curMonth();
    const thisYear = state.books.filter((b) => yearOf(b) === y);
    const total = state.books.length;

    $('#statYear').textContent = String(thisYear.length);
    $('#statYearSub').textContent = `${y}년 · ${months}개월`;

    $('#statTotal').textContent = String(total);
    const years = yearsPresent();
    $('#statTotalSub').textContent = years.length ? `${years[years.length - 1]}년부터` : '첫 책을 기다리는 중';

    const avg = thisYear.length / months;
    $('#statAvg').textContent = avg.toFixed(1);
    $('#statAvgSub').textContent = `올해 ${months}개월 기준`;

    const counts = { paper: 0, audio: 0, ebook: 0 };
    state.books.forEach((b) => { counts[b.media] += 1; });
    $('#mediaPaper').textContent = String(counts.paper);
    $('#mediaAudio').textContent = String(counts.audio);
    $('#mediaEbook').textContent = String(counts.ebook);
    $('#statMediaSub').textContent = `전체 ${total}권`;
  }

  /* ── 책장 ─────────────────────────────────────────── */
  const GHOST_HEIGHTS = [58, 76, 44, 88, 63, 81, 51, 70, 61, 84];

  function renderShelf() {
    const y = ui.year === 'all' ? String(curYear()) : ui.year;
    const list = state.books.filter((b) => yearOf(b) === y).sort(byDateAsc);
    const box = $('#shelfSpines');
    const note = $('#shelfNote');

    $('#shelfTitle').textContent = `${y}년의 책장`;
    $('#shelfCount').textContent = `${list.length}권`;

    if (!list.length) {
      box.innerHTML = GHOST_HEIGHTS.map((h) =>
        `<span class="spine is-ghost" style="height:${h}%" aria-hidden="true"></span>`
      ).join('');
      note.hidden = false;
      note.textContent = state.books.length
        ? `${y}년에 기록한 책이 아직 없어요. 다른 해를 골라 보세요.`
        : '아직 책장이 비어 있어요. 첫 책을 기록하면 여기에 한 권씩 꽂혀요.';
      return;
    }

    note.hidden = true;
    const shown = list.slice(0, 220);
    box.innerHTML = shown.map((b) => {
      const h = hash(b.id + 'h');
      const color = SPINE_COLORS[h % SPINE_COLORS.length];
      const height = 58 + (h % 33) + Math.round((b.rating || 0) * 1.4);
      return `<button type="button" class="spine" data-book-id="${esc(b.id)}"
        style="height:${Math.min(96, height)}%;background:${color}"
        title="${esc(b.title)} · ${fmtShort(b.finishedAt)}"
        aria-label="${esc(b.title)} 상세 보기"></button>`;
    }).join('');

    if (list.length > shown.length) {
      note.hidden = false;
      note.textContent = `책이 많아 앞의 ${shown.length}권만 보여 드려요 (전체 ${list.length}권).`;
    }
  }

  /* ── 연도 칩 ──────────────────────────────────────── */
  function renderChips() {
    const years = yearsPresent();
    if (ui.year !== 'all' && years.indexOf(ui.year) < 0) ui.year = 'all';

    const box = $('#yearChips');
    const parts = [`<button type="button" class="chip" data-year="all" aria-pressed="${ui.year === 'all'}">전체 <span class="chip-n">${state.books.length}</span></button>`];
    years.forEach((y) => {
      const n = state.books.filter((b) => yearOf(b) === y).length;
      parts.push(`<button type="button" class="chip" data-year="${y}" aria-pressed="${ui.year === y}">${y}년 <span class="chip-n">${n}</span></button>`);
    });
    box.innerHTML = parts.join('');
  }

  /* ── 장르 선택 ────────────────────────────────────── */
  function renderGenreSelect() {
    const counts = {};
    GENRES.forEach((g) => { counts[g] = 0; });
    state.books.forEach((b) => { counts[b.genre] = (counts[b.genre] || 0) + 1; });

    const sel = $('#genreSelect');
    const total = state.books.length;
    let html = `<option value="all">장르 전체${total ? ` (${total})` : ''}</option>`;
    GENRES.forEach((g) => {
      html += `<option value="${esc(g)}">${esc(g)}${counts[g] ? ` (${counts[g]})` : ''}</option>`;
    });
    sel.innerHTML = html;
    sel.value = ui.genre;

    const form = $('#fGenre');
    if (form) {
      form.innerHTML = GENRES.map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
    }
  }

  /* ── 표지 그리기 ──────────────────────────────────── */
  function coverHTML(book, extraClass) {
    const grad = COVER_GRADS[hash(book.id || book.title) % COVER_GRADS.length];
    const cls = 'cover' + (extraClass ? ' ' + extraClass : '');
    const data = `data-title="${esc(book.title)}" data-author="${esc(book.author || '')}" data-grad="${grad[0]}|${grad[1]}"`;
    if (book.cover) {
      return `<div class="${cls}" ${data}><img src="${esc(book.cover)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"><span class="cover-spine"></span></div>`;
    }
    return `<div class="${cls} cover-fallback" ${data} style="background:linear-gradient(150deg,${grad[0]},${grad[1]})">
      <span class="cf-rule"></span>
      <span class="cf-title">${esc(book.title)}</span>
      <span class="cf-author">${esc(book.author || '')}</span>
      <span class="cover-spine"></span>
    </div>`;
  }

  function markCoverFailed(img) {
    const holder = img.closest('.cover');
    if (!holder) return;
    const grad = (holder.dataset.grad || '#8392AB|#4F5F78').split('|');
    holder.classList.add('cover-fallback');
    holder.style.background = `linear-gradient(150deg,${grad[0]},${grad[1]})`;
    holder.innerHTML = `<span class="cf-rule"></span>
      <span class="cf-title">${esc(holder.dataset.title || '')}</span>
      <span class="cf-author">${esc(holder.dataset.author || '')}</span>
      <span class="cover-spine"></span>`;
  }

  function bindCoverFallbacks(root) {
    $$('.cover img', root).forEach((img) => {
      img.addEventListener('error', () => markCoverFailed(img), { once: true });
      if (img.complete && img.naturalWidth === 0) markCoverFailed(img);
    });
  }

  function starsHTML(rating) {
    if (!rating) return '';
    let out = '<span class="stars" aria-label="별점 ' + rating + '점">';
    for (let i = 1; i <= 5; i++) out += `<span class="${i <= rating ? '' : 'off'}">★</span>`;
    return out + '</span>';
  }

  /* ── 목록 ─────────────────────────────────────────── */
  function filtered() {
    const q = ui.q.trim().toLowerCase();
    return state.books.filter((b) => {
      if (ui.year !== 'all' && yearOf(b) !== ui.year) return false;
      if (ui.media !== 'all' && b.media !== ui.media) return false;
      if (ui.genre !== 'all' && b.genre !== ui.genre) return false;
      if (q) {
        const hay = `${b.title} ${b.author} ${b.publisher}`.toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    }).sort(byDateDesc);
  }

  function scopeLabel() {
    return ui.year === 'all' ? '전체' : `${ui.year}년`;
  }

  function gridHTML(items) {
    const single = ui.year !== 'all' || state.prefs.monthGroup;
    return `<div class="grid">` + items.map((b) => {
      const date = single ? fmtShort(b.finishedAt) : fmtFull(b.finishedAt);
      const media = b.media !== 'paper'
        ? `<span class="badge-media" data-media="${b.media}">${MEDIA_LABEL[b.media]}</span>`
        : '';
      return `<button type="button" class="book" data-book-id="${esc(b.id)}">
        ${coverHTML(b)}
        <span class="book-title">${esc(b.title)}</span>
        <span class="book-meta">${media}${media ? '<span class="dot"></span>' : ''}<span>${date}</span></span>
      </button>`;
    }).join('') + `</div>`;
  }

  function rowsHTML(items) {
    const single = ui.year !== 'all' || state.prefs.monthGroup;
    return `<div class="rows">` + items.map((b) => {
      const sub = [b.author, b.publisher].filter(Boolean).join(' · ') || '저자 없음';
      const date = single ? fmtShort(b.finishedAt) : fmtFull(b.finishedAt);
      return `<button type="button" class="row" data-book-id="${esc(b.id)}">
        ${coverHTML(b, 'row-cover')}
        <span class="row-main">
          <span class="row-title">${esc(b.title)}</span>
          <span class="row-sub">${esc(sub)}${b.media !== 'paper' ? ` · ${MEDIA_LABEL[b.media]}` : ''}</span>
        </span>
        <span class="row-side">
          <span class="row-date">${date}</span>
          ${starsHTML(b.rating)}
        </span>
      </button>`;
    }).join('') + `</div>`;
  }

  function blocksHTML(items) {
    const view = state.prefs.coverView ? gridHTML : rowsHTML;
    if (!state.prefs.monthGroup) return view(items);

    const groups = [];
    items.forEach((b) => {
      const key = b.finishedAt.slice(0, 7);
      const last = groups[groups.length - 1];
      if (last && last.key === key) last.items.push(b);
      else groups.push({ key, items: [b] });
    });

    return groups.map((g) => {
      const [y, m] = g.key.split('-');
      const label = ui.year === 'all' ? `${y}년 ${Number(m)}월` : `${Number(m)}월`;
      return `<div class="month-head"><strong>${label}</strong><span>${g.items.length}권</span></div>` + view(g.items);
    }).join('');
  }

  function emptyAllHTML() {
    return `<div class="empty">
      <div class="empty-mark" aria-hidden="true"><i></i><i></i><i></i></div>
      <p class="empty-title">아직 기록한 책이 없어요</p>
      <p class="empty-desc">읽은 책을 한 권씩 기록하면<br>올해의 책장과 통계가 채워져요.</p>
      <button type="button" class="empty-action" data-action="add">첫 책 기록하기</button>
    </div>`;
  }

  function emptyFilterHTML() {
    return `<div class="empty">
      <div class="empty-mark" aria-hidden="true"><i></i><i></i><i></i></div>
      <p class="empty-title">조건에 맞는 책이 없어요</p>
      <p class="empty-desc">검색어나 필터를 바꿔 보세요.</p>
      <button type="button" class="empty-action" data-action="reset">필터 초기화</button>
    </div>`;
  }

  function renderList() {
    const area = $('#listArea');
    const items = filtered();

    // 기록이 하나도 없으면 필터·플로팅 버튼은 숨긴다(빈 화면은 안내 카드의 버튼 하나로)
    $('#filterCard').hidden = state.books.length === 0;
    $('#addBtn').hidden = state.books.length === 0;

    if (!state.books.length) {
      area.innerHTML = emptyAllHTML();
      return;
    }
    if (!items.length) {
      area.innerHTML = emptyFilterHTML();
      return;
    }

    const audio = items.filter((b) => b.media === 'audio').length;
    const ebook = items.filter((b) => b.media === 'ebook').length;
    const aside = audio ? `오디오북 ${audio}권 포함` : (ebook ? `전자책 ${ebook}권 포함` : '');

    area.innerHTML = `<div class="list-head">
        <strong>${scopeLabel()} ${items.length}권</strong>
        <span>${aside}</span>
      </div>` + blocksHTML(items);

    bindCoverFallbacks(area);
  }

  function renderAll() {
    renderHeader();
    renderStats();
    renderChips();      // ui.year 유효성은 연도 칩이 먼저 정리한다
    renderShelf();
    renderGenreSelect();
    renderList();
  }

  /* ── 상세 보기 ────────────────────────────────────── */
  let detailId = null;

  function openDetail(id) {
    const b = state.books.find((x) => x.id === id);
    if (!b) return;
    detailId = id;

    const coverInner = b.cover
      ? `<div class="cover" data-title="${esc(b.title)}" data-author="${esc(b.author || '')}" data-grad="${(COVER_GRADS[hash(b.id) % COVER_GRADS.length]).join('|')}">
           <img src="${esc(b.cover)}" alt="" referrerpolicy="no-referrer"><span class="cover-spine"></span>
         </div>`
      : coverHTML(b);

    const facts = [
      ['출판사', b.publisher || '—'],
      ['매체', MEDIA_LABEL[b.media]],
      ['장르', b.genre],
      ['완독일', fmtLong(b.finishedAt)]
    ].map(([k, v]) => `<div class="fact"><span class="fact-label">${k}</span><span class="fact-value">${esc(v)}</span></div>`).join('');

    $('#detailBody').innerHTML = `
      <div class="detail-top">
        <div class="detail-cover">${coverInner}</div>
        <div class="detail-info">
          <h3 class="detail-book-title">${esc(b.title)}</h3>
          <p class="detail-line">${esc(b.author || '저자 미상')}</p>
          <div class="detail-tags">
            <span class="tag accent">${MEDIA_LABEL[b.media]}</span>
            <span class="tag">${esc(b.genre)}</span>
          </div>
          ${b.rating ? `<div class="detail-line" style="margin-top:10px">${starsHTML(b.rating)}</div>` : ''}
        </div>
      </div>
      <div class="detail-facts">${facts}</div>
      ${b.memo ? `<div class="detail-memo"><p class="memo-label">한줄 메모</p><p>${esc(b.memo)}</p></div>` : ''}
    `;

    bindCoverFallbacks($('#detailBody'));
    openModal('detailModal');
  }

  $('#editBtn').addEventListener('click', () => {
    const b = state.books.find((x) => x.id === detailId);
    if (!b) return;
    closeModal('detailModal');
    setTimeout(() => openAdd(b), 60);
  });

  $('#deleteBtn').addEventListener('click', async () => {
    const b = state.books.find((x) => x.id === detailId);
    if (!b) return;
    const ok = await askConfirm('책을 지울까요?', `「${b.title}」 기록을 이 기기에서 지웁니다. 되돌릴 수 없어요.`, '삭제');
    if (!ok) return;
    state.books = state.books.filter((x) => x.id !== b.id);
    persist();
    closeModal('detailModal');
    renderAll();
    toast('기록을 지웠어요');
  });

  /* ── 기록/수정 시트 ───────────────────────────────── */
  let editingId = null;
  let formMedia = 'paper';
  let formRating = 0;
  let draftCover = '';
  let lookupSeq = 0;

  function setFormMedia(m) {
    formMedia = MEDIA_LABEL[m] ? m : 'paper';
    $$('#fMedia button').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.media === formMedia));
    });
  }

  function setFormRating(n) {
    formRating = Math.max(0, Math.min(5, n || 0));
    $$('#fRating button').forEach((btn) => {
      btn.classList.toggle('on', Number(btn.dataset.rating) <= formRating);
    });
    $('#ratingClear').hidden = formRating === 0;
  }

  function renderCoverPreview() {
    const box = $('#coverPreview');
    if (draftCover) {
      box.innerHTML = `<img src="${esc(draftCover)}" alt="표지 미리보기" referrerpolicy="no-referrer">`;
      const img = box.querySelector('img');
      if (img) img.addEventListener('error', () => { draftCover = ''; renderCoverPreview(); }, { once: true });
    } else {
      box.innerHTML = '<span class="cover-preview-empty">표지<br>없음</span>';
    }
  }

  function showFormError(msg) {
    const el = $('#formError');
    el.textContent = msg;
    el.hidden = false;
  }
  function clearFormError() { $('#formError').hidden = true; }

  function openAdd(book) {
    editingId = book ? book.id : null;
    $('#addTitle').textContent = book ? '책 수정하기' : '책 기록하기';
    $('#saveBtn').textContent = book ? '수정 저장' : '저장하기';
    clearFormError();

    $('#fTitle').value = book ? book.title : '';
    $('#fAuthor').value = book ? book.author : '';
    $('#fPublisher').value = book ? book.publisher : '';
    $('#fGenre').value = book ? book.genre : '기타';
    $('#fDate').value = book ? book.finishedAt : todayISO();
    $('#fMemo').value = book ? book.memo : '';

    setFormMedia(book ? book.media : 'paper');
    setFormRating(book ? book.rating : 0);

    draftCover = book ? book.cover : '';
    renderCoverPreview();

    const results = $('#lookupResults');
    results.hidden = true;
    results.innerHTML = '';
    $('#lookupBtnLabel').textContent = '표지·정보 찾기';
    $('#lookupBtn').disabled = false;
    lookupSeq += 1;

    openModal('addSheet');
  }

  $('#fMedia').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-media]');
    if (!btn) return;
    setFormMedia(btn.dataset.media);
  });

  $('#fRating').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-rating]');
    if (!btn) return;
    const n = Number(btn.dataset.rating);
    setFormRating(formRating === n ? 0 : n);
  });
  $('#ratingClear').addEventListener('click', () => setFormRating(0));

  $('#coverClear').addEventListener('click', () => {
    draftCover = '';
    renderCoverPreview();
    $('#coverFile').value = '';
  });

  /* 사진 → 표지 (가로 520px, 용량 줄여 저장) */
  function fileToCover(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type)) { reject(new Error('이미지 파일이 아니에요')); return; }
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('파일을 읽지 못했어요'));
      fr.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('사진을 열지 못했어요'));
        img.onload = () => {
          const maxW = 520;
          const scale = Math.min(1, maxW / (img.width || maxW));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);

          let quality = 0.82;
          let out = c.toDataURL('image/jpeg', quality);
          while (out.length > 420000 && quality > 0.4) {
            quality -= 0.12;
            out = c.toDataURL('image/jpeg', quality);
          }
          resolve(out);
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  $('#coverFile').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      draftCover = await fileToCover(file);
      renderCoverPreview();
    } catch (err) {
      showFormError('사진을 표지로 넣지 못했어요. 다른 사진으로 해 보세요.');
    }
  });

  /* ── Google Books 표지·정보 찾기 ──────────────────── */
  function pickCover(links) {
    if (!links) return '';
    const raw = links.thumbnail || links.smallThumbnail || '';
    if (!raw) return '';
    return raw.replace(/^http:\/\//i, 'https://').replace(/&zoom=\d+/, '&zoom=1');
  }

  function toCandidate(item) {
    if (!item || !item.volumeInfo) return null;
    const v = item.volumeInfo;
    const title = String(v.title || '').trim();
    if (!title) return null;
    const sub = String(v.subtitle || '').trim();
    return {
      title: sub ? `${title} : ${sub}` : title,
      author: Array.isArray(v.authors) ? v.authors.join(', ') : '',
      publisher: String(v.publisher || '').trim(),
      year: String(v.publishedDate || '').slice(0, 4),
      cover: pickCover(v.imageLinks)
    };
  }

  function setLookupLoading(on) {
    const btn = $('#lookupBtn');
    btn.disabled = on;
    $('#lookupBtnLabel').textContent = on ? '찾는 중…' : '표지·정보 찾기';
  }

  async function doLookup() {
    const title = $('#fTitle').value.trim();
    const author = $('#fAuthor').value.trim();
    if (!title && !author) {
      showFormError('책 제목을 먼저 입력하면 표지와 정보를 찾아 드려요.');
      $('#fTitle').focus();
      return;
    }
    clearFormError();

    const results = $('#lookupResults');
    results.hidden = false;
    results.innerHTML = '<p class="lookup-note">인터넷에서 표지를 찾는 중…</p>';

    const seq = ++lookupSeq;
    setLookupLoading(true);

    const query = (title ? title : '') + (author ? ' ' + author : '');
    const url = 'https://www.googleapis.com/books/v1/volumes?q=' +
      encodeURIComponent(query.trim()) + '&maxResults=6&printType=books';

    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (seq !== lookupSeq) return;
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const items = (data.items || []).map(toCandidate).filter(Boolean);

      if (seq !== lookupSeq) return;
      if (!items.length) {
        results.innerHTML = '<p class="lookup-note">검색 결과가 없어요. 제목을 조금 다르게 찾아보거나, 제목·저자를 직접 입력하고 표지는 <b>사진 올리기</b>로 넣어 주세요.</p>';
        return;
      }

      results.innerHTML = items.map((c, i) => `
        <button type="button" class="lookup-item" data-idx="${i}">
          <span class="lookup-cover">${c.cover ? `<img src="${esc(c.cover)}" alt="" referrerpolicy="no-referrer">` : ''}</span>
          <span class="lookup-main">
            <span class="lookup-title">${esc(c.title)}</span>
            <span class="lookup-sub">${esc([c.author, c.publisher, c.year].filter(Boolean).join(' · ')) || '정보 없음'}</span>
          </span>
        </button>`).join('');

      results._items = items;
      $$('.lookup-item img', results).forEach((img) => {
        img.addEventListener('error', () => { img.style.visibility = 'hidden'; }, { once: true });
      });
    } catch (err) {
      if (seq !== lookupSeq) return;
      results.innerHTML = '<p class="lookup-note">인터넷에서 표지를 찾지 못했어요. 제목·저자를 직접 입력하거나 <b>사진 올리기</b>로 표지를 넣어 주세요.</p>';
    } finally {
      if (seq === lookupSeq) setLookupLoading(false);
    }
  }

  $('#lookupBtn').addEventListener('click', doLookup);

  $('#lookupResults').addEventListener('click', (e) => {
    const btn = e.target.closest('.lookup-item');
    if (!btn) return;
    const items = $('#lookupResults')._items || [];
    const c = items[Number(btn.dataset.idx)];
    if (!c) return;
    $('#fTitle').value = c.title;
    if (c.author) $('#fAuthor').value = c.author;
    if (c.publisher) $('#fPublisher').value = c.publisher;
    if (c.cover) {
      draftCover = c.cover;
      renderCoverPreview();
    }
    $$('.lookup-item', $('#lookupResults')).forEach((el) => el.setAttribute('aria-selected', String(el === btn)));
    clearFormError();
    toast('표지와 정보를 채웠어요');
  });

  $('#fTitle').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      doLookup();
    }
  });

  /* ── 저장 ─────────────────────────────────────────── */
  $('#bookForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFormError();

    const title = $('#fTitle').value.trim();
    if (!title) {
      showFormError('제목을 입력해 주세요.');
      $('#fTitle').focus();
      return;
    }

    const dateVal = $('#fDate').value;
    const book = {
      title,
      author: $('#fAuthor').value.trim(),
      publisher: $('#fPublisher').value.trim(),
      cover: draftCover,
      media: formMedia,
      genre: $('#fGenre').value || '기타',
      finishedAt: isISO(dateVal) ? dateVal : todayISO(),
      rating: formRating,
      memo: $('#fMemo').value.trim()
    };

    if (editingId) {
      const i = state.books.findIndex((x) => x.id === editingId);
      if (i >= 0) state.books[i] = Object.assign({}, state.books[i], book);
    } else {
      state.books.push(Object.assign({ id: uid(), createdAt: new Date().toISOString() }, book));
      if (ui.year !== 'all' && ui.year !== book.finishedAt.slice(0, 4)) ui.year = 'all';
    }

    const ok = persist();
    closeModal('addSheet');
    renderAll();
    toast(ok ? (editingId ? '수정했어요' : '책을 한 권 꽂았어요') : '기록은 화면에만 남아 있어요');
    editingId = null;
  });

  /* ── 필터 이벤트 ──────────────────────────────────── */
  $('#yearChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    ui.year = chip.dataset.year;
    renderChips();
    renderShelf();
    renderList();
  });

  let searchTimer = null;
  $('#searchInput').addEventListener('input', (e) => {
    ui.q = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(renderList, 90);
  });

  $('#mediaTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-media]');
    if (!btn) return;
    ui.media = btn.dataset.media;
    $$('#mediaTabs button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    renderList();
  });

  $('#genreSelect').addEventListener('change', (e) => {
    ui.genre = e.target.value;
    renderList();
  });

  $('#monthGroupToggle').addEventListener('change', (e) => {
    state.prefs.monthGroup = e.target.checked;
    persist();
    renderList();
  });

  $('#coverViewToggle').addEventListener('change', (e) => {
    state.prefs.coverView = e.target.checked;
    persist();
    renderList();
  });

  function resetFilters() {
    ui.q = '';
    ui.media = 'all';
    ui.genre = 'all';
    $('#searchInput').value = '';
    $('#genreSelect').value = 'all';
    $$('#mediaTabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.media === 'all')));
    renderList();
  }

  $('#listArea').addEventListener('click', (e) => {
    const action = e.target.closest('[data-action]');
    if (action) {
      if (action.dataset.action === 'add') openAdd(null);
      if (action.dataset.action === 'reset') resetFilters();
      return;
    }
    const card = e.target.closest('[data-book-id]');
    if (card) openDetail(card.dataset.bookId);
  });

  $('#shelfSpines').addEventListener('click', (e) => {
    const spine = e.target.closest('.spine[data-book-id]');
    if (spine) openDetail(spine.dataset.bookId);
  });

  $('#addBtn').addEventListener('click', () => openAdd(null));

  /* ── 백업 / 복원 ──────────────────────────────────── */
  function exportPayload() {
    return JSON.stringify({
      app: 'reading-log',
      version: 1,
      exportedAt: new Date().toISOString(),
      books: state.books,
      prefs: state.prefs
    }, null, 2);
  }

  function backupMsg(text, isError) {
    const el = $('#backupMsg');
    el.textContent = text;
    el.hidden = false;
    el.classList.toggle('is-error', !!isError);
  }

  $('#backupBtn').addEventListener('click', () => {
    const n = state.books.length;
    $('#exportDesc').textContent = n
      ? `지금까지의 기록 ${n}권을 JSON 파일로 내려받거나 클립보드에 복사해요.`
      : '아직 기록이 없어요. 백업 파일은 빈 기록으로 만들어져요.';
    $('#backupMsg').hidden = true;
    $('#importText').value = '';
    $('#importFile').value = '';
    openModal('backupModal');
  });

  $('#exportDownload').addEventListener('click', () => {
    try {
      const blob = new Blob([exportPayload()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `nae-dokseorok-${todayISO()}.json`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      backupMsg('파일로 내려받았어요. (아이폰은 파일 앱 → 다운로드에서 확인)');
    } catch (err) {
      backupMsg('파일을 만들지 못했어요. 복사하기를 이용해 주세요.', true);
    }
  });

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* 아래 예비 방법 */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) {
      return false;
    }
  }

  $('#exportCopy').addEventListener('click', async () => {
    const ok = await copyText(exportPayload());
    backupMsg(ok ? '클립보드에 복사했어요. 메모 앱에 붙여넣어 두세요.' : '복사하지 못했어요. 파일로 저장을 이용해 주세요.', !ok);
  });

  function readImport(text) {
    try {
      const data = JSON.parse(text);
      const incoming = Array.isArray(data) ? data : (data && data.books);
      if (!Array.isArray(incoming)) throw new Error('books 없음');
      const books = incoming.map(normalizeBook).filter(Boolean);
      if (!books.length) throw new Error('책 없음');
      return books;
    } catch (err) {
      return null;
    }
  }

  $('#importFile').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const fr = new FileReader();
    fr.onload = () => {
      $('#importText').value = String(fr.result || '');
      const books = readImport(String(fr.result || ''));
      backupMsg(books ? `백업 파일에서 ${books.length}권을 찾았어요. 아래 버튼으로 가져오세요.`
        : '이 파일에서는 독서록을 찾지 못했어요. 백업 JSON 파일인지 확인해 주세요.', !books);
    };
    fr.onerror = () => backupMsg('파일을 읽지 못했어요.', true);
    fr.readAsText(file);
  });

  async function applyImport(mode) {
    const text = $('#importText').value.trim();
    if (!text) {
      backupMsg('가져올 백업 내용이 없어요. 파일을 고르거나 JSON을 붙여넣어 주세요.', true);
      return;
    }
    const books = readImport(text);
    if (!books) {
      backupMsg('JSON 형식을 읽지 못했어요. 백업 파일을 그대로 붙여넣었는지 확인해 주세요.', true);
      return;
    }

    if (mode === 'replace' && state.books.length) {
      const ok = await askConfirm('전부 바꿀까요?',
        `지금 기록 ${state.books.length}권이 백업 파일의 ${books.length}권으로 바뀝니다.`,
        '바꾸기');
      if (!ok) return;
      state.books = books;
    } else if (mode === 'merge') {
      const ids = new Set(state.books.map((b) => b.id));
      const keys = new Set(state.books.map((b) => `${b.title}|${b.finishedAt}`));
      let added = 0;
      books.forEach((b) => {
        const key = `${b.title}|${b.finishedAt}`;
        if (ids.has(b.id) || keys.has(key)) return;
        state.books.push(b);
        ids.add(b.id);
        keys.add(key);
        added += 1;
      });
      if (!added) {
        backupMsg('이미 같은 기록이 모두 있어요. 새로 더한 책은 없습니다.', true);
        return;
      }
      const okMsg = `${added}권을 더했어요. (전체 ${state.books.length}권)`;
      persist();
      closeModal('backupModal');
      renderAll();
      toast(okMsg);
      return;
    }

    persist();
    closeModal('backupModal');
    renderAll();
    toast(`백업에서 ${books.length}권을 가져왔어요`);
  }

  $('#importReplace').addEventListener('click', () => applyImport('replace'));
  $('#importMerge').addEventListener('click', () => applyImport('merge'));

  /* ── 공통 닫기 ────────────────────────────────────── */
  document.addEventListener('click', (e) => {
    const closer = e.target.closest('[data-close]');
    if (!closer) return;
    const modal = closer.closest('.modal');
    if (modal) closeModal(modal.id);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openStack.length) {
      e.preventDefault();
      closeTop();
    }
  });

  /* ── 첫 화면 ──────────────────────────────────────── */
  function init() {
    $('#monthGroupToggle').checked = state.prefs.monthGroup;
    $('#coverViewToggle').checked = state.prefs.coverView;

    const tabs = [['all', '전체'], ['paper', '종이'], ['audio', '오디오'], ['ebook', '전자']];
    $('#mediaTabs').innerHTML = tabs.map(([k, label]) =>
      `<button type="button" data-media="${k}" aria-pressed="${k === 'all'}">${label}</button>`).join('');

    renderAll();

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  }

  init();

})();
