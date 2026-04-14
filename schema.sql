-- =============================================================================
-- TeamContext Phase 1 Schema
-- -----------------------------------------------------------------------------
-- 一切围绕"项目"组织。每个项目有 owner、members 和可追加的 context 内容。
-- 权限模型:成员只能编辑自己的 context_items,owner 可读所有成员的内容。
-- 整个 schema 在一个事务里执行,任何错误都回滚。
-- =============================================================================

\set ON_ERROR_STOP on

BEGIN;

-- ---- 0. 扩展 ----------------------------------------------------------------

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---- 1. profiles - 团队成员业务档案 -----------------------------------------
-- 关联 auth.users(由 Supabase Auth 管理)
-- 业务字段:中文姓名、@mention 别名、飞书 open_id、Her 实例标识

CREATE TABLE public.profiles (
    id              uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    name            text NOT NULL,
    alias           text UNIQUE,
    feishu_open_id  text,
    her_instance_id text,
    avatar_url      text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX profiles_alias_idx
    ON public.profiles (alias) WHERE alias IS NOT NULL;
CREATE INDEX profiles_feishu_idx
    ON public.profiles (feishu_open_id) WHERE feishu_open_id IS NOT NULL;

COMMENT ON TABLE  public.profiles       IS 'TeamContext 团队成员业务档案,关联 auth.users';
COMMENT ON COLUMN public.profiles.alias IS '@mention 用的短别名,如 tiny / xiaoqi';

-- 新 auth 用户登记时,自动建 profile
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, name, alias)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
        NEW.raw_user_meta_data->>'alias'
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ---- 2. projects - 项目 -----------------------------------------------------

CREATE TABLE public.projects (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name        text NOT NULL,
    description text,
    owner_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    status      text NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'delivered', 'archived')),
    deadline    date,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX projects_owner_idx
    ON public.projects (owner_id);
CREATE INDEX projects_active_idx
    ON public.projects (created_at DESC) WHERE status = 'active';

COMMENT ON TABLE public.projects IS '项目 - context 协作的最小单位';

-- ---- 3. project_members - 项目成员关联 --------------------------------------

CREATE TABLE public.project_members (
    project_id  uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    user_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role        text NOT NULL DEFAULT 'collaborator'
                CHECK (role IN ('owner', 'collaborator')),
    joined_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (project_id, user_id)
);

CREATE INDEX project_members_user_idx
    ON public.project_members (user_id);

COMMENT ON TABLE public.project_members IS '项目成员关联表';

-- 项目创建时自动把 owner 加入 members
CREATE OR REPLACE FUNCTION public.handle_new_project()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.project_members (project_id, user_id, role)
    VALUES (NEW.id, NEW.owner_id, 'owner')
    ON CONFLICT DO NOTHING;
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_project_created
    AFTER INSERT ON public.projects
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_project();

-- ---- 4. context_items - 项目内的 context 内容 -------------------------------
-- 看板从这张表聚合渲染。每段内容是一条 item。

CREATE TABLE public.context_items (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id  uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    author_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    type        text NOT NULL
                CHECK (type IN ('brief', 'update', 'deliverable', 'feedback')),
    title       text,
    content     text NOT NULL,
    metadata    jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX context_items_project_time_idx
    ON public.context_items (project_id, created_at DESC);
CREATE INDEX context_items_author_idx
    ON public.context_items (author_id);
CREATE INDEX context_items_type_idx
    ON public.context_items (project_id, type);

COMMENT ON TABLE  public.context_items          IS '项目内的 context 内容(brief/update/deliverable/feedback)';
COMMENT ON COLUMN public.context_items.metadata IS '可选元数据:外部文件引用、坚果云路径、关联 commit 等';

-- ---- 5. notifications - 通知/消息 -------------------------------------------

CREATE TABLE public.notifications (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id  uuid REFERENCES public.projects(id) ON DELETE CASCADE,
    from_user   uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    to_user     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    type        text NOT NULL
                CHECK (type IN ('mention', 'invite', 'update', 'deadline', 'delivered')),
    title       text NOT NULL,
    body        text,
    payload     jsonb NOT NULL DEFAULT '{}'::jsonb,
    read        boolean NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX notifications_to_user_unread_idx
    ON public.notifications (to_user, created_at DESC) WHERE read = false;
CREATE INDEX notifications_project_idx
    ON public.notifications (project_id);

COMMENT ON TABLE public.notifications IS '通知/消息 - 给 Her 启动时拉取使用';

-- ---- 6. updated_at 自动维护 -------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER set_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER set_projects_updated_at
    BEFORE UPDATE ON public.projects
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER set_context_items_updated_at
    BEFORE UPDATE ON public.context_items
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---- 7. RLS Helper Functions ------------------------------------------------
-- SECURITY DEFINER 函数绕过 RLS,避免 RLS policy 内嵌子查询的递归与性能问题。

CREATE OR REPLACE FUNCTION public.is_project_member(_project_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.project_members
        WHERE project_id = _project_id AND user_id = _user_id
    );
$$;

CREATE OR REPLACE FUNCTION public.is_project_owner(_project_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.projects
        WHERE id = _project_id AND owner_id = _user_id
    );
$$;

-- ---- 8. RLS Policies --------------------------------------------------------
-- 权限模型总览:
--   profiles         : 所有认证用户可读;只能更新自己的
--   projects         : 成员可读;owner 可写
--   project_members  : 成员可读;owner 可增删
--   context_items    : 成员可读项目内所有;只能写自己 author 的
--   notifications    : 只能读写自己 to_user 的(insert 由 service_role 走)

ALTER TABLE public.profiles        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.context_items   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications   ENABLE ROW LEVEL SECURITY;

-- profiles
CREATE POLICY profiles_select_authenticated
    ON public.profiles FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY profiles_update_self
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (id = (SELECT auth.uid()))
    WITH CHECK (id = (SELECT auth.uid()));

-- projects
-- 注:SELECT policy 必须包含 owner_id 短路分支。
-- 原因:INSERT ... RETURNING 会触发 SELECT 检查(读出新行),
-- 此时 trigger 还没把 owner 加入 project_members,is_project_member 返回 false。
-- 加 owner_id = auth.uid() 让 owner 直接读自己的项目,绕开这个时序问题。
CREATE POLICY projects_select_members
    ON public.projects FOR SELECT
    TO authenticated
    USING (
        owner_id = (SELECT auth.uid())
        OR public.is_project_member(id, (SELECT auth.uid()))
    );

CREATE POLICY projects_insert_self_owner
    ON public.projects FOR INSERT
    TO authenticated
    WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY projects_update_owner
    ON public.projects FOR UPDATE
    TO authenticated
    USING (owner_id = (SELECT auth.uid()))
    WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY projects_delete_owner
    ON public.projects FOR DELETE
    TO authenticated
    USING (owner_id = (SELECT auth.uid()));

-- project_members
CREATE POLICY project_members_select_members
    ON public.project_members FOR SELECT
    TO authenticated
    USING (public.is_project_member(project_id, (SELECT auth.uid())));

CREATE POLICY project_members_insert_owner
    ON public.project_members FOR INSERT
    TO authenticated
    WITH CHECK (public.is_project_owner(project_id, (SELECT auth.uid())));

CREATE POLICY project_members_delete_owner
    ON public.project_members FOR DELETE
    TO authenticated
    USING (public.is_project_owner(project_id, (SELECT auth.uid())));

-- context_items
CREATE POLICY context_items_select_members
    ON public.context_items FOR SELECT
    TO authenticated
    USING (public.is_project_member(project_id, (SELECT auth.uid())));

CREATE POLICY context_items_insert_self
    ON public.context_items FOR INSERT
    TO authenticated
    WITH CHECK (
        author_id = (SELECT auth.uid())
        AND public.is_project_member(project_id, (SELECT auth.uid()))
    );

CREATE POLICY context_items_update_self
    ON public.context_items FOR UPDATE
    TO authenticated
    USING (author_id = (SELECT auth.uid()))
    WITH CHECK (author_id = (SELECT auth.uid()));

CREATE POLICY context_items_delete_self
    ON public.context_items FOR DELETE
    TO authenticated
    USING (author_id = (SELECT auth.uid()));

-- notifications
CREATE POLICY notifications_select_self
    ON public.notifications FOR SELECT
    TO authenticated
    USING (to_user = (SELECT auth.uid()));

CREATE POLICY notifications_update_self
    ON public.notifications FOR UPDATE
    TO authenticated
    USING (to_user = (SELECT auth.uid()))
    WITH CHECK (to_user = (SELECT auth.uid()));
-- INSERT 故意不开:通知由后台 service_role 写入(自动 bypass RLS)

COMMIT;
