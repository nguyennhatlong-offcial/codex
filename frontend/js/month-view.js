const MonthView = (() => {
  "use strict";
  const {escape, title, avatar} = Views;
  const {formatScore, shiftDay, displayDate} = Competition;
  const {span, weekRange} = Month;

  function picker(data,index) {
    const size = Math.ceil(data.weeks.length/span);
    const options = Array.from({length:size}, (_,i)=>
      `<option value="${i}" ${index===i ? "selected" : ""}>Tháng ${i+1} · ${weekRange(i)}</option>`);
    return `<label class="week-picker">
      ${icon("calendar",19)}<span>Tháng ${index+1}</span>
      <span class="range">${weekRange(index)}</span>${icon("down",16)}
      <select id="month" aria-label="Chọn tháng">${options.join("")}</select>
    </label>`;
  }
  function columns(result, members) {
    const weeks = Array.from({length:span}, (_,i)=>
      `<th scope="col" class="${i>=result.count ? "missing" : ""}">
        <span class="long">Tuần </span><span class="short">T</span>${result.start+i+1}
      </th>`);
    return `<thead><tr>
      <th scope="col">${members ? "Thành viên" : "Tổ"}</th>
      ${weeks.join("")}
      <th scope="col" class="average"><span class="long">Trung bình</span><span class="short">TB</span></th>
    </tr></thead>`;
  }
  function cells(row) {
    const values = row.scores.map(n=>n===null
      ? '<td class="missing" aria-label="Chưa có điểm">—</td>'
      : `<td class="${n===100 ? "perfect" : ""}">${n}</td>`);
    const progress = row.average === null
      ? `<small>${row.count}/4 tuần</small>` : "";
    return values.join("")+`<td class="average"><b>${formatScore(row.value)}</b>${progress}</td>`;
  }

  function teamTable(result) {
    const awards = ["gold","silver","bronze","ribbon"];
    return `<section class="panel monthly-table month-teams">
      <div class="panel-head">${title("chart","Điểm tháng Tổ 2")}
        <span class="month-status ${result.count===span?"complete":""}">
          ${icon(result.count===span ? "check" : "clock",16)}${result.count===span?"Đủ 4 tuần":"Tạm tính"}
        </span>
      </div>
      <table aria-label="Điểm theo tuần và trung bình tháng của các tổ">
        ${columns(result,false)}
        <tbody>${result.ranking.map(t=>`<tr class="team-${t.index}">
          <th scope="row"><div class="team-position">
            <span>Tổ 2</span>
          </div></th>${cells(t)}</tr>`).join("")}
        </tbody>
      </table>
    </section>`;
  }

  function memberRows(result,team,keyword) {
    const query = Roles.normalize(keyword.trim());
    const rows = result.members.filter(m=>
      (team < 0 || m.team===team) && Roles.normalize(m.name).includes(query));
    return rows.map(m=>`<tr class="team-${m.team}">
      <th scope="row"><div class="person">${avatar(m.name)}
        <div>${escape(m.name)}<small>Tổ ${m.team+1}</small></div>
      </div></th>${cells(m)}
    </tr>`).join("") || '<tr><td colspan="6">Không tìm thấy thành viên.</td></tr>';
  }
  function memberTable(result,team,keyword) {
    return `<section class="panel monthly-table month-people">
      <div class="panel-head">
        ${title("users","Điểm thành viên")}
        <div class="member-filters">
          <label class="search">${icon("search",17)}<input id="month-search" type="search"
            placeholder="Tìm tên thành viên" aria-label="Tìm tên thành viên" value="${escape(keyword)}"></label>
          <select id="month-team" aria-label="Lọc theo tổ">
            <option value="1">Tổ 2</option>
          </select>
        </div>
      </div>
      <table aria-label="Điểm theo tuần và trung bình tháng của thành viên">
        ${columns(result,true)}<tbody id="month-rows">${memberRows(result,team,keyword)}</tbody>
      </table>
    </section>`;
  }

  function render(result, data, viewer, team, keyword) {
    const start = data.weeks[result.start].start;
    const partial = result.count < span || result.members.some(m=>m.average===null);
    return `<div class="heading month-heading">
      <div><h1>Tổng kết tháng ${result.index+1}</h1>
      <p>${weekRange(result.index)} · ${displayDate(start)} – ${displayDate(shiftDay(start,27))}</p></div>
      <div class="month-progress">${result.count}/4 tuần
        <div>${Array.from({length:span},(_,i)=>`<i class="${i<result.count?"filled":""}"></i>`).join("")}</div>
      </div>
    </div>
    ${teamTable(result)}
    <p class="month-note">${icon("alert",17)}<span>Điểm tháng bằng tổng điểm 4 tuần chia 4.${partial ? " Khi chưa đủ 4 tuần, trung bình tạm tính theo các tuần có điểm. Dấu — là tuần chưa có điểm." : ""}</span></p>
    ${viewer ? "" : memberTable(result,team,keyword)}`;
  }
  return {picker,render,memberRows};
})();
