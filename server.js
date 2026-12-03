const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

// Configuración de la conexión a MariaDB (ajusta la contraseña si es necesario)
const pool = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: 'jaret2420',
    database: 'control_escolar_tecnm',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Ruta API para recibir la petición de inscripción desde el Frontend
app.post('/api/inscribir', async (req, res) => {
    const { idAlumno, idGrupo } = req.body;

    if (!idAlumno || !idGrupo) {
        return res.status(400).json({ error: 'Faltan datos requeridos (idAlumno o idGrupo).' });
    }

    try {
        // Llamada al Procedimiento Almacenado de la Unidad 2
        await pool.query('CALL sp_inscribir_alumno(?, ?, @mensaje)', [idAlumno, idGrupo]);
        const [resultMensaje] = await pool.query('SELECT @mensaje AS mensaje');
        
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

// Iniciar el servidor en el puerto 3000 escuchando en todas las interfaces locales
const PORT = 3000;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor backend corriendo exitosamente en http://localhost:${PORT}`);
});