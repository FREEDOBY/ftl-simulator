#pragma once
#include <cstdint>

#include "common/geometry.h"

// 기본 타입 — design/data_structures.md 참조.
// PPN(4B) 비트 배치: | block(17b) | die(2b) | plane(1b) | page(10b) | offset(2b) |
// unmapped 표현 = 예약값 kUnmapped (플래그 비트 방식은 미결 — data_structures.md).
namespace ftl {

using lpn_t = uint32_t;  // logical page number — L2P 배열 index (4KB 단위)
using ppn_t = uint32_t;  // physical page number — 4KB 물리 위치 (비트 패킹)

inline constexpr ppn_t kUnmapped = 0xFFFFFFFFu;

struct PhysAddr {
  uint32_t block;   // plane 내 블록 번호
  uint32_t die;     // 0..3
  uint32_t plane;   // 0..1
  uint32_t page;    // 블록 내 NAND page offset, 0..1023
  uint32_t offset;  // NAND page 내 4K 슬롯, 0..3
};

inline constexpr uint32_t kOffsetBits = 2;
inline constexpr uint32_t kPageBits = 10;
inline constexpr uint32_t kPlaneBits = 1;
inline constexpr uint32_t kDieBits = 2;
// 남는 상위 비트 전부 block (17b) — 물리 16TB까지 표현 가능

constexpr ppn_t EncodePpn(const PhysAddr& a) {
  return static_cast<ppn_t>(
      (((((a.block << kDieBits | a.die) << kPlaneBits | a.plane) << kPageBits | a.page)
        << kOffsetBits) |
       a.offset));
}

constexpr PhysAddr DecodePpn(ppn_t p) {
  PhysAddr a{};
  a.offset = p & ((1u << kOffsetBits) - 1);
  p >>= kOffsetBits;
  a.page = p & ((1u << kPageBits) - 1);
  p >>= kPageBits;
  a.plane = p & ((1u << kPlaneBits) - 1);
  p >>= kPlaneBits;
  a.die = p & ((1u << kDieBits) - 1);
  p >>= kDieBits;
  a.block = p;
  return a;
}

}  // namespace ftl
