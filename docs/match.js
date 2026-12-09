// ============================================================
// 찜 폴더 · 화살 · 상호 수락 (담당: millie.on)
// feed.html · likes.html · invite.html 이 같이 쓰는 로직이에요.
// 공통 파일(shared.js, data.js)은 고치지 않고, 그 위에 얹어서 동작해요.
//   - 찜: 내 지인별 폴더로 관리 (shared.js의 likes는 전체 합집합으로 맞춰 둬서 탭 바 배지가 그대로 동작)
//   - 화살: shared.js의 화살 시트를 그대로 쓰되, 이미 주고받은 조합은 막고 기록을 남겨요
// ============================================================

// ---------- 공통 유틸 ----------
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
const firstName = (name) => String(name).split(' ')[0];

// ---------- 나이대 (필터 칩) ----------
const AGE_GROUPS = ['20대 초-중', '20대 후반', '30대 초-중', '30대 후반'];
// 20~26 / 27~29 / 30~36 / 37~39. 그 밖의 나이는 '40대'처럼 십 단위로 묶어요.
function ageGroup(age) {
  const decade = Math.floor(age / 10) * 10;
  if (decade !== 20 && decade !== 30) return `${decade}대`;
  return `${decade}대 ${age % 10 >= 7 ? '후반' : '초-중'}`;
}

// ---------- 주선자와의 관계명 ----------
// 값 정의는 ley.im. data.js에 relation 필드가 생기면 그 값을 쓰고, 그 전까지만 아래 임시 값을 써요.
const MOCK_RELATIONS = { c1: '친구', c2: '직장 동료', c3: '선후배', c4: '친구' };
const relationOf = (c) => c.relation || MOCK_RELATIONS[c.id] || '';

// ---------- 내 지인 정보 ----------
// shared.js의 myFriends는 meta가 "29세 · 여성 · 서울 송파" 형태라 나눠서 써요.
function friendProfile(m) {
  const [ageText = '', gender = '', region = ''] = String(m.meta || '').split('·').map((s) => s.trim());
  return { id: m.id, name: m.name, age: parseInt(ageText, 10) || null, gender, region, job: m.job, quote: m.quote };
}

// ---------- 찜 폴더 ----------
// { [내 지인 id]: [크루 픽 id, ...] }
let likeFolders = loadState('qup_millie_like_folders', null);
if (!likeFolders) {
  // 처음 열면 기존에 찜해 둔 크루 픽을 첫 번째 지인 폴더에 옮겨 담아요
  likeFolders = {};
  if (myFriends[0]) likeFolders[myFriends[0].id] = INITIAL_CANDIDATES.filter((c) => likes.includes(c.id)).map((c) => c.id);
  saveState('qup_millie_like_folders', likeFolders);
}

function folderOf(friendId) { return likeFolders[friendId] || []; }
function likedFor(candidateId) { return myFriends.filter((m) => folderOf(m.id).includes(candidateId)).map((m) => m.id); }

function saveFolders() {
  saveState('qup_millie_like_folders', likeFolders);
  // 탭 바 배지·홈 화면이 쓰는 전체 찜 목록(likes)을 폴더 합집합으로 맞춰요
  likes = [...new Set(Object.values(likeFolders).flat())];
  saveState('qup_bw_likes', likes);
}

function toggleFolderLike(friendId, candidateId) {
  const list = folderOf(friendId);
  const m = myFriends.find((x) => x.id === friendId);
  if (list.includes(candidateId)) {
    likeFolders[friendId] = list.filter((x) => x !== candidateId);
    showToast(`${firstName(m.name)} 찜 목록에서 뺐어요`);
  } else {
    likeFolders[friendId] = [...list, candidateId];
    showToast(`${firstName(m.name)} 찜 목록에 담았어요`);
  }
  saveFolders();
}

// 찜 버튼: 지인이 1명이면 바로 담고, 여러 명이면 "누구에게 소개해 줄까요?" 시트를 열어요
let likeSheetCandidateId = null;
function onLikeClick(candidateId) {
  if (!myFriends.length) { showToast('먼저 내 지인을 1명 이상 등록해 주세요'); return; }
  if (myFriends.length === 1) { toggleFolderLike(myFriends[0].id, candidateId); rerender(); return; }
  likeSheetCandidateId = candidateId;
  renderLikeSheet();
  document.getElementById('like-folder-sheet').classList.add('open');
}

function renderLikeSheet() {
  const c = INITIAL_CANDIDATES.find((x) => x.id === likeSheetCandidateId);
  document.getElementById('like-folder-target').innerHTML = `<strong>${esc(c.name)}</strong>님을 누구에게 소개해 줄까요? 여러 명을 고를 수 있어요.`;
  document.getElementById('like-folder-options').innerHTML = myFriends.map((m) => {
    const on = folderOf(m.id).includes(c.id);
    return `
      <div class="select-option ${on ? 'selected' : ''}" role="checkbox" aria-checked="${on}" tabindex="0"
           onclick="toggleFolderLike('${m.id}', '${c.id}'); renderLikeSheet(); rerender();">
        <div>
          <div style="font-weight:700;">${esc(m.name)}의 찜 목록</div>
          <div style="font-size:12px; opacity:0.75;">${esc(m.meta)} · ${esc(m.job)}</div>
        </div>
        <span style="font-family:var(--font-pixel); font-size:11.5px;">${on ? '담김' : '담기'}</span>
      </div>`;
  }).join('');
}

// ---------- 화살 ----------
// 상태: CUPID_REVIEW(상대 주선자 확인 중) → CUPID_DECLINED(주선자 거절, 주선자끼리만 앎)
//      → WAITING(당사자 응답 대기, 7일) → MATCHED / DECLINED / EXPIRED
let arrows = loadState('qup_millie_arrows', []);
function saveArrows() { saveState('qup_millie_arrows', arrows); }

const RESPONSE_DAYS = 7;
const MEMO_MAX = 100;

// 같은 조합(내 지인 ↔ 크루 픽)에는 결과와 상관없이 다시 쏠 수 없어요
const isBlocked = (friendId, candidateId) => arrows.some((a) => a.fromId === friendId && a.toId === candidateId);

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

// 크루 픽 상태 배지: 탐색 중 / 화살 도착 / 주선자 조율 중 / 소개 성사 (가장 앞선 단계)
function candidateBadge(candidateId) {
  const mine = arrows.filter((a) => a.toId === candidateId);
  if (mine.some((a) => a.status === 'MATCHED')) return '소개 성사';
  if (mine.some((a) => a.status === 'WAITING')) return '주선자 조율 중';
  if (mine.some((a) => a.status === 'CUPID_REVIEW')) return '화살 도착';
  return '탐색 중';
}

// shared.js 화살 시트 위에 얹기: 막힌 조합 표시, 지인 미리 고르기, 메모 100자, 기록 남기기
const _baseOpenArrowSheet = openArrowSheet;
const _baseSubmitArrow = submitArrow;

openArrowSheet = function (candidateId, presetFriendId) {
  const available = myFriends.filter((m) => !isBlocked(m.id, candidateId));
  if (myFriends.length && !available.length) { showToast('모든 지인이 이미 화살을 주고받았어요'); return; }
  _baseOpenArrowSheet(candidateId);
  if (!myFriends.length) return;
  selectedMyFriendId = available.some((m) => m.id === presetFriendId) ? presetFriendId : available[0].id;
  const memo = document.getElementById('arrow-memo');
  memo.maxLength = MEMO_MAX;
  memo.placeholder = `왜 어울리는지 한 줄 (${MEMO_MAX}자 이내)`;
  renderArrowOptions();
};

renderArrowOptions = function () {
  document.getElementById('arrow-my-options').innerHTML = myFriends.map((m) => {
    const blocked = isBlocked(m.id, selectedCandidateId);
    const selected = m.id === selectedMyFriendId;
    return `
      <div class="select-option ${selected ? 'selected' : ''}" style="${blocked ? 'opacity:0.4; cursor:not-allowed;' : ''}"
           role="radio" aria-checked="${selected}" aria-disabled="${blocked}" ${blocked ? '' : `onclick="selectMyFriend('${m.id}')"`}>
        <div>
          <div style="font-weight:700;">${esc(m.name)}</div>
          <div style="font-size:12px; opacity:0.75;">${blocked ? '이미 화살을 주고받은 조합이에요' : `${esc(m.meta)} · ${esc(m.job)}`}</div>
        </div>
        <span style="font-family:var(--font-pixel); font-size:11.5px;">${blocked ? '불가' : selected ? '선택됨' : '선택'}</span>
      </div>`;
  }).join('');
};

submitArrow = function () {
  const c = INITIAL_CANDIDATES.find((x) => x.id === selectedCandidateId);
  const m = myFriends.find((x) => x.id === selectedMyFriendId);
  if (!c || !m) return;
  if (isBlocked(m.id, c.id)) { showToast('이미 화살을 주고받은 조합이에요'); return; }
  const memoEl = document.getElementById('arrow-memo');
  memoEl.value = memoEl.value.trim().slice(0, MEMO_MAX);
  arrows.unshift({
    id: 'a_' + Date.now(),
    fromId: m.id, fromName: m.name,
    toId: c.id, toName: c.name, toCrew: c.crew,
    memo: memoEl.value || '둘이 취향이랑 생활권이 잘 맞을 것 같아 추천해요!',
    status: 'CUPID_REVIEW',
    responses: { from: null, to: null }, // 당사자 응답 (외부에 보여주지 않아요)
    createdAt: new Date().toISOString(),
    expiresAt: null,
  });
  saveArrows();
  _baseSubmitArrow(); // 기존 흐름 그대로: 쏜 화살 수 +1, 주선자 채팅 생성, 내 화살통으로 이동
};

// ---------- 크루 픽 카드 ----------
function matchCardHtml(c, opts = {}) {
  const liked = opts.folderId ? folderOf(opts.folderId).includes(c.id) : likedFor(c.id).length > 0;
  const allBlocked = myFriends.length > 0 && myFriends.every((m) => isBlocked(m.id, c.id));
  const shootBlocked = opts.folderId ? isBlocked(opts.folderId, c.id) : allBlocked;
  const badge = candidateBadge(c.id);
  const relation = relationOf(c);
  return `
    <article class="pixel-card">
      <div class="card-top">
        <div class="pixel-avatar">
          <img src="${AVATARS[c.crewLv] || AVATARS[1]}" alt="Lv.${c.crewLv} 주선자 캐릭터" />
          <span class="avatar-tag">Lv.${c.crewLv}</span>
        </div>
        <div class="card-meta">
          <div class="badge-row"><span class="pixel-badge ${badge === '탐색 중' ? 'gray' : 'dark'}">${badge}</span></div>
          <h3 class="card-title">${esc(c.name)} · ${c.age}세</h3>
          <div class="card-sub">${esc(c.job)} · ${esc(c.region)}</div>
        </div>
      </div>
      <div class="badge-row" style="margin-top:10px;">
        <span class="pixel-badge gray">[${esc(c.crew)}]</span>
        ${relation ? `<span class="pixel-badge">주선자의 ${esc(relation)}</span>` : ''}
      </div>
      <div class="quote-box">${esc(c.quote)}</div>
      <div class="tags-row">
        ${c.tags.map((t) => `<span class="tag">#${esc(t)}</span>`).join('')}
        <span class="tag">사진은 매칭 후 공개</span>
      </div>
      <div class="card-actions">
        ${opts.folderId
          ? `<button class="btn" onclick="toggleFolderLike('${opts.folderId}', '${c.id}'); rerender();">찜 해제</button>`
          : `<button class="btn ${liked ? 'btn-liked' : ''}" onclick="onLikeClick('${c.id}')">${liked ? `찜 완료 ${likedFor(c.id).length}` : '찜하기'}</button>`}
        <button class="btn btn-dark" ${shootBlocked ? 'disabled style="opacity:0.4; cursor:not-allowed;"' : ''}
          onclick="openArrowSheet('${c.id}'${opts.folderId ? `, '${opts.folderId}'` : ''})">${shootBlocked ? '화살 보냄' : '화살 쏘기'}</button>
      </div>
    </article>`;
}

// ---------- 내 화면들에서 쓰는 시트 ----------
function mountMatchSheets() {
  document.body.insertAdjacentHTML('beforeend', `
    <div class="sheet-backdrop" id="like-folder-sheet" onclick="if(event.target===this) closeSheet('like-folder-sheet')">
      <div class="sheet" role="dialog" aria-modal="true" aria-label="찜할 지인 고르기">
        <div class="sheet-title"><span>찜하기</span><button class="close-btn" onclick="closeSheet('like-folder-sheet')" aria-label="닫기">X</button></div>
        <div id="like-folder-target" style="font-size:13px; color:var(--muted); margin-bottom:10px;"></div>
        <div id="like-folder-options"></div>
        <button class="btn btn-dark" style="width:100%; margin-top:6px;" onclick="closeSheet('like-folder-sheet')">완료</button>
      </div>
    </div>
    <div class="sheet-backdrop" id="option-sheet" onclick="if(event.target===this) closeSheet('option-sheet')">
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="option-sheet-title">
        <div class="sheet-title"><span id="option-sheet-title"></span><button class="close-btn" onclick="closeSheet('option-sheet')" aria-label="닫기">X</button></div>
        <div id="option-sheet-body" class="filter-row" style="flex-wrap:wrap;"></div>
      </div>
    </div>`);
}
