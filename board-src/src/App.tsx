import { useEffect, type ReactNode } from "react"
import { Navigate, Route, Routes } from "react-router-dom"
import { useAuth } from "@/store/auth"
import Layout from "@/components/Layout"
import Login from "@/pages/Login"
import Dashboard from "@/pages/Dashboard"
import ProjectDetail from "@/pages/ProjectDetail"
import NewProject from "@/pages/NewProject"
import Inbox from "@/pages/Inbox"
import Profile from "@/pages/Profile"
import Search from "@/pages/Search"
import About from "@/pages/About"

function RequireAuth({ children }: { children: ReactNode }) {
  const user = useAuth(s => s.user)
  const loading = useAuth(s => s.loading)
  if (loading) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-zinc-500">
        载入中...
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  return <>{children}</>
}

export default function App() {
  const initialize = useAuth(s => s.initialize)
  useEffect(() => {
    initialize()
  }, [initialize])

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/about" element={<About />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="projects/new" element={<NewProject />} />
        <Route path="projects/:id" element={<ProjectDetail />} />
        <Route path="inbox" element={<Inbox />} />
        <Route path="profile" element={<Profile />} />
        <Route path="search" element={<Search />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
