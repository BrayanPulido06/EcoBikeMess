<?php
require_once 'conexionGlobal.php';

class AsignarRecoleccionesModel {
    private $conn;

    public function __construct() {
        $this->conn = conexionDB();
        $this->ensureVisibilityColumns();
        $this->ensureGroupsSchema();
    }

    private function columnExists(string $table, string $column): bool
    {
        try {
            $stmt = $this->conn->prepare("SHOW COLUMNS FROM {$table} LIKE :col");
            $stmt->execute([':col' => $column]);
            return (bool) $stmt->fetch(PDO::FETCH_ASSOC);
        } catch (Throwable $e) {
            return false;
        }
    }

    private function ensureVisibilityColumns(): void
    {
        try {
            if (!$this->columnExists('paquetes', 'fecha_programada_recoleccion')) {
                $this->conn->exec("ALTER TABLE paquetes ADD COLUMN fecha_programada_recoleccion DATE NULL AFTER observaciones_recoleccion");
            }

            if (!$this->columnExists('paquetes', 'ocultar_recoleccion_admin')) {
                $this->conn->exec("ALTER TABLE paquetes ADD COLUMN ocultar_recoleccion_admin TINYINT(1) NOT NULL DEFAULT 0");
            }

            if (!$this->columnExists('paquetes', 'fecha_ocultacion_recoleccion_admin')) {
                $this->conn->exec("ALTER TABLE paquetes ADD COLUMN fecha_ocultacion_recoleccion_admin DATETIME NULL");
            }
        } catch (Throwable $e) {
            // No bloquear la carga si la columna ya existe o falla el alter.
        }
    }

    private function ensureGroupsSchema(): void
    {
        try {
            $this->conn->exec("CREATE TABLE IF NOT EXISTS grupos_recoleccion (
                id INT PRIMARY KEY AUTO_INCREMENT,
                nombre VARCHAR(80) NOT NULL UNIQUE,
                fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )");
            $this->conn->exec("CREATE TABLE IF NOT EXISTS grupos_recoleccion_clientes (
                cliente_id INT PRIMARY KEY,
                grupo_recoleccion_id INT NOT NULL,
                fecha_actualizacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                INDEX idx_grupo_recoleccion_cliente_grupo (grupo_recoleccion_id)
            )");
            if (!$this->columnExists('paquetes', 'grupo_recoleccion_id')) {
                $this->conn->exec('ALTER TABLE paquetes ADD COLUMN grupo_recoleccion_id INT NULL');
            }
            if (!$this->columnExists('recolecciones', 'grupo_recoleccion_id')) {
                $this->conn->exec('ALTER TABLE recolecciones ADD COLUMN grupo_recoleccion_id INT NULL');
            }
            if (!$this->columnExists('recolecciones', 'cliente_nombre_manual')) {
                $this->conn->exec('ALTER TABLE recolecciones ADD COLUMN cliente_nombre_manual VARCHAR(200) NULL');
            }
            $cliente = $this->conn->query("SHOW COLUMNS FROM recolecciones LIKE 'cliente_id'")->fetch(PDO::FETCH_ASSOC);
            if ($cliente && strtoupper((string) $cliente['Null']) !== 'YES') {
                $this->conn->exec('ALTER TABLE recolecciones MODIFY cliente_id INT NULL');
            }
            $estado = $this->conn->query("SHOW COLUMNS FROM recolecciones LIKE 'estado'")->fetch(PDO::FETCH_ASSOC);
            if ($estado && strpos((string) $estado['Type'], "'pendiente'") === false) {
                $this->conn->exec("ALTER TABLE recolecciones MODIFY estado ENUM('pendiente','asignada','en_curso','completada','cancelada') NOT NULL DEFAULT 'pendiente'");
            }
        } catch (Throwable $e) {
            throw new RuntimeException('No se pudo preparar la estructura de grupos y recolecciones manuales: ' . $e->getMessage(), 0, $e);
        }
    }

    public function getGrupos(): array
    {
        return $this->conn->query('SELECT id, nombre FROM grupos_recoleccion ORDER BY nombre')->fetchAll(PDO::FETCH_ASSOC);
    }

    public function crearGrupo(string $nombre): int
    {
        $nombre = trim($nombre);
        if ($nombre === '' || mb_strlen($nombre) > 80) {
            throw new Exception('El nombre del grupo debe tener entre 1 y 80 caracteres.');
        }
        $stmt = $this->conn->prepare('INSERT INTO grupos_recoleccion (nombre) VALUES (:nombre)');
        $stmt->execute([':nombre' => $nombre]);
        return (int) $this->conn->lastInsertId();
    }

    public function eliminarGrupo(int $grupoId): void
    {
        if ($grupoId <= 0) throw new Exception('Grupo inválido.');
        $this->conn->beginTransaction();
        try {
            $stmt = $this->conn->prepare('SELECT id FROM grupos_recoleccion WHERE id = :id');
            $stmt->execute([':id' => $grupoId]);
            if (!$stmt->fetchColumn()) throw new Exception('No se encontró el grupo.');

            $stmt = $this->conn->prepare('DELETE FROM grupos_recoleccion_clientes WHERE grupo_recoleccion_id = :id');
            $stmt->execute([':id' => $grupoId]);
            $stmt = $this->conn->prepare('UPDATE paquetes SET grupo_recoleccion_id = NULL WHERE grupo_recoleccion_id = :id');
            $stmt->execute([':id' => $grupoId]);
            $stmt = $this->conn->prepare('UPDATE recolecciones SET grupo_recoleccion_id = NULL WHERE grupo_recoleccion_id = :id');
            $stmt->execute([':id' => $grupoId]);
            $stmt = $this->conn->prepare('DELETE FROM grupos_recoleccion WHERE id = :id');
            $stmt->execute([':id' => $grupoId]);
            $this->conn->commit();
        } catch (Throwable $e) {
            if ($this->conn->inTransaction()) $this->conn->rollBack();
            throw $e;
        }
    }

    public function asignarGrupo(array $idsPaquetes, ?int $recoleccionId, ?int $grupoId, ?int $clienteId = null): void
    {
        if ($grupoId !== null) {
            $stmt = $this->conn->prepare('SELECT id FROM grupos_recoleccion WHERE id = :id');
            $stmt->execute([':id' => $grupoId]);
            if (!$stmt->fetchColumn()) throw new Exception('El grupo seleccionado ya no existe.');
        }
        $this->conn->beginTransaction();
        try {
            if ($clienteId) {
                if ($grupoId === null) {
                    $stmt = $this->conn->prepare('DELETE FROM grupos_recoleccion_clientes WHERE cliente_id = :cliente');
                    $stmt->execute([':cliente' => $clienteId]);
                } else {
                    $stmt = $this->conn->prepare('INSERT INTO grupos_recoleccion_clientes (cliente_id, grupo_recoleccion_id) VALUES (:cliente, :grupo) ON DUPLICATE KEY UPDATE grupo_recoleccion_id = VALUES(grupo_recoleccion_id)');
                    $stmt->execute([':cliente' => $clienteId, ':grupo' => $grupoId]);
                }
            }
            if ($idsPaquetes) {
                $idsPaquetes = array_values(array_unique(array_filter(array_map('intval', $idsPaquetes), fn($id) => $id > 0)));
                if ($idsPaquetes) {
                    $marks = implode(',', array_fill(0, count($idsPaquetes), '?'));
                    $stmt = $this->conn->prepare("UPDATE paquetes SET grupo_recoleccion_id = ? WHERE id IN ($marks)");
                    $stmt->execute(array_merge([$grupoId], $idsPaquetes));
                }
            }
            if ($recoleccionId) {
                $stmt = $this->conn->prepare('UPDATE recolecciones SET grupo_recoleccion_id = :grupo WHERE id = :id');
                $stmt->execute([':grupo' => $grupoId, ':id' => $recoleccionId]);
                if ($stmt->rowCount() === 0) {
                    $check = $this->conn->prepare('SELECT id FROM recolecciones WHERE id = :id');
                    $check->execute([':id' => $recoleccionId]);
                    if (!$check->fetchColumn()) throw new Exception('No se encontró la recolección manual.');
                }
            }
            $this->conn->commit();
        } catch (Throwable $e) {
            if ($this->conn->inTransaction()) $this->conn->rollBack();
            throw $e;
        }
    }

    public function crearRecoleccionManual(array $data, int $creadaPor): int
    {
        foreach (['cliente', 'direccion', 'contacto', 'telefono'] as $field) {
            if (trim((string) ($data[$field] ?? '')) === '') throw new Exception('Completa cliente, dirección, contacto y teléfono.');
        }
        $grupoId = !empty($data['grupo_id']) ? (int) $data['grupo_id'] : null;
        if ($grupoId) {
            $check = $this->conn->prepare('SELECT id FROM grupos_recoleccion WHERE id = :id');
            $check->execute([':id' => $grupoId]);
            if (!$check->fetchColumn()) throw new Exception('El grupo seleccionado ya no existe.');
        }
        $numeroOrden = 'REC-' . date('ymd') . '-' . strtoupper(bin2hex(random_bytes(2)));
        $stmt = $this->conn->prepare("INSERT INTO recolecciones
            (numero_orden, cliente_id, cliente_nombre_manual, grupo_recoleccion_id, direccion_recoleccion, nombre_contacto, telefono_contacto, descripcion_paquetes, cantidad_estimada, observaciones_recoleccion, estado, creada_por)
            VALUES (:orden, NULL, :cliente, :grupo, :direccion, :contacto, :telefono, :descripcion, :cantidad, :observaciones, 'pendiente', :creada_por)");
        $stmt->execute([
            ':orden' => $numeroOrden,
            ':cliente' => trim($data['cliente']),
            ':grupo' => $grupoId,
            ':direccion' => trim($data['direccion']),
            ':contacto' => trim($data['contacto']),
            ':telefono' => trim($data['telefono']),
            ':descripcion' => trim((string) ($data['descripcion'] ?? '')) ?: null,
            ':cantidad' => max(1, (int) ($data['cantidad'] ?? 1)),
            ':observaciones' => trim((string) ($data['observaciones'] ?? '')) ?: null,
            ':creada_por' => $creadaPor
        ]);
        return (int) $this->conn->lastInsertId();
    }

    public function asignarRecoleccionManual(int $recoleccionId, int $mensajeroId): void
    {
        $stmt = $this->conn->prepare("UPDATE recolecciones SET mensajero_id = :mensajero, estado = 'asignada', fecha_asignacion = NOW() WHERE id = :id AND cliente_id IS NULL AND estado IN ('pendiente','asignada')");
        $stmt->execute([':mensajero' => $mensajeroId, ':id' => $recoleccionId]);
        if ($stmt->rowCount() === 0) throw new Exception('No se encontró la recolección manual pendiente.');
    }

    public function cancelarRecoleccionManual(int $recoleccionId): void
    {
        $stmt = $this->conn->prepare("UPDATE recolecciones SET estado = 'cancelada' WHERE id = :id AND cliente_id IS NULL AND estado <> 'completada'");
        $stmt->execute([':id' => $recoleccionId]);
        if ($stmt->rowCount() === 0) throw new Exception('No se encontró la recolección manual.');
    }

    public function getClientes() {
        $sql = "SELECT c.id, u.nombres, u.apellidos, c.nombre_emprendimiento,
                       gc.grupo_recoleccion_id, g.nombre AS grupo_nombre
                FROM clientes c 
                JOIN usuarios u ON c.usuario_id = u.id 
                LEFT JOIN grupos_recoleccion_clientes gc ON gc.cliente_id = c.id
                LEFT JOIN grupos_recoleccion g ON g.id = gc.grupo_recoleccion_id
                ORDER BY u.nombres ASC";
        $stmt = $this->conn->prepare($sql);
        $stmt->execute();
        $clientes = [];
        while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $nombre = !empty($row['nombre_emprendimiento']) ? $row['nombre_emprendimiento'] : ($row['nombres'] . ' ' . $row['apellidos']);
            $clientes[] = [
                'id' => $row['id'],
                'nombre' => $nombre,
                'grupo_recoleccion_id' => $row['grupo_recoleccion_id'],
                'grupo_nombre' => $row['grupo_nombre']
            ];
        }
        return $clientes;
    }

    public function getMensajeros() {
        $sql = "SELECT m.id, CONCAT(u.nombres, ' ', u.apellidos) as nombre, u.estado,
                       (SELECT COUNT(*) FROM paquetes p WHERE p.mensajero_id = m.id AND p.estado IN ('asignado', 'en_transito', 'en_ruta'))
                       + (SELECT COUNT(*) FROM recolecciones r WHERE r.mensajero_id = m.id AND r.cliente_id IS NULL AND r.estado IN ('asignada', 'en_curso')) as tareas_activas
                FROM usuarios u 
                JOIN mensajeros m ON u.id = m.usuario_id 
                WHERE u.tipo_usuario = 'mensajero'
                ORDER BY u.nombres ASC";
        $stmt = $this->conn->prepare($sql);
        $stmt->execute();

        $mensajeros = [];
        while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $mensajeros[] = [
                'id' => $row['id'],
                'nombre' => $row['nombre'],
                'estado' => $row['estado'],
                'tareas_activas' => $row['tareas_activas']
            ];
        }
        return $mensajeros;
    }

    public function listarRecolecciones($filtros) {
                $sql = "SELECT 
                    COALESCE(NULLIF(TRIM(p.direccion_origen), ''), NULLIF(TRIM(c.direccion_principal), ''), '') AS direccion_origen,
                    GROUP_CONCAT(DISTINCT NULLIF(TRIM(p.remitente_nombre), '') SEPARATOR ' | ') as remitente_nombre,
                    GROUP_CONCAT(DISTINCT NULLIF(TRIM(p.remitente_telefono), '') SEPARATOR ' | ') as remitente_telefono,
                    GROUP_CONCAT(DISTINCT NULLIF(TRIM(p.observaciones_recoleccion), '') SEPARATOR ' | ') as observaciones_recoleccion,
                    MIN(p.fecha_programada_recoleccion) as fecha_programada_recoleccion,
                    p.estado as estado_paquete,
                    MAX(r.estado) as estado_recoleccion,
                    p.mensajero_id,
                    p.mensajero_recoleccion_id,
                    COALESCE(gc.grupo_recoleccion_id, p.grupo_recoleccion_id) AS grupo_recoleccion_id,
                    p.cliente_id,
                    MAX(gr.nombre) as grupo_nombre,
                    MAX(r.id) as recoleccion_id,
                    COUNT(*) as cantidad,
                    GROUP_CONCAT(p.id) as ids,
                    GROUP_CONCAT(p.numero_guia SEPARATOR ', ') as guias,
                    MAX(p.fecha_creacion) as fecha_creacion,
                    MAX(COALESCE(p.fecha_programada_recoleccion, DATE(p.fecha_creacion))) as fecha_gestion_recoleccion,
                    c.nombre_emprendimiento,
                    u_cli.nombres as cli_nombres, 
                    u_cli.apellidos as cli_apellidos,
                    COALESCE(
                        CONCAT(u_mens_rec.nombres, ' ', u_mens_rec.apellidos),
                        CONCAT(u_mens.nombres, ' ', u_mens.apellidos)
                    ) as mensajero_nombre,
                    CASE
                        WHEN p.fecha_programada_recoleccion IS NOT NULL AND p.fecha_programada_recoleccion > CURDATE() THEN 'programada'
                        WHEN COALESCE(p.fecha_programada_recoleccion, DATE(p.fecha_creacion)) < CURDATE() THEN 'verde'
                        WHEN p.fecha_programada_recoleccion IS NOT NULL THEN 'verde'
                        WHEN HOUR(p.fecha_creacion) < 13 THEN 'verde'
                        WHEN HOUR(p.fecha_creacion) < 16 THEN 'amarillo'
                        ELSE 'rojo'
                    END as color_prioridad
                FROM paquetes p
                LEFT JOIN clientes c ON p.cliente_id = c.id
                LEFT JOIN usuarios u_cli ON c.usuario_id = u_cli.id
                LEFT JOIN mensajeros m ON p.mensajero_id = m.id
                LEFT JOIN usuarios u_mens ON m.usuario_id = u_mens.id
                LEFT JOIN mensajeros m_rec ON p.mensajero_recoleccion_id = m_rec.id
                LEFT JOIN usuarios u_mens_rec ON m_rec.usuario_id = u_mens_rec.id
                LEFT JOIN recolecciones r ON p.recoleccion_id = r.id
                LEFT JOIN grupos_recoleccion_clientes gc ON gc.cliente_id = p.cliente_id
                LEFT JOIN grupos_recoleccion gr ON gr.id = COALESCE(gc.grupo_recoleccion_id, p.grupo_recoleccion_id)
                WHERE p.estado IN ('pendiente', 'asignado', 'en_transito', 'en_ruta', 'entregado')
                  AND COALESCE(p.ocultar_recoleccion_admin, 0) = 0
                  AND COALESCE(r.fecha_completada, r.fecha_asignacion, COALESCE(p.fecha_programada_recoleccion, DATE(p.fecha_creacion))) >= DATE_SUB(NOW(), INTERVAL 5 DAY)";

        $params = [];

        if (!empty($filtros['busqueda'])) {
            $sql .= " AND (p.direccion_origen LIKE :search OR c.direccion_principal LIKE :search OR u_cli.nombres LIKE :search OR c.nombre_emprendimiento LIKE :search OR u_mens.nombres LIKE :search)";
            $params[':search'] = '%' . $filtros['busqueda'] . '%';
        }

        $sql .= " GROUP BY COALESCE(NULLIF(TRIM(p.direccion_origen), ''), NULLIF(TRIM(c.direccion_principal), ''), ''), 
                           IFNULL(p.recoleccion_id, p.estado), 
                           p.mensajero_id,
                           p.mensajero_recoleccion_id,
                           COALESCE(gc.grupo_recoleccion_id, p.grupo_recoleccion_id),
                           p.cliente_id,
                           COALESCE(p.fecha_programada_recoleccion, DATE(p.fecha_creacion)),
                           CASE
                               WHEN p.fecha_programada_recoleccion IS NOT NULL THEN 'PROGRAMADA'
                               WHEN HOUR(p.fecha_creacion) < 13 THEN 'AM'
                               ELSE 'PM'
                           END 
                  ORDER BY fecha_gestion_recoleccion DESC, fecha_creacion DESC";

        $stmt = $this->conn->prepare($sql);
        $stmt->execute($params);

        $result = [];
        while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $cliente = !empty($row['nombre_emprendimiento']) ? $row['nombre_emprendimiento'] : ($row['cli_nombres'] . ' ' . $row['cli_apellidos']);

            $row['cliente_nombre'] = $cliente;
            $row['mensajero_nombre'] = $row['mensajero_nombre'] ? $row['mensajero_nombre'] : 'Sin asignar';
            $row['origen'] = 'paquetes';

            if (!empty($row['estado_recoleccion'])) {
                $row['estado'] = $row['estado_recoleccion'];
            } else {
                $row['estado'] = $row['estado_paquete'];
            }

            $result[] = $row;
        }
        $manuales = $this->conn->query("SELECT r.id AS recoleccion_id, r.grupo_recoleccion_id, g.nombre AS grupo_nombre,
                    r.direccion_recoleccion AS direccion_origen, r.nombre_contacto AS remitente_nombre,
                    r.telefono_contacto AS remitente_telefono, r.observaciones_recoleccion,
                    r.descripcion_paquetes,
                    r.cantidad_estimada AS cantidad, r.numero_orden AS guias, r.fecha_creacion,
                    DATE(r.fecha_creacion) AS fecha_gestion_recoleccion, r.estado,
                    COALESCE(NULLIF(r.cliente_nombre_manual, ''), c.nombre_emprendimiento, CONCAT(u.nombres, ' ', u.apellidos)) AS cliente_nombre,
                    COALESCE(CONCAT(um.nombres, ' ', um.apellidos), 'Sin asignar') AS mensajero_nombre,
                    'manual' AS origen, 'verde' AS color_prioridad
                FROM recolecciones r
                LEFT JOIN grupos_recoleccion g ON g.id = r.grupo_recoleccion_id
                LEFT JOIN clientes c ON c.id = r.cliente_id
                LEFT JOIN usuarios u ON u.id = c.usuario_id
                LEFT JOIN mensajeros m ON m.id = r.mensajero_id
                LEFT JOIN usuarios um ON um.id = m.usuario_id
                WHERE r.cliente_id IS NULL AND r.estado <> 'cancelada'
                ORDER BY r.fecha_creacion DESC")->fetchAll(PDO::FETCH_ASSOC);
        foreach ($manuales as &$manual) {
            $manual['ids'] = '';
            $manual['fecha_programada_recoleccion'] = null;
            $manual['estado'] = $manual['estado'] === 'asignada' ? 'asignado' : $manual['estado'];
        }
        unset($manual);
        $result = array_merge($result, $manuales);
        usort($result, fn($a, $b) => strcmp((string) ($b['fecha_creacion'] ?? ''), (string) ($a['fecha_creacion'] ?? '')));
        return $result;
    }

    public function asignarMensajeroPaquetes($ids, $mensajeroId, $creadoPor) {
        if (!preg_match('/^[0-9,]+$/', $ids)) {
            throw new Exception('IDs de paquetes inválidos.');
        }

        try {
            $this->conn->beginTransaction();

            $sqlInfo = "SELECT
                            p.cliente_id,
                            COALESCE(gc.grupo_recoleccion_id, p.grupo_recoleccion_id) AS grupo_recoleccion_id,
                            COALESCE(NULLIF(TRIM(p.direccion_origen), ''), NULLIF(TRIM(c.direccion_principal), ''), '') AS direccion_origen,
                            p.remitente_nombre,
                            p.remitente_telefono,
                            c.nombre_emprendimiento,
                            u.nombres,
                            u.apellidos,
                            u.telefono
                        FROM paquetes p
                        LEFT JOIN grupos_recoleccion_clientes gc ON gc.cliente_id = p.cliente_id
                        LEFT JOIN clientes c ON p.cliente_id = c.id
                        LEFT JOIN usuarios u ON c.usuario_id = u.id
                        WHERE p.id IN ($ids)
                        LIMIT 1";
            $stmtInfo = $this->conn->query($sqlInfo);
            $info = $stmtInfo->fetch(PDO::FETCH_ASSOC);

            if (!$info) {
                throw new Exception('No se encontraron paquetes para asignar.');
            }

            if (trim((string) ($info['direccion_origen'] ?? '')) === '') {
                throw new Exception('El paquete no tiene dirección de origen ni dirección principal registrada para la tienda. Completa una dirección antes de asignar la recolección.');
            }

            $sqlObservaciones = "SELECT GROUP_CONCAT(DISTINCT NULLIF(TRIM(observaciones_recoleccion), '') SEPARATOR ' | ')
                                 FROM paquetes
                                 WHERE id IN ($ids)";
            $observacionesRecoleccion = trim((string) $this->conn->query($sqlObservaciones)->fetchColumn());

            $sqlRecoleccionExistente = "SELECT recoleccion_id
                                        FROM paquetes
                                        WHERE id IN ($ids)
                                          AND recoleccion_id IS NOT NULL
                                        LIMIT 1";
            $stmtRecoleccionExistente = $this->conn->query($sqlRecoleccionExistente);
            $recoleccionExistenteId = $stmtRecoleccionExistente->fetchColumn();

            $numeroOrden = 'REC-' . date('ymd') . '-' . rand(1000, 9999);
            $contacto = trim((string) ($info['remitente_nombre'] ?? ''));
            if ($contacto === '') {
                $contacto = !empty($info['nombre_emprendimiento']) ? $info['nombre_emprendimiento'] : ($info['nombres'] . ' ' . $info['apellidos']);
            }
            $telefonoContacto = trim((string) ($info['remitente_telefono'] ?? ''));
            if ($telefonoContacto === '') {
                $telefonoContacto = trim((string) ($info['telefono'] ?? ''));
            }
            $cantidad = count(array_filter(explode(',', $ids)));
            if (!empty($info['grupo_recoleccion_id'])) {
                $stmtGrupo = $this->conn->prepare("UPDATE paquetes SET grupo_recoleccion_id = :grupo WHERE id IN ($ids)");
                $stmtGrupo->execute([':grupo' => $info['grupo_recoleccion_id']]);
            }

            if ($recoleccionExistenteId) {
                $sqlActualizar = "UPDATE recolecciones
                                  SET mensajero_id = :mensajero,
                                      grupo_recoleccion_id = :grupo,
                                      direccion_recoleccion = :direccion,
                                      nombre_contacto = :contacto,
                                      telefono_contacto = :telefono,
                                      cantidad_estimada = :cantidad,
                                      observaciones_recoleccion = :observaciones_recoleccion,
                                      estado = 'asignada',
                                      fecha_asignacion = NOW()
                                  WHERE id = :recoleccion_id";
                $stmtActualizar = $this->conn->prepare($sqlActualizar);
                $stmtActualizar->execute([
                    ':mensajero' => $mensajeroId,
                    ':grupo' => $info['grupo_recoleccion_id'] ?: null,
                    ':direccion' => $info['direccion_origen'],
                    ':contacto' => $contacto,
                    ':telefono' => $telefonoContacto,
                    ':cantidad' => $cantidad,
                    ':observaciones_recoleccion' => $observacionesRecoleccion !== '' ? $observacionesRecoleccion : null,
                    ':recoleccion_id' => $recoleccionExistenteId
                ]);

                $recoleccionId = $recoleccionExistenteId;
            } else {
                $sqlInsert = "INSERT INTO recolecciones
                              (numero_orden, cliente_id, mensajero_id, grupo_recoleccion_id, direccion_recoleccion, nombre_contacto, telefono_contacto, cantidad_estimada, observaciones_recoleccion, estado, fecha_asignacion, creada_por)
                              VALUES
                              (:orden, :cliente, :mensajero, :grupo, :direccion, :contacto, :telefono, :cantidad, :observaciones_recoleccion, 'asignada', NOW(), :creada_por)";
                $stmtInsert = $this->conn->prepare($sqlInsert);
                $stmtInsert->execute([
                    ':orden' => $numeroOrden,
                    ':cliente' => $info['cliente_id'],
                    ':mensajero' => $mensajeroId,
                    ':grupo' => $info['grupo_recoleccion_id'] ?: null,
                    ':direccion' => $info['direccion_origen'],
                    ':contacto' => $contacto,
                    ':telefono' => $telefonoContacto,
                    ':cantidad' => $cantidad,
                    ':observaciones_recoleccion' => $observacionesRecoleccion !== '' ? $observacionesRecoleccion : null,
                    ':creada_por' => $creadoPor
                ]);

                $recoleccionId = $this->conn->lastInsertId();
            }

            $sql = "UPDATE paquetes
                    SET mensajero_recoleccion_id = :mensajero_id,
                        recoleccion_id = :recoleccion_id,
                        estado = 'asignado'
                    WHERE id IN ($ids)";
            $stmt = $this->conn->prepare($sql);
            $stmt->execute([
                ':mensajero_id' => $mensajeroId,
                ':recoleccion_id' => $recoleccionId
            ]);

            return $this->conn->commit();
        } catch (Exception $e) {
            if ($this->conn->inTransaction()) {
                $this->conn->rollBack();
            }
            throw $e;
        }
    }

    public function obtenerDetallesPaquetes($ids) {
        if (!preg_match('/^[0-9,]+$/', $ids)) return [];

        $sql = "SELECT p.*,
                       e.observaciones as observaciones_entrega,
                       e.recaudo_real,
                       e.recibio_cambios,
                       ne.tipo as ultima_novedad_tipo,
                       ne.descripcion as ultima_novedad_descripcion,
                       c.nombre_emprendimiento, 
                       u.nombres as cli_nombres, u.apellidos as cli_apellidos, u.telefono as cli_telefono
                FROM paquetes p
                LEFT JOIN entregas e ON e.paquete_id = p.id
                LEFT JOIN (
                    SELECT n1.*
                    FROM novedades_entrega n1
                    INNER JOIN (
                        SELECT paquete_id, MAX(id) AS max_id
                        FROM novedades_entrega
                        GROUP BY paquete_id
                    ) ult ON ult.max_id = n1.id
                ) ne ON ne.paquete_id = p.id
                LEFT JOIN clientes c ON p.cliente_id = c.id
                LEFT JOIN usuarios u ON c.usuario_id = u.id
                WHERE p.id IN ($ids)";

        $stmt = $this->conn->prepare($sql);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function ocultarRecoleccionDeVista($ids) {
        if (!preg_match('/^[0-9,]+$/', $ids)) return false;
        $sql = "UPDATE paquetes
                SET ocultar_recoleccion_admin = 1,
                    fecha_ocultacion_recoleccion_admin = NOW()
                WHERE id IN ($ids)";
        $stmt = $this->conn->prepare($sql);
        return $stmt->execute();
    }

    public function getRecoleccionPorPaquete($paqueteId) {
        $sql = "SELECT r.* 
                FROM recolecciones r
                JOIN paquetes p ON p.recoleccion_id = r.id
                WHERE p.id = :paquete_id
                LIMIT 1";
        $stmt = $this->conn->prepare($sql);
        $stmt->execute([':paquete_id' => $paqueteId]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }
}
?>
