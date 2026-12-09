// ============================================================
// QUP 서버 연결 — 담당: ley.im
// 크루 로그인(가입/로그인/로그아웃) + 지인 프로필 저장 API + 로그인 시트 UI
//
// 사용: data.js, shared.js 다음에 불러온다.
//   QupApi.loggedIn / QupApi.user           로그인 상태
//   await QupApi.myProfiles()                내가 등록한 지인 (서버)
//   await QupApi.allProfiles()               서버에 등록된 모든 지인 (크루 픽 피드 연동용)
//   await QupApi.saveProfile(friend, id?)    등록(id 없음) / 수정
//   await QupApi.deleteProfile(id)
//   openAuthSheet(onDone)                    로그인 · 가입 시트
//
// 탐색 · 찜 · 화살 · 당사자 수락 (서버 스펙: millie.on 요청)
//   프로필 응답: ownerId, owner{team,name,level}, mine, region(권역), status(화살로 계산)
//                다른 크루 지인에는 intro · 비공개 종교/흡연/음주가 없고, 연락처는 누구에게도 내려 주지 않는다 (내 지인은 hasContact)
//   await QupApi.likes()                         [{ myProfileId, targetProfileId, createdAt }]
//   await QupApi.like(myProfileId, targetProfileId)      await QupApi.unlike(myProfileId, targetProfileId)
//   await QupApi.sendArrow(fromProfileId, toProfileId, memo)   → arrow (CUPID_REVIEW)
//   await QupApi.sentArrows()  await QupApi.receivedArrows()   → [arrow]
//   await QupApi.reviewArrow(arrowId, ok)                       → arrow (WAITING | CUPID_DECLINED)
//     arrow: { id, fromProfileId, toProfileId, from, to, fromDeleted, toDeleted, memo,
//              status: CUPID_REVIEW | CUPID_DECLINED | WAITING | MATCHED | DECLINED | EXPIRED,
//              result: '성사' | '미성사' | null, createdAt, reviewedAt, expiresAt, decidedAt }
//   await QupApi.invite(token)                   당사자 링크(invite.html?t=토큰) 내용, 로그인 없음
//   await QupApi.respondInvite(token, accept)    한 번만. 성사되면 남성 쪽 응답에 contact(여성 연락처)
//   await QupApi.notifications()                 알림톡 대신 쌓아 둔 알림 (내 알림 + 내 지인에게 갈 수락 링크)
//
// 서버: Cloudflare Worker (저장소 밖 qup-photo-worker). 사내망에서는 workers.dev 가 막혀 있어
//       휴대폰 데이터 등 사외망에서 써야 한다.
// localStorage 키: qup_auth_token, qup_auth_user, (개발용) qup_photo_api
// ============================================================

// 개발용: 주소에 ?api=local 을 붙이면 로컬 서버(wrangler dev, 8787)를 쓰고, ?api=prod 로 되돌린다. (이 브라우저에 기억)
(function pickApiFromUrl() {
  const api = new URLSearchParams(location.search).get('api');
  if (api === 'local') saveState('qup_photo_api', 'http://localhost:8787');
  if (api === 'prod') localStorage.removeItem('qup_photo_api');
})();
const QUP_API = loadState('qup_photo_api', 'https://qup-photo.qup-photo-worker.workers.dev');
const QUP_API_IS_LOCAL = QUP_API.startsWith('http://localhost');

const QupApi = {
  token: loadState('qup_auth_token', null),
  user: loadState('qup_auth_user', null),
  get loggedIn() { return !!this.token; },

  async req(method, path, body) {
    let res;
    try {
      res = await fetch(QUP_API + path, {
        method,
        headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(this.token ? { Authorization: 'Bearer ' + this.token } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(20000)
      });
    } catch {
      throw new Error('서버에 연결하지 못했어요. 사내망에서는 막혀 있어요. 휴대폰 데이터로 시도해 주세요.');
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && this.token) this.clear();
    if (!res.ok) throw new Error(data.error || `요청에 실패했어요. (${res.status})`);
    return data;
  },

  setSession({ token, user }) {
    this.token = token; this.user = user;
    saveState('qup_auth_token', token); saveState('qup_auth_user', user);
  },
  clear() {
    this.token = null; this.user = null;
    localStorage.removeItem('qup_auth_token'); localStorage.removeItem('qup_auth_user');
  },

  async signup(form) { this.setSession(await this.req('POST', '/api/auth/signup', form)); return this.user; },
  async login(email, password) { this.setSession(await this.req('POST', '/api/auth/login', { email, password })); return this.user; },
  async logout() { try { await this.req('POST', '/api/auth/logout'); } catch { /* 서버에 못 닿아도 이 기기에서는 로그아웃 */ } this.clear(); },

  async myProfiles() { return (await this.req('GET', '/api/profiles?mine=1')).profiles; },
  async allProfiles() { return (await this.req('GET', '/api/profiles')).profiles; },
  async saveProfile(friend, id) {
    return (await (id ? this.req('PUT', `/api/profiles/${encodeURIComponent(id)}`, friend) : this.req('POST', '/api/profiles', friend))).profile;
  },
  async deleteProfile(id) { await this.req('DELETE', `/api/profiles/${encodeURIComponent(id)}`); },

  // 찜
  async likes() { return (await this.req('GET', '/api/likes')).likes; },
  async like(myProfileId, targetProfileId) { return (await this.req('POST', '/api/likes', { myProfileId, targetProfileId })).like; },
  async unlike(myProfileId, targetProfileId) { await this.req('DELETE', `/api/likes/${encodeURIComponent(myProfileId)}/${encodeURIComponent(targetProfileId)}`); },

  // 화살
  async sendArrow(fromProfileId, toProfileId, memo) { return (await this.req('POST', '/api/arrows', { fromProfileId, toProfileId, memo: memo || '' })).arrow; },
  async sentArrows() { return (await this.req('GET', '/api/arrows/sent')).arrows; },
  async receivedArrows() { return (await this.req('GET', '/api/arrows/received')).arrows; },
  async reviewArrow(id, ok) { return (await this.req('POST', `/api/arrows/${encodeURIComponent(id)}/review`, { ok: !!ok })).arrow; },

  // 당사자 수락 (로그인 없음)
  async invite(token) { return this.req('GET', `/api/invite/${encodeURIComponent(token)}`); },
  async respondInvite(token, accept) { return this.req('POST', `/api/invite/${encodeURIComponent(token)}/respond`, { accept: !!accept }); },

  // 알림 (알림톡 채널이 생기기 전까지 화면에서 확인)
  async notifications() { return (await this.req('GET', '/api/notifications')).notifications; }
};

// ---------- 로그인 · 가입 시트 ----------
let qaMode = 'login';
let qaOnDone = null;

function openAuthSheet(onDone) {
  qaOnDone = onDone;
  if (!document.getElementById('auth-sheet')) {
    document.body.insertAdjacentHTML('beforeend', `
      <div class="sheet-backdrop" id="auth-sheet">
        <div class="sheet">
          <div class="sheet-title"><span id="qa-title">크루 로그인</span><button class="close-btn" onclick="closeSheet('auth-sheet')">X</button></div>
          <div class="filter-row" style="padding-bottom:4px;">
            <button type="button" class="chip" id="qa-tab-login" onclick="qaSetMode('login')">로그인</button>
            <button type="button" class="chip" id="qa-tab-signup" onclick="qaSetMode('signup')">처음이에요 (가입)</button>
          </div>
          <div id="qa-signup-only">
            <span class="field-label">LDAP 아이디</span>
            <input type="text" class="input" id="qa-name" maxlength="30" placeholder="예: julie.sp" autocomplete="username" autocapitalize="none" spellcheck="false" />
            <span class="field-label">공동체</span>
            <select class="input" id="qa-community" onchange="qaCommunityChange()">
              <option value="">공동체를 선택하세요</option>
              ${(typeof COMMUNITIES !== 'undefined' ? COMMUNITIES : ['카카오', '카카오모빌리티']).map((c) => `<option value="${c}">${c}</option>`).join('')}
              <option value="__other">기타 (직접 입력)</option>
            </select>
            <input type="text" class="input" id="qa-community-other" maxlength="30" placeholder="공동체 이름을 입력하세요" style="display:none; margin-top:8px;" />
            <div class="card-sub" style="margin-top:6px;">보증 배지에 "공동체 + LDAP 아이디"로 보여요.</div>
          </div>
          <span class="field-label">회사 이메일</span>
          <input type="email" class="input" id="qa-email" maxlength="100" placeholder="name@kakaomobility.com" autocomplete="username" />
          <span class="field-label">비밀번호</span>
          <input type="password" class="input" id="qa-password" maxlength="64" placeholder="영문+숫자 8자 이상" autocomplete="current-password" />
          <div id="qa-invite-wrap">
            <span class="field-label">초대 코드 <span style="font-family:var(--font-body); font-weight:400; color:var(--muted);">(받았다면)</span></span>
            <input type="text" class="input" id="qa-invite" maxlength="40" placeholder="팀에서 받은 초대 코드" />
          </div>
          <div id="qa-error" style="margin-top:10px; font-size:12px; font-weight:700;"></div>
          <button class="btn btn-dark" id="qa-submit" style="width:100%; margin-top:14px;" onclick="qaSubmit()">로그인</button>
          <div class="card-sub" style="margin-top:10px;">카카오 공동체 회사 이메일로만 가입할 수 있어요. 해커톤 목업이라 메일 인증은 생략했어요.</div>
        </div>
      </div>`);
    document.getElementById('auth-sheet').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') qaSubmit(); });
  }
  document.getElementById('qa-error').textContent = '';
  qaSetMode('login');
  document.getElementById('auth-sheet').classList.add('open');
}

function qaCommunityChange() {
  const other = document.getElementById('qa-community').value === '__other';
  const box = document.getElementById('qa-community-other');
  box.style.display = other ? '' : 'none';
  if (other) box.focus();
}
function qaCommunity() {
  const sel = document.getElementById('qa-community').value;
  return sel === '__other' ? document.getElementById('qa-community-other').value.trim() : sel;
}

function qaSetMode(mode) {
  qaMode = mode;
  const signup = mode === 'signup';
  document.getElementById('qa-tab-login').classList.toggle('active', !signup);
  document.getElementById('qa-tab-signup').classList.toggle('active', signup);
  document.getElementById('qa-signup-only').style.display = signup ? '' : 'none';
  document.getElementById('qa-invite-wrap').style.display = signup ? '' : 'none';
  document.getElementById('qa-title').textContent = signup ? '크루 가입' : '크루 로그인';
  document.getElementById('qa-submit').textContent = signup ? '가입하고 시작하기' : '로그인';
  document.getElementById('qa-password').autocomplete = signup ? 'new-password' : 'current-password';
  document.getElementById('qa-error').textContent = '';
}

async function qaSubmit() {
  const v = (id) => document.getElementById(id).value.trim();
  const btn = document.getElementById('qa-submit');
  const err = document.getElementById('qa-error');
  if (btn.disabled) return;
  err.textContent = '';
  if (qaMode === 'signup') {
    if (!/^[a-z0-9._-]{2,30}$/i.test(v('qa-name'))) { err.textContent = 'LDAP 아이디를 영문으로 입력해 주세요. 예: julie.sp'; return; }
    if (!qaCommunity()) { err.textContent = '공동체를 선택해 주세요.'; return; }
  }
  btn.disabled = true;
  const label = btn.textContent;
  btn.textContent = '잠시만요...';
  try {
    const user = qaMode === 'signup'
      ? await QupApi.signup({ name: v('qa-name'), team: qaCommunity(), company: qaCommunity(), email: v('qa-email'), password: document.getElementById('qa-password').value, inviteCode: v('qa-invite') })
      : await QupApi.login(v('qa-email'), document.getElementById('qa-password').value);
    document.getElementById('qa-password').value = '';
    closeSheet('auth-sheet');
    showToast(`${user.name}님, 반가워요`);
    if (qaOnDone) qaOnDone(user);
  } catch (e) {
    err.textContent = e.message;
  }
  btn.disabled = false;
  btn.textContent = label;
}
