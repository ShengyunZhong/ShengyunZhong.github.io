// Records one pageview (page path + referrer) in the visitor log. Nothing is shown on the page;
// the data is only visible on the worker's /admin page.
(function () {
  fetch("https://shengyun-visitor-api.shengyunzhong.workers.dev/track", {
    method: "POST",
    mode: "cors",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: location.pathname + location.search, referrer: document.referrer || "" })
  }).catch(function () {});
})();
