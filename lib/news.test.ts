import { describe, expect, it } from "vitest";
import { formatWon } from "../rules/helpers";
import { MIN_WAGE_BY_YEAR } from "../rules/standards";
import { NEWS, NEWS_CATEGORIES, findNews, latestNews, newsMeta } from "./news";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

describe("알바 소식 데이터", () => {
  it("소식이 3개 이상 있다", () => {
    expect(NEWS.length).toBeGreaterThanOrEqual(3);
  });

  it("모든 소식에 공식 출처(https 주소, 기관 이름, 글 제목)가 있다", () => {
    for (const item of NEWS) {
      expect(item.source.url, item.slug).toMatch(/^https:\/\/[^/]+\.(go\.kr|korea\.kr)(\/|$)/);
      expect(item.source.name.trim(), item.slug).not.toBe("");
      expect(item.source.title.trim(), item.slug).not.toBe("");
      expect(item.source.title, item.slug).not.toBe("TODO");
    }
  });

  it("slug는 주소에 쓸 수 있는 모양이고 겹치지 않는다", () => {
    for (const item of NEWS) expect(item.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(new Set(NEWS.map((item) => item.slug)).size).toBe(NEWS.length);
  });

  it("카테고리는 비었거나 칩 세 가지 중 하나이고, 날짜는 YYYY-MM-DD다", () => {
    for (const item of NEWS) {
      if (item.category) expect(NEWS_CATEGORIES, item.slug).toContain(item.category);
      expect(item.postedOn, item.slug).toMatch(ISO_DATE);
      expect(item.checkedOn, item.slug).toMatch(ISO_DATE);
    }
  });

  it("제목·요약·본문이 비어 있지 않다", () => {
    for (const item of NEWS) {
      expect(item.title.trim(), item.slug).not.toBe("");
      expect(item.summary.trim(), item.slug).not.toBe("");
      expect(item.body.length, item.slug).toBeGreaterThan(0);
      for (const p of item.body) expect(p.trim(), item.slug).not.toBe("");
    }
  });

  it("카테고리가 없는 안내 글은 홈에 띄우지 않는다(새 소식을 밀어내지 않게)", () => {
    for (const item of NEWS) if (!item.category) expect(item.hideOnHome, item.slug).toBe(true);
  });

  it("보조 버튼은 페이체크 안의 주소로만 보낸다", () => {
    for (const item of NEWS) if (item.action) expect(item.action.href, item.slug).toMatch(/^\/[a-z]/);
  });
});

describe("최저시급 소식", () => {
  const item = findNews("minimum-wage-2027")!;

  it("판정 기준(rules/standards.ts)과 같은 금액을 쓴다", () => {
    expect(item.title).toContain(formatWon(MIN_WAGE_BY_YEAR[2027]));
    expect(item.summary).toContain(formatWon(MIN_WAGE_BY_YEAR[2026]));
    expect(item.summary).toContain(formatWon(MIN_WAGE_BY_YEAR[2027] - MIN_WAGE_BY_YEAR[2026]));
  });

  it("하루 4시간·주 4일 예시는 주휴수당을 넣어 계산하고 천 원 아래는 버린다", () => {
    // (16시간 + 주휴 3.2시간) × 365/7/12주 × 380원 = 31,703원 → "31,000원 넘게"
    const raise = MIN_WAGE_BY_YEAR[2027] - MIN_WAGE_BY_YEAR[2026];
    const exact = raise * 19.2 * (365 / 7 / 12);
    const shown = Math.floor(exact / 1000) * 1000;
    expect(item.body[0]).toContain(`${formatWon(shown)} 넘게`);
    expect(item.body[0]).toContain(formatWon(MIN_WAGE_BY_YEAR[2027] * 209));
  });
});

describe("도우미", () => {
  it("목록·상세의 작은 글씨는 '카테고리 · 언제'", () => {
    expect(newsMeta({ category: "바뀌는 법", when: "2027년 1월 1일부터" })).toBe("바뀌는 법 · 2027년 1월 1일부터");
  });

  it("카테고리가 없으면 작은 글씨는 '언제'만", () => {
    expect(newsMeta({ when: "입사할 때" })).toBe("입사할 때");
  });

  it("없는 slug는 찾지 못한다", () => {
    expect(findNews("no-such-news")).toBeUndefined();
  });

  it("최신 소식은 올린 날이 늦은 순서, 같은 날이면 파일 순서", () => {
    const latest = latestNews(3);
    expect(latest.length).toBe(Math.min(3, NEWS.length));
    for (let i = 1; i < latest.length; i++) expect(latest[i - 1].postedOn >= latest[i].postedOn).toBe(true);
  });

  it("홈에 고를 개수가 0이면 하나도 없고, 소식보다 많으면 있는 만큼만", () => {
    expect(latestNews(0)).toEqual([]);
    const onHome = NEWS.filter((item) => !item.hideOnHome);
    expect(latestNews(NEWS.length + 5).length).toBe(onHome.length);
  });

  it("hideOnHome인 소식은 올린 날이 늦어도 홈에 고르지 않는다", () => {
    const hidden = NEWS.filter((item) => item.hideOnHome).map((item) => item.slug);
    expect(hidden.length).toBeGreaterThan(0);
    for (const item of latestNews(NEWS.length)) expect(hidden, item.slug).not.toContain(item.slug);
  });

  it("홈에 고른 소식은 겹치지 않고, 모두 상세 주소가 있다(홈 카드가 404로 가지 않는다)", () => {
    const latest = latestNews(3);
    expect(new Set(latest.map((item) => item.slug)).size).toBe(latest.length);
    for (const item of latest) expect(findNews(item.slug), item.slug).toBe(item);
  });
});
