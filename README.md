# 💛 이지쌤의 이지한 과학 💛

주소(배포 후): https://gimiijii.github.io/science/
저장소: gimiijii/science (main 브랜치 = 바로 배포)

## 폴더와 담당
| 폴더 | 내용 | 담당 |
|---|---|---|
| `index.html`, `assets/style.css`, `assets/common.js` | 홈, 공통 디자인, 왼쪽 세로 메뉴(1200px보다 좁으면 윗줄 "☰ 메뉴") | 전체 디자인 쓰레드 |
| `records/` | 😣 불편함 기록소 | 불편함 기록소 쓰레드 |
| `design/` | 📝 탐구 설계 | 탐구 설계 쓰레드 |
| `results/` | 📊 탐구 결과 정리 | 탐구 결과 정리 쓰레드 |
| `pro/` | 🚀 탐구 고급 (설계와 결과를 한 화면에서. 저장은 탐구 설계·결과 정리와 같은 자리, `results/page.js`·`csv.js`를 같이 써요) | 탐구 고급 쓰레드 |
| `group/` | 🤝 조별 탐구 (공유코드로 함께 쓰는 보고서) | 조별 탐구 쓰레드 |
| `future/` | 내가 그리는 미래 (불편함 기록소처럼 다 같이 보는 게시판. 쓰는 중인 글은 계정 저장 키 `future`, 제출한 글은 Firestore `futures/{uid}`, 선생님 통과는 `futurePass/{uid}`) | 내가 그리는 미래 쓰레드 |
| `games/` | 🎮 과학 게임 | 과학 게임 쓰레드 |

각 카테고리 폴더에는 `index.html`, `page.css`, `page.js` 세 파일이 있어요. 카테고리 쓰레드는 자기 폴더만 고쳐요.

## 카테고리 페이지 규칙
- `index.html`의 `<header>`와 `<footer>`, `../assets/…` 줄은 그대로 두고, `여기부터 이 페이지 내용` ~ `여기까지` 사이만 바꿔요.
- 링크는 `../records/index.html`처럼 `index.html`까지 적어요(미리보기에서도 열리게).
- 넓은 배치: `<div class="layout">` 안에 `<div class="side">`(왼쪽 좁은 칸, 폭은 `--side`, 기본 200px. 글 쓰는 칸이 넓어야 하니 좁게 둬요)와 `<div class="content">`(오른쪽 넓은 칸)를 넣어요. 1000px보다 좁으면 저절로 위아래로 쌓여요. 전체 폭은 `--page`(1800px)예요.
- 선생님의 다른 홈페이지(gimiijii.github.io)와 같은 스타일이에요. 바탕은 무늬 없이, 테두리는 1px, 상자 모서리는 `--round`(12px), 그림자는 쓰지 않아요.
- 제목·단추·꼬리표 앞에 장식 이모지를 붙이지 않아요. 하트(`--heart`)는 사이트 이름, 홈 카드, 고른 메뉴에만, 병아리는 로그인·빈 화면·칭찬에만 써요.
- 진한 노랑(`--sun`)은 단추에만, 고른 탭·칩·표 머리는 연한 레몬색(`--lemon`)을 써요.
- 공통 클래스: `.page-head`, `.box`, `.grid2`, `.btn`(`.ghost`, `.small`), `.chips`, `.tip`, `.notes/.note`, `.empty`, `.tabs/.tab`, `.step`(번호 동그라미), `table.data`.
- 그래프: `results/graph.js`·`graph.css`를 결과 정리, 탐구 고급, 조별 탐구, 선생님 화면이 같이 써요. 종류는 `TYPES`에 더해요. 한 보고서에 5개까지예요.
- 초안·최종안: 탐구 설계(`design:draft`/`design:final`)와 결과 정리가 따로 저장해요. 결과의 초안은 처음부터 쓰던 키(`rows`, `form:results` …), 최종안은 앞에 `results:final:`이 붙어요(`results/page.js`가 `store`를 지금 보는 쪽으로 이어 줘요). 사진과 CSV는 둘이 같이 써요. 달라진 곳 표시는 `assets/diff.js`예요.
- 공통 JS: `store.get(키, 기본값)` / `store.set(키, 값)` (localStorage, 앞에 `science:` 붙음), `toast("메시지")`, `esc(문자열)`, `<form data-autosave="키">` 글 칸 자동 저장.
- 색: 노랑 `--sun #ffd83a`, 레몬 `--lemon #fff4b8`, 노란 글씨 `--honey #8f6400`, 글씨 `--ink #26210f`, 선 `--line #ece6d2`. 글꼴은 제목과 본문 모두 Pretendard(무료).
