const Views = (() => {
  "use strict";
  const {score, reasons, displayDate, shiftDay} = Competition;
  const escape = text => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");

  function sidebar(teams, page, dark, role) {
    function link(id, title, glyph, count) {
      return `<a href="#${id}" ${page === id ? 'aria-current="page"' : ""}>
        ${icon(glyph, 21)}${title}${count != null ? `<span class="nav-count">${count}</span>` : ""}
      </a>`;
    }
    return `<a class="brand" href="#tong-quan"><img alt="" src="./assets/brand.svg">Sổ Thi Đua</a>
      <nav aria-label="Điều hướng">
        ${link("to-2", "Tổ 2", "users")}
        ${link("tong-ket-thang", '<span><span class="long">Tổng kết tháng</span><span class="short">Tháng</span></span>', "calendar")}
        ${role === "admin" ? link("phan-quyen", "Phân quyền", "admin") : ""}
        ${role === "staff" ? link("cham-diem", "Chấm điểm", "staff") : ""}
      </nav>
      <div class="scenery"></div>
      <button class="theme" data-action="theme" role="switch" aria-label="Chế độ tối" aria-checked="${dark}">
        ${icon(dark ? "sun" : "moon")}Chế độ tối<span></span>
      </button>`;
  }

  function header({weeks, selected}, dark, user, monthIndex) {
    const range = week => displayDate(week.start).slice(0,5) + " – " + displayDate(shiftDay(week.start, 6)).slice(0,5);
    return `<div class="week-tools">
      ${monthIndex!=null ? MonthView.picker({weeks},monthIndex) : `<label class="week-picker">
        ${icon("calendar", 19)}
        <span>Tuần ${selected+1}</span><span class="range">${range(weeks[selected])}</span>${icon("down", 16)}
        <select id="week" aria-label="Chọn tuần">${weeks.map((week,i) =>
          `<option value="${i}" ${selected === i ? "selected" : ""}>Tuần ${i+1} (${range(week)})</option>`).join("")}
        </select>
      </label>`}
      ${user.role === "admin" ? `<button class="btn text" data-action="new-week" aria-label="Thêm tuần mới">${icon("plus", 19)}<span>Thêm tuần mới</span></button>` : ""}
    </div>
    <div class="tools">
      <button class="btn mobile" data-action="theme" aria-label="${dark ? "Chế độ sáng" : "Chế độ tối"}">${icon(dark ? "sun" : "moon")}</button>
      ${user.role === "admin" ? `<button class="btn" data-action="backup" aria-label="Xuất / Nhập JSON">${icon("json", 18)}<span>Xuất / Nhập JSON</span></button>` : ""}
      ${user.role !== "viewer" ? `<button class="btn primary" data-action="report" aria-label="Xuất báo cáo (Copy Zalo)" title="Sao chép báo cáo ${monthIndex!=null ? "tháng" : "tuần"} để dán vào Zalo">${icon("copy", 18)}<span>${monthIndex!=null ? "Báo cáo tháng" : "Xuất báo cáo"}</span><span class="mobile">Báo cáo</span></button>` : ""}
      ${user.role==="viewer" ? `<button class="btn primary login-button" data-action="login">${icon("key",18)}Đăng nhập</button>` :
        `<button class="identity" data-action="account" aria-label="Tài khoản ${escape(user.name)} · ${Permissions.labels[user.role]}">
        ${icon(user.role,18)}<span>${Permissions.labels[user.role]}</span>${icon("down",15)}
      </button>`}
    </div>`;
  }

  function heading(text, saved, count) {
    return `<div class="heading"><h1>${text}</h1>
      <div class="meta">
        <span>${icon("users", 18)}${count} thành viên</span>
        <span class="save-status">${saved ? icon("saved", 19) + "Đã đồng bộ" : icon("check", 17) + "Đã lưu trên máy"}</span>
      </div></div>`;
  }
  const title = (glyph, text) => `<h2>${icon(glyph, 22)}${text}</h2>`;
  const awards = ["gold", "silver", "bronze", "ribbon"];
  function rankingCards(ranking) {
    return `<section class="ranking" aria-label="Xếp hạng theo tổng điểm trừ ít nhất">
      ${ranking.map(({index, points, rank}) =>
        `<a href="#to-${index+1}" class="award ${awards[rank-1]}">
          <span class="rank">Hạng ${rank}</span>
          <strong>Tổ ${index+1}</strong>
          <span class="points" title="${points} điểm trừ">${Competition.weeklyScore(points)} <span>/ 100</span></span>
          <img class="medal" src="./assets/${awards[rank-1]}.svg" alt="">
        </a>`).join("")}
    </section>`;
  }

  function chart(teams, metric) {
    const max = metric==="weekly" ? 100 : Math.max(...teams.map(t => t[metric]));
    const step = Math.max(1, Math.ceil(max / 4));
    const unit = {weekly:"Điểm tuần",points:"Điểm trừ",count:"Lượt vi phạm"}[metric];
    return `<section class="panel comparison">
      <div class="panel-head">
        ${title("chart", "So sánh các tổ")}
        <label class="metric">${unit}${icon("down", 15)}
          <select id="metric" aria-label="Đại lượng so sánh">
            <option value="points">Điểm trừ</option>
            <option value="weekly" ${metric === "weekly" ? "selected" : ""}>Điểm tuần</option>
            <option value="count" ${metric === "count" ? "selected" : ""}>Lượt vi phạm</option>
          </select>
        </label>
      </div>
      <div class="chart" style="--digits:${String(step*4).length}">
        <div class="axis" aria-hidden="true">${[4,3,2,1,0].map(n =>
          `<div><span>${n * step}</span></div>`).join("")}</div>
        <div class="bars">
          ${teams.map(t => `<a class="column team-${t.index}" href="#to-${t.index+1}"
            aria-label="Tổ ${t.index+1}, ${t[metric]} ${unit}">
            <span class="bar" style="height:${25*t[metric]/step}%"><b>${t[metric]}</b></span>
            <span class="x-label">Tổ ${t.index+1}</span>
          </a>`).join("")}
        </div>
      </div>
    </section>`;
  }

  const reasonIcons = ["clock", "id", "message", "book", "shirt", "broom"];
  function errors(common) {
    return `<section class="panel errors">
      <div class="panel-head">${title("list", "Lỗi phổ biến")}
        ${common.length > 5 ? moreButton("reasons") : ""}</div>
      ${common.length ? `<ul class="frequencies${common.length < 5 ? " short" : ""}">
        ${common.slice(0,5).map(({name, count}) => {
          const n = reasons.findIndex(s => s.toLowerCase() === name.toLowerCase());
          return `<li class="reason-${n}">
            <span class="reason-icon">${icon(reasonIcons[n] || "alert", 18)}</span>
            <span class="reason-text" title="${escape(name)}">${escape(name)}</span>
            <span class="track"><span style="width:${100*count/common[0].count}%"></span></span>
            <span class="count"><b>${count}</b> lượt</span>
          </li>`;
        }).join("")}
      </ul>` : empty("Chưa có vi phạm trong tuần này.")}
    </section>`;
  }

  const empty = content => `<div class="empty">${content}</div>`;
  const moreButton = action => `<button class="btn text more" data-action="${action}">Xem tất cả ${icon("arrow", 17)}</button>`;
  function avatar(name) {
    const parts = name.split(/\s+/);
    const initials = (parts.length > 1 ? parts.at(-2)[0] : "") + parts.at(-1)[0];
    const hue = [...name].reduce((sum, s) => sum+s.charCodeAt(0), 0)%6;
    return `<span class="avatar tone-${hue}" aria-hidden="true">${escape(initials.toUpperCase())}</span>`;
  }
  function badge(points) {
    const tone = points === 0 ? "good" : points <= 3 ? "moderate" : "bad";
    return `<span class="badge ${tone}">${score(points)}đ</span>`;
  }

  function recordTable(records) {
    return `<table>
        <thead><tr><th>Thành viên</th><th>Tổ</th><th>Lý do</th><th>Điểm trừ</th><th>Ngày ghi nhận</th></tr></thead>
        <tbody>${records.map(r => `<tr>
          <td><button data-action="history" data-team="${r.team}" data-pos="${r.position}" class="person" aria-label="Lịch sử của ${escape(r.name)}" title="Xem lịch sử trong tuần">${avatar(r.name)}<span>${escape(r.name)}</span></button></td>
          <td><a href="#to-${r.team+1}" class="team-label team-${r.team}">Tổ ${r.team+1}</a></td>
          <td>${escape(r.reason)}</td><td><span class="badge bad">${score(r.points)}đ</span></td>
          <td class="muted">${displayDate(r.date)}</td>
        </tr>`).join("")}</tbody></table>`;
  }

  function recent(records) {
    return `<section class="panel recent">
      <div class="panel-head">${title("history", "Ghi nhận gần đây")}
        ${records.length > 5 ? moreButton("records") : ""}</div>
      ${records.length ? recordTable(records.slice(0,5)) : empty("Chọn một tổ để ghi nhận lần trừ điểm đầu tiên.")}
    </section>`;
  }
  function dashboard(summary, metric, saved) {
    const count = summary.teams.reduce((sum,t) => sum + t.members.length, 0);
    return heading("Bảng xếp hạng", saved, count) + rankingCards(summary.ranking)
      + `<div class="analytics">${chart(summary.teams, metric)}${errors(summary.common)}</div>`
      + recent(summary.records);
  }

  function kpis(team) {
    function card(color, glyph, label, number, unit) {
      return `<div class="panel kpi ${color}"><span class="kpi-icon">${icon(glyph, 24)}</span>
        <div><span>${label}</span><strong>${number} <small>${unit}</small></strong></div>
      </div>`;
    }
    return `<section class="kpis" aria-label="Thống kê tổ">
      ${card("weekly", "admin", "Điểm thi đua", Competition.weeklyScore(team.points), "/ 100")}
      ${card("red", "negative", "Tổng điểm trừ", score(team.points), "điểm")}
      ${card("orange", "alert", "Tổng số lượt vi phạm", team.count, "lượt")}
      ${card("green", "good", "Thành viên 0 điểm trừ", team.clean, "/ " + (team.size ?? team.members.length))}
    </section>`;
  }
  function memberRow({name, total, last, summary, position}, admin) {
    return `<tr>
      <td class="muted">${position+1}</td>
      <td><button data-action="${admin ? "edit" : "history"}" data-pos="${position}" class="person" title="${admin ? "Sửa tên thành viên" : "Xem lịch sử"}">${avatar(name)}<span>${escape(name)}</span></button></td>
      <td><div class="week-total"><strong>${Competition.weeklyScore(total)}<small>/100</small></strong>${badge(total)}</div></td>
      <td data-label="Điểm trừ gần nhất">${last ? score(last.points)+"đ" : "—"}</td>
      <td data-label="Lý do">${escape(summary) || "—"}</td>
      <td class="muted" data-label="Ngày ghi nhận">${last ? displayDate(last.date) : "—"}</td>
      <td><div class="actions">
        <button class="btn deduct" data-pos="${position}" data-action="deduct">${icon("plus",16)}Trừ</button>
        <button class="btn" data-pos="${position}" data-action="history">Lịch sử</button>
        ${admin ? `<button class="icon-btn" aria-label="Sửa hoặc xóa ${escape(name)}" title="Sửa / Xóa thành viên" data-pos="${position}" data-action="manage">${icon("more",18)}</button>` : ""}
      </div></td>
    </tr>`;
  }
  function detail(team, saved, admin) {
    return heading("Tổ " + (team.index+1), saved, team.members.length) + kpis(team) +
      `<section class="panel roster">
        <div class="panel-head">${title("users", "Danh sách thành viên")}
          ${admin ? `<button class="btn primary" data-action="add">${icon("plus", 18)}Thêm thành viên</button>` : ""}
        </div>
        ${team.members.length ? `<div class="table-wrap"><table>
          <thead><tr><th>STT</th><th>Tên thành viên</th><th>Điểm tuần<br>Tổng điểm trừ</th><th>Điểm trừ<br>(gần nhất)</th>
          <th>Lý do bị trừ điểm</th><th>Ngày ghi nhận</th><th>Thao tác</th></tr></thead>
          <tbody>${team.members.map(member => memberRow(member, admin)).join("")}</tbody></table></div>` : empty("Tổ chưa có thành viên.")}
      </section>`;
  }
  return {escape, sidebar, header, dashboard, detail, chart, avatar, empty, rankingCards, errors, title, kpis, badge, recordTable};
})();
