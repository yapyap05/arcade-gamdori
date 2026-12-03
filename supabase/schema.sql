-- ═══════════════════════════════════════════════════════════════
-- 겜돌이 월드 Supabase 스키마
-- 대시보드 → SQL Editor 에 통째로 붙여 넣고 Run (여러 번 실행해도 안전)
--
--  profiles      : 닉네임 (이메일 회원가입 때 한 번, 대소문자 구분 없이 중복 불가)
--  board_limits  : 게임별 점수 상한 (src/games/scoreLimits.js 와 같은 값 유지)
--  scores        : 게임·유저별 최고점 1건. 누구나 읽기, 쓰기는 submit_score() 로만
-- ═══════════════════════════════════════════════════════════════

-- ───── 표 ─────
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (nickname ~ '^[가-힣a-zA-Z0-9_]{2,12}$'),
  created_at timestamptz not null default now()
);
create unique index if not exists profiles_nickname_lower_key on public.profiles (lower(nickname));
-- 가입 동의 기록 (동의 시각·약관 버전, src/content/policy.js 의 TERMS_VERSION). 이전 가입자는 비어 있음
alter table public.profiles add column if not exists agreed_at timestamptz;
alter table public.profiles add column if not exists terms_version text;

create table if not exists public.board_limits (
  game_id text primary key,
  max_score integer not null check (max_score > 0)
);

create table if not exists public.scores (
  game_id text not null references public.board_limits (game_id) on update cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  nickname text not null,
  score integer not null check (score > 0),
  updated_at timestamptz not null default now(),
  primary key (game_id, user_id)
);

-- ───── 이전 구조 옮기기 (v2.93 까지: 캐주얼·경쟁 보드 '{게임}_{모드}' + meta) ─────
-- 유저·게임별로 두 모드 중 높은 점수 1건만 남기고, board → game_id, meta 삭제. 이미 옮겼으면 건너뜀
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'scores' and column_name = 'board') then
    create temp table _best on commit drop as
      select distinct on (s.g, s.user_id) s.g as game_id, s.user_id, s.nickname, s.score, s.updated_at
      from (select regexp_replace(board, '_(casual|competitive)$', '') as g, user_id, nickname, score, updated_at
            from public.scores) s
      order by s.g, s.user_id, s.score desc, s.updated_at;
    create temp table _lim on commit drop as
      select regexp_replace(board, '_(casual|competitive)$', '') as game_id, max(max_score) as max_score
      from public.board_limits group by 1;

    truncate public.scores;
    delete from public.board_limits;
    alter table public.board_limits rename column board to game_id;
    insert into public.board_limits (game_id, max_score) select game_id, max_score from _lim;

    alter table public.scores rename column board to game_id;
    alter table public.scores drop column if exists meta;
    alter index if exists public.scores_board_score_idx rename to scores_game_score_idx;
    insert into public.scores (game_id, user_id, nickname, score, updated_at)
      select game_id, user_id, nickname, score, updated_at from _best;
  end if;
end $$;

create index if not exists scores_game_score_idx on public.scores (game_id, score desc);

-- ───── 접근 규칙 (RLS) ─────
alter table public.profiles enable row level security;
alter table public.board_limits enable row level security;
alter table public.scores enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));

drop policy if exists "scores_select_all" on public.scores;
create policy "scores_select_all" on public.scores
  for select to anon, authenticated using (true);

-- board_limits 와 scores 쓰기에는 정책이 없음 → 클라이언트는 직접 접근 불가

-- ───── 권한: 자동 부여 설정과 관계없이 필요한 것만 ─────
revoke all on public.profiles, public.board_limits, public.scores from anon, authenticated;
grant select, insert on public.profiles to authenticated;
grant select on public.scores to anon, authenticated;

-- ───── 점수 저장 함수 ─────
-- 로그인·닉네임·게임·상한을 확인하고, 더 높은 점수일 때만 저장 (같은 사람은 10초에 한 번)
-- 거절 시 errcode: 42501(권한/너무 잦음), 22023(값 오류)
drop function if exists public.submit_score(text, integer, jsonb); -- 이전 버전 (보드·meta)
create or replace function public.submit_score(p_game text, p_score integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_nick text;
  v_max integer;
  v_prev_score integer;
  v_prev_at timestamptz;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  select nickname into v_nick from public.profiles where id = v_uid;
  if v_nick is null then
    raise exception 'no nickname' using errcode = '42501';
  end if;

  select max_score into v_max from public.board_limits where game_id = p_game;
  if v_max is null then
    raise exception 'unknown game' using errcode = '22023';
  end if;
  if p_score is null or p_score <= 0 or p_score > v_max then
    raise exception 'score out of range' using errcode = '22023';
  end if;

  select score, updated_at into v_prev_score, v_prev_at
    from public.scores where game_id = p_game and user_id = v_uid for update;

  if v_prev_score is not null then
    if v_prev_score >= p_score then
      return false; -- 최고점이 아니면 그대로 둠
    end if;
    if v_prev_at > now() - interval '10 seconds' then
      raise exception 'too frequent' using errcode = '42501';
    end if;
    update public.scores
       set score = p_score, nickname = v_nick, updated_at = now()
     where game_id = p_game and user_id = v_uid;
  else
    insert into public.scores (game_id, user_id, nickname, score)
    values (p_game, v_uid, v_nick, p_score)
    on conflict (game_id, user_id) do nothing;
  end if;
  return true;
end;
$$;

revoke all on function public.submit_score(text, integer) from public, anon;
grant execute on function public.submit_score(text, integer) to authenticated;

-- ───── 게임별 랭킹 기록 수 · 1위 점수 (홈 화면 정렬·타일 표시용, 읽기 전용) ─────
drop function if exists public.board_counts(); -- 이전 버전 함수
drop function if exists public.board_stats(); -- 반환 컬럼이 바뀌어 다시 만듦
create or replace function public.board_stats()
returns table (game_id text, n bigint, top integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.game_id, count(*), max(s.score) from public.scores s group by s.game_id;
$$;
revoke all on function public.board_stats() from public;
grant execute on function public.board_stats() to anon, authenticated;

-- ───── 닉네임 사용 가능 여부 (회원가입 전에 확인, 로그인 전에도 호출 가능) ─────
-- profiles 는 본인 행만 읽을 수 있어서, 이 함수가 대신 존재 여부만 알려 줌
create or replace function public.nickname_available(p_nickname text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_nickname ~ '^[가-힣a-zA-Z0-9_]{2,12}$'
     and not exists (select 1 from public.profiles where lower(nickname) = lower(p_nickname));
$$;
revoke all on function public.nickname_available(text) from public;
grant execute on function public.nickname_available(text) to anon, authenticated;

-- ───── 회원 탈퇴 (설정 › 회원 탈퇴) ─────
-- 본인 랭킹 → 프로필 → 로그인 계정 순서로 바로 삭제 (되돌릴 수 없음)
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from public.scores where user_id = v_uid;
  delete from public.profiles where id = v_uid;
  delete from auth.users where id = v_uid;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ───── 게임별 점수 상한 (src/games/scoreLimits.js 와 같게) ─────
insert into public.board_limits (game_id, max_score)
select g, v
from (values
  ('tetris', 9999999),
  ('multi-calc', 20000),
  ('word-memory', 20000),
  ('speed-typing', 20000),
  ('sudoku', 3000),
  ('2048', 5000000),
  ('weight-compare', 10000),
  ('stroop', 200000),
  ('pipe', 2000000),
  ('block-breaker', 5000000),
  ('color-link', 2000000),
  ('doodle-physics', 20000),
  ('snake', 200000),
  ('whack-mole', 2000000),
  ('novel-typing', 200000),
  ('seotda', 140000),
  ('gostop', 140000)
) as t(g, v)
on conflict (game_id) do update set max_score = excluded.max_score;
