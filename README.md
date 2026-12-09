# Qup (큡) 프로토타입

사내 크루 전용 주선자 중심 지인 매칭 앱의 해커톤 프로토타입입니다. 백엔드 없이 목업 데이터로 동작하는 정적 웹(HTML/CSS/JS)입니다.

- **최신 웹 URL**: https://juliesp-creator.github.io/QUP/
- **공용 프롬프트**: [PROMPT.md](PROMPT.md) — Claude에게 화면을 만들게 할 때 맨 앞에 붙여넣는 기준 문서
- `main`에 머지되면 1~2분 안에 위 URL에 자동 반영됩니다.

## 화면과 담당

| 화면 | 파일 | 담당 |
|---|---|---|
| 홈 | `docs/index.html` |julie.sp|
| 크루 픽 | `docs/feed.html` |millie.on|
| 찜 | `docs/likes.html` |millie.on|
| 내 화살통 | `docs/my.html` |ley.im|

새 화면(예: 지인 상세, 채팅방)을 추가할 때는 `docs/`에 새 HTML 파일을 만들고, 아래 "화면 파일 형식"을 따르세요.

## 파일 구조

```
docs/
  index.html  feed.html  likes.html  my.html   화면별 파일 (내 담당 파일만 수정)
  shared.css      디자인 토큰, 카드/버튼/탭 바 스타일   (오너만 수정)
  shared.js       상태, 하단 탭 바, 시트, 카드 렌더     (오너만 수정)
  data.js         목업 데이터, 레벨표                   (오너만 수정)
  *.png           춘식이, 레벨별 큐피드 춘식이(cupid-lv1~5.png)          (오너만 수정)
PROMPT.md         공용 프롬프트
```

### 화면 파일 형식

각 화면은 `mountShell('탭id')`로 공통 틀(상단 바, 하단 탭 바, 시트)을 붙이고, `renderPage()` 안에서 `#app-main`의 내용만 그립니다. 기존 파일(`feed.html` 등)을 참고하세요.

## 작업 방법

1. 저장소를 받습니다(clone). GitHub 웹에서 파일을 직접 수정해도 됩니다.
2. 브랜치를 만듭니다: `screen/<화면>-<이름>` (예: `screen/feed-hong`)
3. **내 담당 화면 파일만** 수정합니다. 공통 파일을 바꿔야 하면 오너에게 요청하세요.
4. Pull Request를 올립니다. 오너가 확인 후 `main`에 머지합니다.
5. 머지 후 1~2분 뒤 최신 웹 URL에서 확인합니다.

공통 파일은 한 사람만 수정해야 서로의 작업이 충돌하지 않습니다.

## 로컬에서 보기

```bash
cd docs
python3 -m http.server 8000
```

브라우저에서 `http://localhost:8000` 을 엽니다. 폰트는 CDN에서 불러오므로 인터넷이 필요합니다.

## 하지 말 것

- `main`에 직접 푸시
- 실제 사람의 이름, 사진, 연락처 등 개인정보 커밋 (샘플은 전부 가명)
- 토큰, 비밀번호 커밋
- 공통 파일(`shared.*`, `data.js`, 이미지)을 임의로 수정
