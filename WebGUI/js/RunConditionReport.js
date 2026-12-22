//=====================================================================================
//	RunConditionReport.js
//
//	Run Condition Report page (RunConditionReport.html): shows the full per-subsystem
//	condition record of one run as stored in the Run Log database, as collapsible trees.
//
//	URL parameters: urn, run, runInfoPluginName, runInfoPluginUID, CookieCode
//	Data: RunDbViewer supervisor request RunConditionJson, returning
//		{"run": <run>, "records": [{"subsystem": "...", "create_time": "...", "settings": {...}}, ...]}
//
//	Tools:
//		search	- looks through everything, opens the path to each match and highlights it
//		filter	- hides shown rows that do not match (does not open anything)
//		copy	- copies what one box currently shows (open/closed branches and filter respected)
//
//	Debug lines in the browser console start with [RunConditionReport debug].
//=====================================================================================

var RunConditionReport = RunConditionReport || {};

RunConditionReport.MAX_SEARCH_HITS_PER_BOX = 500;
RunConditionReport.DEBUG_PREFIX = "[RunConditionReport debug] ";

RunConditionReport.sections = []; //one per subsystem: {subsystem, createTime, settings, treeElement, hitsElement, isRaw, rawText}
RunConditionReport.currentFilter = "";
RunConditionReport.currentSearchTerm = "";
RunConditionReport.hitElements = []; //highlighted rows of the last search, in page order
RunConditionReport.currentHitIndex = -1;
RunConditionReport.totalMatches = 0;
RunConditionReport.filterTimer = 0;

//=====================================================================================
//init ~~
//	read URL parameters, request the run's condition records, draw one box per subsystem
RunConditionReport.init = function()
{
	var urlParameters = new URLSearchParams(window.location.search);
	var urn = urlParameters.get("urn") || "";
	var runNumber = urlParameters.get("run") || "";

	document.title = "Run " + runNumber + " conditions";
	document.getElementById("top").textContent = "Run " + runNumber + " conditions";

	var requestUrl = "/urn:xdaq-application:lid=" + encodeURIComponent(urn) +
		"/Request?RequestType=RunConditionJson" +
		"&run=" + encodeURIComponent(runNumber) +
		"&runInfoPluginName=" + encodeURIComponent(urlParameters.get("runInfoPluginName") || "") +
		"&runInfoPluginUID=" + encodeURIComponent(urlParameters.get("runInfoPluginUID") || "") +
		"&CookieCode=" + encodeURIComponent(urlParameters.get("CookieCode") || "");

	RunConditionReport.showHelp(false);

	console.log(RunConditionReport.DEBUG_PREFIX + "requesting run " + runNumber + " from urn " + urn);

	fetch(requestUrl)
		.then(function(response) {
			console.log(RunConditionReport.DEBUG_PREFIX + "response status " + response.status);
			return response.text();
		})
		.then(function(responseText) {
			console.log(RunConditionReport.DEBUG_PREFIX + "response size " + responseText.length + " chars");
			var responseObject;
			try
			{
				responseObject = JSON.parse(responseText);
			}
			catch(parseError)
			{
				console.log(RunConditionReport.DEBUG_PREFIX + "response is not JSON: " + parseError +
					"\n  start of response: " + responseText.substr(0, 500));
				RunConditionReport.showError("Response is not JSON (login expired?): " +
					responseText.substr(0, 300));
				return;
			}
			if(responseObject.error)
			{
				RunConditionReport.showError(responseObject.error);
				return;
			}
			RunConditionReport.showRecords(responseObject.records || []);
		})
		.catch(function(requestError) {
			RunConditionReport.showError("Request failed: " + requestError);
		});
} //end init()

//=====================================================================================
//showHelp ~~
//	help pop-up, shown on page load unless the user checked "do not show again"
//	(remembered in this browser); the ? button always shows it
RunConditionReport.HELP_STORAGE_KEY = "RunConditionReport.hideHelpOnLoad";

RunConditionReport.showHelp = function(requestedByUser)
{
	var isHiddenOnLoad = false;
	try { isHiddenOnLoad = window.localStorage.getItem(RunConditionReport.HELP_STORAGE_KEY) == "1"; }
	catch(storageError) {} //no storage, so just show it
	if(!requestedByUser && isHiddenOnLoad) return;
	document.getElementById("helpDoNotShowAgain").checked = isHiddenOnLoad;
	document.getElementById("helpPopUp").style.display = "";
} //end showHelp()

RunConditionReport.hideHelp = function()
{
	try
	{
		window.localStorage.setItem(RunConditionReport.HELP_STORAGE_KEY,
			document.getElementById("helpDoNotShowAgain").checked ? "1" : "0");
	}
	catch(storageError) {}
	document.getElementById("helpPopUp").style.display = "none";
} //end hideHelp()

//=====================================================================================
RunConditionReport.showError = function(errorText)
{
	console.log(RunConditionReport.DEBUG_PREFIX + "error: " + errorText);
	var sectionsElement = document.getElementById("subsystemSections");
	sectionsElement.innerHTML = "";
	var errorElement = document.createElement("p");
	errorElement.className = "error";
	errorElement.textContent = "Error: " + errorText;
	sectionsElement.appendChild(errorElement);
} //end showError()

//=====================================================================================
//showRecords ~~
//	one nav link, header and box per subsystem record
RunConditionReport.showRecords = function(records)
{
	console.log(RunConditionReport.DEBUG_PREFIX + records.length + " subsystem record(s): " +
		records.map(function(record) { return record.subsystem; }).join(", "));

	var linksElement = document.getElementById("subsystemLinks");
	var sectionsElement = document.getElementById("subsystemSections");
	sectionsElement.innerHTML = "";
	if(!records.length)
	{
		sectionsElement.textContent = "No condition records found for this run.";
		return;
	}

	records.forEach(function(record, sectionIndex) {
		var section = {
			subsystem: record.subsystem,
			createTime: record.create_time,
			settings: record.settings,
			isRaw: false,
			rawText: ""
		};
		var anchorId = "subsystem-" + sectionIndex;

		var linkElement = document.createElement("a");
		linkElement.href = "#" + anchorId;
		linkElement.textContent = record.subsystem;
		linkElement.onclick = function(clickEvent) { //scroll so the header is just below the sticky bar
			clickEvent.preventDefault();
			var headerTop = document.getElementById(anchorId).getBoundingClientRect().top;
			window.scrollBy(0, headerTop - document.querySelector(".bar").offsetHeight - 4);
		};
		linksElement.appendChild(linkElement);

		var headerElement = document.createElement("h2");
		headerElement.id = anchorId;
		headerElement.appendChild(document.createTextNode(record.subsystem + " "));
		var createTimeElement = document.createElement("span");
		createTimeElement.className = "createTime";
		createTimeElement.textContent = record.create_time;
		headerElement.appendChild(createTimeElement);
		headerElement.appendChild(RunConditionReport.makeToolLink("⇧ top", function() { window.scrollTo(0, 0); }, "top"));
		headerElement.appendChild(RunConditionReport.makeToolLink("expand all", function() { RunConditionReport.setAllOpen(section, true); }));
		headerElement.appendChild(RunConditionReport.makeToolLink("collapse all", function() { RunConditionReport.collapseAll(section); }));
		headerElement.appendChild(RunConditionReport.makeToolLink("raw", function() { RunConditionReport.toggleRaw(section); }));
		section.hitsElement = document.createElement("span");
		section.hitsElement.className = "hits";
		headerElement.appendChild(section.hitsElement);
		sectionsElement.appendChild(headerElement);

		var boxElement = document.createElement("div");
		boxElement.className = "box";
		var copyButton = document.createElement("button");
		copyButton.className = "copy";
		copyButton.title = "Copy what is shown";
		copyButton.innerHTML = "<svg width='14' height='14' viewBox='0 0 24 24' fill='none' " +
			"stroke='currentColor' stroke-width='2'><rect x='9' y='9' width='13' height='13' rx='2'/>" +
			"<path d='M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'/></svg>";
		copyButton.onclick = function() { RunConditionReport.copySection(section, copyButton); };
		boxElement.appendChild(copyButton);
		section.treeElement = document.createElement("div");
		section.treeElement.className = "tree";
		section.treeElement.addEventListener("click", function(clickEvent) {
			RunConditionReport.setScrollAnchor(clickEvent.target);
			RunConditionReport.copyLeafPath(section, clickEvent.target);
		});
		section.treeElement.addEventListener("mouseover", function(mouseEvent) {
			RunConditionReport.setLeafTitle(section, mouseEvent.target);
		});
		boxElement.appendChild(section.treeElement);
		sectionsElement.appendChild(boxElement);

		RunConditionReport.sections.push(section);
		RunConditionReport.renderTree(section);
		RunConditionReport.debugSection(section);
	});
} //end showRecords()

//=====================================================================================
RunConditionReport.makeToolLink = function(label, clickHandler, className)
{
	var linkElement = document.createElement("a");
	linkElement.className = className || "tool";
	linkElement.textContent = label;
	linkElement.onclick = clickHandler;
	return linkElement;
} //end makeToolLink()

//=====================================================================================
//debugSection ~~
//	console: top-level keys, run_conditions contents and every firmware value found
RunConditionReport.debugSection = function(section)
{
	var settings = section.settings;
	if(settings === null || typeof settings !== "object")
	{
		console.log(RunConditionReport.DEBUG_PREFIX + section.subsystem + ": settings is not an object: " +
			String(settings).substr(0, 300));
		return;
	}
	console.log(RunConditionReport.DEBUG_PREFIX + section.subsystem + ": json size " +
		JSON.stringify(settings).length + ", top-level keys: " + Object.keys(settings).join(", "));

	var runConditions = settings.run_conditions;
	console.log(RunConditionReport.DEBUG_PREFIX + section.subsystem + ": run_conditions " +
		(runConditions === undefined ? "MISSING" :
			"present, type " + typeof runConditions +
			(runConditions && typeof runConditions === "object" ?
				", keys: " + Object.keys(runConditions).join(", ") :
				", value: " + String(runConditions).substr(0, 300))));

	var firmwareValues = [];
	RunConditionReport.collectFirmwareValues(settings, section.subsystem, firmwareValues);
	console.log(RunConditionReport.DEBUG_PREFIX + section.subsystem + ": " + firmwareValues.length +
		" firmware value(s)" + (firmwareValues.length ? "\n  " + firmwareValues.join("\n  ") : ""));
} //end debugSection()

//=====================================================================================
RunConditionReport.collectFirmwareValues = function(value, path, firmwareValues)
{
	if(value === null || typeof value !== "object") return;
	Object.keys(value).forEach(function(key) {
		var childPath = path + "." + key;
		var childValue = value[key];
		if(/firmware|vivado|driver_version|dtc_id|link_enables/.test(key) &&
				(childValue === null || typeof childValue !== "object"))
			firmwareValues.push(childPath + " = " + childValue);
		RunConditionReport.collectFirmwareValues(childValue, childPath, firmwareValues);
	});
} //end collectFirmwareValues()

//=====================================================================================
//	collapsible JSON tree; children are built when a branch is first opened so the
//	~1 MB trigger record does not create 100k elements up front
RunConditionReport.escapeHtml = function(text)
{
	return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;");
} //end escapeHtml()

RunConditionReport.formatLeaf = function(value)
{
	if(value === null) return "<span class='null'>null</span>";
	switch(typeof value)
	{
		case "number": return "<span class='number'>" + value + "</span>";
		case "boolean": return "<span class='boolean'>" + value + "</span>";
		default: return "<span class='string'>" + RunConditionReport.escapeHtml(JSON.stringify(value)) + "</span>";
	}
} //end formatLeaf()

RunConditionReport.buildNode = function(key, value, depth)
{
	var isObject = value !== null && typeof value === "object";
	var keyHtml = key === null ? "" : "<span class='key'>" + RunConditionReport.escapeHtml(key) + "</span>: ";
	if(!isObject)
	{
		var leafElement = document.createElement("div");
		leafElement.className = "leaf";
		leafElement.nodeKey = key;
		leafElement.leafValue = value;
		leafElement.innerHTML = keyHtml + RunConditionReport.formatLeaf(value);
		return leafElement;
	}

	var isArray = Array.isArray(value);
	var childCount = isArray ? value.length : Object.keys(value).length;
	var branchElement = document.createElement("details");
	var summaryElement = document.createElement("summary");
	summaryElement.innerHTML = keyHtml + (isArray ? "[" : "{") + "<span class='count'>" + childCount +
		(isArray ? " items" : " keys") + "</span>" + (isArray ? "]" : "}");
	branchElement.appendChild(summaryElement);
	branchElement.appendChild(document.createElement("div"));
	branchElement.isBuilt = false;
	branchElement.branchValue = value;
	branchElement.isArray = isArray;
	branchElement.depth = depth;
	branchElement.nodeKey = key;
	summaryElement.addEventListener("click", function() { branchElement.wasClickedByUser = true; });
	branchElement.addEventListener("toggle", function() {
		var wasClickedByUser = branchElement.wasClickedByUser;
		branchElement.wasClickedByUser = false;
		if(!branchElement.open) return;
		RunConditionReport.fillNode(branchElement);
		if(RunConditionReport.currentFilter && wasClickedByUser)
		{
			var hasMatchInside = RunConditionReport.filterElement(branchElement, RunConditionReport.currentFilter, true /*skipSelfMatch*/);
			branchElement.style.display = ""; //opened by the user, so keep it shown
			if(!hasMatchInside) //nothing inside matches, so show what the user asked to see
			{
				var childElements = branchElement.lastChild.children;
				for(var i = 0; i < childElements.length; ++i)
					RunConditionReport.clearFilter(childElements[i]);
			}
		}
	});
	if(depth < 1)
	{
		branchElement.open = true;
		RunConditionReport.fillNode(branchElement);
	}
	return branchElement;
} //end buildNode()

RunConditionReport.fillNode = function(branchElement)
{
	if(branchElement.isBuilt) return;
	branchElement.isBuilt = true;
	var value = branchElement.branchValue;
	var fragment = document.createDocumentFragment();
	if(branchElement.isArray)
	{
		for(var i = 0; i < value.length; ++i)
			fragment.appendChild(RunConditionReport.buildNode(i, value[i], branchElement.depth + 1));
	}
	else
		Object.keys(value).sort().forEach(function(key) {
			fragment.appendChild(RunConditionReport.buildNode(key, value[key], branchElement.depth + 1));
		});
	branchElement.lastChild.appendChild(fragment);
} //end fillNode()

RunConditionReport.renderTree = function(section)
{
	section.isRaw = false;
	section.treeElement.innerHTML = "";
	section.treeElement.appendChild(RunConditionReport.buildNode(null, section.settings, 0));
} //end renderTree()

RunConditionReport.setAllOpen = function(section, open)
{
	if(section.isRaw) return;
	var pendingElements = [section.treeElement];
	while(pendingElements.length)
	{
		var parentElement = pendingElements.pop();
		var branchElements = parentElement.querySelectorAll(":scope > details, :scope > div > details");
		for(var i = 0; i < branchElements.length; ++i)
		{
			if(open) RunConditionReport.fillNode(branchElements[i]);
			branchElements[i].open = open;
			pendingElements.push(branchElements[i].lastChild);
		}
	}
} //end setAllOpen()

RunConditionReport.collapseAll = function(section)
{
	RunConditionReport.setAllOpen(section, false);
	var rootElement = section.treeElement.querySelector(":scope > details");
	if(rootElement) rootElement.open = true;
} //end collapseAll()

RunConditionReport.toggleRaw = function(section)
{
	if(section.isRaw)
	{
		RunConditionReport.renderTree(section);
		if(RunConditionReport.currentFilter) RunConditionReport.applyFilter();
		return;
	}
	section.isRaw = true;
	section.rawText = JSON.stringify(section.settings, null, 2);
	RunConditionReport.renderRaw(section);
} //end toggleRaw()

RunConditionReport.renderRaw = function(section)
{
	var rawText = section.rawText;
	if(RunConditionReport.currentFilter)
		rawText = rawText.split("\n").filter(function(line) {
			return line.toLowerCase().indexOf(RunConditionReport.currentFilter) >= 0;
		}).join("\n");
	section.treeElement.innerHTML = "<pre class='raw'>" + RunConditionReport.escapeHtml(rawText) + "</pre>";
} //end renderRaw()

//=====================================================================================
//	filter: hide shown rows that do not match (does not open anything)
RunConditionReport.scheduleFilter = function()
{
	clearTimeout(RunConditionReport.filterTimer);
	RunConditionReport.filterTimer = setTimeout(function() {
		if(document.getElementById("filterBox").value.trim() == "") //emptied by typing: keep the anchor in place
			RunConditionReport.keepScrollAnchor(RunConditionReport.applyFilter);
		else
			RunConditionReport.applyFilter();
	}, 200);
} //end scheduleFilter()

//=====================================================================================
//setScrollAnchor ~~
//	a click on a value line or a branch line makes it the scroll anchor: when the search
//	or filter is cleared, the page scrolls so the anchor stays where it was on screen
RunConditionReport.setScrollAnchor = function(clickedElement)
{
	if(!clickedElement.closest) return;
	var anchorElement = clickedElement.closest(".leaf, summary");
	if(!anchorElement) return;
	if(RunConditionReport.scrollAnchorElement)
		RunConditionReport.scrollAnchorElement.classList.remove("scrollAnchor");
	RunConditionReport.scrollAnchorElement = anchorElement;
	anchorElement.classList.add("scrollAnchor");
} //end setScrollAnchor()

//keepScrollAnchor ~~
//	run changeFunction (clearing the search or filter), then scroll so the anchor is at the
//	same place on screen as before; if it was hidden before, center it
RunConditionReport.keepScrollAnchor = function(changeFunction)
{
	var anchorElement = RunConditionReport.scrollAnchorElement;
	var anchorTopBefore = (anchorElement && anchorElement.isConnected && anchorElement.offsetParent !== null) ?
		anchorElement.getBoundingClientRect().top : null;
	changeFunction();
	if(!anchorElement || !anchorElement.isConnected || anchorElement.offsetParent === null) return;
	if(anchorTopBefore === null)
		anchorElement.scrollIntoView({block: "center"});
	else
		window.scrollBy(0, anchorElement.getBoundingClientRect().top - anchorTopBefore);
} //end keepScrollAnchor()

//	a row stays only if it matches or something shown under it matches; a branch whose
//	own name matches stays as one line, without the non-matching rows under it.
//	While a search is active the filter applies to the search matches only: a row must be
//	a search match and also contain the filter text.
RunConditionReport.filterElement = function(element, term, skipSelfMatch)
{
	var isSearchActive = RunConditionReport.currentSearchTerm != "" &&
		RunConditionReport.currentSearchTerm !== undefined;
	var isVisible;
	if(element.tagName === "DETAILS")
	{
		var selfMatch = !skipSelfMatch && element.firstChild.textContent.toLowerCase().indexOf(term) >= 0 &&
			(!isSearchActive || element.firstChild.classList.contains("hit"));
		var childMatch = false;
		if(element.open && element.isBuilt)
		{
			var childElements = element.lastChild.children;
			for(var i = 0; i < childElements.length; ++i)
				if(RunConditionReport.filterElement(childElements[i], term))
					childMatch = true;
		}
		isVisible = selfMatch || childMatch;
	}
	else
		isVisible = element.textContent.toLowerCase().indexOf(term) >= 0 &&
			(!isSearchActive || element.classList.contains("hit"));
	element.style.display = isVisible ? "" : "none";
	return isVisible;
} //end filterElement()

RunConditionReport.clearFilter = function(element)
{
	element.style.display = "";
	if(element.tagName === "DETAILS" && element.isBuilt)
	{
		var childElements = element.lastChild.children;
		for(var i = 0; i < childElements.length; ++i)
			RunConditionReport.clearFilter(childElements[i]);
	}
} //end clearFilter()

RunConditionReport.applyFilter = function()
{
	RunConditionReport.currentFilter = document.getElementById("filterBox").value.trim().toLowerCase();
	console.log(RunConditionReport.DEBUG_PREFIX + "filter \"" + RunConditionReport.currentFilter + "\"");
	RunConditionReport.sections.forEach(function(section) {
		if(section.isRaw)
		{
			RunConditionReport.renderRaw(section);
			return;
		}
		var rootElement = section.treeElement.firstChild;
		if(!rootElement) return;
		if(RunConditionReport.currentFilter == "")
		{
			RunConditionReport.clearFilter(rootElement);
			return;
		}
		RunConditionReport.filterElement(rootElement, RunConditionReport.currentFilter);
		rootElement.style.display = ""; //keep the top line of every box
		console.log(RunConditionReport.DEBUG_PREFIX + "filter in " + section.subsystem + ": " +
			section.treeElement.querySelectorAll(".leaf:not([style*='display: none'])").length + " value row(s) left");
	});
} //end applyFilter()

//=====================================================================================
//	search: look through everything, open the path to each match and highlight it
RunConditionReport.collectMatches = function(value, path, term, result)
{
	if(value === null || typeof value !== "object")
	{
		if(String(value).toLowerCase().indexOf(term) >= 0)
			RunConditionReport.addMatch(result, path);
		return;
	}
	var isArray = Array.isArray(value);
	var keys = isArray ? value.map(function(unusedValue, index) { return index; }) : Object.keys(value);
	keys.forEach(function(key) {
		var childPath = path.concat([key]);
		if(!isArray && String(key).toLowerCase().indexOf(term) >= 0)
			RunConditionReport.addMatch(result, childPath);
		RunConditionReport.collectMatches(value[key], childPath, term, result);
	});
} //end collectMatches()

RunConditionReport.addMatch = function(result, path)
{
	++result.total;
	var pathString = JSON.stringify(path);
	if(result.paths.length < RunConditionReport.MAX_SEARCH_HITS_PER_BOX && !result.seenPaths[pathString])
	{
		result.seenPaths[pathString] = true;
		result.paths.push(path);
	}
} //end addMatch()

RunConditionReport.revealPath = function(section, path)
{
	var element = section.treeElement.firstChild;
	for(var i = 0; i < path.length; ++i)
	{
		if(!element || element.tagName !== "DETAILS") return null;
		RunConditionReport.fillNode(element);
		element.open = true;
		var childElements = element.lastChild.children;
		var nextElement = null;
		for(var j = 0; j < childElements.length; ++j)
			if(childElements[j].nodeKey === path[i])
			{
				nextElement = childElements[j];
				break;
			}
		element = nextElement;
	}
	return element;
} //end revealPath()

//searchKeyDown ~~
//	Enter searches; Enter again on the same term goes to the next match, Shift+Enter to the previous
RunConditionReport.searchKeyDown = function(keyEvent)
{
	if(keyEvent.key !== "Enter") return;
	var term = document.getElementById("searchBox").value.trim().toLowerCase();
	if(term != "" && term == RunConditionReport.currentSearchTerm && RunConditionReport.hitElements.length)
		RunConditionReport.goToHit(keyEvent.shiftKey ? -1 : 1);
	else
		RunConditionReport.runSearch();
} //end searchKeyDown()

//goToHit ~~
//	step +1 for the next match, -1 for the previous one; wraps around and skips
//	matches hidden by the filter
RunConditionReport.goToHit = function(step)
{
	var hitElements = RunConditionReport.hitElements;
	var statusElement = document.getElementById("searchStatus");
	if(!hitElements.length) return;

	var previousHitElement = hitElements[RunConditionReport.currentHitIndex];
	if(previousHitElement) previousHitElement.classList.remove("currentHit");

	var hitIndex = RunConditionReport.currentHitIndex;
	for(var i = 0; i < hitElements.length; ++i)
	{
		hitIndex = (hitIndex + step + hitElements.length) % hitElements.length;
		if(hitElements[hitIndex].offsetParent !== null) break; //shown
	}
	RunConditionReport.currentHitIndex = hitIndex;
	hitElements[hitIndex].classList.add("currentHit");
	hitElements[hitIndex].scrollIntoView({block: "center"});
	statusElement.textContent = (hitIndex + 1) + " of " + hitElements.length +
		(RunConditionReport.totalMatches > hitElements.length ?
			" (" + RunConditionReport.totalMatches + " occurrences)" : "");
} //end goToHit()

RunConditionReport.runSearch = function()
{
	var term = document.getElementById("searchBox").value.trim().toLowerCase();
	document.querySelectorAll(".tree .hit").forEach(function(element) { element.classList.remove("hit", "currentHit"); });
	RunConditionReport.sections.forEach(function(section) { section.hitsElement.textContent = ""; });
	RunConditionReport.currentSearchTerm = term;
	RunConditionReport.hitElements = [];
	RunConditionReport.currentHitIndex = -1;
	RunConditionReport.totalMatches = 0;
	var statusElement = document.getElementById("searchStatus");
	if(term == "")
	{
		statusElement.textContent = "";
		if(RunConditionReport.currentFilter) RunConditionReport.applyFilter(); //filter all shown rows again
		return;
	}

	var totalMatches = 0;
	RunConditionReport.sections.forEach(function(section) {
		if(section.isRaw) RunConditionReport.renderTree(section);
		RunConditionReport.collapseAll(section);
		var result = {total: 0, paths: [], seenPaths: {}};
		RunConditionReport.collectMatches(section.settings, [], term, result);
		console.log(RunConditionReport.DEBUG_PREFIX + "search \"" + term + "\" in " + section.subsystem + ": " +
			result.total + " match(es), opening " + result.paths.length,
			result.paths.slice(0, 20).map(function(path) { return path.join("."); }));
		totalMatches += result.total;
		result.paths.forEach(function(path) {
			var element = RunConditionReport.revealPath(section, path);
			if(!element)
			{
				console.log(RunConditionReport.DEBUG_PREFIX + "search could not open path " +
					section.subsystem + "." + path.join("."));
				return;
			}
			var hitElement = element.tagName === "DETAILS" ? element.firstChild : element;
			hitElement.classList.add("hit");
			RunConditionReport.hitElements.push(hitElement);
		});
		if(result.total)
			section.hitsElement.textContent = result.total + " match" + (result.total == 1 ? "" : "es") +
				(result.total > result.paths.length ? " (first " + result.paths.length + " opened)" : "");
	});
	RunConditionReport.totalMatches = totalMatches;
	statusElement.textContent = "0 of 0";
	if(RunConditionReport.currentFilter) RunConditionReport.applyFilter();
	RunConditionReport.goToHit(1); //go to the first match
} //end runSearch()

//clearSearch ~~
//	(x) in the search box: empties the search only
RunConditionReport.clearSearch = function()
{
	document.getElementById("searchBox").value = "";
	RunConditionReport.keepScrollAnchor(RunConditionReport.runSearch);
} //end clearSearch()

//clearFilterBox ~~
//	(x) in the filter box: empties the filter only
RunConditionReport.clearFilterBox = function()
{
	document.getElementById("filterBox").value = "";
	RunConditionReport.keepScrollAnchor(RunConditionReport.applyFilter);
} //end clearFilterBox()

RunConditionReport.clearSearchAndFilter = function()
{
	document.getElementById("searchBox").value = "";
	document.getElementById("filterBox").value = "";
	RunConditionReport.keepScrollAnchor(function() {
		RunConditionReport.runSearch();
		RunConditionReport.applyFilter();
	});
} //end clearSearchAndFilter()

//=====================================================================================
//	copy what is shown in one box (respects open/closed branches and the filter)
RunConditionReport.collectShownLines = function(element, indent, lines)
{
	if(element.style.display === "none") return;
	if(element.tagName === "DETAILS")
	{
		lines.push(indent + element.firstChild.textContent);
		if(element.open && element.isBuilt)
		{
			var childElements = element.lastChild.children;
			for(var i = 0; i < childElements.length; ++i)
				RunConditionReport.collectShownLines(childElements[i], indent + "  ", lines);
		}
	}
	else
		lines.push(indent + element.textContent);
} //end collectShownLines()

RunConditionReport.copySection = function(section, copyButton)
{
	var lines = [];
	if(section.isRaw || !section.treeElement.firstChild)
		lines.push(section.treeElement.textContent);
	else
		RunConditionReport.collectShownLines(section.treeElement.firstChild, "", lines);
	var copiedText = lines.join("\n");
	console.log(RunConditionReport.DEBUG_PREFIX + "copy " + section.subsystem + ": " + lines.length +
		" line(s), " + copiedText.length + " char(s), secure context " + window.isSecureContext);

	RunConditionReport.copyText(copiedText, function() {
		copyButton.classList.add("done");
		setTimeout(function() { copyButton.classList.remove("done"); }, 1000);
	});
} //end copySection()

//=====================================================================================
//getLeafPathText ~~
//	"subsystem/parent/parent/leaf = value" of one value row
RunConditionReport.getLeafPathText = function(section, leafElement)
{
	var pathParts = [];
	for(var element = leafElement; element && element !== section.treeElement; element = element.parentNode)
		if(element.nodeKey !== undefined && element.nodeKey !== null)
			pathParts.unshift(element.nodeKey);
	pathParts.unshift(section.subsystem);
	return pathParts.join("/") + " = " + leafElement.leafValue;
} //end getLeafPathText()

//=====================================================================================
//setLeafTitle ~~
//	mouse over a value row: its tooltip shows the full path and value that a click copies
RunConditionReport.setLeafTitle = function(section, hoveredElement)
{
	var leafElement = hoveredElement.closest ? hoveredElement.closest(".leaf") : null;
	if(!leafElement || section.isRaw || leafElement.title) return;
	leafElement.title = "Click to copy the full path: " + RunConditionReport.getLeafPathText(section, leafElement);
} //end setLeafTitle()

//=====================================================================================
//copyLeafPath ~~
//	click on a value row: copy "subsystem/parent/parent/leaf = value" for sharing
RunConditionReport.copyLeafPath = function(section, clickedElement)
{
	var leafElement = clickedElement.closest ? clickedElement.closest(".leaf") : null;
	if(!leafElement || section.isRaw) return;
	if(String(window.getSelection()) != "") return; //the user is selecting text, not clicking

	var copiedText = RunConditionReport.getLeafPathText(section, leafElement);
	console.log(RunConditionReport.DEBUG_PREFIX + "copy leaf: " + copiedText.substr(0, 300));
	RunConditionReport.copyText(copiedText, function() {
		leafElement.setAttribute("data-copied-message", "  copied full path: " + copiedText);
		leafElement.classList.add("copied");
		setTimeout(function() { leafElement.classList.remove("copied"); }, 1500);
	});
} //end copyLeafPath()

//=====================================================================================
//copyText ~~
//	put text on the clipboard, then call doneHandler
RunConditionReport.copyText = function(copiedText, doneHandler)
{
	if(navigator.clipboard && window.isSecureContext)
		navigator.clipboard.writeText(copiedText).then(doneHandler, function() {
			RunConditionReport.copyWithTextArea(copiedText);
			doneHandler();
		});
	else
	{
		RunConditionReport.copyWithTextArea(copiedText);
		doneHandler();
	}
} //end copyText()

RunConditionReport.copyWithTextArea = function(copiedText)
{
	var textArea = document.createElement("textarea");
	textArea.value = copiedText;
	textArea.style.position = "fixed";
	textArea.style.opacity = "0";
	document.body.appendChild(textArea);
	textArea.select();
	document.execCommand("copy");
	document.body.removeChild(textArea);
} //end copyWithTextArea()
