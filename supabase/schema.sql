-- =====================================================================
--  Coctelería · Esquema para Supabase (pegar completo en SQL Editor y ejecutar)
-- =====================================================================

-- 1) Tabla de cocteles ------------------------------------------------
create table if not exists public.cocteles (
  id          bigint generated always as identity primary key,
  nombre      text not null check (char_length(nombre) between 3 and 80),
  descripcion text not null check (char_length(descripcion) between 10 and 400),
  contenido   text not null check (char_length(contenido) between 5 and 1500),
  tipo        text not null check (tipo in
              ('Sunrise','Daiquiri','Coladas','Margarita','Mojito','Martini','Sour','Otros')),
  imagen      text check (imagen is null or imagen ~* '^https://'),
  creado      timestamptz not null default now()
);

-- 2) Lista de administradores (usuarios de Auth autorizados) -----------
create table if not exists public.administradores (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- 3) Función que dice si quien consulta es administrador ---------------
create or replace function public.es_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (select 1 from public.administradores where user_id = auth.uid());
$$;

-- 4) Seguridad por fila (RLS) -----------------------------------------
alter table public.cocteles       enable row level security;
alter table public.administradores enable row level security;

-- Cualquiera puede LEER la carta
drop policy if exists "carta_publica"   on public.cocteles;
create policy "carta_publica" on public.cocteles
  for select to anon, authenticated using (true);

-- Solo un administrador puede crear, editar o borrar
drop policy if exists "admin_inserta"   on public.cocteles;
create policy "admin_inserta" on public.cocteles
  for insert to authenticated with check (public.es_admin());

drop policy if exists "admin_edita"     on public.cocteles;
create policy "admin_edita" on public.cocteles
  for update to authenticated using (public.es_admin()) with check (public.es_admin());

drop policy if exists "admin_borra"     on public.cocteles;
create policy "admin_borra" on public.cocteles
  for delete to authenticated using (public.es_admin());

-- Cada usuario solo puede ver si él mismo está en la lista de administradores
-- (nadie puede insertar ahí desde la web: solo desde este SQL Editor)
drop policy if exists "ver_mi_fila_admin" on public.administradores;
create policy "ver_mi_fila_admin" on public.administradores
  for select to authenticated using (user_id = auth.uid());

-- 5) Almacenamiento de imágenes (bucket público de lectura) ------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cocteles', 'cocteles', true, 2097152, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = true, file_size_limit = 2097152,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "img_admin_sube"  on storage.objects;
create policy "img_admin_sube" on storage.objects
  for insert to authenticated with check (bucket_id = 'cocteles' and public.es_admin());

drop policy if exists "img_admin_edita" on storage.objects;
create policy "img_admin_edita" on storage.objects
  for update to authenticated using (bucket_id = 'cocteles' and public.es_admin());

drop policy if exists "img_admin_borra" on storage.objects;
create policy "img_admin_borra" on storage.objects
  for delete to authenticated using (bucket_id = 'cocteles' and public.es_admin());

-- 6) Datos de ejemplo --------------------------------------------------
insert into public.cocteles (nombre, descripcion, contenido, tipo) values
 ('Tequila Sunrise','Clásico degradado de amanecer: dulce, cítrico y muy visual.',
  E'2 oz de tequila\n4 oz de jugo de naranja\n1/2 oz de granadina\nHielo\nRodaja de naranja y cereza','Sunrise'),
 ('Daiquiri Clásico','Ron blanco, limón y azúcar: simple, fresco y equilibrado.',
  E'2 oz de ron blanco\n1 oz de jugo de limón\n3/4 oz de jarabe simple\nHielo','Daiquiri'),
 ('Piña Colada','Cremosa y tropical, servida bien fría.',
  E'2 oz de ron blanco\n3 oz de jugo de piña\n2 oz de crema de coco\nHielo frappé\nTrozo de piña','Coladas');

-- 7) HACER ADMINISTRADOR a tu usuario ---------------------------------
-- Primero crea el usuario en Authentication > Users (Add user) y luego ejecuta,
-- cambiando el correo:
--
--   insert into public.administradores (user_id)
--   select id from auth.users where email = 'tu-correo@ejemplo.com';
