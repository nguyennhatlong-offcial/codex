(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const dialog = $("#dialog"), inputFile = $("#file");
  const THEME = "so-thi-dua.theme";
  let dark = Client.get(THEME)==="dark";
  let data, user, users, revision, summary, team, page;
  let violationTeam = -1, violationQuery = "";
  let metric = "points", active = -1, keyword = "";
  let monthly, monthTeam = -1, monthQuery = "";
  let onSave, personRef, toastTimer, busy = false, checking = false;
  let refreshPending = false;
  const week = () => data.weeks[data.selected];
  const weekNumber = () => data.selected + 1;
  const weekKey = () => "so-thi-dua.week." + user.id;
  const currentMember = () => summary.teams[personRef.team].members[personRef.pos];
  const account = id => users.find(u=>u.id===id);
  const fields = () => Object.fromEntries(new FormData($("#modal-form")));

  function toast(text, error = false) {
    const el = $("#toast");
    clearTimeout(toastTimer);
    el.innerHTML = icon(error ? "alert" : "check",18) + Views.escape(text);
    el.classList.add("visible");
    toastTimer = setTimeout(() => el.classList.remove("visible"), 3400);
  }
  function open(html, save) {
    onSave = save;
    dialog.innerHTML = html;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector(".dialog-body").scrollTop = 0;
    dialog.querySelector("[autofocus]")?.focus();
  }
  function showError(error) {
    if (!dialog.open) return toast(error.message,true);
    let message = dialog.querySelector(".form-error");
    if (!message) {
      message = document.createElement("p");
      message.className = "form-error";
      message.setAttribute("role","alert");
      dialog.querySelector(".dialog-body").append(message);
    }
    message.textContent = error.message;
    message.scrollIntoView({block:"nearest"});
  }
  function warn(message = "") {
    $("#warning").hidden = !message;
    $("#warning").textContent = message;
  }
  function clearSession() {
    dialog.close();
    dialog.innerHTML = "";
    onSave = null;
    monthly = null; monthQuery = ""; monthTeam = -1;
    user = null; data = null; users = null; summary = null; revision = undefined;
    Client.forget();
    document.body.className = "signed-out";
    document.title = "Sổ Thi Đua";
    for (const selector of ["#main","#sidebar","#toolbar","#toast"]) $(selector).innerHTML = "";
    warn();
    history.replaceState(null,"",location.pathname+location.search);
  }

  function login() {
    open(Roles.entry(Client.offline),async ()=>{
      const {email,password} = fields();
      const payload = {op:"login",email,password};
      busy = true;
      dialog.querySelectorAll("button").forEach(b=>b.disabled=true);
      try {
        const result = await Client.request(payload);
        dialog.close();
        history.replaceState(null,"",location.pathname+location.search);
        receive(result,true);
      } catch(error) {
        if (error.status===409) {
          dialog.close();
          toast(error.message,true);
          setTimeout(refresh,0);
        } else showError(error);
      } finally {
        busy=false;
        dialog.querySelectorAll("button").forEach(b=>b.disabled=false);
      }
    });
    if (matchMedia("(pointer:fine)").matches) $("#email").focus();
  }

  function receive(result, initial = false, changeWeek = false) {
    user = result.user;
    users = result.users || [];
    revision = result.revision;
    const guest = user.role === "viewer";
    const latest = result.data.weeks.length-1;
    const initialWeek = guest ? latest : Number(Client.get(weekKey()) ?? result.data.selected);
    const followLatest = guest && data && data.selected === data.weeks.length-1;
    const selected = initial ? initialWeek : followLatest ? latest : data.selected;
    data = result.data;
    if (!changeWeek && data.weeks[selected]) data.selected = selected;
    Client.set(weekKey(),data.selected);
    if (initial) {
      personRef = null;
      metric="points"; active=-1; keyword="";
      violationTeam=-1; violationQuery="";
      $("#entry").innerHTML = "";
      document.body.className = "role-" + user.role;
      if (!location.hash && user.role === "staff") history.replaceState(null,"","#cham-diem");
      window.scrollTo(0,0);
    }
    warn();
    render();
  }
  function render() {
    if (!user) return;
    const hash = location.hash.slice(1);
    const admin = user.role === "admin", viewer = user.role === "viewer";
    const specific = admin ? "phan-quyen" : user.role === "staff" ? "cham-diem" : "";
    page = hash && (hash==="tong-ket-thang" || hash===specific || /^to-[1-4]$/.test(hash)) ? hash : "tong-quan";
    if (!["phan-quyen", "cham-diem", "tong-ket-thang"].includes(page)) page = "to-2";
    team = 1;
    summary = viewer ? week() : Competition.summarize(week());
    monthly = page === "tong-ket-thang" ? Month.summary(data,Month.indexFor(data.selected),!viewer) : null;
    const searching = document.activeElement?.id;
    $("#sidebar").innerHTML = Views.sidebar(summary.teams,page,dark,user.role);
    $("#toolbar").innerHTML = Views.header(data,dark,user,monthly?.index);
    let content;
    if (monthly) content = MonthView.render(monthly,data,viewer,monthTeam,monthQuery);
    else if (page==="phan-quyen") content = Roles.accounts(users,user);
    else if (page==="cham-diem") content = Roles.scorer(summary,1,keyword);
    else if (viewer) content = Roles.viewer(week(),metric,team,violationTeam,violationQuery);
    else if (team >= 0) content = Views.detail(summary.teams[team],!Client.offline,admin);
    else content = Views.dashboard(summary,metric,!Client.offline);
    $("#main").innerHTML = content;
    if (["search","month-search","violation-search"].includes(searching)) document.getElementById(searching)?.focus({preventScroll:true});
    document.title = $("h1").textContent + (monthly ? "" : " · Tuần " + weekNumber()) + " | Sổ Thi Đua";
  }
  async function refresh() {
    if (!user || busy || checking || document.hidden) { refreshPending = true; return; }
    refreshPending = false;
    const before = revision, id = user.id;
    checking = true;
    try {
      const result = await Client.request({op:"session",revision});
      if (id!==user?.id || before!==revision || busy) return;
      if (result.user && result.user.id!==id) {
        clearSession();
        receive(result,true);
        toast("Phiên đã kết thúc. Bạn đang xem kết quả theo tổ.");
        return;
      }
      warn();
      if (!result.unchanged) {
        if (dialog.open) refreshPending = true;
        else receive(result);
      }
    } catch {
      if (user?.id===id) warn("Mất kết nối. Dữ liệu hiển thị có thể chưa cập nhật.");
    } finally {
      checking = false;
      if (refreshPending && !dialog.open && !busy && !document.hidden) setTimeout(refresh, 100);
    }
  }
  async function change(payload, message, after) {
    if (busy) return;
    busy = true;
    dialog.querySelectorAll("button").forEach(b=>b.disabled=true);
    try {
      const result = await Client.request({week:data.selected, revision,...payload});
      dialog.close();
      receive(result,false,["new-week","import"].includes(payload.op));
      if (message) toast(message);
      after?.();
    } catch(error) {
      if (error.status===401) {
        clearSession();
        await boot();
        toast(error.message,true);
      }
      else if (error.status===409) {
        dialog.close();
        toast(error.message,true);
        setTimeout(refresh,0);
      } else showError(error);
    } finally {
      busy=false;
      dialog.querySelectorAll("button").forEach(b=>b.disabled=false);
    }
  }

  function newWeek() {
    const n = data.weeks.length;
    open(Dialogs.confirm("Thêm Tuần " + (n+1) + "?",
      "Giữ danh sách thành viên của Tuần " + n + " và đặt lại điểm của mỗi tổ, mỗi thành viên về 100. Dữ liệu các tuần trước vẫn được giữ nguyên.",
      "Thêm tuần mới", false), () => change({op:"new-week"}, "Đã tạo Tuần " + (n+1),()=>window.scrollTo(0,0)));
  }
  function showHistory() {
    if (user.role==="viewer") {
      const {team, pos} = personRef;
      const records = week().violations.filter(r=>r.team===team && r.position===pos).reverse();
      if (!records.length) return;
      const total = records.reduce((sum,r)=>sum+r.points,0);
      const member = {name:records[0].name, records, total, weekly:Competition.weeklyScore(total)};
      open(Dialogs.history(member, team, weekNumber(), false));
      return;
    }
    open(Dialogs.history(currentMember(), personRef.team, weekNumber(), user.role==="admin"));
  }
  function deleteRecord(id) {
    const member = currentMember();
    const record = member.records.find(r => r.id === id);
    if (!record) return;
    open(Dialogs.confirm("Xóa lần trừ điểm?",
      `${member.name} · -${record.points}đ · ${record.reason} · ${Competition.displayDate(record.date)}`, "Xóa"),
      () => change({op:"delete-record", ...personRef,id},"",showHistory));
    dialog.querySelector(".dialog-foot [data-action]").dataset.action = "history";
  }
  function editMember(adding) {
    const member = adding ? null : currentMember();
    open(Dialogs.edit(member, team, weekNumber()), () => {
      const name = $("#member-name").value.trim().replace(/\s+/g, " ");
      if (!name) return invalid($("#member-name"), "Vui lòng nhập tên thành viên.");
      change({op:adding ? "add" : "edit", team, pos:personRef?.pos, name}, adding ? "Đã thêm " + name : "Đã cập nhật tên thành viên");
    });
    $("#member-name").select();
  }
  function removeMember() {
    const {name, records} = currentMember();
    open(Dialogs.confirm("Xóa thành viên?",
      `Xóa ${name} và ${records.length} lần trừ điểm của bạn này khỏi Tổ ${team+1} trong Tuần ${weekNumber()}? Các tuần khác không bị ảnh hưởng.`, "Xóa thành viên"),
      () => change({op:"remove",...personRef},"Đã xóa thành viên khỏi tuần này"));
  }
  function invalid(field, text) {
    field.setCustomValidity(text);
    field.reportValidity();
  }
  function markChoice(selector, chosen) {
    dialog.querySelectorAll(selector).forEach(button => button.setAttribute("aria-pressed", button === chosen));
  }
  function deduct() {
    open(Dialogs.deduct(currentMember(), personRef.team, weekNumber()), () => {
      const points = Math.abs(Number(dialog.querySelector('[data-amount][aria-pressed="true"]')?.dataset.amount || $("#amount").value));
      const reason = $("#reason").value.trim().replace(/\s+/g, " ");
      if (!Number.isInteger(points) || points < 1 || points > Competition.maxPoints) return invalid($("#amount"), "Nhập số điểm nguyên khác 0.");
      if (!reason) return invalid($("#reason"), "Hãy chọn hoặc nhập lý do.");
      change({op:"deduct",...personRef,points,reason,date:$("#entry-date").value},`Đã trừ ${points} điểm của ${currentMember().name}`);
    });
  }

  function editAccount(id) {
    const target = account(id);
    open(Roles.editUser(target),()=> {
      const info = fields();
      if (info.role==="admin" && target?.role!=="admin" && !confirm("Cấp quyền Admin để quản lý toàn bộ lớp, dữ liệu và các tài khoản khác?")) return;
      change({...info,op:target ? "update-user" : "create-user",id},target ? "Đã cập nhật tài khoản" : "Đã tạo tài khoản");
    });
  }
  function deleteAccount(id) {
    open(Dialogs.confirm("Xóa tài khoản?", "Tài khoản " + account(id).email + " sẽ mất quyền truy cập. Các lượt đã ghi vẫn được giữ.", "Xóa"),
      ()=>change({op:"delete-user",id},"Đã xóa tài khoản"));
  }
  function changePassword() {
    open(Roles.password(),()=>{
      const {oldPassword,password,repeat} = fields();
      if (password !== repeat) return invalid($("#repeat"),"Hai mật khẩu chưa trùng khớp.");
      change({op:"password", oldPassword, password},"Đã đổi mật khẩu");
    });
  }
  async function logout() {
    busy=true;
    try {
      const result=await Client.request({op:"logout"});
      clearSession();
      receive(result,true);
      toast("Đã đăng xuất");
    } catch {
      clearSession();
      await boot();
      toast("Đã thoát trên máy này. Máy chủ chưa xác nhận kết thúc phiên.",true);
    } finally { busy=false; }
  }
  async function copyReport() {
    const text = monthly ? Month.report(monthly) : Competition.report(summary, weekNumber());
    try {
      await navigator.clipboard.writeText(text);
      toast("Đã sao chép báo cáo. Bạn có thể dán vào Zalo.");
    } catch {
      const tryCopy = () => {
        $("#report").select();
        try {
          if (document.execCommand("copy")) {
            dialog.close();
            toast("Đã sao chép báo cáo. Bạn có thể dán vào Zalo.");
          }
        } catch {
          // Giữ nguyên vùng chọn để sao chép thủ công.
        }
      };
      open(Dialogs.report(text), tryCopy);
      tryCopy();
    }
  }

  function exportData() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type: "application/json"}));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "so-thi-dua-" + Competition.dayKey() + ".json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
    dialog.close();
  }

  async function importFile() {
    const file = inputFile.files[0];
    if (!file) return;
    const error = $("#file-error");
    inputFile.value = "";
    try {
      const backup = Competition.readBackup(await file.text());
      if (!dialog.open || !error?.isConnected) return;
      open(Dialogs.confirm("Khôi phục dữ liệu?",
        `Tệp “${file.name}” chứa ${backup.weeks.length} tuần. Nhập tệp sẽ thay thế toàn bộ dữ liệu hiện tại.`, "Nhập JSON"), () => {

          change({op:"import",data:backup},"Đã khôi phục dữ liệu");
        });
    } catch {
      if (error) error.textContent = "Tệp không hợp lệ. Hãy chọn bản sao JSON đã xuất từ Sổ Thi Đua.";
    }
  }

  const commands = {
    "new-week": newWeek, report:copyReport, backup:()=>open(Dialogs.backup()), export:exportData,
    import:()=>inputFile.click(), deduct, history:showHistory, "delete-record": b=>deleteRecord(Number(b.dataset.id)),
    theme:()=>{
      dark=!dark;
      Client.set(THEME,dark?"dark":"light");
      document.documentElement.dataset.theme=dark?"dark":"light";
      render();
    },
    add:()=>editMember(true), edit:()=>editMember(false), remove:removeMember,
    manage:()=>open(Dialogs.manage(currentMember(),team,weekNumber())),
    close:()=>dialog.close(), records:()=>open(Dialogs.allRecords(summary,weekNumber())),
    reasons:()=>open(Dialogs.allReasons(team<0 ? summary : summary.teams[team],weekNumber())),
    account:()=>open(Roles.account(user)), login, logout, password:changePassword,
    "create-user":()=>editAccount(), "update-user":b=>editAccount(b.dataset.user),
    "delete-user":b=>deleteAccount(b.dataset.user)
  };
  document.addEventListener("click",event=>{
    const button=event.target.closest("button");
    if (!button || busy) return;
    const {action,pos,amount,reason,filter}=button.dataset;
    if (action==="show-pass") {
      const input=button.previousElementSibling;
      const visible=input.type==="password";
      input.type=visible?"text":"password";
      button.setAttribute("aria-pressed",visible);
      button.setAttribute("aria-label",visible?"Ẩn mật khẩu":"Hiện mật khẩu");
      return;
    }
    if (!user) return;
    if (filter!=null) {
      active=Number(filter);
      render();
      return;
    }
    if (pos!=null) personRef={team:Number(button.dataset.team ?? team),pos:Number(pos)};
    if (amount!=null) {
      markChoice("[data-amount]",button);
      $("#amount").value="";
      $("#amount").setCustomValidity("");
    }
    if (reason!=null) {
      markChoice("[data-reason]",button);
      $("#reason").value=Competition.reasons[reason];
      $("#reason").setCustomValidity("");
    }
    if (action) commands[action](button);
  });
  function filterViolations() {
    $("#violation-rows").innerHTML=Roles.violationRows(week(),team<0 ? violationTeam : team,violationQuery);
  }
  document.addEventListener("change",({target})=>{
    if (target.id==="violation-team") {
      violationTeam=Number(target.value);
      filterViolations();
    }
    if (target.id==="month-team") {
      monthTeam=Number(target.value);
      $("#month-rows").innerHTML=MonthView.memberRows(monthly,monthTeam,monthQuery);
    }
    if (target.id==="week" || target.id==="month") {
      data.selected=target.id==="month" ? Math.min(data.weeks.length,(Number(target.value)+1)*Month.span)-1 : Number(target.value);
      Client.set(weekKey(),data.selected);
      render();
      window.scrollTo(0,0);
    }
    if (target.id==="metric") {
      metric=target.value;
      $(".comparison").outerHTML=Views.chart(summary.teams,metric);
      $("#metric").focus({preventScroll:true});
    }
    if (target.id==="role") $("#permission-note").textContent=Roles.descriptions[target.value];
  });
  document.addEventListener("input",({target})=>{
    target.setCustomValidity("");
    if (target.id==="amount") markChoice("[data-amount]",null);
    if (target.id==="reason") markChoice("[data-reason]",null);
    if (target.id==="violation-search") {
      violationQuery=target.value;
      filterViolations();
    }
    if (target.id==="month-search") {
      monthQuery=target.value;
      $("#month-rows").innerHTML=MonthView.memberRows(monthly,monthTeam,monthQuery);
    }
    if (target.id==="search") {
      keyword=target.value;
      $("#score-list").innerHTML=Roles.scorerRows(summary,1,keyword);
    }
  });
  dialog.addEventListener("submit",event=>{
    event.preventDefault();
    if (!busy) onSave?.();
  });
  dialog.addEventListener("cancel",event=>{if (busy) event.preventDefault();});
  dialog.addEventListener("click",event=>{if (!busy && event.target===dialog) dialog.close();});
  dialog.addEventListener("close",()=>{
    if (!dialog.open) {dialog.innerHTML=""; onSave=null;}
  });
  inputFile.addEventListener("change",importFile);
  window.addEventListener("hashchange",()=>{
    if (!user) return;
    dialog.close();
    $("#toast").classList.remove("visible");
    violationTeam=-1; violationQuery="";
    render();
    window.scrollTo(0,0);
  });
  async function boot() {
    document.documentElement.dataset.theme=dark?"dark":"light";
    try {
      const result=await Client.request({op:"session"});
      receive(result,true);
    } catch(error) {
      $("#entry").innerHTML='<div class="empty"><p></p><button class="btn">Thử lại</button></div>';
      $("#entry p").textContent=error.message;
      $("#entry button").onclick=boot;
    }
  }
  dialog.addEventListener("close", () => { if (refreshPending) setTimeout(refresh,0); });
  Client.subscribe(() => { refreshPending = true; refresh(); });
  setInterval(refresh,10000);
  document.addEventListener("visibilitychange",refresh);
  boot();
})();
