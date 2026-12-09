#!/usr/bin/env python3
"""내 독서록 v1 · 자동 검증

    LD_LIBRARY_PATH=/workspace/.browserlibs/lib python3 test_app.py

검증 항목
  · PWA 자원(manifest·sw 등록·아이콘), robots.txt, noindex, 첫 화면
  · 빈 상태(0권) — 요약 0, 빈 책장 안내, 첫 책 유도, localStorage 초기값
  · 책 기록하기 — 필수값 검증, 기본 완독일, 매체/장르/별점/메모 저장
  · 사진 올리기 → 표지 리사이즈(data URL) 저장
  · 표지 로드 실패 → 제목·저자가 들어간 자체 북커버 폴백
  · 새로고침 후 localStorage 유지
  · 요약(올해 18 · 누적 24 · 월평균 1.5 · 매체 16/6/2), 연도 범위 표기
  · 책장 — 연도별 책등 수, 책등 탭 → 상세 열림
  · 연도 칩 · 검색(제목/저자/출판사) · 매체 탭 · 장르 드롭다운 · 필터 초기화
  · 월별로 묶어 보기 / 표지로 보기 전환
  · 상세 — 값 표시, 수정 저장, 삭제(확인 창)
  · Google Books 표지·정보 찾기(모의 응답) → 선택 시 자동 입력, 실패 시 안내
  · JSON 백업(파일 저장·클립보드 복사) / 복원(파일·붙여넣기, 더하기·전부 바꾸기)
  · 모달 열림 중 body 스크롤 잠금, 닫으면 해제
  · 아이폰 화면 고정 — viewport 메타, 입력칸 16px 이상, 390px 가로 넘침 없음
  · 콘솔 에러 0건 (390×844 · 1280×800)
"""
import functools
import http.server
import json
import os
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = "/workspace/downloads/reading_log"
FIX = "testdata/covers/"

results = []


def _png():
    import io
    from PIL import Image
    buf = io.BytesIO()
    Image.new("RGB", (60, 90), (198, 140, 156)).save(buf, "PNG")
    return buf.getvalue()


PNG = _png()


def check(name, cond, detail=""):
    ok = bool(cond)
    results.append((name, ok, detail))
    print(("PASS  " if ok else "FAIL  ") + name + ((" · " + str(detail)) if detail else ""))
    return ok


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    handler = functools.partial(Quiet, directory=HERE)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, httpd.server_address[1]


def text(page, sel):
    return page.locator(sel).inner_text().strip()


def n(page, sel):
    return page.locator(sel).count()


def set_toggle(page, target_id, on):
    """체크박스는 화면에서 label 을 눌러 바꾼다(실제 사용자 동작)."""
    if page.is_checked(target_id) != on:
        page.locator("label:has(%s)" % target_id).click()
        page.wait_for_timeout(150)


def book(i, title, author, publisher, media, genre, date, rating, cover=None, memo=""):
    return {"id": "seed%02d" % i, "title": title, "author": author, "publisher": publisher,
            "cover": cover or "", "media": media, "genre": genre, "finishedAt": date,
            "rating": rating, "memo": memo, "createdAt": date + "T09:00:00.000Z"}


BOOKS = [
    book(1, "경성 활자 미스터리", "김설아", "안온북스", "paper", "한국소설", "2026-12-07", 5,
         FIX + "cover1.jpg", "활자에 남은 사람의 흔적을 따라가는 이야기."),
    book(2, "일일반출록", "편혜영", "문학동네", "audio", "한국소설", "2026-12-02", 4),
    book(3, "달까지 가자", "장류진", "창비", "audio", "한국소설", "2026-11-28", 4, FIX + "cover2.jpg"),
    book(4, "파리대왕", "윌리엄 골딩", "민음사", "paper", "외국소설", "2026-11-24", 5, FIX + "cover3.jpg"),
    book(5, "빵집 사육 준수 사항", "김지연", "위즈덤하우스", "paper", "한국소설", "2026-11-24", 3),
    book(6, "소설은 실패를 먹고 자란다", "이수현", "은행나무", "paper", "시·에세이", "2026-11-13", 4),
    book(7, "토지 1", "박경리", "나남", "paper", "한국소설", "2026-11-02", 5, FIX + "cover4.jpg"),
    book(8, "자백배 있대도 사랑해 2", "김보통", "한겨레출판", "paper", "만화·그래픽노블", "2026-10-28", 4),
    book(9, "어른의 기분", "한수영", "난다", "ebook", "시·에세이", "2026-10-12", 4, FIX + "cover6.jpg"),
    book(10, "성경, 어떻게 읽을까", "김동진", "IVP", "paper", "기독교·신학", "2026-09-30", 5),
    book(11, "부의 추월차선", "엠제이 드마코", "토트", "audio", "자기계발·경제", "2026-09-14", 3),
    book(12, "정의란 무엇인가", "마이클 샌델", "와이즈베리", "paper", "인문·철학", "2026-08-22", 4, FIX + "cover5.jpg"),
    book(13, "총, 균, 쇠", "재레드 다이아몬드", "문학사상", "paper", "역사·사회·정치", "2026-07-09", 3, FIX + "cover7.jpg"),
    book(14, "엄마의 말 연습", "윤지영", "서사원", "paper", "가정·육아", "2026-06-18", 4),
    book(15, "기도의 자리", "이재훈", "복있는사람", "paper", "기독교·신학", "2026-05-03", 5),
    book(16, "아몬드", "손원평", "창비", "audio", "한국소설", "2026-03-21", 4),
    book(17, "여행의 이유", "김영하", "문학동네", "paper", "시·에세이", "2026-02-14", 4),
    book(18, "클라라와 태양", "가즈오 이시구로", "민음사", "ebook", "외국소설", "2026-01-09", 4),
    book(19, "보통의 존재", "이석원", "달", "paper", "시·에세이", "2025-12-24", 5),
    book(20, "살인자의 기억법", "김영하", "복복서가", "audio", "한국소설", "2025-11-15", 4),
    book(21, "코스모스", "칼 세이건", "사이언스북스", "paper", "인문·철학", "2025-09-02", 5),
    book(22, "82년생 김지영", "조남주", "민음사", "paper", "한국소설", "2025-06-11", 4),
    book(23, "햇빛과 망치", "김연수", "문학동네", "paper", "한국소설", "2024-10-05", 4),
    book(24, "나미야 잡화점의 기적", "히가시노 게이고", "현대문학", "audio", "외국소설", "2024-04-19", 5),
]

DEAD_COVER = "https://example.invalid/not-a-cover.jpg"


def seed(page, books, prefs=None):
    page.evaluate(
        """([books, prefs]) => localStorage.setItem('reading-log.v1',
             JSON.stringify({version:1, books, prefs: prefs}))""",
        [books, prefs or {"coverView": True, "monthGroup": True}],
    )
    page.reload()
    page.wait_for_timeout(500)


def main():
    os.makedirs(OUT, exist_ok=True)
    httpd, port = serve()
    base = f"http://127.0.0.1:{port}/index.html"
    origin = f"http://127.0.0.1:{port}"

    console_errors = []
    page_errors = []

    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(
            viewport={"width": 390, "height": 844},
            device_scale_factor=2,
            locale="ko-KR",
            timezone_id="Asia/Seoul",
            is_mobile=True,
            has_touch=True,
        )
        ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=origin)
        # 바깥 인터넷은 막고, 필요한 곳만 아래에서 따로 모의 응답한다
        ctx.route("**/*", lambda route: route.continue_() if "127.0.0.1" in route.request.url else route.abort())

        page = ctx.new_page()
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(str(e)))

        # ── 1. 첫 화면 / PWA ─────────────────────────────
        page.goto(base)
        page.wait_for_timeout(900)

        check("제목이 '내 독서록'", text(page, ".hero-title") == "내 독서록", text(page, ".hero-title"))
        check("부제 0권 표기", text(page, "#heroSub") == "책장에 꽂힌 0권의 기록", text(page, "#heroSub"))
        check("EX LIBRIS 0권", text(page, "#exlibrisCount") == "0권")

        check("manifest 연결", page.locator('link[rel="manifest"]').get_attribute("href") == "./manifest.webmanifest")
        check("robots noindex 메타", (page.locator('meta[name="robots"]').get_attribute("content") or "").find("noindex") >= 0)
        check("아이콘(apple-touch-icon)", page.locator('link[rel="apple-touch-icon"]').count() == 1)
        check("viewport 고정 메타",
              "maximum-scale=1.0" in (page.locator('meta[name="viewport"]').get_attribute("content") or "")
              and "viewport-fit=cover" in (page.locator('meta[name="viewport"]').get_attribute("content") or ""))

        sw_ready = page.evaluate("""async () => {
            if (!('serviceWorker' in navigator)) return 'none';
            for (let i = 0; i < 12; i++) {
                const reg = await navigator.serviceWorker.getRegistration();
                if (reg) return 'ok';
                await new Promise(r => setTimeout(r, 250));
            }
            return 'no-reg';
        }""")
        check("서비스워커 등록", sw_ready == "ok", sw_ready)

        robots = page.evaluate("""async () => (await fetch('./robots.txt')).text()""")
        check("robots.txt Disallow: /", "Disallow: /" in robots and "User-agent: *" in robots, robots.strip().replace("\n", " / "))

        # 검증을 결정적으로 하기 위해 서비스워커를 잠시 해제한다(등록 자체는 위에서 확인)
        page.evaluate("""async () => {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.unregister()));
        }""")
        page.wait_for_timeout(300)
        page.reload()
        page.wait_for_timeout(400)

        # ── 2. 빈 상태 ───────────────────────────────────
        check("빈 요약 · 올해 0권", text(page, "#statYear") == "0")
        check("빈 요약 · 누적 0권", text(page, "#statTotal") == "0")
        check("빈 요약 · 월평균 0.0", text(page, "#statAvg") == "0.0")
        check("빈 요약 · 매체 0/0/0",
              (text(page, "#mediaPaper"), text(page, "#mediaAudio"), text(page, "#mediaEbook")) == ("0", "0", "0"))
        check("빈 책장 안내 문구", "아직 책장이 비어 있어요" in text(page, "#shelfNote"), text(page, "#shelfNote"))
        check("빈 책장 고스트 책등", n(page, "#shelfSpines .spine.is-ghost") >= 6, n(page, "#shelfSpines .spine.is-ghost"))
        check("빈 목록 안내", "아직 기록한 책이 없어요" in text(page, "#listArea"))
        check("첫 책 기록하기 버튼", n(page, '[data-action="add"]') == 1)
        check("기록 없을 때 필터 숨김", not page.locator("#filterCard").is_visible())
        check("기록 없을 때 플로팅 버튼 숨김", not page.locator("#addBtn").is_visible())

        saved = json.loads(page.evaluate("() => localStorage.getItem('reading-log.v1')") or "null")
        check("localStorage 최초 상태(0권)", saved is None or saved.get("books") == [], saved)

        page.screenshot(path=os.path.join(OUT, "01-empty.png"), full_page=True)

        # ── 3. 책 기록하기 (빈 상태 → 첫 책) ───────────
        page.click('[data-action="add"]')
        page.wait_for_selector("#addSheet:not([hidden])")
        check("기록 시트 열림", page.locator("#addSheet").is_visible())
        check("모달 열림 중 body 잠금", page.evaluate("() => document.body.classList.contains('modal-open')"))
        check("완독일 기본값 = 오늘", page.input_value("#fDate") == page.evaluate(
            "() => { const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }"))

        page.click("#saveBtn")
        page.wait_for_timeout(150)
        check("제목 없이 저장 → 안내", page.locator("#formError").is_visible() and "제목" in text(page, "#formError"),
              text(page, "#formError") if page.locator("#formError").is_visible() else "")

        page.fill("#fTitle", "첫 번째 테스트 책")
        page.fill("#fAuthor", "테스트 저자")
        page.fill("#fPublisher", "테스트 출판사")
        page.click('#fMedia button[data-media="audio"]')
        page.select_option("#fGenre", "한국소설")
        page.click('#fRating button[data-rating="4"]')
        page.fill("#fMemo", "오디오북으로 들었다")
        page.set_input_files("#coverFile", os.path.join(HERE, "testdata", "cover.jpg"))
        page.wait_for_timeout(400)
        preview = page.locator("#coverPreview img").get_attribute("src") or ""
        check("사진 → 표지 미리보기(data URL)", preview.startswith("data:image/jpeg"), preview[:32])
        check("표지 리사이즈(용량 제한)", len(preview) < 600000, f"{len(preview)} bytes")

        page.click("#saveBtn")
        page.wait_for_selector("#addSheet[hidden]", state="attached")
        page.wait_for_timeout(250)
        check("저장 후 시트 닫힘 + 잠금 해제",
              not page.locator("#addSheet").is_visible()
              and not page.evaluate("() => document.body.classList.contains('modal-open')"))
        check("저장 후 올해 1권", text(page, "#statYear") == "1", text(page, "#statYear"))
        check("저장 후 부제 1권", "1권" in text(page, "#heroSub"), text(page, "#heroSub"))
        check("첫 책 저장 후 필터 보임", page.locator("#filterCard").is_visible())
        check("첫 책 저장 후 플로팅 버튼 보임", page.locator("#addBtn").is_visible())
        check("연도 칩 전체+올해", n(page, "#yearChips .chip") == 2, n(page, "#yearChips .chip"))
        check("목록에 책 표시", n(page, ".book") == 1)
        check("저장한 표지가 목록에", (page.locator(".book .cover img").first.get_attribute("src") or "").startswith("data:image/jpeg"))

        page.locator(".book").first.click()
        page.wait_for_selector("#detailModal:not([hidden])")
        check("상세 — 제목", text(page, ".detail-book-title") == "첫 번째 테스트 책")
        check("상세 — 매체/장르/완독일/메모",
              text(page, ".detail-tags").find("오디오") >= 0 and "한국소설" in text(page, ".detail-tags")
              and "오디오북으로 들었다" in text(page, "#detailBody"))
        check("상세 — 별점 4개",
              n(page, "#detailBody .stars .off") == 1, n(page, "#detailBody .stars .off"))
        page.click("#detailModal .x-btn")
        page.wait_for_timeout(250)

        # 표지 로드 실패 → 자체 북커버
        seed(page, [dict(BOOKS[0], id="broken01", cover=DEAD_COVER)],
             {"coverView": True, "monthGroup": True})
        page.wait_for_timeout(600)
        fb = page.locator(".book .cover.cover-fallback").count()
        check("표지 로드 실패 → 자체 북커버", fb == 1, f"fallback {fb}")
        check("폴백에 제목·저자", "경성 활자 미스터리" in text(page, ".book .cover-fallback")
              and "김설아" in text(page, ".book .cover-fallback"))

        # 새로고침 유지
        page.reload()
        page.wait_for_timeout(500)
        check("새로고침 후 기록 유지", n(page, ".book") == 1 and text(page, "#statTotal") == "1")

        # ── 4. 채워진 화면 ───────────────────────────────
        seed(page, BOOKS)
        page.wait_for_timeout(600)
        check("요약 · 올해 18권", text(page, "#statYear") == "18", text(page, "#statYear"))
        check("요약 · 누적 24권", text(page, "#statTotal") == "24", text(page, "#statTotal"))
        check("요약 · 월평균 1.5권", text(page, "#statAvg") == "1.5", text(page, "#statAvg"))
        check("요약 · 매체 16/6/2",
              (text(page, "#mediaPaper"), text(page, "#mediaAudio"), text(page, "#mediaEbook")) == ("16", "6", "2"))
        check("연도 범위 표기", "2024 – 2026" in text(page, "#heroEyebrow"), text(page, "#heroEyebrow"))
        check("누적 시작 연도", "2024년부터" in text(page, "#statTotalSub"), text(page, "#statTotalSub"))
        check("책장 18권", text(page, "#shelfCount") == "18권", text(page, "#shelfCount"))
        check("책등 18개", n(page, "#shelfSpines .spine") == 18, n(page, "#shelfSpines .spine"))
        check("연도 칩 4개(전체+3년)", n(page, "#yearChips .chip") == 4, n(page, "#yearChips .chip"))
        check("목록 머리 전체 24권", "전체 24권" in text(page, ".list-head"))
        check("오디오북 포함 표기", "오디오북 6권 포함" in text(page, ".list-head"))
        check("표지 그리드 24권", n(page, ".grid .book") == 24, n(page, ".grid .book"))
        check("월별 묶음 17개", n(page, ".month-head") == 17, n(page, ".month-head"))
        first_head = page.locator(".month-head").nth(0).inner_text().replace("\n", " ")
        check("첫 묶음 2026년 12월 2권", "2026년 12월" in first_head and "2권" in first_head, first_head)

        page.evaluate("window.scrollTo(0,0)")
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(OUT, "02-home.png"), full_page=True)
        page.screenshot(path=os.path.join(OUT, "02-home-top.png"))
        page.evaluate("window.scrollTo(0, document.querySelector('#listArea').offsetTop - 70)")
        page.wait_for_timeout(350)
        page.screenshot(path=os.path.join(OUT, "02-home-list.png"))

        # ── 5. 책장 · 필터 · 검색 ────────────────────────
        page.evaluate("window.scrollTo(0,0)")
        page.click("#shelfSpines .spine:last-child")
        page.wait_for_selector("#detailModal:not([hidden])")
        spine_title = text(page, ".detail-book-title")
        check("책등 탭 → 상세(최근 책)", spine_title == "경성 활자 미스터리", spine_title)
        page.click("#detailModal .x-btn")
        page.wait_for_timeout(200)

        page.click('#yearChips .chip[data-year="2026"]')
        page.wait_for_timeout(200)
        check("2026년 필터 18권", n(page, ".book") == 18, n(page, ".book"))
        check("2026년 책장 18권", text(page, "#shelfCount") == "18권")
        check("2026년 묶음 11개", n(page, ".month-head") == 11, n(page, ".month-head"))

        page.click('#mediaTabs button[data-media="audio"]')
        page.wait_for_timeout(150)
        check("2026 + 오디오 4권", n(page, ".book") == 4, n(page, ".book"))

        page.select_option("#genreSelect", "한국소설")
        page.wait_for_timeout(150)
        check("2026 + 오디오 + 한국소설 3권", n(page, ".book") == 3, n(page, ".book"))

        page.click('#mediaTabs button[data-media="all"]')
        page.wait_for_timeout(150)
        check("2026 + 한국소설 6권(오디오 포함)", n(page, ".book") == 6, n(page, ".book"))

        page.select_option("#genreSelect", "all")
        page.fill("#searchInput", "파리")
        page.wait_for_timeout(300)
        check("제목 검색 '파리' 1권", n(page, ".book") == 1, n(page, ".book"))
        page.fill("#searchInput", "편혜영")
        page.wait_for_timeout(300)
        check("저자 검색 1권", n(page, ".book") == 1, n(page, ".book"))
        page.fill("#searchInput", "문학동네")
        page.wait_for_timeout(300)
        check("출판사 검색 2권(2026)", n(page, ".book") == 2, n(page, ".book"))
        page.fill("#searchInput", "없는책이름")
        page.wait_for_timeout(300)
        check("검색 결과 없음 안내", "조건에 맞는 책이 없어요" in text(page, "#listArea"))
        page.click('[data-action="reset"]')
        page.wait_for_timeout(250)
        check("필터 초기화 → 18권", n(page, ".book") == 18, n(page, ".book"))
        check("검색창 비움", page.input_value("#searchInput") == "")

        # ── 6. 보기 전환 ─────────────────────────────────
        page.click('#yearChips .chip[data-year="all"]')
        page.wait_for_timeout(250)
        set_toggle(page, "#monthGroupToggle", False)
        page.wait_for_timeout(250)
        check("월별 묶기 끄기 → 머리글 없음", n(page, ".month-head") == 0, n(page, ".month-head"))
        first_book = page.locator(".grid .book").first.inner_text().replace("\n", " ")
        check("연도 없는 보기는 전체 날짜", "2026. 12. 07" in first_book, first_book[:60])
        set_toggle(page, "#monthGroupToggle", True)
        page.wait_for_timeout(200)
        check("월별 묶기 다시 켜기", n(page, ".month-head") == 17)

        set_toggle(page, "#coverViewToggle", False)
        page.wait_for_timeout(250)
        check("표지로 보기 끄기 → 리스트", n(page, ".row") == 24 and n(page, ".grid") == 0,
              f"rows {n(page, '.row')}")
        set_toggle(page, "#coverViewToggle", True)
        page.wait_for_timeout(200)
        check("표지로 보기 켜기 → 그리드", n(page, ".grid .book") == 24)

        # 보기 설정 유지
        set_toggle(page, "#monthGroupToggle", False)
        page.wait_for_timeout(200)
        page.reload()
        page.wait_for_timeout(450)
        check("보기 설정 저장(새로고침 후 유지)", not page.is_checked("#monthGroupToggle"))
        set_toggle(page, "#monthGroupToggle", True)
        page.wait_for_timeout(200)

        # ── 7. 표지·정보 찾기(모의 응답) ─────────────────
        ctx.route("https://www.googleapis.com/**", lambda route: route.fulfill(
            status=200, content_type="application/json",
            body=json.dumps({"items": [
                {"volumeInfo": {"title": "달까지 가자", "authors": ["장류진"], "publisher": "창비",
                                "publishedDate": "2024-06-10",
                                "imageLinks": {"thumbnail": "http://books.google.com/books/content?id=X&printsec=frontcover&zoom=1"}}},
                {"volumeInfo": {"title": "달까지 가자", "subtitle": "장류진 소설", "authors": ["장류진"],
                                "publisher": "창비", "publishedDate": "2024-06-10"}},
            ]}).encode()
        ))
        # 표지 이미지도 모의로 내려준다(바깥 인터넷은 막혀 있음)
        ctx.route("https://books.google.com/**", lambda route: route.fulfill(
            status=200, content_type="image/png", body=PNG))
        page.click("#addBtn")
        page.wait_for_selector("#addSheet:not([hidden])")
        page.wait_for_timeout(350)
        page.screenshot(path=os.path.join(OUT, "03-add-sheet.png"))
        page.fill("#fTitle", "달까지 가자")
        page.click("#lookupBtn")
        page.wait_for_selector(".lookup-item")
        check("검색 후보 2개", n(page, ".lookup-item") == 2, n(page, ".lookup-item"))
        page.evaluate("() => { document.querySelector('#addSheet .sheet-body').scrollTop = 0; }")
        page.wait_for_timeout(200)
        page.screenshot(path=os.path.join(OUT, "03-lookup.png"))
        page.locator(".lookup-item").nth(1).click()
        page.wait_for_timeout(200)
        check("후보 선택 → 제목·저자·출판사 자동 입력",
              page.input_value("#fTitle") == "달까지 가자 : 장류진 소설"
              and page.input_value("#fAuthor") == "장류진"
              and page.input_value("#fPublisher") == "창비",
              page.input_value("#fTitle"))

        page.locator(".lookup-item").nth(0).click()
        page.wait_for_timeout(500)
        preview = page.locator("#coverPreview img").get_attribute("src") or ""
        check("후보 선택 → 표지 https 변환", preview.startswith("https://books.google.com"), preview[:48])

        # 실패 경로
        ctx.unroute("https://www.googleapis.com/**")
        page.fill("#fTitle", "네트워크없는책")
        page.click("#lookupBtn")
        page.wait_for_timeout(600)
        check("검색 실패 → 직접 입력 안내", "찾지 못했어요" in text(page, "#lookupResults"), text(page, "#lookupResults")[:60])
        page.evaluate("() => { document.querySelector('#addSheet .sheet-body').scrollTop = 0; }")
        page.wait_for_timeout(200)
        page.screenshot(path=os.path.join(OUT, "03b-lookup-error.png"))
        page.click("#addSheet .x-btn")
        page.wait_for_timeout(200)

        # ── 8. 상세 수정 · 삭제 ──────────────────────────
        page.fill("#searchInput", "토지")
        page.wait_for_timeout(300)
        page.locator(".book").first.click()
        page.wait_for_selector("#detailModal:not([hidden])")
        page.click("#editBtn")
        page.wait_for_selector("#addSheet:not([hidden])")
        check("수정 시트에 기존 값", page.input_value("#fTitle").startswith("토지"), page.input_value("#fTitle"))
        check("수정 시트 별점 유지", n(page, "#fRating button.on") == 5, n(page, "#fRating button.on"))
        page.fill("#fTitle", "토지 1 (완독)")
        page.click('#fRating button[data-rating="2"]')
        page.click("#saveBtn")
        page.wait_for_timeout(400)
        edit_text = page.locator(".book").first.inner_text().replace("\n", " ")
        check("수정 반영", "토지 1 (완독)" in edit_text, edit_text[:50])
        page.locator(".book").first.click()
        page.wait_for_selector("#detailModal:not([hidden])")
        check("별점 수정 반영 2점", n(page, "#detailBody .stars .off") == 3, n(page, "#detailBody .stars .off"))
        page.click("#detailModal .x-btn")
        page.wait_for_timeout(200)

        page.fill("#searchInput", "")
        page.wait_for_timeout(300)
        before = n(page, ".grid .book")
        page.locator(".book").first.click()
        page.wait_for_selector("#detailModal:not([hidden])")
        page.click("#deleteBtn")
        page.wait_for_selector("#confirmModal:not([hidden])")
        check("삭제 확인 창", "지울까요" in text(page, "#confirmTitle"), text(page, "#confirmTitle"))
        page.click("#confirmCancel")
        page.wait_for_timeout(200)
        check("삭제 취소 시 그대로", n(page, ".grid .book") == before, n(page, ".grid .book"))
        page.click("#deleteBtn")
        page.wait_for_selector("#confirmModal:not([hidden])")
        page.click("#confirmOk")
        page.wait_for_timeout(350)
        check("삭제 후 권수 감소", n(page, ".grid .book") == before - 1, n(page, ".grid .book"))
        check("삭제 후 상세 닫힘", not page.locator("#detailModal").is_visible())

        # ── 9. 백업 / 복원 ───────────────────────────────
        page.click("#backupBtn")
        page.wait_for_selector("#backupModal:not([hidden])")
        with page.expect_download() as dl_info:
            page.click("#exportDownload")
        dl = dl_info.value
        check("백업 파일 다운로드", re.match(r"nae-dokseorok-\d{4}-\d{2}-\d{2}\.json", dl.suggested_filename) is not None,
              dl.suggested_filename)
        path = dl.path()
        exported = json.load(open(path, encoding="utf-8"))
        check("백업 JSON 내용", isinstance(exported.get("books"), list) and len(exported["books"]) == 23,
              f'{len(exported.get("books", []))}권')

        page.click("#exportCopy")
        page.wait_for_timeout(300)
        clip = page.evaluate("() => navigator.clipboard.readText()")
        check("클립보드 복사", clip.strip().startswith("{") and '"books"' in clip, clip[:40])

        # 붙여넣기로 전부 바꾸기
        page.fill("#importText", json.dumps({"version": 1, "books": [BOOKS[0], BOOKS[1]]}, ensure_ascii=False))
        page.click("#importReplace")
        page.wait_for_selector("#confirmModal:not([hidden])")
        page.click("#confirmOk")
        page.wait_for_timeout(400)
        check("붙여넣기 복원(전부 바꾸기) 2권", text(page, "#statTotal") == "2", text(page, "#statTotal"))

        # 파일로 더하기
        page.click("#backupBtn")
        page.wait_for_selector("#backupModal:not([hidden])")
        page.set_input_files("#importFile", os.path.join(HERE, "testdata", "import.json"))
        page.wait_for_timeout(400)
        check("파일 고르면 미리 알림", "4권" in text(page, "#backupMsg"), text(page, "#backupMsg"))
        page.click("#importMerge")
        page.wait_for_timeout(400)
        check("파일 복원(더하기) 6권", text(page, "#statTotal") == "6", text(page, "#statTotal"))

        # 잘못된 JSON
        page.click("#backupBtn")
        page.wait_for_selector("#backupModal:not([hidden])")
        page.fill("#importText", "{ this is not json")
        page.click("#importMerge")
        page.wait_for_timeout(250)
        check("잘못된 JSON 안내", page.locator("#backupMsg.is-error").is_visible(), text(page, "#backupMsg"))
        page.click("#backupModal .x-btn")
        page.wait_for_timeout(200)

        # ── 10. 화면 고정 · 넘침 ────────────────────────
        seed(page, BOOKS)
        page.wait_for_timeout(500)
        font_sizes = page.evaluate("""() => {
            const bad = [];
            document.querySelectorAll('input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=radio]), select, textarea').forEach(el => {
                const fs = parseFloat(getComputedStyle(el).fontSize);
                if (fs < 16) bad.push(el.id || el.tagName);
            });
            return bad;
        }""")
        check("입력칸 글자 16px 이상", len(font_sizes) == 0, font_sizes)

        overflow = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        check("390px 가로 넘침 없음", overflow <= 1, f"{overflow}px")

        # 상세·시트를 연 상태에서도 넘침 없음
        page.locator(".book").first.click()
        page.wait_for_selector("#detailModal:not([hidden])")
        ov2 = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        check("상세 열림 가로 넘침 없음", ov2 <= 1, f"{ov2}px")
        page.click("#detailModal .x-btn")
        page.wait_for_timeout(200)

        page.evaluate("window.scrollTo(0,0)")
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT, "04-filled-mobile.png"))

        # ── 11. 데스크톱 ────────────────────────────────
        page.set_viewport_size({"width": 1280, "height": 900})
        page.reload()
        page.wait_for_timeout(600)
        ov3 = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        check("1280px 가로 넘침 없음", ov3 <= 1, f"{ov3}px")
        page.evaluate("window.scrollTo(0,0)")
        page.wait_for_timeout(250)
        check("데스크톱 요약 4칸 한 줄", page.evaluate(
            "() => getComputedStyle(document.querySelector('.stats')).gridTemplateColumns.split(' ').length") == 4)
        page.screenshot(path=os.path.join(OUT, "05-desktop.png"))

        # ── 12. 콘솔 에러 ───────────────────────────────
        page.set_viewport_size({"width": 390, "height": 844})
        page.evaluate("() => localStorage.clear()")
        console_errors.clear()
        page_errors.clear()
        page.reload()
        page.wait_for_timeout(700)
        page.click('[data-action="add"]')
        page.wait_for_timeout(300)
        check("콘솔 에러 0건", len(console_errors) == 0, console_errors[:3])
        check("자바스크립트 예외 0건", len(page_errors) == 0, page_errors[:3])

        browser.close()

    httpd.shutdown()

    passed = sum(1 for _, ok, _ in results if ok)
    total = len(results)
    print("\n%d / %d 통과" % (passed, total))
    if passed != total:
        print("실패:")
        for name, ok, detail in results:
            if not ok:
                print("  ·", name, "—", detail)
        sys.exit(1)


if __name__ == "__main__":
    main()
