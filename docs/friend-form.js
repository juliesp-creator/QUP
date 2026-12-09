// ============================================================
// 새 지인 등록 폼 — 담당: ley.im
// my.html 에서 openAddFriendSheet()로 연다.
// 등록 폼: 기본 정보 + 사진 + 보증 한줄평 + 이상형 키워드
// (현재는 기본 정보/한줄평/이상형 키워드 입력만 구현. 사진 업로드 UI는 담당자가 추가)
// ============================================================

function ensureFriendSheet() {
  if (document.getElementById('add-sheet')) return;
  document.body.insertAdjacentHTML('beforeend', `
    <div class="sheet-backdrop" id="add-sheet">
      <div class="sheet">
        <div class="sheet-title"><span>새 지인 등록하기</span><button class="close-btn" onclick="closeSheet('add-sheet')">X</button></div>
        <span class="field-label">별명 / 이니셜</span>
        <input type="text" class="input" id="new-name" placeholder="예: 민수 (대학 동기)" />
        <span class="field-label">나이 · 성별 · 활동 지역</span>
        <input type="text" class="input" id="new-meta" placeholder="예: 31세 · 남성 · 판교·분당" />
        <span class="field-label">직업군</span>
        <input type="text" class="input" id="new-job" placeholder="예: IT 프로덕트 디자이너" />
        <span class="field-label">크루 보증 한줄평</span>
        <input type="text" class="input" id="new-quote" placeholder="예: 웃음 코드 잘 맞고 약속 시간 칼같이 지키는 8년 지기" />
        <span class="field-label">이상형 키워드</span>
        <input type="text" class="input" id="new-ideal" placeholder="예: 대화 잘 통하는, 운동 좋아하는" />
        <button class="btn btn-dark" style="width:100%; margin-top:14px;" onclick="submitNewFriend()">등록 완료</button>
      </div>
    </div>`);
}

function openAddFriendSheet() {
  ensureFriendSheet();
  ['new-name', 'new-meta', 'new-job', 'new-quote', 'new-ideal'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('add-sheet').classList.add('open');
}

function submitNewFriend() {
  const name = document.getElementById('new-name').value.trim();
  const meta = document.getElementById('new-meta').value.trim();
  const job = document.getElementById('new-job').value.trim();
  const quote = document.getElementById('new-quote').value.trim();
  const ideal = document.getElementById('new-ideal').value.trim();
  if (!name || !quote) { showToast('별명과 보증 한줄평은 꼭 적어주세요'); return; }
  myFriends.unshift({ id: 'm_' + Date.now(), name, meta: meta || '30세 · 서울', job: job || '직장인', quote, ideal, status: '탐색 중' });
  saveState('qup_bw_my_friends', myFriends);
  closeSheet('add-sheet');
  showToast('내 지인이 등록됐어요');
  rerender();
}
