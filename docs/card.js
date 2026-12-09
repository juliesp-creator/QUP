// ============================================================
// 탐색/찜 카드 렌더 + 지인별 찜 — 담당: millie.on
// feed.html, likes.html 에서 cardHtml(c[, { folderId }])로 사용한다. (arrow.js 다음에 불러야 함)
// 카드 구성: 지인 사진(기본 공개, photos[0]이 대표) + 주선자 아바타 + [크루 보증] 뱃지 + 관계명 / 나이·직업군·지역 / 주선자 한줄평 / 매력 태그 / 찜 / 상태 뱃지
//
// 찜은 내 지인별 폴더로 관리한다: { [내 지인 id]: [상대 id, ...] }
// 크루 로그인 상태면 서버(QupApi.likes / like / unlike, ley.im)에 저장하고 이 기기에는 캐시만 둔다.
// shared.js의 likes(전체 찜)는 폴더 합집합으로 맞춰 둬서 탭 바 배지가 그대로 동작한다.
// ============================================================

const firstName = (name) => String(name).split(' ')[0];

// ---------- 주선자와의 관계명 ----------
// 값 정의는 ley.im. data.js에 relation 필드가 생기면 그 값을 쓰고, 그 전까지만 아래 임시 값을 쓴다.
const MOCK_RELATIONS = { c1: '친구', c2: '직장 동료', c3: '선후배', c4: '친구' };
const relationOf = (c) => (c && (c.relation || MOCK_RELATIONS[c.id])) || '';

// ---------- 지인별 찜 폴더 ----------
// 계정별로 따로 저장한다(millieKey, arrow.js). arrow.js를 card.js보다 먼저 불러야 한다.
const FOLDERS_KEY = () => millieKey('qup_millie_like_folders');
let likeFolders = loadState(FOLDERS_KEY(), null);
if (!likeFolders) {
  // 처음 열면(로그인 전 목업) 기존에 찜해 둔 상대를 첫 번째 지인 폴더에 옮겨 담는다
  likeFolders = {};
  if (!crewLoggedIn() && myFriends[0]) likeFolders[myFriends[0].id] = INITIAL_CANDIDATES.filter((c) => likes.includes(c.id)).map((c) => c.id);
  saveState(FOLDERS_KEY(), likeFolders);
}

// 삭제된 지인의 찜 폴더는 정리한다.
// 단, 지금 내 지인 목록이 이 계정의 목록일 때만(폴더의 지인과 하나라도 겹칠 때). 서버 목록을 아직 못 받았으면 건너뛴다.
(function cleanUpFolders() {
  const ids = new Set(myFriends.map((m) => m.id));
  const folderIds = Object.keys(likeFolders);
  const sameList = !myFriends.length || folderIds.some((id) => ids.has(id));
  if (sameList && folderIds.some((id) => !ids.has(id))) {
    likeFolders = Object.fromEntries(Object.entries(likeFolders).filter(([id]) => ids.has(id)));
    saveState(FOLDERS_KEY(), likeFolders);
  }
  // 탭 바 배지·홈이 쓰는 전체 찜 목록(likes)을 이 계정의 폴더에 맞춘다
  likes = [...new Set(Object.values(likeFolders).flat())];
  saveState('qup_bw_likes', likes);
})();

function folderOf(friendId) { return likeFolders[friendId] || []; }
function likedFor(candidateId) { return myFriends.filter((m) => folderOf(m.id).includes(candidateId)).map((m) => m.id); }

function saveFolders() {
  saveState(FOLDERS_KEY(), likeFolders);
  likes = [...new Set(Object.values(likeFolders).flat())];
  saveState('qup_bw_likes', likes);
}

function toggleFolderLike(friendId, candidateId) {
  const list = folderOf(friendId);
  const m = myFriends.find((x) => x.id === friendId);
  const removing = list.includes(candidateId);
  likeFolders[friendId] = removing ? list.filter((x) => x !== candidateId) : [...list, candidateId];
  saveFolders();
  showToast(`${firstName(m.name)} 찜 목록${removing ? '에서 뺐어요' : '에 담았어요'}`);
  if (!serverMode()) return;
  // 서버 모드: 화면은 먼저 바꾸고 서버에 저장한다. 실패하면 되돌린다.
  (removing ? QupApi.unlike(friendId, candidateId) : QupApi.like(friendId, candidateId)).catch(() => {
    likeFolders[friendId] = list;
    saveFolders();
    showToast('찜을 저장하지 못했어요');
    rerender();
  });
}

// 서버의 찜을 받아 폴더로 바꾼다. 바뀐 게 있으면 true.
async function refreshLikes() {
  if (!serverMode()) return false;
  const next = {};
  (await QupApi.likes() || []).forEach((l) => {
    const k = String(l.myProfileId);
    (next[k] = next[k] || []).push(String(l.targetProfileId));
  });
  const changed = JSON.stringify(next) !== JSON.stringify(likeFolders);
  likeFolders = next;
  saveFolders();
  return changed;
}

// 탐색 후보 · 찜 · 화살을 서버에서 한 번에 받는다(서버 모드). 바뀐 게 있으면 true, 하나라도 실패하면 오류.
async function syncServerData() {
  if (!serverMode()) return false;
  const results = await Promise.allSettled([refreshCandidates(), refreshLikes(), refreshArrows()]);
  const failed = results.find((r) => r.status === 'rejected');
  if (failed) throw failed.reason;
  return results.some((r) => r.value);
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
  const c = findCandidate(likeSheetCandidateId);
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
// 지인 사진은 기본 공개. 실제 사진이라 픽셀 렌더링(shared.css의 img 규칙)을 쓰지 않는다.
document.head.insertAdjacentHTML('beforeend', `<style>
  .card-photo { position: relative; margin: 0 0 12px; border: 2px solid var(--line); border-radius: var(--radius, 8px); background: var(--sub); aspect-ratio: 4 / 3; overflow: hidden; }
  .card-photo img { width: 100%; height: 100%; object-fit: cover; display: block; image-rendering: auto; }
</style>`);
// 케미 %: julie.sp의 매칭 점수(match.js). 폴더 안에서는 그 지인과의 점수, 밖에서는 내 지인 중 가장 잘 맞는 점수.
// 같은 성별·나이 차 10살 초과처럼 걸러지는 조합이면 표시하지 않는다.
function chemiOf(c, folderId) {
  if (typeof Match === 'undefined') return null;
  if (folderId) {
    const m = myFriends.find((x) => x.id === folderId);
    const r = m ? Match.scorePair(m, c) : null;
    return r && !r.blocked ? r.score : null;
  }
  return Match.bestScoreFor(c, myFriends) || null;
}
const voucherLabel = (v) => `${[v.team, v.name].filter(Boolean).join(' ')} 크루 보증`;

// 상세보기: ley.im의 지인 상세 시트(qup-api.js openProfileDetail). 카드에 있는 프로필을 넘겨서 바로 보여 주고,
// 서버 지인이면 시트가 소개글 원문까지 서버에서 불러온다. qup-api.js가 없는 화면에서는 버튼을 숨긴다.
const canOpenDetail = () => typeof openProfileDetail === 'function';
function openCardDetail(id) {
  if (!canOpenDetail()) return;
  openProfileDetail(findCandidate(id) || id);
}

// opts.folderId: 찜 폴더 안에서 볼 때 (찜 해제 버튼, 그 지인으로 화살 쏘기)
// 필드는 profileOf()로 감싸서 PROMPT.md 5번 기준 이름(residence, comment, photos, voucher)으로 읽는다.
// 매력 태그는 기준 필드가 아직 없어 tags를 쓴다(키워드 필터 = 매력 태그).
function cardHtml(raw, opts = {}) {
  const c = profileOf(raw);
  const folderId = typeof opts === 'object' ? opts.folderId : null; // [].map(cardHtml)로 불려도 안전하게
  const liked = folderId ? folderOf(folderId).includes(c.id) : likedFor(c.id).length > 0;
  const shootBlocked = folderId
    ? isBlocked(folderId, c.id)
    : myFriends.length > 0 && myFriends.every((m) => isBlocked(m.id, c.id));
  const relation = relationOf(c);
  const photos = c.photos.filter(Boolean);
  const level = c.voucher.level || 1;
  const chemi = chemiOf(raw, folderId);
  return `
    <article class="pixel-card">
      <div class="card-photo" ${canOpenDetail() ? `style="cursor:pointer;" role="button" tabindex="0" aria-label="${escHtml(firstName(c.name))}님 상세보기" onclick="openCardDetail('${c.id}')" onkeydown="if(event.key==='Enter') openCardDetail('${c.id}')"` : ''}>
        ${profilePhotoHtml(c, `${escHtml(firstName(c.name))}님 대표 사진`)}
        <div class="photo-badges">
          ${chemi ? `<span class="pixel-badge dark">케미 ${chemi}%</span>` : ''}
          ${statusBadge(candidateStatus(c))}
        </div>
        ${photos.length > 1 ? `<span class="photo-count">${photos.length}장</span>` : ''}
      </div>
      <h3 class="card-title">${escHtml(c.name)} · ${c.age}세</h3>
      <div class="card-sub">${[c.job, c.residence].filter(Boolean).map(escHtml).join(' · ')}</div>
      <div class="badge-row" style="margin-top:10px;">
        ${voucherHtml(c.voucher)}
        ${relation ? `<span class="pixel-badge">주선자의 ${escHtml(relation)}</span>` : ''}
      </div>
      <div class="quote-box">${escHtml(c.comment)}</div>
      <div class="tags-row">
        ${c.tags.map((t) => `<span class="tag">#${escHtml(t)}</span>`).join('')}
      </div>
      ${canOpenDetail() ? `<button class="btn btn-sm" style="width:100%; margin-top:10px;" onclick="openCardDetail('${c.id}')">상세보기</button>` : ''}
      <div class="card-actions">
        ${folderId
          ? `<button class="btn" onclick="toggleFolderLike('${folderId}', '${c.id}'); rerender();">찜 해제</button>`
          : `<button class="btn ${liked ? 'btn-liked' : ''}" onclick="onLikeClick('${c.id}')">${liked ? `찜 완료 ${likedFor(c.id).length}` : '찜하기'}</button>`}
        <button class="btn btn-dark" ${shootBlocked ? 'disabled style="opacity:0.4; cursor:not-allowed;"' : ''}
          onclick="openArrowSheet('${c.id}'${folderId ? `, '${folderId}'` : ''})">${shootBlocked ? '화살 보냄' : '화살 쏘기'}</button>
      </div>
    </article>`;
}
