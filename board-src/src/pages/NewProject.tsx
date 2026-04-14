import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/store/auth'

export default function NewProject() {
  const user = useAuth(s => s.user)
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [deadline, setDeadline] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setSubmitting(true)
    setError(null)
    const { data, error: insErr } = await supabase
      .from('projects')
      .insert({
        name: name.trim(),
        description: description.trim() || null,
        deadline: deadline || null,
        owner_id: user.id,
      })
      .select()
      .single()
    if (insErr) {
      setError(insErr.message)
      setSubmitting(false)
    } else if (data) {
      navigate(`/projects/${(data as { id: string }).id}`)
    }
  }

  return (
    <div className="mx-auto max-w-2xl p-8">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-900"
      >
        <ArrowLeft className="h-3 w-3" />
        返回
      </Link>
      <h2 className="mb-6 text-2xl font-semibold tracking-tight">新建项目</h2>

      <form onSubmit={handleSubmit} className="card space-y-4 p-6">
        <div>
          <label className="mb-1.5 block text-sm font-medium text-zinc-700">
            项目名 *
          </label>
          <input
            type="text"
            required
            className="input"
            value={name}
            onChange={e => setName(e.target.value)}
            autoFocus
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-zinc-700">
            描述
          </label>
          <textarea
            className="input min-h-[80px]"
            value={description}
            onChange={e => setDescription(e.target.value)}
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-zinc-700">
            截止日期
          </label>
          <input
            type="date"
            className="input"
            value={deadline}
            onChange={e => setDeadline(e.target.value)}
          />
        </div>

        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-600">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Link to="/" className="btn btn-outline">
            取消
          </Link>
          <button
            type="submit"
            disabled={submitting || !name.trim()}
            className="btn btn-primary"
          >
            {submitting ? '创建中...' : '创建项目'}
          </button>
        </div>
      </form>
    </div>
  )
}
