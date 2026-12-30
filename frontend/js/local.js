// Chỉ dành cho bản HTML trên máy cá nhân. Bản nhiều người dùng xử lý quyền trên máy chủ.
const LocalBook = (() => {
  "use strict";
  const key = "so-thi-dua.local.v2";
  // build-html.cjs chỉ chèn cấu hình vào tệp HTML độc lập.
  const initialAdmin = null;
  const example = {revision:0, data:Competition.sample()};
  const {check,allow,roles} = Permissions;
  let session;

  function load() {
    const raw = Client.get(key);
    if (!raw) return null;
    const store = JSON.parse(raw);
    check(store.users.some(u=>u.owner && u.role==="admin"));
    Competition.ensureMemberIds(store.data);
    return store;
  }
  function save(store) {
    try { localStorage.setItem(key,JSON.stringify(store)); }
    catch { throw new Error("Không lưu được dữ liệu. Hãy cho phép trình duyệt lưu dữ liệu trên thiết bị."); }
  }
  async function derive(value, salt = crypto.randomUUID()) {
    check(typeof value==="string" && value.length>=8 && value.length<=128 && value.trim(),"Mật khẩu cần ít nhất 8 ký tự.");
    const enc = new TextEncoder();
    const material = await crypto.subtle.importKey("raw",enc.encode(value),"PBKDF2",false,["deriveBits"]);
    const parameters = {name:"PBKDF2", salt:enc.encode(salt),iterations:600000,hash:"SHA-256"};
    const bits = await crypto.subtle.deriveBits(parameters,material,256);
    return salt + ":" + btoa(String.fromCharCode(...new Uint8Array(bits)));
  }
  function signIn(store, user) {
    session = {id:user.id, hash:user.hash, role:user.role, expires:Date.now()+43200000};
    return Permissions.project(store,user);
  }
  function requestGuest(store) {
    session = null;
    return Permissions.publicView(store || example);
  }
  function sameRevision(store) {
    check(load()?.revision===store?.revision, "Dữ liệu vừa thay đổi. Vui lòng thử lại.",409);
  }
  async function request(input) {
    const store = load();
    const {op, password, revision} = input;
    const user = session && session.expires>Date.now() && store?.users.find(u =>
      u.id === session.id && u.hash === session.hash && u.role === session.role);
    if (op==="logout") return requestGuest(store);
    if (op==="session") {
      if (user) return revision===store.revision ? {unchanged:true} : Permissions.project(store,user);
      if (!session && revision===(store || example).revision) return {unchanged:true};
      return requestGuest(store);
    }
    check(window.crypto?.subtle, "Hãy mở tệp trong một trình duyệt hiện đại có hỗ trợ Web Crypto.");
    if (op==="login") {
      check(store || initialAdmin, "Hãy mở tệp HTML độc lập hoặc chạy máy chủ Sổ Thi Đua.");
      const email = input.email.trim().toLowerCase();
      const target = store ? store.users.find(u=>roles.includes(u.role) && u.email===email)
        : {...initialAdmin, id:crypto.randomUUID(), owner:true, role:"admin"};
      check(target?.email===email && await derive(password,target.hash.split(":")[0])===target.hash,"Email hoặc mật khẩu chưa đúng.",401);
      sameRevision(store);
      if (store) return signIn(store,target);
      const next = {revision:1,users:[target],data:example.data};
      save(next);
      return signIn(next,target);
    }
    check(user,"Phiên đã kết thúc. Hãy đăng nhập lại.",401);
    check(store.revision===revision,"Dữ liệu đã thay đổi. Vui lòng thử lại.",409);
    if (op==="password") {
      check(await derive(input.oldPassword,user.hash.split(":")[0])===user.hash,"Mật khẩu hiện tại chưa đúng.");
      user.hash=await derive(password);
    } else if (["create-user","update-user","delete-user"].includes(op)) {
      allow(user.role==="admin");
      const hash = op==="create-user" || (op==="update-user" && password) ? await derive(password) : undefined;
      Permissions.manage(store,user,input,crypto.randomUUID(),hash);
    } else Permissions.change(store,user,input);
    sameRevision(store);
    store.revision++;
    save(store);
    return signIn(store,user);
  }
  return {request};
})();
