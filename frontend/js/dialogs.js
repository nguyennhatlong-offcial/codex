const Dialogs = (() => {
  "use strict";
  const {escape, avatar, empty} = Views;
  const {dayKey, displayDate, score, reasons, maxPoints} = Competition;

  function shell(title, content, foot = "") {
    return `<form id="modal-form">
      <div class="dialog-head"><h2 id="dialog-title">${title}</h2>
        <button type="button" class="icon-btn" data-action="close" aria-label="Đóng">${icon("x",22)}</button>
      </div>
      <div class="dialog-body">${content}</div>
      ${foot ? `<div class="dialog-foot">${foot}</div>` : ""}
    </form>`;
  }

  function footer(label, danger = false) {
    return `<button type="button" class="btn" data-action="close">Hủy</button>
      <button type="submit" class="btn ${danger ? "danger" : "primary"}">${label}</button>`;
  }

  function person(member, team, week) {
    return `<div class="member-info">${avatar(member.name)}
      <div><b>${escape(member.name)}</b><small>Tổ ${team+1} · Tuần ${week}</small></div>
    </div>`;
  }

  function deduct(member, team, week) {
    return shell("Trừ điểm", person(member, team, week) + `
      <fieldset><legend>Điểm trừ</legend>
        <div class="amount">
          ${[1,2,3,5].map(n =>
            `<button type="button" data-amount="${n}" aria-pressed="${n===1}">-${n}</button>`).join("")}
          <input id="amount" type="number" min="-${maxPoints}" max="${maxPoints}" step="1" inputmode="numeric" placeholder="Khác" aria-label="Số điểm khác">
        </div>
      </fieldset>
      <fieldset><legend>Lý do bị trừ điểm</legend>
        <div class="chips">${reasons.map((reason,i) =>
          `<button type="button" data-reason="${i}" aria-pressed="false">${reason}</button>`).join("")}
        </div>
        <input id="reason" aria-describedby="viewer-note" aria-label="Lý do tùy chỉnh" placeholder="Hoặc nhập lý do khác" maxlength="160" autocomplete="off" required>
        <small id="viewer-note">Người xem thấy tên và lý do trừ điểm. Hãy tránh ghi thông tin riêng tư.</small>
      </fieldset>
      <label for="entry-date">Ngày ghi nhận</label>
      <input id="entry-date" type="date" required min="1000-01-01" max="9999-12-31" value="${dayKey()}">
    `, footer("Lưu"));
  }

  function recordList(records, personal, admin = false) {
    if (!records.length) return empty("Chưa có lần trừ điểm nào trong tuần này.");
    return `<ul class="entries">${records.map(r =>
      `<li><div>${personal ? "" : `<b>${escape(r.name)} · Tổ ${r.team+1}</b>`}
        <span>${escape(r.reason)}</span><small>${displayDate(r.date)}</small></div>
        <strong class="loss">${score(r.points)}đ</strong>
        ${personal && (admin || r.mine) ? `<button type="button" class="icon-btn" data-action="delete-record" data-id="${r.id}" aria-label="Xóa lần trừ điểm">${icon("trash", 18)}</button>` : ""}
      </li>`).join("")}</ul>`;
  }

  function history(member, team, week, admin) {
    return shell("Lịch sử trừ điểm", person(member, team, week) +
      `<div class="history-total">${member.records.length} lượt vi phạm <strong>${member.weekly}/100 điểm (${score(member.total)}đ)</strong></div>` +
      recordList([...member.records].reverse(), true, admin));
  }

  function allRecords(summary, week) {
    return shell("Ghi nhận · Tuần " + week, recordList(summary.records, false));
  }

  function allReasons(summary, week) {
    return shell("Lỗi phổ biến · Tuần " + week, `<ul class="entries">${summary.common.map(r =>
      `<li><div>${escape(r.name)}</div><strong>${r.count} lượt</strong></li>`).join("")}</ul>`);
  }

  function choice(action, glyph, label, detail = "") {
    return `<button type="button" class="choice" data-action="${action}">
      ${icon(glyph)}<span>${label}${detail ? `<small>${detail}</small>` : ""}</span>${icon("right",18)}</button>`;
  }
  function manage(member, team, week) {
    return shell("Thành viên", person(member, team, week) +
      choice("edit", "pencil", "Sửa tên") + choice("remove", "trash", "Xóa thành viên"));
  }

  function edit(member, team, week) {
    return shell(member ? "Sửa tên thành viên" : "Thêm thành viên", `
      <p>Tổ ${team+1} · Tuần ${week}</p>
      <label for="member-name">Tên thành viên</label>
      <input id="member-name" autofocus value="${escape(member?.name || "")}"
        maxlength="80" autocomplete="off" required placeholder="Nhập họ và tên">
    `, footer(member ? "Lưu" : "Thêm"));
  }
  function backup() {
    return shell("Xuất / Nhập JSON", choice("export", "download", "Xuất JSON", "Tải bản sao lưu tất cả các tuần.") +
      choice("import", "upload", "Nhập JSON", "Khôi phục dữ liệu từ tệp đã sao lưu.") +
      '<p id="file-error" role="alert"></p>');
  }
  function confirm(title, text, label, danger = true) {
    return shell(title, `<p>${escape(text)}</p>`, footer(label, danger));
  }
  function report(text) {
    return shell("Xuất báo cáo", `<p>Trình duyệt chưa cho phép sao chép tự động. Chọn văn bản bên dưới để sao chép vào Zalo.</p>
      <textarea id="report" rows="6" readonly aria-label="Báo cáo">${escape(text)}</textarea>`,
      '<button type="submit" class="btn primary">Sao chép</button>');
  }

  return {shell, footer, choice, deduct, history, allRecords, allReasons, manage, edit, backup, confirm, report};
})();
