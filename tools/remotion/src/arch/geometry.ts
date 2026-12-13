/**
 * 기준 지오메트리 — 영상·문서·추후 NandMock 기본값의 단일 출처.
 * 용어 통일: 4KB = logical page(LPN, 매핑 단위) · 16KB = NAND page(program 단위).
 * NAND page 16KB(+spare), die 4 × plane 2.
 */
export const GEO = {
  MAP_KB: 4, // logical page (LPN) — L2P 매핑 단위
  PAGE_KB: 16, // NAND page — program 단위
  CHUNKS_PER_PAGE: 4, // NAND page당 logical page 수 (16KB / 4KB)
  DIES: 4,
  PLANES: 2,
  SP_PAGES: 8, // superpage = page × die×plane = 128KB
  BLOCK_PAGES: 1024, // block당 page 수 → superblock 128MB
} as const;
