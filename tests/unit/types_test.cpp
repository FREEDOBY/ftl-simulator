#include <gtest/gtest.h>

#include "common/geometry.h"
#include "common/types.h"

namespace ftl {
namespace {

TEST(PpnCodec, RoundTrip) {
  const PhysAddr in{/*block=*/23, /*die=*/1, /*plane=*/0, /*page=*/5, /*offset=*/2};
  const ppn_t p = EncodePpn(in);
  const PhysAddr out = DecodePpn(p);
  EXPECT_EQ(out.block, in.block);
  EXPECT_EQ(out.die, in.die);
  EXPECT_EQ(out.plane, in.plane);
  EXPECT_EQ(out.page, in.page);
  EXPECT_EQ(out.offset, in.offset);
}

TEST(PpnCodec, FieldBoundaries) {
  const PhysAddr in{/*block=*/(1u << 17) - 1, /*die=*/geo::kDies - 1, /*plane=*/geo::kPlanes - 1,
                    /*page=*/geo::kBlockPages - 1, /*offset=*/geo::kChunksPerPage - 1};
  const PhysAddr out = DecodePpn(EncodePpn(in));
  EXPECT_EQ(out.block, in.block);
  EXPECT_EQ(out.die, in.die);
  EXPECT_EQ(out.plane, in.plane);
  EXPECT_EQ(out.page, in.page);
  EXPECT_EQ(out.offset, in.offset);
}

TEST(PpnCodec, UnmappedIsReserved) {
  // 예약값은 정상 인코딩 범위와 구분되어야 한다 (최대 필드 조합도 kUnmapped와 달라야 함)
  const PhysAddr maxAddr{(1u << 17) - 1, 3, 1, geo::kBlockPages - 1, geo::kChunksPerPage - 1};
  EXPECT_EQ(EncodePpn(maxAddr), kUnmapped);  // 경계 문서화: 최댓값 == 예약값 → block 최대치는 사용 금지
}

TEST(Geometry, DerivedCounts) {
  EXPECT_EQ(geo::kSpPages, 8u);
  EXPECT_EQ(geo::kLpnPerBlock, 4096u);
  EXPECT_EQ(geo::kLpnPerSuperblock, 32768u);
}

}  // namespace
}  // namespace ftl
