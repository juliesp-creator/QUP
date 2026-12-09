// ============================================================
// Qup 매칭 알고리즘 (julie.sp) — 설명 가능한 점수 방식
//
//  1) 거르기  : 이성 조합만, 나이 차 10살 초과 제외, 흡연/비흡연 불일치 제외, 이미 화살 쏜 조합 제외
//  2) 점수    : 기본 95점(생활권 24 + 나이 19 + 취미 24 + 이상형 14 + 생활습관 14) + 보증 주선자 가산 5점 = 정확히 100점 만점
//               이상형은 양방향(내 지인→후보, 후보→내 지인)의 평균
//  3) 이유    : 점수에 크게 기여한 항목을 "같은 생활권 · 판교" 같은 문장으로 돌려준다.
//
// 사용:  Match.scorePair(내지인, 후보)  → { score, parts, reasons, blocked }
//        Match.recommend(내지인들, 후보들, { top: 3, excludePairs: [...] })
//        Match.bestScoreFor(후보, 내지인들) → 탐색 카드의 케미 % 로 쓸 수 있다.
// 필드명은 PROMPT.md 5번(공통 데이터) 기준: age, gender, residence, hobbies, idealType,
//   smoking, drinking, religion, comment. 옛 목업(meta/quote 문자열)도 읽어서 보정한다.
// ============================================================
const Match = (() => {
  // 기본 항목 합 95 + 보증 가산 5 = 100 (보증은 가산점이라 화면에서 '+5'로 따로 표시한다)
  const WEIGHTS = { region: 24, age: 19, hobby: 24, ideal: 14, lifestyle: 14, voucher: 5 };
  const BASE_MAX = 95;
  // 추천 사유 노출 우선순위: 생활권·취미·이상형을 나이보다 먼저 보여 준다
  const REASON_PRIORITY = { region: 1.3, hobby: 1.3, ideal: 1.3, lifestyle: 1, voucher: 0.9, age: 0.6 };
  // 이미 소개가 진행 중이거나 성사된 사람은 1순위 추천에서 뺀다 (다른 후보가 부족할 때만 뒤에 채움)
  const BUSY = ['주선자 조율 중', '성사', '소개 성사'];

  // ---------- 키워드 사전 ----------
  // 취미: 같은 개념이면 한 묶음으로 본다. '운동'은 상위 개념(러닝·테니스 등이 모두 포함).
  const HOBBY = {
    러닝: ['러닝', '달리기', '런닝', '마라톤'],
    운동: ['운동', '헬스', '테니스', '요가', '필라테스', '등산', '클라이밍', '수영', '골프', '자전거', '배드민턴', '러닝', '달리기', '런닝', '마라톤'],
    전시: ['전시', '미술', '갤러리', '건축', '박물관'],
    여행: ['여행', '캠핑', '드라이브'],
    요리: ['요리', '베이킹', '쿠킹'],
    맛집: ['맛집', '브런치', '카페', '와인', '커피', '디저트'],
    독서: ['독서', '책', '서점'],
    영화: ['영화', '드라마', '넷플릭스'],
    음악: ['음악', '공연', '콘서트', '피아노', '기타'],
    반려동물: ['반려', '댕', '냥', '강아지', '고양이'],
    게임: ['게임', '보드게임']
  };
  // 이상형 문장에서 뽑는 성향 키워드
  const TRAIT = {
    대화: ['대화', '티키타카', '경청', '이야기', '소통'],
    유머: ['유머', '웃'],
    배려: ['배려', '다정', '잘 챙', '둥글', '착'],
    성실: ['성실', '똑 부러', '책임'],
    차분: ['차분', '조용', '여유'],
    활발: ['활발', '밝은', '에너지', '외향']
  };
  const concepts = (dict, text) => {
    const t = String(text || '').replace(/\s+/g, ' ');
    const found = new Set();
    for (const [k, words] of Object.entries(dict)) if (words.some((w) => t.includes(w))) found.add(k);
    return found;
  };
  const inter = (a, b) => [...a].filter((x) => b.has(x));

  // ---------- 지역 ----------
  const areaOf = (r) => {
    const t = String(r || '');
    if (/판교|분당|성남/.test(t)) return 'pangyo';
    if (/서울|송파|강남|마포|성수|성동|서초|용산|종로/.test(t)) return 'seoul';
    return 'etc';
  };
  const AREA_NAME = { pangyo: '판교·분당', seoul: '서울', etc: '같은 지역' };
  const districtOf = (r) => (String(r || '').match(/(송파|강남|마포|성수|성동|서초|용산|종로|판교|분당)/) || [])[1] || '';

  // ---------- 정규화 (옛 목업과 새 폼 필드 모두 지원) ----------
  const parseMeta = (meta) => {
    const m = String(meta || '');
    return {
      age: Number((m.match(/(\d+)\s*세/) || [])[1]) || undefined,
      gender: (m.match(/여성|남성/) || [])[0],
      residence: m.split(' · ').slice(2).join(' ').trim() || undefined
    };
  };
  const norm = (p) => {
    const meta = parseMeta(p.meta);
    return {
      id: p.id,
      name: p.name,
      age: Number(p.age ?? meta.age) || 0,
      gender: p.gender ?? meta.gender ?? '',
      residence: p.residence ?? p.region ?? meta.residence ?? '',
      hobbies: Array.isArray(p.hobbies) ? p.hobbies : [],
      tags: Array.isArray(p.tags) ? p.tags : [],
      idealType: p.idealType ?? p.ideal ?? '',
      text: [p.comment, p.quote, ...(p.tags || []), ...(p.hobbies || [])].filter(Boolean).join(' '),
      smoking: p.smoking || (p.tags || []).find((t) => /비흡연/.test(t)) || '비공개',
      drinking: p.drinking || '비공개',
      religion: p.religion || '비공개',
      level: Number(p.crewLv ?? p.voucher?.level) || 0
    };
  };
  const unknown = (v) => !v || v === '비공개';
  const baseName = (n) => String(n || '').replace(/\s*\(가명\)/, '').trim();

  // ---------- 항목별 점수 (0~1 비율) ----------
  function regionFit(a, b) {
    const A = areaOf(a.residence), B = areaOf(b.residence);
    const da = districtOf(a.residence), db = districtOf(b.residence);
    if (A === B && da && da === db) return { r: 1, why: `같은 동네 · ${da}` };
    if (A === B) return { r: 0.8, why: `같은 생활권 · ${AREA_NAME[A]}` };
    if ((A === 'seoul' && B === 'pangyo') || (A === 'pangyo' && B === 'seoul')) return { r: 0.5, why: '서울·판교 출퇴근 가능 거리' };
    return { r: 0.15, why: '' };
  }
  function ageFit(a, b) {
    const d = Math.abs(a.age - b.age);
    const r = d <= 2 ? 1 : d === 3 ? 0.85 : d === 4 ? 0.7 : d === 5 ? 0.5 : d <= 7 ? 0.3 : 0.1;
    return { r, d, why: d === 0 ? '동갑' : `나이 ${d}살 차이` };
  }
  function hobbyFit(a, b) {
    const A = concepts(HOBBY, [...a.hobbies, ...a.tags].join(' '));
    const B = concepts(HOBBY, [...b.hobbies, ...b.tags].join(' '));
    const shared = inter(A, B);
    const specific = shared.filter((k) => k !== '운동');
    // 구체 취미가 겹치면 1점씩, '운동' 상위 개념만 겹치면 0.5점
    const pts = specific.length + (shared.includes('운동') && !specific.includes('러닝') ? 0.5 : 0);
    const names = shared.filter((k) => k !== '운동' || !specific.length);
    return { r: Math.min(1, pts / 2), why: names.length ? `취미 겹침 · ${names.slice(0, 3).join(', ')}` : '' };
  }
  function idealFit(a, b) {
    const want = new Set([...concepts(TRAIT, a.idealType), ...concepts(HOBBY, a.idealType)]);
    if (!want.size) return { r: 0.5, why: '' };
    const have = new Set([...concepts(TRAIT, b.text), ...concepts(HOBBY, b.text)]);
    const hit = inter(want, have);
    return { r: hit.length / want.size, why: hit.length ? `이상형 키워드 · ${hit.slice(0, 3).join(', ')}` : '' };
  }
  function lifestyleFit(a, b) {
    let pts = 0, max = 15; const why = [];
    // 흡연 (6)
    if (unknown(a.smoking) || unknown(b.smoking)) pts += 3;
    else if (a.smoking === b.smoking) { pts += 6; if (a.smoking === '비흡연') why.push('둘 다 비흡연'); }
    else if (a.smoking === '비흡연' && b.smoking === '흡연') pts += 0;
    else pts += 3;
    // 음주 (5)
    const ORDER = ['안 마심', '가끔', '자주'];
    if (unknown(a.drinking) || unknown(b.drinking)) pts += 3;
    else {
      const d = Math.abs(ORDER.indexOf(a.drinking) - ORDER.indexOf(b.drinking));
      pts += d === 0 ? 5 : d === 1 ? 3 : 0;
      if (d === 0) why.push('음주 성향 같음');
    }
    // 종교 (4)
    if (unknown(a.religion) || unknown(b.religion)) pts += 2;
    else if (a.religion === b.religion) { pts += 4; why.push('종교 같음'); }
    return { r: pts / max, why: why.join(', ') };
  }

  // ---------- 한 쌍 점수 ----------
  function scorePair(friendRaw, candRaw) {
    const f = norm(friendRaw), c = norm(candRaw);
    // 1) 거르기
    if (f.gender && c.gender && f.gender === c.gender) return { score: 0, blocked: '같은 성별', parts: {}, reasons: [] };
    if (f.age && c.age && Math.abs(f.age - c.age) > 10) return { score: 0, blocked: '나이 차 10살 초과', parts: {}, reasons: [] };
    if ((f.smoking === '비흡연' && c.smoking === '흡연') || (f.smoking === '흡연' && c.smoking === '비흡연')) {
      return { score: 0, blocked: '흡연 여부 불일치', parts: {}, reasons: [] };
    }
    // 2) 점수
    const R = regionFit(f, c), A = ageFit(f, c), H = hobbyFit(f, c), L = lifestyleFit(f, c);
    // 이상형은 양방향 평균: 내 지인의 이상형 vs 후보, 후보의 이상형 vs 내 지인
    const I1 = idealFit(f, c), I2 = idealFit(c, f);
    const I = { r: (I1.r + I2.r) / 2, why: (I1.r >= I2.r ? I1.why : I2.why) || I1.why || I2.why };
    const V = c.level >= 5 ? 1 : c.level >= 3 ? 0.6 : 0;
    const parts = {
      region: Math.round(R.r * WEIGHTS.region),
      age: Math.round(A.r * WEIGHTS.age),
      hobby: Math.round(H.r * WEIGHTS.hobby),
      ideal: Math.round(I.r * WEIGHTS.ideal),
      lifestyle: Math.round(L.r * WEIGHTS.lifestyle),
      voucher: Math.round(V * WEIGHTS.voucher)
    };
    const score = Math.min(100, Object.values(parts).reduce((s, v) => s + v, 0));
    // 3) 이유: 해당 항목 만점의 절반 이상인 것만, 기여도 큰 순서
    const cand = [
      { k: 'region', r: R.r, why: R.why }, { k: 'age', r: A.r, why: A.why }, { k: 'hobby', r: H.r, why: H.why },
      { k: 'ideal', r: I.r, why: I.why }, { k: 'lifestyle', r: L.r, why: L.why },
      { k: 'voucher', r: V, why: c.level >= 3 ? `신뢰 주선자 Lv.${c.level} 보증` : '' }
    ].filter((x) => x.r >= 0.5 && x.why)
      .sort((x, y) => y.r * WEIGHTS[y.k] * REASON_PRIORITY[y.k] - x.r * WEIGHTS[x.k] * REASON_PRIORITY[x.k]);
    return { score, blocked: '', parts, reasons: cand.slice(0, 3).map((x) => x.why) };
  }

  // ---------- 추천 ----------
  // excludePairs: [{ friend:'유진', cand:'도현' }] (이름은 '(가명)' 없이) / excludeIds: [{ friendId, candId }] — 이미 화살 쏜 조합
  function recommend(friends, cands, opts = {}) {
    const top = opts.top ?? 3;
    const skip = new Set((opts.excludePairs || []).map((p) => `${baseName(p.friend)}|${baseName(p.cand)}`));
    const skipIds = new Set((opts.excludeIds || []).map((p) => `${p.friendId}|${p.candId}`));   // 이미 화살을 쏜 조합(ID 기준)
    const out = [];
    for (const f of friends) for (const c of cands) {
      if (skip.has(`${baseName(f.name)}|${baseName(c.name)}`)) continue;
      if (skipIds.has(`${f.id}|${c.id}`)) continue;
      const r = scorePair(f, c);
      if (r.blocked || r.score < (opts.minScore ?? 40)) continue;
      out.push({ friendId: f.id, candId: c.id, score: r.score, parts: r.parts, reasons: r.reasons,
        busy: BUSY.includes(f.status) || BUSY.includes(c.status) });
    }
    out.sort((x, y) => y.score - x.score);
    // 고르는 순서: ① 진행 중이 아닌 조합 중 지인·후보가 모두 처음 나오는 것
    //             ② 부족하면 같은 지인/후보가 겹쳐도 진행 중이 아닌 것
    //             ③ 그래도 부족하면 진행 중(주선자 조율 중·성사)인 조합 (역시 겹치지 않는 것 먼저)
    const free = out.filter((p) => !p.busy), busy = out.filter((p) => p.busy);
    const picked = [], usedF = new Set(), usedC = new Set(), taken = new Set();
    const take = (list, strict) => {
      for (const p of list) {
        if (picked.length >= top) return;
        const key = p.friendId + '|' + p.candId;
        if (taken.has(key)) continue;
        if (strict && (usedF.has(p.friendId) || usedC.has(p.candId))) continue;
        picked.push(p); taken.add(key); usedF.add(p.friendId); usedC.add(p.candId);
      }
    };
    take(free, true); take(free, false); take(busy, true); take(busy, false);
    return picked;
  }

  // 후보 한 명의 대표 케미 % = 내 지인들 중 가장 잘 맞는 점수
  function bestScoreFor(cand, friends) {
    let best = 0;
    for (const f of friends) { const r = scorePair(f, cand); if (!r.blocked) best = Math.max(best, r.score); }
    return best;
  }

  // 채팅 목록에서 이미 화살 쏜 조합 뽑기 ('유진 ↔ 도현' → { friend:'유진', cand:'도현' })
  function pairsFromChats(chatList) {
    return (chatList || []).map((c) => String(c.pairLabel || '').split('↔').map((s) => s.trim()))
      .filter((p) => p.length === 2 && p[0] && p[1]).map(([friend, cand]) => ({ friend, cand }));
  }

  return { WEIGHTS, BASE_MAX, BUSY, scorePair, recommend, bestScoreFor, pairsFromChats };
})();
if (typeof module !== 'undefined') module.exports = Match;
