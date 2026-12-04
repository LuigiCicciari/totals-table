// Loads the local test harness only for ?mock on localhost. Kept in its own file so pages need no inline script.
if (/[?&]mock\b/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) document.write('<script src="test/mock-viz.js?' + Date.now() + '"><\/script>');
