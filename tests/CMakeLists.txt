# GoogleTest — FetchContent로 자동 획득 (별도 설치 불필요)
include(FetchContent)
FetchContent_Declare(
  googletest
  GIT_REPOSITORY https://github.com/google/googletest.git
  GIT_TAG v1.14.0
)
# MSVC: 런타임 라이브러리 충돌 방지
set(gtest_force_shared_crt ON CACHE BOOL "" FORCE)
FetchContent_MakeAvailable(googletest)

include(GoogleTest)

# unit — 모듈 단위
file(GLOB_RECURSE UNIT_SOURCES CONFIGURE_DEPENDS unit/*.cpp)
add_executable(ftl_unit_tests ${UNIT_SOURCES})
target_link_libraries(ftl_unit_tests PRIVATE ftl_core GTest::gtest_main)
gtest_discover_tests(ftl_unit_tests)

# integration — HostMock ↔ FTL ↔ NandMock
file(GLOB_RECURSE INTEGRATION_SOURCES CONFIGURE_DEPENDS integration/*.cpp)
add_executable(ftl_integration_tests ${INTEGRATION_SOURCES})
target_link_libraries(ftl_integration_tests PRIVATE ftl_core GTest::gtest_main)
gtest_discover_tests(ftl_integration_tests)
