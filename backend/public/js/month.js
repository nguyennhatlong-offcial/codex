const Month = (() => {
  "use strict";
  const book = typeof module === "undefined" ? Competition : require("./data.js");
  const span = 4;
  const indexFor = weekIndex => Math.floor(weekIndex / span);
  const weekRange = index => `Tuần ${index*span+1} – ${(index+1)*span}`;
  const row = () => ({scores:Array(span).fill(null)});
  function calculate(row) {
    const scores = row.scores.filter(n=>n!==null);
    const sum = scores.reduce((a,b)=>a+b,0);
    row.count = scores.length;
    row.average = scores.length === span ? sum / span : null;
    row.value = row.average ?? sum / scores.length;
    return row;
  }

  // Chỉ tạo bảng cá nhân khi nhận danh sách thành viên từ phiên được cấp quyền.
  function summary(data, index, includeMembers) {
    const start = index*span;
    const weeks = data.weeks.slice(start,start+span);
    const teams = Array.from({length:4}, (_,i)=>({...row(),index:i}));
    const members = new Map();
    weeks.forEach((week, offset)=>{
      const totals = includeMembers ? book.summarize(week).teams : week.teams;
      for (const team of totals) {
        teams[team.index].scores[offset] = book.weeklyScore(team.points);
        if (!includeMembers) continue;
        for (const person of team.members) {
          const record = members.get(person.memberId) || row();
          record.name = person.name;
          record.team = team.index;
          record.memberId = person.memberId;
          record.scores[offset] = person.weekly;
          members.set(person.memberId,record);
        }
      }
    });
    const ranking = teams.filter(t=>t.index===1).map(calculate);
    ranking.forEach((team, i)=>{
      const prev = ranking[i-1];
      team.rank = prev?.value===team.value ? prev.rank : i+1;
    });
    return {index, start, count:weeks.length, ranking, members:Array.from(members.values(),calculate).filter(m=>m.team===1)};
  }

  function report(result) {
    const active = result.count < span;
    const header = `🏆 ${active ? "Tạm tính" : "Tổng kết"} tháng ${result.index+1} · ${weekRange(result.index)}`;
    const lines = result.ranking.map(t =>
      `Tổ 2: ${book.formatScore(t.value)}/100`);
    return [header, `Điểm trung bình ${result.count}/${span} tuần`, ...lines].join("\n");
  }
  return {span,indexFor,weekRange,summary,report};
})();
if (typeof module !== "undefined") module.exports = Month;
