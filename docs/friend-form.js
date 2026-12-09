// ============================================================
// 새 지인 등록 · 수정 폼 — 담당: ley.im
// my.html 에서 openAddFriendSheet() (등록) / openAddFriendSheet(id) (수정)로 연다.
// 필드는 PROMPT.md 5번 "공통 데이터: 지인 프로필" 기준.
//
// 사진: 후보 1~3장 중 고른 1장만 저장한다 (photos = [대표 사진]).
//   올린 사진은 4:5 비율로 가운데를 잘라 720×900 JPEG로 줄인다 (큰 사진·가로 사진도 카드에 맞게).
//   2장 이상 올리면 [AI 사진 추천]으로 첫인상이 좋은 사진을 골라 대표로 정할 수 있다.
//   사진 추천 서버(Cloudflare Worker, Gemini 비전)에 보내 표정·조명·구도·배경을 비교한다.
//   서버에 닿지 못하면(사내망 차단, 호출 한도 등) 브라우저 안의 간이 분석(얼굴 크기·밝기·선명도·가림)으로 대신한다.
//   서버 코드는 저장소 밖(qup-photo-worker)에 있고, Gemini 키는 서버 비밀값에만 있다.
// ============================================================

const FF_MAX_PHOTOS = 3;
// 나이는 출생년도로 받는다. 카드의 나이(age)는 올해 - 출생년도 (서버도 같은 식으로 해마다 다시 계산)
const FF_THIS_YEAR = new Date().getFullYear();
const ffAgeOf = (birthYear) => FF_THIS_YEAR - birthYear;
// 사진 추천 서버 주소. 개발 중에는 localStorage 'qup_photo_api'로 바꿀 수 있다 (예: http://localhost:8787)
const FF_PHOTO_API = typeof QUP_API !== 'undefined' ? QUP_API : loadState('qup_photo_api', 'https://qup-photo.qup-photo-worker.workers.dev');
const FF_OPTIONS = {
  gender: ['여성', '남성'],
  drinking: ['안 마심', '가끔', '자주', '비공개'],
  smoking: ['비흡연', '흡연', '가끔', '비공개'],
  religion: ['비공개', '무교', '기독교', '천주교', '불교', '기타'],
  relation: ['친구', '직장 동료', '선후배', '가족·친척', '지인', '기타']
};
const FF_INTRO_MAX = 1000;

let ffEditingId = null;  // 수정 중인 지인 id (등록이면 null)
let ffPhotos = [];       // data URL 배열 (리사이즈한 사진)
let ffSelected = -1;     // 대표 사진 index
let ffRec = null;        // 사진 추천 결과 { best, reason, photos: [{ score, good, tip }] }
let ffBusy = false;
const ffChoice = {};     // 칩 선택값 (gender, drinking, smoking, religion)

const ffEsc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function ensureFriendSheet() {
  if (document.getElementById('add-sheet')) return;
  document.head.insertAdjacentHTML('beforeend', `<style>
    .ff-hint { font-size: 12px; color: var(--muted); margin: -2px 0 8px; }
    .ff-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .ff-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .ff-err { font-size: 12px; color: var(--text); font-weight: 700; margin-top: 4px; }
    .ff-err:empty { display: none; }
    .ff-count { float: right; font-family: var(--font-body); font-size: 11px; color: var(--muted); font-weight: 400; }
    .ff-group { font-family: var(--font-pixel); font-size: 13px; margin: 22px 0 2px; padding-top: 14px; border-top: 1.5px solid var(--line); }
    .ff-req::after { content: ' *'; }
    .ff-check { display: inline-flex; align-items: center; gap: 6px; margin-top: 8px; font-size: 13px; cursor: pointer; }
    .ff-check input { width: 16px; height: 16px; margin: 0; accent-color: var(--text); }
    .input:disabled { background: var(--sub); color: var(--muted); }
    textarea.input { resize: vertical; min-height: 64px; line-height: 1.5; }

    .ff-photos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .ff-ph { aspect-ratio: 4 / 5; border: 1.5px solid var(--soft-line); background: var(--bg) center / cover no-repeat; position: relative; cursor: pointer; image-rendering: auto; }
    .ff-ph.sel { border: 3px solid var(--line); }
    .ff-ph .ff-ph-no { position: absolute; left: 0; top: 0; font-family: var(--font-pixel); font-size: 10.5px; line-height: 17px; padding: 0 5px; background: var(--surface); border: 1.5px solid var(--line); border-width: 0 1.5px 1.5px 0; }
    .ff-ph.sel .ff-ph-no { background: var(--text); color: #fff; }
    .ff-ph .ff-ph-x { position: absolute; right: 0; top: 0; width: 24px; height: 24px; border: 0; border-left: 1.5px solid var(--line); border-bottom: 1.5px solid var(--line); background: var(--surface); font-family: var(--font-pixel); font-size: 11px; cursor: pointer; padding: 0; }
    .ff-ph .ff-ph-score { position: absolute; left: 0; right: 0; bottom: 0; text-align: center; font-family: var(--font-pixel); font-size: 10.5px; line-height: 18px; background: var(--surface); border-top: 1.5px solid var(--line); }
    .ff-ph .ff-ph-score.best { background: var(--text); color: #fff; }
    .ff-add { aspect-ratio: 4 / 5; border: 1.5px dashed var(--line); background: var(--surface); font-family: var(--font-pixel); font-size: 12px; color: var(--muted); cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; }
    .ff-add b { font-size: 20px; color: var(--text); font-weight: 400; }
    .ff-ai-btn { width: 100%; margin-top: 8px; }
    .ff-ai-btn:disabled { border-color: var(--soft-line); color: var(--muted); background: var(--sub); cursor: default; }
    .ff-rec { margin-top: 8px; border: 1.5px solid var(--line); background: var(--surface); padding: 12px; font-size: 12.5px; }
    .ff-rec-title { font-family: var(--font-pixel); font-size: 13px; font-weight: 700; margin-bottom: 4px; }
    .ff-rec ul { list-style: none; margin: 10px 0 0; padding: 0; }
    .ff-rec li { padding: 7px 0; border-top: 1px solid var(--soft-line); line-height: 1.45; }
    .ff-rec li b { font-family: var(--font-pixel); font-size: 11.5px; }
    .ff-rec .ff-muted { color: var(--muted); }
    .ff-rec .ff-note { margin-top: 8px; font-size: 11px; color: var(--muted); }
  </style>`);

  const chips = (key) => FF_OPTIONS[key].map((v) =>
    `<button type="button" class="chip" data-ff-chip="${key}" data-value="${v}">${v}</button>`).join('');

  document.body.insertAdjacentHTML('beforeend', `
    <div class="sheet-backdrop" id="add-sheet">
      <div class="sheet" id="add-sheet-body">
        <div class="sheet-title"><span id="ff-title">새 지인 등록하기</span><button class="close-btn" onclick="closeSheet('add-sheet')">X</button></div>

        <span class="field-label ff-req">사진 (후보 1~3장 · 1장 등록)</span>
        <div class="ff-hint">후보를 최대 3장까지 올리고 한 장을 골라 주세요. <b>고른 사진 1장만 등록돼요.</b> 2장 이상이면 AI가 첫인상이 좋은 사진을 골라 드려요. 사진은 4:5 비율로 가운데가 잘려요.</div>
        <div class="ff-photos" id="ff-photos"></div>
        <input type="file" id="ff-file" accept="image/*" multiple hidden />
        <button type="button" class="btn ff-ai-btn" id="ff-ai-btn" onclick="ffRecommend()">AI 사진 추천 받기</button>
        <div id="ff-rec"></div>
        <div class="ff-err" data-ff-err="photos"></div>

        <span class="field-label ff-req">별명 / 이니셜</span>
        <input type="text" class="input" id="ff-name" maxlength="20" placeholder="예: 민수 (가명)" />
        <div class="ff-err" data-ff-err="name"></div>

        <span class="field-label ff-req">성별</span>
        <div class="ff-chips">${chips('gender')}</div>
        <div class="ff-err" data-ff-err="gender"></div>

        <div class="ff-row">
          <div>
            <span class="field-label ff-req">출생년도</span>
            <input type="number" class="input" id="ff-birthYear" min="${FF_THIS_YEAR - 60}" max="${FF_THIS_YEAR - 19}" inputmode="numeric" placeholder="예: 1995" />
            <div class="ff-hint" id="ff-age-hint" style="margin-top:4px;"></div>
            <div class="ff-err" data-ff-err="birthYear"></div>
          </div>
          <div>
            <span class="field-label ff-req">키 (cm)</span>
            <input type="number" class="input" id="ff-height" min="140" max="210" inputmode="numeric" placeholder="예: 175" />
            <div class="ff-err" data-ff-err="height"></div>
          </div>
        </div>

        <span class="field-label ff-req">학교</span>
        <input type="text" class="input" id="ff-school" maxlength="30" placeholder="예: 한국대 경영학과" />
        <div class="ff-err" data-ff-err="school"></div>

        <span class="field-label ff-req">직업 (직무 위주)</span>
        <input type="text" class="input" id="ff-job" maxlength="30" placeholder="예: IT 프로덕트 디자이너" />
        <div class="ff-err" data-ff-err="job"></div>

        <span class="field-label ff-req">회사 / 팀</span>
        <input type="text" class="input" id="ff-affiliation" maxlength="40" placeholder="예: 카카오모빌리티 플랫폼개발팀" />
        <label class="ff-check"><input type="checkbox" id="ff-noaff" /> 소속없음 (프리랜서 · 학생 · 구직 중 등)</label>
        <div class="ff-err" data-ff-err="affiliation"></div>

        <span class="field-label ff-req">거주지 (구/동까지만)</span>
        <input type="text" class="input" id="ff-residence" maxlength="20" placeholder="예: 성남 분당구" />
        <div class="ff-err" data-ff-err="residence"></div>

        <span class="field-label ff-req">취미 (쉼표로 구분, 최대 5개)</span>
        <input type="text" class="input" id="ff-hobbies" maxlength="80" placeholder="예: 러닝, 전시, 요리" />
        <div class="ff-err" data-ff-err="hobbies"></div>

        <span class="field-label ff-req">이상형 <span class="ff-count" id="ff-idealType-count">0/100</span></span>
        <input type="text" class="input" id="ff-idealType" maxlength="100" placeholder="예: 대화가 잘 통하고 운동 좋아하는 사람" />
        <div class="ff-err" data-ff-err="idealType"></div>

        <div class="ff-group">내 지인을 소개합니다</div>
        <span class="field-label ff-req">이 지인과 나는</span>
        <div class="ff-chips">${chips('relation')}</div>
        <div class="ff-err" data-ff-err="relation"></div>

        <span class="field-label ff-req">소개글 <span class="ff-count" id="ff-intro-count">0/${FF_INTRO_MAX}</span></span>
        <div class="ff-hint">다른 주선자에게 잘 어필될 수 있도록 어떤 사람인지 상세히 적어주세요! 상세히 적을수록 잘 매칭될 확률이 높아져요!</div>
        <textarea class="input" id="ff-intro" maxlength="${FF_INTRO_MAX}" rows="7" placeholder="예: 대학 때부터 8년째 알고 지낸 친구예요. 약속 시간을 칼같이 지키고, 웃음 코드가 잘 맞아서 같이 있으면 편해요. 주말엔 한강에서 러닝하고 요리하는 걸 좋아해요."></textarea>
        <div class="ff-err" data-ff-err="intro"></div>

        <span class="field-label">지인 연락처 (휴대폰, 대시 없이 숫자만)</span>
        <div class="ff-hint">소개 의사 확인 알림톡을 보내고, 소개가 성사되면 상대에게 전하는 데 써요. 서버에만 저장되고 카드나 목록에는 보이지 않아요. 지인에게 먼저 동의를 받아 주세요.</div>
        <input type="tel" class="input" id="ff-contact" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="숫자만 입력 (예: 01012345678)" oninput="this.value = this.value.replace(/[^0-9]/g, '').slice(0, 11)" />
        <div class="ff-err" data-ff-err="contact"></div>

        <div class="ff-group">선택 정보</div>
        <span class="field-label">음주</span>
        <div class="ff-chips">${chips('drinking')}</div>
        <span class="field-label">흡연</span>
        <div class="ff-chips">${chips('smoking')}</div>
        <span class="field-label">종교</span>
        <div class="ff-chips">${chips('religion')}</div>

        <button class="btn btn-dark" id="ff-submit" style="width:100%; margin-top:20px;" onclick="submitNewFriend()">등록 완료</button>
      </div>
    </div>`);

  const sheet = document.getElementById('add-sheet');
  sheet.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-ff-chip]');
    if (!chip) return;
    ffChoice[chip.dataset.ffChip] = chip.dataset.value;
    ffSetError(chip.dataset.ffChip, '');
    ffRenderChips();
  });
  ['idealType', 'intro'].forEach((k) => document.getElementById('ff-' + k).addEventListener('input', ffUpdateCounts));
  sheet.addEventListener('input', (e) => { if (e.target.id && e.target.id.startsWith('ff-')) ffSetError(e.target.id.slice(3), ''); });
  document.getElementById('ff-file').addEventListener('change', ffOnFiles);
  document.getElementById('ff-noaff').addEventListener('change', ffSyncAffiliation);
  document.getElementById('ff-birthYear').addEventListener('input', ffSyncAgeHint);
}

// ---------- 열기 · 채우기 ----------
function openAddFriendSheet(id) {
  ensureFriendSheet();
  const m = id ? myFriends.find((x) => x.id === id) : null;
  ffEditingId = m ? m.id : null;
  document.getElementById('ff-title').textContent = m ? '지인 프로필 수정' : '새 지인 등록하기';
  document.getElementById('ff-submit').textContent = m ? '수정 완료' : '등록 완료';

  const val = (k, v) => { document.getElementById('ff-' + k).value = v ?? ''; };
  val('name', m?.name);
  // 예전 프로필(나이만 있음)은 나이로 출생년도를 거꾸로 채운다
  val('birthYear', m?.birthYear || (m?.age ? FF_THIS_YEAR - m.age : ''));
  ffSyncAgeHint();
  val('height', m?.height);
  val('school', m?.school);
  val('job', m?.job);
  // 연락처는 서버가 내려 주지 않는다. 등록돼 있으면 비워 두고 '바꿀 때만 입력'으로 안내
  val('contact', '');
  document.getElementById('ff-contact').placeholder = m?.hasContact ? '등록돼 있어요 (바꿀 때만 숫자로 입력)' : '숫자만 입력 (예: 01012345678)';
  const noAff = m?.affiliation === FF_NO_AFFILIATION;
  val('affiliation', noAff ? '' : m?.affiliation);
  document.getElementById('ff-noaff').checked = noAff;
  ffSyncAffiliation();
  val('residence', m?.residence);
  val('hobbies', (m?.hobbies || []).join(', '));
  val('idealType', m?.idealType ?? m?.ideal);
  val('intro', m?.intro ?? m?.comment ?? m?.quote); // 예전 데이터는 한마디를 소개글로
  ffChoice.gender = m?.gender || '';
  ffChoice.relation = m?.relation || '';
  ffChoice.drinking = m?.drinking || '비공개';
  ffChoice.smoking = m?.smoking || '비공개';
  ffChoice.religion = m?.religion || '비공개';

  ffPhotos = (m?.photos || []).slice();
  ffSelected = ffPhotos.length ? 0 : -1;
  ffRec = null;
  document.querySelectorAll('[data-ff-err]').forEach((el) => { el.textContent = ''; });
  ffRenderChips();
  ffUpdateCounts();
  ffRenderPhotos();
  document.getElementById('add-sheet').classList.add('open');
  document.getElementById('add-sheet-body').scrollTop = 0;
}

function ffSyncAgeHint() {
  const y = Number(document.getElementById('ff-birthYear').value);
  document.getElementById('ff-age-hint').textContent = y >= 1900 && y <= FF_THIS_YEAR ? `올해 ${ffAgeOf(y)}세` : '';
}

// '소속없음'을 체크하면 회사/팀 칸을 비우고 막는다
const FF_NO_AFFILIATION = '소속없음';
function ffSyncAffiliation() {
  const off = document.getElementById('ff-noaff').checked;
  const input = document.getElementById('ff-affiliation');
  input.disabled = off;
  if (off) { input.value = ''; ffSetError('affiliation', ''); }
}

function ffRenderChips() {
  document.querySelectorAll('[data-ff-chip]').forEach((c) => {
    c.classList.toggle('active', ffChoice[c.dataset.ffChip] === c.dataset.value);
  });
}

function ffUpdateCounts() {
  [['idealType', 100], ['intro', FF_INTRO_MAX]].forEach(([k, max]) => {
    document.getElementById(`ff-${k}-count`).textContent = `${document.getElementById('ff-' + k).value.length}/${max}`;
  });
}

function ffSetError(key, msg) {
  const el = document.querySelector(`[data-ff-err="${key}"]`);
  if (el) el.textContent = msg;
}

// ---------- 사진 후보 ----------
function ffRenderPhotos() {
  const tiles = ffPhotos.map((src, i) => {
    const r = ffRec && ffRec.photos[i];
    const isBest = ffRec && ffRec.best === i;
    return `
      <div class="ff-ph ${i === ffSelected ? 'sel' : ''}" style="background-image:url('${src}')" role="button" tabindex="0"
           aria-label="사진 ${i + 1}${i === ffSelected ? ', 대표 사진' : ', 눌러서 대표로'}" onclick="ffSelect(${i})"
           onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();ffSelect(${i});}">
        <span class="ff-ph-no">${i === ffSelected ? '대표' : '사진 ' + (i + 1)}</span>
        <button type="button" class="ff-ph-x" aria-label="사진 ${i + 1} 빼기" onclick="event.stopPropagation(); ffRemove(${i})">X</button>
        ${r ? `<span class="ff-ph-score ${isBest ? 'best' : ''}">${isBest ? 'AI 추천 · ' : ''}${r.score}점</span>` : ''}
      </div>`;
  }).join('');
  const add = ffPhotos.length < FF_MAX_PHOTOS
    ? `<button type="button" class="ff-add" onclick="document.getElementById('ff-file').click()">
         <b>+</b><span>${ffPhotos.length ? '후보 추가' : '사진 추가'}</span><span>${ffPhotos.length}/${FF_MAX_PHOTOS}</span>
       </button>`
    : '';
  document.getElementById('ff-photos').innerHTML = tiles + add;

  const btn = document.getElementById('ff-ai-btn');
  btn.disabled = ffBusy || ffPhotos.length < 2;
  btn.textContent = ffBusy ? 'AI가 사진을 비교하는 중...' : ffPhotos.length < 2 ? '사진 2장 이상이면 AI가 골라 드려요' : 'AI 사진 추천 받기';
  ffRenderRec();
}

function ffRenderRec() {
  const box = document.getElementById('ff-rec');
  if (!ffRec) { box.innerHTML = ''; return; }
  const n = ffRec.best + 1;
  box.innerHTML = `
    <div class="ff-rec">
      <div class="ff-rec-title">사진 ${n}${n === 2 ? '를' : '을'} 추천해요</div>
      <div>${ffEsc(ffRec.reason)}</div>
      <ul>
        ${ffRec.photos.map((p, i) => `
          <li><b>사진 ${i + 1} · ${p.score}점</b><br>${ffEsc(p.good)}${p.tip ? `<br><span class="ff-muted">팁: ${ffEsc(p.tip)}</span>` : ''}</li>`).join('')}
      </ul>
      ${ffSelected !== ffRec.best ? `<button type="button" class="btn btn-sm" style="margin-top:8px;" onclick="ffSelect(${ffRec.best})">추천 사진을 대표로 쓰기</button>` : ''}
      <div class="ff-note">참고 의견이에요. 최종 선택은 주선자님이 해 주세요. ${ffRec.source === 'ai'
        ? '(AI가 표정·조명·구도·배경을 비교했어요)'
        : '(AI 서버에 연결하지 못해 얼굴 크기·밝기·선명도·가림만 비교한 간이 분석이에요)'}</div>
    </div>`;
}

function ffSelect(i) { ffSelected = i; ffSetError('photos', ''); ffRenderPhotos(); }

function ffRemove(i) {
  ffPhotos.splice(i, 1);
  if (ffSelected === i) ffSelected = ffPhotos.length ? 0 : -1;
  else if (ffSelected > i) ffSelected--;
  ffRec = null;
  ffRenderPhotos();
}

// 4:5 비율로 가운데를 잘라(센터 크롭) 최대 720×900 JPEG로 줄인다.
// 큰 사진(수천 px)·가로/세로로 긴 사진도 카드 비율에 맞고, 서버 한도(1.5MB)와 localStorage 용량 안에 들어간다.
const FF_OUT_W = 720, FF_OUT_H = 900;
async function ffLoadImage(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });   // EXIF 회전 반영
  } catch {
    // createImageBitmap이 못 여는 브라우저/형식이면 <img>로 다시 시도
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally { URL.revokeObjectURL(url); }
  }
}
async function ffResize(file) {
  const src = await ffLoadImage(file);
  const sw = src.width, sh = src.height;
  if (!sw || !sh) throw new Error('empty image');
  const ratio = FF_OUT_W / FF_OUT_H;
  // 원본에서 4:5 영역을 가운데로 잘라낸다
  let cw = sw, ch = sh;
  if (sw / sh > ratio) cw = sh * ratio; else ch = sw / ratio;
  const cx = (sw - cw) / 2, cy = (sh - ch) / 2;
  // 원본이 작으면 키우지 않는다
  const scale = Math.min(1, FF_OUT_W / cw);
  const c = document.createElement('canvas');
  c.width = Math.round(cw * scale);
  c.height = Math.round(ch * scale);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, cx, cy, cw, ch, 0, 0, c.width, c.height);
  if (src.close) src.close();
  return c.toDataURL('image/jpeg', 0.85);
}

async function ffOnFiles(e) {
  const files = [...e.target.files].slice(0, FF_MAX_PHOTOS - ffPhotos.length);
  e.target.value = '';
  if (!files.length) return;
  ffSetError('photos', '');
  let failed = 0;
  for (const f of files) {
    try { ffPhotos.push(await ffResize(f)); } catch { failed++; }
  }
  if (ffSelected < 0 && ffPhotos.length) ffSelected = 0;
  ffRec = null;
  ffRenderPhotos();
  if (failed) ffSetError('photos', '사용할 수 없는 사진이 있어 빼고 올렸어요.');
}

// ---------- AI 사진 추천: 서버(Gemini) → 실패하면 간이 분석 ----------
async function ffRecommend() {
  if (ffPhotos.length < 2 || ffBusy) return;
  ffBusy = true;
  ffRec = null;
  ffRenderPhotos();
  try {
    ffRec = await ffRecommendByServer().catch(ffRecommendLocal);
    ffSelected = ffRec.best;
  } catch {
    showToast('사진을 분석하지 못했어요. 다시 시도해 주세요');
  }
  ffBusy = false;
  ffRenderPhotos();
}

async function ffRecommendByServer() {
  const res = await fetch(`${FF_PHOTO_API}/recommend`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ photos: ffPhotos, gender: ffChoice.gender || null }),
    signal: AbortSignal.timeout(20000)
  });
  const r = await res.json();
  if (!res.ok || !Array.isArray(r.photos) || r.photos.length !== ffPhotos.length) throw new Error(r.error || 'HTTP ' + res.status);
  return { ...r, source: 'ai' };
}

async function ffRecommendLocal() {
  const [metrics] = await Promise.all([
    Promise.all(ffPhotos.map(ffMeasure)),
    new Promise((r) => setTimeout(r, 600)) // 분석 중 상태가 보이도록 잠깐 기다린다
  ]);
  return { ...ffScore(metrics), source: 'local' };
}

// 사진 한 장을 잰다: 피부색 영역(얼굴·목) 크기와 밝기, 그 영역의 선명도, 눈 높이가 가려졌는지
async function ffMeasure(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const W = 160, H = Math.round(160 * img.height / img.width);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;

  const n = W * H, lum = new Float32Array(n);
  let skin = 0, skinL = 0, all = 0, x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = y * W + x, i = p * 4, r = d[i], g = d[i + 1], b = d[i + 2];
      const L = 0.299 * r + 0.587 * g + 0.114 * b;
      lum[p] = L; all += L;
      if (r > 95 && g > 40 && b > 20 && r > g && r > b && r - Math.min(g, b) > 15 && Math.abs(r - g) > 15) {
        skin++; skinL += L;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  // 선명도: 얼굴 영역(못 찾으면 가운데)의 라플라시안 분산
  const fx0 = skin ? x0 : W * 0.25, fx1 = skin ? x1 : W * 0.75, fy0 = skin ? y0 : H * 0.2, fy1 = skin ? y1 : H * 0.7;
  let lap = 0, lapSq = 0, k = 0;
  for (let y = Math.max(1, Math.floor(fy0)); y < Math.min(H - 1, fy1); y++) {
    for (let x = Math.max(1, Math.floor(fx0)); x < Math.min(W - 1, fx1); x++) {
      const p = y * W + x, v = 4 * lum[p] - lum[p - 1] - lum[p + 1] - lum[p - W] - lum[p + W];
      lap += v; lapSq += v * v; k++;
    }
  }
  // 눈 높이 띠에서 아주 어두운 픽셀 비율 (선글라스 · 가림 · 어두운 얼굴)
  let dark = 0, band = 0;
  if (skin) {
    const bh = y1 - y0, bw = x1 - x0;
    for (let y = Math.round(y0 + bh * 0.2); y < y0 + bh * 0.4; y++) {
      for (let x = Math.round(x0 + bw * 0.2); x < x0 + bw * 0.8; x++) { band++; if (lum[y * W + x] < 45) dark++; }
    }
  }
  return {
    face: skin / n,                                  // 피부색 영역 비율 (얼굴이 크게 나왔는지)
    faceL: skin ? skinL / skin : (all / n) * 0.6,    // 얼굴 밝기 0~255
    sharp: k ? lapSq / k - (lap / k) ** 2 : 0,       // 클수록 선명
    cover: band ? dark / band : 0                    // 눈가가 가려진 정도
  };
}

// 후보끼리 비교해 점수를 매긴다 (얼굴 크기 · 선명도는 후보 중 최고 대비 상대값)
function ffScore(ms) {
  const maxSharp = Math.max(...ms.map((m) => m.sharp), 1);
  const maxFace = Math.max(...ms.map((m) => m.face), 0.001);
  const photos = ms.map((m) => {
    const face = Math.min(100, 100 * Math.sqrt(m.face / maxFace));
    const sharp = Math.min(100, 100 * Math.sqrt(m.sharp / maxSharp));
    const bright = Math.max(0, 100 - Math.abs(m.faceL - 190) * 0.8);
    const coverPenalty = m.cover > 0.05 ? Math.min(35, (m.cover - 0.05) * 250) : 0;
    const raw = 0.4 * face + 0.25 * sharp + 0.35 * bright - coverPenalty;
    const score = Math.round(Math.max(30, Math.min(97, 30 + raw * 0.68)));

    const issues = [];
    if (coverPenalty > 5) issues.push(['눈가가 가려졌거나 얼굴이 어둡게 나왔어요.', '선글라스 없이 얼굴이 밝게 보이는 사진이 좋아요.']);
    if (bright < 60) issues.push(['얼굴 쪽이 어두워요.', '밝은 곳에서 찍은 사진이 좋아요.']);
    if (sharp < 30) issues.push(['사진이 흐릿해요.', '초점이 또렷한 사진이 좋아요.']);
    if (face < 40) issues.push(['얼굴이 작게 나와 잘 안 보여요.', '얼굴과 상반신이 크게 나온 사진이 좋아요.']);
    const strengths = [];
    if (face >= 80) strengths.push('얼굴이 크게 잘 보여요');
    if (bright >= 70) strengths.push('밝게 나왔어요');
    if (sharp >= 60) strengths.push('선명해요');
    return {
      score,
      good: issues.length ? issues.map((x) => x[0]).join(' ') : `${strengths.join(', ') || '무난해요'}.`,
      tip: issues.length ? issues[0][1] : '',
      strengths
    };
  });
  const best = photos.reduce((b, p, i) => (p.score > photos[b].score ? i : b), 0);
  const s = photos[best].strengths;
  const reason = `${s.length ? s.join(', ') + '. ' : ''}후보 중 첫인상이 가장 좋아 상대가 선택할 가능성이 높아요.`;
  return { best, reason, photos: photos.map(({ score, good, tip }) => ({ score, good, tip })) };
}

// ---------- 소개글 요약: 서버(Gemini) → 실패하면 첫 문장 ----------
// 공통 데이터의 comment(100자 이내, 카드에 보이는 한마디)에 요약을 넣는다.
// 짧은 문자열 해시 (요약에 쓴 정보가 바뀌었는지 비교용)
function ffHash(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// 소개글 요약 + 해시태그(최대 3개)를 한 번에 받는다.
//   서버에 닿지 못하면 요약 = 소개글 첫 문장, 해시태그 = 취미 앞 3개
async function ffSummarize(text, info = {}) {
  const localTags = (info.hobbies || []).map((h) => String(h).replace(/[#\s]/g, '')).filter(Boolean).slice(0, 3);
  try {
    const res = await fetch(`${FF_PHOTO_API}/summarize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, profile: info }),
      signal: AbortSignal.timeout(10000)
    });
    const r = await res.json();
    if (res.ok && r.summary) {
      const tags = Array.isArray(r.hashtags) ? r.hashtags.slice(0, 3) : [];
      return { text: String(r.summary).slice(0, 100), source: 'ai', hashtags: tags.length ? tags : localTags, hashtagSource: tags.length ? 'ai' : 'local' };
    }
  } catch { /* 서버에 닿지 못함 → 아래 첫 문장 */ }
  return { text: ffFirstSentence(text), source: 'local', hashtags: localTags, hashtagSource: 'local' };
}

function ffFirstSentence(text, max = 60) {
  const t = String(text).replace(/\s+/g, ' ').trim();
  const m = t.match(/^.+?[.!?。](?=\s|$)/);
  const first = (m ? m[0] : t).trim();
  return first.length > max ? first.slice(0, max - 1) + '…' : first;
}

// ---------- 저장 ----------
let ffSaving = false;
async function submitNewFriend() {
  if (ffSaving) return;
  const v = (k) => document.getElementById('ff-' + k).value.trim();
  const hobbies = v('hobbies').split(/[,，]/).map((s) => s.trim()).filter(Boolean);
  const birthYear = Number(v('birthYear')), height = Number(v('height'));
  const age = ffAgeOf(birthYear);
  const errors = {};
  if (!ffPhotos.length) errors.photos = '사진을 1장 이상 올려 주세요.';
  if (!v('name')) errors.name = '별명이나 이니셜을 적어 주세요.';
  if (!ffChoice.gender) errors.gender = '성별을 골라 주세요.';
  if (!/^\d{4}$/.test(v('birthYear')) || !(age >= 19 && age <= 60)) errors.birthYear = `${FF_THIS_YEAR - 60}~${FF_THIS_YEAR - 19}년생까지 등록할 수 있어요.`;
  if (!(height >= 140 && height <= 210)) errors.height = '140~210 사이로 적어 주세요.';
  if (!v('school')) errors.school = '학교를 적어 주세요.';
  if (!v('job')) errors.job = '직업을 적어 주세요.';
  const noAff = document.getElementById('ff-noaff').checked;
  if (!noAff && !v('affiliation')) errors.affiliation = '회사/팀을 적거나 "소속없음"을 체크해 주세요.';
  if (!v('residence')) errors.residence = '거주지를 적어 주세요.';
  if (!hobbies.length) errors.hobbies = '취미를 1개 이상 적어 주세요.';
  else if (hobbies.length > 5) errors.hobbies = '취미는 5개까지만 적을 수 있어요.';
  if (!v('idealType')) errors.idealType = '이상형을 적어 주세요.';
  if (!ffChoice.relation) errors.relation = '이 지인과의 관계를 골라 주세요.';
  if (!v('intro')) errors.intro = '소개글을 적어 주세요.';
  const contact = v('contact').replace(/\D/g, '');
  if (contact && !/^01[016789]\d{7,8}$/.test(contact)) errors.contact = '휴대폰 번호를 숫자만 입력해 주세요. 예: 01012345678';

  document.querySelectorAll('[data-ff-err]').forEach((el) => { el.textContent = errors[el.dataset.ffErr] || ''; });
  const first = Object.keys(errors)[0];
  if (first) {
    showToast('빠진 항목을 확인해 주세요');
    document.querySelector(`[data-ff-err="${first}"]`).scrollIntoView({ block: 'center', behavior: 'smooth' });
    return;
  }

  // 고른 사진 1장만 저장한다
  const photos = [ffPhotos[ffSelected >= 0 ? ffSelected : 0]];

  const prev = ffEditingId ? myFriends.find((x) => x.id === ffEditingId) : null;
  const intro = v('intro');

  // 요약 · 해시태그에 쓰는 정보가 바뀌었을 때만 다시 만든다
  const info = { gender: ffChoice.gender, job: v('job'), residence: v('residence'), hobbies, idealType: v('idealType'), relation: ffChoice.relation };
  const sig = ffHash(JSON.stringify([intro, info]));
  let summary = prev && prev.summarySig === sig && prev.comment && prev.hashtags
    ? { text: prev.comment, source: prev.commentSource || 'local', hashtags: prev.hashtags, hashtagSource: prev.hashtagSource || 'local' }
    : null;
  if (!summary) {
    ffSaving = true;
    const btn = document.getElementById('ff-submit');
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'AI가 요약 · 해시태그를 만드는 중...';
    summary = await ffSummarize(intro, info);
    btn.disabled = false;
    btn.textContent = label;
    ffSaving = false;
  }

  const friend = {
    id: prev ? prev.id : 'm_' + Date.now(),
    status: prev ? prev.status : '탐색 중',
    name: v('name'), gender: ffChoice.gender, birthYear, age, height,
    school: v('school'), job: v('job'), affiliation: noAff ? FF_NO_AFFILIATION : v('affiliation'), residence: v('residence'), hobbies,
    idealType: v('idealType'), photos,
    relation: ffChoice.relation, intro,                       // 관계 · 소개글 원문 (공통 데이터에 추가 요청 필드)
    comment: summary.text, commentSource: summary.source,     // 카드에 보이는 한마디 = 소개글 요약
    hashtags: summary.hashtags, hashtagSource: summary.hashtagSource, tags: summary.hashtags,   // 카드의 해시태그 (최대 3개)
    summarySig: sig,
    religion: ffChoice.religion, smoking: ffChoice.smoking, drinking: ffChoice.drinking,
    // 화살 쏘기 시트(arrow.js) 등 기존 화면이 읽는 필드
    meta: `${age}세 · ${ffChoice.gender} · ${v('residence')}`, quote: summary.text, ideal: v('idealType')
  };

  // 크루 로그인 상태면 서버에 저장하고, 서버가 돌려준 프로필(사진은 서버 주소)로 바꾼다
  let saved = friend;
  if (typeof QupApi !== 'undefined' && QupApi.loggedIn) {
    const btn = document.getElementById('ff-submit');
    const label = btn.textContent;
    ffSaving = true;
    btn.disabled = true;
    btn.textContent = '서버에 저장하는 중...';
    try {
      // 연락처는 서버로만 보내고, 이 기기(localStorage)에는 남기지 않는다
      saved = await QupApi.saveProfile(contact ? { ...friend, contact } : friend, prev ? prev.id : null);
    } catch (e) {
      showToast('저장하지 못했어요');
      ffSetError('photos', '');
      alert(e.message);
      return;
    } finally {
      ffSaving = false;
      btn.disabled = false;
      btn.textContent = label;
    }
  }

  const next = prev ? myFriends.map((x) => (x.id === prev.id ? saved : x)) : [saved, ...myFriends];
  try {
    localStorage.setItem('qup_bw_my_friends', JSON.stringify(next));
  } catch {
    showToast('저장 공간이 부족해요. 사진 수를 줄여 주세요');
    return;
  }
  myFriends = next;
  closeSheet('add-sheet');
  showToast(prev ? '지인 프로필을 수정했어요' : '내 지인이 등록됐어요');
  rerender();
}
