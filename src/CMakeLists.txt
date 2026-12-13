# ftl_core — FTL 본체 + mock. 아직 헤더만 있으므로 INTERFACE,
# .cpp가 생기면 add_library(ftl_core STATIC ...)으로 전환한다.
add_library(ftl_core INTERFACE)
target_include_directories(ftl_core INTERFACE ${CMAKE_CURRENT_SOURCE_DIR})
