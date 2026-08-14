-- Eliminar tablas si existen (en orden inverso de dependencia por claves foráneas)
DROP TABLE IF EXISTS paises_pib;
DROP TABLE IF EXISTS paises_data_web;
DROP TABLE IF EXISTS paises;

-- 1. Tabla principal de Países
CREATE TABLE paises (
    nombre VARCHAR(200) NOT NULL,
    continente VARCHAR(200) NOT NULL,
    poblacion BIGINT NOT NULL,
    PRIMARY KEY (nombre)
);

-- 2. Tabla de Producto Interno Bruto
CREATE TABLE paises_pib (
    nombre VARCHAR(200) NOT NULL,
    pib_2019 INTEGER NOT NULL,
    pib_2020 INTEGER NOT NULL,
    PRIMARY KEY (nombre),
    CONSTRAINT fk_paises FOREIGN KEY (nombre)
        REFERENCES paises (nombre)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

-- 3. Tabla de auditoría web (accion: 1 = Inserción, 0 = Eliminación)
CREATE TABLE paises_data_web (
    nombre_pais VARCHAR(200) NOT NULL,
    accion INTEGER NOT NULL, -- 1: Inserción, 0: Eliminación
    PRIMARY KEY (nombre_pais)
);

-- =============================================================================
-- INSERCIÓN DE DATOS INICIALES
-- =============================================================================

-- Inserción en 'paises'
INSERT INTO paises (nombre, continente, poblacion) VALUES
('Luxemburgo', 'Europa', 602005),
('Suiza', 'Europa', 8500000),
('Noruega', 'Europa', 5367580),
('Estados Unidos', 'América', 325719178),
('Holanda', 'Europa', 6100000),
('Finlandia', 'Europa', 5513000),
('Alemania', 'Europa', 83149300),
('Japón', 'Asia', 126150000),
('España', 'Europa', 47329981),
('Chile', 'América', 19107216),
('México', 'América', 128649565),
('Brasil', 'América', 212216052),
('Argentina', 'América', 45195777);

-- Inserción en 'paises_pib' (Valores PIB per cápita en USD)
INSERT INTO paises_pib (nombre, pib_2019, pib_2020) VALUES
('Luxemburgo', 115200, 116730),
('Suiza', 85160, 86670),
('Noruega', 82770, 78330),
('Estados Unidos', 65060, 67430),
('Holanda', 54130, 53870),
('Finlandia', 50880, 50770),
('Alemania', 49690, 47990),
('Japón', 41420, 43040),
('España', 31910, 30730),
('Chile', 16280, 15850),
('México', 9870, 10410),
('Brasil', 9160, 8960),
('Argentina', 9050, 9730);

-- Inserción en 'paises_data_web' (Registro inicial de inserciones previa)
INSERT INTO paises_data_web (nombre_pais, accion) VALUES
('Luxemburgo', 1),
('Suiza', 1),
('Noruega', 1),
('Estados Unidos', 1),
('Holanda', 1),
('Finlandia', 1);
