# chess-variants-lab

▶ 플레이: https://spidychoipro.github.io/chess-variants-lab/


모든 체스 변종을 한곳에 모으는 프로젝트입니다. 첫 변종은 Trap Door Chess이며, 역개구리 체스, No Castling, King of the Hill, 3-Check도 플레이할 수 있습니다.

## Trap Door Chess

브라우저에서 바로 플레이하는 Trap Door Chess 변종입니다.

## 규칙

- 일반 체스 규칙으로 시작합니다.
- 흑의 12번째 수가 끝나면 바깥 테두리 칸(a/h파일, 1/8랭크)이 떨어집니다.
- 테두리 위 기물은 추락합니다. 킹이 떨어지면 즉시 패배합니다.
- 이후에는 b2–g7의 6×6 보드에서 계속 둡니다.
- 폰은 남은 보드의 마지막 랭크에서 원하는 기물로 승격합니다.

## 기능

- 엔진 대결: 쉬움 / 보통 / 어려움 / 마스터
- 로컬 2인 플레이
- 백/흑 선택, 보드 뒤집기, 무르기, 기보 표시
- 캐슬링, 앙파상, 프로모션, 체크/체크메이트/스테일메이트 판정
- 함정문을 의식하는 내장 JS 엔진 평가

## 엔진 메모

Fairy-Stockfish WASM은 GitHub Pages의 COOP/COEP 헤더 제한 때문에 안정적인 기본 경로로 넣지 않았습니다. 대신 사이트가 어디서든 바로 열리도록 함정문 규칙을 반영한 내장 JS 엔진을 기본 엔진으로 사용합니다.

## 실행

`index.html`을 브라우저로 열거나 GitHub Pages에서 플레이하세요.

## 개발

`npm test`로 로직/반응형/접근성 회귀 테스트를 실행합니다. Fairy-Stockfish 조사는 `docs/fairy-stockfish.md`를 보세요.
