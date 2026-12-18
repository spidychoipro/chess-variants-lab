# QA / 회귀 검증

## 자동 테스트
`npm test` — 합법수, 변종 규칙, 카운트다운 계산(#2), 뷰포트별 보드 크기(#1), 애니메이션/사운드/디자인 가드(#3 #4 #20), 접근성 가드.

## 스크린샷 검증 (#1 #14 #20)
헤드리스 브라우저가 있는 환경에서:
```bash
npm i -D playwright && npx playwright install chromium
node scripts/screenshot.mjs
```
1920x1080, 1366x768, 390x844, 360x740에서 보드 정사각형 assert + 스크린샷 저장.

## 수동 청취/기기 확인 (#4)
- 첫 클릭 후 소리 재생(자동재생 정책), 볼륨 슬라이더·음소거 상태는 localStorage에 유지됨
- 마스터 컴프레서로 비명/쿵 피크 제한
- 실제 모바일 Safari/Chrome 청취는 기기에서 최종 확인 권장
