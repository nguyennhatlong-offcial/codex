/* Các phép biến đổi dùng chung cho máy chủ và bản mẫu độc lập.
   Máy chủ luôn tự xác định người dùng từ phiên đăng nhập. */
const Permissions = (() => {
  "use strict";
  const scorebook = typeof module === "undefined" ? Competition : require("./data.js");
  const labels = {admin: "Admin", staff: "Staff", viewer: "Người xem"};
  const roles = ["admin", "staff"];
  const guest = Object.freeze({id:"guest", role:"viewer"});

  function check(valid, message = "Dữ liệu không hợp lệ.", status = 400) {
    if (!valid) throw Object.assign(new Error(message), {status});
  }
  function allow(valid) {
    check(valid, "Tài khoản không có quyền thực hiện thao tác này.", 403);
  }
  function text(input, limit) {
    check(typeof input === "string" && input.length <= limit && input.trim());
    return input.trim().replace(/\s+/g, " ");
  }
  function account(input) {
    const email = text(input.email, 254).toLowerCase();
    check(/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email), "Hãy nhập địa chỉ email hợp lệ.");
    check(roles.includes(input.role));
    return {email, role: input.role, name: text(input.name, 60)};
  }
  function readData(value) {
    try { return scorebook.readBackup(JSON.stringify(value)); }
    catch { check(false, "Dữ liệu lớp không hợp lệ."); }
  }
  function get(list, i) {
    check(Number.isInteger(i) && i >= 0 && i < list.length);
    return list[i];
  }
  function change(store, user, input) {
    const {op, team, pos, week} = input;
    const admin = user.role === "admin";
    allow(admin || (user.role === "staff" && ["deduct", "delete-record"].includes(op)));
    if (op === "import") {
      const incoming = readData(input.data);
      for (const target of incoming.weeks) {
        const previous = store.data.weeks.find(w => w.start === target.start);
        target.teams = target.teams.map((members, index) => index === 1 ? members : (previous?.teams[index] || []));
      }
      store.data = incoming;
      return;
    }
    if (op === "new-week") {
      scorebook.appendWeek(store.data);
      return;
    }
    const selected = get(store.data.weeks, week);
    if (op === "edit-week") {
      const {start,end} = input;
      check(scorebook.validDate(start) && scorebook.validDate(end),"Ngày không hợp lệ.");
      check(start<=end,"Ngày kết thúc phải từ ngày bắt đầu trở đi.");
      const previous=store.data.weeks[week-1], next=store.data.weeks[week+1];
      check(!previous || start>scorebook.weekEnd(previous),"Ngày bắt đầu phải sau ngày kết thúc tuần trước.");
      check(!next || end<next.start,"Ngày kết thúc phải trước ngày bắt đầu tuần tiếp theo.");
      Object.assign(selected,{start,end});
      return;
    }
    allow(team === 1);
    const members = get(selected.teams, team);
    if (op === "add") {
      members.push({memberId: scorebook.ensureMemberIds(store.data), name: text(input.name, 80), records: []});
      return;
    }
    const person = get(members, pos);
    switch (op) {
      case "edit":
        person.name = text(input.name, 80);
        break;
      case "remove":
        members.splice(pos, 1);
        break;
      case "deduct": {
        const {date, points} = input;
        check(Number.isInteger(points) && points >= 1 && points <= scorebook.maxPoints);
        check(typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && scorebook.shiftDay(date, 0) === date);
        const id = (scorebook.summarize(selected).records[0]?.id || 0) + 1;
        person.records.push({id, date, points, reason: text(input.reason, 160), author: user.id});
        break;
      }
      case "delete-record": {
        const index = person.records.findIndex(r => r.id === input.id);
        check(index >= 0, "Lượt này không còn tồn tại.");
        allow(admin || person.records[index].author === user.id);
        person.records.splice(index, 1);
        break;
      }
      default: check(false, "Thao tác không hợp lệ.");
    }
  }

  // Chỉ trả về các lượt đã ghi. Vị trí trong tổ giúp phân biệt hai bạn trùng tên.
  // Không chuyển mã thành viên, mã lượt, người ghi hay tài khoản cho khách.
  function aggregate(week) {
    const {teams, records, common} = scorebook.summarize(week);
    return {
      start: week.start, end: scorebook.weekEnd(week), common,
      violations: records.map(({name, team, position, date, points, reason}) =>
        ({name, team, position, date, points, reason})),
      teams: teams.map(({index, rank, points, weekly, count, clean, members, common}) => ({
        index, rank, points, weekly, count, clean, size: members.length, common
      }))
    };
  }
  function publicUser({id, name, email, role, owner}) {
    return {id, name, email, role, owner: !!owner};
  }
  function project(store, user) {
    const {revision} = store;
    const data = structuredClone(store.data);
    for (const week of data.weeks) week.teams = week.teams.map((members,index) => index===1 ? members : []);
    const result = {revision, user: publicUser(user)};
    if (user.role === "viewer") {
      result.data = {selected: data.selected, weeks: data.weeks.map(aggregate)};
    } else {
      allow(["admin","staff"].includes(user.role));
      result.data = structuredClone(data);
      for (const week of result.data.weeks) {
        for (const person of week.teams.flat()) {
          for (const record of person.records) {
            if (user.role === "staff" && record.author === user.id) record.mine = true;
            delete record.author;
          }
        }
      }
      if (user.role === "admin") result.users = store.users.filter(u=>roles.includes(u.role)).map(publicUser);
    }
    return result;
  }

  function uniqueEmail(store, email, exceptId) {
    check(!store.users.some(u=>u.id !== exceptId && u.email === email), "Email đã được sử dụng.");
  }
  function manage(store, user, input, newId, hash) {
    allow(user.role === "admin");
    const {op, id, role} = input;
    if (op === "create-user") {
      const info = account(input);
      uniqueEmail(store, info.email);
      store.users.push({...info, id: newId, hash});
      return;
    }
    const target = store.users.find(u => u.id === id);
    check(target, "Không tìm thấy tài khoản.");
    allow(!target.owner && target.id !== user.id);
    if (op === "delete-user") {
      store.users = store.users.filter(u => u !== target);
      return;
    }
    check(op === "update-user" && roles.includes(role));
    const info = account(input);
    uniqueEmail(store, info.email, id);
    Object.assign(target,info);
    if (hash) target.hash = hash;
  }
  function publicView(store) {
    return project(store, guest);
  }
  return {labels, roles, check, allow, account, readData, change, project, publicView, manage};
})();
if (typeof module !== "undefined") module.exports = Permissions;
