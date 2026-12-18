# Chess.com 변종 조사 목록

기준: Chess.com Help Center Variants 컬렉션, 2026-12-18 확인.
https://support.chess.com/en/collections/6767818-variants

## 2인 변종

- Chess960 / Fischer Random
- 3-Check
- King of the Hill (KOTH)
- Racing Kings
- Atomic
- Duck Chess
- No Castling
- Torpedo
- Fog of War
- Capture Anything
- Horde
- Sideways Pawns
- Giveaway
- Chaturanga
- Blindfold
- Solo Chess
- Spell Chess
- Crazyhouse
- Trap Door Chess (신규, Beast Games)

## 4인/팀 변종

- 4 Player Chess
- Bughouse
- Vote Chess

## 구현 난이도 제안 순서

1. Trap Door Chess — 완료
2. No Castling — 캐슬링만 제거
3. King of the Hill — 중앙 4칸 승리 조건, 구현 완료
4. 3-Check — 체크 횟수 승리 조건, 구현 완료
5. Chess960 — 시작 배치와 캐슬링
6. Giveaway — 강제 캡처와 패배 목표
7. Horde — 폰 군단 시작 배치
8. Racing Kings — 킹 경주와 체크 금지
9. Atomic — 캡처 폭발
10. Crazyhouse — 잡은 기물 드롭
11. Duck Chess — 오리 배치 단계
12. Fog of War — 시야 제한
13. Spell Chess — 주문 시스템
14. Torpedo / Sideways Pawns / Capture Anything — 폰 규칙 변형 확인 필요
15. Chaturanga / Solo / Blindfold — 별도 규칙/모드
16. 4 Player / Bughouse / Vote — 멀티플레이 구조 필요

## 추가 변종

- 역개구리 체스 — 1·2랭크와 7·8랭크 교체, 구현 완료
- No Castling — 구현 완료

## 다음 실행 단위

- Chess960: 시작 배치 생성 + 캐슬링 규칙 별도 이슈 필요
- Giveaway/Horde/Racing Kings: 승리 조건과 엔진 평가 분리
- Atomic/Crazyhouse/Duck: 보드 상태 확장 필요
- Fog/Spell: 정보/주문 UI 필요
