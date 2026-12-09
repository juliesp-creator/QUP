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
//   openAuthSheet(onDone)                    로그인 · 가입 시트 (LDAP 아이디 = 이메일 @ 앞, 공동체 = 이메일 도메인. 둘 다 자동)
//   await QupApi.me()                        내 정보 { user(+createdAt), stats{ friends, sentArrows, receivedArrows, inProgress, matched } }
//   await QupApi.profile(id)                 지인 상세 (소개글 원문 intro 포함. 목록에는 intro 가 없다)
//   openProfileDetail(profileOrId)           지인 상세 카드 시트 (입력한 정보 + 소개글 전체)
//   qupSummaryHtml(profile)                  카드의 한 줄 요약 HTML. AI 가 만든 요약이면 앞에 [AI 요약] 라벨
//   qupTagsOf(profile)                       카드의 해시태그 (등록할 때 AI 가 뽑은 최대 3개, 없으면 취미 3개)
//                                            카드의 [상세보기]에서 부르면 된다. 서버 지인이면 소개글 원문을 불러와 채운다.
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
// 주선자 채팅 (chat.html 요청). 화살 하나 = 채팅방 하나, 보낸 쪽 · 받은 쪽 주선자만 (그 외 403)
//   await QupApi.messages(arrowId, after?)       [{ id, arrowId, mine, text, createdAt(ISO) }]  after(ISO) 이후만
//   await QupApi.sendMessage(arrowId, text)      → message. 500자까지, 연락처·SNS 계정이 있으면 400
//                                                끝난 화살(CUPID_DECLINED · DECLINED · EXPIRED)은 409 (읽기만)
//   await QupApi.markRead(arrowId)               읽음 처리
//   화살 목록(sentArrows / receivedArrows)의 각 화살: unread(내가 안 읽은 메시지 수), chatOpen(보낼 수 있는지)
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
    if (!res.ok) throw Object.assign(new Error(data.error || `요청에 실패했어요. (${res.status})`), { status: res.status });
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
  // 내 정보: { user{ id, email, name, team, company, createdAt }, stats{ friends, sentArrows, receivedArrows, inProgress, matched } }
  async me() {
    const r = await this.req('GET', '/api/me');
    this.user = { ...(this.user || {}), ...r.user }; saveState('qup_auth_user', this.user);
    return r;
  },
  async logout() { try { await this.req('POST', '/api/auth/logout'); } catch { /* 서버에 못 닿아도 이 기기에서는 로그아웃 */ } this.clear(); },

  async myProfiles() { return (await this.req('GET', '/api/profiles?mine=1')).profiles; },
  async allProfiles() { return (await this.req('GET', '/api/profiles')).profiles; },
  async profile(id) { return (await this.req('GET', `/api/profiles/${encodeURIComponent(id)}`)).profile; },   // 상세: 소개글 원문 포함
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
  async notifications() { return (await this.req('GET', '/api/notifications')).notifications; },

  // 주선자 채팅 (화살 하나 = 채팅방 하나, 양쪽 주선자만)
  async messages(arrowId, after) { return (await this.req('GET', `/api/arrows/${encodeURIComponent(arrowId)}/messages${after ? `?after=${encodeURIComponent(after)}` : ''}`)).messages; },
  async sendMessage(arrowId, text) { return (await this.req('POST', `/api/arrows/${encodeURIComponent(arrowId)}/messages`, { text })).message; },
  async markRead(arrowId) { await this.req('POST', `/api/arrows/${encodeURIComponent(arrowId)}/read`); }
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
          <span class="field-label">회사 이메일</span>
          <input type="email" class="input" id="qa-email" maxlength="100" placeholder="name@kakaomobility.com" autocomplete="username" oninput="qaShowCompany()" />
          <div class="card-sub" id="qa-company-hint" style="margin-top:6px;"></div>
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

// 공동체는 회사 이메일 도메인으로 정해진다 (서버도 같은 표로 정한다). 화면에서는 미리 보여 주기만 한다.
const QUP_COMPANY_BY_DOMAIN = {
  'kakaocorp.com': '카카오', 'kakaomobility.com': '카카오모빌리티', 'kakaobank.com': '카카오뱅크',
  'kakaopaycorp.com': '카카오페이', 'kakaopaysec.com': '카카오페이증권', 'kakaoent.com': '카카오엔터테인먼트',
  'kakaogames.com': '카카오게임즈', 'kakaostyle.com': '카카오스타일', 'kakaopiccoma.com': '카카오픽코마',
  'kakaoenterprise.com': '카카오엔터프라이즈', 'kakaohealthcare.com': '카카오헬스케어', 'kakaovx.com': '카카오VX'
};
function qaCompanyOf(email) { return QUP_COMPANY_BY_DOMAIN[String(email || '').trim().toLowerCase().split('@')[1] || ''] || ''; }
function qaShowCompany() {
  const hint = document.getElementById('qa-company-hint');
  if (!hint) return;
  const email = document.getElementById('qa-email').value.trim();
  const company = qaCompanyOf(email);
  const ldap = email.split('@')[0];
  hint.style.display = qaMode === 'signup' ? '' : 'none';
  hint.textContent = company && ldap ? `LDAP 아이디: ${ldap} · 공동체: ${company} (이메일로 자동 확인)`
    : /@[^@\s]+\.[^@\s]+$/.test(email) ? '카카오 공동체 회사 이메일로만 가입할 수 있어요.'
    : 'LDAP 아이디와 공동체는 회사 이메일로 자동으로 정해져요. 보증 배지에 "공동체 + LDAP 아이디"로 보여요.';
}

function qaSetMode(mode) {
  qaMode = mode;
  const signup = mode === 'signup';
  document.getElementById('qa-tab-login').classList.toggle('active', !signup);
  document.getElementById('qa-tab-signup').classList.toggle('active', signup);
  document.getElementById('qa-invite-wrap').style.display = signup ? '' : 'none';
  document.getElementById('qa-title').textContent = signup ? '크루 가입' : '크루 로그인';
  document.getElementById('qa-submit').textContent = signup ? '가입하고 시작하기' : '로그인';
  document.getElementById('qa-password').autocomplete = signup ? 'new-password' : 'current-password';
  document.getElementById('qa-error').textContent = '';
  qaShowCompany();
}

async function qaSubmit() {
  const v = (id) => document.getElementById(id).value.trim();
  const btn = document.getElementById('qa-submit');
  const err = document.getElementById('qa-error');
  if (btn.disabled) return;
  err.textContent = '';
  if (qaMode === 'signup') {
    if (!qaCompanyOf(v('qa-email'))) { err.textContent = '카카오 공동체 회사 이메일로 가입해 주세요.'; return; }
  }
  btn.disabled = true;
  const label = btn.textContent;
  btn.textContent = '잠시만요...';
  try {
    const user = qaMode === 'signup'
      ? await QupApi.signup({ email: v('qa-email'), password: document.getElementById('qa-password').value, inviteCode: v('qa-invite') })
      : await QupApi.login(v('qa-email'), document.getElementById('qa-password').value);
    document.getElementById('qa-password').value = '';
    closeSheet('auth-sheet');
    showToast(`${user.name}님, 반가워요`);
    if (qaOnDone) qaOnDone(user);
  } catch (e) {
    if (qaMode === 'signup' && e.status === 409) qaShowAlreadyJoined(v('qa-email'));
    else err.textContent = e.message;
  }
  btn.disabled = false;
  btn.textContent = label;
}

// 가입하려는 이메일이 이미 있으면 팝업으로 알리고, 그 이메일로 로그인하게 이어 준다
function qaShowAlreadyJoined(email) {
  document.getElementById('qa-dup')?.remove();
  if (!document.getElementById('qa-dup-style')) {
    document.head.insertAdjacentHTML('beforeend', `<style id="qa-dup-style">
      .qa-dup { position: fixed; inset: 0; z-index: 90; display: flex; align-items: center; justify-content: center; padding: 24px; background: rgba(35, 42, 31, .45); }
      .qa-dup-card { width: 100%; max-width: 300px; text-align: center; background: var(--surface, #fff); border: 2px solid var(--line, #333); border-radius: 18px; padding: 22px 18px 16px; box-shadow: 0 10px 30px rgba(0,0,0,.2); }
      .qa-dup-card .card-title { margin-bottom: 6px; }
      .qa-dup-card .card-sub { margin-bottom: 16px; line-height: 1.5; word-break: break-all; }
      .qa-dup-card .btn { width: 100%; }
      .qa-dup-card .btn + .btn { margin-top: 8px; }
    </style>`);
  }
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  document.body.insertAdjacentHTML('beforeend', `
    <div class="qa-dup" id="qa-dup" role="alertdialog" aria-modal="true" aria-labelledby="qa-dup-title" onclick="if(event.target===this) this.remove()">
      <div class="qa-dup-card">
        <div class="card-title" id="qa-dup-title">이미 가입된 계정이에요.</div>
        <div class="card-sub">${esc(email)}<br/>이 이메일로 로그인해 주세요.</div>
        <button class="btn btn-dark" onclick="qaDupToLogin()">로그인하기</button>
        <button class="btn" onclick="document.getElementById('qa-dup').remove()">닫기</button>
      </div>
    </div>`);
}
function qaDupToLogin() {
  document.getElementById('qa-dup')?.remove();
  const email = document.getElementById('qa-email').value;
  qaSetMode('login');
  document.getElementById('qa-email').value = email;
  const pw = document.getElementById('qa-password');
  pw.value = '';
  pw.focus();
}

// ------------------------------------------------------------
// 로그인 가림막: 로그아웃 상태면 화면(#app-main)을 흐리게 가리고 로그인 · 가입을 안내한다.
//   위쪽 바 · 아래 탭은 그대로 쓸 수 있다. 로그인하면 새로고침해서 서버 데이터로 다시 그린다.
//   당사자 수락 화면(invite.html)은 로그인 없이 쓰므로 가리지 않는다.
//   다른 화면에서 끄려면 이 파일보다 먼저 window.QUP_NO_LOGIN_GATE = true
// ------------------------------------------------------------
function qupMountLoginGate() {
  const off = window.QUP_NO_LOGIN_GATE || /invite\.html$/.test(location.pathname) || localStorage.getItem('qup_demo') === '1';   // 시연 모드(demo.html)는 샘플 데이터로 바로 보여 준다
  const main = document.getElementById('app-main');
  document.getElementById('qup-gate')?.remove();
  document.body.classList.remove('qup-gated');
  if (QupApi.loggedIn || off || !main) return;

  if (!document.getElementById('qup-gate-style')) {
    document.head.insertAdjacentHTML('beforeend', `<style id="qup-gate-style">
      body.qup-gated #app-main { filter: blur(7px); pointer-events: none; user-select: none; }
      body.qup-gated { overflow: hidden; }
      body.qup-gated .top-bar .bell { pointer-events: none; opacity: .35; }   /* 화살 알림(목업)도 막는다 */
      .qup-gate { position: fixed; inset: 0; z-index: 35; display: flex; align-items: center; justify-content: center; padding: 24px; }
      body:has(.sheet-backdrop.open) .qup-gate { visibility: hidden; }   /* 글래스 테마 시트는 비쳐 보여서, 시트가 열려 있으면 가림막 카드를 숨긴다 */
      .qup-gate-card { width: 100%; max-width: 320px; text-align: center; background: var(--surface, #fff); border: 2px solid var(--line, #333); border-radius: 18px; padding: 22px 18px 18px; box-shadow: 0 10px 30px rgba(0,0,0,.18); }
      .qup-gate-card img { width: 64px; height: 64px; object-fit: contain; margin-bottom: 6px; }
      .qup-gate-card .card-title { margin-bottom: 6px; }
      .qup-gate-card .card-sub { margin-bottom: 14px; line-height: 1.5; }
    </style>`);
  }
  document.body.classList.add('qup-gated');
  document.body.insertAdjacentHTML('beforeend', `
    <div class="qup-gate" id="qup-gate" role="dialog" aria-modal="true" aria-labelledby="qup-gate-title">
      <div class="qup-gate-card">
        <img src="chunsik-head.png" alt="" onerror="this.remove()" />
        <div class="card-title" id="qup-gate-title">크루 로그인이 필요해요</div>
        <div class="card-sub">큡은 카카오 공동체 크루끼리 지인을 소개하는 서비스예요.<br/>로그인하면 크루들이 등록한 지인을 볼 수 있어요.</div>
        <button class="btn btn-dark" style="width:100%;" onclick="openAuthSheet(() => location.reload())">로그인 · 가입</button>
      </div>
    </div>`);
}
document.addEventListener('DOMContentLoaded', qupMountLoginGate);

// ------------------------------------------------------------
// 지인 상세 카드 (시트): 주선자가 입력한 정보와 소개글 전체를 보여 준다.
//   카드에는 AI 한 줄 요약만, 상세에는 소개글 원문까지.
//   openProfileDetail(profile)  — 카드에 쓰던 프로필 객체 (또는 myFriends / 서버 id)
// ------------------------------------------------------------
const qpdEsc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let qpdCurrent = null;

async function openProfileDetail(profileOrId) {
  let p = typeof profileOrId === 'string'
    ? ((typeof myFriends !== 'undefined' && myFriends.find((x) => x.id === profileOrId)) || { id: profileOrId })
    : profileOrId;
  if (!p) return;
  qpdCurrent = p.id;
  if (!document.getElementById('qpd-sheet')) {
    document.head.insertAdjacentHTML('beforeend', `<style>
      .qpd-photo { width: 100%; aspect-ratio: 4 / 5; max-height: 52vh; border-radius: 16px; background: var(--sub, #eee) center / cover no-repeat; margin-bottom: 14px; display: flex; align-items: center; justify-content: center; font-size: 40px; color: var(--muted, #999); }
      .qpd-thumbs { display: flex; gap: 6px; margin: -6px 0 14px; }
      .qpd-thumbs button { width: 48px; height: 60px; border-radius: 8px; border: 2px solid transparent; background: center / cover no-repeat; cursor: pointer; padding: 0; }
      .qpd-thumbs button.on { border-color: var(--line, #333); }
      .qpd-name { font-size: 20px; margin: 6px 0 2px; }
      .qpd-sec { margin-top: 18px; }
      .qpd-sec h4 { margin: 0 0 8px; font-size: 13px; color: var(--muted, #777); font-weight: 700; }
      .qpd-info { display: grid; grid-template-columns: 76px 1fr; gap: 7px 10px; font-size: 14px; margin: 0; }
      .qpd-info dt { color: var(--muted, #777); }
      .qpd-info dd { margin: 0; }
      .qpd-intro { white-space: pre-wrap; word-break: keep-all; line-height: 1.7; font-size: 14.5px; background: var(--surface, #fff); border: 1.5px solid var(--soft-line, #ddd); border-radius: 14px; padding: 14px; }
      .qpd-sum { font-size: 13px; color: var(--muted, #777); margin-bottom: 8px; }
    </style>`);
    document.body.insertAdjacentHTML('beforeend', `
      <div class="sheet-backdrop" id="qpd-sheet" onclick="if(event.target===this) closeSheet('qpd-sheet')">
        <div class="sheet">
          <div class="sheet-title"><span>지인 상세</span><button class="close-btn" onclick="closeSheet('qpd-sheet')" aria-label="닫기">X</button></div>
          <div id="qpd-body"></div>
        </div>
      </div>`);
  }
  qpdRender(p, !p.intro && QupApi.loggedIn);
  document.getElementById('qpd-sheet').classList.add('open');

  // 서버 지인이면 상세(소개글 원문 포함)를 불러온다
  if (QupApi.loggedIn && /^p_/.test(p.id || '') && !p.intro) {
    try {
      const full = await QupApi.profile(p.id);
      if (qpdCurrent === p.id) qpdRender({ ...p, ...full }, false);
    } catch (e) {
      if (qpdCurrent === p.id) qpdRender(p, false, e.message);
    }
  }
}

function qpdShow(btn) {
  document.getElementById('qpd-photo').style.backgroundImage = `url("${btn.dataset.src}")`;
  btn.parentNode.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === btn));
}

function qpdRender(p, loading, error) {
  const e = qpdEsc;
  const photos = (p.photos || []).filter(Boolean);
  const thisYear = new Date().getFullYear();
  const birth = p.birthYear ? `${p.birthYear}년생 (올해 ${thisYear - p.birthYear}세)` : p.age ? `${p.age}세` : '';
  const pub = (v) => (v && v !== '비공개' ? v : '');
  const rows = [
    ['나이', birth], ['성별', p.gender], ['키', p.height ? `${p.height}cm` : ''],
    ['거주지', p.residence || p.region], ['직업', p.job], ['회사 / 팀', p.affiliation], ['학교', p.school],
    ['음주', pub(p.drinking)], ['흡연', pub(p.smoking)], ['종교', pub(p.religion)]
  ].filter(([, v]) => v);
  const v = p.voucher || p.owner;
  const voucher = v && (v.team || v.name) ? `${[v.team, v.name].filter(Boolean).join(' ')} 크루 보증` : '';
  const intro = p.intro
    ? `<div class="qpd-intro">${e(p.intro)}</div>`
    : `<div class="qpd-intro" style="color:var(--muted,#777);">${loading ? '소개글을 불러오는 중...' : error ? `소개글을 불러오지 못했어요. ${e(error)}` : e(p.comment || p.quote || '소개글이 없어요.')}</div>`;

  document.getElementById('qpd-body').innerHTML = `
    <div class="qpd-photo" id="qpd-photo" ${photos[0] ? `style="background-image:url('${e(photos[0])}')"` : ''}>${photos[0] ? '' : e(String(p.name || '?').slice(0, 1))}</div>
    ${photos.length > 1 ? `<div class="qpd-thumbs">${photos.map((src, i) => `<button class="${i ? '' : 'on'}" style="background-image:url('${e(src)}')" data-src="${e(src)}" onclick="qpdShow(this)" aria-label="사진 ${i + 1}"></button>`).join('')}</div>` : ''}
    <div class="badge-row">
      ${p.status ? `<span class="pixel-badge dark">${e(p.status)}</span>` : ''}
      ${p.relation ? `<span class="pixel-badge gray">주선자의 ${e(p.relation)}</span>` : ''}
      ${voucher ? `<span class="pixel-badge gray">${e(voucher)}</span>` : ''}
    </div>
    <h2 class="card-title qpd-name">${e(p.name)}</h2>
    ${qupTagsOf(p).length ? `<div class="tags-row" style="margin:6px 0 4px;">${qupTagsOf(p).map((t) => `<span class="tag">#${e(t)}</span>`).join('')}</div>` : ''}
    <div class="card-sub">${e([p.age ? `${p.age}세` : '', p.gender, p.region].filter(Boolean).join(' · '))}</div>

    <div class="qpd-sec">
      <h4>주선자의 소개글</h4>
      ${p.comment && p.intro ? `<div class="qpd-sum">${qupSummaryHtml(p)}</div>` : ''}
      ${intro}
    </div>

    <div class="qpd-sec">
      <h4>기본 정보</h4>
      <dl class="qpd-info">${rows.map(([k, val]) => `<dt>${e(k)}</dt><dd>${e(val)}</dd>`).join('')}</dl>
    </div>

    ${p.idealType || p.ideal ? `<div class="qpd-sec"><h4>이상형</h4><div class="card-sub" style="font-size:14px;">${e(p.idealType || p.ideal)}</div></div>` : ''}
    ${(p.hobbies || []).length ? `<div class="qpd-sec"><h4>취미</h4><div class="card-sub" style="font-size:14px;">${p.hobbies.map(e).join(' · ')}</div></div>` : ''}
    <button class="btn" style="width:100%; margin-top:20px;" onclick="closeSheet('qpd-sheet')">닫기</button>`;
}

// ------------------------------------------------------------
// 카드 공통: AI 요약 라벨 · 해시태그
//   등록할 때 AI 가 소개글을 한 줄로 요약하고(comment, commentSource='ai'),
//   입력한 정보로 해시태그를 최대 3개 뽑는다(hashtags = tags). 서버는 tags 에 해시태그를 넣어 내려 준다.
// ------------------------------------------------------------
document.head.insertAdjacentHTML('beforeend', `<style>
  .qup-ai-label { display: inline-flex; align-items: center; gap: 3px; margin-right: 6px; padding: 1px 7px; border-radius: 999px;
    background: var(--btn-dark, #3b2a1d); color: #fff; font-size: 10.5px; font-weight: 700; line-height: 17px; vertical-align: 2px; letter-spacing: .02em; white-space: nowrap; }
  .qup-ai-label::before { content: '✦'; font-size: 9px; }
</style>`);

function qupSummaryHtml(p) {
  const text = (p && (p.comment || p.quote)) || '';
  const esc = String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return (p && p.commentSource === 'ai' ? '<span class="qup-ai-label">AI 요약</span>' : '') + esc;
}

function qupTagsOf(p) {
  if (!p) return [];
  const list = (p.hashtags && p.hashtags.length ? p.hashtags : p.tags && p.tags.length ? p.tags : p.hobbies) || [];
  return list.slice(0, 3);
}
