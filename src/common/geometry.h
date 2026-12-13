#pragma once
#include <cstdint>

// 기준 지오메트리 — tools/remotion/src/arch/geometry.ts 와 값 동기 유지 (영상·문서·구현의 단일 출처).
// 용어: 4KB = logical page(LPN, 매핑 단위) · 16KB = NAND page(program 단위).
namespace ftl::geo {

inline constexpr uint32_t kMapKB = 4;            // logical page (LPN) — L2P 매핑 단위
inline constexpr uint32_t kPageKB = 16;          // NAND page — program 단위
inline constexpr uint32_t kChunksPerPage = 4;    // NAND page당 logical page 수 (16KB / 4KB)
inline constexpr uint32_t kDies = 4;
inline constexpr uint32_t kPlanes = 2;
inline constexpr uint32_t kSpPages = kDies * kPlanes;  // superpage = NAND page × 8 = 128KB
inline constexpr uint32_t kBlockPages = 1024;    // block당 NAND page 수 → superblock 128MB

inline constexpr uint32_t kLpnPerBlock = kBlockPages * kChunksPerPage;        // 4096
inline constexpr uint32_t kLpnPerSuperblock = kLpnPerBlock * kSpPages;        // 32768

}  // namespace ftl::geo
