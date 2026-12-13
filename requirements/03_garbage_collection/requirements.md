# 03. 가비지 컬렉션 (Garbage Collection)

Out-of-place 쓰기로 쌓인 invalid 페이지를 회수하여 free block을 확보하는 기능. FTL 성능·수명을 지배하는 영역이며, WAF의 주 발생원이다.

---

## FR-3.1 GC 기동 조건

**요구사항**: free block 수가 임계치 이하로 떨어지면 GC를 기동하여 free block을 확보해야 한다. free block이 고갈되어 호스트 쓰기가 영구 블로킹되는 상황은 어떤 워크로드에서도 발생해서는 안 된다.

**근거**: free block 고갈은 쓰기 불능(deadlock)으로 직결. GC 자체도 기록 공간이 필요하므로 최소 예비 블록은 항상 확보되어야 한다.

**검증 기준**:
- 전체 용량 채움 + 지속 랜덤 overwrite 워크로드에서 쓰기가 멈추지 않는다.
- free block 수가 설계된 하한(GC 전용 예비 포함) 아래로 내려가지 않는다.

## FR-3.2 Victim 블록 선정 정책

**요구사항**: victim 블록 선정 정책을 구현해야 한다. 기본 정책은 Greedy(valid page 최소 블록 우선)로 하되, 정책을 교체 가능한 구조(예: Cost-Benefit, 블록 age 가중)로 설계해야 한다.

**근거**: victim 선정이 GC당 이동량(= WAF)을 결정. 워크로드 특성(uniform vs skewed)에 따라 최적 정책이 달라지므로 교체 가능성이 필요하다.

**검증 기준**:
- Greedy 정책에서 victim의 valid 비율이 free pool 내 평균 이하임을 확인.
- 정책 모듈 교체 시 GC 엔진 코드 수정 없이 동작한다.

## FR-3.3 GC 이동 중 호스트 쓰기 Race 처리

**요구사항**: GC가 valid page를 이동하는 도중 동일 LBA에 호스트 쓰기가 들어오면, 호스트 쓰기가 승자가 되어야 한다. 이동 완료 시점에 해당 LBA의 매핑이 이미 변경되었으면 이동본은 폐기(invalid)해야 한다.

**근거**: 이동본이 호스트 신규 데이터를 덮어쓰면 **구버전 데이터로 되돌아가는 silent corruption** 발생 — GC 구현의 대표적 버그 포인트.

**검증 기준**:
- GC 활성 상태에서 동일 LBA 반복 overwrite + read 검증 스트레스 테스트 통과 (데이터 버전 역행 없음).
- 이동 중 trim이 발생한 LBA의 이동본도 폐기된다.

## FR-3.4 호스트 I/O 대비 GC 스로틀링

**요구사항**: 호스트 I/O와 GC I/O 간 비율을 동적으로 조절해야 한다. free block이 부족할수록 GC 비중을 높이되, 호스트 요청이 starvation되지 않아야 한다.

**근거**: GC를 몰아서 하면 호스트 latency 스파이크, 미루면 free block 고갈. 비율 제어가 QoS의 핵심.

**검증 기준**:
- steady-state 랜덤 쓰기에서 호스트 latency 분포(p99/p999)가 NFR 한도 내이다.
- free block 수준별 GC/host 비율이 설계 곡선을 따른다 (로그 기반 확인).

## FR-3.5 Background GC

**요구사항**: 호스트 idle 시간을 감지하여 선제적으로 GC를 수행해야 한다. 호스트 I/O 재개 시 background GC는 즉시 양보(preempt)되어야 한다.

**근거**: 버스트성 워크로드에서 idle 시간에 free block을 비축해두면 버스트 구간의 성능 저하를 피할 수 있다.

**검증 기준**:
- idle 구간 후 쓰기 버스트의 초기 성능이 background GC 미적용 대비 개선된다.
- idle 중 GC 수행 상태에서 호스트 명령 도착 시 응답 지연 증가가 허용치 이내이다.

## 설계 노트

- GC 데이터 이동 엔진은 WL(04), read reclaim(08)과 공유 — "트리거만 다른 블록 이동"으로 일반화하여 구현.
- victim 판정용 블록별 valid page count(VPC)는 매핑 갱신 경로에서 유지하며, SPO 복구 시 재구성 가능해야 한다 (06번 연계).
- hot/cold 분리(02번 FR-2.3)가 전제되어야 GC 효율이 나온다.
