# Sistema de Control Escolar Integral (SCEI) — TecNM

Proyecto de **Taller de Base de Datos** (Ingeniería en Sistemas Computacionales - TecNM) implementado con **MariaDB**, **Node.js (Express)** y **Bootstrap 5**. El sistema gestiona inscripciones, catálogos académicos, captura de calificaciones, auditoría automática y control de acceso basado en roles reales de base de datos.

---

## Arquitectura del Proyecto

* **Base de Datos:** MariaDB (`control_escolar_tecnm`)
* **Backend:** Node.js + Express + `mysql2/promise` (`server.js`, puerto `3000`)
* **Frontend:** HTML5, Bootstrap 5 y JavaScript Fetch API (`login.html`, `index.html`)

---

## Funcionalidades Implementadas por Unidad

### Unidad 1: Diseño Relacional e Integridad
* **Base de datos normalizada (3FN):** `control_escolar_tecnm`.
* **Tablas principales:** `alumno`, `profesor`, `materia`, `grupo`, `inscripcion`, `bitácora_calificaciones` y `usuarios_sistema`.
* **Restricciones de integridad:** Llaves primarias (`AUTO_INCREMENT`), llaves foráneas (`FOREIGN KEY`), claves únicas (`numero_control`, `numero_empleado`, `clave_materia`, restricción compuesta `uq_alumno_grupo`) y validaciones `CHECK` (semestre `1..13`, créditos `> 0`) y `ENUM`.

### Unidad 2: Programación en Base de Datos
* **Procedimiento Almacenado de Inscripción (`sp_inscribir_alumno`):** Valida existencia del grupo, verifica disponibilidad de cupo (`alumnos_inscritos < capacidad_maxima`), registra la inscripción e incrementa el contador de inscritos.
* **Procedimiento Transaccional ACID (`sp_inscribir_alumno_tx`):** Ejecuta inscripciones bajo control transaccional explícito (`START TRANSACTION`, bloqueo pesimista con `FOR UPDATE`, `COMMIT` y `ROLLBACK` ante errores).
* **Auditoría Automática (`trg_auditoria_calificaciones`):** Trigger `AFTER UPDATE` sobre `inscripcion` que registra en `bitácora_calificaciones` la calificación anterior, la nueva calificación, la fecha/hora y el usuario real de MariaDB (`USER()`) que realizó la modificación.

### Unidad 3: Administración, Seguridad y Control de Acceso
* **Usuarios y Privilegios en MariaDB:**
  * `scei_admin@localhost`: Control total sobre `control_escolar_tecnm`.
  * `scei_docente@localhost`: Lectura de catálogos/bitácora y actualización exclusiva de `calificacion_parcial` y `calificacion_final` en `inscripcion`.
  * `scei_alumno@localhost`: Acceso de solo lectura (`SELECT`) a catálogos, inscripciones y bitácora.
* **Pools de Conexión Dinámicos (`poolsPorRol`):** `server.js` enruta cada petición `/api/*` al pool de MariaDB correspondiente según el rol activo enviado en el encabezado `x-rol-usuario`.
* **Autenticación y Control en Interfaz:** Pantalla de inicio de sesión (`login.html` -> `POST /api/login`) con gestión de sesión (`sessionStorage`), selector de perfil activo en `index.html` y restricción de controles según el rol (`ADMIN`, `DOCENTE`, `ALUMNO`).

---

## Estructura de Archivos

```text
sistema-control-escolar/
├── server.js       # API REST en Express y pools de conexión por rol en MariaDB
├── login.html      # Inicio de sesión y validación de credenciales por rol
├── index.html      # Panel principal: inscripciones, altas, calificaciones, catálogos y bitácora
├── package.json    # Dependencias del proyecto (express, mysql2, cors)
└── README.md       # Documentación del sistema
