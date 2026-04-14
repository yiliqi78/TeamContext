import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/store/auth'

export default function Profile() {
  const user = useAuth(s => s.user)
  const profile = useAuth(s => s.profile)
  const refreshProfile = useAuth(s => s.refreshProfile)

  const [name, setName] = useState('')
  const [alias, setAlias] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (profile) {
      setName(profile.name)
      setAlias(profile.alias ?? '')
    }
  }, [profile])

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setSavingProfile(true)
    setMessage(null)
    setError(null)
    const { error: updErr } = await supabase
      .from('profiles')
      .update({ name: name.trim(), alias: alias.trim() || null })
      .eq('id', user.id)
    if (updErr) {
      setError(updErr.message)
    } else {
      setMessage('资料已保存')
      await refreshProfile()
    }
    setSavingProfile(false)
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault()
    setSavingPassword(true)
    setMessage(null)
    setError(null)
    const { error: pwdErr } = await supabase.auth.updateUser({
      password: newPassword,
    })
    if (pwdErr) {
      setError(pwdErr.message)
    } else {
      setMessage('密码已更新')
      setNewPassword('')
    }
    setSavingPassword(false)
  }

  return (
    <div className="mx-auto max-w-2xl p-8">
      <h2 className="mb-6 text-2xl font-semibold tracking-tight">个人资料</h2>

      <form onSubmit={handleSaveProfile} className="card mb-6 space-y-4 p-6">
        <h3 className="text-sm font-medium text-zinc-700">基本资料</h3>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-600">
            邮箱
          </label>
          <input className="input" value={user?.email ?? ''} disabled />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-600">
            姓名
          </label>
          <input
            className="input"
            value={name}
            onChange={e => setName(e.target.value)}
            required
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-600">
            别名 (alias)
          </label>
          <input
            className="input"
            value={alias}
            onChange={e => setAlias(e.target.value)}
            placeholder="@mention 用,如 tiny / qi"
          />
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="btn btn-primary"
        >
          {savingProfile ? '保存中...' : '保存'}
        </button>
      </form>

      <form onSubmit={handleChangePassword} className="card space-y-4 p-6">
        <h3 className="text-sm font-medium text-zinc-700">修改密码</h3>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-600">
            新密码 (至少 8 位)
          </label>
          <input
            type="password"
            className="input"
            value={newPassword}
            onChange={e => setNewPassword(e.target.value)}
            required
            minLength={8}
            autoComplete="new-password"
          />
        </div>

        <button
          type="submit"
          disabled={savingPassword || newPassword.length < 8}
          className="btn btn-primary"
        >
          {savingPassword ? '更新中...' : '更新密码'}
        </button>
      </form>

      {message && (
        <div className="mt-4 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {message}
        </div>
      )}
      {error && (
        <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-600">
          {error}
        </div>
      )}
    </div>
  )
}
