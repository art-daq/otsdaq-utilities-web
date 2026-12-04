# ======================================================================
#  otsdaq-utilities-web main build file
#
#  Client side web interface code (html, css, JavaScript and supporting
#  libraries) for the otsdaq core GUI. Nothing is compiled; the WebGUI
#  directory is installed to <prefix>/WebGUI.
# ======================================================================

cmake_minimum_required (VERSION 3.19 FATAL_ERROR)

find_package(cetmodules 3.16.00 REQUIRED)

project(otsdaq-utilities-web VERSION 1.00.00 LANGUAGES NONE)

set(otsdaq_utilities_web_NOARCH TRUE)

include(CetCMakeEnv)
include(CetCMakeConfig)

cet_cmake_env()

if( NOT OTS_DEBUG_MODE )
	message("otsdaq_utilities_web checking WebGUI Debug Mode OTS_DEBUG_MODE=$ENV{OTS_DEBUG_MODE}")
	if(DEFINED ENV{OTS_DEBUG_MODE})
		message("otsdaq_utilities_web found WebGUI Debug Mode = $ENV{OTS_DEBUG_MODE}")
		set(OTS_DEBUG_MODE $ENV{OTS_DEBUG_MODE})
	else()
		set(OTS_DEBUG_MODE 0)
	endif()
endif()

message("otsdaq_utilities_web WebGUI Debug Mode = ${OTS_DEBUG_MODE}")

# WebGUI
if( $ENV{OTS_DEBUG_MODE} MATCHES "2" )
	message("otsdaq_utilities_web WebGUI skipping Debug.js handling in shared srcs/")
else()
	configure_file(${CMAKE_CURRENT_SOURCE_DIR}/WebGUI/js/Debug.in.js ${CMAKE_CURRENT_SOURCE_DIR}/WebGUI/js/Debug.js @ONLY)
endif()

FILE(COPY WebGUI DESTINATION . PATTERN "*.in.js" EXCLUDE)
INSTALL(DIRECTORY WebGUI DESTINATION . FILE_PERMISSIONS USE_SOURCE_PERMISSIONS PATTERN "*.in.js" EXCLUDE)
INSTALL(FILES ${CMAKE_CURRENT_BINARY_DIR}/WebGUI/js/Debug.js DESTINATION WebGUI/js)

message("otsdaq_utilities_web WebGUI installed Debug.js at ${CMAKE_CURRENT_BINARY_DIR}/WebGUI/js/Debug.js")
message("otsdaq_utilities_web WebGUI installed Debug.js at ${CMAKE_CURRENT_SOURCE_DIR}/WebGUI/js/Debug.js")

# Documentation directory (to comment out if not needed DOXYGEN locally)
if( $ENV{OTS_DOXY} MATCHES "DOIT" )
	add_subdirectory(doc)
endif()

cet_cmake_config()
