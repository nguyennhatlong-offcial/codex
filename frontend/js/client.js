const Client = (() => {
  "use strict";
  const offline = location.protocol === "file:" || document.documentElement.hasAttribute("data-preview-only");
  const configuredBase = window.SO_THI_DUA_CONFIG?.apiBase?.trim();
  const apiBase = new URL(configuredBase ? configuredBase.replace(/\/+$/, "") + "/" : "./", location.href);
  const endpoint = path => new URL(path, apiBase).href;
  const sessionKey = "so-thi-dua.session." + apiBase.href;
  function get(key, session = false) {
    try { return (session ? sessionStorage : localStorage).getItem(key); } catch { return null; }
  }
  function set(key, value, session = false) {
    try {
      const storage = session ? sessionStorage : localStorage;
      if (value == null) storage.removeItem(key);
      else storage.setItem(key, value);
    } catch { /* Tùy chọn giao diện vẫn dùng được trong phiên này. */ }
  }
  let token = offline ? "" : get(sessionKey, true);
  function forget() {
    token = "";
    set(sessionKey, null, true);
  }
  async function request(input) {
    if (offline) return LocalBook.request(input);
    let result, response;
    try {
      response = await fetch(endpoint("api"), {
        method:"POST", cache:"no-store", body:JSON.stringify(input),
        headers:{"Content-Type":"application/json","X-So-Client":"1","X-So-Session":token || ""},
        signal:AbortSignal.timeout(20000)
      });
      result = await response.json();
    } catch {
      throw new Error("Không kết nối được với máy chủ. Vui lòng thử lại.");
    }
    if (!response.ok) throw Object.assign(new Error(result.error),{status:response.status});
    if (result.token) {
      token = result.token;
      set(sessionKey,token,true);
    } else if (result.user?.role === "viewer") forget();
    return result;
  }
  function subscribe(changed) {
    if (offline) {
      window.addEventListener("storage", event => {
        if (event.key === "so-thi-dua.local.v2") changed();
      });
      return;
    }
    if (typeof EventSource === "undefined") return;
    const events = new EventSource(endpoint("events"));
    events.addEventListener("changed", changed);
    window.addEventListener("pagehide", () => events.close(), {once:true});
    window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
  }
  return {request, get, set, forget, offline, subscribe};
})();
