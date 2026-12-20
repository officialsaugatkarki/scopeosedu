-- ============================================================================
-- ScopeOS Migration: Final Security Hardening Guards
-- 1. Database-level protection for platform Super Admin identity (prevents
--    unauthorized deletion, demotion, deactivation, or self-escalation).
-- 2. Prevents deleting or deactivating the last active Super Admin.
-- 3. Ensures non-super-admins cannot modify protected fields on user_profiles.
-- Additive & idempotent. Preserves all existing records & Super Admin setup.
-- ============================================================================

create or replace function public.protect_super_admin_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_active_super_admins integer;
  v_actor_is_super boolean := false;
begin
  -- Determine if the invoking authenticated session is a platform super_admin.
  -- Service role / direct migration execution (auth.uid() is null) is permitted
  -- except for deleting the last active super_admin below.
  if (select auth.uid()) is not null then
    select exists (
      select 1
      from public.institution_memberships m
      where m.user_id = (select auth.uid())
        and m.role = 'super_admin'
        and m.active = true
    ) into v_actor_is_super;

    -- Prevent non-super-admins from granting super_admin role
    if (tg_op in ('INSERT', 'UPDATE')) and new.role = 'super_admin' and not v_actor_is_super then
      raise exception 'Only a platform Super Admin may assign the super_admin role.';
    end if;

    -- Prevent non-super-admins from modifying or deleting an existing super_admin membership
    if (tg_op in ('UPDATE', 'DELETE')) and old.role = 'super_admin' and not v_actor_is_super then
      raise exception 'Protected platform Super Admin membership cannot be modified or removed.';
    end if;
  end if;

  -- Prevent removing, demoting, or deactivating the last active super_admin
  if tg_op in ('UPDATE', 'DELETE') and old.role = 'super_admin' and old.active = true then
    if tg_op = 'DELETE' or (new.role <> 'super_admin' or new.active = false) then
      select count(*) into v_active_super_admins
      from public.institution_memberships
      where role = 'super_admin'
        and active = true
        and id <> old.id;

      if v_active_super_admins = 0 then
        raise exception 'Cannot remove, demote, or deactivate the last active platform Super Admin.';
      end if;
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.protect_super_admin_membership() from public, anon;

drop trigger if exists trg_protect_super_admin_membership on public.institution_memberships;
create trigger trg_protect_super_admin_membership
  before insert or update or delete on public.institution_memberships
  for each row
  execute function public.protect_super_admin_membership();

-- Prevent ordinary users from changing their own account_status (e.g. reactivating a suspended account)
create or replace function public.protect_user_profile_sensitive_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_privileged boolean := false;
begin
  if (select auth.uid()) is null then
    return new;
  end if;

  if new.account_status is distinct from old.account_status
     or new.institution_id is distinct from old.institution_id then
    select exists (
      select 1
      from public.institution_memberships m
      where m.user_id = (select auth.uid())
        and m.active = true
        and (
          m.role = 'super_admin'
          or (m.role = 'admin' and m.institution_id = old.institution_id)
        )
    ) into v_is_privileged;

    if not v_is_privileged then
      raise exception 'Only authorized administrators may change account status or institution assignment.';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.protect_user_profile_sensitive_fields() from public, anon;

drop trigger if exists trg_protect_user_profile_sensitive_fields on public.user_profiles;
create trigger trg_protect_user_profile_sensitive_fields
  before update on public.user_profiles
  for each row
  execute function public.protect_user_profile_sensitive_fields();

-- Tighten anonymous access check: ensure public_demo_requests/data_deletion_requests
-- cannot be read by authenticated non-super-admins (already enforced in 202612200003).
-- Add helpful lookup index for institution-scoped audit queries.
create index if not exists idx_audit_logs_inst_created_desc
  on public.audit_logs (institution_id, created_at desc);
