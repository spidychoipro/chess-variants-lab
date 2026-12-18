# Fairy-Stockfish 통합 조사

결론: 지금은 내장 JS 엔진을 기본으로 유지하고, Fairy-Stockfish는 선택적 실험으로 분리한다.

## 선택지 비교
1. coi-serviceworker: GitHub Pages에서 COOP/COEP 헤더를 서비스워커로 주입해 SharedArrayBuffer를 여는 방법. 첫 방문 새로고침, 서비스워커 캐시/범위, Safari 동작 검증이 필요하다.
2. 단일 스레드 빌드: SharedArrayBuffer 없이 동작할 수 있으나 빌드 출처·라이선스(GPL-3.0)·파일 크기·UCI 래퍼 검증이 필요하다.
3. 외부 호스팅: 헤더를 직접 설정할 수 있지만 무료/영속성/비용 조건을 다시 확인해야 한다.
4. fallback 유지: 현재 방식. 모든 기기에서 바로 열리고 함정문/역개구리 같은 커스텀 규칙을 직접 반영할 수 있다.

## 다음 실험 완료 기준
- 별도 브랜치/실험 페이지에서만 로드하고 실패 시 내장 엔진으로 자동 복귀
- Trap Door 커스텀 variant 정의가 실제 합법수와 일치하는지 테스트
- 모바일 Safari/Chrome, 첫 방문/재방문, 오프라인 캐시 확인
- GPL-3.0 고지와 소스 제공 방식 결정

참고: https://github.com/fhoudebert/jocly2/blob/HEAD/third-party/fairy-stockfish/README.md
