// island.html entry: lobby island v2 viewer (owner 2026-12-18: test the new models on a separate page, not the main page).
// Same rule as lab.html: on the live site only browsers holding the dev key get in.
if (!import.meta.env.DEV && !localStorage.getItem("otc.devKey")) {
  document.body.innerHTML = '<p style="font:600 18px sans-serif;color:#fff;background:#1d1612;margin:0;height:100vh;display:grid;place-items:center">Island lab: this page needs the dev key.</p>';
} else {
  import("./island.js");
}
