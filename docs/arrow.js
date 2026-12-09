// ============================================================
// 화살 쏘기 3단계 시트 + 화살 기록 — 담당: millie.on
//   (1) 내 지인 중 연결할 1명 선택  (2) "왜 어울리는지" 한 줄 메모  (3) [화살 쏘기] 전송
// index.html, feed.html, likes.html 에서 openArrowSheet('후보id'[, '내 지인id'])로 연다.
// 전송하면 상대 크루와의 1:1 채팅방이 열린다(chat.html).
//
// 화살 상태: CUPID_REVIEW(상대 주선자 확인 중) → CUPID_DECLINED(주선자 거절, 주선자끼리만 앎)
//           → WAITING(당사자 응답 대기, 7일) → MATCHED / DECLINED / EXPIRED
// 같은 조합(내 지인 ↔ 상대)에는 결과와 상관없이 다시 쏠 수 없다.
// ============================================================

let selectedCandidateId = null;
let selectedMyFriendId = null;

const RESPONSE_DAYS = 7;
const MEMO_MAX = 100;

let arrows = loadState('qup_millie_arrows', []);
function saveArrows() { saveState('qup_millie_arrows', arrows); }

// 내 지인을 삭제하면(my.html) 그 지인이 쏜 화살은 '삭제된 지인'으로 남긴다.
// 이름 같은 개인정보는 지우고, 받은 쪽에서는 프로필을 더 이상 볼 수 없다.
const DELETED_FRIEND = '삭제된 지인';
const isFromDeleted = (a) => !!a.fromDeleted;
(function markDeletedFriends() {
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
  const m = myFriends.find((x) => x.id === friendId), c = INITIAL_CANDIDATES.find((x) => x.id === candidateId);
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
        <button class="btn btn-dark" style="width:100%; margin-top:14px;" onclick="submitArrow()">3. 화살 쏘기</button>
      </div>
    </div>`);
}

function openArrowSheet(candidateId, presetFriendId) {
  ensureArrowSheet();
  selectedCandidateId = candidateId;
  const c = INITIAL_CANDIDATES.find(x => x.id === candidateId);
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

function submitArrow() {
  const c = INITIAL_CANDIDATES.find(x => x.id === selectedCandidateId);
  const m = myFriends.find(x => x.id === selectedMyFriendId);
  if (!c || !m) return;
  if (isBlocked(m.id, c.id)) { showToast('이미 화살을 주고받은 조합이에요'); return; }
  const memo = document.getElementById('arrow-memo').value.trim().slice(0, MEMO_MAX) || '둘이 취향이랑 생활권이 잘 맞을 것 같아 추천해요!';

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
