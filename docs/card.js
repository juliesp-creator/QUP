// ============================================================
// 탐색/찜 카드 렌더 — 담당: millie.on
// feed.html, likes.html 에서 cardHtml(c)로 사용한다.
// 카드 구성: 사진(아바타) + [크루 보증] 뱃지 / 나이·직업군·지역 / 주선자 한줄평 / 매력 태그 / 찜 / 상태 뱃지
// ============================================================

function cardHtml(c) {
  const isLiked = likes.includes(c.id);
  return `
    <article class="pixel-card">
      <div class="card-top">
        <div class="pixel-avatar">
          <img src="${AVATARS[c.crewLv]}" alt="Lv.${c.crewLv} 주선자 캐릭터" />
          <span class="avatar-tag">Lv.${c.crewLv}</span>
        </div>
        <div class="card-meta">
          <div class="badge-row">
            <span class="pixel-badge dark">케미 ${c.chemi}%</span>
            ${statusBadge(c.status)}
          </div>
          <h3 class="card-title">${c.name} · ${c.age}세</h3>
          <div class="card-sub">${c.job} · ${c.region}</div>
        </div>
      </div>
      <div style="margin-top:10px;"><span class="pixel-badge gray">[${c.crew}]</span></div>
      <div class="quote-box">${c.quote}</div>
      <div class="tags-row">
        ${c.tags.map(t => `<span class="tag">#${t}</span>`).join('')}
        <span class="tag">사진은 매칭 후 공개</span>
      </div>
      <div class="card-actions">
        <button class="btn ${isLiked ? 'btn-liked' : ''}" onclick="toggleLike('${c.id}')">${isLiked ? '찜 완료' : '찜하기'}</button>
        <button class="btn btn-dark" onclick="openArrowSheet('${c.id}')">화살 쏘기</button>
      </div>
    </article>`;
}
