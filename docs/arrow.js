// ============================================================
// 화살 쏘기 3단계 시트 + 화살 기록 — 담당: millie.on
//   (1) 내 지인 중 연결할 1명 선택  (2) "왜 어울리는지" 한 줄 메모  (3) [화살 쏘기] 전송
// index.html, feed.html, likes.html 에서 openArrowSheet('후보id'[, '내 지인id'])로 연다.
// 전송하면 상대 크루와의 1:1 채팅방이 열린다(chat.html).
//
// 화살 상태: CUPID_REVIEW(상대 주선자 확인 중) → CUPID_DECLINED(주선자 거절, 주선자끼리만 앎)
//           → WAITING(당사자 응답 대기, 7일) → MATCHED / DECLINED / EXPIRED
// 같은 조합(내 지인 ↔ 상대)에는 결과와 상관없이 다시 쏠 수 없다.
//
// 크루 로그인 상태(서버 모드): 화살은 서버(QupApi.sendArrow / sentArrows / receivedArrows / reviewArrow, ley.im)에 저장하고,
// 이 기기에는 마지막으로 받은 목록만 캐시한다. 상태 변화·7일 기한·재제안 금지·결과 공개는 서버가 정한다.
// 로그아웃 상태(목업 모드): 지금처럼 이 기기(localStorage)에만 저장하고 invite.html 시뮬레이션으로 상태를 바꾼다.
// ============================================================

let selectedCandidateId = null;
let selectedMyFriendId = null;

const RESPONSE_DAYS = 7;
const MEMO_MAX = 100;

// ---------- 계정별 저장 ----------
// 크루 로그인(qup-api.js, ley.im)을 하면 내 지인 목록이 서버 목록(서버 id)으로 바뀐다.
// 찜·화살을 계정마다 따로 저장해서, 로그인·로그아웃으로 지인 id가 바뀌어도 섞이거나 '삭제된 지인'으로 잘못 잡히지 않게 한다.
// (qup-api.js가 없는 화면에서도 같은 계정을 보도록 로그인 정보는 localStorage에서 직접 읽는다)
function crewLoggedIn() { return !!(loadState('qup_auth_token', null) && loadState('qup_auth_user', null)); }
function millieKey(base) {
  const u = loadState('qup_auth_user', null);
  return crewLoggedIn() ? `${base}:u:${u.id ?? u.email}` : base;
}

// 서버 모드: 크루 로그인을 했고 서버 연결 코드(qup-api.js)를 불러온 화면
function serverMode() { return typeof QupApi !== 'undefined' && QupApi.loggedIn && crewLoggedIn(); }

let arrows = loadState(millieKey('qup_millie_arrows'), []);
function saveArrows() { saveState(millieKey('qup_millie_arrows'), arrows); }
// 내 지인에게 온 화살 (서버 모드에서만): 상대 크루가 쏜 화살을 내가 확인(OK/거절)한다
let receivedArrows = loadState(millieKey('qup_millie_received'), []);
function saveReceived() { saveState(millieKey('qup_millie_received'), receivedArrows); }

// ---------- 탐색 후보 ----------
// 크루 로그인 상태면 서버에 등록된 다른 크루의 지인(QupApi.allProfiles)을 쓰고, 아니면 data.js 목업을 쓴다.
// 서버 목록은 탐색 화면을 열 때 refreshCandidates()로 받아 이 계정 저장소에 캐시한다.
const SERVER_CANDS_KEY = 'qup_millie_server_cands';
function serverCandidates() {
  const cache = loadState(millieKey(SERVER_CANDS_KEY), null);
  return crewLoggedIn() && cache && Array.isArray(cache.list) ? cache.list : null;
}
function candidates() { return serverCandidates() || INITIAL_CANDIDATES; }
// id로 찾기: 서버 후보 → 목업 순서 (홈 화면은 아직 목업 후보 id로 화살 시트를 연다)
function findCandidate(id) {
  return (serverCandidates() || []).find((x) => x.id === id) || INITIAL_CANDIDATES.find((x) => x.id === id);
}

function areaOf(residence) {
  const r = String(residence || '').trim();
  if (/판교|분당/.test(r)) return '판교·분당';
  return r.split(/\s+/)[0] || '';
}

// 서버 프로필을 탐색 카드가 읽는 모양으로 맞춘다.
// 보증 주선자 필드 이름은 서버 응답 확정 전이라 voucher / owner / owner* 순서로 찾아 본다.
function fromServerProfile(p) {
  const o = p.owner || p.crew_owner || {};
  const voucher = p.voucher || {
    team: o.team ?? p.ownerTeam ?? '',
    name: o.name ?? p.ownerName ?? '',
    level: o.level ?? p.ownerLevel ?? 1,
  };
  const label = [voucher.team, voucher.name].filter(Boolean).join(' ');
  return {
    ...p,
    id: String(p.id),
    voucher,
    crew: label ? `${label} 크루 보증` : '크루 보증',
    crewLv: voucher.level || 1,
    status: p.status || '탐색 중',
    // 활동 지역 필터용 권역: 서버에는 거주지(residence)만 있어서 큰 권역으로 묶는다
    region: p.region || areaOf(p.residence),
    // 매력 태그(tags)는 서버에 아직 없다 → profileOf()가 취미(hobbies)로 채운다
    photos: Array.isArray(p.photos) ? p.photos : [],
  };
}

// 서버에서 탐색 후보를 받아 캐시한다. 바뀐 게 있으면 true.
// 내 지인은 뺀다: 서버의 mine(내가 등록한 지인인지)으로 거르고, 없으면 ownerId, 그것도 없으면 내 지인 id로 거른다.
async function refreshCandidates() {
  if (typeof QupApi === 'undefined' || !QupApi.loggedIn) return false;
  const me = QupApi.user || {};
  const myId = me.id ?? me.email;
  const mine = new Set(myFriends.map((m) => String(m.id)));
  const all = await QupApi.allProfiles();
  const list = (all || [])
    .filter((p) => (typeof p.mine === 'boolean' ? !p.mine
      : p.ownerId != null ? String(p.ownerId) !== String(myId) : !mine.has(String(p.id))))
    .map(fromServerProfile);
  const before = JSON.stringify(serverCandidates());
  saveState(millieKey(SERVER_CANDS_KEY), { list, at: Date.now() });
  return JSON.stringify(list) !== before;
}

// ---------- 서버 화살 ----------
// 서버 화살: { id, fromProfileId, toProfileId, from, to, fromDeleted, toDeleted, memo, status, result, createdAt, reviewedAt, expiresAt, decidedAt }
// from / to 는 두 지인의 프로필(카드에 보이는 값). 없으면 내 지인 목록·탐색 후보에서 찾는다.
const toIso = (t) => (t == null ? null : new Date(typeof t === 'number' && t < 1e12 ? t * 1000 : t).toISOString());
function crewOf(p) { return p ? fromServerProfile(p).crew : ''; }

// 내가 쏜 화살 → 화면이 쓰는 모양 (fromId = 내 지인, toId = 상대 지인)
function fromServerArrow(a) {
  const from = a.from || {}, to = a.to || {};
  const fromId = String(a.fromProfileId ?? from.id ?? '');
  const toId = String(a.toProfileId ?? to.id ?? '');
  const mine = myFriends.find((m) => String(m.id) === fromId);
  const cand = to.name ? null : findCandidate(toId);
  return {
    id: String(a.id), server: true,
    fromId, fromName: a.fromDeleted ? null : (from.name || (mine && mine.name) || ''),
    fromDeleted: !!a.fromDeleted, toDeleted: !!a.toDeleted,
    toId, toName: to.name || (cand && cand.name) || '상대 지인', toCrew: to.name ? crewOf(to) : (cand ? cand.crew : ''),
    memo: a.memo || '', status: a.status, result: a.result ?? null,
    createdAt: toIso(a.createdAt), expiresAt: toIso(a.expiresAt),
  };
}

// 내 지인에게 온 화살 → 화면이 쓰는 모양 (fromId = 상대 지인, toId = 내 지인)
function fromServerReceived(a) {
  const from = a.from || {}, to = a.to || {};
  const toId = String(a.toProfileId ?? to.id ?? '');
  const mine = myFriends.find((m) => String(m.id) === toId);
  return {
    id: String(a.id), server: true,
    fromId: String(a.fromProfileId ?? from.id ?? ''), from: a.fromDeleted ? null : from,
    fromName: a.fromDeleted ? null : (from.name || ''), fromCrew: crewOf(from),
    fromDeleted: !!a.fromDeleted,
    toId, toName: to.name || (mine && mine.name) || '',
    memo: a.memo || '', status: a.status, result: a.result ?? null,
    createdAt: toIso(a.createdAt), expiresAt: toIso(a.expiresAt),
  };
}

// 서버에서 쏜 화살 · 받은 화살을 받아 캐시한다. 바뀐 게 있으면 true.
async function refreshArrows() {
  if (!serverMode()) return false;
  const [sent, received] = await Promise.all([QupApi.sentArrows(), QupApi.receivedArrows()]);
  const nextSent = (sent || []).map(fromServerArrow);
  const nextReceived = (received || []).map(fromServerReceived);
  const changed = JSON.stringify([nextSent, nextReceived]) !== JSON.stringify([arrows, receivedArrows]);
  arrows = nextSent; receivedArrows = nextReceived;
  saveArrows(); saveReceived();
  return changed;
}

// 받은 화살 확인 (상대 크루가 보낸 화살을 내 지인에게 넘길지). OK면 두 당사자에게 수락 링크가 간다.
async function reviewReceived(id, ok) {
  const updated = await QupApi.reviewArrow(id, ok);
  const i = receivedArrows.findIndex((a) => a.id === String(id));
  if (i >= 0 && updated) receivedArrows[i] = fromServerReceived(updated);
  saveReceived();
}

// 내 지인을 삭제하면(my.html) 그 지인이 쏜 화살은 '삭제된 지인'으로 남긴다.
// 이름 같은 개인정보는 지우고, 받은 쪽에서는 프로필을 더 이상 볼 수 없다.
const DELETED_FRIEND = '삭제된 지인';
const isFromDeleted = (a) => !!a.fromDeleted;
// 삭제로 보는 조건: 지금 내 지인 목록이 이 계정의 목록일 때만.
// 로그인했는데 서버 목록을 아직 못 받아 목업 목록이 남아 있으면(사내망 등) 겹치는 지인이 하나도 없으니 건너뛴다.
(function markDeletedFriends() {
  if (crewLoggedIn()) return; // 서버 모드: 서버가 fromDeleted를 내려 준다
  const ids = new Set(myFriends.map((m) => m.id));
  const known = arrows.filter((a) => !a.fromDeleted).map((a) => a.fromId);
  if (myFriends.length && known.length && !known.some((id) => ids.has(id))) return;
  let changed = false;
  arrows.forEach((a) => {
    if (!a.fromDeleted && !myFriends.some((m) => m.id === a.fromId)) {
      a.fromDeleted = true;
      a.fromName = null;
      changed = true;
    }
  });
  if (changed) saveArrows();
})();
const arrowFromName = (a) => (isFromDeleted(a) ? DELETED_FRIEND : a.fromName);

function escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

// 이미 주고받은 조합(결과와 상관없이 다시 쏠 수 없음):
//   1) 내가 쏜 화살  2) 내 지인에게 도착한 화살(data.js INCOMING_ARROWS)  3) 주선자 채팅방이 열린 조합(chat.html)
// 받은 화살·채팅방은 id 없이 이름만 있어서 '(가명)'을 뺀 이름으로 맞춘다.
const baseName = (n) => String(n || '').replace(/\s*\(.*\)\s*$/, '').trim();
function takenPairs() {
  const set = new Set();
  (typeof INCOMING_ARROWS !== 'undefined' ? INCOMING_ARROWS : [])
    .forEach((a) => set.add(`${baseName(a.forFriend)}|${baseName(a.candidate)}`));
  (typeof chats !== 'undefined' ? chats : []).forEach((ch) => {
    const [f, c] = String(ch.pairLabel || '').split('↔').map(baseName);
    if (f && c) set.add(`${f}|${c}`);
  });
  return set;
}
function isBlocked(friendId, candidateId) {
  if (arrows.some((a) => a.fromId === friendId && a.toId === candidateId)) return true;
  if (receivedArrows.some((a) => a.toId === friendId && a.fromId === candidateId)) return true;
  const m = myFriends.find((x) => x.id === friendId), c = findCandidate(candidateId);
  return !!(m && c && takenPairs().has(`${baseName(m.name)}|${baseName(c.name)}`));
}

// 주선자 화면 표기 (거절·미응답은 모두 '미성사'로만)
const ARROW_LABEL = {
  CUPID_REVIEW: '검토중', CUPID_DECLINED: '주선자 거절', WAITING: '응답 대기',
  MATCHED: '성사', DECLINED: '미성사', EXPIRED: '미성사',
};
const ARROW_DESC = {
  CUPID_REVIEW: '상대 주선자가 확인하고 있어요.',
  CUPID_DECLINED: '주선자 단계에서 진행되지 않았어요. 당사자에게는 알리지 않아요.',
  WAITING: '두 분 모두 응답하면 결과를 알려드려요.',
  MATCHED: '두 분 모두 수락했어요.',
  DECLINED: '개별 응답 여부 및 거절 사유는 공개되지 않습니다.',
  EXPIRED: '개별 응답 여부 및 거절 사유는 공개되지 않습니다.',
};

// 상태 뱃지: data.js의 status와 내가 쏜 화살 중 더 앞선 단계 (STATUSES 순서)
function candidateStatus(c) {
  const mine = arrows.filter((a) => a.toId === c.id && (!isFromDeleted(a) || a.status === 'MATCHED'));
  let fromArrows = '탐색 중';
  if (mine.some((a) => a.status === 'MATCHED')) fromArrows = '소개 성사';
  else if (mine.some((a) => a.status === 'WAITING')) fromArrows = '주선자 조율 중';
  else if (mine.some((a) => a.status === 'CUPID_REVIEW')) fromArrows = '화살 도착';
  const rank = (s) => Math.max(0, STATUSES.indexOf(s));
  return rank(fromArrows) > rank(c.status) ? fromArrows : (c.status || '탐색 중');
}

function ensureArrowSheet() {
  if (document.getElementById('arrow-sheet')) return;
  document.body.insertAdjacentHTML('beforeend', `
    <div class="sheet-backdrop" id="arrow-sheet" onclick="if(event.target===this) closeSheet('arrow-sheet')">
      <div class="sheet" role="dialog" aria-modal="true" aria-label="화살 쏘기">
        <div class="sheet-title"><span>화살 쏘기</span><button class="close-btn" onclick="closeSheet('arrow-sheet')" aria-label="닫기">X</button></div>
        <div id="arrow-target-summary" style="font-size:13px; color:var(--muted); margin-bottom:10px;"></div>
        <span class="field-label">1. 연결할 내 지인 선택</span>
        <div id="arrow-my-options"></div>
        <span class="field-label">2. 왜 어울리는지 한 줄 메모</span>
        <input type="text" class="input" id="arrow-memo" maxlength="${MEMO_MAX}" placeholder="예: 둘 다 러닝 좋아하고 분당 거주라 잘 맞을 것 같아요 (${MEMO_MAX}자 이내)" />
        <button class="btn btn-dark" id="arrow-submit" style="width:100%; margin-top:14px;" onclick="submitArrow()">3. 화살 쏘기</button>
      </div>
    </div>`);
}

function openArrowSheet(candidateId, presetFriendId) {
  ensureArrowSheet();
  selectedCandidateId = candidateId;
  const c = findCandidate(candidateId);
  if (!myFriends.length) { showToast('먼저 내 지인을 1명 이상 등록해 주세요'); return; }
  const available = myFriends.filter((m) => !isBlocked(m.id, candidateId));
  if (!available.length) { showToast('모든 지인이 이미 화살을 주고받았어요'); return; }
  document.getElementById('arrow-target-summary').innerHTML = `받는 측: <strong>${escHtml(c.name)}</strong> [${escHtml(c.crew)}]`;
  selectedMyFriendId = available.some((m) => m.id === presetFriendId) ? presetFriendId : available[0].id;
  renderArrowOptions();
  document.getElementById('arrow-memo').value = '';
  document.getElementById('arrow-sheet').classList.add('open');
}

function renderArrowOptions() {
  document.getElementById('arrow-my-options').innerHTML = myFriends.map((m) => {
    const blocked = isBlocked(m.id, selectedCandidateId);
    const selected = m.id === selectedMyFriendId;
    return `
      <div class="select-option ${selected ? 'selected' : ''}" style="${blocked ? 'opacity:0.4; cursor:not-allowed;' : ''}"
           role="radio" aria-checked="${selected}" aria-disabled="${blocked}" ${blocked ? '' : `onclick="selectMyFriend('${m.id}')"`}>
        <div>
          <div style="font-weight:700;">${escHtml(m.name)}</div>
          <div style="font-size:12px; opacity:0.75;">${blocked ? '이미 화살을 주고받은 조합이에요' : `${escHtml(m.meta)} · ${escHtml(m.job)}`}</div>
        </div>
        <span style="font-family:var(--font-pixel); font-size:11.5px;">${blocked ? '불가' : selected ? '선택됨' : '선택'}</span>
      </div>`;
  }).join('');
}
function selectMyFriend(id) { selectedMyFriendId = id; renderArrowOptions(); }

let arrowSending = false;
async function submitArrow() {
  const c = findCandidate(selectedCandidateId);
  const m = myFriends.find(x => x.id === selectedMyFriendId);
  if (!c || !m || arrowSending) return;
  if (isBlocked(m.id, c.id)) { showToast('이미 화살을 주고받은 조합이에요'); return; }
  const memo = document.getElementById('arrow-memo').value.trim().slice(0, MEMO_MAX) || '둘이 취향이랑 생활권이 잘 맞을 것 같아 추천해요!';

  if (serverMode()) {
    // 서버에 보낸다. 같은 조합 다시 쏘기·같은 성별 등은 서버가 막는다(오류 문구를 그대로 보여 준다).
    const btn = document.getElementById('arrow-submit');
    arrowSending = true; btn.disabled = true; btn.textContent = '보내는 중...';
    try {
      arrows.unshift(fromServerArrow(await QupApi.sendArrow(m.id, c.id, memo)));
      saveArrows();
    } catch (e) {
      showToast(e.message && e.message.length <= 40 ? e.message : '화살을 보내지 못했어요');
      return;
    } finally {
      arrowSending = false; btn.disabled = false; btn.textContent = '3. 화살 쏘기';
    }
    openChatAfterArrow(m, c, memo);
    return;
  }

  arrows.unshift({
    id: 'a_' + Date.now(),
    fromId: m.id, fromName: m.name,
    toId: c.id, toName: c.name, toCrew: c.crew,
    memo,
    status: 'CUPID_REVIEW',
    responses: { from: null, to: null }, // 당사자 응답 (밖으로 보여주지 않음)
    createdAt: new Date().toISOString(),
    expiresAt: null,
  });
  saveArrows();
  openChatAfterArrow(m, c, memo);
}

// 화살을 쏘면 상대 크루와의 1:1 채팅방을 연다 (chat.html, serina.de)
function openChatAfterArrow(m, c, memo) {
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
  location.href = 'chat.html';
}
