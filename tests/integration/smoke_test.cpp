#include <gtest/gtest.h>

// integration 자리표시자 — HostMock ↔ FTL ↔ NandMock 경계가 구현되면
// 유스케이스(쓰기/GC/SPO/media fail) 시나리오로 대체한다. (tests/README.md)
TEST(IntegrationSmoke, Placeholder) { SUCCEED(); }
