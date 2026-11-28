# Coctelería · Puesta en marcha con Supabase

## 1. Crear el proyecto (gratis)
1. Entra a https://supabase.com → **New project** (elige región cercana y guarda la contraseña de la BD).
2. Espera a que termine de crearse (1–2 min).

## 2. Crear la base de datos
1. Menú **SQL Editor → New query**.
2. Copia **todo** `supabase/schema.sql`, pégalo y pulsa **Run**.
   Crea las tablas `cocteles` y `administradores`, las reglas de seguridad (RLS), el bucket de imágenes `cocteles` y 3 cocteles de ejemplo.

## 3. Crear TU usuario administrador
1. **Authentication → Users → Add user → Create new user**: tu correo + contraseña (marca *Auto Confirm User*).
2. De nuevo en **SQL Editor**, ejecuta (cambia el correo):
   ```sql
   insert into public.administradores (user_id)
   select id from auth.users where email = 'tu-correo@ejemplo.com';
   ```
   Sin este paso, la cuenta existe pero NO puede escribir nada.

## 4. Cerrar el registro público (importante)
**Authentication → Sign In / Providers → Email**: desactiva **"Allow new users to sign up"**.
Así nadie más puede crear cuentas. (Aunque se crearan, no estarían en `administradores` y no podrían modificar nada.)

## 5. Conectar la web
1. **Project Settings → API**: copia **Project URL** y la clave **anon public**.
2. Pégalas en `js/config.js`.
   - La clave `anon` es pública por diseño. **Nunca uses la `service_role`.**

## 6. Publicar en GitHub Pages
Sube la carpeta tal cual (`index.html`, `admin.html`, `css/`, `js/`) y activa Pages.
Luego, en Supabase: **Authentication → URL Configuration** → pon tu dirección de Pages en *Site URL*.

## Cómo está protegido
| Capa | Qué hace |
|---|---|
| **Auth** | El panel pide correo y contraseña reales (Supabase Auth); la contraseña ya no está en el código. |
| **RLS** | Cualquiera puede *leer* la carta; solo quien está en `administradores` puede crear, editar o borrar. Se aplica en el servidor: aunque alguien manipule el JS, la base rechaza la escritura. |
| **Storage** | Solo el administrador sube/borra imágenes; límite de 2 MB y solo formatos de imagen. |
| **Restricciones** | La BD valida largos, el tipo permitido y que la imagen sea `https://`. |
| **XSS** | La web inserta texto con `textContent`, no HTML. |

## Pruebas rápidas
- Sin sesión, abre `admin.html`: solo ves el login.
- Entra con una cuenta que no sea admin: "no tiene permiso".
- Entra con tu cuenta: crea un coctel con foto y míralo en `index.html` desde otro navegador.
