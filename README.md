[![otsdaq](https://github.com/art-daq/otsdaq/blob/develop/doc/logo.png?raw=true)](https://otsdaq.fnal.gov/)

# otsdaq-utilities-web

Client side web interface code for the _otsdaq_ core GUI: html, css, JavaScript, images, fonts, sounds and the bundled third-party libraries they need. This content was extracted from the `WebGUI/` directory of [otsdaq-utilities](https://github.com/art-daq/otsdaq-utilities), with its history, so that web-only changes do not require a new release of the C++ packages.

Nothing here is compiled. The build only generates `WebGUI/js/Debug.js` from `WebGUI/js/Debug.in.js` (using `OTS_DEBUG_MODE`) and installs the `WebGUI/` directory to `<prefix>/WebGUI`.

At run time the web server maps the `/WebPath` URL to the directory named by `OTSDAQ_WEB_PATH`, which must point at this repository's `WebGUI/` directory (source or installed copy).

The Tabulator library is a git submodule; clone with `--recurse-submodules` or run `git submodule update --init`.
