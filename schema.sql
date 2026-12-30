-- Execute uma vez no SQL Editor do Supabase.
create table teams(id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 60));
create table members(team_id uuid references teams on delete cascade, user_id uuid references auth.users on delete cascade,
  display_name text not null check(length(trim(display_name)) between 1 and 60), role text not null default 'member' check(role in('admin','member')), primary key(team_id,user_id));
create table invites(team_id uuid primary key references teams on delete cascade, code text not null unique default replace(gen_random_uuid()::text,'-',''));
create table tasks(id uuid primary key, team_id uuid not null references teams on delete cascade,
  title text not null check(length(trim(title)) between 1 and 200), description text not null default '', notes text not null default '',
  status text not null default 'todo' check(status in('todo','doing','done')), priority text not null default 'media' check(priority in('baixa','media','alta')),
  assignee uuid, due date, links text not null default '', phone text not null default '', message text not null default '',
  created_by uuid default auth.uid(), created_at timestamptz not null default now(),
  foreign key(team_id,assignee) references members(team_id,user_id) on delete set null (assignee));
create table history(id bigint generated always as identity primary key, team_id uuid not null references teams on delete cascade,
  task_id uuid not null, user_id uuid, action text not null, at timestamptz not null default now());

create function is_member(t uuid) returns boolean language sql stable security definer set search_path=public as
$$select exists(select 1 from members where team_id=t and user_id=auth.uid())$$;
create function is_admin(t uuid) returns boolean language sql stable security definer set search_path=public as
$$select exists(select 1 from members where team_id=t and user_id=auth.uid() and role='admin')$$;

alter table teams enable row level security; alter table members enable row level security; alter table invites enable row level security;
alter table tasks enable row level security; alter table history enable row level security;
create policy r on teams for select to authenticated using(is_member(id));
create policy r on members for select to authenticated using(is_member(team_id));
create policy r on invites for select to authenticated using(is_admin(team_id));
create policy r on history for select to authenticated using(is_member(team_id));
create policy r on tasks for select to authenticated using(is_member(team_id));
create policy i on tasks for insert to authenticated with check(is_member(team_id) and created_by=auth.uid());
create policy u on tasks for update to authenticated using(is_member(team_id)) with check(is_member(team_id));
create policy d on tasks for delete to authenticated using(is_admin(team_id) or (is_member(team_id) and created_by=auth.uid()));
-- Excluir é permitido ao admin ou a quem criou a tarefa.
revoke all on teams,members,invites,tasks,history from anon,authenticated;
grant select on teams,members,invites,history to authenticated;
grant select,insert,delete on tasks to authenticated;
grant update(title,description,notes,status,priority,assignee,due,links,phone,message) on tasks to authenticated;

create function log_task() returns trigger language plpgsql security definer set search_path=public as $$
declare r tasks; a text;
begin
  if tg_op='DELETE' then r:=old; a:='excluiu a tarefa'; else r:=new; a:=case when tg_op='INSERT' then 'criou a tarefa'
    when old.status<>new.status then 'mudou o status' when old.assignee is distinct from new.assignee then 'mudou o responsável' else 'editou a tarefa' end; end if;
  if exists(select 1 from teams where id=r.team_id) then insert into history(team_id,task_id,user_id,action) values(r.team_id,r.id,auth.uid(),a); end if;
  return null;
end$$;
create trigger log after insert or update or delete on tasks for each row execute function log_task();

create function create_team(t text, n text) returns void language plpgsql security definer set search_path=public as $$
declare i uuid;
begin
  if auth.uid() is null then raise 'Entre na sua conta'; end if;
  insert into teams(name) values(t) returning id into i;
  insert into members values(i,auth.uid(),n,'admin'); insert into invites(team_id) values(i);
end$$;
create function join_team(c text, n text) returns void language plpgsql security definer set search_path=public as $$
declare i uuid;
begin
  select team_id into i from invites where code=c;
  if auth.uid() is null or i is null then raise 'Convite inválido'; end if;
  insert into members values(i,auth.uid(),n) on conflict do nothing;
end$$;
create function set_role(t uuid, u uuid, r text) returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_admin(t) or u=auth.uid() then raise 'Sem permissão'; end if;
  update members set role=r where team_id=t and user_id=u;
end$$;
create function remove_member(t uuid, u uuid) returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_admin(t) or u=auth.uid() then raise 'Sem permissão'; end if;
  delete from members where team_id=t and user_id=u;
  update invites set code=replace(gen_random_uuid()::text,'-','') where team_id=t; -- invalida o convite antigo
end$$;
revoke execute on function create_team,join_team,set_role,remove_member from public,anon;
grant execute on function create_team,join_team,set_role,remove_member to authenticated;
alter publication supabase_realtime add table tasks,members;
