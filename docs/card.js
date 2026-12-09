// ============================================================
// 탐색/찜 카드 렌더 + 지인별 찜 — 담당: millie.on
// feed.html, likes.html 에서 cardHtml(c[, { folderId }])로 사용한다. (arrow.js와 같이 불러야 함)
// 카드 구성: 사진(아바타) + [크루 보증] 뱃지 + 관계명 / 나이·직업군·지역 / 주선자 한줄평 / 매력 태그 / 찜 / 상태 뱃지
//
// 찜은 내 지인별 폴더로 관리한다: { [내 지인 id]: [상대 id, ...] }
// shared.js의 likes(전체 찜)는 폴더 합집합으로 맞춰 둬서 탭 바 배지가 그대로 동작한다.
// ============================================================

const firstName = (name) => String(name).split(' ')[0];

// ---------- 주선자와의 관계명 ----------
// 값 정의는 ley.im. data.js에 relation 필드가 생기면 그 값을 쓰고, 그 전까지만 아래 임시 값을 쓴다.
const MOCK_RELATIONS = { c1: '친구', c2: '직장 동료', c3: '선후배', c4: '친구' };
const relationOf = (c) => (c && (c.relation || MOCK_RELATIONS[c.id])) || '';

// ---------- 지인별 찜 폴더 ----------
let likeFolders = loadState('qup_millie_like_folders', null);
if (!likeFolders) {
  // 처음 열면 기존에 찜해 둔 상대를 첫 번째 지인 폴더에 옮겨 담는다
  likeFolders = {};
  if (myFriends[0]) likeFolders[myFriends[0].id] = INITIAL_CANDIDATES.filter((c) => likes.includes(c.id)).map((c) => c.id);
  saveState('qup_millie_like_folders', likeFolders);
}

function folderOf(friendId) { return likeFolders[friendId] || []; }
function likedFor(candidateId) { return myFriends.filter((m) => folderOf(m.id).includes(candidateId)).map((m) => m.id); }

function saveFolders() {
  saveState('qup_millie_like_folders', likeFolders);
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

// 찜 버튼: 지인이 1명이면 바로 담고, 여러 명이면 "누구에게 소개해 줄까요?" 시트를 연다
let likeSheetCandidateId = null;
function onLikeClick(candidateId) {
  if (!myFriends.length) { showToast('먼저 내 지인을 1명 이상 등록해 주세요'); return; }
  if (myFriends.length === 1) { toggleFolderLike(myFriends[0].id, candidateId); rerender(); return; }
  ensureCardSheets();
  likeSheetCandidateId = candidateId;
  renderLikeSheet();
  document.getElementById('like-folder-sheet').classList.add('open');
}

function renderLikeSheet() {
  const c = INITIAL_CANDIDATES.find((x) => x.id === likeSheetCandidateId);
  document.getElementById('like-folder-target').innerHTML = `<strong>${escHtml(c.name)}</strong>님을 누구에게 소개해 줄까요? 여러 명을 고를 수 있어요.`;
  document.getElementById('like-folder-options').innerHTML = myFriends.map((m) => {
    const on = folderOf(m.id).includes(c.id);
    return `
      <div class="select-option ${on ? 'selected' : ''}" role="checkbox" aria-checked="${on}" tabindex="0"
           onclick="toggleFolderLike('${m.id}', '${c.id}'); renderLikeSheet(); rerender();">
        <div>
          <div style="font-weight:700;">${escHtml(m.name)}의 찜 목록</div>
          <div style="font-size:12px; opacity:0.75;">${escHtml(m.meta)} · ${escHtml(m.job)}</div>
        </div>
        <span style="font-family:var(--font-pixel); font-size:11.5px;">${on ? '담김' : '담기'}</span>
      </div>`;
  }).join('');
}

// 찜 시트 + 필터 옵션 시트 (필요할 때 한 번만 붙인다)
function ensureCardSheets() {
  if (document.getElementById('like-folder-sheet')) return;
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

// ---------- 카드 ----------
// opts.folderId: 찜 폴더 안에서 볼 때 (찜 해제 버튼, 그 지인으로 화살 쏘기)
function cardHtml(c, opts = {}) {
  const folderId = typeof opts === 'object' ? opts.folderId : null; // [].map(cardHtml)로 불려도 안전하게
  const liked = folderId ? folderOf(folderId).includes(c.id) : likedFor(c.id).length > 0;
  const shootBlocked = folderId
    ? isBlocked(folderId, c.id)
    : myFriends.length > 0 && myFriends.every((m) => isBlocked(m.id, c.id));
  const relation = relationOf(c);
  return `
    <article class="pixel-card">
      <div class="card-top">
        <div class="pixel-avatar">
          <img src="${AVATARS[c.crewLv] || AVATARS[1]}" alt="Lv.${c.crewLv} 주선자 캐릭터" />
          <span class="avatar-tag">Lv.${c.crewLv}</span>
        </div>
        <div class="card-meta">
          <div class="badge-row">
            ${c.chemi ? `<span class="pixel-badge dark">케미 ${c.chemi}%</span>` : ''}
            ${statusBadge(candidateStatus(c))}
          </div>
          <h3 class="card-title">${escHtml(c.name)} · ${c.age}세</h3>
          <div class="card-sub">${escHtml(c.job)} · ${escHtml(c.region)}</div>
        </div>
      </div>
      <div class="badge-row" style="margin-top:10px;">
        <span class="pixel-badge gray">[${escHtml(c.crew)}]</span>
        ${relation ? `<span class="pixel-badge">주선자의 ${escHtml(relation)}</span>` : ''}
      </div>
      <div class="quote-box">${escHtml(c.quote)}</div>
      <div class="tags-row">
        ${c.tags.map((t) => `<span class="tag">#${escHtml(t)}</span>`).join('')}
        <span class="tag">사진은 매칭 후 공개</span>
      </div>
      <div class="card-actions">
        ${folderId
          ? `<button class="btn" onclick="toggleFolderLike('${folderId}', '${c.id}'); rerender();">찜 해제</button>`
          : `<button class="btn ${liked ? 'btn-liked' : ''}" onclick="onLikeClick('${c.id}')">${liked ? `찜 완료 ${likedFor(c.id).length}` : '찜하기'}</button>`}
        <button class="btn btn-dark" ${shootBlocked ? 'disabled style="opacity:0.4; cursor:not-allowed;"' : ''}
          onclick="openArrowSheet('${c.id}'${folderId ? `, '${folderId}'` : ''})">${shootBlocked ? '화살 보냄' : '화살 쏘기'}</button>
      </div>
    </article>`;
}
