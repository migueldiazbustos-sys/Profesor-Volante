# Profesor Volante · v0.5

Prototipo web para apoyar a profesores reemplazantes. La docente elige curso, asignatura, unidad y OA, consulta materiales y orientaciones de apoyo de sus estudiantes, y registra su clase en una bitácora personal. La administración gestiona cursos, catálogo, estudiantes, biblioteca, OA y cuentas docentes, y descarga un Excel con todo.

Servidor en Node.js con SQLite (`node:sqlite`), sin paquetes externos.

## Puesta en marcha

Requiere Node.js 24 (también funciona en Node 22.13 o superior, con un aviso de función experimental).

```bash
npm run setup   # crea el primer administrador
npm start       # abre http://127.0.0.1:3000
npm test        # pruebas de acceso y permisos
```

### Primer administrador

`npm run setup` pregunta un usuario y una contraseña (mínimo 6 caracteres, no se muestra al escribirla). La contraseña se guarda cifrada con scrypt en `data/profesor.sqlite`, nunca en texto plano ni en el repositorio. Sin terminal interactiva, puedes definirla solo para ese comando:

```bash
ADMIN_USERNAME=tu_usuario ADMIN_PASSWORD='tu contraseña' npm run setup
```

En PowerShell: `$env:ADMIN_USERNAME='tu_usuario'; $env:ADMIN_PASSWORD='tu contraseña'; npm run setup`. No guardes esas variables en archivos del proyecto.

### Usuarios y perfiles

Nadie ve la app sin iniciar sesión. Hay dos perfiles:

- **Administrador:** ve todo (Mesa de trabajo, Biblioteca, Bitácoras de todos y Administración).
- **Docente:** ve todo menos Administración, y solo su propia bitácora.

En Administración → **Usuarios**, el administrador crea cuentas de cualquiera de los dos perfiles y cambia contraseñas. El servidor rechaza las rutas de administración a los docentes, no solo oculta el botón. Las sesiones duran 12 horas y se cierran al reiniciar el servidor.

## Datos

La carpeta `private/` trae los datos reales del colegio (`seed.json`, `originalRows.json`, `original.xlsx`): cursos, OA, materiales y estudiantes con sus apoyos NEE. Al iniciar por primera vez, la base se crea con esos datos. Si `private/` no existe, se usa la demo ficticia de `src/demo-seed.json`.

**Este repositorio debe seguir siendo privado.** Contiene información personal de estudiantes menores de edad, y lo que entra a Git queda en el historial aunque luego se borre. No lo hagas público ni des acceso a personas que no deban ver esos datos.

## Estructura

- `src/server.js` rutas, sesiones y permisos
- `src/db.js` SQLite y contraseñas (scrypt)
- `public/app.html` interfaz y exportación a Excel
- `public/login.html` acceso
- `scripts/setup.js` creación del administrador
- `test/access.test.js` pruebas
- `AGENTS.md` contexto y decisiones del proyecto

## Variables opcionales

`PORT`, `HOST`, `DATA_DIR`, `PRIVATE_DIR`, `SECURE_COOKIES=true` (con HTTPS), `ADMIN_USERNAME` y `ADMIN_PASSWORD`.

## Estado

Prototipo para un colegio piloto. Funciona en un equipo local. No lo publiques en Internet sin HTTPS, respaldos y una revisión de privacidad.
