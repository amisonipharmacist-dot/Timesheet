
import { useState, useEffect, useCallback, createContext, useContext } from "react";

// ─────────────────────────────────────────────
// CONSTANTS & HELPERS
// ─────────────────────────────────────────────
const STORAGE_KEYS = { USERS: "ts_users", ENTRIES: "ts_entries", SESSION: "ts_session" };

const PROJECTS = ["Alpha Portal", "Beta Platform", "Client Dashboard", "DevOps Pipeline", "Internal Tools", "Mobile App", "R&D Research"];
const STATUSES = { PENDING: "pending", APPROVED: "approved", REJECTED: "rejected" };

const fmtDate = (d) => new Date(d).toISOString().slice(0, 10);
const today = () => fmtDate(Date.now());
const weekStart = (dateStr) => {
  const d = new Date(dateStr);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  return fmtDate(new Date(d.setDate(diff)));
};
const addDays = (dateStr, n) => {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + n);
  return fmtDate(d);
};
const formatDate = (dateStr) => new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const dayName = (dateStr) => new Date(dateStr).toLocaleDateString("en-US", { weekday: "short" });

// ─────────────────────────────────────────────
// FAKE DB LAYER (simulates Node/MongoDB backend)
// ─────────────────────────────────────────────
const DB = {
  getUsers: () => JSON.parse(localStorage.getItem(STORAGE_KEYS.USERS) || "[]"),
  saveUsers: (u) => localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(u)),
  getEntries: () => JSON.parse(localStorage.getItem(STORAGE_KEYS.ENTRIES) || "[]"),
  saveEntries: (e) => localStorage.setItem(STORAGE_KEYS.ENTRIES, JSON.stringify(e)),
  getSession: () => JSON.parse(localStorage.getItem(STORAGE_KEYS.SESSION) || "null"),
  saveSession: (s) => localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(s)),
  clearSession: () => localStorage.removeItem(STORAGE_KEYS.SESSION),
};

const seedData = () => {
  if (DB.getUsers().length) return;
  const users = [
    { id: "u1", name: "Alice Admin", email: "admin@co.com", password: "admin123", role: "admin", avatar: "AA", joinedAt: "2024-01-01" },
    { id: "u2", name: "Bob Smith", email: "bob@co.com", password: "pass123", role: "employee", avatar: "BS", joinedAt: "2024-02-15" },
    { id: "u3", name: "Carol White", email: "carol@co.com", password: "pass123", role: "employee", avatar: "CW", joinedAt: "2024-03-01" },
  ];
  DB.saveUsers(users);
  const mon = weekStart(today());
  const entries = [];
  let eid = 1;
  const taskNames = ["Feature development", "Bug fixes", "Code review", "Testing", "Documentation", "Team meeting"];
  ["u2", "u3"].forEach((uid) => {
    for (let w = 0; w < 3; w++) {
      for (let d = 0; d < 5; d++) {
        entries.push({
          id: `e${eid++}`, userId: uid,
          date: addDays(addDays(mon, -w * 7), d),
          project: PROJECTS[Math.floor(Math.random() * PROJECTS.length)],
          task: taskNames[Math.floor(Math.random() * taskNames.length)],
          hours: [2, 3, 4, 5, 6, 7, 8][Math.floor(Math.random() * 7)],
          status: w > 0 ? [STATUSES.APPROVED, STATUSES.REJECTED][Math.floor(Math.random() * 2)] : STATUSES.PENDING,
          note: "", createdAt: new Date().toISOString(),
        });
      }
    }
  });
  DB.saveEntries(entries);
};

// ─────────────────────────────────────────────
// AUTH CONTEXT
// ─────────────────────────────────────────────
const AuthCtx = createContext(null);
const useAuth = () => useContext(AuthCtx);

const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(DB.getSession);

  const login = (email, password) => {
    const u = DB.getUsers().find((x) => x.email === email && x.password === password);
    if (!u) throw new Error("Invalid email or password");
    DB.saveSession(u); setUser(u); return u;
  };

  const register = (name, email, password) => {
    const users = DB.getUsers();
    if (users.find((x) => x.email === email)) throw new Error("Email already registered");
    const u = { id: `u${Date.now()}`, name, email, password, role: "employee",
      avatar: name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2), joinedAt: today() };
    DB.saveUsers([...users, u]); DB.saveSession(u); setUser(u); return u;
  };

  const logout = () => { DB.clearSession(); setUser(null); };

  return <AuthCtx.Provider value={{ user, login, register, logout }}>{children}</AuthCtx.Provider>;
};

// ─────────────────────────────────────────────
// ENTRIES HOOK
// ─────────────────────────────────────────────
const useEntries = () => {
  const { user } = useAuth();
  const [entries, setEntries] = useState(DB.getEntries);

  const myEntries = user?.role === "admin" ? entries : entries.filter((e) => e.userId === user?.id);

  const addEntry = (data) => {
    const dayTotal = entries.filter((e) => e.userId === user.id && e.date === data.date).reduce((s, e) => s + e.hours, 0);
    if (dayTotal + data.hours > 24) throw new Error(`Adding ${data.hours}h exceeds 24h daily limit (current: ${dayTotal}h)`);
    const entry = { id: `e${Date.now()}`, userId: user.id, status: STATUSES.PENDING, createdAt: new Date().toISOString(), ...data };
    const updated = [...entries, entry];
    DB.saveEntries(updated); setEntries(updated); return entry;
  };

  const updateEntry = (id, data) => {
    const entry = entries.find((e) => e.id === id);
    const dayTotal = entries.filter((e) => e.userId === entry.userId && e.date === (data.date || entry.date) && e.id !== id).reduce((s, e) => s + e.hours, 0);
    if (dayTotal + (data.hours ?? entry.hours) > 24) throw new Error("Update would exceed 24h daily limit");
    const updated = entries.map((e) => (e.id === id ? { ...e, ...data } : e));
    DB.saveEntries(updated); setEntries(updated);
  };

  const deleteEntry = (id) => {
    const updated = entries.filter((e) => e.id !== id);
    DB.saveEntries(updated); setEntries(updated);
  };

  const approveEntry = (id) => updateEntry(id, { status: STATUSES.APPROVED, note: "" });
  const rejectEntry = (id, note = "") => updateEntry(id, { status: STATUSES.REJECTED, note });

  return { entries: myEntries, allEntries: entries, addEntry, updateEntry, deleteEntry, approveEntry, rejectEntry };
};

// ─────────────────────────────────────────────
// SHARED UI COMPONENTS
// ─────────────────────────────────────────────
const Badge = ({ status }) => {
  const s = { pending: "bg-amber-100 text-amber-700 border-amber-200", approved: "bg-emerald-100 text-emerald-700 border-emerald-200", rejected: "bg-red-100 text-red-700 border-red-200" };
  return <span className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${s[status]}`}>{status.charAt(0).toUpperCase() + status.slice(1)}</span>;
};

const Avatar = ({ initials, size = "md" }) => {
  const sz = { sm: "w-7 h-7 text-xs", md: "w-9 h-9 text-sm", lg: "w-12 h-12 text-base" };
  return <div className={`${sz[size]} rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold flex-shrink-0`}>{initials}</div>;
};

const Modal = ({ open, onClose, title, children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-6 border-b border-slate-100">
          <h2 className="text-lg font-bold text-slate-800">{title}</h2>
          <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors">✕</button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
};

const Toast = ({ msg, type, onClose }) => {
  useEffect(() => { const t = setTimeout(onClose, 3500); return () => clearTimeout(t); }, [onClose]);
  const c = { success: "bg-emerald-500", error: "bg-red-500", info: "bg-indigo-500" };
  return (
    <div className={`fixed bottom-6 right-6 z-[100] flex items-center gap-3 px-5 py-3 rounded-xl text-white shadow-xl ${c[type]} animate-slide-up`}>
      <span className="text-sm font-medium">{msg}</span>
      <button onClick={onClose} className="opacity-70 hover:opacity-100 ml-2">✕</button>
    </div>
  );
};

// ─────────────────────────────────────────────
// ENTRY FORM COMPONENT
// ─────────────────────────────────────────────
const EntryForm = ({ initial, onSave, onCancel }) => {
  const [form, setForm] = useState({ date: today(), project: PROJECTS[0], task: "", hours: 8, ...initial });
  const [err, setErr] = useState("");
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = () => {
    if (!form.task.trim()) return setErr("Task description is required");
    if (form.hours <= 0 || form.hours > 24) return setErr("Hours must be between 0.5 and 24");
    setErr(""); onSave({ ...form, hours: parseFloat(form.hours) });
  };

  return (
    <div className="space-y-4">
      {err && <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg px-4 py-2">{err}</div>}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">Date</label>
          <input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">Hours</label>
          <input type="number" min="0.5" max="24" step="0.5" value={form.hours} onChange={(e) => set("hours", e.target.value)} className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
        </div>
      </div>
      <div>
        <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">Project</label>
        <select value={form.project} onChange={(e) => set("project", e.target.value)} className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white">
          {PROJECTS.map((p) => <option key={p}>{p}</option>)}
        </select>
      </div>
      <div>
        <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">Task Description</label>
        <textarea value={form.task} onChange={(e) => set("task", e.target.value)} rows={3} placeholder="What did you work on?" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none" />
      </div>
      <div className="flex gap-3 pt-2">
        <button onClick={submit} className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg py-2.5 text-sm font-semibold transition-colors">Save Entry</button>
        <button onClick={onCancel} className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg py-2.5 text-sm font-semibold transition-colors">Cancel</button>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────
// SIDEBAR NAVIGATION
// ─────────────────────────────────────────────
const navItems = [
  { id: "dashboard", label: "Dashboard", icon: "◼" },
  { id: "timesheet", label: "My Timesheet", icon: "📋" },
  { id: "weekly", label: "Weekly View", icon: "📅" },
  { id: "reports", label: "Reports", icon: "📊" },
];

const Sidebar = ({ page, setPage, collapsed, setCollapsed }) => {
  const { user, logout } = useAuth();
  const items = user?.role === "admin" ? [...navItems, { id: "admin", label: "Admin Panel", icon: "🛡" }] : navItems;

  return (
    <aside className={`${collapsed ? "w-16" : "w-60"} bg-slate-900 text-white flex flex-col transition-all duration-300 flex-shrink-0 h-screen sticky top-0`}>
      <div className="flex items-center gap-3 px-4 py-5 border-b border-slate-700">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center font-black text-sm flex-shrink-0">T</div>
        {!collapsed && <span className="font-bold text-lg tracking-tight">TimeTrack</span>}
        <button onClick={() => setCollapsed(!collapsed)} className="ml-auto text-slate-400 hover:text-white text-xs transition-colors">{collapsed ? "▶" : "◀"}</button>
      </div>
      <nav className="flex-1 px-2 py-4 space-y-1">
        {items.map((item) => (
          <button key={item.id} onClick={() => setPage(item.id)} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${page === item.id ? "bg-indigo-600 text-white" : "text-slate-300 hover:bg-slate-800 hover:text-white"}`}>
            <span className="text-base flex-shrink-0">{item.icon}</span>
            {!collapsed && <span>{item.label}</span>}
          </button>
        ))}
      </nav>
      <div className="border-t border-slate-700 p-3">
        <div className="flex items-center gap-3">
          <Avatar initials={user?.avatar} size="sm" />
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">{user?.name}</p>
              <p className="text-xs text-slate-400 capitalize">{user?.role}</p>
            </div>
          )}
          {!collapsed && (
            <button onClick={logout} title="Logout" className="text-slate-400 hover:text-red-400 text-lg transition-colors">⏏</button>
          )}
        </div>
      </div>
    </aside>
  );
};

// ─────────────────────────────────────────────
// DASHBOARD PAGE
// ─────────────────────────────────────────────
const DashboardPage = ({ setPage }) => {
  const { user } = useAuth();
  const { entries } = useEntries();

  const thisWeekStart = weekStart(today());
  const thisWeekEntries = entries.filter((e) => e.userId === user.id && e.date >= thisWeekStart && e.date <= addDays(thisWeekStart, 6));
  const totalHoursWeek = thisWeekEntries.reduce((s, e) => s + e.hours, 0);
  const pending = entries.filter((e) => e.userId === user.id && e.status === STATUSES.PENDING).length;
  const approved = entries.filter((e) => e.userId === user.id && e.status === STATUSES.APPROVED).length;
  const uniqueProjects = [...new Set(entries.filter((e) => e.userId === user.id).map((e) => e.project))].length;
  const recentEntries = [...entries].filter((e) => e.userId === user.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);

  const stats = [
    { label: "Hours This Week", value: totalHoursWeek, unit: "hrs", color: "from-indigo-500 to-indigo-600", icon: "⏱" },
    { label: "Pending Entries", value: pending, unit: "", color: "from-amber-500 to-orange-500", icon: "⏳" },
    { label: "Approved Entries", value: approved, unit: "", color: "from-emerald-500 to-teal-500", icon: "✓" },
    { label: "Projects Tracked", value: uniqueProjects, unit: "", color: "from-purple-500 to-violet-600", icon: "📁" },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Good {new Date().getHours() < 12 ? "morning" : "afternoon"}, {user?.name.split(" ")[0]} 👋</h1>
        <p className="text-slate-500 mt-1 text-sm">Here's your time tracking overview for this week.</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
            <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${s.color} flex items-center justify-center text-white text-lg mb-3`}>{s.icon}</div>
            <p className="text-3xl font-bold text-slate-800">{s.value}<span className="text-base font-medium text-slate-400 ml-1">{s.unit}</span></p>
            <p className="text-xs text-slate-500 mt-1 font-medium">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Weekly bar chart */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
        <h2 className="font-bold text-slate-800 mb-5">This Week's Hours</h2>
        <div className="flex items-end gap-3 h-28">
          {Array.from({ length: 7 }).map((_, i) => {
            const d = addDays(thisWeekStart, i);
            const hrs = thisWeekEntries.filter((e) => e.date === d).reduce((s, e) => s + e.hours, 0);
            const pct = Math.min(100, (hrs / 10) * 100);
            const isToday = d === today();
            return (
              <div key={d} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-xs font-bold text-slate-600">{hrs > 0 ? `${hrs}h` : ""}</span>
                <div className="w-full bg-slate-100 rounded-lg relative overflow-hidden flex-1 min-h-4">
                  <div className={`absolute bottom-0 left-0 right-0 rounded-lg transition-all ${isToday ? "bg-indigo-500" : "bg-indigo-200"}`} style={{ height: `${pct}%` }} />
                </div>
                <span className={`text-xs font-medium ${isToday ? "text-indigo-600" : "text-slate-400"}`}>{dayName(d)}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent entries */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100">
        <div className="flex items-center justify-between p-6 border-b border-slate-50">
          <h2 className="font-bold text-slate-800">Recent Entries</h2>
          <button onClick={() => setPage("timesheet")} className="text-indigo-600 text-sm font-medium hover:underline">View all →</button>
        </div>
        {recentEntries.length === 0 ? (
          <div className="p-10 text-center text-slate-400 text-sm">No entries yet. Start logging your time!</div>
        ) : (
          <div className="divide-y divide-slate-50">
            {recentEntries.map((e) => (
              <div key={e.id} className="flex items-center gap-4 px-6 py-4">
                <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 font-bold text-sm flex-shrink-0">{e.hours}h</div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-700 truncate">{e.task}</p>
                  <p className="text-xs text-slate-400">{e.project} · {formatDate(e.date)}</p>
                </div>
                <Badge status={e.status} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────
// TIMESHEET PAGE
// ─────────────────────────────────────────────
const TimesheetPage = () => {
  const { user } = useAuth();
  const { entries, addEntry, updateEntry, deleteEntry } = useEntries();
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState(null);
  const [filter, setFilter] = useState({ project: "", status: "" });

  const myEntries = entries.filter((e) => e.userId === user.id);
  const filtered = myEntries.filter((e) => (!filter.project || e.project === filter.project) && (!filter.status || e.status === filter.status))
    .sort((a, b) => b.date.localeCompare(a.date));

  const showToast = (msg, type = "success") => setToast({ msg, type });

  const handleAdd = (data) => {
    try { addEntry(data); setModal(null); showToast("Entry added successfully!"); }
    catch (e) { showToast(e.message, "error"); }
  };

  const handleEdit = (data) => {
    try { updateEntry(modal.entry.id, data); setModal(null); showToast("Entry updated!"); }
    catch (e) { showToast(e.message, "error"); }
  };

  const handleDelete = (id) => {
    if (confirm("Delete this entry?")) { deleteEntry(id); showToast("Entry deleted", "info"); }
  };

  return (
    <div className="space-y-6">
      {toast && <Toast msg={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">My Timesheet</h1>
          <p className="text-slate-500 text-sm mt-0.5">{filtered.length} entries</p>
        </div>
        <button onClick={() => setModal("add")} className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors shadow-sm">+ New Entry</button>
      </div>

      <div className="flex gap-3 flex-wrap items-center">
        <select value={filter.project} onChange={(e) => setFilter((f) => ({ ...f, project: e.target.value }))} className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-300">
          <option value="">All Projects</option>
          {PROJECTS.map((p) => <option key={p}>{p}</option>)}
        </select>
        <select value={filter.status} onChange={(e) => setFilter((f) => ({ ...f, status: e.target.value }))} className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-300">
          <option value="">All Statuses</option>
          {Object.values(STATUSES).map((s) => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
        </select>
        {(filter.project || filter.status) && <button onClick={() => setFilter({ project: "", status: "" })} className="text-sm text-indigo-600 hover:underline">Clear</button>}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-16 text-center">
            <div className="text-4xl mb-3">📋</div>
            <p className="text-slate-500 font-medium">No entries found</p>
            <p className="text-slate-400 text-sm mt-1">Click "New Entry" to start tracking your time.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 text-left">
                  {["Date", "Project", "Task", "Hours", "Status", "Actions"].map((h) => (
                    <th key={h} className="px-5 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filtered.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-5 py-4 text-sm text-slate-600 whitespace-nowrap">{formatDate(e.date)}</td>
                    <td className="px-5 py-4"><span className="bg-indigo-50 text-indigo-700 text-xs font-medium px-2.5 py-1 rounded-full whitespace-nowrap">{e.project}</span></td>
                    <td className="px-5 py-4 text-sm text-slate-700 max-w-xs truncate">{e.task}</td>
                    <td className="px-5 py-4"><span className="font-bold text-slate-800">{e.hours}</span><span className="text-slate-400 text-xs ml-1">h</span></td>
                    <td className="px-5 py-4"><Badge status={e.status} /></td>
                    <td className="px-5 py-4">
                      {e.status === STATUSES.PENDING ? (
                        <div className="flex gap-2">
                          <button onClick={() => setModal({ entry: e })} className="text-xs text-indigo-600 hover:text-indigo-800 font-medium transition-colors">Edit</button>
                          <button onClick={() => handleDelete(e.id)} className="text-xs text-red-500 hover:text-red-700 font-medium transition-colors">Delete</button>
                        </div>
                      ) : <span className="text-xs text-slate-300">Locked</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modal === "add"} onClose={() => setModal(null)} title="New Time Entry">
        <EntryForm onSave={handleAdd} onCancel={() => setModal(null)} />
      </Modal>
      <Modal open={!!modal?.entry} onClose={() => setModal(null)} title="Edit Time Entry">
        {modal?.entry && <EntryForm initial={modal.entry} onSave={handleEdit} onCancel={() => setModal(null)} />}
      </Modal>
    </div>
  );
};

// ─────────────────────────────────────────────
// WEEKLY VIEW PAGE
// ─────────────────────────────────────────────
const WeeklyPage = () => {
  const { user } = useAuth();
  const { entries } = useEntries();
  const [weekOffset, setWeekOffset] = useState(0);

  const baseDate = addDays(weekStart(today()), weekOffset * 7);
  const weekDays = Array.from({ length: 7 }).map((_, i) => addDays(baseDate, i));
  const myEntries = entries.filter((e) => e.userId === user.id);
  const weekEntries = myEntries.filter((e) => e.date >= baseDate && e.date <= addDays(baseDate, 6));
  const dayEntries = (d) => weekEntries.filter((e) => e.date === d);
  const dayHours = (d) => dayEntries(d).reduce((s, e) => s + e.hours, 0);
  const totalHours = weekEntries.reduce((s, e) => s + e.hours, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Weekly View</h1>
          <p className="text-slate-500 text-sm mt-0.5">{formatDate(baseDate)} – {formatDate(addDays(baseDate, 6))}</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setWeekOffset((o) => o - 1)} className="w-9 h-9 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50 transition-colors">‹</button>
          <button onClick={() => setWeekOffset(0)} className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50 transition-colors">Today</button>
          <button onClick={() => setWeekOffset((o) => o + 1)} className="w-9 h-9 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50 transition-colors">›</button>
        </div>
      </div>

      {/* Header card */}
      <div className="bg-gradient-to-r from-indigo-600 to-purple-600 rounded-2xl p-6 text-white">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-indigo-200 text-sm font-medium">Total Hours</p>
            <p className="text-5xl font-black mt-1">{totalHours}<span className="text-2xl font-light ml-2">hrs</span></p>
          </div>
          <div className="text-right">
            <p className="text-indigo-200 text-sm">Target: 40 hrs</p>
            <p className="text-3xl font-bold mt-1">{Math.round((totalHours / 40) * 100)}%</p>
            <div className="w-32 h-2 bg-white/30 rounded-full mt-2">
              <div className="h-2 bg-white rounded-full" style={{ width: `${Math.min(100, (totalHours / 40) * 100)}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Day columns */}
      <div className="grid grid-cols-7 gap-2">
        {weekDays.map((d) => {
          const isToday = d === today();
          const hrs = dayHours(d);
          const ents = dayEntries(d);
          return (
            <div key={d} className={`rounded-2xl p-3 border ${isToday ? "border-indigo-300 bg-indigo-50" : "border-slate-100 bg-white"} shadow-sm text-center`}>
              <div className={`text-xs font-bold mb-1 ${isToday ? "text-indigo-600" : "text-slate-400"}`}>{dayName(d)}</div>
              <div className={`text-sm font-bold mb-2 ${isToday ? "text-indigo-800" : "text-slate-700"}`}>{new Date(d).getDate()}</div>
              <div className={`text-xl font-black ${hrs >= 8 ? "text-emerald-600" : hrs > 0 ? "text-amber-600" : "text-slate-300"}`}>{hrs}<span className="text-xs font-medium">h</span></div>
              <div className="mt-2 space-y-1">
                {ents.slice(0, 3).map((e) => <div key={e.id} className="w-full h-1 rounded-full bg-indigo-300" />)}
                {ents.length > 3 && <div className="text-xs text-slate-400">+{ents.length - 3}</div>}
              </div>
            </div>
          );
        })}
      </div>

      {/* Day detail cards */}
      {weekDays.filter((d) => dayEntries(d).length > 0).map((d) => (
        <div key={d} className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className={`flex items-center justify-between px-6 py-4 border-b border-slate-50 ${d === today() ? "bg-indigo-50" : "bg-slate-50/50"}`}>
            <h3 className="font-bold text-slate-800">{dayName(d)}, {formatDate(d)}</h3>
            <span className="font-bold text-indigo-600">{dayHours(d)}h total</span>
          </div>
          <div className="divide-y divide-slate-50">
            {dayEntries(d).map((e) => (
              <div key={e.id} className="flex items-center gap-4 px-6 py-3">
                <span className="font-bold text-slate-700 text-sm w-10">{e.hours}h</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-700 truncate">{e.task}</p>
                  <p className="text-xs text-slate-400">{e.project}</p>
                </div>
                <Badge status={e.status} />
              </div>
            ))}
          </div>
        </div>
      ))}

      {weekEntries.length === 0 && (
        <div className="bg-white rounded-2xl p-16 text-center shadow-sm border border-slate-100">
          <div className="text-4xl mb-3">📅</div>
          <p className="text-slate-500 font-medium">No entries for this week</p>
          <p className="text-slate-400 text-sm">Go to "My Timesheet" to add entries.</p>
        </div>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────
// REPORTS PAGE
// ─────────────────────────────────────────────
const ReportsPage = () => {
  const { user } = useAuth();
  const { entries } = useEntries();
  const [period, setPeriod] = useState("weekly");
  const [toast, setToast] = useState(null);

  const myEntries = entries.filter((e) => e.userId === user.id);

  const grouped = {};
  myEntries.forEach((e) => {
    const key = period === "weekly" ? weekStart(e.date) : e.date.slice(0, 7);
    if (!grouped[key]) grouped[key] = { entries: [], hours: 0 };
    grouped[key].entries.push(e); grouped[key].hours += e.hours;
  });
  const sortedKeys = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

  const exportCSV = () => {
    const rows = [["Date", "Project", "Task", "Hours", "Status"]];
    [...myEntries].sort((a, b) => b.date.localeCompare(a.date)).forEach((e) => rows.push([e.date, e.project, `"${e.task}"`, e.hours, e.status]));
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `timesheet_${today()}.csv`; a.click();
    URL.revokeObjectURL(url);
    setToast({ msg: "CSV exported successfully!", type: "success" });
  };

  return (
    <div className="space-y-6">
      {toast && <Toast msg={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Reports</h1>
          <p className="text-slate-500 text-sm mt-0.5">Summary of your logged hours</p>
        </div>
        <button onClick={exportCSV} className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm">↓ Export CSV</button>
      </div>

      <div className="flex gap-2">
        {["weekly", "monthly"].map((p) => (
          <button key={p} onClick={() => setPeriod(p)} className={`px-5 py-2 rounded-lg text-sm font-semibold transition-colors ${period === p ? "bg-indigo-600 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
            {p.charAt(0).toUpperCase() + p.slice(1)}
          </button>
        ))}
      </div>

      {sortedKeys.length === 0 ? (
        <div className="bg-white rounded-2xl p-16 text-center shadow-sm border border-slate-100">
          <div className="text-4xl mb-3">📊</div><p className="text-slate-500 font-medium">No data to display</p>
        </div>
      ) : sortedKeys.map((key) => {
        const { entries: grp, hours } = grouped[key];
        const label = period === "weekly"
          ? `Week of ${formatDate(key)}`
          : new Date(key + "-01").toLocaleDateString("en-US", { month: "long", year: "numeric" });
        const byProject = {};
        grp.forEach((e) => { byProject[e.project] = (byProject[e.project] || 0) + e.hours; });

        return (
          <div key={key} className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-50 bg-slate-50/50">
              <h3 className="font-bold text-slate-800">{label}</h3>
              <span className="text-indigo-600 font-bold text-xl">{hours}h</span>
            </div>
            <div className="p-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
                {Object.entries(byProject).sort((a, b) => b[1] - a[1]).map(([proj, hrs]) => (
                  <div key={proj} className="bg-slate-50 rounded-xl p-3">
                    <p className="text-xs text-slate-500 font-medium truncate">{proj}</p>
                    <p className="text-xl font-bold text-slate-800 mt-0.5">{hrs}<span className="text-sm font-normal text-slate-400">h</span></p>
                    <div className="h-1.5 bg-slate-200 rounded-full mt-2">
                      <div className="h-1.5 bg-indigo-400 rounded-full" style={{ width: `${(hrs / hours) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-400">{grp.length} entries · {grp.filter((e) => e.status === STATUSES.APPROVED).length} approved · {grp.filter((e) => e.status === STATUSES.PENDING).length} pending</p>
            </div>
          </div>
        );
      })}
    </div>
  );
};

// ─────────────────────────────────────────────
// ADMIN PAGE
// ─────────────────────────────────────────────
const AdminPage = () => {
  const { allEntries, approveEntry, rejectEntry } = useEntries();
  const [filter, setFilter] = useState({ user: "", status: "", dateFrom: "", dateTo: "" });
  const [toast, setToast] = useState(null);
  const [rejectModal, setRejectModal] = useState(null);
  const [rejectNote, setRejectNote] = useState("");

  const users = DB.getUsers().filter((u) => u.role === "employee");
  const getUserName = (id) => DB.getUsers().find((u) => u.id === id)?.name || "Unknown";
  const getUserAvatar = (id) => DB.getUsers().find((u) => u.id === id)?.avatar || "??";

  const filtered = allEntries.filter((e) =>
    (!filter.user || e.userId === filter.user) &&
    (!filter.status || e.status === filter.status) &&
    (!filter.dateFrom || e.date >= filter.dateFrom) &&
    (!filter.dateTo || e.date <= filter.dateTo)
  ).sort((a, b) => b.date.localeCompare(a.date));

  const handleApprove = (id) => { approveEntry(id); setToast({ msg: "Entry approved!", type: "success" }); };
  const handleReject = () => { rejectEntry(rejectModal, rejectNote); setRejectModal(null); setRejectNote(""); setToast({ msg: "Entry rejected", type: "info" }); };

  const pendingCount = allEntries.filter((e) => e.status === STATUSES.PENDING).length;

  return (
    <div className="space-y-6">
      {toast && <Toast msg={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Admin Panel</h1>
        <p className="text-slate-500 text-sm mt-0.5">{pendingCount} entries awaiting review</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Pending Review", count: allEntries.filter((e) => e.status === STATUSES.PENDING).length, cls: "border-amber-300 bg-amber-50 text-amber-700" },
          { label: "Approved", count: allEntries.filter((e) => e.status === STATUSES.APPROVED).length, cls: "border-emerald-300 bg-emerald-50 text-emerald-700" },
          { label: "Rejected", count: allEntries.filter((e) => e.status === STATUSES.REJECTED).length, cls: "border-red-300 bg-red-50 text-red-700" },
        ].map((s) => (
          <div key={s.label} className={`rounded-2xl border p-5 ${s.cls}`}>
            <p className="text-4xl font-black">{s.count}</p>
            <p className="text-sm font-semibold mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
        <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-3">Filters</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <select value={filter.user} onChange={(e) => setFilter((f) => ({ ...f, user: e.target.value }))} className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-300">
            <option value="">All Users</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <select value={filter.status} onChange={(e) => setFilter((f) => ({ ...f, status: e.target.value }))} className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-300">
            <option value="">All Statuses</option>
            {Object.values(STATUSES).map((s) => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
          </select>
          <input type="date" value={filter.dateFrom} onChange={(e) => setFilter((f) => ({ ...f, dateFrom: e.target.value }))} className="border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
          <input type="date" value={filter.dateTo} onChange={(e) => setFilter((f) => ({ ...f, dateTo: e.target.value }))} className="border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
        </div>
        {(filter.user || filter.status || filter.dateFrom || filter.dateTo) && (
          <button onClick={() => setFilter({ user: "", status: "", dateFrom: "", dateTo: "" })} className="mt-2 text-sm text-indigo-600 hover:underline">Clear all</button>
        )}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-50 bg-slate-50/50 text-sm font-medium text-slate-600">{filtered.length} entries</div>
        {filtered.length === 0 ? (
          <div className="p-16 text-center text-slate-400">No entries match the filters</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 text-left">
                  {["Employee", "Date", "Project", "Task", "Hours", "Status", "Actions"].map((h) => (
                    <th key={h} className="px-5 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filtered.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <Avatar initials={getUserAvatar(e.userId)} size="sm" />
                        <span className="text-sm font-medium text-slate-700 whitespace-nowrap">{getUserName(e.userId)}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-sm text-slate-600 whitespace-nowrap">{formatDate(e.date)}</td>
                    <td className="px-5 py-4"><span className="bg-indigo-50 text-indigo-700 text-xs font-medium px-2.5 py-1 rounded-full whitespace-nowrap">{e.project}</span></td>
                    <td className="px-5 py-4 text-sm text-slate-700 max-w-xs truncate">{e.task}</td>
                    <td className="px-5 py-4"><span className="font-bold text-slate-800">{e.hours}</span><span className="text-slate-400 text-xs ml-1">h</span></td>
                    <td className="px-5 py-4">
                      <Badge status={e.status} />
                      {e.note && <p className="text-xs text-red-500 mt-1 max-w-xs truncate">{e.note}</p>}
                    </td>
                    <td className="px-5 py-4">
                      {e.status === STATUSES.PENDING ? (
                        <div className="flex gap-2">
                          <button onClick={() => handleApprove(e.id)} className="text-xs bg-emerald-100 text-emerald-700 hover:bg-emerald-200 font-semibold px-3 py-1 rounded-full transition-colors">Approve</button>
                          <button onClick={() => setRejectModal(e.id)} className="text-xs bg-red-100 text-red-600 hover:bg-red-200 font-semibold px-3 py-1 rounded-full transition-colors">Reject</button>
                        </div>
                      ) : <span className="text-xs text-slate-300">Done</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={!!rejectModal} onClose={() => setRejectModal(null)} title="Reject Entry">
        <div className="space-y-4">
          <p className="text-sm text-slate-600">Optionally provide a reason for rejection:</p>
          <textarea value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} rows={3} placeholder="Reason (optional)..." className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-300 resize-none" />
          <div className="flex gap-3">
            <button onClick={handleReject} className="flex-1 bg-red-600 hover:bg-red-700 text-white rounded-lg py-2.5 text-sm font-semibold transition-colors">Confirm Rejection</button>
            <button onClick={() => setRejectModal(null)} className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg py-2.5 text-sm font-semibold transition-colors">Cancel</button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

// ─────────────────────────────────────────────
// AUTH PAGES
// ─────────────────────────────────────────────
const LoginPage = ({ switchToRegister }) => {
  const { login } = useAuth();
  const [form, setForm] = useState({ email: "admin@co.com", password: "admin123" });
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = () => {
    setLoading(true); setErr("");
    try { login(form.email, form.password); }
    catch (e) { setErr(e.message); setLoading(false); }
  };

  const demoLogins = [
    { label: "Admin", email: "admin@co.com", password: "admin123" },
    { label: "Bob (Employee)", email: "bob@co.com", password: "pass123" },
    { label: "Carol (Employee)", email: "carol@co.com", password: "pass123" },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center font-black text-3xl text-white mx-auto mb-4 shadow-xl shadow-indigo-500/30">T</div>
          <h1 className="text-3xl font-black text-white tracking-tight">TimeTrack</h1>
          <p className="text-indigo-300 mt-2">Track time. Stay productive.</p>
        </div>
        <div className="bg-white/10 backdrop-blur-xl rounded-3xl p-8 border border-white/20 shadow-2xl">
          {err && <div className="bg-red-500/20 border border-red-500/30 text-red-200 text-sm rounded-xl px-4 py-3 mb-4">{err}</div>}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-indigo-200 mb-1.5 uppercase tracking-wide">Email</label>
              <input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} className="w-full bg-white/10 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-indigo-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" placeholder="your@email.com" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-indigo-200 mb-1.5 uppercase tracking-wide">Password</label>
              <input type="password" value={form.password} onChange={(e) => set("password", e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} className="w-full bg-white/10 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-indigo-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" placeholder="••••••••" />
            </div>
            <button onClick={submit} disabled={loading} className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-bold py-3.5 rounded-xl transition-all shadow-lg shadow-indigo-500/30 mt-2 disabled:opacity-60">
              {loading ? "Signing in..." : "Sign In →"}
            </button>
          </div>
          <div className="mt-6 pt-6 border-t border-white/10">
            <p className="text-xs text-indigo-300 text-center mb-3 uppercase tracking-wide font-medium">Quick Demo Access</p>
            <div className="grid grid-cols-3 gap-2">
              {demoLogins.map((d) => (
                <button key={d.label} onClick={() => { setForm({ email: d.email, password: d.password }); setTimeout(() => { try { login(d.email, d.password); } catch(e) { setErr(e.message); } }, 50); }} className="bg-white/5 hover:bg-white/15 border border-white/10 rounded-lg py-2.5 text-xs text-indigo-200 font-medium transition-colors">
                  {d.label}
                </button>
              ))}
            </div>
          </div>
          <p className="text-center text-sm text-indigo-300 mt-5">
            No account?{" "}
            <button onClick={switchToRegister} className="text-white font-semibold hover:underline">Register here</button>
          </p>
        </div>
      </div>
    </div>
  );
};

const RegisterPage = ({ switchToLogin }) => {
  const { register } = useAuth();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = () => {
    if (!form.name || !form.email || !form.password) return setErr("All fields are required");
    if (form.password.length < 6) return setErr("Password must be at least 6 characters");
    try { register(form.name, form.email, form.password); }
    catch (e) { setErr(e.message); }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center font-black text-3xl text-white mx-auto mb-4">T</div>
          <h1 className="text-3xl font-black text-white">Create Account</h1>
          <p className="text-indigo-300 mt-2">Join TimeTrack as an Employee</p>
        </div>
        <div className="bg-white/10 backdrop-blur-xl rounded-3xl p-8 border border-white/20">
          {err && <div className="bg-red-500/20 border border-red-500/30 text-red-200 text-sm rounded-xl px-4 py-3 mb-4">{err}</div>}
          <div className="space-y-4">
            {[["name", "Full Name", "text", "Jane Smith"], ["email", "Email", "email", "jane@company.com"], ["password", "Password", "password", "min 6 characters"]].map(([k, l, t, p]) => (
              <div key={k}>
                <label className="block text-xs font-semibold text-indigo-200 mb-1.5 uppercase tracking-wide">{l}</label>
                <input type={t} value={form[k]} onChange={(e) => set(k, e.target.value)} placeholder={p} onKeyDown={(e) => e.key === "Enter" && submit()} className="w-full bg-white/10 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-indigo-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
              </div>
            ))}
            <button onClick={submit} className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-bold py-3.5 rounded-xl transition-all mt-2">Create Account →</button>
          </div>
          <p className="text-center text-sm text-indigo-300 mt-5">
            Already have an account?{" "}
            <button onClick={switchToLogin} className="text-white font-semibold hover:underline">Sign in</button>
          </p>
        </div>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────
// APP SHELL
// ─────────────────────────────────────────────
const AppShell = () => {
  const [page, setPage] = useState("dashboard");
  const [collapsed, setCollapsed] = useState(false);

  const pages = {
    dashboard: <DashboardPage setPage={setPage} />,
    timesheet: <TimesheetPage />,
    weekly: <WeeklyPage />,
    reports: <ReportsPage />,
    admin: <AdminPage />,
  };

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden">
      <Sidebar page={page} setPage={setPage} collapsed={collapsed} setCollapsed={setCollapsed} />
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-5xl mx-auto p-6 lg:p-8">
          {pages[page] || pages.dashboard}
        </div>
      </main>
    </div>
  );
};

// ─────────────────────────────────────────────
// ROOT APP COMPONENT
// ─────────────────────────────────────────────
const Inner = () => {
  const { user } = useAuth();
  const [authPage, setAuthPage] = useState("login");
  if (!user) {
    return authPage === "login"
      ? <LoginPage switchToRegister={() => setAuthPage("register")} />
      : <RegisterPage switchToLogin={() => setAuthPage("login")} />;
  }
  return <AppShell />;
};

export default function App() {
  useEffect(() => { seedData(); }, []);
  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&display=swap');
        * { font-family: 'Plus Jakarta Sans', sans-serif; box-sizing: border-box; }
        @keyframes slide-up { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        .animate-slide-up { animation: slide-up 0.3s ease-out; }
        ::-webkit-scrollbar { width: 4px; height: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
      `}</style>
      <AuthProvider>
        <Inner />
      </AuthProvider>
    </>
  );
}
