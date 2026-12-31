// public/js/asignarRecolecciones.js
let recolecciones = [];
let todosLosMensajeros = [];
let gruposRecoleccion = [];
let todosLosClientes = [];
let paquetesDetalleActual = [];
let currentRotuloData = null;

document.addEventListener('DOMContentLoaded', function() {
    setupEventListeners();
    loadInitialData();
    cargarMensajerosEnModal();
});

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function formatCurrency(value) {
    return new Intl.NumberFormat('es-CO', {
        style: 'currency',
        currency: 'COP',
        minimumFractionDigits: 0
    }).format(Number(value) || 0);
}

function isTruthyValue(value) {
    const text = String(value ?? '').trim().toLowerCase();
    return ['1', 'si', 's\u00ed', 'true', 'x', 'yes'].includes(text);
}

function normalizeYesNo(value) {
    return isTruthyValue(value) ? 'Si' : 'No';
}

function hasMessengerRecollectionClose(recoleccionData) {
    if (!recoleccionData) return false;

    const estadoRecoleccion = String(recoleccionData.estado || '').toLowerCase();
    return estadoRecoleccion === 'completada'
        || Boolean(recoleccionData.fecha_completada)
        || Boolean(recoleccionData.foto_recoleccion)
        || Number(recoleccionData.cantidad_real || 0) > 0;
}

function getPackageObservations(paquete) {
    const observaciones = [
        ['Recoleccion', paquete.observaciones_recoleccion],
        ['Entrega', paquete.instrucciones_entrega],
        ['Registro entrega', paquete.observaciones_entrega],
        ['Ultima novedad', paquete.ultima_novedad_descripcion]
    ].filter(([, value]) => String(value ?? '').trim() !== '');

    if (observaciones.length === 0) {
        return '<span class="text-muted">Sin observaciones</span>';
    }

    return observaciones.map(([label, value]) => `
        <div class="package-note"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</div>
    `).join('');
}

function getPackageAdditions(paquete) {
    const additions = [];
    const addressText = `${paquete.direccion_origen || ''} ${paquete.direccion_destino || ''}`.toLowerCase();

    if (isTruthyValue(paquete.envio_mismo_dia)) additions.push('Entrega hoy');
    if (isTruthyValue(paquete.recoger_cambios)) additions.push('Recoger cambios');
    if (isTruthyValue(paquete.zona_periferica)) additions.push('Zona periferica');
    if (addressText.includes('usme')) additions.push('Ubicacion Usme');
    if (String(paquete.tipo_servicio || '').toLowerCase() === 'contraentrega' || Number(paquete.recaudo_esperado || 0) > 0) {
        additions.push(`Recaudo ${formatCurrency(paquete.recaudo_esperado)}`);
    }

    if (additions.length === 0) {
        return '<span class="text-muted">Sin adicionales</span>';
    }

    return additions.map(text => `<span class="package-pill">${escapeHtml(text)}</span>`).join('');
}

function buildFileUrl(path) {
    const cleanPath = String(path ?? '').trim();
    if (!cleanPath) return '';
    if (/^https?:\/\//i.test(cleanPath)) return cleanPath;
    return `../../${cleanPath.replace(/^(\.\.\/|\.\/|\/)+/, '')}`;
}

function getRecollectionPhotos(rawValue) {
    if (!rawValue) return [];

    if (Array.isArray(rawValue)) {
        return rawValue.filter(Boolean);
    }

    const rawText = String(rawValue).trim();
    if (!rawText) return [];

    try {
        const parsed = JSON.parse(rawText);
        return Array.isArray(parsed) ? parsed.filter(Boolean) : [rawText];
    } catch (error) {
        return [rawText];
    }
}

function buildRecollectionPhotosHtml(recoleccionData) {
    const fotos = getRecollectionPhotos(recoleccionData?.foto_recoleccion);

    if (fotos.length === 0) {
        return '<p class="text-muted">El mensajero aun no ha subido foto de recoleccion.</p>';
    }

    return `
        <div class="recollection-photo-grid">
            ${fotos.map((foto, index) => {
                const url = buildFileUrl(foto);
                return `
                    <a href="${escapeHtml(url)}" target="_blank" rel="noopener" class="recollection-photo-link">
                        <img src="${escapeHtml(url)}" alt="Foto de recoleccion ${index + 1}">
                    </a>
                `;
            }).join('')}
        </div>
    `;
}

function buildRecollectionDataHtml(recoleccionData) {
    if (!recoleccionData) {
        return `
            <div class="recollection-data-empty">
                No hay datos registrados por el mensajero para esta recoleccion.
            </div>
        `;
    }

    const tieneCierreMensajero = hasMessengerRecollectionClose(recoleccionData);
    const conformidad = tieneCierreMensajero
        ? (isTruthyValue(recoleccionData.conformidad) ? 'Si' : 'No')
        : 'No registrada';
    const cantidadReal = tieneCierreMensajero
        ? (recoleccionData.cantidad_real || 'No registrada')
        : 'No registrada';
    const fechaCompletada = tieneCierreMensajero && recoleccionData.fecha_completada
        ? new Date(recoleccionData.fecha_completada).toLocaleString()
        : 'No registrada';
    const observacionesMensajero = tieneCierreMensajero
        ? (recoleccionData.observaciones_recoleccion || 'Sin observaciones registradas por el mensajero.')
        : 'El mensajero aun no ha registrado observaciones de cierre.';

    return `
        <div class="recollection-data-grid">
            <div class="detalle-item">
                <div class="detalle-label">Estado</div>
                <div class="detalle-value">${escapeHtml(recoleccionData.estado || 'N/A')}</div>
            </div>
            <div class="detalle-item">
                <div class="detalle-label">Orden</div>
                <div class="detalle-value">${escapeHtml(recoleccionData.numero_orden || 'N/A')}</div>
            </div>
            <div class="detalle-item">
                <div class="detalle-label">Horario</div>
                <div class="detalle-value">${escapeHtml(recoleccionData.horario_preferido || 'N/A')}</div>
            </div>
            <div class="detalle-item">
                <div class="detalle-label">Cantidad estimada</div>
                <div class="detalle-value">${escapeHtml(recoleccionData.cantidad_estimada || 'N/A')}</div>
            </div>
            <div class="detalle-item">
                <div class="detalle-label">Cantidad recogida</div>
                <div class="detalle-value">${escapeHtml(cantidadReal)}</div>
            </div>
            <div class="detalle-item">
                <div class="detalle-label">Conformidad</div>
                <div class="detalle-value">${conformidad}</div>
            </div>
            <div class="detalle-item">
                <div class="detalle-label">Fecha asignacion</div>
                <div class="detalle-value">${escapeHtml(recoleccionData.fecha_asignacion ? new Date(recoleccionData.fecha_asignacion).toLocaleString() : 'N/A')}</div>
            </div>
            <div class="detalle-item">
                <div class="detalle-label">Fecha completada</div>
                <div class="detalle-value">${escapeHtml(fechaCompletada)}</div>
            </div>
        </div>
        <div class="recollection-observations">
            <div class="detalle-label">Observaciones del mensajero</div>
            <div class="detalle-value">${escapeHtml(observacionesMensajero)}</div>
        </div>
        <div class="recollection-photos">
            <div class="detalle-label">Foto subida por el mensajero</div>
            ${buildRecollectionPhotosHtml(recoleccionData)}
        </div>
    `;
}

function buildRequestedPickupDataHtml(paquete, recoleccionData = null) {
    const nombre = String(recoleccionData?.nombre_contacto || paquete?.remitente_nombre || '').trim();
    const direccion = String(recoleccionData?.direccion_recoleccion || paquete?.direccion_origen || '').trim();
    const telefono = String(recoleccionData?.telefono_contacto || paquete?.remitente_telefono || '').trim();

    return `
        <div class="detalle-grid">
            <div class="detalle-item">
                <div class="detalle-label">Nombre</div>
                <div class="detalle-value">${escapeHtml(nombre || 'Sin nombre registrado')}</div>
            </div>
            <div class="detalle-item">
                <div class="detalle-label">Direccion</div>
                <div class="detalle-value">${escapeHtml(direccion || 'Sin direccion registrada')}</div>
            </div>
            <div class="detalle-item">
                <div class="detalle-label">Telefono</div>
                <div class="detalle-value">${escapeHtml(telefono || 'Sin telefono registrado')}</div>
            </div>
        </div>
    `;
}

function getClientPickupObservations(paquetes, recoleccionData) {
    const observacionesPaquetes = (Array.isArray(paquetes) ? paquetes : [])
        .map(paquete => String(paquete.observaciones_recoleccion ?? '').trim())
        .filter(Boolean);

    const observacionesUnicas = [...new Set(observacionesPaquetes)];
    if (observacionesUnicas.length > 0) {
        return observacionesUnicas.join(' | ');
    }

    const observacionRecoleccion = String(recoleccionData?.observaciones_recoleccion ?? '').trim();
    if (observacionRecoleccion && !hasMessengerRecollectionClose(recoleccionData)) {
        return observacionRecoleccion;
    }

    return 'Sin observaciones de recoleccion.';
}

function buildPackageRows(paquetes) {
    return paquetes.map(paquete => `
        <tr>
            <td>
                <strong>${escapeHtml(paquete.numero_guia || 'Sin guia')}</strong>
                <br><small>${escapeHtml(paquete.estado || '')}</small>
            </td>
            <td>
                ${escapeHtml(paquete.destinatario_nombre || 'Sin destinatario')}
                <br><small>${escapeHtml(paquete.direccion_destino || 'Sin direccion')}</small>
                ${paquete.descripcion_contenido ? `<br><small><strong>Contenido:</strong> ${escapeHtml(paquete.descripcion_contenido)}</small>` : ''}
            </td>
            <td>${getPackageObservations(paquete)}</td>
            <td>${escapeHtml(paquete.dimensiones || 'Sin dimension')}</td>
            <td><div class="package-pills">${getPackageAdditions(paquete)}</div></td>
            <td><strong>${formatCurrency(paquete.costo_envio)}</strong></td>
            <td>
                <button type="button" class="btn btn-sm btn-info btn-ver-guia-paquete" data-package-id="${escapeHtml(paquete.id)}">
                    Ver guia
                </button>
            </td>
        </tr>
    `).join('');
}

function renderAccionesRecoleccion(rec) {
    const ids = escapeHtml(rec.ids || '');
    const direccion = escapeHtml(rec.direccion_origen || '');
    const cliente = escapeHtml(rec.cliente_nombre || '');
    const contacto = escapeHtml(rec.remitente_nombre || '');
    const telefono = escapeHtml(rec.remitente_telefono || '');
    const observaciones = escapeHtml(rec.observaciones_recoleccion || '');
    const esPendiente = rec.estado === 'pendiente';
    const esManual = rec.origen === 'manual';
    const sinDireccion = !String(rec.direccion_origen || '').trim();
    const recId = escapeHtml(rec.recoleccion_id || '');

    if (['entregado', 'completada', 'cancelado'].includes(rec.estado)) {
        return `<div class="actions">${esManual ? '<span>Manual</span>' : `<button class="btn btn-sm btn-info btn-ver-detalles" title="Ver Paquetes" data-ids="${ids}">Ver</button>`}</div>`;
    }
    return `<div class="actions">
        ${esManual ? '<span>Manual</span>' : `<button class="btn btn-sm btn-info btn-ver-detalles" title="Ver Paquetes" data-ids="${ids}">Ver</button>`}
        <button class="btn btn-sm ${esPendiente ? 'btn-warning' : 'btn-secondary'} btn-asignar-recoleccion" title="${sinDireccion ? 'Registra una dirección antes de asignar' : (esPendiente ? 'Asignar recolección' : 'Reasignar')}" data-ids="${ids}" data-recoleccion-id="${recId}" data-direccion="${direccion}" data-cliente="${cliente}" data-contacto="${contacto}" data-telefono="${telefono}" data-observaciones="${observaciones}" ${sinDireccion ? 'disabled' : ''}>${esPendiente ? 'Asignar' : 'Reasignar'}</button>
        <button class="btn btn-sm btn-danger btn-cancelar-recoleccion" title="Cancelar" data-ids="${ids}" data-recoleccion-id="${recId}">Cancelar</button>
    </div>`;
}
function setupEventListeners() {
    document.getElementById('busqueda').addEventListener('input', applyFilters);
    document.getElementById('busquedaDireccionOrigen').addEventListener('input', applyFilters);
    document.getElementById('filtroEstado').addEventListener('change', applyFilters);
    document.getElementById('filtroFecha').addEventListener('change', applyFilters);
    document.getElementById('filtroGrupo')?.addEventListener('change', applyFilters);

    const tablaBody = document.getElementById('tablaRecoleccionesBody');
    if (tablaBody) {
        tablaBody.addEventListener('click', manejarClickTabla);
        tablaBody.addEventListener('change', manejarCambioGrupo);
    }

    document.getElementById('btnNuevaManual')?.addEventListener('click', () => {
        document.getElementById('formRecoleccionManual')?.reset();
        document.getElementById('manualCantidad').value = '1';
        document.getElementById('modalRecoleccionManual').style.display = 'flex';
    });
    document.getElementById('btnCerrarManual')?.addEventListener('click', cerrarModalManual);
    document.getElementById('btnCancelarManual')?.addEventListener('click', cerrarModalManual);
    document.getElementById('formRecoleccionManual')?.addEventListener('submit', guardarRecoleccionManual);
    document.getElementById('btnCrearGrupo')?.addEventListener('click', crearGrupoRecoleccion);
    document.getElementById('btnGruposClientes')?.addEventListener('click', () => {
        renderClientesGrupos();
        document.getElementById('modalGruposClientes').style.display = 'flex';
    });
    document.getElementById('btnCerrarGruposClientes')?.addEventListener('click', () => {
        document.getElementById('modalGruposClientes').style.display = 'none';
    });
    document.getElementById('buscarClienteGrupo')?.addEventListener('input', renderClientesGrupos);

    const btnCerrarAsignar = document.getElementById('btnCerrarAsignar');
    if (btnCerrarAsignar) {
        btnCerrarAsignar.addEventListener('click', function() {
            document.getElementById('modalAsignarRapido').style.display = 'none';
        });
    }

    const formAsignar = document.getElementById('formAsignarRapido');
    if (formAsignar) {
        formAsignar.addEventListener('submit', handleAsignarSubmit);
    }

    const inputBuscarMensajero = document.getElementById('buscarMensajeroInput');
    if (inputBuscarMensajero) {
        inputBuscarMensajero.addEventListener('input', filtrarListaMensajeros);
    }

    const listaMensajeros = document.getElementById('listaMensajeros');
    if (listaMensajeros) {
        listaMensajeros.addEventListener('click', manejarClickMensajeros);
    }

    const detallesBody = document.getElementById('detallesRecoleccionBody');
    if (detallesBody) {
        detallesBody.addEventListener('click', manejarClickDetallesModal);
    }

    const btnCerrarRotulo = document.getElementById('closeRotuloModal');
    if (btnCerrarRotulo) {
        btnCerrarRotulo.addEventListener('click', cerrarRotulo);
    }

    const btnDownloadRotulo = document.getElementById('btnDownloadRotulo');
    if (btnDownloadRotulo) {
        btnDownloadRotulo.addEventListener('click', descargarRotuloActual);
    }

    const rotuloModal = document.getElementById('rotuloModal');
    if (rotuloModal) {
        rotuloModal.addEventListener('click', function(event) {
            if (event.target === rotuloModal) cerrarRotulo();
        });
    }

    const btnReportes = document.getElementById('btnReportes');
    if (btnReportes) {
        btnReportes.addEventListener('click', () => alert('Funcionalidad de reportes en desarrollo'));
    }
}

function manejarClickTabla(event) {
    const btnAsignar = event.target.closest('.btn-asignar-recoleccion');
    if (btnAsignar) {
        asignarRecoleccion(
            btnAsignar.dataset.ids || '',
            btnAsignar.dataset.direccion || '',
            btnAsignar.dataset.cliente || '',
            btnAsignar.dataset.observaciones || '',
            btnAsignar.dataset.contacto || '',
            btnAsignar.dataset.telefono || '',
            btnAsignar.dataset.recoleccionId || ''
        );
        return;
    }
    const btnDetalles = event.target.closest('.btn-ver-detalles');
    if (btnDetalles) {
        verDetallesPaquetes(btnDetalles.dataset.ids || '');
        return;
    }

    const btnCancelar = event.target.closest('.btn-cancelar-recoleccion');
    if (btnCancelar) {
        cancelarRecoleccion(btnCancelar.dataset.ids || '', btnCancelar.dataset.recoleccionId || '');
    }
}

async function manejarCambioGrupo(event) {
    const select = event.target.closest('.grupo-recoleccion-select');
    if (!select) return;
    select.disabled = true;
    const formData = new FormData();
    formData.append('action', 'asignar_grupo');
    formData.append('ids_paquetes', select.dataset.ids || '');
    formData.append('recoleccion_id', select.dataset.recoleccionId || '');
    formData.append('cliente_id', select.dataset.clienteId || '');
    formData.append('grupo_id', select.value);
    try {
        const response = await fetch('../../controller/asignarRecoleccionesController.php', { method: 'POST', body: formData });
        const data = await response.json();
        if (!data.success) throw new Error(data.message || 'No se pudo guardar el grupo.');
        loadInitialData();
    } catch (error) {
        alert(error.message);
        loadInitialData();
    } finally {
        select.disabled = false;
    }
}

function manejarClickMensajeros(event) {
    const item = event.target.closest('.mensajero-item[data-id]');
    if (!item) return;

    seleccionarMensajero(
        item.dataset.id,
        item.dataset.nombre || ''
    );
}

function manejarClickDetallesModal(event) {
    const btnGuia = event.target.closest('.btn-ver-guia-paquete');
    if (!btnGuia) return;

    const paquete = paquetesDetalleActual.find(item => String(item.id) === String(btnGuia.dataset.packageId));
    if (!paquete) {
        alert('No se encontro la informacion de este paquete.');
        return;
    }

    verGuiaPaquete(paquete);
}

async function loadInitialData() {
    try {
        const response = await fetch('../../controller/asignarRecoleccionesController.php?action=listar');
        const data = await response.json();

        if (data.success) {
            recolecciones = data.data;
            renderRecolecciones();
            updateStats(data.stats);
        } else {
            console.error('Error cargando datos:', data.message);
        }
    } catch (error) {
        console.error('Error de red:', error);
    }
}

async function cargarMensajerosEnModal() {
    try {
        const response = await fetch('../../controller/asignarRecoleccionesController.php?action=get_data_init');
        const data = await response.json();

        if (data.success) {
            todosLosMensajeros = data.mensajeros;
            todosLosClientes = Array.isArray(data.clientes) ? data.clientes : [];
            gruposRecoleccion = Array.isArray(data.grupos) ? data.grupos : [];
            actualizarSelectoresGrupo();
        }
    } catch (error) {
        console.error('Error cargando mensajeros:', error);
    }
}

function renderRecolecciones() {
    const tbody = document.getElementById('tablaRecoleccionesBody');

    if (!recolecciones || recolecciones.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="10" style="text-align: center; padding: 20px;">No hay recolecciones pendientes.</td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = buildRows(recolecciones);
}

function updateStats(stats) {
    if (stats) {
        document.getElementById('totalRecolecciones').textContent = stats.total || 0;
        document.getElementById('pendientes').textContent = stats.pendientes || 0;
        document.getElementById('completadas').textContent = stats.completadas || 0;
    }
}

function actualizarSelectoresGrupo() {
    const opciones = gruposRecoleccion.map((grupo) => `<option value="${escapeHtml(grupo.id)}">${escapeHtml(grupo.nombre)}</option>`).join('');
    ['filtroGrupo', 'manualGrupo'].forEach((id) => {
        const select = document.getElementById(id);
        if (!select) return;
        const seleccionado = select.value;
        const primera = id === 'filtroGrupo' ? 'Todos los grupos' : 'Sin grupo';
        select.innerHTML = `<option value="">${primera}</option>${opciones}`;
        if (Array.from(select.options).some((option) => option.value === seleccionado)) select.value = seleccionado;
    });
    if (document.getElementById('tablaRecoleccionesBody')) applyFilters();
    renderClientesGrupos();
    renderGruposAdmin();
}

function renderClientesGrupos() {
    const tbody = document.getElementById('clientesGruposBody');
    if (!tbody) return;
    const texto = String(document.getElementById('buscarClienteGrupo')?.value || '').trim().toLocaleLowerCase();
    const clientes = todosLosClientes.filter((cliente) => String(cliente.nombre || '').toLocaleLowerCase().includes(texto));
    if (!clientes.length) {
        tbody.innerHTML = '<tr><td colspan="2">No se encontraron clientes.</td></tr>';
        return;
    }
    tbody.innerHTML = clientes.map((cliente) => {
        const opciones = gruposRecoleccion.map((grupo) => `<option value="${escapeHtml(grupo.id)}" ${String(cliente.grupo_recoleccion_id || '') === String(grupo.id) ? 'selected' : ''}>${escapeHtml(grupo.nombre)}</option>`).join('');
        return `<tr><td>${escapeHtml(cliente.nombre)}</td><td><select class="form-control grupo-cliente-select" data-cliente-id="${escapeHtml(cliente.id)}"><option value="">Sin grupo predeterminado</option>${opciones}</select></td></tr>`;
    }).join('');
    tbody.onchange = guardarGrupoCliente;
}

async function guardarGrupoCliente(event) {
    const select = event.target.closest('.grupo-cliente-select');
    if (!select) return;
    select.disabled = true;
    const formData = new FormData();
    formData.append('action', 'asignar_grupo');
    formData.append('cliente_id', select.dataset.clienteId || '');
    formData.append('grupo_id', select.value);
    try {
        const response = await fetch('../../controller/asignarRecoleccionesController.php', { method: 'POST', body: formData });
        const data = await response.json();
        if (!data.success) throw new Error(data.message || 'No se pudo guardar el grupo del cliente.');
        const cliente = todosLosClientes.find((item) => String(item.id) === String(select.dataset.clienteId));
        if (cliente) {
            cliente.grupo_recoleccion_id = select.value || null;
            cliente.grupo_nombre = gruposRecoleccion.find((grupo) => String(grupo.id) === select.value)?.nombre || null;
        }
        renderClientesGrupos();
        await loadInitialData();
    } catch (error) {
        alert(error.message);
    } finally {
        select.disabled = false;
    }
}

function renderGruposAdmin() {
    const tbody = document.getElementById('gruposAdminBody');
    if (!tbody) return;
    if (!gruposRecoleccion.length) {
        tbody.innerHTML = '<tr><td colspan="2">No hay grupos creados.</td></tr>';
        return;
    }
    tbody.innerHTML = gruposRecoleccion.map((grupo) => `<tr><td>${escapeHtml(grupo.nombre)}</td><td><button type="button" class="btn btn-sm btn-danger btn-eliminar-grupo" data-grupo-id="${escapeHtml(grupo.id)}">Eliminar grupo</button></td></tr>`).join('');
    tbody.onclick = eliminarGrupoDesdeLista;
}

async function eliminarGrupoDesdeLista(event) {
    const button = event.target.closest('.btn-eliminar-grupo');
    if (!button) return;
    const grupo = gruposRecoleccion.find((item) => String(item.id) === String(button.dataset.grupoId));
    if (!grupo || !confirm(`¿Eliminar el grupo "${grupo.nombre}"? Los clientes y recolecciones quedarán sin grupo.`)) return;
    button.disabled = true;
    const formData = new FormData();
    formData.append('action', 'eliminar_grupo');
    formData.append('grupo_id', grupo.id);
    try {
        const response = await fetch('../../controller/asignarRecoleccionesController.php', { method: 'POST', body: formData });
        const data = await response.json();
        if (!data.success) throw new Error(data.message || 'No se pudo eliminar el grupo.');
        gruposRecoleccion = data.grupos || [];
        todosLosClientes.forEach((cliente) => {
            if (String(cliente.grupo_recoleccion_id || '') === String(grupo.id)) {
                cliente.grupo_recoleccion_id = null;
                cliente.grupo_nombre = null;
            }
        });
        actualizarSelectoresGrupo();
        await loadInitialData();
    } catch (error) {
        alert(error.message);
        button.disabled = false;
    }
}

async function crearGrupoRecoleccion() {
    const nombre = window.prompt('Nombre del grupo (por ejemplo: Norte o Sur):');
    if (!nombre || !nombre.trim()) return;
    const formData = new FormData();
    formData.append('action', 'crear_grupo');
    formData.append('nombre', nombre.trim());
    try {
        const response = await fetch('../../controller/asignarRecoleccionesController.php', { method: 'POST', body: formData });
        const data = await response.json();
        if (!data.success) throw new Error(data.message || 'No se pudo crear el grupo.');
        gruposRecoleccion = data.grupos || [];
        actualizarSelectoresGrupo();
        document.getElementById('manualGrupo').value = String(data.id);
    } catch (error) {
        alert(error.message);
    }
}

function renderSelectorGrupo(rec) {
    const seleccionado = rec.grupo_recoleccion_id ? String(rec.grupo_recoleccion_id) : '';
    const opciones = gruposRecoleccion.map((grupo) => `<option value="${escapeHtml(grupo.id)}" ${seleccionado === String(grupo.id) ? 'selected' : ''}>${escapeHtml(grupo.nombre)}</option>`).join('');
    return `<select class="form-control grupo-recoleccion-select" aria-label="Grupo de recolección" data-ids="${escapeHtml(rec.ids || '')}" data-recoleccion-id="${escapeHtml(rec.recoleccion_id || '')}" data-cliente-id="${escapeHtml(rec.cliente_id || '')}"><option value="">Sin grupo</option>${opciones}</select>`;
}

function cerrarModalManual() {
    document.getElementById('modalRecoleccionManual').style.display = 'none';
}

async function guardarRecoleccionManual(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    formData.append('action', 'crear_manual');
    try {
        const response = await fetch('../../controller/asignarRecoleccionesController.php', { method: 'POST', body: formData });
        const data = await response.json();
        if (!data.success) throw new Error(data.message || 'No se pudo guardar la recolección.');
        cerrarModalManual();
        form.reset();
        document.getElementById('manualCantidad').value = '1';
        await loadInitialData();
    } catch (error) {
        alert(error.message);
    }
}

function applyFilters() {
    const busqueda = document.getElementById('busqueda').value.toLowerCase();
    const busquedaDireccionOrigen = document.getElementById('busquedaDireccionOrigen').value.trim().toLocaleLowerCase();
    const estado = document.getElementById('filtroEstado').value;
    const fecha = document.getElementById('filtroFecha').value;
    const grupo = document.getElementById('filtroGrupo')?.value || '';

    const filtered = recolecciones.filter(rec => {
        const direccionOrigen = String(rec.direccion_origen || '').toLocaleLowerCase();
        const coincideBusqueda = !busqueda ||
            rec.cliente_nombre.toLowerCase().includes(busqueda) ||
            direccionOrigen.includes(busqueda) ||
            (rec.remitente_nombre || '').toLowerCase().includes(busqueda) ||
            (rec.remitente_telefono || '').toLowerCase().includes(busqueda) ||
            (rec.mensajero_nombre || '').toLowerCase().includes(busqueda);
        const coincideDireccionOrigen = !busquedaDireccionOrigen || direccionOrigen.includes(busquedaDireccionOrigen);

        const coincideEstado = !estado || getEstadoFiltro(rec.estado) === estado;
        const fechaGestion = rec.fecha_gestion_recoleccion || rec.fecha_programada_recoleccion || rec.fecha_creacion;
        const coincideFecha = !fecha || String(fechaGestion || '').slice(0, 10) === fecha;
        const coincideGrupo = !grupo || String(rec.grupo_recoleccion_id || '') === grupo;

        return coincideBusqueda && coincideDireccionOrigen && coincideEstado && coincideFecha && coincideGrupo;
    });

    const tbody = document.getElementById('tablaRecoleccionesBody');
    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align: center; padding: 20px;">No se encontraron resultados.</td></tr>`;
    } else {
        tbody.innerHTML = buildRows(filtered);
    }
}

function getEstadoFiltro(estado) {
    if (estado === 'pendiente') {
        return 'pendiente';
    }
    if (['asignado', 'asignada', 'en_transito', 'en_ruta', 'en_curso'].includes(estado)) {
        return 'en_transito';
    }
    if (['entregado', 'completada', 'cancelado'].includes(estado)) {
        return 'finalizado';
    }
    return estado || '';
}

function formatEstadoLabel(estado) {
    if (estado === 'entregado' || estado === 'completada') {
        return 'Finalizada';
    }
    return capitalize((estado || '').replace('_', ' '));
}

function capitalize(s) {
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

function formatFechaGestion(rec) {
    const value = rec.fecha_gestion_recoleccion || rec.fecha_programada_recoleccion || rec.fecha_creacion;
    if (!value) return '';

    const raw = String(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        const [year, month, day] = raw.split('-');
        return `${day}/${month}/${year}`;
    }

    const date = new Date(raw);
    return Number.isNaN(date.getTime()) ? raw : date.toLocaleString();
}

function formatFechaCreacion(rec) {
    const value = rec.fecha_creacion;
    if (!value) return '';

    const date = new Date(String(value));
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function buildRows(items) {
    return items.map(rec => `
        <tr class="prioridad-${rec.color_prioridad || 'verde'}">
            <td>
                ${escapeHtml(rec.direccion_origen || 'Sin dirección de origen; revisa la dirección principal de la tienda')}
                <br><small>${escapeHtml(rec.remitente_nombre || 'Sin contacto')} | ${escapeHtml(rec.remitente_telefono || 'Sin telefono')}</small>
                ${rec.descripcion_paquetes ? `<br><small>${escapeHtml(rec.descripcion_paquetes)}</small>` : ''}
            </td>
            <td>${escapeHtml(rec.cliente_nombre || '')}</td>
            <td>${renderSelectorGrupo(rec)}</td>
            <td>${escapeHtml(rec.mensajero_nombre || '')}</td>
            <td>
                <span class="badge estado-${escapeHtml(rec.estado || '')}">
                    ${escapeHtml(formatEstadoLabel(rec.estado))}
                </span>
            </td>
            <td>
                <span class="badge badge-info" style="font-size: 1em; background-color: #17a2b8;">
                    ${escapeHtml(rec.cantidad || 0)} Paquetes
                </span>
            </td>
            <td><small>${escapeHtml(rec.origen === 'manual' ? `Manual · ${rec.guias || ''}` : (rec.guias ? rec.guias.substring(0, 50) + (rec.guias.length > 50 ? '...' : '') : ''))}</small></td>
            <td>${escapeHtml(formatFechaCreacion(rec))}</td>
            <td>
                ${escapeHtml(formatFechaGestion(rec))}
                ${rec.fecha_programada_recoleccion ? '<br><small>Programada</small>' : ''}
            </td>
            <td>${renderAccionesRecoleccion(rec)}</td>
        </tr>
    `).join('');
}

window.verDetallesPaquetes = async function(ids) {
    const modal = document.getElementById('modalDetalles');
    const container = document.getElementById('detallesRecoleccionBody');

    if (modal && container) {
        modal.style.display = 'flex';
        container.innerHTML = '<p style="text-align:center; padding: 2rem;">Cargando detalles de la base de datos...</p>';

        try {
            const responsePaquetes = await fetch(`../../controller/asignarRecoleccionesController.php?action=detalles&ids=${ids}`);
            const resultPaquetes = await responsePaquetes.json();

            let recoleccionData = null;
            if (resultPaquetes.success && resultPaquetes.data.length > 0) {
                const primerPaqueteId = resultPaquetes.data[0].id;
                const responseRecoleccion = await fetch(`../../controller/asignarRecoleccionesController.php?action=detalles_recoleccion&paquete_id=${primerPaqueteId}`);
                const resultRecoleccion = await responseRecoleccion.json();
                if (resultRecoleccion.success) {
                    recoleccionData = resultRecoleccion.data;
                }
            }

            if (resultPaquetes.success && resultPaquetes.data.length > 0) {
                paquetesDetalleActual = resultPaquetes.data;
                const primerPaquete = resultPaquetes.data[0];
                const clienteNombre = primerPaquete.nombre_emprendimiento || (primerPaquete.cli_nombres + ' ' + primerPaquete.cli_apellidos);

                const datosRecoleccionHtml = buildRecollectionDataHtml(recoleccionData);
                const datosSolicitadosHtml = buildRequestedPickupDataHtml(primerPaquete, recoleccionData);
                const observacionesSolicitadas = getClientPickupObservations(paquetesDetalleActual, recoleccionData);
                let recoleccionInfoHtml = '<p>No se encontraron detalles de la recoleccion en la tabla `recolecciones`.</p>';
                if (recoleccionData) {
                    recoleccionInfoHtml = `
                        <div class="detalle-grid">
                            <div class="detalle-item"><div class="detalle-label">Orden N°</div><div class="detalle-value">${recoleccionData.numero_orden || 'N/A'}</div></div>
                            <div class="detalle-item"><div class="detalle-label">Horario</div><div class="detalle-value">${recoleccionData.horario_preferido || 'N/A'}</div></div>
                            <div class="detalle-item"><div class="detalle-label">Paquetes Recogidos</div><div class="detalle-value">${recoleccionData.cantidad_real || 'No registrado'}</div></div>
                            <div class="detalle-item"><div class="detalle-label">Fecha Completada</div><div class="detalle-value">${recoleccionData.fecha_completada ? new Date(recoleccionData.fecha_completada).toLocaleString() : 'N/A'}</div></div>
                        </div>
                        <h4 style="margin-top:1rem; margin-bottom:0.5rem;">Observaciones registradas en la recoleccion</h4>
                        <p style="background:#f8f9fa; padding:10px; border-radius:5px; min-height: 40px;">${recoleccionData.observaciones_recoleccion || 'No hay observaciones.'}</p>
                    `;
                }

                let fotosHtml = '<p>No hay fotos adjuntas.</p>';
                if (recoleccionData && recoleccionData.foto_recoleccion) {
                    let fotos = [];
                    try {
                        fotos = JSON.parse(recoleccionData.foto_recoleccion);
                    } catch (e) {
                        if (typeof recoleccionData.foto_recoleccion === 'string' && recoleccionData.foto_recoleccion.trim() !== '') {
                            fotos = [recoleccionData.foto_recoleccion];
                        }
                    }

                    if (Array.isArray(fotos) && fotos.length > 0 && fotos[0]) {
                        fotosHtml = '<div class="fotos-grid" style="display:flex; gap:10px; flex-wrap:wrap;">';
                        fotos.forEach(fotoUrl => {
                            if (fotoUrl) {
                                const fullUrl = `../../${fotoUrl}`;
                                fotosHtml += `<a href="${fullUrl}" target="_blank"><img src="${fullUrl}" alt="Foto de recoleccion" style="width:100px; height:100px; object-fit:cover; border-radius:5px;"></a>`;
                            }
                        });
                        fotosHtml += '</div>';
                    }
                }

                const html = `
                    <div class="detalle-section">
                        <h3 style="margin-bottom: 15px;">Informacion General</h3>
                        <div class="detalle-grid">
                            <div class="detalle-item"><div class="detalle-label">Cliente solicitante</div><div class="detalle-value">${escapeHtml(clienteNombre)}</div></div>
                            <div class="detalle-item"><div class="detalle-label">Telefono cliente</div><div class="detalle-value">${escapeHtml(primerPaquete.cli_telefono || 'N/A')}</div></div>
                        </div>
                        <div style="margin-top: 12px;">
                            <div class="detalle-label">Observaciones de recoleccion solicitadas</div>
                            <div class="detalle-value" style="background:#f8f9fa; padding:10px; border-radius:5px; min-height: 40px;">${escapeHtml(observacionesSolicitadas)}</div>
                        </div>
                    </div>
                    <div class="detalle-section">
                        <h3 style="margin-top: 20px;">Datos de recoleccion</h3>
                        ${datosSolicitadosHtml}
                    </div>
                    <div class="detalle-section">
                        <h3 style="margin-top: 20px;">Registro del mensajero</h3>
                        ${datosRecoleccionHtml}
                    </div>
                    <div class="detalle-section">
                        <h3 style="margin-top: 20px;">Paquetes Incluidos (${resultPaquetes.data.length})</h3>
                        <div class="packages-detail-table-wrap">
                            <table class="packages-detail-table">
                                <thead>
                                    <tr>
                                        <th>Guia</th>
                                        <th>Destinatario</th>
                                        <th>Observaciones</th>
                                        <th>Dimension</th>
                                        <th>Adicionales</th>
                                        <th>Costo</th>
                                        <th>Accion</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${buildPackageRows(paquetesDetalleActual)}
                                </tbody>
                            </table>
                        </div>
                    </div>
                `;
                container.innerHTML = html;
            } else {
                paquetesDetalleActual = [];
                container.innerHTML = '<p class="text-danger text-center">No se encontraron detalles de los paquetes.</p>';
            }
        } catch (error) {
            console.error(error);
            container.innerHTML = '<p class="text-danger text-center">Error al cargar detalles.</p>';
        }
    }
};

async function verGuiaPaquete(paquete) {
    const modal = document.getElementById('rotuloModal');
    const preview = document.getElementById('rotuloPreview');

    if (!modal || !preview) {
        alert('No se encontro el modal de la guia.');
        return;
    }

    currentRotuloData = {
        guia: paquete.numero_guia,
        remitente_nombre: paquete.remitente_nombre || 'EcoBikeMess',
        tienda_nombre: paquete.nombre_emprendimiento || paquete.remitente_nombre || 'Tienda',
        destinatario_nombre: paquete.destinatario_nombre,
        destinatario_direccion: paquete.direccion_destino,
        destinatario_telefono: paquete.destinatario_telefono || '',
        destinatario_observaciones: paquete.instrucciones_entrega || paquete.observaciones_entrega || 'Sin observaciones',
        cambios: normalizeYesNo(paquete.recoger_cambios),
        recaudo: paquete.recaudo_esperado || 0
    };

    if (!window.RotuloEcoBike) {
        alert('El generador de guias no esta disponible.');
        return;
    }

    try {
        preview.innerHTML = '<p style="text-align:center; padding: 2rem;">Cargando guia...</p>';
        modal.style.display = 'flex';
        await window.RotuloEcoBike.mountPreview(preview, currentRotuloData);
    } catch (error) {
        console.error('Error mostrando guia:', error);
        alert('No se pudo cargar la guia.');
    }
}

function cerrarRotulo() {
    const modal = document.getElementById('rotuloModal');
    if (modal) modal.style.display = 'none';
}

async function descargarRotuloActual() {
    if (!currentRotuloData || !window.RotuloEcoBike) {
        alert('Primero abre una guia.');
        return;
    }

    try {
        await window.RotuloEcoBike.downloadPdf(currentRotuloData, { filePrefix: 'Guia' });
    } catch (error) {
        console.error('Error descargando guia:', error);
        alert('No se pudo generar el PDF de la guia.');
    }
}

window.asignarRecoleccion = function(ids, direccion, cliente, observaciones = '', contacto = '', telefono = '', recoleccionId = '') {
    const modal = document.getElementById('modalAsignarRapido');
    if (modal) {
        const infoContainer = document.getElementById('infoRecoleccionAsignar');
        if (infoContainer) {
            if (direccion && cliente) {
                infoContainer.innerHTML = `
                    <p style="margin:0; font-size: 0.9em; color: #6c757d;">Asignando recoleccion para:</p>
                    <p style="margin:2px 0 0; font-weight: 600;"><strong>Cliente solicitante:</strong> ${escapeHtml(cliente)}</p>
                    <p style="margin:6px 0 0; font-weight: 600;"><strong>Nombre recoleccion:</strong> ${escapeHtml(contacto || 'Sin nombre registrado')}</p>
                    <p style="margin:2px 0 0; font-weight: 600;"><strong>Direccion recoleccion:</strong> ${escapeHtml(direccion)}</p>
                    <p style="margin:2px 0 0; font-weight: 600;"><strong>Telefono recoleccion:</strong> ${escapeHtml(telefono || 'Sin telefono registrado')}</p>
                    <p style="margin:6px 0 0; font-weight: 600;"><strong>Observaciones:</strong> ${escapeHtml(observaciones || 'Sin observaciones de recoleccion.')}</p>`;
            } else {
                infoContainer.innerHTML = '<p>Informacion de recoleccion no disponible.</p>';
            }
        }

        document.getElementById('idsPaquetesHidden').value = ids;
        document.getElementById('recoleccionManualIdHidden').value = recoleccionId;
        document.getElementById('mensajeroIdHidden').value = '';
        document.getElementById('buscarMensajeroInput').value = '';

        if (todosLosMensajeros.length === 0) {
            cargarMensajerosEnModal().then(() => {
                renderizarListaMensajeros(todosLosMensajeros);
            });
        } else {
            renderizarListaMensajeros(todosLosMensajeros);
        }

        document.querySelectorAll('.mensajero-item').forEach(el => el.classList.remove('selected'));
        modal.style.display = 'flex';
    }
};

function renderizarListaMensajeros(lista) {
    const contenedor = document.getElementById('listaMensajeros');
    if (!contenedor) return;

    if (lista.length === 0) {
        contenedor.innerHTML = '<div class="mensajero-item text-muted" style="padding:10px; text-align:center;">No se encontraron mensajeros</div>';
        return;
    }

    let html = '';
    lista.forEach(m => {
        const tareas = m.tareas_activas || 0;
        const estadoColor = (m.estado === 'activo' || m.estado === 'en_ruta') ? 'green' : 'gray';
        html += `
            <div class="mensajero-item" data-id="${m.id}" data-nombre="${escapeHtml(m.nombre)}">
                <div style="font-weight:bold;">${m.nombre}</div>
                <div style="font-size:0.85em; color:#666;">
                    <span style="color:${estadoColor}">● ${m.estado}</span> | Tareas activas: ${tareas}
                </div>
            </div>
        `;
    });
    contenedor.innerHTML = html;
}

function filtrarListaMensajeros(e) {
    const texto = e.target.value.toLowerCase();
    const filtrados = todosLosMensajeros.filter(m =>
        m.nombre.toLowerCase().includes(texto)
    );
    renderizarListaMensajeros(filtrados);
}

window.seleccionarMensajero = function(id, nombre) {
    document.getElementById('mensajeroIdHidden').value = id;
    document.getElementById('buscarMensajeroInput').value = nombre;

    document.querySelectorAll('.mensajero-item').forEach(el => el.classList.remove('selected'));
    const item = document.querySelector(`.mensajero-item[data-id="${id}"]`);
    if (item) {
        item.classList.add('selected');
    }
};

async function handleAsignarSubmit(e) {
    e.preventDefault();

    const formData = new FormData(e.target);
    const recoleccionId = String(formData.get('recoleccion_id') || '').trim();
    formData.append('action', recoleccionId ? 'asignar_manual' : 'asignar');

    if (!formData.get('mensajero_id')) {
        alert('Por favor seleccione un mensajero de la lista.');
        return;
    }

    try {
        const response = await fetch('../../controller/asignarRecoleccionesController.php', {
            method: 'POST',
            body: formData
        });
        const data = await response.json();

        if (data.success) {
            alert('Mensajero asignado correctamente');
            document.getElementById('modalAsignarRapido').style.display = 'none';
            loadInitialData();
        } else {
            alert('Error: ' + data.message);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Ocurrio un error al procesar la solicitud');
    }
}

window.cancelarRecoleccion = async function(ids, recoleccionId = '') {
    const mensaje = recoleccionId
        ? '¿Quieres cancelar esta recolección manual?'
        : '¿Quieres ocultar esta recolección de la vista? No se eliminará de la base de datos ni cambiará su estado real.';
    if (!confirm(mensaje)) {
        return;
    }

    const formData = new FormData();
    formData.append('action', recoleccionId ? 'cancelar_manual' : 'cancelar');
    formData.append('ids_paquetes', ids);
    formData.append('recoleccion_id', recoleccionId);

    try {
        const response = await fetch('../../controller/asignarRecoleccionesController.php', {
            method: 'POST',
            body: formData
        });
        const data = await response.json();

        if (data.success) {
            loadInitialData();
        } else {
            alert('Error: ' + data.message);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Ocurrio un error al procesar la solicitud');
    }
};
