# Doxygen documentation of the WebGUI html/JavaScript (moved here from otsdaq-utilities).
# artdaq_doxygen.cmake is provided by artdaq; locate the module directly instead of find_package(artdaq),
#  since this repository has nothing to compile.
find_path(ARTDAQ_DOXYGEN_MODULE_DIR artdaq_doxygen.cmake PATH_SUFFIXES Modules)

if(ARTDAQ_DOXYGEN_MODULE_DIR)
	list(APPEND CMAKE_MODULE_PATH ${ARTDAQ_DOXYGEN_MODULE_DIR})
	include(artdaq_doxygen)

	create_doxygen_documentation(
	EXCLUDE
	WebGUI/js/visualizers_lib/ViewerRoot_lib
	WebGUI/fonts
	WebGUI/css/library
	WebGUI/html/widgets/libraries
	WebGUI/js/js_lib/d3.v2.min.js
	WebGUI/js/js_lib/glMatrix-0.9.5.min.js
	WebGUI/js/js_lib/jquery-ui.min.js
	WebGUI/js/js_lib/jquery.min.js
	WebGUI/js/js_lib/plotly.min.js
	WebGUI/js/js_lib/three.min.js
	WebGUI/js/js_lib/webgl-utils.js
	)
else()
	message(WARNING "otsdaq_utilities_web artdaq_doxygen.cmake not found; skipping WebGUI documentation")
endif()
