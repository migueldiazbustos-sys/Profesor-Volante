# Profesor Volante · v0.4

Prototipo web para apoyar a profesores reemplazantes. La docente elige curso, asignatura, unidad y OA, consulta materiales y orientaciones de apoyo de sus estudiantes, y registra su clase en una bitácora personal. La administración gestiona cursos, catálogo, estudiantes, biblioteca, OA y cuentas docentes, y descarga un Excel con todo.

Servidor en Node.js con SQLite (`node:sqlite`), sin paquetes externos.

## Puesta en marcha

Requiere Node.js 24 (también funciona en Node 22.13 o superior, con un aviso de función experimental).

```bash
npm run setup   # crea el usuario administrador
npm start       # abre http://127.0.0.1:3000
npm test        # pruebas de acceso y permisos
```

En Administración, abre **Docentes** para crear las cuentas de los profesores. Los datos quedan en `data/profesor.sqlite`. Las sesiones se cierran al reiniciar el servidor.

## Datos

Este repositorio trae solo datos ficticios de demostración (`src/demo-seed.json`). Los datos reales del colegio, incluidos los de estudiantes, van en la carpeta `private/` (`seed.json`, `originalRows.json`, `original.xlsx`), que está excluida de Git y nunca debe subirse. Si existe `private/` antes del primer inicio, la base se crea con esos datos.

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
