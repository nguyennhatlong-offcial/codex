const Roles = (() => {
  "use strict";
  const {escape: safe, title, avatar, empty, badge} = Views;
  const {labels, roles} = Permissions;
  const descriptions = {
    admin: "Quản lý lớp, tài khoản và dữ liệu",
    staff: "Chấm điểm và sao chép báo cáo",
    viewer: "Xem thứ hạng và lỗi của từng thành viên"
  };
  function nameField(value = "") {
    return `<label for="fullname">Tên hiển thị</label><input id="fullname" name="name" autocomplete="name" required maxlength="60" placeholder="Nguyễn Minh Anh" value="${safe(value)}">`;
  }
  function emailField(value = "") {
    return `<label for="email">Email</label>
      <input id="email" type="email" name="email" required autocomplete="username" maxlength="254"
        spellcheck="false" autocapitalize="none" inputmode="email" placeholder="ten@truong.edu.vn" value="${safe(value)}">`;
  }
  function passwordField(label, name, current = false, optional = false) {
    return `<label for="${name}">${label}</label>
      <div class="secret"><input id="${name}" type="password" name="${name}" autocomplete="${current ? "current" : "new"}-password"
        ${optional ? "" : "required"} minlength="8" maxlength="128" placeholder="${current ? "Nhập mật khẩu" : optional ? "Để trống nếu giữ mật khẩu cũ" : "Ít nhất 8 ký tự"}">
        <button type="button" data-action="show-pass" class="icon-btn" aria-label="Hiện mật khẩu" aria-pressed="false">${icon("viewer",18)}</button>
      </div>`;
  }

  function entry(offline) {
    return Dialogs.shell("Đăng nhập",`<div class="input-list sign-in">
      <p class="auth-note">${icon("key",22)}Dành cho Admin và Staff. Hệ thống tự nhận diện vai trò của bạn.</p>
      ${emailField()}
      ${passwordField("Mật khẩu","password",true)}
      ${offline ? "<small>Bản HTML chỉ lưu tài khoản và dữ liệu trong trình duyệt này.</small>" : ""}
      <div role="alert" class="form-error"></div>
    </div>`, Dialogs.footer("Đăng nhập"));
  }
  const roleLabel = role => `<span class="role-label ${role}">${icon(role,16)}${labels[role]}</span>`;
  function account(user) {
    return Dialogs.shell("Tài khoản",`<div class="member-info">${avatar(user.name)}<div><b>${safe(user.name)}</b><small>${safe(user.email)} · ${labels[user.role]}</small></div></div>
      <p>${descriptions[user.role] + "."}</p>` +
      Dialogs.choice("password","key","Đổi mật khẩu") +
      Dialogs.choice("logout","exit","Đăng xuất"));
  }

  function password() {
    return Dialogs.shell("Đổi mật khẩu", `<div class="input-list">
      ${passwordField("Mật khẩu hiện tại","oldPassword",true)}
      ${passwordField("Mật khẩu mới","password")}
      ${passwordField("Nhập lại mật khẩu mới","repeat")}
      </div>`, Dialogs.footer("Đổi mật khẩu"));
  }
  function accounts(users, user) {
    return `<div class="heading"><h1>Phân quyền</h1><button class="btn primary" data-action="create-user">${icon("plus",18)}Thêm tài khoản</button></div>
      <div class="role-cards">${roles.map(role=>`<div class="panel role-card ${role}">
        <div><span class="role-glyph">${icon(role,22)}</span><h2>${labels[role]}</h2><strong>${users.filter(u => u.role===role).length}</strong></div>
        <p>${descriptions[role]}</p>
      </div>`).join("")}</div>
      <p class="guest-notice">${icon("viewer",18)}Người xem có thể xem kết quả và lỗi của từng thành viên mà không cần đăng nhập.</p>
      <section class="panel accounts">
        <div class="panel-head">${title("users","Tài khoản lớp")}<span class="muted">${users.length} tài khoản</span></div>
        <ul>${users.map(u => `<li>
          <div class="person">${avatar(u.name)}<div>${safe(u.name)}${u.id===user.id ? " (Bạn)" : ""}<small>${safe(u.email)}</small></div></div>
          ${roleLabel(u.role)}
          ${u.owner || user.id===u.id ? `<span class="locked">${icon("key",16)} <span>${u.owner ? "Chủ lớp" : "Bạn"}</span></span>` : `<button class="btn" aria-label="Chỉnh sửa ${safe(u.email)}" data-action="update-user" data-user="${u.id}">${icon("pencil",16)}<span>Chỉnh sửa</span></button>`}
        </li>`).join("")}</ul>
      </section>`;
  }
  function editUser(user) {
    const role = user?.role || "staff";
    return Dialogs.shell(user ? "Chỉnh sửa tài khoản" : "Thêm tài khoản", `<div class="input-list">
      ${nameField(user?.name)}${emailField(user?.email)}
      <label for="role">Vai trò</label>
      <select id="role" name="role">${roles.map(r => `<option value="${r}" ${r===role ? "selected" : ""}>${labels[r]}</option>`).join("")}</select>
      <small id="permission-note">${descriptions[role]}</small>
      ${passwordField(user ? "Đặt lại mật khẩu" : "Mật khẩu ban đầu", "password", false, !!user)}
      </div>`, (user ? `<button type="button" data-action="delete-user" class="icon-btn loss" title="Xóa tài khoản" aria-label="Xóa tài khoản" data-user="${user.id}">${icon("trash",19)}</button>` : "") + Dialogs.footer(user ? "Lưu" : "Tạo tài khoản"));
  }
  const normalize = s => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replaceAll("đ","d");
  function scorerRows(summary, active, keyword) {
    const list = summary.teams.filter(t => active === -1 || active === t.index)
      .flatMap(team=>team.members.filter(m=>normalize(m.name).includes(normalize(keyword.trim())))
        .map(member => ({...member,team:team.index})));
    if (!list.length) return empty("Không tìm thấy thành viên.");
    return list.map(({name, total, position, team})=>`<li>
      <button class="person" data-action="history" data-team="${team}" data-pos="${position}">${avatar(name)}<span>${safe(name)}<small>Tổ ${team+1}</small></span></button>
      <span class="scorer-score">${Competition.weeklyScore(total)}<small>/100</small></span>${badge(total)}
      <button class="btn" data-action="history" data-team="${team}" data-pos="${position}" aria-label="Lịch sử của ${safe(name)}">${icon("history",17)}<span>Lịch sử</span></button>
      <button class="btn primary" data-action="deduct" data-team="${team}" data-pos="${position}">${icon("plus",17)}Trừ</button>
    </li>`).join("");
  }
  function scorer(summary, active, keyword) {
    return `<div class="heading"><h1>Chấm điểm nhanh</h1><div class="meta">${icon("history",18)}${summary.records.filter(r=>r.mine).length} lượt bạn ghi</div></div>
      <section class="panel scoring">
        <div class="score-toolbar">
          <label class="search">${icon("search",18)}<input id="search" aria-label="Tìm thành viên" type="search" placeholder="Tìm tên thành viên" value="${safe(keyword)}"></label>
          <span class="team-label team-1">Tổ 2</span>
        </div>
        <ul id="score-list">${scorerRows(summary, active, keyword)}</ul>
      </section>`;
  }
  function violationRows(week, team, query) {
    const key = normalize(query.trim());
    const records = week.violations.filter(r => (team===-1 || r.team===team) &&
      normalize(r.name + " " + r.reason).includes(key));
    if (!records.length) return empty(key ? "Không tìm thấy lượt nào phù hợp." : "Chưa có vi phạm trong tuần này.");
    return Views.recordTable(records);
  }
  function violations(week, selected, filter, query) {
    const all = selected===-1;
    const team = all ? filter : selected;
    return `<section class="panel recent violations">
      <div class="panel-head">
        ${title("history","Lỗi thành viên")}
        <div class="member-filters">
          <label class="search">${icon("search",18)}<input id="violation-search" type="search" aria-label="Tìm theo tên hoặc lý do" placeholder="Tìm tên hoặc lý do" value="${safe(query)}"></label>
          ${all ? `<select id="violation-team" aria-label="Lọc lỗi theo tổ">
            ${[-1,0,1,2,3].map(i=>`<option value="${i}" ${i===filter?"selected":""}>${i<0 ? "Tất cả tổ" : "Tổ "+(i+1)}</option>`).join("")}
          </select>` : ""}
        </div>
      </div>
      <div id="violation-rows">${violationRows(week,team,query)}</div>
    </section>`;
  }
  function viewer(week, metric, selected, filter, query) {
    const ranked = [...week.teams].sort((a,b) => a.rank-b.rank);
    const team = week.teams[selected];
    const heading = `<div class="heading"><h1>${team ? "Kết quả Tổ "+(selected+1) : "Kết quả thi đua"}</h1>
      <div class="meta">${icon("users",17)}${team ? team.size : week.teams.reduce((s,t)=>s+t.size,0)} thành viên</div></div>`;
    const totals = `<section class="panel totals">
      <div class="panel-head">${title("good","Thành viên không bị trừ điểm")}</div>
      ${week.teams.filter(t=>t.index===1).map(t=>`<a class="team-${t.index}" href="#to-${t.index+1}"><span class="team-label">Tổ ${t.index+1}</span>
        <span class="track"><span style="width:${100*t.clean/(t.size||1)}%"></span></span><b>${t.clean} / ${t.size}</b>${icon("right",16)}</a>`).join("")}
    </section>`;
    const list = violations(week, selected, filter, query);
    if (team) return heading + Views.kpis(team) + list
      + `<div class="analytics">${totals}${Views.errors(team.common)}</div>`;
    return heading + Views.rankingCards(ranked)
      + `<div class="analytics">${Views.chart(week.teams, metric)}${Views.errors(week.common)}</div>`
      + list + totals;
  }
  return {normalize, descriptions, entry, account, accounts, password, editUser, viewer, violationRows, scorer, scorerRows};
})();
