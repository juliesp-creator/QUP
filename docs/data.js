// ============================================================
// 공통 목업 데이터 (오너만 수정 — 필드 추가/변경은 PROMPT.md 5번 기준)
// ============================================================

// 가입할 때 고르는 공동체(계열사) 목록. 보증 배지에는 '공동체 + LDAP 아이디'가 붙는다. 예: 카카오모빌리티 julie.sp 크루 보증
const COMMUNITIES = ['카카오', '카카오엔터테인먼트', '카카오모빌리티', '카카오뱅크', '카카오페이', '카카오엑스', '카카오게임즈', '카카오스타일', '카카오헬스케어'];

// 주선자 레벨별 큐피드 춘식이 (크레용 그림, 투명 PNG 5종)
const AVATARS = {
  1: 'cupid-lv1.png',
  2: 'cupid-lv2.png',
  3: 'cupid-lv3.png',
  4: 'cupid-lv4.png',
  5: 'cupid-lv5.png'
};

const LEVELS = [
  { lv: 'Lv.1', name: '수습 큐피트', alias: '활시위 연습생', item: '나무 활과 깃털 화살', cond: '첫 프로필 등록 완료', perk: '기본 매칭권 제공', img: AVATARS[1] },
  { lv: 'Lv.2', name: '견습 큐피트', alias: '오작교 인턴', item: '날개 달린 하트 편지', cond: '첫 매칭 성사 (상호 연락처 교환 1회)', perk: '프로필 카드에 [신뢰 주선자] 태그 부착', img: AVATARS[2] },
  { lv: 'Lv.3', name: '정식 큐피트', alias: '판교 명사수', item: '과녁 명중 하트 화살', cond: '매칭 3회 이상 & 상호 수락률 30% 이상', perk: '주간 추천 피드 상단 노출 부스트', img: AVATARS[3] },
  { lv: 'Lv.4', name: '베테랑 큐피트', alias: '사랑의 코파일럿', item: '황금 화살통', cond: '매칭 7회 이상 & 상호 수락률 45% 이상', perk: '희망 조건(직군/연령대) 우선 매칭 요청권', img: AVATARS[4] },
  { lv: 'Lv.5', name: '마스터 큐피트', alias: '공동체 연애 조작단장', item: '천사 날개 + 왕관', cond: '매칭 15회 이상 & 애프터 성사 후기 3건 이상', perk: '공동체 통합 매칭 풀(전 계열사) 우선 열람권', img: AVATARS[5] },
  { lv: 'Hidden', name: '전설의 결혼정보회사', alias: '성혼의 신', item: '다이아몬드 웨딩링', cond: '실제 연애 6개월 이상 또는 결혼 커플 배출', perk: '명예의 전당 등재 + 오프라인 축하 리워드' }
];

// 상태 뱃지 4종 (탐색 카드, 내 지인 카드 공통)
const STATUSES = ['탐색 중', '화살 도착', '주선자 조율 중', '소개 성사'];

// 홈 상단 요약 / 알림 아이콘에 쓰는 받은 화살, 성사 수 (목업)
const MATCHED_COUNT = 1;

// 내가 받은 화살 (알림 아이콘 / 홈 '받은 화살') — 다른 주선자가 내 지인에게 쏜 화살
const INCOMING_ARROWS = [
  { id: 'in1', fromCrew: '카카오뱅크 kevin.da 크루', forFriend: '유진 (가명)', candidate: '도현 (가명)',
    memo: '둘 다 러닝 좋아하고 대화 템포가 비슷해서 잘 맞을 것 같아요!', time: '10분 전' },
  { id: 'in2', fromCrew: '카카오엔터테인먼트 luna.ds 크루', forFriend: '현우 (가명)', candidate: '서연 (가명)',
    memo: '조용한 데이트 취향이 같고 생활권이 가까워요.', time: '1시간 전' }
];
const ARROWS_RECEIVED = INCOMING_ARROWS.length;

// 탐색 피드의 지인 카드 (다른 주선자가 보증한 지인) — 전부 가명
const INITIAL_CANDIDATES = [
  { id: 'c1', status: '탐색 중', name: '지수 (가명)', age: 29, gender: '여성', region: '판교·분당', job: '외국계 브랜드 마케터',
    crew: '카카오모빌리티 jay.pl 크루 보증', crewLv: 3,
    quote: '일할 땐 똑 부러지는데 주말엔 전시회랑 브런치 좋아하는 차분하고 쿨한 성격이에요. 이야기 잘 들어주고 연락 템포 빠릅니다.',
    tags: ['전시·건축', '비흡연', '연락칼답'], chemi: 89,
    residence: '판교', height: 165, school: '이화여대', idealType: '유머 있고 대화가 잘 통하는 사람', photos: ['photos/jisu.jpg'], hobbies: ['전시', '브런치', '여행'], smoking: '비흡연', drinking: '가끔', religion: '비공개', demoContact: 'jisu.demo' },
  { id: 'c2', status: '화살 도착', name: '도현 (가명)', age: 32, gender: '남성', region: '서울', job: '핀테크 백엔드 개발자',
    crew: '카카오뱅크 kevin.da 크루 보증', crewLv: 1,
    quote: '말이 예쁘고 주변 사람 잘 챙겨요. 주말마다 한강 러닝 뛰고 요리 해먹는 갓생러입니다.',
    tags: ['한강러닝', '요리잘함', '180cm'], chemi: 94,
    residence: '서울 성수', height: 180, school: '한양대', idealType: '활동적이고 밝은 사람', photos: ['photos/dohyun.jpg'], hobbies: ['러닝', '요리', '독서'], smoking: '비흡연', drinking: '가끔', religion: '무교', demoContact: 'dohyun.demo' },
  { id: 'c3', status: '탐색 중', name: '서연 (가명)', age: 30, gender: '여성', region: '서울', job: '건축 인테리어 디자이너',
    crew: '카카오엔터테인먼트 luna.ds 크루 보증', crewLv: 5,
    quote: '감각 좋고 유머 코드가 엄청 웃겨요. 시끄러운 술자리보다 조용한 와인바나 여행 즐기는 편이에요.',
    tags: ['미감좋음', '와인·여행', '댕집사'], chemi: 86,
    residence: '서울 마포', height: 168, school: '홍익대', idealType: '차분하고 센스 있는 사람', photos: ['photos/seoyeon.jpg'], hobbies: ['와인', '여행', '반려견'], smoking: '비흡연', drinking: '가끔', religion: '무교', demoContact: 'seoyeon.demo' },
  { id: 'c4', status: '주선자 조율 중', name: '태윤 (가명)', age: 31, gender: '남성', region: '판교·분당', job: '대기업 전략기획',
    crew: '카카오페이 min.bz 크루 보증', crewLv: 3,
    quote: '성격이 둥글고 상대방 이야기 잘 들어줘요. 분당 살아서 판교·강남 쪽 퇴근 후 만남 편합니다.',
    tags: ['분당거주', '경청왕', '테니스'], chemi: 92,
    residence: '분당', height: 176, school: '연세대', idealType: '밝고 배려 깊은 사람', photos: ['photos/taeyun.jpg'], hobbies: ['테니스', '독서', '맛집'], smoking: '비흡연', drinking: '자주', religion: '비공개' }
];

// 내 지인 (내 화살통)
const INITIAL_MY_FRIENDS = [
  { id: 'm1', name: '유진 (가명)', meta: '29세 · 여성 · 서울 송파', job: '스타트업 프로덕트 매니저',
    quote: '대화 티키타카 최고고 밝은 에너지 가진 10년 지기 찐친', status: '주선자 조율 중',
    age: 29, gender: '여성', height: 163, school: '서강대', residence: '서울 송파', hobbies: ['러닝', '요리', '맛집'], idealType: '대화가 잘 통하고 운동 좋아하는 사람',
    smoking: '비흡연', drinking: '가끔', religion: '비공개', demoContact: 'yujin.demo' },
  { id: 'm2', name: '현우 (가명)', meta: '31세 · 남성 · 판교·분당', job: '로보틱스 연구원',
    quote: '성실하고 유머 감각 있는 대학원 동기, 1년째 솔로라 적극 추천', status: '화살 도착',
    age: 31, gender: '남성', height: 177, school: 'KAIST', residence: '판교', hobbies: ['전시', '여행', '로봇'], idealType: '조용한 데이트와 여행을 좋아하는 차분한 사람',
    smoking: '비흡연', drinking: '가끔', religion: '무교', demoContact: 'hyunwoo.demo' }
];

// ------------------------------------------------------------
// 호환 별칭 — PROMPT.md 5번 기준 이름과 옛 이름을 둘 다 채워 둔다.
//   기준(새) 이름 : residence · hobbies · comment · voucher({ team, name, level })
//   옛 이름       : region(권역) · tags · quote · crew / crewLv
// 화면은 어느 쪽 이름으로 읽어도 되고, 값은 한 곳에서만 고치면 된다.
// ------------------------------------------------------------
(function fillAliases() {
  const areaOf = (r) => (/판교|분당|성남/.test(r || '') ? '판교·분당' : /서울|송파|강남|마포|성수/.test(r || '') ? '서울' : (r || ''));
  INITIAL_CANDIDATES.forEach((c) => {
    c.comment = c.comment ?? c.quote;
    c.region = c.region ?? areaOf(c.residence);
    c.tags = c.tags ?? c.hobbies;
    const m = String(c.crew || '').match(/^(\S+)\s+(\S+)\s+크루/);   // '카카오모빌리티 jay.pl 크루 보증'
    c.voucher = c.voucher ?? { team: m ? m[1] : '', name: m ? m[2] : '', level: c.crewLv || 1 };
  });
  INITIAL_MY_FRIENDS.forEach((f) => {
    f.comment = f.comment ?? f.quote;
    f.region = f.region ?? areaOf(f.residence);
    f.tags = f.tags ?? f.hobbies;
    f.photos = f.photos ?? [];
    f.voucher = f.voucher ?? { team: '카카오모빌리티', name: 'mint.mp', level: 1 };
  });
})();

// 주선자 1:1 채팅
const INITIAL_CHATS = [
  { id: 'ch1', partnerCrew: '카카오뱅크 kevin.da 크루', pairLabel: '유진 ↔ 도현',
    messages: [
      { from: 'other', text: '안녕하세요! 보내주신 메모 보고 도현이한테 얘기해 봤는데 관심 있대요!' },
      { from: 'mine', text: '오 좋아요! 유진이도 러닝 좋아해서 둘이 대화 잘 통할 것 같아요.' }
    ] }
];
