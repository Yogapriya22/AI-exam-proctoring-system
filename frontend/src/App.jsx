import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth.jsx";
import Navbar from "./components/Navbar.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import StudentDashboard from "./pages/StudentDashboard.jsx";
import TeacherDashboard from "./pages/TeacherDashboard.jsx";
import ExamsList from "./pages/ExamsList.jsx";
import CreateExam from "./pages/CreateExam.jsx";
import AssignStudents from "./pages/AssignStudents.jsx";
import TakeExam from "./pages/TakeExam.jsx";
import Reports from "./pages/Reports.jsx";

function Guard({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="center muted">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to="/" replace />;
  return children;
}

function Home() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === "teacher" ? "/teacher" : "/student"} replace />;
}

export default function App() {
  const { user } = useAuth();
  return (
    <>
      {user && <Navbar />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/student" element={<Guard role="student"><StudentDashboard /></Guard>} />
        <Route path="/exam/:id" element={<Guard role="student"><TakeExam /></Guard>} />
        <Route path="/teacher" element={<Guard role="teacher"><TeacherDashboard /></Guard>} />
        <Route path="/teacher/exams" element={<Guard role="teacher"><ExamsList /></Guard>} />
        <Route path="/teacher/exams/new" element={<Guard role="teacher"><CreateExam /></Guard>} />
        <Route path="/teacher/exams/:id/edit" element={<Guard role="teacher"><CreateExam /></Guard>} />
        <Route path="/teacher/exams/:id/assign" element={<Guard role="teacher"><AssignStudents /></Guard>} />
        <Route path="/teacher/exams/:id/reports" element={<Guard role="teacher"><Reports /></Guard>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
