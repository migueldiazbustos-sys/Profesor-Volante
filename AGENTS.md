# Contexto para continuar Profesor Volante

## Propósito

Aplicación chilena de apoyo a profesores reemplazantes. La docente selecciona manualmente curso, asignatura, unidad y OA. Consulta materiales del BAD, información del curso y orientaciones pedagógicas de estudiantes con NEE. Registra su propia clase en una bitácora personal.

No calcular cobertura real ni sugerir OA según calendario. La plataforma no tiene acceso al leccionario oficial.

## Decisiones vigentes

- Estilo visual 04, Editorial sereno, con verdes bosque, marfil y tipografía serif en títulos.
- Perfiles separados de administrador y docente. El administrador ve todas las secciones; el docente todas menos Administración. Desde Administración → Usuarios se crean cuentas de ambos perfiles y se cambian contraseñas (v0.5).
- Los OA y BAD provienen del Excel ministerial compartido. El colegio puede adaptar su catálogo.
- Un Excel completo descargable reúne las actualizaciones de administración y las bitácoras.
- El proyecto actual es un prototipo para un colegio piloto.
- El repositorio es privado y versiona `private/` con los datos reales del colegio piloto (decisión de Miguel, 22 dic 2026). No publicar credenciales ni bases SQLite, y no volver público el repositorio.

## Arquitectura

Node.js 24 sin paquetes externos, HTTP nativo, SQLite y sesiones en memoria. Las contraseñas se almacenan con scrypt. Los permisos se verifican en el servidor. El navegador consulta `/api/bootstrap` después de autenticarse.

- `src/server.js` controla rutas y permisos.
- `src/db.js` inicializa SQLite y maneja contraseñas.
- `public/app.html` contiene interfaz y exportación XLSX.
- `public/login.html` contiene acceso.
- `private/` guarda el Excel original y datos iniciales, versionados en este repositorio privado.
- `data/` guarda SQLite, excluido de Git.

## Comandos

```text
npm run setup
npm start
npm test
```

Lee README.md para instalación, recuperación de datos y configuración de una segunda cuenta de GitHub.

## Para el siguiente chat

Inspecciona primero el código y ejecuta las pruebas. Mantén el repositorio privado. Implementa cambios en una versión nueva y prueba permisos del servidor además de la interfaz. La exportación XLSX conserva el libro original cuando está disponible. En una instalación de demostración genera un libro nuevo.

Pendientes conocidos

- Verificar visualmente los flujos completos en navegador, incluida la descarga XLSX.
- Incorporar una migración conjunta de cambios de la antigua versión HTML si se necesita.
- Preparar despliegue con HTTPS, respaldos y revisión institucional de privacidad antes del uso real.
- Definir más adelante el perfil UTP y el superadmin multi-colegio.
