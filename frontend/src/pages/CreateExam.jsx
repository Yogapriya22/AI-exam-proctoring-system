import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api, { errText } from "../api";

const blankQ = () => ({ text: "", option_a: "", option_b: "", option_c: "", option_d: "", correct_answer: "A", marks: 1 });
const toLocal = (iso) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

export default function CreateExam() {
  const { id } = useParams();
  const nav = useNavigate();
  const [f, setF] = useState({ title: "", description: "", start_time: "", end_time: "", duration: 60, status: "draft" });
  const [qs, setQs] = useState([blankQ()]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    api.get(`/exams/${id}/`).then(({ data }) => {
      setF({ title: data.title, description: data.description, start_time: toLocal(data.start_time), end_time: toLocal(data.end_time), duration: data.duration, status: data.status });
      setQs(data.questions.length ? data.questions : [blankQ()]);
    });
  }, [id]);

  const setQ = (i, k, v) => setQs(qs.map((q, j) => (j === i ? { ...q, [k]: v } : q)));
  const move = (i, d) => { const a = [...qs]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; setQs(a); };

  const submit = async (e) => {
    e.preventDefault(); setErr(""); setBusy(true);
    const body = {
      ...f, duration: Number(f.duration),
      start_time: new Date(f.start_time).toISOString(), end_time: new Date(f.end_time).toISOString(),
      questions: qs.map(({ id: _i, ...q }) => ({ ...q, marks: Number(q.marks) || 1 })),
    };
    try {
      const { data } = id ? await api.put(`/exams/${id}/`, body) : await api.post("/exams/", body);
      nav(id ? "/teacher/exams" : `/teacher/exams/${data.id}/assign`);
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };

  return (
    <main className="page narrow">
      <h1>{id ? "Edit exam" : "Create new exam"}</h1>
      <p className="muted small">Fill in the exam details and add MCQ questions</p>
      <form onSubmit={submit}>
        <div className="card form mt">
          <h2>Exam details</h2>
          <label>Title *<input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Mathematics Unit Test 1" /></label>
          <label>Description<textarea rows="3" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Optional instructions for students…" /></label>
          <div className="two">
            <label>Start date & time *<input required type="datetime-local" value={f.start_time} onChange={(e) => setF({ ...f, start_time: e.target.value })} /></label>
            <label>End date & time *<input required type="datetime-local" value={f.end_time} onChange={(e) => setF({ ...f, end_time: e.target.value })} /></label>
          </div>
          <div className="two">
            <label>Duration (minutes)<input type="number" min="1" value={f.duration} onChange={(e) => setF({ ...f, duration: e.target.value })} /></label>
            <label>Status<select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="draft">Draft</option><option value="published">Published</option></select></label>
          </div>
        </div>

        <div className="card form mt">
          <div className="between"><h2>Questions ({qs.length})</h2><button type="button" className="btn ghost sm" onClick={() => setQs([...qs, blankQ()])}>+ Add question</button></div>
          {qs.map((q, i) => (
            <div className="qbox" key={i}>
              <div className="between"><b className="accent">Question {i + 1}</b>
                <span className="row"><button type="button" className="btn ghost sm" onClick={() => move(i, -1)}>Up</button>
                  <button type="button" className="btn ghost sm" onClick={() => move(i, 1)}>Down</button>
                  <button type="button" className="btn danger sm" disabled={qs.length === 1} onClick={() => setQs(qs.filter((_, j) => j !== i))}>Delete</button></span></div>
              <label>Question text *<textarea required rows="2" value={q.text} onChange={(e) => setQ(i, "text", e.target.value)} placeholder="Enter your question…" /></label>
              <div className="two">
                {["a", "b", "c", "d"].map((o) => (
                  <label key={o}>Option {o.toUpperCase()}{o < "c" && " *"}<input required={o < "c"} value={q[`option_${o}`]} onChange={(e) => setQ(i, `option_${o}`, e.target.value)} /></label>
                ))}
              </div>
              <div className="two">
                <label>Correct answer<select value={q.correct_answer} onChange={(e) => setQ(i, "correct_answer", e.target.value)}>{"ABCD".split("").map((c) => <option key={c} value={c}>Option {c}</option>)}</select></label>
                <label>Marks<input type="number" min="1" value={q.marks} onChange={(e) => setQ(i, "marks", e.target.value)} /></label>
              </div>
            </div>
          ))}
          <button type="button" className="btn ghost block" onClick={() => setQs([...qs, blankQ()])}>+ Add another question</button>
        </div>
        {err && <div className="err mt">{err}</div>}
        <div className="row end mt"><button type="button" className="btn ghost" onClick={() => nav(-1)}>Cancel</button><button className="btn primary" disabled={busy}>{busy ? "Saving…" : id ? "Save changes" : "Create exam"}</button></div>
      </form>
    </main>
  );
}
