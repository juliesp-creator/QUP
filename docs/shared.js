// ============================================================
// 공통 로직 (오너만 수정): 상태, 하단 탭 바, 시트, 카드 렌더
// 각 화면 파일은 mountShell('탭id') 호출 후 renderPage()만 구현하면 된다.
// ============================================================

function loadState(key, fallback) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
}
function saveState(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch {} }

// 상태 (localStorage 키는 qup_ 로 시작)
let likes = loadState('qup_bw_likes', ['c1']);
let myFriends = loadState('qup_bw_my_friends', INITIAL_MY_FRIENDS);
let chats = loadState('qup_bw_chats', INITIAL_CHATS);
let sentCount = loadState('qup_bw_sent_count', 1);
let selectedCandidateId = null;
let selectedMyFriendId = null;

// ---------- 하단 탭 바 ----------
const TABS = [
  { id: 'home', href: 'index.html', label: '홈',
    icon: '<svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor"><path d="M8 1L1 7h2v7h4v-4h2v4h4V7h2L8 1z"/></svg>' },
  { id: 'feed', href: 'feed.html', label: '크루 픽',
    icon: '<svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor"><path d="M6 2a4 4 0 100 8 4 4 0 000-8zm0 2a2 2 0 110 4 2 2 0 010-4zm4.3 5.9l3.4 3.4-1.4 1.4-3.4-3.4 1.4-1.4z"/></svg>' },
  { id: 'likes', href: 'likes.html', label: '찜',
    icon: '<svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor"><path d="M4 2h3v1h2V2h3v1h2v4h-1v2h-2v2H9v2H7v-2H5V9H3V7H2V3h2V2z"/></svg>' },
  { id: 'my', href: 'my.html', label: '내 화살통',
    icon: '<svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor"><path d="M10 1h5v5h-2V4.4l-6.3 6.3-1.4-1.4L11.6 3H10V1zM2 4h5v2H4v6h6V9h2v5H2V4z"/></svg>' }
];

function mountShell(activeTab) {
  const nav = TABS.map(t => `
    <a class="nav-item ${t.id === activeTab ? 'active' : ''}" href="${t.href}">
      ${t.icon}<span>${t.label}</span>
      ${t.id === 'likes' ? '<span class="nav-badge" id="nav-likes-badge" style="display:none;">0</span>' : ''}
    </a>`).join('');

  document.body.insertAdjacentHTML('afterbegin', `
    <div class="app-shell">
      <header class="top-bar">
        <span class="brand-logo">Qup</span>
        <span class="crew-pill">크루 인증 ON</span>
      </header>
      <main class="main" id="app-main"></main>
      <nav class="bottom-nav">${nav}</nav>
    </div>

    <div class="sheet-backdrop" id="arrow-sheet">
      <div class="sheet">
        <div class="sheet-title"><span>화살 쏘기</span><button class="close-btn" onclick="closeSheet('arrow-sheet')">X</button></div>
        <div id="arrow-target-summary" style="font-size:13px; color:var(--muted); margin-bottom:10px;"></div>
        <span class="field-label">연결할 내 지인 선택</span>
        <div id="arrow-my-options"></div>
        <span class="field-label">상대 크루에게 전할 추천 메모</span>
        <input type="text" class="input" id="arrow-memo" placeholder="예: 둘 다 러닝 좋아하고 분당 거주라 잘 맞을 것 같아요" />
        <button class="btn btn-dark" style="width:100%; margin-top:14px;" onclick="submitArrow()">이 조합으로 화살 쏘기</button>
      </div>
    </div>

    <div class="sheet-backdrop" id="add-sheet">
      <div class="sheet">
        <div class="sheet-title"><span>내 화살통에 지인 추가</span><button class="close-btn" onclick="closeSheet('add-sheet')">X</button></div>
        <span class="field-label">별명 / 이니셜</span>
        <input type="text" class="input" id="new-name" placeholder="예: 민수 (대학 동기)" />
        <span class="field-label">나이 · 성별 · 활동 지역</span>
        <input type="text" class="input" id="new-meta" placeholder="예: 31세 · 남성 · 판교·분당" />
        <span class="field-label">직업군</span>
        <input type="text" class="input" id="new-job" placeholder="예: IT 프로덕트 디자이너" />
        <span class="field-label">크루 보증 한줄평</span>
        <input type="text" class="input" id="new-quote" placeholder="예: 웃음 코드 잘 맞고 약속 시간 칼같이 지키는 8년 지기" />
        <button class="btn btn-dark" style="width:100%; margin-top:14px;" onclick="submitNewFriend()">등록 완료</button>
      </div>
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

function closeSheet(id) { document.getElementById(id).classList.remove('open'); }

// ---------- 찜 ----------
function toggleLike(id) {
  if (likes.includes(id)) { likes = likes.filter(x => x !== id); showToast('찜 목록에서 뺐어요'); }
  else { likes.push(id); showToast('찜 목록에 담았어요'); }
  saveState('qup_bw_likes', likes);
  rerender();
}

// ---------- 화살 쏘기 ----------
function openArrowSheet(candidateId) {
  selectedCandidateId = candidateId;
  const c = INITIAL_CANDIDATES.find(x => x.id === candidateId);
  document.getElementById('arrow-target-summary').innerHTML = `받는 측: <strong>${c.name}</strong> [${c.crew}]`;
  if (!myFriends.length) { showToast('먼저 내 지인을 1명 이상 등록해 주세요'); return; }
  selectedMyFriendId = myFriends[0].id;
  renderArrowOptions();
  document.getElementById('arrow-memo').value = '';
  document.getElementById('arrow-sheet').classList.add('open');
}

function renderArrowOptions() {
  document.getElementById('arrow-my-options').innerHTML = myFriends.map(m => `
    <div class="select-option ${m.id === selectedMyFriendId ? 'selected' : ''}" onclick="selectMyFriend('${m.id}')">
      <div>
        <div style="font-weight:700;">${m.name}</div>
        <div style="font-size:12px; opacity:0.75;">${m.meta} · ${m.job}</div>
      </div>
      <span style="font-family:var(--font-pixel); font-size:11.5px;">${m.id === selectedMyFriendId ? '선택됨' : '선택'}</span>
    </div>`).join('');
}
function selectMyFriend(id) { selectedMyFriendId = id; renderArrowOptions(); }

function submitArrow() {
  const c = INITIAL_CANDIDATES.find(x => x.id === selectedCandidateId);
  const m = myFriends.find(x => x.id === selectedMyFriendId);
  const memo = document.getElementById('arrow-memo').value.trim() || '둘이 취향이랑 생활권이 잘 맞을 것 같아 추천해요!';
  sentCount += 1;
  saveState('qup_bw_sent_count', sentCount);
  chats.unshift({
    id: 'ch_' + Date.now(),
    partnerCrew: c.crew.replace(' 보증', ''),
    pairLabel: `${m.name.split(' ')[0]} ↔ ${c.name.split(' ')[0]}`,
    messages: [
      { from: 'mine', text: `[화살 메모] ${memo}` },
      { from: 'other', text: '메모 감사해요! 지인한테 전달해 보고 바로 답 드릴게요.' }
    ]
  });
  saveState('qup_bw_chats', chats);
  sessionStorage.setItem('qup_flash', '화살을 쐈어요');
  location.href = 'my.html';
}

// ---------- 지인 등록 ----------
function openAddFriendSheet() {
  ['new-name', 'new-meta', 'new-job', 'new-quote'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('add-sheet').classList.add('open');
}

function submitNewFriend() {
  const name = document.getElementById('new-name').value.trim();
  const meta = document.getElementById('new-meta').value.trim();
  const job = document.getElementById('new-job').value.trim();
  const quote = document.getElementById('new-quote').value.trim();
  if (!name || !quote) { showToast('별명과 보증 한줄평은 꼭 적어주세요'); return; }
  myFriends.unshift({ id: 'm_' + Date.now(), name, meta: meta || '30세 · 서울', job: job || '직장인', quote, status: '탐색 중' });
  saveState('qup_bw_my_friends', myFriends);
  closeSheet('add-sheet');
  showToast('내 화살통에 지인이 등록됐어요');
  rerender();
}

// ---------- 채팅 ----------
function sendChatMsg(chatId) {
  const input = document.getElementById('chat-input-' + chatId);
  const text = input.value.trim();
  if (!text) return;
  const target = chats.find(c => c.id === chatId);
  if (!target) return;
  target.messages.push({ from: 'mine', text });
  saveState('qup_bw_chats', chats);
  rerender();
}

// ---------- 크루 픽 카드 (여러 화면에서 공통 사용) ----------
function cardHtml(c) {
  const isLiked = likes.includes(c.id);
  return `
    <article class="pixel-card">
      <div class="card-top">
        <div class="pixel-avatar">
          <img src="${AVATARS[c.crewLv]}" alt="Lv.${c.crewLv} 주선자 캐릭터" />
          <span class="avatar-tag">Lv.${c.crewLv}</span>
        </div>
        <div class="card-meta">
          <div class="badge-row"><span class="pixel-badge dark">케미 ${c.chemi}%</span></div>
          <h3 class="card-title">${c.name} · ${c.age}세</h3>
          <div class="card-sub">${c.job} · ${c.region}</div>
        </div>
      </div>
      <div style="margin-top:10px;"><span class="pixel-badge gray">[${c.crew}]</span></div>
      <div class="quote-box">${c.quote}</div>
      <div class="tags-row">
        ${c.tags.map(t => `<span class="tag">#${t}</span>`).join('')}
        <span class="tag">사진은 매칭 후 공개</span>
      </div>
      <div class="card-actions">
        <button class="btn ${isLiked ? 'btn-liked' : ''}" onclick="toggleLike('${c.id}')">${isLiked ? '찜 완료' : '찜하기'}</button>
        <button class="btn btn-dark" onclick="openArrowSheet('${c.id}')">화살 쏘기</button>
      </div>
    </article>`;
}
