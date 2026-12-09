// ============================================================
// 공통 로직 (오너만 수정): 상태, 상단 바, 하단 탭 바, 토스트, 상태 뱃지
// 화면 파일은 mountShell('탭id') 호출 후 renderPage()만 구현하면 된다.
//
// 담당별 모듈 (각자 자기 파일만 수정):
//   card.js         탐색/찜 카드 렌더 (millie.on)
//   arrow.js        화살 쏘기 3단계 시트 (millie.on)
//   friend-form.js  새 지인 등록 폼 (ley.im)
// ============================================================

function loadState(key, fallback) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
}
function saveState(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch {} }

// 상태 (localStorage 키는 qup_ 로 시작)
let likes = loadState('qup_bw_likes', ['c1']);
let myFriends = loadState('qup_bw_my_friends', INITIAL_MY_FRIENDS);
let chats = loadState('qup_bw_chats', INITIAL_CHATS);
let sentCount = loadState('qup_bw_sent_count', 3);

// ---------- 하단 탭 바 (홈 · 탐색 · 찜 · 내 지인) ----------
const TABS = [
  { id: 'home', href: 'index.html', label: '홈',
    icon: '<svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor"><path d="M8 1L1 7h2v7h4v-4h2v4h4V7h2L8 1z"/></svg>' },
  { id: 'feed', href: 'feed.html', label: '탐색',
    icon: '<svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor"><path d="M6 2a4 4 0 100 8 4 4 0 000-8zm0 2a2 2 0 110 4 2 2 0 010-4zm4.3 5.9l3.4 3.4-1.4 1.4-3.4-3.4 1.4-1.4z"/></svg>' },
  { id: 'likes', href: 'likes.html', label: '찜',
    icon: '<svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor"><path d="M4 2h3v1h2V2h3v1h2v4h-1v2h-2v2H9v2H7v-2H5V9H3V7H2V3h2V2z"/></svg>' },
  { id: 'my', href: 'my.html', label: '내 지인',
    icon: '<svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor"><path d="M10 1h5v5h-2V4.4l-6.3 6.3-1.4-1.4L11.6 3H10V1zM2 4h5v2H4v6h6V9h2v5H2V4z"/></svg>' }
];

// 알림 아이콘을 눌렀을 때 동작 (기본: 채팅으로 이동). 홈(index.html)에서 같은 이름의 함수로 덮어쓴다.
function onBellClick() { location.href = 'chat.html'; }

// opts.bell = true 이면 상단 오른쪽에 알림 아이콘(도착한 화살) 표시 → chat.html
function mountShell(activeTab, opts = {}) {
  const nav = TABS.map(t => `
    <a class="nav-item ${t.id === activeTab ? 'active' : ''}" href="${t.href}">
      ${t.icon}<span>${t.label}</span>
      ${t.id === 'likes' ? '<span class="nav-badge" id="nav-likes-badge" style="display:none;">0</span>' : ''}
    </a>`).join('');

  const right = opts.bell
    ? `<button class="bell" onclick="onBellClick()" aria-label="도착한 화살">
         <svg width="22" height="22" viewBox="0 0 16 16" fill="currentColor"><path d="M7 1h2v1h2v1h1v5h1v2h1v2H2v-2h1V8h1V3h1V2h2V1zM6 13h4v1h-1v1H7v-1H6v-1z"/></svg>
         <span class="bell-badge">${ARROWS_RECEIVED}</span>
       </button>`
    : '<span class="crew-pill">크루 인증 ON</span>';

  document.body.insertAdjacentHTML('afterbegin', `
    <div class="app-shell">
      <header class="top-bar">
        <span class="brand-logo">Qup</span>
        ${right}
      </header>
      <main class="main" id="app-main"></main>
      <nav class="bottom-nav">${nav}</nav>
    </div>
    <div class="toast" id="toast"></div>`);

  const flash = sessionStorage.getItem('qup_flash');
  if (flash) { sessionStorage.removeItem('qup_flash'); setTimeout(() => showToast(flash), 150); }
  updateBadge();
}

function updateBadge() {
  const badge = document.getElementById('nav-likes-badge');
  if (!badge) return;
  const n = INITIAL_CANDIDATES.filter(c => likes.includes(c.id)).length;
  badge.textContent = n;
  badge.style.display = n > 0 ? 'flex' : 'none';
}

function rerender() {
  if (typeof renderPage === 'function') renderPage();
  updateBadge();
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function closeSheet(id) { const el = document.getElementById(id); if (el) el.classList.remove('open'); }

// 찜 토글 (탐색/찜 카드에서 공용)
function toggleLike(id) {
  if (likes.includes(id)) { likes = likes.filter(x => x !== id); showToast('찜 목록에서 뺐어요'); }
  else { likes.push(id); showToast('찜 목록에 담았어요'); }
  saveState('qup_bw_likes', likes);
  rerender();
}

// 상태 뱃지 (STATUSES 4종 · 탐색 카드와 내 지인 카드에서 공용)
function statusBadge(status) {
  const cls = { '탐색 중': 'gray', '화살 도착': '', '주선자 조율 중': 'dark', '소개 성사': 'dark' }[status];
  return `<span class="pixel-badge ${cls === undefined ? 'gray' : cls}">${status}</span>`;
}
