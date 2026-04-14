export interface Profile {
  id: string
  name: string
  alias: string | null
  feishu_open_id: string | null
  her_instance_id: string | null
  avatar_url: string | null
  created_at: string
  updated_at: string
}

export type ProjectStatus = 'active' | 'delivered' | 'archived'

export interface Project {
  id: string
  name: string
  description: string | null
  owner_id: string
  status: ProjectStatus
  deadline: string | null
  created_at: string
  updated_at: string
}

export type MemberRole = 'owner' | 'collaborator'

export interface ProjectMember {
  project_id: string
  user_id: string
  role: MemberRole
  joined_at: string
  profiles?: Profile | null
}

export type ContextType = 'brief' | 'update' | 'deliverable' | 'feedback'

export interface ContextItem {
  id: string
  project_id: string
  author_id: string
  type: ContextType
  title: string | null
  content: string
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
  profiles?: Profile | null
}

export type NotificationType = 'mention' | 'invite' | 'update' | 'deadline' | 'delivered'

export interface Notification {
  id: string
  project_id: string | null
  from_user: string | null
  to_user: string
  type: NotificationType
  title: string
  body: string | null
  payload: Record<string, unknown>
  read: boolean
  created_at: string
}

export const CONTEXT_TYPE_LABELS: Record<ContextType, string> = {
  brief: '任务说明',
  update: '进度',
  deliverable: '交付',
  feedback: '反馈',
}

export const CONTEXT_TYPE_COLORS: Record<ContextType, string> = {
  brief: 'bg-blue-100 text-blue-800',
  update: 'bg-zinc-100 text-zinc-700',
  deliverable: 'bg-green-100 text-green-800',
  feedback: 'bg-amber-100 text-amber-800',
}

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: '进行中',
  delivered: '已交付',
  archived: '已归档',
}
