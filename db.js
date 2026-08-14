// =============================================================================
// DB.JS - CONFIGURACIÓN DEL POOL DE CONEXIONES POSTGRESQL
// =============================================================================
// Este módulo administra el grupo (pool) de conexiones reutilizables hacia
// la base de datos PostgreSQL utilizando el paquete oficial 'pg'.
// =============================================================================

const { Pool } = require('pg');
require('dotenv').config();

// Configuración del Pool utilizando las variables de entorno
const pool = new Pool({
  host: process.env.PGHOST || 'localhost',
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || 'postgres',
  database: process.env.PGDATABASE || 'informacion_economica',
  port: parseInt(process.env.PGPORT || '5432', 10),
  // Opciones del Pool recomendadas para desarrollo y producción
  max: 10, // Máximo número de clientes en el pool
  idleTimeoutMillis: 30000, // Tiempo máximo que un cliente permanece inactivo
  connectionTimeoutMillis: 5000, // Tiempo máximo de espera para obtener conexión
});

// Evento para detectar errores inesperados en el pool de clientes inactivos
pool.on('error', (err) => {
  console.error('❌ Error inesperado en el Pool de PostgreSQL:', err.message);
});

/**
 * Función auxiliar para verificar la conectividad a la BD al arrancar la app.
 */
const probarConexion = async () => {
  try {
    const client = await pool.connect();
    console.log('✅ Conexión exitosa a la base de datos PostgreSQL.');
    client.release();
  } catch (error) {
    console.error('❌ Error conectando a PostgreSQL:', error.message);
    console.error('💡 Asegúrate de tener PostgreSQL ejecutándose y la BD creada con schema.sql');
  }
};

module.exports = {
  pool,
  probarConexion,
};
