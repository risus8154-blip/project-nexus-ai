-- NEXUS semantic agent memory vectors (Gemini Embedding 001, 768 dimensions)
create table if not exists public.nexus_agent_memory_embeddings (
  memory_id uuid primary key references public.nexus_agent_memory(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  embedding extensions.vector(768) not null,
  embedding_model text not null default 'gemini-embedding-001',
  content_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.nexus_agent_memory_embeddings enable row level security;

create policy "Users manage own semantic memory vectors"
on public.nexus_agent_memory_embeddings
for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create index if not exists nexus_agent_memory_embeddings_hnsw
on public.nexus_agent_memory_embeddings
using hnsw (embedding extensions.vector_cosine_ops);

create or replace function public.nexus_search_agent_memory(
  query_embedding extensions.vector(768),
  match_count integer default 8
)
returns table (
  memory_id uuid,
  memory_type text,
  content jsonb,
  similarity real,
  updated_at timestamptz
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select
    m.id,
    m.memory_type,
    m.content,
    (1 - (e.embedding <=> query_embedding))::real as similarity,
    m.updated_at
  from public.nexus_agent_memory_embeddings e
  join public.nexus_agent_memory m on m.id = e.memory_id
  where e.user_id = (select auth.uid())
    and m.user_id = (select auth.uid())
  order by e.embedding <=> query_embedding
  limit greatest(1, least(coalesce(match_count, 8), 20));
$$;

revoke all on function public.nexus_search_agent_memory(extensions.vector, integer) from public, anon;
grant execute on function public.nexus_search_agent_memory(extensions.vector, integer) to authenticated;
grant select, insert, update, delete on public.nexus_agent_memory_embeddings to authenticated;
