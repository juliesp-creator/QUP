// ============================================================
// 화살 쏘기 3단계 시트 — 담당: millie.on
//   (1) 내 지인 중 연결할 1명 선택  (2) "왜 어울리는지" 한 줄 메모  (3) [화살 쏘기] 전송
// index.html, feed.html, likes.html 에서 openArrowSheet('후보id')로 연다.
// 전송하면 상대 크루와의 1:1 채팅방이 열린다(chat.html).
// ============================================================

let selectedCandidateId = null;
let selectedMyFriendId = null;

function ensureArrowSheet() {
  if (document.getElementById('arrow-sheet')) return;
  document.body.insertAdjacentHTML('beforeend', `
    <div class="sheet-backdrop" id="arrow-sheet">
      <div class="sheet">
        <div class="sheet-title"><span>화살 쏘기</span><button class="close-btn" onclick="closeSheet('arrow-sheet')">X</button></div>
        <div id="arrow-target-summary" style="font-size:13px; color:var(--muted); margin-bottom:10px;"></div>
        <span class="field-label">1. 연결할 내 지인 선택</span>
        <div id="arrow-my-options"></div>
        <span class="field-label">2. 왜 어울리는지 한 줄 메모</span>
        <input type="text" class="input" id="arrow-memo" placeholder="예: 둘 다 러닝 좋아하고 분당 거주라 잘 맞을 것 같아요" />
        <button class="btn btn-dark" style="width:100%; margin-top:14px;" onclick="submitArrow()">3. 화살 쏘기</button>
      </div>
    </div>`);
}

function openArrowSheet(candidateId) {
  ensureArrowSheet();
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
  location.href = 'chat.html';
}
