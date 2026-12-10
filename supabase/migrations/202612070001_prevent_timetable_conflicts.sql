create or replace function public.create_timetable_event_guarded(
  p_institution uuid,
  p_program text,
  p_subject text,
  p_event_date date,
  p_starts_at time without time zone,
  p_ends_at time without time zone,
  p_room text,
  p_teacher text,
  p_event_type text
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_id uuid;
begin
  if auth.uid() is null or not public.has_institution_role(p_institution, array['admin', 'staff']::text[]) then
    raise exception using errcode = '42501', message = 'Institution staff access is required';
  end if;
  if p_event_date is null or p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at
    or nullif(btrim(p_program), '') is null or length(p_program) > 120
    or nullif(btrim(p_subject), '') is null or length(p_subject) > 120
    or (p_room is not null and length(p_room) > 80)
    or (p_teacher is not null and length(p_teacher) > 120)
    or p_event_type not in ('class', 'lab', 'exam', 'break', 'meeting') then
    raise exception using errcode = '22023', message = 'Invalid timetable event';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_institution::text), pg_catalog.hashtext(p_event_date::text));

  if exists (
    select 1 from public.timetable_events existing
    where existing.institution_id = p_institution
      and existing.event_date = p_event_date
      and existing.starts_at < p_ends_at
      and existing.ends_at > p_starts_at
      and (
        (nullif(btrim(p_teacher), '') is not null and lower(btrim(existing.teacher)) = lower(btrim(p_teacher)))
        or (nullif(btrim(p_room), '') is not null and lower(btrim(existing.room)) = lower(btrim(p_room)))
      )
  ) then
    raise exception using errcode = '23P01', message = 'Teacher or room already has an overlapping event';
  end if;

  insert into public.timetable_events (institution_id, program, subject, event_date, starts_at, ends_at, room, teacher, event_type)
  values (p_institution, btrim(p_program), btrim(p_subject), p_event_date, p_starts_at, p_ends_at, nullif(btrim(p_room), ''), nullif(btrim(p_teacher), ''), p_event_type)
  returning id into created_id;

  return created_id;
end;
$$;

revoke all on function public.create_timetable_event_guarded(uuid, text, text, date, time without time zone, time without time zone, text, text, text) from public, anon;
grant execute on function public.create_timetable_event_guarded(uuid, text, text, date, time without time zone, time without time zone, text, text, text) to authenticated;
