/* Tuần là một bản chụp độc lập. Điểm luôn được lưu dưới dạng số dương
   và chỉ chuyển sang số âm khi hiển thị điểm bị trừ. */
const Competition = (() => {
  "use strict";

  const reasons = [
    "Đi học muộn", "Quên đeo thẻ/phù hiệu", "Nói chuyện riêng",
    "Không làm BTVN", "Thiếu đồng phục", "Không trực nhật"
  ];
  const maxPoints = 9999;
  const pad = value => String(value).padStart(2, "0");
  function dayKey(date = new Date()) {
    return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
  }
  function shiftDay(key, days) {
    const date = new Date(key + "T12:00:00");
    date.setDate(date.getDate() + days);
    return dayKey(date);
  }
  const displayDate = key => key.split("-").reverse().join("/");
  const weekEnd = week => week.end || shiftDay(week.start,6);
  const validDate = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && shiftDay(value,0)===value;
  const score = points => points === 0 ? "0" : "-" + points;
  const startScore = 100;
  const weeklyScore = loss => Math.max(0, startScore - loss);
  const formatScore = value => value.toLocaleString("vi-VN", {maximumFractionDigits:2});

  // Bản sao lưu cũ chưa có mã. Nối các tuần liền kề theo tên trong cùng tổ,
  // mỗi mã chỉ dùng một lần mỗi tuần, kể cả khi hai bạn trùng tên.
  function ensureMemberIds(data) {
    let next = 1;
    for (const week of data.weeks) {
      for (const member of week.teams.flat()) {
        if (member.memberId != null) next = Math.max(next, member.memberId + 1);
      }
    }
    data.weeks.forEach((week, i) => {
      const used = new Set(week.teams.flat().map(m => m.memberId));
      week.teams.forEach((members, team) => {
        const previous = data.weeks[i-1]?.teams[team] || [];
        for (const member of members) {
          if (member.memberId != null) continue;
          const prior = previous.find(p=>!used.has(p.memberId) && p.name===member.name);
          member.memberId = prior?.memberId ?? next++;
          used.add(member.memberId);
        }
      });
    });
    return next;
  }

  function sample() {
    const names = [
      ["Nguyễn Minh Anh", "Trần Quốc Bảo", "Lê Khánh Linh", "Phạm Đức Huy", "Hoàng Hà My", "Đỗ Tuấn Kiệt", "Nguyễn Phúc An", "Vũ Hồng Ngọc", "Phạm Quỳnh Chi"],
      ["Phan Ngọc Mai", "Võ Gia Hân", "Nguyễn Hoàng Nam", "Bùi Hải Đăng", "Trần Thùy Dương", "Lê Quang Vinh", "Lê Hương Giang", "Nguyễn Duy Khánh", "Đào Thảo Vy"],
      ["Trần Minh Khang", "Vũ Phương Thảo", "Ngô Anh Tú", "Lý Gia Bảo", "Phạm Bảo Ngọc", "Đặng Thanh Tùng", "Nguyễn Thành Đạt", "Trần Khánh Ly", "Bùi Minh Quân"],
      ["Lê Thu Hà", "Huỳnh Nhật Minh", "Nguyễn Ngọc Ánh", "Vũ Khánh An", "Phạm Quốc Đạt", "Nguyễn Anh Thư", "Cao Minh Trí", "Tạ Hà Phương"]
    ];
    const teams = names.map((team,index) => index===1 ? team.map(name => ({name, records: []})) : []);
    const today = new Date();
    const elapsed = (today.getDay() + 6) % 7;
    const start = shiftDay(dayKey(today), -elapsed);

    // Tổ, thành viên (từ 1), số điểm, chỉ số lý do, số ngày trước hôm nay.
    const entries = [
      [1, 2, 2, 2, 4], [3, 6, 2, 0, 4], [3, 1, 3, 3, 4],
      [4, 5, 1, 1, 3], [1, 5, 1, 2, 3], [3, 3, 1, 2, 3],
      [2, 3, 2, 0, 2], [1, 1, 1, 4, 2], [3, 2, 3, 3, 2],
      [4, 4, 2, 0, 1], [1, 2, 3, 3, 1], [2, 1, 1, 1, 1],
      [4, 2, 2, 2, 0], [3, 1, 3, 0, 0], [1, 3, 1, 2, 0]
    ];
    entries.forEach(([team, member, points, reason, ago], i) => {
      if (team !== 2) return;
      const date = shiftDay(start, Math.max(0, elapsed - ago));
      teams[team-1][member-1].records.push({id: i+1, points, reason: reasons[reason], date});
    });
    const data = {version: 1, selected: 0, weeks: [{start, teams}]};
    ensureMemberIds(data);
    return data;
  }

  function appendWeek(data) {
    const last = data.weeks.at(-1);
    const teams = last.teams.map(team => team.map(({memberId, name}) => ({memberId, name, records: []})));
    const start = shiftDay(weekEnd(last),1);
    data.weeks.push({start, end:shiftDay(start,6), teams});
    data.selected = data.weeks.length - 1;
  }

  function summarize(week) {
    const frequencies = new Map();
    const ordered = map => [...map.values()].sort((a,b) => b.count - a.count);
    const records = [];
    const teams = week.teams.map((team, index) => {
      let points = 0, count = 0, clean = 0;
      const teamReasons = new Map();
      const members = team.map((member, position) => {
        let total = 0;
        const reasons = new Map();
        for (const entry of member.records) {
          records.push({...entry, team: index, position, name: member.name});
          total += entry.points;
          const key = entry.reason.toLocaleLowerCase("vi");
          const stat = frequencies.get(key) || {name: entry.reason, count: 0};
          stat.count++;
          frequencies.set(key, stat);
          const teamStat = teamReasons.get(key) || {name: entry.reason, count: 0};
          teamStat.count++;
          teamReasons.set(key, teamStat);
          reasons.set(stat.name, (reasons.get(stat.name) || 0) + 1);
        }
        if (total === 0) clean++;
        points += total;
        count += member.records.length;
        const summary = [...reasons].map(([name, n]) => n > 1 ? name + " (×" + n + ")" : name).join(", ");
        return {...member, total, weekly: weeklyScore(total), summary, last: member.records.at(-1), position};
      });
      return {index, members, points, weekly: weeklyScore(points), count, clean, common: ordered(teamReasons)};
    });
    // Đồng điểm thì đồng hạng (ví dụ 1, 1, 3, 4).
    const ranking = [...teams].sort((a, b) => a.points - b.points);
    ranking.forEach((team, i) => {
      const prev = ranking[i-1];
      team.rank = prev?.points === team.points ? prev.rank : i+1;
    });
    records.sort((a,b) => b.id - a.id);
    const common = ordered(frequencies);
    return {teams, ranking, records, common};
  }

  function report(summary, number) {
    const lines = summary.teams.filter(t => t.index===1).map(team =>
      `Tổ 2: ${team.weekly}/100 (${score(team.points)}đ)`);
    return [`🏆 Tổng kết Tuần ${number}`, ...lines].join("\n");
  }

  // Chỉ nhận các trường hợp lệ từ tệp sao lưu, không chép thuộc tính lạ.
  function readBackup(json) {
    const source = JSON.parse(json);
    function check(ok) {
      if (!ok) throw new Error("Tệp sao lưu không hợp lệ.");
    }
    function date(value) {
      check(typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && shiftDay(value, 0) === value);
      return value;
    }
    function label(value, max) {
      check(typeof value === "string" && value.length <= max && value.trim());
      return value.trim();
    }
    check(source?.version === 1 && Array.isArray(source.weeks));
    const {selected} = source;
    check(Number.isInteger(selected) && selected >= 0 && selected < source.weeks.length);
    const weeks = source.weeks.map((week, i) => {
      const start = date(week.start);
      const end = date(weekEnd(week));
      check(end >= start);
      if (i > 0) check(start > weekEnd(source.weeks[i-1]));
      check(Array.isArray(week.teams) && week.teams.length === 4);
      const ids = new Set();
      const memberIds = new Set();
      const teams = week.teams.map(team => {
        check(Array.isArray(team));
        return team.map(person => {
          const name = label(person.name, 80);
          const memberId = person.memberId;
          if (memberId !== undefined) {
            check(Number.isSafeInteger(memberId) && memberId > 0 && memberId < 1e12 && !memberIds.has(memberId));
            memberIds.add(memberId);
          }
          check(Array.isArray(person.records));
          let last = 0;
          const records = person.records.map(entry => {
            const {id, points} = entry;
            check(Number.isSafeInteger(id) && id > last && id < 1e12 && !ids.has(id));
            ids.add(id);
            last = id;
            check(Number.isInteger(points) && points > 0 && points <= maxPoints);
            return {id, points, reason: label(entry.reason, 160), date: date(entry.date)};
          });
          return {memberId, name, records};
        });
      });
      return {start, end, teams};
    });
    const data = {version: 1, selected, weeks};
    ensureMemberIds(data);
    return data;
  }

  return {reasons, maxPoints, dayKey, shiftDay, displayDate, weekEnd, validDate, score, startScore, weeklyScore, formatScore,
    ensureMemberIds, sample, appendWeek, summarize, report, readBackup};
})();

if (typeof module !== "undefined") module.exports = Competition;
