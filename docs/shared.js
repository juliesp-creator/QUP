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
    icon: '<svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor"><path d="M8 1L1 7h2v7h4v-4h2v4h4V7h2L8 1z"/></svg>',
    softIcon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 10.8 12 3.5l8.5 7.3"/><path d="M5.5 9.6V20h4.5v-5.5h4V20h4.5V9.6"/></svg>' },
  { id: 'feed', href: 'feed.html', label: '탐색',
    icon: '<svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor"><path d="M6 2a4 4 0 100 8 4 4 0 000-8zm0 2a2 2 0 110 4 2 2 0 010-4zm4.3 5.9l3.4 3.4-1.4 1.4-3.4-3.4 1.4-1.4z"/></svg>',
    softIcon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>' },
  { id: 'likes', href: 'likes.html', label: '찜',
    icon: '<svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor"><path d="M4 2h3v1h2V2h3v1h2v4h-1v2h-2v2H9v2H7v-2H5V9H3V7H2V3h2V2z"/></svg>',
    softIcon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/></svg>' },
  { id: 'my', href: 'my.html', label: '내 지인',
    icon: '<svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor"><path d="M10 1h5v5h-2V4.4l-6.3 6.3-1.4-1.4L11.6 3H10V1zM2 4h5v2H4v6h6V9h2v5H2V4z"/></svg>',
    softIcon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8.5" r="3.5"/><path d="M2.8 20c0-3.5 2.8-5.8 6.2-5.8s6.2 2.3 6.2 5.8"/><circle cx="17.2" cy="9.5" r="2.6"/><path d="M17.4 14.4c2.5.1 4 1.9 4 4.6"/></svg>' }
];

// 알림 아이콘(소식통)을 눌렀을 때 동작 (기본: 채팅으로 이동). 홈(index.html)에서 같은 이름의 함수로 덮어쓴다.
function onBellClick() { location.href = 'chat.html'; }

// opts.bell = true 이면 상단 오른쪽에 알림 아이콘(도착한 화살) 표시 → chat.html
// 서버(크루 로그인)로 연동한 상태의 큐피드 레벨 — 현재는 베테랑(Lv.4)으로 고정. 로그인 전에는 null이라 기존 계산을 그대로 쓴다.
const SERVER_CUPID_LEVEL = 4;
function serverCupidLevel() {
  if (localStorage.getItem('qup_demo') === '1') return SERVER_CUPID_LEVEL;   // 시연 모드: 베테랑 춘식이로 보여 준다
  return (typeof loadState === 'function' && loadState('qup_auth_token', null) && loadState('qup_auth_user', null)) ? SERVER_CUPID_LEVEL : null;
}

function mountShell(activeTab, opts = {}) {
  if (localStorage.getItem('qup_demo') === '1') document.body.classList.add('demo');   // 시연 녹화용: 샘플 안내 문구를 숨긴다
  const nav = TABS.map(t => `
    <a class="nav-item ${t.id === activeTab ? 'active' : ''}" href="${t.href}">
      ${opts.soft ? t.softIcon : t.icon}<span>${t.label}</span>
      ${t.id === 'likes' ? '<span class="nav-badge" id="nav-likes-badge" style="display:none;">0</span>' : ''}
    </a>`).join('');

  const BELL_SOFT = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.6 2H4.4L6 16.5z"/><path d="M10 21.2h4"/></svg>';
  const BELL_PIXEL = '<svg width="22" height="22" viewBox="0 0 16 16" fill="currentColor"><path d="M7 1h2v1h2v1h1v5h1v2h1v2H2v-2h1V8h1V3h1V2h2V1zM6 13h4v1h-1v1H7v-1H6v-1z"/></svg>';
  // opts.chat: 알림(소식통) 옆에 주선자 채팅 바로가기 (안 읽은 메시지 수 표시)
  // 로그인(서버) 상태에서는 이 기기에 남은 샘플 채팅이 아니라 서버 기준으로 홈이 계산해 채운다
  const chatUnread = opts.chat && !localStorage.getItem('qup_auth_token') ? (loadState('qup_bw_chats', []) || []).reduce((n, c) => n + ((c.flow && c.flow.unread) || 0), 0) : 0;
  const CHAT_ICON = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 0 1-11.7 7.1L4 20l1-3.9A8 8 0 1 1 20 12z"/><path d="M9 11.5h6M9 14.5h3.5"/></svg>';
  const chatBtn = opts.chat
    ? `<button class="bell chat-btn" onclick="location.href='chat.html'" aria-label="주선자 채팅">${CHAT_ICON}<span class="bell-badge" id="chat-badge" style="${chatUnread ? '' : 'display:none;'}">${chatUnread || 0}</span></button>`
    : '';
  const right = opts.bell
    ? `<span class="top-actions">${chatBtn}<button class="bell" onclick="onBellClick()" aria-label="소식통">
         ${opts.soft ? BELL_SOFT : BELL_PIXEL}
         <span class="bell-badge" id="bell-badge" style="display:none;">0</span>
       </button></span>`
    : '<span class="crew-pill">크루 인증 ON</span>';
  // opts.mascot: 앱 이름 옆에 춘식이 / opts.soft: 부드러운 테마(soft.css) 사용
  const logo = `<span class="brand-logo"><img class="brand-wordmark" src="qup-logo.png" alt="Qup" /></span>`;
  if (opts.soft) {
    document.body.classList.add('soft');
    if (!document.querySelector('link[href="soft.css"]')) {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'soft.css'; document.head.appendChild(l);
    }
  }

  document.body.insertAdjacentHTML('afterbegin', `
    <div class="app-shell">
      <header class="top-bar">
        ${logo}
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

// ------------------------------------------------------------
// profileOf(p) — 프로필 읽기용 변환 도우미 (julie.sp)
// 옛 이름(region/tags/quote/meta/crew)과 기준 이름(residence/hobbies/comment/voucher)을
// 둘 다 읽어서, 두 이름이 모두 채워진 새 객체를 돌려준다. 원본은 바꾸지 않는다.
// 화면에서는 `const p = profileOf(c)` 로 한 번 감싸고 p.residence, p.hobbies, p.comment 로 읽으면
// 데이터 필드 이름이 바뀌거나 폼으로 새로 등록한 지인이 섞여도 깨지지 않는다.
// ------------------------------------------------------------
function profileOf(p) {
  p = p || {};
  const meta = String(p.meta || '');                       // '29세 · 여성 · 서울 송파'
  const crew = String(p.crew || '').match(/^(\S+)\s+(\S+)\s+크루/);   // '카카오모빌리티 jay.pl 크루 보증'
  const residence = p.residence ?? p.region ?? (meta.split(' · ').slice(2).join(' ').trim() || '');
  const hobbies = Array.isArray(p.hobbies) ? p.hobbies : (Array.isArray(p.tags) ? p.tags : []);
  const comment = p.comment ?? p.quote ?? '';
  return {
    ...p,
    age: p.age ?? (Number((meta.match(/(\d+)\s*세/) || [])[1]) || undefined),
    gender: p.gender ?? (meta.match(/여성|남성/) || [])[0] ?? '',
    residence, region: p.region ?? residence,
    hobbies, tags: Array.isArray(p.tags) ? p.tags : hobbies,
    comment, quote: p.quote ?? comment,
    idealType: p.idealType ?? p.ideal ?? '',
    photos: Array.isArray(p.photos) ? p.photos : (p.photo ? [p.photo] : []),
    smoking: p.smoking || '비공개', drinking: p.drinking || '비공개', religion: p.religion || '비공개',
    voucher: p.voucher ?? { team: crew ? crew[1] : '', name: crew ? crew[2] : '', level: p.crewLv ?? 1 }
  };
}

// ------------------------------------------------------------
// profilePhotoHtml(p, alt) — 지인(매물) 대표 사진. 사진이 없으면 안내용 기본 이미지를 보여 준다.
// 카드의 대표 이미지는 주선자 캐릭터가 아니라 이 사진이다. (julie.sp)
// ------------------------------------------------------------
function profilePhotoHtml(p, alt) {
  const photos = (profileOf(p).photos || []).filter(Boolean);
  if (photos.length) {
    return `<img src="${String(photos[0]).replace(/"/g, '&quot;')}" alt="${alt || '대표 사진'}" loading="lazy" style="image-rendering:auto;" />`;
  }
  return `<span class="photo-empty" role="img" aria-label="사진 준비 중">
    <svg viewBox="0 0 48 48" width="46%" fill="currentColor" aria-hidden="true"><circle cx="24" cy="18" r="8.5"/><path d="M7 44c0-9.6 7.6-15.5 17-15.5S41 34.4 41 44z"/></svg>
  </span>`;
}

// ------------------------------------------------------------
// voucherHtml(v) — 보증 표시. 공동체(회사)와 LDAP 아이디를 따로 보여 준다. (julie.sp)
//   v = { team: 공동체, name: LDAP 아이디 }  →  [카카오모빌리티]  jay.pl 크루 보증
// ------------------------------------------------------------
function voucherHtml(v) {
  const x = (t) => String(t || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  v = v || {};
  return `<span class="vt">${v.team ? `<span class="vt-co">${x(v.team)}</span>` : ''}<span class="vt-who">${v.name ? `<b>${x(v.name)}</b> ` : ''}크루 보증</span></span>`;
}
