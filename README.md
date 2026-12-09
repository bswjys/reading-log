# 📚 내 독서록 · READING LOG

읽은 책을 한 권씩 꽂아 두는 조용한 책장. 깔끔한 화이트 톤(토스 스타일)의 개인 독서록 PWA입니다.

- 주소(배포 후): `https://bswjys.github.io/reading-log/`
- 모든 기록은 **이 기기 브라우저의 `localStorage`**(키 `reading-log.v1`)에만 저장됩니다. 서버로 보내지 않습니다.
- 아이폰 사파리 → 공유 → **홈 화면에 추가**로 앱처럼 쓸 수 있습니다.

## 화면 구성

| 영역 | 내용 |
| --- | --- |
| 머리말 | `READING LOG` · 제목 · `책장에 꽂힌 N권의 기록` · `EX LIBRIS` 배지 · 백업/복원 |
| 요약 2×2 | 올해 읽은 책(연도·경과 개월) / 전체 누적(시작 연도) / 월평균 / 매체 현황(종이·오디오·전자) |
| 올해의 책장 | 그 해에 읽은 책을 알록달록한 **책등**으로. 탭하면 그 책 상세로 |
| 찾아보기 | 연도 칩 · 제목/저자/출판사 검색 · 매체 탭 · 장르(권수 표시) · 월별로 묶어 보기 · 표지로 보기 |
| 책 목록 | 표지 3열 그리드 또는 리스트. 표지가 없거나 못 불러오면 제목·저자가 들어간 자체 북커버 |
| 책 기록하기 | 플로팅 버튼 → 제목 입력 후 **표지·정보 찾기**(Google Books) · 사진 올리기 · 매체/장르/완독일/별점/한줄 메모 |

## 기능

- **표지·정보 자동 채우기** — 제목(과 저자)으로 Google Books API를 검색해 후보 6개를 보여 주고, 고르면 제목·저자·출판사·표지가 자동 입력됩니다. 표지 주소는 `https`로 바꿔 넣습니다.
- **사진으로 표지 넣기** — 기기 사진을 고르면 가로 520px·JPEG로 줄여(약 400KB 이하) 저장합니다.
- **인터넷이 없을 때** — 검색이 실패해도 직접 입력하거나 사진으로 표지를 넣어 기록할 수 있습니다.
- **백업/복원(JSON)** — 파일로 저장, 클립보드 복사, 파일·붙여넣기로 복원(기존 기록에 더하기 / 전부 바꾸기).
- **매체·장르·연도 필터와 검색**, 월별 묶기, 표지/리스트 보기 전환(설정은 기기에 저장).
- **빈 상태** — 0권일 때는 빈 책장 안내와 `첫 책 기록하기` 하나만 보여 줍니다.

## 파일

```
index.html              화면 구조
styles.css              화이트 톤 디자인(아이폰 화면 고정 규칙 포함)
app.js                  저장·요약·책장·필터·모달·Google Books·백업
manifest.webmanifest    PWA 설정
sw.js                   서비스워커(reading-log-v1, skipWaiting·clients.claim)
robots.txt              검색엔진 수집 금지
icon.svg · icon-*.png   앱 아이콘
make_icons.py           아이콘 다시 만들기
test_app.py             Playwright 자동 검증(99개 항목)
testdata/               검증용 가짜 표지·백업 파일
```

## 검증

```bash
LD_LIBRARY_PATH=/workspace/.browserlibs/lib python3 test_app.py
```

빈 상태, 책 추가, 표지 폴백, 검색·필터, 월별 묶기, 상세 수정/삭제, JSON 백업·복원,
Google Books 연동(모의 응답), 모달 스크롤 잠금, 390×844·1280×800 가로 넘침 없음,
콘솔 에러 0건까지 확인합니다. 화면 캡처는 `/workspace/downloads/reading_log/`에 저장됩니다.

## 배포

1. GitHub에서 `reading-log` 저장소를 만들고 이 폴더를 push
2. Settings → Pages → Branch: `main` / `(root)`
3. `https://bswjys.github.io/reading-log/` 접속 → 사파리 공유 → 홈 화면에 추가

> **2026-12-10 첫 배포 상태** — 자동 배포 도구에 Pages 설정 권한이 없어 `main`을 소스로 잡지 못했고,
> 대신 같은 내용을 `gh-pages` 브랜치로 올려 GitHub가 그 브랜치를 배포 소스로 잡았습니다(현재 라이브는 `gh-pages`에서 나옴).
> `main`을 소스로 쓰려면 Settings → Pages에서 Branch를 `main` / `(root)`로 바꿔 Save 하고 `gh-pages` 브랜치를 지우면 됩니다.
> 바꾸기 전까지는 업데이트할 때 `git push origin main` 뒤에 `git push origin main:gh-pages`도 함께 해 주세요.

## 보안

- 개인정보·실명을 코드에 넣지 않았습니다. 모든 데이터는 브라우저 안에만 있습니다.
- `robots.txt` + `<meta name="robots" content="noindex, nofollow">`로 검색 노출을 막습니다.
- 공개 저장소이므로 기록 자체는 저장소에 올라가지 않습니다(기기 저장).
