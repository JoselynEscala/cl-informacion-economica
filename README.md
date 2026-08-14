# 🌎 Sistema de Información Económica de Países (API REST + Frontend SPA)

Proyecto de desarrollo web práctico desarrollado con **Node.js**, **Express**, **PostgreSQL**, la librería oficial **`pg`**, lectura en streaming por bloques con **`pg-cursor`** e interfaz cliente con **Tailwind CSS** y **Axios**.

---

## 📌 Tabla de Contenidos
1. [Descripción General](#-descripción-general)
2. [Estructura del Proyecto](#-estructura-del-proyecto)
3. [Requisitos Previos](#-requisitos-previos)
4. [Instalación y Configuración](#-instalación-y-configuración)
5. [Explicación Detallada Archivo por Archivo](#-explicación-detallada-archivo-por-archivo)
6. [Conceptos Clave para la Defensa en la Presentación](#-conceptos-clave-para-la-defensa-en-la-presentación)
7. [Endpoints de la API REST](#-endpoints-de-la-api-rest)

---

## 📖 Descripción General

Este proyecto resuelve una actividad práctica universitaria / académica para gestionar información económica mundial (población y PIB de países). Aplica dos patrones fundamentales de bases de datos avanzadas y desarrollo backend:

1. **Lectura por Bloques (Paginación con `pg-cursor`)**: En lugar de traer miles de registros a memoria con un simple `SELECT *`, el servidor lee bloques específicos de datos (`5`, `10` o `20` registros) directamente desde el motor de PostgreSQL mediante un cursor.
2. **Transacciones Atómicas (ACID)**: Las operaciones de **creación (`POST /paises`)** y **eliminación (`DELETE /paises/:nombre`)** afectan múltiples tablas (`paises`, `paises_pib`, `paises_data_web`). Para evitar datos inconsistentes, se ejecutan dentro de bloques de transacción (`BEGIN`, `COMMIT`, `ROLLBACK`) asegurando que ante cualquier error la base de datos vuelva exactamente a su estado previo.

---

## 📁 Estructura del Proyecto

```text
cl-informacion-economica/
├── schema.sql           # Script de PostgreSQL para creación de tablas e inserciones iniciales (UTF-8)
├── package.json         # Configuración de Node.js y dependencias (express, pg, pg-cursor, dotenv, cors)
├── .env.example         # Plantilla de variables de entorno de conexión
├── .env                 # Variables de entorno locales
├── db.js                # Pool de conexiones reutilizables de PostgreSQL
├── server.js            # Servidor Express, manejo de pg-cursor y endpoints con transacciones
├── public/
│   ├── index.html       # Interfaz visual responsiva con Tailwind CSS CDN y Modales
│   └── app.js           # Lógica frontend, llamadas Axios y paginación por bloques
└── README.md            # Documentación completa y guía de defensa académica
```

---

## ⚙️ Requisitos Previos

- **Node.js**: v16.x o superior.
- **PostgreSQL**: v12.x o superior ejecutándose localmente o en un servidor remoto.
- **pgAdmin** o la herramienta CLI `psql` para ejecutar el script SQL.

---

## 🚀 Instalación y Configuración

### Paso 1: Clonar / Ubicar el proyecto
Asegúrate de estar en la carpeta raíz del proyecto:
```bash
cd cl-informacion-economica
```

### Paso 2: Instalar las dependencias de Node.js
Ejecuta el siguiente comando para instalar `express`, `pg`, `pg-cursor`, `cors`, `dotenv` y `nodemon`:
```bash
npm install
```

### Paso 3: Configurar la Base de Datos en PostgreSQL

1. Abre **pgAdmin** o terminal `psql`.
2. Crea una nueva base de datos llamada `informacion_economica`:
   ```sql
   CREATE DATABASE informacion_economica;
   ```
3. Ejecuta todo el contenido del archivo `schema.sql` dentro de la base de datos `informacion_economica`.

### Paso 4: Configurar el archivo `.env`
Verifica que los datos en `.env` coincidan con tus credenciales locales de PostgreSQL:
```env
PORT=3000
PGHOST=localhost
PGUSER=postgres
PGPASSWORD=tu_contraseña_postgres
PGDATABASE=informacion_economica
PGPORT=5432
```

### Paso 5: Iniciar el Servidor Web

- **Modo Desarrollo (con auto-recarga nodemon)**:
  ```bash
  npm run dev
  ```

- **Modo Producción**:
  ```bash
  npm start
  ```

Abre tu navegador web e ingresa a: **`http://localhost:3000`**

---

## 🔍 Explicación Detallada Archivo por Archivo

### 1. `schema.sql`
- **`paises`**: Tabla primaria con `nombre` (PK), `continente` y `poblacion`.
- **`paises_pib`**: Contiene `pib_2019` y `pib_2020`. Posee una clave foránea `CONSTRAINT fk_paises FOREIGN KEY (nombre) REFERENCES paises (nombre)`.
- **`paises_data_web`**: Tabla de auditoría. `nombre_pais` (PK) y `accion` (donde `1 = Inserción` y `0 = Eliminación`).
- Corrección de codificación a UTF-8 (ej. `España`, `Japón`, `América`).

### 2. `db.js`
Crea y exporta una instancia de `Pool` de la librería `pg`. El pool administra un grupo de conexiones activas reutilizables en lugar de abrir y cerrar una conexión física TCP en cada petición HTTP, lo cual mejora dramáticamente el rendimiento del servidor.

### 3. `server.js`
Contiene la arquitectura del servidor backend y la lógica de los endpoints:

- **`GET /paises?limit=X&page=Y` (Uso de `pg-cursor`)**:
  - Obtiene un cliente dedicado del pool (`pool.connect()`).
  - Instancia un `Cursor` con la consulta SQL `JOIN` entre `paises` y `paises_pib`.
  - Mueve el puntero del cursor al offset deseado mediante `cursor.read(offset, callback)`.
  - Lee exactamente la cantidad de filas del bloque (`limit`) mediante `cursor.read(limit, callback)`.
  - Cierra el cursor (`cursor.close()`) y libera el cliente en el bloque `finally` (`client.release()`).

- **`POST /paises` (Transacción ACID de Registro)**:
  - Inicia la transacción con `client.query('BEGIN')`.
  - Paso 1: Inserta en `paises`.
  - Paso 2: Inserta en `paises_pib`.
  - Paso 3: Inserta o actualiza en `paises_data_web` estableciendo `accion = 1`.
  - Confirma con `client.query('COMMIT')`.
  - En caso de error: ejecuta `client.query('ROLLBACK')` y retorna código de estado HTTP 400 o 500.

- **`DELETE /paises/:nombre` (Transacción ACID de Eliminación)**:
  - Inicia la transacción con `client.query('BEGIN')`.
  - Paso 1: Elimina de `paises_pib`.
  - Paso 2: Elimina de `paises`.
  - Paso 3: Registra en `paises_data_web` estableciendo `accion = 0`.
  - Confirma con `client.query('COMMIT')`.
  - En caso de error: ejecuta `client.query('ROLLBACK')` y libera el cliente en `finally`.

### 4. `public/index.html`
Interfaz moderna de tipo SPA (Single Page Application) construida con HTML5, **Tailwind CSS CDN**, tipografía Inter y FontAwesome icons. Incluye:
- Selector de límite por página (5, 10, 20).
- Botones de navegación de página ("Anterior" / "Siguiente").
- Modales para agregar y eliminar países.
- Drawer / Modal para consultar el historial de auditoría de `paises_data_web`.

### 5. `public/app.js`
Lógica del cliente basada en **Axios** para interactuar con la API REST de forma asíncrona (`async/await`):
- Petición asíncrona a `GET /paises` para actualizar la tabla dinámicamente según la página y límite de `pg-cursor`.
- Envío del formulario con `Axios.post` para agregar países.
- Eliminación con `Axios.delete` para borrar países.
- Sistema visual de alertas flotantes (Toasts) para informar al usuario de éxitos y errores devueltos por el backend.

---

## 🎓 Conceptos Clave para la Defensa en la Presentación

Si debes exponer o defender este proyecto ante tus profesores o compañeros, aquí tienes las respuestas a las preguntas más probables:

### 1. ¿Por qué usamos `pg-cursor` en lugar de una consulta `LIMIT / OFFSET` convencional?
> **Respuesta:** En tablas gigantescas (con millones de filas), un `OFFSET 100000` obliga a la base de datos a procesar y descartar 100,000 registros antes de retornar los siguientes. Con `pg-cursor`, la base de datos mantiene un puntero abierto en el servidor y lee directamente en streaming por bloques de memoria de tamaño fijo (`read(count)`), optimizando drásticamente el uso de RAM tanto en Node.js como en PostgreSQL.

### 2. ¿Qué garantiza el bloque `try / catch / finally` con `client.release()`?
> **Respuesta:** Garantiza que sin importar si la consulta tuvo éxito o falló estrepitosamente, el cliente de PostgreSQL siempre se devolverá al `Pool`. Si no usáramos `finally { client.release(); }`, las conexiones quedarían colgadas ("unreleased clients"), agotando rápidamente las conexiones del pool y haciendo colapsar el servidor Node.js.

### 3. ¿Cómo funciona la Transacción ACID en `POST /paises` y `DELETE /paises/:nombre`?
> **Respuesta:**
> - `BEGIN`: Le indica a PostgreSQL que las siguientes instrucciones forman parte de una unidad de trabajo indivisible.
> - `COMMIT`: Consolida y guarda todos los cambios permanentemente en el disco solo si todas las instrucciones se ejecutaron sin fallos.
> - `ROLLBACK`: Si alguna instrucción falla (por ejemplo, violar una clave foránea o nombre duplicado), cancela y deshace absolutamente todos los pasos previos de esa transacción, manteniendo la integridad referencial de la base de datos.

---

## 🔌 Endpoints de la API REST

| Método | Ruta | Descripción | Parámetros / Body | Respuestas |
| :--- | :--- | :--- | :--- | :--- |
| **GET** | `/paises` | Obtiene países paginados con `pg-cursor` | Query: `limit` (def: 5), `page` (def: 1) | `200 OK`, `500 Error` |
| **POST** | `/paises` | Registra un país (Transacción ACID) | Body: `{ nombre, continente, poblacion, pib_2019, pib_2020 }` | `201 Created`, `400 Bad Request`, `500 Error` |
| **DELETE**| `/paises/:nombre` | Elimina un país (Transacción ACID) | Params: `nombre` | `200 OK`, `404 Not Found`, `500 Error` |
| **GET** | `/api/stats` | Estadísticas generales y auditoría web | Ninguno | `200 OK`, `500 Error` |
