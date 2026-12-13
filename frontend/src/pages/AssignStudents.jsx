import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api, { errText } from "../api";

export default function AssignStudents() {
  const { id } = useParams();
  const nav = useNavigate();
  const [students, setStudents] = useState([]);
  const [sel, setSel] = useState(new Set());
  const [title, setTitle] = useState("");
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    api.get("/auth/students/").then((r) => setStudents(r.data));
    api.get(`/exams/${id}/assign/`).then((r) => { setTitle(r.data.title); setSel(new Set(r.data.student_ids)); });
  }, [id]);

  const shown = useMemo(() => students.filter((s) => `${s.name} ${s.roll_number} ${s.username} ${s.department}`.toLowerCase().includes(q.toLowerCase())), [students, q]);
  const toggle = (sid) => { const n = new Set(sel); n.has(sid) ? n.delete(sid) : n.add(sid); setSel(n); };
  const allOn = shown.length > 0 && shown.every((s) => sel.has(s.id));
  const toggleAll = () => { const n = new Set(sel); shown.forEach((s) => (allOn ? n.delete(s.id) : n.add(s.id))); setSel(n); };
  const save = async () => {
    try { const r = await api.post(`/exams/${id}/assign/`, { student_ids: [...sel] }); setMsg(r.data.message); setTimeout(() => nav("/teacher/exams"), 900); }
    catch (x) { setMsg(errText(x)); }
  };

  return (
    <main className="page narrow">
      <h1>Assign students</h1>
      <p className="muted small">Exam: <b>{title}</b></p>
      <div className="card mt">
        <div className="between"><input className="grow" placeholder="Search students…" value={q} onChange={(e) => setQ(e.target.value)} /><span className="muted small">{sel.size} / {students.length} selected</span></div>
        <div className="scroll"><table>
          <thead><tr><th><input type="checkbox" checked={allOn} onChange={toggleAll} /></th><th>Name</th><th>Roll number</th><th>Department</th><th>Username</th></tr></thead>
          <tbody>{shown.map((s) => (
            <tr key={s.id} onClick={() => toggle(s.id)} className="click">
              <td><input type="checkbox" checked={sel.has(s.id)} onChange={() => toggle(s.id)} /></td><td>{s.name}</td><td>{s.roll_number}</td><td>{s.department}</td><td>{s.username}</td></tr>
          ))}</tbody></table></div>
        <div className="row end"><span className="muted">{msg}</span><button className="btn primary" onClick={save}>Save assignments</button></div>
      </div>
    </main>
  );
}
