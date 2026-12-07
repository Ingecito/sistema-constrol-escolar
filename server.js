const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static(__dirname));


// Pools de conexión reales por rol en MariaDB
const poolsPorRol = {
    admin: mysql.createPool({
        host: 'localhost',
        user: 'scei_admin',
        password: 'AdminPass123!',
        database: 'control_escolar_tecnm',
        waitForConnections: true,
        connectionLimit: 5
    }),
    docente: mysql.createPool({
        host: 'localhost',
        user: 'scei_docente',
        password: 'DocentePass123!',
        database: 'control_escolar_tecnm',
        waitForConnections: true,
        connectionLimit: 5
    }),
    alumno: mysql.createPool({
        host: 'localhost',
        user: 'scei_alumno',
        password: 'AlumnoPass123!',
        database: 'control_escolar_tecnm',
        waitForConnections: true,
        connectionLimit: 5
    })
};

// Lee el rol enviado desde index.html en x-rol-usuario y asigna el pool en req.db
app.use('/api', (req, res, next) => {
    const rolHeader = (req.headers['x-rol-usuario'] || 'admin').toLowerCase();
    req.rolUsuario = poolsPorRol[rolHeader] ? rolHeader : 'alumno';
    req.db = poolsPorRol[req.rolUsuario];
    next();
});

// Bloquea con 403 si el rol actual no está permitido en esa ruta
function requerirRoles(...rolesPermitidos) {
    return (req, res, next) => {
        if (!rolesPermitidos.includes(req.rolUsuario)) {
            return res.status(403).json({
                error: `Acceso denegado (403): el rol '${req.rolUsuario}' no tiene permiso para esta operación.`
            });
        }
        next();
    };
}

// Ruta API para recibir la petición de inscripción desde el Frontend
app.post('/api/inscribir', async (req, res) => {
    const { idAlumno, idGrupo } = req.body;

    if (!idAlumno || !idGrupo) {
        return res.status(400).json({ error: 'Faltan datos requeridos (idAlumno o idGrupo).' });
    }

    try {
        // Llamada al Procedimiento Almacenado de la Unidad 2
        await req.db.query('CALL sp_inscribir_alumno(?, ?, @mensaje)', [idAlumno, idGrupo]);
        const [resultMensaje] = await req.db.query('SELECT @mensaje AS mensaje');
        
        const mensajeBD = resultMensaje[0].mensaje;

        if (mensajeBD && mensajeBD.includes('Error')) {
            return res.status(400).json({ error: mensajeBD });
        }

        res.json({ mensaje: mensajeBD });
    } catch (error) {
        console.error('Error al ejecutar el procedimiento:', error);
        res.status(500).json({ error: 'Error interno en el servidor de base de datos: ' + error.message });
    }
});

// Ruta API para Login y validación de roles (Unidad 3)
app.post('/api/login', async (req, res) => {
    const { usuario, password } = req.body;

    if (!usuario || !password) {
        return res.status(400).json({ error: 'Ingresa usuario y contraseña.' });
    }

    try {
        const [rows] = await poolsPorRol.admin.query(
            'SELECT id_usuario, usuario, rol FROM usuarios_sistema WHERE usuario = ? AND password = ?',
            [usuario, password]
        );

        if (rows.length === 0) {
            return res.status(401).json({ error: 'Credenciales incorrectas.' });
        }

        res.json({
            mensaje: 'Inicio de sesión exitoso',
            usuario: rows[0].usuario,
            rol: rows[0].rol
        });
    } catch (error) {
        console.error('Error en login:', error);
        res.status(500).json({ error: 'Error interno al verificar usuario.' });
    }
});

// Alta de alumno desde la interfaz web
app.post('/api/alumnos', async (req, res) => {
    const { numero_control, nombre, apellido_paterno, apellido_materno, correo, semestre_actual } = req.body;

    if (!numero_control || !nombre || !apellido_paterno || !semestre_actual) {
        return res.status(400).json({ error: 'Completa número de control, nombre, apellido paterno y semestre.' });
    }

    try {
        const [result] = await req.db.query(
            `INSERT INTO alumno (numero_control, nombre, apellido_paterno, apellido_materno, correo, semestre_actual)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                numero_control.trim(),
                nombre.trim(),
                apellido_paterno.trim(),
                apellido_materno ? apellido_materno.trim() : null,
                correo ? correo.trim() : null,
                parseInt(semestre_actual, 10)
            ]
        );

        res.json({
            mensaje: `Alumno registrado exitosamente con ID: ${result.insertId}`,
            id_alumno: result.insertId
        });
    } catch (error) {
        console.error('Error al registrar alumno:', error);
        res.status(400).json({ error: 'Error al registrar alumno: ' + error.message });
    }
});

// Alta de grupo desde la interfaz web
app.post('/api/grupos', async (req, res) => {
    const { id_materia, id_profesor, periodo, capacidad_maxima } = req.body;

    if (!id_materia || !id_profesor || !periodo) {
        return res.status(400).json({ error: 'Completa ID de materia, ID de profesor y periodo.' });
    }

    try {
        const cap = capacidad_maxima ? parseInt(capacidad_maxima, 10) : 35;
        const [result] = await req.db.query(
            `INSERT INTO grupo (id_materia, id_profesor, periodo, capacidad_maxima, alumnos_inscritos)
             VALUES (?, ?, ?, ?, 0)`,
            [parseInt(id_materia, 10), parseInt(id_profesor, 10), periodo.trim(), cap]
        );

        res.json({
            mensaje: `Grupo creado exitosamente con ID: ${result.insertId}`,
            id_grupo: result.insertId
        });
    } catch (error) {
        console.error('Error al crear grupo:', error);
        res.status(400).json({ error: 'Error al crear grupo: ' + error.message });
    }
});

// Consultas de catálogo y registros (Paneles de Consulta)
app.get('/api/grupos', async (req, res) => {
    try {
        const [rows] = await req.db.query(`
            SELECT g.id_grupo, m.clave_materia, m.nombre_materia,
                   CONCAT(p.nombre, ' ', p.apellidos) AS docente,
                   g.periodo, g.alumnos_inscritos, g.capacidad_maxima
            FROM grupo g
            INNER JOIN materia m ON g.id_materia = m.id_materia
            INNER JOIN profesor p ON g.id_profesor = p.id_profesor
            ORDER BY g.id_grupo DESC
        `);
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: 'Error al consultar grupos: ' + error.message });
    }
});

app.get('/api/materias', async (req, res) => {
    try {
        const [rows] = await req.db.query(`
            SELECT id_materia, clave_materia, nombre_materia, creditos
            FROM materia
            ORDER BY id_materia ASC
        `);
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: 'Error al consultar materias: ' + error.message });
    }
});

app.get('/api/alumnos', async (req, res) => {
    try {
        const [rows] = await req.db.query(`
            SELECT id_alumno, numero_control, nombre, apellido_paterno, apellido_materno,
                   correo, semestre_actual, estado
            FROM alumno
            ORDER BY id_alumno DESC
        `);
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: 'Error al consultar alumnos: ' + error.message });
    }
});

app.get('/api/docentes', async (req, res) => {
    try {
        const [rows] = await req.db.query(`
            SELECT id_profesor, numero_empleado, nombre, apellidos, departamento
            FROM profesor
            ORDER BY id_profesor ASC
        `);
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: 'Error al consultar docentes: ' + error.message });
    }
});

// Bloque Docente: actualizar calificaciones de una inscripción
app.put('/api/calificaciones', async (req, res) => {
    const { id_inscripcion, calificacion_parcial, calificacion_final } = req.body;

    if (!id_inscripcion || calificacion_parcial === undefined || calificacion_final === undefined) {
        return res.status(400).json({ error: 'Completa ID de inscripción, calificación parcial y final.' });
    }

    try {
        const [result] = await req.db.query(
            `UPDATE inscripcion
             SET calificacion_parcial = ?, calificacion_final = ?
             WHERE id_inscripcion = ?`,
            [parseFloat(calificacion_parcial), parseFloat(calificacion_final), parseInt(id_inscripcion, 10)]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'No se encontró la inscripción indicada.' });
        }

        res.json({ mensaje: 'Calificaciones actualizadas correctamente.' });
    } catch (error) {
        res.status(500).json({ error: 'Error al actualizar calificaciones: ' + error.message });
    }
});

// Alta de profesor desde la interfaz web
app.post('/api/docentes', async (req, res) => {
    const { numero_empleado, nombre, apellidos, departamento } = req.body;

    if (!numero_empleado || !nombre || !apellidos) {
        return res.status(400).json({ error: 'Completa número de empleado, nombre y apellidos.' });
    }

    try {
        const [result] = await req.db.query(
            `INSERT INTO profesor (numero_empleado, nombre, apellidos, departamento)
             VALUES (?, ?, ?, ?)`,
            [
                numero_empleado.trim(),
                nombre.trim(),
                apellidos.trim(),
                departamento ? departamento.trim() : null
            ]
        );

        res.json({
            mensaje: `Profesor registrado con ID: ${result.insertId}`,
            id_profesor: result.insertId
        });
    } catch (error) {
        console.error('Error al registrar profesor:', error);
        res.status(400).json({ error: 'Error al registrar profesor: ' + error.message });
    }
});

// Alta de materia desde la interfaz web
app.post('/api/materias', async (req, res) => {
    const { clave_materia, nombre_materia, creditos } = req.body;

    if (!clave_materia || !nombre_materia || !creditos) {
        return res.status(400).json({ error: 'Completa clave, nombre de la materia y créditos.' });
    }

    try {
        const [result] = await req.db.query(
            `INSERT INTO materia (clave_materia, nombre_materia, creditos)
             VALUES (?, ?, ?)`,
            [clave_materia.trim(), nombre_materia.trim(), parseInt(creditos, 10)]
        );

        res.json({
            mensaje: `Materia registrada con ID: ${result.insertId}`,
            id_materia: result.insertId
        });
    } catch (error) {
        console.error('Error al registrar materia:', error);
        res.status(400).json({ error: 'Error al registrar materia: ' + error.message });
    }
});

// Inscripción transaccional con START TRANSACTION / FOR UPDATE / COMMIT / ROLLBACK
app.post('/api/inscribir-tx', async (req, res) => {
    const idAlumno = req.body.idAlumno ?? req.body.id_alumno;
    const idGrupo = req.body.idGrupo ?? req.body.id_grupo;

    if (!idAlumno || !idGrupo) {
        return res.status(400).json({ error: 'Faltan datos requeridos (idAlumno o idGrupo).' });
    }

    try {
        await req.db.query('CALL sp_inscribir_alumno_tx(?, ?, @mensaje_tx)', [
            parseInt(idAlumno, 10),
            parseInt(idGrupo, 10)
        ]);
        const [rows] = await req.db.query('SELECT @mensaje_tx AS mensaje');
        const mensajeBD = rows[0].mensaje;

        if (mensajeBD.startsWith('Error')) {
            return res.status(400).json({ error: mensajeBD });
        }

        res.json({ mensaje: mensajeBD });
    } catch (error) {
        console.error('Error en inscripción transaccional:', error);
        res.status(500).json({ error: 'Error en la transacción de base de datos: ' + error.message });
    }
});

app.get('/api/bitacora', async (req, res) => {
    try {
        const [rows] = await req.db.query(`
            SELECT
                b.id_bitacora,
                b.id_inscripcion,
                a.numero_control,
                CONCAT(a.nombre, ' ', a.apellido_paterno) AS alumno,
                m.clave_materia,
                m.nombre_materia,
                b.calificacion_anterior,
                b.calificacion_nueva,
                b.fecha_modificacion,
                b.usuario_bd
            FROM \`bitácora_calificaciones\` b
            LEFT JOIN inscripcion i ON b.id_inscripcion = i.id_inscripcion
            LEFT JOIN alumno a ON i.id_alumno = a.id_alumno
            LEFT JOIN grupo g ON i.id_grupo = g.id_grupo
            LEFT JOIN materia m ON g.id_materia = m.id_materia
            ORDER BY b.id_bitacora DESC
            LIMIT 30
        `);
        res.json(rows);
    } catch (error) {
        console.error('Error al consultar bitácora:', error);
        res.status(500).json({ error: 'No se pudo consultar la bitácora de calificaciones.' });
    }
});

app.use(express.static(__dirname));

app.get('/index.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Iniciar el servidor en el puerto 3000 escuchando en todas las interfaces locales
const PORT = 3000;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor backend corriendo exitosamente en http://localhost:${PORT}`);
});