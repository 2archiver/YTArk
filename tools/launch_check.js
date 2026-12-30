// Runs in the TV page right after the app adds YTArk's script to it.
//
// The app has a small script of its own compiled in for this moment. Upstream's
// asked for TizenTube's file at every launch and, without an answer, showed a
// message about TizenTube. YTArk's leaves the network alone: when YTArk's script
// did not arrive (Wi-Fi that wakes up after the TV, a slow DNS server) it asks
// for the same address again, and only says something after five more tries.
//
// tools/repack_apk.py drops these comments and the indentation and writes the
// rest over upstream's text, which leaves room for 686 bytes. If the page does
// not let such a script run, nothing happens, as with upstream's.
//
// repack_apk.py also ends the text with a comment that names one more site
// (ALLOWED_SITE there); the app reads that name from here.
(() => {
  const first = document.currentScript.previousElementSibling, waits = [2, 5, 10, 20, 40];
  const again = () => {
    if (!waits.length) return h5vcc.tizentube.ShowAlertDialog('YTArk', 'YTArk could not be loaded, so ad blocking and YTArk Settings are off. Check the connection, then restart the app.');
    setTimeout(() => {
      const next = document.createElement('script');
      next.onerror = again;
      try { next.src = first.src; }
      catch (_) { next.src = trustedTypes.createPolicy('ytark' + waits.length, { createScriptURL: url => url }).createScriptURL(first.src); }
      first.after(next);
    }, waits.shift() * 1000);
  };
  first.onerror = again;
})();
