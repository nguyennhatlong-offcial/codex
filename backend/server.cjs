"use strict";
// Node.js >= 20. Ứng dụng chạy một tiến trình, chỉ phục vụ tệp trong public/.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const {promisify} = require("node:util");
const scrypt = promisify(crypto.scrypt);
const Competition = require("./public/js/data.js");
const permissions = require("./public/js/permissions.js");
const {check, allow} = permissions;
const database = require('./postgres-store.cjs').fromEnvironment();
if (process.env.REQUIRE_DATABASE === "1" && !database) throw new Error("Thiếu DATABASE_URL. Máy chủ chưa khởi động.");

const root = path.join(__dirname, "public");
const network = process.argv.includes("--host");
const argument = name => process.argv.find(value=>value.startsWith(name+"="))?.slice(name.length+1);
const apiOnly = process.env.API_ONLY === "1" || process.argv.includes("--api-only");
const frontendOrigins = new Set((process.env.FRONTEND_ORIGINS || argument("--frontend-origin") || "").split(",").map(s=>s.trim()).filter(Boolean));
const directory = process.env.DATA_DIR || path.join(__dirname, "private");
const filename = path.join(directory, "class.json");
const sessions = new Map();
const subscribers = new Set();
const attempts = new Map();
const ttl = 12 * 60 * 60 * 1000;
const random = () => crypto.randomBytes(32).toString("hex");
fs.mkdirSync(directory, {recursive:true, mode:0o700});
let store = fs.existsSync(filename) ? JSON.parse(fs.readFileSync(filename,"utf8")) : null;
if (store) {
  permissions.readData(store.data);
  Competition.ensureMemberIds(store.data);
  check(store.users.some(u => u.owner && u.role === "admin"));
} else {
  // Chỉ khởi tạo khi chưa có tệp lớp. Đổi mật khẩu hoặc khởi động lại không tạo lại chủ lớp.
  const {name, email, serverHash} = require("./initial-admin.cjs");
  const owner = {id:crypto.randomUUID(), name, email, role:"admin", owner:true, hash:serverHash};
  save({revision:1, users:[owner], data:Competition.sample()});
}

function save(next) {
  if (!database) {
    const tmp = filename + ".new";
    fs.writeFileSync(tmp, JSON.stringify(next), {mode:0o600, flush:true});
    fs.renameSync(tmp, filename);
  }
  store = next;
  if (!database) announce();
}
function announce() {
  for (const stream of subscribers) {
    if (!stream.write('event: changed\ndata: {}\n\n')) stream.destroy();
  }
}
async function derive(password, salt) {
  check(typeof password === "string" && password.length > 0 && password.length <= 128, "Mật khẩu không hợp lệ.");
  return scrypt(password, salt, 64, {N:32768, r:8, p:3, maxmem:64*1024*1024});
}
async function hashPassword(password) {
  check(typeof password === "string" && password.length >= 8 && password.trim(), "Mật khẩu phải có ít nhất 8 ký tự.");
  const salt = crypto.randomBytes(16).toString("hex");
  return salt + ":" + (await derive(password, salt)).toString("hex");
}
async function verify(password, hash) {
  const [salt, expected] = hash.split(":");
  const actual = await derive(password, salt);
  return crypto.timingSafeEqual(actual, Buffer.from(expected,"hex"));
}
function throttle(key, limit) {
  const now = Date.now();
  const recent = (attempts.get(key) || []).filter(t=> now-t < 60000);
  check(recent.length < limit, "Bạn thử quá nhiều lần. Vui lòng đợi một phút.", 429);
  attempts.set(key, [...recent, now]);
}
setInterval(() => {
  for (const [id, session] of sessions) if (session.expires <= Date.now()) sessions.delete(id);
  for (const [key, times] of attempts) if (Date.now() - times.at(-1) >= 60000) attempts.delete(key);
}, 60000).unref();

function identify(token) {
  const session = sessions.get(token);
  if (!session || session.expires <= Date.now()) return null;
  return store.users.find(u=>u.id === session.id && permissions.roles.includes(u.role));
}
function publicBoard() {
  return permissions.publicView(store);
}
function invalidate(id, except) {
  for (const [key, session] of sessions) if (session.id === id && key !== except) sessions.delete(key);
}
function start(user) {
  const token = random();
  sessions.set(token, {id:user.id, expires:Date.now()+ttl});
  return {token, ...permissions.project(store, user)};
}
function current(token, revision) {
  const user = identify(token);
  check(user, "Phiên đã kết thúc. Hãy đăng nhập lại.", 401);
  check(revision === store.revision, "Dữ liệu đã thay đổi. Hãy kiểm tra và thực hiện lại.", 409);
  return user;
}

async function handle(req, input) {
  const token = req.headers["x-so-session"];
  const {op, revision} = input;
  if (op === "session") {
    const user = identify(token);
    if (user) return revision === store.revision ? {unchanged:true} : permissions.project(store,user);
    // Phiên hết hạn phải trả về giao diện khách, kể cả khi điểm chưa đổi.
    if (!token && revision === store.revision) return {unchanged:true};
    return publicBoard();
  }
  if (op === "logout") {
    sessions.delete(token);
    return publicBoard();
  }
  if (op === "login") {
    const email = String(input.email ?? "").trim().toLowerCase();
    check(email.length <= 254, "Email quá dài.");
    throttle("login", 90);
    throttle("login:"+email, 10);
    const user = store.users.find(u=>u.email === email && permissions.roles.includes(u.role));
    const hash = user?.hash || (random() + ":" + random() + random());
    const ok = await verify(input.password, hash);
    const latest = store.users.find(u=>u.id === user?.id);
    check(ok && latest?.hash === hash && permissions.roles.includes(latest.role), "Email hoặc mật khẩu chưa đúng.", 401);
    return start(latest);
  }

  const user = current(token, revision);
  const next = structuredClone(store);
  let revoke;
  if (op === "password") {
    throttle("change:"+user.id, 8);
    check(await verify(input.oldPassword, user.hash), "Mật khẩu hiện tại chưa đúng.");
    next.users.find(u => u.id === user.id).hash = await hashPassword(input.password);
    revoke = user.id;
  } else if (["create-user", "update-user", "delete-user"].includes(op)) {
    allow(user.role === "admin");
    const hash = op === "create-user" || (op === "update-user" && input.password)
      ? await hashPassword(input.password) : undefined;
    permissions.manage(next, user, input, crypto.randomUUID(), hash);
    revoke = input.id;
  } else {
    permissions.change(next, user, input);
  }
  // Kiểm tra lại sau tác vụ bất đồng bộ trước khi thay thế dữ liệu trên đĩa.
  current(token,revision);
  next.revision++;
  save(next);
  if (revoke) invalidate(revoke,token);
  return permissions.project(store, user);
}

async function parse(req) {
  allow(req.headers["x-so-client"] === "1" && req.headers["content-type"] === "application/json");
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    check(bytes <= 12*1024*1024, "Tệp quá lớn (tối đa 12 MB).", 413);
    chunks.push(chunk);
  }
  let input;
  try { input = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { check(false); }
  check(typeof input?.op === "string");
  return input;
}
const mime = {".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".svg":"image/svg+xml", ".woff":"font/woff", ".txt":"text/plain"};
const server = http.createServer(async (req,res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Content-Security-Policy", "default-src 'self'; object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'self'");
  try {
    const uri = req.url.split("?")[0];
    if (uri === "/health" && ["GET", "HEAD"].includes(req.method)) {
      res.writeHead(200,{"Content-Type":"application/json"});
      res.end(req.method === "HEAD" ? undefined : JSON.stringify({ok:true}));
      return;
    }
    if (["/api", "/events"].includes(uri)) {
      const origin = req.headers.origin;
      const sameOrigin = origin === "http://" + req.headers.host || origin === "https://" + req.headers.host;
      allow(!origin || sameOrigin || frontendOrigins.has(origin));
      res.setHeader("Vary", "Origin");
      if (origin && (sameOrigin || frontendOrigins.has(origin))) res.setHeader("Access-Control-Allow-Origin", origin);
      if (req.method === "OPTIONS") {
        res.writeHead(204, {
          "Access-Control-Allow-Methods":"GET, POST, OPTIONS",
          "Access-Control-Allow-Headers":"Content-Type, X-So-Client, X-So-Session",
          "Access-Control-Max-Age":"600"
        });
        res.end();
        return;
      }
    }
    if (uri === "/events" && req.method === "GET") {
      res.writeHead(200, {"Content-Type":"text/event-stream", "Cache-Control":"no-cache, no-transform", "X-Accel-Buffering":"no"});
      res.write('retry: 2000\nevent: changed\ndata: {}\n\n');
      subscribers.add(res);
      const heartbeat = setInterval(() => res.write(': keepalive\n\n'), 20000);
      res.on("close", () => { clearInterval(heartbeat); subscribers.delete(res); });
      return;
    }
    if (uri === "/api" && req.method === "POST") {
      const input = await parse(req);
      let result;
      if (database) {
        const committed = await database.run(async before => {
          store = structuredClone(before);
          const value = await handle(req,input);
          return {value,next:store};
        });
        result = committed.value;
        if (committed.changed) announce();
      } else result = await handle(req,input);
      res.writeHead(200, {"Content-Type":"application/json"});
      res.end(JSON.stringify(result));
      return;
    }
    check(!apiOnly, "Không tìm thấy.",404);
    check(["GET","HEAD"].includes(req.method), "Không hỗ trợ phương thức này.",405);
    const file = uri === "/" ? "/index.html" : uri;
    const type = mime[path.extname(file)];
    check(type && /^\/(?:index\.html|(?:assets|js|css)\/[a-zA-Z0-9_/-]+\.[a-z]+)$/.test(file), "Không tìm thấy.",404);
    const content = fs.readFileSync(path.join(root, file));
    res.writeHead(200, {"Content-Type":type});
    res.end(content);
  } catch (error) {
    const status = error.status || (error.code === "ENOENT" ? 404 : 500);
    if (status===500) console.error(error.message);
    res.writeHead(status,{"Content-Type":"application/json"});
    res.end(JSON.stringify({error:error.status ? error.message : "Không xử lý được yêu cầu."}));
  }
});
const port = Number(process.env.PORT || argument("--port") || 3000);
const host = network ? "0.0.0.0" : "127.0.0.1";
async function startServer() {
  if (database) {
    store = await database.initialize(store);
    permissions.readData(store.data);
    check(store.users.some(u=>u.owner && u.role==='admin'));
    console.log('Đã kết nối PostgreSQL. Dữ liệu lưu trong Supabase.');
  }
  server.listen(port, host, () => console.log("Sổ Thi Đua · http://" + host + ":" + port));
}
startServer().catch(error => {
  // Không in URI hoặc nội dung lỗi có thể chứa thông tin đăng nhập.
  console.error('Không kết nối được cơ sở dữ liệu. Kiểm tra DATABASE_URL, mật khẩu, SSL và quyền tạo schema. Mã lỗi',error.code || 'DATABASE_ERROR');
  process.exit(1);
});
