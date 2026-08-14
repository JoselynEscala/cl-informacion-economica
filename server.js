// =============================================================================
// SERVER.JS - SERVIDOR EXPRESS Y RUTAS DE LA API REST
// =============================================================================
// Este archivo implementa el servidor web Express y los endpoints para
// gestionar la información económica de los países utilizando PostgreSQL,
// transacciones atómicas (BEGIN/COMMIT/ROLLBACK) y lectura por bloques
// mediante 'pg-cursor'.
// =============================================================================

const express = require('express');
const cors = require('cors');
const path = require('path');
const Cursor = require('pg-cursor');
const { pool, probarConexion } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares globales
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Servir archivos estáticos del frontend (HTML, CSS, JS)
app.use(express.static(path.join(__dirname, 'public')));

// Verificar la conexión a la Base de Datos al iniciar
probarConexion();

// =============================================================================
// FUNCIONES AUXILIARES PARA PROMESAS CON PG-CURSOR
// =============================================================================
/**
 * Promisifica la lectura de filas desde un cursor de 'pg-cursor'.
 * @param {Cursor} cursor Instancia de Cursor activa.
 * @param {number} count Cantidad de registros a leer.
 * @returns {Promise<Array>} Registros obtenidos.
 */
const readFromCursor = (cursor, count) => {
  return new Promise((resolve, reject) => {
    cursor.read(count, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
};

/**
 * Promisifica el cierre del cursor de 'pg-cursor'.
 * @param {Cursor} cursor Instancia de Cursor activa.
 * @returns {Promise<void>}
 */
const closeCursor = (cursor) => {
  return new Promise((resolve, reject) => {
    cursor.close((err) => {
      if (err) return reject(err);
      resolve();
    });
  });
};

// =============================================================================
// ENDPOINTS DE LA API REST
// =============================================================================

/**
 * GET /paises?limit=X&page=Y
 * Obtiene la lista paginada de países mediante JOIN de 'paises' y 'paises_pib'.
 * Utiliza 'pg-cursor' para la lectura eficiente por bloques de registros.
 */
app.get('/paises', async (req, res) => {
  let client;
  try {
    // 1. Obtener los parámetros de paginación con valores por defecto
    const limit = parseInt(req.query.limit, 10) || 5;
    const page = parseInt(req.query.page, 10) || 1;

    // Validación básica de parámetros
    if (limit <= 0 || page <= 0) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Los parámetros limit y page deben ser números enteros positivos.',
      });
    }

    // 2. Solicitar un cliente del pool de conexiones
    client = await pool.connect();

    // 3. Obtener el total de registros para cálculo de páginas
    const totalQuery = 'SELECT COUNT(*) FROM paises';
    const totalResult = await client.query(totalQuery);
    const totalRegistros = parseInt(totalResult.rows[0].count, 10);
    const totalPaginas = Math.ceil(totalRegistros / limit) || 1;

    // 4. Definir la consulta combinada con JOIN
    const sqlQuery = `
      SELECT 
        p.nombre,
        p.continente,
        p.poblacion,
        pib.pib_2019,
        pib.pib_2020,
        COALESCE(w.accion, 1) AS estado_web
      FROM paises p
      INNER JOIN paises_pib pib ON p.nombre = pib.nombre
      LEFT JOIN paises_data_web w ON p.nombre = w.nombre_pais
      ORDER BY p.nombre ASC
    `;

    // 5. Instanciar el Cursor de PostgreSQL
    const cursor = client.query(new Cursor(sqlQuery));

    // 6. Mover el cursor hasta el offset correspondiente (page - 1) * limit
    const offset = (page - 1) * limit;
    if (offset > 0) {
      await readFromCursor(cursor, offset);
    }

    // 7. Leer el bloque solicitado de registros (limit)
    const filas = await readFromCursor(cursor, limit);

    // 8. Cerrar el cursor
    await closeCursor(cursor);

    // 9. Responder al cliente con la data y la metadata de paginación
    return res.status(200).json({
      ok: true,
      mensaje: `Lectura realizada con pg-cursor (Página ${page} de ${totalPaginas})`,
      data: filas,
      paginacion: {
        page,
        limit,
        totalRegistros,
        totalPaginas,
        tienePaginaSiguiente: page < totalPaginas,
        tienePaginaAnterior: page > 1,
      },
    });
  } catch (error) {
    console.error('❌ Error en GET /paises:', error);
    return res.status(500).json({
      ok: false,
      mensaje: 'Error interno del servidor al consultar países con cursor.',
      error: error.message,
    });
  } finally {
    // 10. IMPORTANTE: Garantizar la liberación del cliente al pool
    if (client) {
      client.release();
    }
  }
});

/**
 * POST /paises
 * Registra un nuevo país asegurando atomicidad con una Transacción PostgreSQL (BEGIN/COMMIT/ROLLBACK).
 * Pasos:
 * 1. Insertar en 'paises'
 * 2. Insertar en 'paises_pib'
 * 3. Insertar en 'paises_data_web' con accion = 1
 */
app.post('/paises', async (req, res) => {
  let client;
  try {
    const { nombre, continente, poblacion, pib_2019, pib_2020 } = req.body;

    // Validación de entrada
    if (!nombre || !continente || poblacion === undefined || pib_2019 === undefined || pib_2020 === undefined) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Todos los campos son obligatorios: nombre, continente, poblacion, pib_2019, pib_2020.',
      });
    }

    const numPoblacion = parseInt(poblacion, 10);
    const numPib2019 = parseInt(pib_2019, 10);
    const numPib2020 = parseInt(pib_2020, 10);

    if (isNaN(numPoblacion) || isNaN(numPib2019) || isNaN(numPib2020)) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Población, PIB 2019 y PIB 2020 deben ser valores numéricos válidos.',
      });
    }

    // 1. Obtener cliente dedicado para la transacción
    client = await pool.connect();

    // 2. INICIAR TRANSACCIÓN
    await client.query('BEGIN');

    // Paso 1: Insertar en la tabla 'paises'
    const insertPaisQuery = `
      INSERT INTO paises (nombre, continente, poblacion)
      VALUES ($1, $2, $3)
    `;
    await client.query(insertPaisQuery, [nombre.trim(), continente.trim(), numPoblacion]);

    // Paso 2: Insertar en la tabla 'paises_pib'
    const insertPibQuery = `
      INSERT INTO paises_pib (nombre, pib_2019, pib_2020)
      VALUES ($1, $2, $3)
    `;
    await client.query(insertPibQuery, [nombre.trim(), numPib2019, numPib2020]);

    // Paso 3: Insertar en 'paises_data_web' con accion = 1 (Inserción)
    const insertDataWebQuery = `
      INSERT INTO paises_data_web (nombre_pais, accion)
      VALUES ($1, 1)
      ON CONFLICT (nombre_pais) DO UPDATE SET accion = 1
    `;
    await client.query(insertDataWebQuery, [nombre.trim()]);

    // 3. CONFIRMAR TRANSACCIÓN
    await client.query('COMMIT');

    return res.status(201).json({
      ok: true,
      mensaje: `País '${nombre}' registrado exitosamente mediante transacción ACID (Acción = 1).`,
      nuevoPais: {
        nombre: nombre.trim(),
        continente: continente.trim(),
        poblacion: numPoblacion,
        pib_2019: numPib2019,
        pib_2020: numPib2020,
      },
    });
  } catch (error) {
    // 4. REVERSIÓN EN CASO DE ERROR (ROLLBACK)
    if (client) {
      try {
        await client.query('ROLLBACK');
        console.log('🔄 ROLLBACK ejecutado correctamente tras error en POST /paises.');
      } catch (rollbackErr) {
        console.error('❌ Error ejecutando ROLLBACK:', rollbackErr.message);
      }
    }

    // Identificar error por clave duplicada
    if (error.code === '23505') {
      return res.status(400).json({
        ok: false,
        mensaje: `El país '${req.body.nombre}' ya se encuentra registrado en la base de datos.`,
      });
    }

    return res.status(500).json({
      ok: false,
      mensaje: 'Error al registrar el país. Se revirtieron todos los cambios (ROLLBACK).',
      error: error.message,
    });
  } finally {
    // 5. LIBERAR CLIENTE
    if (client) {
      client.release();
    }
  }
});

/**
 * DELETE /paises/:nombre
 * Elimina un país utilizando una Transacción PostgreSQL (BEGIN/COMMIT/ROLLBACK).
 * Pasos:
 * 1. Eliminar de 'paises_pib'
 * 2. Eliminar de 'paises'
 * 3. Insertar en 'paises_data_web' con accion = 0
 */
app.delete('/paises/:nombre', async (req, res) => {
  let client;
  try {
    const nombrePais = req.params.nombre.trim();

    if (!nombrePais) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Debe especificar el nombre del país a eliminar.',
      });
    }

    // 1. Obtener cliente del pool
    client = await pool.connect();

    // Verificación preliminar de existencia del país
    const checkQuery = 'SELECT nombre FROM paises WHERE LOWER(nombre) = LOWER($1)';
    const checkRes = await client.query(checkQuery, [nombrePais]);

    if (checkRes.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        mensaje: `No se encontró el país '${nombrePais}' en la base de datos.`,
      });
    }

    const nombreExacto = checkRes.rows[0].nombre;

    // 2. INICIAR TRANSACCIÓN
    await client.query('BEGIN');

    // Paso 1: Eliminar de 'paises_pib' (dependencia por FK)
    const deletePibQuery = 'DELETE FROM paises_pib WHERE nombre = $1';
    await client.query(deletePibQuery, [nombreExacto]);

    // Paso 2: Eliminar de 'paises'
    const deletePaisQuery = 'DELETE FROM paises WHERE nombre = $1';
    await client.query(deletePaisQuery, [nombreExacto]);

    // Paso 3: Insertar/Actualizar en 'paises_data_web' con accion = 0 (Eliminación)
    const insertDataWebQuery = `
      INSERT INTO paises_data_web (nombre_pais, accion)
      VALUES ($1, 0)
      ON CONFLICT (nombre_pais) DO UPDATE SET accion = 0
    `;
    await client.query(insertDataWebQuery, [nombreExacto]);

    // 3. CONFIRMAR TRANSACCIÓN
    await client.query('COMMIT');

    return res.status(200).json({
      ok: true,
      mensaje: `País '${nombreExacto}' eliminado exitosamente mediante transacción ACID (Acción = 0).`,
    });
  } catch (error) {
    // 4. REVERSIÓN EN CASO DE ERROR (ROLLBACK)
    if (client) {
      try {
        await client.query('ROLLBACK');
        console.log('🔄 ROLLBACK ejecutado correctamente tras error en DELETE /paises.');
      } catch (rollbackErr) {
        console.error('❌ Error ejecutando ROLLBACK:', rollbackErr.message);
      }
    }

    return res.status(500).json({
      ok: false,
      mensaje: 'Error al eliminar el país. Se revirtieron los cambios (ROLLBACK).',
      error: error.message,
    });
  } finally {
    // 5. LIBERAR CLIENTE
    if (client) {
      client.release();
    }
  }
});

/**
 * GET /api/stats
 * Endpoint auxiliar para obtener estadísticas rápidas e historial de auditoría de paises_data_web.
 */
app.get('/api/stats', async (req, res) => {
  let client;
  try {
    client = await pool.connect();
    
    const countQuery = 'SELECT COUNT(*) FROM paises';
    const countRes = await client.query(countQuery);
    
    const pibQuery = 'SELECT AVG(pib_2020) AS promedio_pib_2020 FROM paises_pib';
    const pibRes = await client.query(pibQuery);
    
    const auditQuery = 'SELECT nombre_pais, accion FROM paises_data_web ORDER BY nombre_pais ASC';
    const auditRes = await client.query(auditQuery);

    return res.status(200).json({
      ok: true,
      totalPaises: parseInt(countRes.rows[0].count, 10),
      promedioPib2020: parseFloat(pibRes.rows[0].promedio_pib_2020 || 0).toFixed(2),
      auditoriaWeb: auditRes.rows,
    });
  } catch (error) {
    return res.status(500).json({ ok: false, error: error.message });
  } finally {
    if (client) client.release();
  }
});

// Ruta de fallback para servir la interfaz SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Arrancar el servidor Express
app.listen(PORT, () => {
  console.log(`🚀 Servidor ejecutándose en http://localhost:${PORT}`);
  console.log(`📊 API REST de Países disponible en http://localhost:${PORT}/paises`);
});
