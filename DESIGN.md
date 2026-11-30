---
name: QR 럭키드로우 — 리소그래프 페스티벌 스튜디오
description: 프로젝터·LED 초고대비 리소그래프 현장 추첨 무대(/draw)와 다크 스코프 부조정실(/admin)·모바일 QR(/join)을 통합 기록한 디자인 시스템
colors:
  paper-cream: "#faf6ee"
  stage-white: "#ffffff"
  ink-black: "#161514"
  ink-muted: "#4a4845"
  hatch-paper: "#f1ece1"
  orb-busy-paper: "#f3ede0"
  riso-cobalt: "#2563eb"
  riso-cobalt-hover: "#1d4ed8"
  riso-vermilion: "#ea4335"
  riso-vermilion-hover: "#dc2626"
  riso-yellow: "#facc15"
  riso-emerald: "#0f9d58"
  lantern-terracotta: "#9a3412"
  admin-bg-canvas: "#160508"
  admin-bg-page: "#11080a"
  admin-bg-surface: "#24090e"
  admin-bg-elevated: "#330e15"
  join-bg-canvas: "#190509"
  admin-ink-primary: "#fff9ed"
  admin-ink-secondary: "#f3d9b1"
  admin-ink-muted: "#ba9672"
  admin-accent-gold: "#f6c453"
  admin-accent-crimson: "#dc2626"
  admin-accent-pine: "#15803d"
  join-ticket-paper: "#fffaf0"
  join-ticket-ink: "#1b140e"
typography:
  display:
    fontFamily: "\"Do Hyeon\", \"Bricolage Grotesque\", \"Pretendard Variable\", Pretendard, sans-serif"
    fontSize: "2.625rem"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "\"Pretendard Variable\", Pretendard, sans-serif"
    fontSize: "3rem"
    fontWeight: 900
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  title:
    fontFamily: "\"Pretendard Variable\", Pretendard, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 900
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  body:
    fontFamily: "\"Pretendard Variable\", Pretendard, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 700
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "\"Pretendard Variable\", Pretendard, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 900
    lineHeight: 1.2
    letterSpacing: "0.02em"
rounded:
  none: "0px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  arch: "42px"
  full: "9999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "28px"
  xl: "32px"
  modal: "44px"
components:
  stage-orb-start:
    backgroundColor: "{colors.riso-cobalt}"
    textColor: "{colors.stage-white}"
    typography: "{typography.display}"
    rounded: "{rounded.full}"
    size: "112px"
  stage-orb-start-hover:
    backgroundColor: "{colors.riso-cobalt-hover}"
  stage-orb-stop:
    backgroundColor: "{colors.riso-vermilion}"
    textColor: "{colors.stage-white}"
    rounded: "{rounded.full}"
    size: "112px"
  stage-orb-stop-hover:
    backgroundColor: "{colors.riso-vermilion-hover}"
  stage-orb-busy:
    backgroundColor: "{colors.orb-busy-paper}"
    textColor: "{colors.ink-black}"
    rounded: "{rounded.full}"
    size: "112px"
  stage-frame:
    backgroundColor: "{colors.stage-white}"
    textColor: "{colors.ink-black}"
    rounded: "{rounded.none}"
    padding: "28px"
  prize-plate:
    backgroundColor: "{colors.ink-black}"
    textColor: "{colors.stage-white}"
    typography: "{typography.title}"
    rounded: "{rounded.none}"
    padding: "10px 20px"
  progress-chip-done:
    backgroundColor: "{colors.riso-emerald}"
    textColor: "{colors.stage-white}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "4px 12px"
  progress-chip-ready:
    backgroundColor: "{colors.riso-yellow}"
    textColor: "{colors.ink-black}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "4px 12px"
  winner-poster-card:
    backgroundColor: "{colors.stage-white}"
    textColor: "{colors.ink-black}"
    rounded: "{rounded.none}"
    padding: "32px 24px"
  join-ticket-card:
    backgroundColor: "{colors.join-ticket-paper}"
    textColor: "{colors.join-ticket-ink}"
    rounded: "{rounded.xl}"
    padding: "28px"
---

# Design System: QR 럭키드로우 — 리소그래프 페스티벌 스튜디오

## Overview

**Creative North Star: "리소그래프 페스티벌 스튜디오"**

이 디자인 시스템은 실내 조명이 켜진 강당 프로젝터와 대형 LED 전광판 모두에서 원거리 판독성을 잃지 않는 현장 송출 무대(`/draw`)를 중심에 두고, 기존 다크 스코프의 부조정실(`/admin`)과 모바일 QR 응모 화면(`/join`)을 격리·병합하여 운영한다. 주 무대인 `/draw`는 크림 페이퍼 지면 위에 굵은 먹색 윤곽선과 4원색 리소그래프 잉크를 눌러 찍은 인쇄 스튜디오 감성을 바탕으로, 사계절 어떤 기업·단체 행사에서도 명쾌하고 축제적인 에너지를 전달한다.

무대 바깥 쉘(프레임·상단 4색 등록 바·우측 1/5 원형 물리 버튼·하단 진행 칩·당첨 포스터 모달)은 일관된 리소그래프 규격으로 통합하되, 8종 추첨 게임 내부는 단일 카드 스타일에 가두지 않고 각 기구의 물리적 개성과 색채를 자유분방하게 펼친다. 반대로 부조정실(`/admin`)과 모바일 참여 화면(`/join`)은 기존 버건디 다크 캔버스와 면지 실물 추첨권 체계를 현행 그대로 유지하여 무대 송출용 밝은 스코프(`.stage-riso-*`)와 절대 섞이지 않도록 분리한다.

어두운 네온 연말 카드 클리셰, 흐릿한 저대비 유리효과, 무대 화면 내 관리 버튼·스크롤바·내부 5자리 일련번호 노출을 배제한다.

**Key Characteristics:**
- 밝은 크림 페이퍼 바탕과 순백 무대 캔버스 위의 먹색 초고대비 프로젝터 판독성
- 4원색 리소 잉크(코발트·버밀리온·옐로·에메랄드)와 판 어긋남 오프셋 그림자
- 좌측 80% 직각 무대 프레임과 우측 15.5vw 정중앙 1/5 원형 물리 시작 버튼의 비대칭 도킹
- 통합 쉘 안에서 각기 다른 실루엣과 기구 연출을 펼치는 8종 자유 조형 추첨 게임
- 100명 이상 자동 밀도 조절 및 추첨 인원수별 3단계 템포(`solo` / `relay` / `rally`) 최적화
- `/draw` 라이트 스코프와 `/admin`·`/join` 다크 스코프의 엄격한 병합 분리

## Colors

프로젝터 투사 시 빛 번짐이나 물 빠짐 없이 뒷좌석에서도 1초 만에 상태가 판별되도록, 밝은 종이 지면 위에 채도 높은 4원색 리소 잉크와 짙은 먹색을 직접 대비시키는 팔레트를 사용한다.

### Primary
- **리소 코발트** (`#2563eb`, 호버 `#1d4ed8`): 주 실행 잉크. 우측 원형 물리 버튼 대기 상태(`.stage-riso-orb-start`), 무대 프레임 오프셋 그림자, 포커스 링(3px), 당첨자 소속 강조, 스타라이트 서치라이트 빔에 사용한다.
- **리소 버밀리온** (`#ea4335`, 호버 `#dc2626`): 정지·경품·클라이맥스 잉크. 슬롯 브레이크 정지 버튼(`.stage-riso-orb-stop`), 원형 하우징 그림자, 상단 4색 등록 바, 경품 등수 배지, 모드 라벨, 슬롯 캐비닛 간판과 당첨 포스터 그림자에 사용한다.

### Secondary
- **선샤인 옐로** (`#facc15`): 당첨 확정 및 활성 하이라이트 잉크. 선발 인원 배지, 당첨된 상자·등불·볼·카드·슬롯 페이라인, 다음 순번 준비 칩, 텍스트 선택 배경, 활성 후광(`.winner-riso-aura`)에 사용한다.
- **리소 에메랄드** (`#0f9d58`): 공정성·참여·완료 상태 잉크. 전체 참가 가능 인원 수, 다수 선발 스피디 템포 배지, 완료된 진행 칩, 실시간 신규 입장 토스트 그림자에 사용한다.

### Tertiary
- **한지 테라코타** (`#9a3412`): `최후의 등불` 게임 전용 공예 강조색. 한지 톤(`#fff7ed`, `#fef3c7`)과 조합해 선물상자·라이트 볼과 구별되는 따뜻한 초롱 분위기를 만든다. (이 외 8종 게임 내부는 각 기구에 맞춘 보조 틴트·원색을 자유롭게 확장한다.)

### Neutral
- **크림 페이퍼** (`#faf6ee`): `/draw` 전체 페이지 바탕(`.stage-riso-page`, 20×20px 간격 1.15px 먹색 8.5% 도트 패턴), 원형 버튼 하우징, 슬롯 캐비닛, 가챠 스테이션, 축하 포스터 모달 바탕.
- **순백 무대 캔버스** (`#ffffff`): `.stage-riso-frame` 내부 주 캔버스 및 당첨자 포스터 카드 바탕.
- **리소 먹색** (`#161514`): 주 타이포그래피, 모든 2px~4px 솔리드 경계선, 상단 경품 명판 배경, 순번 스탬프 배경.
- **회먹 보조 잉크** (`#4a4845`): 하단 안내 문구, 진행 템포 설명, 보조 라벨용 고대비 보조 텍스트.
- **해칭 페이퍼** (`#f1ece1`): 기당첨·비활성 항목에 적용되는 `.riso-hatch-done` 사선 해칭 배경(`-45deg`, `rgba(22,21,20,0.08)` 4px/10px 반복)으로, 프로젝터에서 투명도 흐림 대신 명확한 인쇄 질감으로 상태를 구분한다.
- **대기 버튼 페이퍼** (`#f3ede0`): 추첨 진행 중 원형 버튼(`.stage-riso-orb-busy`) 바탕.

### 현행 병합 스코프 (`/admin` 부조정실 & `/join` 모바일 QR)
- **다크 캔버스 계층**: 전역 `:root` 캔버스(`#160508`), 표면(`#24090e`), 상승 표면(`#330e15`)을 기반으로 `/admin` 페이지 배경(`#11080a`)과 헤더(`#1c0b10`), `/join` 페이지 배경(`#190509`)과 카드(`#260910`)를 유지한다.
- **다크 스코프 텍스트·강조**: 주 텍스트(`#fff9ed`), 보조 텍스트(`#f3d9b1`), 음소거 텍스트(`#ba9672`), 골드 강조(`#f6c453`), 크림슨 경고(`#dc2626`), 파인 접수 열림(`#15803d`).
- **모바일 추첨권 지류**: `.ticket-paper-surface`의 면지 바탕(`#fffaf0`)과 짙은 잉크(`#1b140e`)로 실물 추첨권(Raffle Stub) 경험을 유지한다.

### Named Rules
**The Projector-First Ink Rule.** `/draw` 무대에서는 흐린 반투명(`opacity` 저하)이나 옅은 회색으로 비활성·기당첨 상태를 숨기지 않는다. 반드시 사선 해칭(`.riso-hatch-done`), 점선 먹색 테두리, 버밀리온 취소선 등 프로젝터에서 4.5:1 이상 판독되는 인쇄 표식으로 상태를 구분한다.

**The Dual-Scope Isolation Rule.** `/draw`의 밝은 리소그래프 스타일은 `.stage-riso-page` 하위 스코프로만 격리하며, `:root`의 다크 부조정실·모바일 토큰을 덮어쓰지 않는다.

## Typography

**Display Font:** `Do Hyeon` + `Bricolage Grotesque` (자체 호스팅 `@fontsource/do-hyeon`, `@fontsource/bricolage-grotesque` 700/800, 폴백 `Pretendard Variable`, `Pretendard`, `sans-serif`)
**Body Font:** `Pretendard Variable`, `Pretendard` (폴백 `Apple SD Gothic Neo`, `Noto Sans KR`, `Malgun Gothic`, `sans-serif`)
**Numeric Treatment:** 모든 참가자 수, 선발 인원, 순번(`1 / N`), 카드 번호에 `font-variant-numeric: tabular-nums` 적용

**Character:** 묵직하고 개성 있는 한글 목판·포스터 감각의 `Do Hyeon`과 기하학적 활력이 있는 `Bricolage Grotesque`를 행사 제목과 물리 버튼에만 절제해 배치하고, 실시간으로 바뀌는 참가자 이름·소속·상태 정보는 초고속 스캔이 가능한 `Pretendard` 굵은 웨이트로 받쳐 대형 강당 가독성을 완성한다.

### Hierarchy
- **Display** (`400` 한글 / `700–800` 영문·숫자, `20px → 36px → 42px`, 행간 `1.2`, 자간 `-0.01em`): `.stage-riso-display`. 상단 행사 타이틀(`h1`)과 우측 원형 물리 버튼(`시작`/`다음`, `20px–24px`)에만 사용한다.
- **Headline** (`900`, `30px → 48px → 60px`, 행간 `1.15`, 자간 `-0.025em`): 축하 포스터 모달의 경품명·당첨자 성명(`text-4xl sm:text-5xl xl:text-6xl`), 레이스 카운트다운(`3-2-1-GO!!`), 슬롯 1릴 대형 성명.
- **Title** (`900`, `18px–24px`, 행간 `1.25`, 자간 `-0.02em`): 상단 먹색 경품/자유 추첨 명판, 당첨자 소속, 고밀도 스포트라이트 배너 성명, 가챠·카드 개봉 성명.
- **Body** (`700–800`, `14px–16px`, 행간 `1.5`): 상태 중계 배너, 하단 순번 진행 칩, 안내 문구, 부조정실·모바일 입력 폼.
- **Label** (`900`, `10px–12px`, 행간 `1.2`, 자간 `0.02em`): 모드명, 참가 가능 인원, 순번 스탬프, 고밀도 그리드 이름표(`9px–12px`).

### Named Rules
**The Keep-All & Tabular Lock Rule.** 전역 `word-break: keep-all`과 `overflow-wrap: break-word`로 한국어 어절이 쪼개지지 않게 보호하고, 순번·인원수·타이머 등 변하는 숫자는 예외 없이 `tabular-nums`로 폭 흔들림을 차단한다.

## Layout

`/draw`는 16:9 대형 프로젝터·LED 전광판에서 진행자가 화면 우측에 서서 버튼을 누르는 실제 동선을 기준으로 설계된 비대칭 2영역 공간 모델을 따른다.

- **좌측 80% 주 무대 프레임**: 데스크톱(`sm` ≥ 640px)에서 `ml-[4.5vw]`, 너비 `80vw`(`max-w-[1840px]`), 최소 높이 `82vh`, 내부 패딩 `28px`(`sm:p-7`)으로 배치된다. `F` 키 전체화면 모드에서는 너비 `81vw`(`max-w-[1920px]`), 최소 높이 `92vh`, 내부 패딩 `32px`(`sm:p-8`)으로 확장된다. 모바일(`< 640px`)에서는 `92vw` 중앙 정렬과 상단 헤더 세로 스택으로 전환된다.
- **우측 15.5vw 원형 버튼 도킹**: 무대 프레임 우측 끝과 화면 우측 끝의 50:50 정중앙(`--orb-right: calc((100vw - 4.5vw - min(80vw, 1840px)) / 2)`)에 React Portal(`#stage-orb-portal-root`)로 원형 물리 버튼과 순번 스탬프를 고정 도킹한다.
- **무대 쉘 수직 리듬**: 최상단 `10px`(`h-2.5`) 4원색 인쇄 등록 바 → 무대 내부 상단 헤더(`border-b-4`, 좌측 행사명·모드·전체 참가 가능 인원 / 우측 먹색 경품 또는 자유 추첨 명판) → 중앙 자유 조형 게임 보드(스크롤바 완전 숨김 `.stage-no-scrollbar`) → 하단 순번 진행 칩 바(`border-t-[3px]`, 6명 초과 시 최근 5명 축약 바 자동 전환).
- **100명 이상 자동 밀도 그리드**: 보드형 3종은 참가자 수에 따라 4단계 밀도(`spacious` / `medium` / `compact` / `dense`)로 열 수를 자동 조정한다(선물상자·등불 최대 16열, 스타라이트 볼 최대 18열). `compact`·`dense`에서는 직전 당첨자 대형 스포트라이트 배너를 상단에 추가 표시한다.
- **추첨 인원수별 3단계 연출 템포 (`getDrawTempoProfile`)**: `solo`(1명, 배율 `1.0`, 페이크 2회, 차징 `920ms`), `relay`(2~5명, 배율 `0.72`, 페이크 1회, 차징 `650ms`), `rally`(6명+, 배율 `0.46`, 페이크 0회, 차징 `420ms`, 상단 에메랄드 `스피디 템포` 배지 노출)로 자동 조절된다.
- **숨김 유틸리티**: 우측 상단 음소거·전체화면 버튼은 평소 `opacity-0`으로 완전히 감추고 마우스 호버나 키보드 포커스 시에만 노출한다. `/admin`은 `max-w-7xl` 고정 헤더 탭 레이아웃, `/join`은 한 손 조작 중심 `max-w-md` 단일 컬럼 레이아웃을 유지한다.

## Elevation & Depth

`/draw` 리소그래프 세계관은 부드러운 Gaussian 드롭 섀도 대신 **블러 값 `0`의 하드 오프셋 잉크 그림자**로 지면 위 인쇄판의 층위와 판 어긋남(misregistration)을 표현한다. 반면 병합 유지되는 `/admin`·`/join` 다크 스코프만 깊은 확산 그림자를 유지한다.

### Shadow Vocabulary
- **무대 프레임 코발트 오프셋** (`box-shadow: 10px 10px 0 #2563eb`): 기본 모드 `.stage-riso-frame`의 시그니처 깊이.
- **전체화면 먹색 오프셋** (`box-shadow: 8px 8px 0 #161514`): `F` 키 전체화면 `.stage-riso-frame-full`.
- **원형 버튼 하우징 버밀리온 오프셋** (`box-shadow: 7px 8px 0 #ea4335`): `.stage-riso-orb-housing`의 물리적 돌출감.
- **물리 플런저 하단 림** (`box-shadow: 0 4px 0 #161514`, 눌림 시 `0 1px 0 #161514`): `.stage-riso-orb-start`·`.stage-riso-orb-stop`의 눌림 깊이.
- **이중 잉크 강조 섀도** (`box-shadow: 6px 6px 0 #ea4335, 10px 10px 0 #161514` 및 `6px 6px 0 #facc15, 10px 10px 0 #161514`): 당첨 카드, 슬롯 캐비닛(`10px 10px 0 #ea4335, 14px 14px 0 #161514`), 활성 선물상자·등불 강조.
- **축하 포스터 모달 오프셋** (`box-shadow: 14px 14px 0 #ea4335`): `bg-[#161514]/72 backdrop-blur-sm` 오버레이 위 당첨 포스터.
- **일반 카드·배지 먹색 오프셋** (`box-shadow: 4px 4px 0 #161514` ~ `5px 5px 0 #161514`): `.stage-riso-shadow-ink`, 경품 명판(`4px 4px 0 #facc15`), 중계 배너.
- **다크 스코프 패널 깊이 (병합 유지)** (`box-shadow: 0 24px 56px -14px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 245, 214, 0.14)`): `/admin`·`/join`의 `.stage-panel-depth` 및 `.ticket-paper-surface`.

### Named Rules
**The Misregistered Print Depth Rule.** `/draw`의 모든 깊이 표현은 블러 없는 원색·먹색 오프셋 그림자와 `2px~4px` 솔리드 먹색 윤곽선으로 해결한다. 광택 그라데이션이나 반투명 글래스모피즘으로 입체감을 흉내 내지 않는다.

## Shapes

무대 쉘과 8종 게임 사이의 **조형 대조(Form Contrast)**가 핵심 언어다.

- **무대 쉘의 직각 규율**: 메인 무대 프레임, 경품 명판, 순번 스탬프, 진행 칩, 축하 포스터 모달은 모두 날카로운 직각(`0px`)과 굵은 먹색 윤곽선(`2px–4px`)으로 포스터 판면을 단단히 고정한다.
- **실행 버튼의 정원 대비**: 프레임 바깥 우측 정중앙의 물리 버튼만 완전한 정원(`9999px`)과 점선 펄스 링으로 분리해 시선과 내빈의 손길을 즉각 유도한다.
- **8종 게임 개별 자유 조형**:
  1. **선물상자 서바이벌** (`SpotlightGridMode`): 각진 리본·뚜껑 상자(`0px`), 팝 5색 틴트, 당첨 시 뚜껑 `-14deg` 오픈.
  2. **최후의 등불** (`GoldenLanternMode`): 한지 아치형 초롱(`42px` 상단 아치·`12px` 하단 곡률), 고리·술·불꽃 점화.
  3. **스타라이트 볼** (`StarlightPinspotMode`): 정원형 팝 라이트 볼(`9999px`, `aspect-square`)과 천장 듀얼 서치라이트 SVG 빔.
  4. **럭키 777 슬롯** (`SlotMachineMode`): 아치 상단(`38px`) 빈티지 팝 캐비닛, 24구 4색 마키 전구, 최대 4릴 원통 드럼, 우측 물리 레버.
  5. **팝 캡슐 가챠** (`CapsuleLottoMode`): 60fps 캔버스 아크릴 원형 돔·S자 투명 배출 파이프·회전 크랭크와 우측 둥근 트레이(`16px`).
  6. **페스티벌 빅 휠** (`RouletteWheelMode`): 6원색 캔버스 대형 원형 휠(최대 20슬라이스 동적 구성)·24구 전구·상단 깃발 플리퍼.
  7. **그랑프리 레이스** (`HolidayRaceMode`): 화창한 낮 패럴랙스 서킷 캔버스(`16px`), 8종 팝 레이서, 출발 신호등과 부스터 박스.
  8. **리소 포스터 카드** (`MysteryCardMode`): 점선 우표 판화 뒷면과 옐로 트로피 앞면의 3D 플립(`12px`, `rotateY(180deg)`).

### Named Rules
**The Unified Shell, Free-Form Games Rule.** 무대 프레임·헤더·우측 버튼·축하 모달의 리소그래프 규격은 일관되게 지키되, 8종 게임 내부의 실루엣·기구·보조 팔레트는 획일화하지 않고 각 게임 고유의 놀이 문법을 따른다.

## Components

촉각적 인쇄물과 물리 아케이드 스위치가 결합된 **단단하고 즉각적인 반응감**을 지향한다.

### Buttons
- **원형 리소 물리 시작·정지 버튼 (`GrandStartButton`)**:
  - **Shape:** 완전한 정원(`9999px`), 전체 크기 `96px`(`w-24`) → 데스크톱 `112px`(`sm:w-28`), 내부 `8px` 패딩 하우징(`.stage-riso-orb-housing`, `3.5px solid #161514`, `7px 8px 0 #ea4335`).
  - **Primary (`start`)**: 코발트 솔리드(`#2563eb`), 흰색 텍스트(`시작`/`다음`, `Do Hyeon`), 옐로 재생 아이콘, `3px solid #161514`, `0 4px 0 #161514`.
  - **Stop (`stop`)**: 버밀리온 솔리드(`#ea4335`), 흰색 정지 아이콘·텍스트(`정지`), 동일 림·테두리.
  - **Busy (`busy`)**: 대기 페이퍼(`#f3ede0`), 먹색 텍스트(`추첨중`), 코발트 회전 로더.
  - **Hover / Active / Trigger**: 호버 시 내부 돔만 `-2px` 부상(`#1d4ed8` / `#dc2626`)해 포인터 경계 떨림을 방지한다. 클릭·스페이스바·원격 시작 시 `orbPlungerStrike`(520ms) 눌림 모션, 이중 충격파 링, 12방향 리소 스파크 SVG, 4원색 컨페티 폭발과 효과음이 동시 발동한다.
- **보조 유틸리티 버튼**: 직각(`0px`), 순백(`#ffffff`) 또는 크림(`#faf6ee`), `2px solid #161514`, `3px 3px 0 #161514` (우측 상단 호버 전용 음소거·전체화면, 카드 덱 다시 섞기).
- **모바일 응모 제출 버튼 (`/join`, 병합 유지)**: `16px` 곡률(`.arcade-gold-btn`), 골드 그라데이션과 광택 스윕(`.arcade-shimmer`).

### Chips
- **상단 순번 스탬프**: 직각(`0px`), 먹색 바탕(`#161514`), 옐로 `tabular-nums` 텍스트(`1 / N`), `2px solid #161514`, `3px 3px 0 #ea4335`.
- **하단 순번 진행 칩**: 직각(`0px`), `2px solid #161514`, 패딩 `4px 12px`.
  - 완료: 에메랄드(`#0f9d58`) 또는 게임별 강조색 바탕 + 흰색 텍스트 + `2px 2px 0 #161514`.
  - 다음 준비: 옐로(`#facc15`) + 먹색 텍스트 + `2px 2px 0 #ea4335`(또는 코발트).
  - 대기: 크림(`#faf6ee`) + 회먹 텍스트(`#3b3834`/`#4a4845`).
  - 6명 초과 시 좌측 먹색 요약 배지(`선발 X / Y명`) + 최근 확정 5명 옐로 칩으로 자동 축약한다.

### Cards / Containers
- **메인 무대 프레임 (`.stage-riso-frame`)**: 직각(`0px`), 순백(`#ffffff`), `4px solid #161514`, 코발트 오프셋 `10px 10px 0 #2563eb`, 패딩 `16px → 28px`.
- **상단 경품·자유 추첨 명판**: 직각(`0px`), 먹색 바탕(`#161514`), `2px solid #161514`, `4px 4px 0 #facc15`. 경품 지정 시 버밀리온 등수 배지 + 흰색 경품명 + 옐로 `N명 선발` 배지; 경품 미지정 시 `현장 럭키드로우` + 옐로 `N명 선발` 배지(6명 이상 시 에메랄드 `스피디 템포` 배지 추가).
- **축하 포스터 모달 및 당첨자 카드**: 크림 바탕(`#faf6ee`), `4px solid #161514`, `14px 14px 0 #ea4335`, 상단 `12px` 4원색 띠, `RisoTrophyBadge`와 `GoldCoinFountain` 60fps 캔버스. 내부 당첨자 카드는 순백 바탕(`#ffffff`), `4px solid #161514`, 순번별 4원색 이중 오프셋 그림자(`7px 7px 0 [accent], 10px 10px 0 #161514`)와 초대형 성명·코발트 소속으로 구성한다.
- **실물 추첨권 카드 (`/join`, 병합 유지)**: `24px` 곡률, `.ticket-paper-surface`(`#fffaf0`, 잉크 `#1b140e`), 상단 리본 바(`.festive-ribbon-bar`), 당첨 시 골드 VIP 그라데이션 전환.

### Inputs / Fields
- `/draw`에는 입력 필드를 두지 않는다.
- `/admin`·`/join` 입력 필드는 다크 스코프 기준 `12px–16px` 곡률, 깊은 다크 바탕(`#140407`/`#11080a`), `1px solid rgba(246,196,83,0.35)` 테두리, 포커스 시 `#f6c453` 경계 전환을 유지한다.

### Navigation
- `/draw`는 순수 관객 송출 무대이므로 상단 네비게이션이나 관리자 이동 링크를 일절 렌더링하지 않는다.
- `/admin`은 상단 고정 헤더(`#1c0b10`) 내 행사 전환 셀렉트·QR 접수 토글·5개 운영 탭을 유지한다.

### Motion Grammar
- **기본 이징**: `--ease-out-expo` (`cubic-bezier(0.16, 1, 0.3, 1)`).
- **게임 전환**: `.stage-game-transition` (`260ms`, 투명도·스케일 `0.985`·`3px` 블러 크로스 페이드).
- **타격·서스펜스**: `orbPlungerStrike`(520ms), `impactShake`(520ms), `boxChargeTremble`(150ms 반복), `suspenseWobble`(360ms 반복), `orbShockwaveExpand`(680ms/760ms).
- **접근성 보호**: `@media (prefers-reduced-motion: reduce)`에서 모든 애니메이션·전환을 `0.01ms`로 축소하고, 원형 버튼 컨페티 발사도 자동 생략한다.

## Do's and Don'ts

### Do:
- **Do** `/draw` 무대 쉘과 공통 컴포넌트에는 크림 페이퍼(`#faf6ee`), 순백(`#ffffff`), 먹색 윤곽(`#161514`), 4원색 리소 잉크, 블러 없는 하드 오프셋 그림자를 사용한다.
- **Do** 기당첨·비활성 항목에는 투명도 흐림 대신 `.riso-hatch-done` 사선 해칭과 점선 테두리·취소선으로 프로젝터 가독성을 확보한다.
- **Do** 8종 게임 모두 전체 참가 가능 인원(`candidates`) 전원을 공정 대상으로 삼아 1명씩 수동 선발하고, `getDrawTempoProfile(drawCount)` 템포를 반영한다.
- **Do** 모든 인원수·순번·집계 수치에 `tabular-nums`를 적용하고 한국어 텍스트에는 `word-break: keep-all`을 유지한다.
- **Do** `/draw` 무대 변경 시 `.stage-riso-*` 스코프 안에서 작업해 `/admin`·`/join` 다크 스코프에 영향을 주지 않는다.

### Don't:
- **Don't** `/draw` 송출 화면에 관리자 버튼, 이동 링크, 5자리 내부 일련번호, 브라우저 스크롤바 막대를 노출하지 않는다.
- **Don't** 8종 게임 내부의 실루엣과 기구 연출을 단일 사각 카드 디자인으로 획일화하지 않는다.
- **Don't** `/draw` 무대에 어두운 배경, 저대비 반투명 글래스모피즘, 보라색 AI 그라데이션, 가짜 메탈릭 광택을 도입하지 않는다.
- **Don't** `Three.js` 등 무거운 3D 엔진을 도입해 프로젝터·LED 송출 환경의 60fps 성능을 해치지 않는다.
- **Don't** `/draw`의 밝은 토큰을 `:root` 전역으로 덮어써 현행 유지 대상인 `/admin`과 `/join` 화면의 대비를 깨뜨리지 않는다.
