// Variable global para almacenar todos los mensajeros
let todosLosMensajeros = [];
let todosLosClientes = [];
let currentData = []; // Almacenar datos actuales de la tabla para exportación
let selectedPackageIds = new Set();
let selectedPackagesMeta = new Map();
const APP_BASE_PATH = String(window.APP_BASE_PATH || '').replace(/\/+$/, '');
const PAQUETES_ADMIN_CONTROLLER = `${APP_BASE_PATH}/controller/paquetesAdminController.php`;
const opcionesParentescoNuevaEntrega = [
    { id: 'Destinatario', nombre: 'Destinatario' },
    { id: 'Familiar', nombre: 'Familiar' },
    { id: 'Empleado', nombre: 'Empleado' },
    { id: 'Portero/Vigilante', nombre: 'Portero/Vigilante' },
    { id: 'Vecino', nombre: 'Vecino' },
    { id: 'Otro', nombre: 'Otro' }
];

function normalizarTextoDetallePaquete(texto) {
    return String(texto || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

function escaparAtributoHtmlDetallePaquete(valor) {
    return String(valor ?? '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function formatearMilesDetallePaquete(valor) {
    const numero = Number(valor || 0);
    if (!Number.isFinite(numero)) {
        return '0';
    }
    return new Intl.NumberFormat('es-CO', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    }).format(Math.round(numero));
}

function parsearMilesDetallePaquete(valor) {
    const texto = String(valor ?? '').trim();
    if (texto === '') {
        return 0;
    }

    const normalizado = texto
        .replace(/\s/g, '')
        .replace(/\$/g, '')
        .replace(/\./g, '')
        .replace(',', '.');
    const numero = Number(normalizado);
    return Number.isFinite(numero) ? numero : 0;
}

function configurarCampoMilesDetallePaquete(input) {
    if (!input) return;

    input.value = formatearMilesDetallePaquete(parsearMilesDetallePaquete(input.value));
    input.addEventListener('focus', () => {
        input.value = String(Math.round(parsearMilesDetallePaquete(input.value)) || '');
        input.select();
    });
    input.addEventListener('blur', () => {
        input.value = formatearMilesDetallePaquete(parsearMilesDetallePaquete(input.value));
    });
}

function configurarEnterAvanzaDetallePaquete(form) {
    if (!form || form.dataset.enterNavConfigured === '1') return;

    form.dataset.enterNavConfigured = '1';
    const fieldSelector = 'input:not([type="hidden"]):not([type="file"]):not([type="button"]):not([type="submit"]), select, textarea';
    const getFields = () => Array.from(form.querySelectorAll(fieldSelector))
        .filter(field => !field.disabled && !field.readOnly && field.offsetParent !== null);

    form.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) {
            return;
        }

        const target = event.target;
        if (!(target instanceof HTMLElement) || !target.matches(fieldSelector)) {
            return;
        }

        event.preventDefault();
        const fields = getFields();
        const currentIndex = fields.indexOf(target);
        if (currentIndex === -1) return;

        const nextIndex = currentIndex + (event.shiftKey ? -1 : 1);
        const nextField = fields[nextIndex];
        if (!nextField) return;

        nextField.focus();
        if (typeof nextField.select === 'function' && nextField.tagName !== 'SELECT' && nextField.tagName !== 'TEXTAREA') {
            nextField.select();
        }
    });
}

function nombreMensajeroPorIdDetallePaquete(id) {
    const mensajero = todosLosMensajeros.find(item => String(item.id) === String(id));
    return mensajero ? mensajero.nombre : '';
}

function renderMensajeroSearchSelect({ inputId, hiddenId, optionsId, fieldName, selectedId }) {
    const selectedName = nombreMensajeroPorIdDetallePaquete(selectedId);
    return `
        <div class="search-select">
            <input
                type="text"
                id="${inputId}"
                class="form-control"
                placeholder="Buscar mensajero..."
                autocomplete="off"
                value="${escaparAtributoHtmlDetallePaquete(selectedName)}"
            >
            <input type="hidden" id="${hiddenId}" name="${fieldName}" value="${selectedId ? escaparAtributoHtmlDetallePaquete(selectedId) : ''}">
            <div id="${optionsId}" class="search-select-options"></div>
        </div>
    `;
}

function configurarBuscadorMensajeroDetalle({ input, hidden, optionsContainer, emptyLabel }) {
    if (!input || !hidden || !optionsContainer) {
        return;
    }

    const wrapper = input.closest('.search-select');

    const seleccionarOpcion = (value, label) => {
        hidden.value = value;
        input.value = label || '';
        wrapper?.classList.remove('open');
    };

    const renderOptions = () => {
        const texto = normalizarTextoDetallePaquete(input.value);
        const filtrados = todosLosMensajeros
            .filter(item => normalizarTextoDetallePaquete(item.nombre).includes(texto))
            .slice(0, 20);

        const opciones = [
            `<div class="search-select-option" data-value="" data-label="">${emptyLabel}</div>`,
            ...filtrados.map(item => `
                <div class="search-select-option" data-value="${escaparAtributoHtmlDetallePaquete(item.id)}" data-label="${escaparAtributoHtmlDetallePaquete(item.nombre)}">
                    ${escaparAtributoHtmlDetallePaquete(item.nombre)}
                </div>
            `)
        ];

        optionsContainer.innerHTML = opciones.join('');
        wrapper?.classList.add('open');
    };

    input.addEventListener('focus', renderOptions);
    input.addEventListener('input', () => {
        hidden.value = '';
        renderOptions();
    });
    input.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') {
            return;
        }
        e.preventDefault();
        const exacta = todosLosMensajeros.find(item => normalizarTextoDetallePaquete(item.nombre) === normalizarTextoDetallePaquete(input.value));
        if (exacta) {
            seleccionarOpcion(String(exacta.id), exacta.nombre);
        }
    });
    input.addEventListener('blur', () => {
        window.setTimeout(() => {
            const exacta = todosLosMensajeros.find(item => normalizarTextoDetallePaquete(item.nombre) === normalizarTextoDetallePaquete(input.value));
            if (input.value.trim() === '') {
                seleccionarOpcion('', emptyLabel);
            } else if (exacta) {
                seleccionarOpcion(String(exacta.id), exacta.nombre);
            } else if (!hidden.value) {
                input.value = '';
            }
            wrapper?.classList.remove('open');
        }, 150);
    });

    optionsContainer.addEventListener('mousedown', (e) => {
        const option = e.target.closest('.search-select-option');
        if (!option) return;
        seleccionarOpcion(option.dataset.value || '', option.dataset.label || '');
    });
}

function configurarBuscadoresMensajeroDetalle() {
    configurarBuscadorMensajeroDetalle({
        input: document.getElementById('detalleMensajeroRecoleccionInput'),
        hidden: document.getElementById('detalleMensajeroRecoleccionId'),
        optionsContainer: document.getElementById('detalleMensajeroRecoleccionOpciones'),
        emptyLabel: 'Sin asignar'
    });

    configurarBuscadorMensajeroDetalle({
        input: document.getElementById('detalleMensajeroEntregaInput'),
        hidden: document.getElementById('detalleMensajeroEntregaId'),
        optionsContainer: document.getElementById('detalleMensajeroEntregaOpciones'),
        emptyLabel: 'Sin asignar'
    });
}

document.addEventListener('DOMContentLoaded', function() {
    console.log('Script paquetesAdmin.js cargado correctamente');

    // --- REFERENCIAS AL DOM ---
    // Asegúrate de que tu tabla en HTML tenga <tbody id="tablaPaquetesBody">
    const tableBody = document.getElementById('tablaPaquetesBody');
    const btnLimpiar = document.getElementById('btnLimpiarFiltros');
    const btnExportExcel = document.getElementById('btnExportarExcel');
    const btnAsignarSeleccionados = document.getElementById('btnAsignarSeleccionados');
    const btnAsignarRemitenteSeleccionados = document.getElementById('btnAsignarRemitenteSeleccionados');
    const btnEliminarSeleccionados = document.getElementById('btnEliminarSeleccionados');
    const btnExportarGuias = document.getElementById('btnExportarGuias');
    const selectAllCheckbox = document.getElementById('selectAll');
    const btnNuevoPaquete = document.getElementById('btnNuevoPaquete');
    const filtroClienteInput = document.getElementById('filtroClienteInput');
    const filtroClienteOpciones = document.getElementById('filtroClienteOpciones');
    const filtroMensajeroInput = document.getElementById('filtroMensajeroInput');
    const filtroMensajeroOpciones = document.getElementById('filtroMensajeroOpciones');
    const resultLimitSelect = document.getElementById('resultLimit');
    const tablaPaquetes = document.getElementById('tablaPaquetes');
    const hiddenPackageColumns = new Set();
    const packageColumnOrderKey = 'paquetesAdminColumnOrder';
    try {
        const savedColumns = JSON.parse(localStorage.getItem('paquetesAdminHiddenColumns') || '[]');
        savedColumns.forEach((column) => hiddenPackageColumns.add(String(column)));
    } catch (error) {
        console.warn('No se pudieron cargar las columnas ocultas guardadas.', error);
    }
    let eliminandoPaquetesSeleccionados = false;

    function aplicarOrdenColumnas() {
        if (!tablaPaquetes) return;
        const headerRow = tablaPaquetes.tHead?.rows[0];
        if (!headerRow) return;
        const headers = Array.from(headerRow.cells);
        const currentIds = headers.map((cell, index) => {
            if (!cell.dataset.columnId) cell.dataset.columnId = String(index + 1);
            cell.draggable = true;
            cell.title = `${cell.title ? `${cell.title} · ` : ''}Arrastra para mover la columna`;
            const heading = cell.querySelector('.column-heading');
            if (heading && !heading.querySelector('[data-column-drag-handle]')) {
                const handle = document.createElement('button');
                handle.type = 'button';
                handle.className = 'column-drag-handle';
                handle.dataset.columnDragHandle = '';
                handle.draggable = true;
                handle.textContent = '⠿';
                handle.title = 'Mover columna';
                handle.setAttribute('aria-label', 'Mover columna');
                heading.appendChild(handle);
            }
            return cell.dataset.columnId;
        });
        let savedOrder = [];
        try {
            const parsed = JSON.parse(localStorage.getItem(packageColumnOrderKey) || '[]');
            if (Array.isArray(parsed)) savedOrder = parsed.map(String).filter((id) => currentIds.includes(id));
        } catch (error) {
            console.warn('No se pudo cargar el orden de columnas guardado.', error);
        }
        const order = [...savedOrder, ...currentIds.filter((id) => !savedOrder.includes(id))];
        const reorderRow = (row) => {
            const cells = Array.from(row.cells);
            const byId = new Map(cells.map((cell, index) => {
                if (!cell.dataset.columnId) cell.dataset.columnId = String(index + 1);
                return [cell.dataset.columnId, cell];
            }));
            order.forEach((id) => {
                const cell = byId.get(id);
                if (cell) row.appendChild(cell);
            });
        };
        reorderRow(headerRow);
        Array.from(tablaPaquetes.tBodies).forEach((body) => Array.from(body.rows).forEach(reorderRow));
    }

    function guardarOrdenColumnas() {
        const ids = Array.from(tablaPaquetes?.tHead?.rows[0]?.cells || []).map((cell) => cell.dataset.columnId);
        try {
            localStorage.setItem(packageColumnOrderKey, JSON.stringify(ids));
        } catch (error) {
            console.warn('No se pudo guardar el orden de columnas.', error);
        }
    }

    function prepararDescripcionesLargas() {
        if (!tableBody) return;
        tableBody.querySelectorAll('tr.paquete-row > td').forEach((cell) => {
            if (cell.dataset.longDescriptionReady === '1') return;
            const description = cell.textContent.trim();
            if (description.length < 55) return;
            const content = document.createElement('span');
            content.className = 'package-description-text';
            content.innerHTML = cell.innerHTML;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'package-description-toggle';
            button.textContent = 'Mostrar completa';
            button.setAttribute('aria-expanded', 'false');
            button.setAttribute('aria-label', `Mostrar descripción completa: ${description.slice(0, 100)}`);
            cell.replaceChildren(content, button);
            cell.dataset.longDescriptionReady = '1';
        });
    }

    function iconoVisibilidadColumna(oculta) {
        return oculta
            ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A11.2 11.2 0 0112 5c5.2 0 8.8 4.5 10 7-.4.9-1.3 2.2-2.6 3.4M6.2 6.2C3.8 7.7 2.5 10 2 12c.5 1.3 1.7 3.1 3.6 4.7A10.5 10.5 0 0012 19c1 0 2-.2 2.9-.5"/></svg>'
            : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    }

    function actualizarBotonesVisibilidadColumnas() {
        if (!tablaPaquetes) return;
        tablaPaquetes.querySelectorAll('[data-column-toggle]').forEach((button) => {
            const column = button.dataset.columnToggle;
            const oculta = hiddenPackageColumns.has(column);
            const titulo = button.closest('th')?.querySelector('.column-heading')?.childNodes[0]?.textContent?.trim() || 'columna';
            const accion = oculta ? 'Mostrar' : 'Ocultar';
            button.innerHTML = iconoVisibilidadColumna(oculta);
            button.setAttribute('aria-label', `${accion} columna ${titulo}`);
            button.title = `${accion} columna ${titulo}`;
        });
    }

    function aplicarVisibilidadColumnas() {
        if (!tablaPaquetes) return;
        tablaPaquetes.querySelectorAll('tr').forEach((row) => {
            row.querySelectorAll(':scope > *').forEach((cell, index) => {
                if (cell.colSpan > 1) {
                    return;
                }
                const oculta = hiddenPackageColumns.has(cell.dataset.columnId || String(index + 1));
                if (cell.tagName === 'TH') {
                    cell.classList.toggle('column-data-hidden', oculta);
                } else {
                    if (oculta) {
                        if (!cell.hasAttribute('data-collapsed-html')) {
                            cell.dataset.collapsedHtml = cell.innerHTML;
                        }
                        cell.innerHTML = '';
                        cell.classList.add('column-content-collapsed');
                    } else if (cell.hasAttribute('data-collapsed-html')) {
                        cell.innerHTML = cell.dataset.collapsedHtml;
                        delete cell.dataset.collapsedHtml;
                        cell.classList.remove('column-content-collapsed');
                    }
                }
            });
        });
        actualizarBotonesVisibilidadColumnas();
    }

    tablaPaquetes?.addEventListener('click', (event) => {
        const descriptionButton = event.target.closest('.package-description-toggle');
        if (descriptionButton) {
            const cell = descriptionButton.closest('td');
            const expanded = cell?.classList.toggle('description-expanded') || false;
            descriptionButton.textContent = expanded ? 'Ocultar' : 'Mostrar completa';
            descriptionButton.setAttribute('aria-expanded', String(expanded));
            return;
        }
        const button = event.target.closest('[data-column-toggle]');
        if (!button) return;
        event.stopPropagation();
        const column = button.dataset.columnToggle;
        if (hiddenPackageColumns.has(column)) {
            hiddenPackageColumns.delete(column);
        } else {
            hiddenPackageColumns.add(column);
        }
        try {
            localStorage.setItem('paquetesAdminHiddenColumns', JSON.stringify([...hiddenPackageColumns]));
        } catch (error) {
            console.warn('No se pudieron guardar las columnas ocultas.', error);
        }
        aplicarVisibilidadColumnas();
    }, true);
    let draggedPackageColumn = null;
    tablaPaquetes?.tHead?.addEventListener('dragstart', (event) => {
        const header = event.target.closest('th[data-column-id]');
        if (!header || (event.target.closest('button, input') && !event.target.closest('[data-column-drag-handle]'))) {
            event.preventDefault();
            return;
        }
        draggedPackageColumn = header;
        header.classList.add('is-column-dragging');
        document.body.classList.add('is-dragging-package-column');
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.dropEffect = 'move';
        event.dataTransfer.setData('text/plain', header.dataset.columnId);
        const preview = document.createElement('div');
        preview.className = 'package-column-drag-preview';
        preview.textContent = header.querySelector('.column-heading')?.childNodes[0]?.textContent?.trim() || 'Mover columna';
        document.body.appendChild(preview);
        event.dataTransfer.setDragImage(preview, 18, 18);
        window.setTimeout(() => preview.remove(), 0);
    });
    tablaPaquetes?.tHead?.addEventListener('dragover', (event) => {
        const target = event.target.closest('th[data-column-id]');
        if (!draggedPackageColumn || !target || target === draggedPackageColumn) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        tablaPaquetes.tHead.querySelectorAll('.is-column-drop-target').forEach((cell) => cell.classList.remove('is-column-drop-target'));
        target.classList.add('is-column-drop-target');
        const rect = target.getBoundingClientRect();
        if (event.clientX < rect.left + rect.width / 2) target.before(draggedPackageColumn);
        else target.after(draggedPackageColumn);
    });
    tablaPaquetes?.tHead?.addEventListener('drop', (event) => {
        if (!draggedPackageColumn) return;
        event.preventDefault();
        const order = Array.from(tablaPaquetes.tHead.rows[0].cells).map((cell) => cell.dataset.columnId);
        Array.from(tablaPaquetes.tBodies).forEach((body) => Array.from(body.rows).forEach((row) => {
            const cells = Array.from(row.cells);
            const byId = new Map(cells.map((cell, index) => [cell.dataset.columnId || String(index + 1), cell]));
            order.forEach((id) => { const cell = byId.get(id); if (cell) row.appendChild(cell); });
        }));
        guardarOrdenColumnas();
        aplicarVisibilidadColumnas();
    });
    tablaPaquetes?.tHead?.addEventListener('dragend', () => {
        draggedPackageColumn?.classList.remove('is-column-dragging');
        tablaPaquetes.tHead.querySelectorAll('.is-column-drop-target').forEach((cell) => cell.classList.remove('is-column-drop-target'));
        document.body.classList.remove('is-dragging-package-column');
        draggedPackageColumn = null;
    });
    aplicarOrdenColumnas();
    aplicarVisibilidadColumnas();
    
    // Referencias a los filtros (Asegúrate de que los IDs en tu HTML coincidan)
    const inputs = {
        search: document.getElementById('searchInput'),        // Input tipo text (Corregido ID)
        fechaDesde: document.getElementById('filtroFechaDesde'), // Input date
        fechaHasta: document.getElementById('filtroFechaHasta'), // Input date
        cliente: filtroClienteInput,
        estado: document.getElementById('filtroEstado'),       // Select
        mensajero: filtroMensajeroInput,
        recaudo: document.getElementById('filtroRecaudo')
    };

    // Referencias a Modales
    const modals = {
        detalles: document.getElementById('modalDetalles'),
        asignar: document.getElementById('modalAsignar'),
        editar: document.getElementById('modalEditar'),
        cancelarServicio: document.getElementById('modalCancelarServicio')
    };

    // --- INICIALIZACIÓN ---
    listarPaquetes(); // Carga la tabla inicial
    setupModalClosers(); // Configura los botones de cerrar modales

    // --- EVENTOS ---
    // Agregar evento 'change' a todos los filtros para que la tabla se actualice sola
    Object.values(inputs).forEach(input => {
        if (input) {
            input.addEventListener('change', listarPaquetes);
        }
    });
    resultLimitSelect?.addEventListener('change', listarPaquetes);

    const listarPaquetesDebounced = debounce(listarPaquetes, 250);
    filtroClienteInput?.addEventListener('input', listarPaquetesDebounced);
    filtroMensajeroInput?.addEventListener('input', listarPaquetesDebounced);

    configurarBuscadorFiltro({
        input: filtroClienteInput,
        optionsContainer: filtroClienteOpciones,
        getItems: () => todosLosClientes,
        emptyLabel: 'Todos los clientes',
        onSelectionChange: listarPaquetes
    });

    configurarBuscadorFiltro({
        input: filtroMensajeroInput,
        optionsContainer: filtroMensajeroOpciones,
        getItems: () => todosLosMensajeros,
        emptyLabel: 'Todos los mensajeros',
        onSelectionChange: listarPaquetes
    });

    configurarBuscadorFormulario({
        input: document.getElementById('nuevoClienteInput'),
        hidden: document.getElementById('nuevoClienteId'),
        optionsContainer: document.getElementById('nuevoClienteOpciones'),
        getItems: () => todosLosClientes.filter(cliente => Number(cliente.id) > 0),
        emptyLabel: 'Seleccionar tienda...'
    });

    configurarBuscadorFormulario({
        input: document.getElementById('nuevoMensajeroInput'),
        hidden: document.getElementById('nuevoMensajeroId'),
        optionsContainer: document.getElementById('nuevoMensajeroOpciones'),
        getItems: () => todosLosMensajeros,
        emptyLabel: 'Seleccionar mensajero...'
    });

    configurarBuscadorFormulario({
        input: document.getElementById('nuevoParentescoInput'),
        hidden: document.getElementById('nuevoParentescoCargo'),
        optionsContainer: document.getElementById('nuevoParentescoOpciones'),
        getItems: () => opcionesParentescoNuevaEntrega,
        emptyLabel: 'Seleccionar...'
    });

    configurarBuscadorFormulario({
        input: document.getElementById('asignarRemitenteInput'),
        hidden: document.getElementById('asignarRemitenteClienteId'),
        optionsContainer: document.getElementById('asignarRemitenteOpciones'),
        getItems: () => todosLosClientes.filter(cliente => Number(cliente.id) > 0),
        emptyLabel: 'Seleccionar remitente...',
        allowCustom: true
    });

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.search-select')) {
            document.querySelectorAll('.search-select.open').forEach(el => el.classList.remove('open'));
        }
    });

    // Botón Limpiar Filtros
    if (btnLimpiar) {
        btnLimpiar.addEventListener('click', function() {
            Object.values(inputs).forEach(input => {
                if (input) input.value = '';
            });
            if (filtroClienteInput) filtroClienteInput.value = '';
            if (filtroMensajeroInput) filtroMensajeroInput.value = '';
            if (resultLimitSelect) resultLimitSelect.value = '300';
            if (typeof window.listarPaquetes === 'function') {
                window.listarPaquetes();
            }
        });
    }
    
    // Evento para filtrar mensajeros en el modal al escribir
    const inputBuscarMensajero = document.getElementById('buscarMensajeroInput');
    if (inputBuscarMensajero) {
        inputBuscarMensajero.addEventListener('input', filtrarListaMensajeros);
    }

    // Permitir buscar al presionar Enter en el campo de texto
    if (inputs.search) {
        inputs.search.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') listarPaquetes();
        });
    }

    // Formulario Asignar Mensajero
    const formAsignar = document.getElementById('formAsignarMensajero');
    if (formAsignar) {
        formAsignar.addEventListener('submit', function(e) {
            e.preventDefault();
            asignarMensajeroAction();
        });
    }

    const formAsignarRemitente = document.getElementById('formAsignarRemitente');
    if (formAsignarRemitente) {
        formAsignarRemitente.addEventListener('submit', function(e) {
            e.preventDefault();
            asignarRemitenteAction();
        });
    }

    // Botones Cancelar en Modales
    document.getElementById('btnCancelarAsignar')?.addEventListener('click', () => closeModal('asignar'));
    document.getElementById('btnCerrarAsignarRemitente')?.addEventListener('click', () => closeModal('asignarRemitente'));
    document.getElementById('btnCancelarAsignarRemitente')?.addEventListener('click', () => closeModal('asignarRemitente'));
    document.getElementById('btnCancelarEditar')?.addEventListener('click', () => closeModal('editar'));
    document.getElementById('btnCancelarServicioCerrar')?.addEventListener('click', () => {
        const modal = document.getElementById('modalCancelarServicio');
        if (modal) modal.style.display = 'none';
    });

    const formCancelarServicio = document.getElementById('formCancelarServicio');
    if (formCancelarServicio) {
        formCancelarServicio.addEventListener('submit', async function(e) {
            e.preventDefault();
            await cancelarServicioAction();
        });
    }

    // --- EXPORTACIÓN ---
    if (btnExportExcel) btnExportExcel.addEventListener('click', exportarExcel);
    if (btnAsignarSeleccionados) {
        btnAsignarSeleccionados.addEventListener('click', abrirModalAsignacionMasiva);
    }
    if (btnAsignarRemitenteSeleccionados) {
        btnAsignarRemitenteSeleccionados.addEventListener('click', abrirModalAsignacionRemitenteMasiva);
    }
    if (btnEliminarSeleccionados) {
        btnEliminarSeleccionados.addEventListener('click', eliminarPaquetesSeleccionados);
    }
    if (btnExportarGuias) btnExportarGuias.addEventListener('click', descargarGuiasSeleccionadas);

    // --- NUEVO PAQUETE ---
    if (btnNuevoPaquete) {
        btnNuevoPaquete.addEventListener('click', abrirModalNuevoPaqueteAdmin);
    }

    document.getElementById('btnCerrarNuevoPaquete')?.addEventListener('click', cerrarModalNuevoPaqueteAdmin);
    document.getElementById('btnCancelarNuevoPaquete')?.addEventListener('click', cerrarModalNuevoPaqueteAdmin);
    document.getElementById('formNuevoPaqueteAdmin')?.addEventListener('submit', guardarNuevoPaqueteAdmin);

    // --- SELECCIONAR TODOS ---
        if (selectAllCheckbox) {
            selectAllCheckbox.addEventListener('change', function() {
                const checkboxes = document.querySelectorAll('.paquete-checkbox');
                checkboxes.forEach(cb => {
                    cb.checked = this.checked;
                    const packageId = String(cb.value || '').trim();
                    if (packageId) {
                        if (this.checked) {
                            selectedPackageIds.add(packageId);
                        } else {
                            selectedPackageIds.delete(packageId);
                        }
                    }
                    actualizarFilaSeleccionada(cb);
                });
                actualizarEstadoBotonAsignacionMasiva();
            });
        }
        document.addEventListener('change', (e) => {
            if (e.target && e.target.classList.contains('checklist-verde-checkbox')) {
                toggleChecklistVerde(e.target);
                return;
            }
            if (e.target && e.target.classList.contains('paquete-checkbox')) {
                const packageId = String(e.target.value || '').trim();
                if (packageId) {
                    if (e.target.checked) {
                        selectedPackageIds.add(packageId);
                    } else {
                        selectedPackageIds.delete(packageId);
                    }
                }
                actualizarFilaSeleccionada(e.target);
                const all = document.querySelectorAll('.paquete-checkbox');
                const checked = document.querySelectorAll('.paquete-checkbox:checked');
                if (selectAllCheckbox) selectAllCheckbox.checked = all.length > 0 && all.length === checked.length;
                actualizarEstadoBotonAsignacionMasiva();
            }
        });

    // --- FUNCIONES ---

    // 2. Obtener datos y renderizar la tabla
    function listarPaquetes() {
        // Mostrar indicador de carga
        if (tableBody) {
            tableBody.innerHTML = '<tr><td colspan="20" style="text-align:center;">Cargando datos...</td></tr>';
        }

        // Construir URL con los parámetros de los filtros
        const params = new URLSearchParams();
        params.append('action', 'listar');
        
        for (const [key, input] of Object.entries(inputs)) {
            if (input && input.value) {
                params.append(key, input.value);
            }
        }
        if (resultLimitSelect && resultLimitSelect.value) {
            params.append('limit', resultLimitSelect.value);
        }

        // Petición AJAX al controlador
        fetch(`${PAQUETES_ADMIN_CONTROLLER}?${params.toString()}`)
            .then(response => response.json())
            .then(response => {
                if (response.data) {
                    renderizarTabla(response.data);
                } else if (response.error) {
                    console.error('Error del servidor:', response.error);
                    if (tableBody) tableBody.innerHTML = `<tr><td colspan="20" class="text-danger text-center">Error: ${response.error}</td></tr>`;
                }
            })
            .catch(error => {
                console.error('Error en la petición:', error);
                if (tableBody) tableBody.innerHTML = `<tr><td colspan="20" class="text-danger text-center">Error de conexión al cargar datos.</td></tr>`;
            });
    }
    window.listarPaquetes = listarPaquetes;

    // 3. Generar el HTML de las filas
    function renderizarTabla(data) {
        if (!tableBody) return;

        if (data.length === 0) {
            tableBody.innerHTML = '<tr><td colspan="20" style="text-align:center;">No se encontraron paquetes con estos filtros.</td></tr>';
            if (selectAllCheckbox) {
                selectAllCheckbox.checked = false;
            }
            actualizarEstadoBotonAsignacionMasiva();
            return;
        }

        currentData = data; // Guardar datos para exportación
        data.forEach((p) => {
            const packageId = String(p.id || '').trim();
            if (!packageId) return;
            selectedPackagesMeta.set(packageId, {
                id: packageId,
                guia: String(p.guia || '').trim()
            });
        });

        let html = '';
        data.forEach((p, index) => {
            // Definir color del badge según estado
            let badgeClass = 'secondary'; // Gris por defecto
            
            switch(p.estado) {
                case 'entregado': badgeClass = 'success'; break;   // Verde
                case 'cancelado': badgeClass = 'danger'; break;    // Rojo
                case 'pendiente': badgeClass = 'warning'; break;   // Amarillo
                case 'en_transito': badgeClass = 'primary'; break; // Azul
                case 'asignado': badgeClass = 'info'; break;       // Cian
                case 'devuelto': badgeClass = 'dark'; break;       // Oscuro
            }

            // Definir color y etiqueta del estado de recolección
            let badgeRecoleccion = 'secondary';
            let estadoRecLabel = 'Sin asignar';
            const estadoRec = p.estado_recoleccion || '';
            if (estadoRec) {
                switch (estadoRec) {
                    case 'completada':
                        badgeRecoleccion = 'success';
                        estadoRecLabel = 'Recolectada';
                        break;
                    case 'cancelada':
                        badgeRecoleccion = 'danger';
                        estadoRecLabel = 'Cancelada';
                        break;
                    case 'en_curso':
                        badgeRecoleccion = 'primary';
                        estadoRecLabel = 'En tránsito';
                        break;
                    case 'asignada':
                        badgeRecoleccion = 'info';
                        estadoRecLabel = 'Asignado';
                        break;
                    default:
                        badgeRecoleccion = 'secondary';
                        estadoRecLabel = estadoRec.toUpperCase().replace('_', ' ');
                        break;
                }
            }

            // Formatear valor a moneda
            const recaudoFormateado = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(p.recaudo_esperado || 0);
            const recaudoRealFormateado = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(p.recaudo_real || 0);
            const valorEnvioFormateado = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(p.costo_envio || 0);
            const cambiosRecogidos = Number(p.recibio_cambios) === 1
                ? '<span class="badge badge-success">Sí</span>'
                : '<span class="badge badge-secondary">No</span>';

            const mensajeroEntrega = p.mensajero_entrega || '<span class="text-muted font-italic">Sin asignar</span>';
            const mensajeroRecoleccion = p.mensajero_recoleccion || '<span class="text-muted font-italic">Sin asignar</span>';
            const envioAgregado = String(p.envio_destinatario || '').toLowerCase() === 'si'
                ? `<span class="badge badge-success">Sí</span> ${valorEnvioFormateado}`
                : `<span class="badge badge-secondary">No</span> ${valorEnvioFormateado}`;
            const nombrePaquete = escaparJsString(p.nombre_paquete || p.descripcion_contenido || p.destinatario || 'Sin nombre');
            const guiaSeguro = escaparJsString(p.guia || '');
            const fechaFila = p.estado === 'entregado' && p.fecha_entrega ? p.fecha_entrega : p.fechaIngreso;

            html += `
                <tr class="paquete-row">
                    <td class="col-checklist-verde">
                        <input type="checkbox" class="checklist-verde-checkbox" value="${p.id}" ${Number(p.checklist_verde) === 1 ? 'checked' : ''}>
                    </td>
                    <td class="numero-paquete">${index + 1}</td>
                    <td class="col-seleccion"><input type="checkbox" class="paquete-checkbox" value="${p.id}" data-guia="${escaparAtributoHtml(p.guia || '')}" ${selectedPackageIds.has(String(p.id)) ? 'checked' : ''}></td>
                    <td>
                        <div class="action-buttons">
                            <button class="btn btn-sm btn-warning" onclick="cargarRotuloAdmin(${p.id})" title="Guia">Guia</button>
                            <button class="btn btn-sm btn-info" onclick="verDetalle(${p.id})" title="Ver detalle">Ver</button>
                            ${p.estado !== 'entregado' && p.estado !== 'cancelado' ? `<button class="btn btn-sm btn-success" onclick="cerrarPaqueteAdmin(${p.id})" title="Cerrar paquete">Cerrar</button>` : ''}
                            ${p.estado !== 'entregado' && p.estado !== 'cancelado' ? `<button class="btn btn-sm btn-warning" onclick="abrirModalAsignar(${p.id}, '${p.guia}')" title="Asignar o reasignar">Asignar</button>` : ''}
                        </div>
                    </td>
                    <td>${fechaFila || ''}</td>
                    <td>${p.remitente || '<span class="text-muted">N/A</span>'}</td>
                    <td>${p.nombre_persona || '<span class="text-muted">N/A</span>'}</td>
                    <td>${p.destinatario}</td>
                    <td>${p.direccion}</td>
                    <td>${mensajeroRecoleccion}</td>
                    <td><span class="badge badge-${badgeRecoleccion}">${estadoRecLabel}</span></td>
                    <td>${mensajeroEntrega}</td>
                    <td><span class="badge badge-${badgeClass}">${p.estado.toUpperCase().replace('_', ' ')}</span></td>
                    <td>${recaudoFormateado}</td>
                    <td>${recaudoRealFormateado}</td>
                    <td>${cambiosRecogidos}</td>
                    <td>${envioAgregado}</td>
                    <td>${formatMoney(p.pago_mensajero ?? 7000)}</td>
                    <td>${p.guia}</td>
                    <td>
                        <div class="action-buttons">
                            ${p.estado !== 'cancelado' ? `<button class="btn btn-sm btn-danger" onclick="abrirModalCancelarServicio(${p.id}, '${guiaSeguro}', '${nombrePaquete}')" title="Cancelar servicio">Cancelar</button>` : ''}
                            <button class="btn btn-sm btn-dark" onclick="eliminarPaqueteAdmin(${p.id}, '${guiaSeguro}', '${nombrePaquete}')" title="Eliminar paquete">Eliminar</button>
                        </div>
                    </td>
                </tr>
            `;
        });

        tableBody.innerHTML = html;
        Array.from(tablaPaquetes?.tHead?.rows[0]?.cells || []).forEach((header, index) => {
            header.dataset.columnId ||= String(index + 1);
        });
        Array.from(tableBody.rows).forEach((row) => Array.from(row.cells).forEach((cell, index) => {
            cell.dataset.columnId = String(index + 1);
        }));
        prepararDescripcionesLargas();
        aplicarOrdenColumnas();
        aplicarVisibilidadColumnas();
        sincronizarFilasSeleccionadas();
    }

    async function toggleChecklistVerde(checkbox) {
        const paqueteId = String(checkbox.value || '').trim();
        if (!paqueteId) return;

        checkbox.disabled = true;
        try {
            const response = await fetch(`${PAQUETES_ADMIN_CONTROLLER}?action=toggle_checklist_verde`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    paquete_id: paqueteId,
                    checklist_verde: checkbox.checked ? 1 : 0
                })
            });
            const result = await response.json();

            if (!result.success) {
                checkbox.checked = !checkbox.checked;
                alert('No se pudo actualizar el checklist: ' + (result.error || 'Desconocido'));
                return;
            }

            const paquete = currentData.find((item) => String(item.id) === paqueteId);
            if (paquete) {
                paquete.checklist_verde = checkbox.checked ? 1 : 0;
            }
        } catch (error) {
            console.error(error);
            checkbox.checked = !checkbox.checked;
            alert('Error de conexión al actualizar el checklist.');
        } finally {
            checkbox.disabled = false;
        }
    }

    function actualizarFilaSeleccionada(checkbox) {
        const fila = checkbox.closest('tr');
        if (!fila) return;
        fila.classList.toggle('selected-row', checkbox.checked);
    }

    function sincronizarFilasSeleccionadas() {
        const checkboxes = document.querySelectorAll('.paquete-checkbox');
        checkboxes.forEach(actualizarFilaSeleccionada);

        if (selectAllCheckbox) {
            const checked = document.querySelectorAll('.paquete-checkbox:checked');
            selectAllCheckbox.checked = checkboxes.length > 0 && checkboxes.length === checked.length;
        }
        actualizarEstadoBotonAsignacionMasiva();
    }

    function getSelectedPackageIds() {
        return Array.from(selectedPackageIds);
    }

    function getSelectedPackages() {
        return getSelectedPackageIds().map(id => selectedPackagesMeta.get(String(id))).filter(Boolean);
    }

    function actualizarEstadoBotonAsignacionMasiva() {
        const cantidad = getSelectedPackageIds().length;
        const deshabilitado = cantidad === 0;

        if (btnAsignarSeleccionados) {
            btnAsignarSeleccionados.classList.toggle('is-disabled', deshabilitado);
            btnAsignarSeleccionados.setAttribute('aria-disabled', deshabilitado ? 'true' : 'false');
            btnAsignarSeleccionados.textContent = cantidad > 0
                ? `Asignar Mensajero (${cantidad})`
                : 'Asignar Mensajero';
        }

        if (btnAsignarRemitenteSeleccionados) {
            btnAsignarRemitenteSeleccionados.classList.toggle('is-disabled', deshabilitado);
            btnAsignarRemitenteSeleccionados.setAttribute('aria-disabled', deshabilitado ? 'true' : 'false');
            btnAsignarRemitenteSeleccionados.textContent = cantidad > 0
                ? `Asignar Remitente (${cantidad})`
                : 'Asignar Remitente';
        }

        if (btnEliminarSeleccionados) {
            btnEliminarSeleccionados.classList.toggle('is-disabled', deshabilitado);
            btnEliminarSeleccionados.disabled = deshabilitado;
            btnEliminarSeleccionados.setAttribute('aria-disabled', deshabilitado ? 'true' : 'false');
            btnEliminarSeleccionados.textContent = cantidad > 0
                ? `Eliminar (${cantidad})`
                : 'Eliminar Seleccionados';
        }
    }

    async function eliminarPaquetesSeleccionados() {
        if (eliminandoPaquetesSeleccionados) {
            return;
        }

        const seleccionados = getSelectedPackageIds().map(id => selectedPackagesMeta.get(String(id)) || { id: String(id), guia: '' });

        if (seleccionados.length === 0) {
            alert('Selecciona al menos un paquete para eliminar.');
            return;
        }

        const guias = seleccionados
            .map((item) => item.guia)
            .filter(Boolean);
        const resumenGuias = guias.slice(0, 8).join(', ');
        const restante = guias.length > 8 ? `\n... y ${guias.length - 8} mas` : '';
        const confirmacion = confirm(
            `Seguro que deseas eliminar ${seleccionados.length} paquete(s) seleccionado(s)?\n\n` +
            `Esta accion eliminara los registros y evidencias asociadas.\n` +
            (resumenGuias ? `\nGuias: ${resumenGuias}${restante}` : '')
        );

        if (!confirmacion) {
            return;
        }

        if (btnEliminarSeleccionados) {
            btnEliminarSeleccionados.classList.add('is-disabled');
            btnEliminarSeleccionados.disabled = true;
            btnEliminarSeleccionados.setAttribute('aria-disabled', 'true');
            btnEliminarSeleccionados.textContent = 'Eliminando...';
        }

        eliminandoPaquetesSeleccionados = true;
        try {
            const ids = seleccionados.map((item) => item.id);
            const response = await fetch(`${PAQUETES_ADMIN_CONTROLLER}?action=eliminar_masivo`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ paquete_ids: ids })
            });
            const result = await response.json();

            if (result.success) {
                ids.forEach(id => {
                    selectedPackageIds.delete(String(id));
                    selectedPackagesMeta.delete(String(id));
                });
                if (selectAllCheckbox) selectAllCheckbox.checked = false;
                const eliminados = Number(result.eliminados || ids.length);
                const fallidos = Array.isArray(result.errores) ? result.errores.length : 0;
                alert(fallidos > 0
                    ? `Se eliminaron ${eliminados} paquete(s). ${fallidos} no se pudieron eliminar.`
                    : `Se eliminaron ${eliminados} paquete(s) correctamente.`);
                listarPaquetes();
                return;
            }

            alert('Error al eliminar: ' + (result.error || 'Desconocido'));
        } catch (error) {
            console.error(error);
            alert('Error de conexion al eliminar los paquetes.');
        } finally {
            eliminandoPaquetesSeleccionados = false;
            actualizarEstadoBotonAsignacionMasiva();
        }
    }

    function abrirModalAsignacionMasiva() {
        if (typeof window.abrirModalAsignacionMasiva === 'function') {
            window.abrirModalAsignacionMasiva();
        }
    }

    function abrirModalAsignacionRemitenteMasiva() {
        const seleccionados = getSelectedPackages();

        if (seleccionados.length === 0) {
            alert('Selecciona al menos un paquete para asignar remitente.');
            return;
        }

        const modal = document.getElementById('modalAsignarRemitente');
        const form = document.getElementById('formAsignarRemitente');
        const inputGuias = document.getElementById('asignarRemitenteGuias');
        const inputRemitente = document.getElementById('asignarRemitenteInput');
        const inputClienteId = document.getElementById('asignarRemitenteClienteId');

        if (!modal || !form || !inputGuias || !inputRemitente || !inputClienteId) {
            alert('No se pudo abrir el modal de remitente.');
            return;
        }

        form.dataset.paqueteIds = seleccionados.map((item) => item.id).join(',');
        inputGuias.value = seleccionados.map((item) => item.guia).filter(Boolean).join('\n');
        inputRemitente.value = '';
        inputClienteId.value = '';

        if (todosLosClientes.length === 0) {
            cargarFiltros();
        }

        modal.style.display = 'flex';
        window.setTimeout(() => inputRemitente.focus(), 50);
    }

    async function asignarRemitenteAction() {
        const form = document.getElementById('formAsignarRemitente');
        const inputRemitente = document.getElementById('asignarRemitenteInput');
        const inputClienteId = document.getElementById('asignarRemitenteClienteId');
        const paqueteIds = String(form?.dataset.paqueteIds || '')
            .split(',')
            .map(id => id.trim())
            .filter(Boolean);
        let remitenteNombre = String(inputRemitente?.value || '').trim();
        let clienteId = String(inputClienteId?.value || '').trim();

        if (paqueteIds.length === 0) {
            alert('No se encontraron paquetes para asignar.');
            return;
        }

        if (!remitenteNombre) {
            alert('Selecciona o escribe un remitente.');
            return;
        }

        if (!clienteId && Array.isArray(todosLosClientes)) {
            const exacto = todosLosClientes.find(cliente => normalizarTexto(cliente.nombre) === normalizarTexto(remitenteNombre));
            if (exacto) {
                clienteId = String(exacto.id || '').trim();
                remitenteNombre = exacto.nombre || remitenteNombre;
                if (inputClienteId) inputClienteId.value = clienteId;
                if (inputRemitente) inputRemitente.value = remitenteNombre;
            }
        }

        const submitBtn = form?.querySelector('button[type="submit"]');
        const originalText = submitBtn?.textContent || '';
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'Asignando...';
        }

        try {
            const formData = new FormData();
            paqueteIds.forEach(id => formData.append('paquete_ids[]', id));
            formData.append('cliente_id', clienteId);
            formData.append('remitente_nombre', remitenteNombre);

            const res = await fetch(`${PAQUETES_ADMIN_CONTROLLER}?action=asignar_remitente_masivo`, {
                method: 'POST',
                body: formData
            });
            const data = await res.json();

            if (!data.success) {
                throw new Error(data.error || 'No se pudo asignar el remitente.');
            }

            const cantidad = Number(data.actualizados || paqueteIds.length);
            alert(`Remitente asignado correctamente a ${cantidad} paquete(s).`);
            paqueteIds.forEach(id => selectedPackageIds.delete(String(id)));
            selectedPackagesMeta.clear();
            if (form) form.dataset.paqueteIds = '';
            closeModal('asignarRemitente');
            if (inputRemitente) inputRemitente.value = '';
            if (inputClienteId) inputClienteId.value = '';
            if (typeof window.listarPaquetes === 'function') window.listarPaquetes();
        } catch (error) {
            console.error(error);
            alert(error.message || 'Error de conexiÃ³n al asignar remitente.');
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = originalText;
            }
        }
    }

    function normalizarTexto(texto) {
        return String(texto || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim();
    }

    function escaparAtributoHtml(valor) {
        return String(valor || '')
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    function escaparJsString(valor) {
        return String(valor || '')
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r/g, ' ')
            .replace(/\n/g, ' ');
    }

    function debounce(fn, wait = 250) {
        let timeoutId;
        return (...args) => {
            window.clearTimeout(timeoutId);
            timeoutId = window.setTimeout(() => fn(...args), wait);
        };
    }

    function configurarBuscadorFiltro({ input, optionsContainer, getItems, emptyLabel, onSelectionChange }) {
        if (!input || !optionsContainer) return;

        const wrapper = input.closest('.search-select');

        const renderOptions = (query = '') => {
            const normalizedQuery = normalizarTexto(query);
            const items = getItems();
            const filtrados = normalizedQuery
                ? items.filter(item => normalizarTexto(item.nombre).includes(normalizedQuery))
                : items;

            let html = `<div class="search-select-option" data-value="" data-label="${escaparAtributoHtml(emptyLabel)}">${emptyLabel}</div>`;

            if (filtrados.length === 0) {
                html += '<div class="search-select-empty">No se encontraron resultados</div>';
            } else {
                filtrados.forEach(item => {
                    html += `<div class="search-select-option" data-value="${item.id}" data-label="${escaparAtributoHtml(item.nombre)}">${item.nombre}</div>`;
                });
            }

            optionsContainer.innerHTML = html;
            wrapper?.classList.add('open');
        };

        const seleccionarOpcion = (value, label) => {
            input.value = value ? (label || '') : '';
            wrapper?.classList.remove('open');
            onSelectionChange?.();
        };

        input.addEventListener('focus', () => renderOptions(input.value));

        input.addEventListener('input', () => {
            renderOptions(input.value);
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                wrapper?.classList.remove('open');
                return;
            }

            if (e.key === 'Enter') {
                e.preventDefault();
                const exacta = getItems().find(item => normalizarTexto(item.nombre) === normalizarTexto(input.value));
                if (exacta) {
                    seleccionarOpcion(String(exacta.id), exacta.nombre);
                }
            }
        });

        input.addEventListener('blur', () => {
            window.setTimeout(() => {
                const exacta = getItems().find(item => normalizarTexto(item.nombre) === normalizarTexto(input.value));
                if (input.value.trim() === '') {
                    input.value = '';
                } else if (exacta) {
                    input.value = exacta.nombre;
                }
                wrapper?.classList.remove('open');
            }, 150);
        });

        optionsContainer.addEventListener('mousedown', (e) => {
            const option = e.target.closest('.search-select-option');
            if (!option) return;
            seleccionarOpcion(option.dataset.value || '', option.dataset.label || '');
        });
    }

    // --- FUNCIONES DE EXPORTACIÓN ---
    function configurarBuscadorFormulario({ input, hidden, optionsContainer, getItems, emptyLabel, allowCustom = false }) {
        if (!input || !hidden || !optionsContainer) return;

        const wrapper = input.closest('.search-select');

        const renderOptions = (query = '') => {
            const normalizedQuery = normalizarTexto(query);
            const items = getItems();
            const filtrados = normalizedQuery
                ? items.filter(item => normalizarTexto(item.nombre).includes(normalizedQuery))
                : items;

            let html = `<div class="search-select-option" data-value="" data-label="${escaparAtributoHtml(emptyLabel)}">${emptyLabel}</div>`;

            if (filtrados.length === 0) {
                html += '<div class="search-select-empty">No se encontraron resultados</div>';
            } else {
                filtrados.forEach(item => {
                    html += `<div class="search-select-option" data-value="${escaparAtributoHtml(item.id)}" data-label="${escaparAtributoHtml(item.nombre)}">${item.nombre}</div>`;
                });
            }

            optionsContainer.innerHTML = html;
            wrapper?.classList.add('open');
        };
        input.abrirOpcionesBuscador = () => renderOptions(input.value);

        const seleccionarOpcion = (value, label) => {
            hidden.value = value || '';
            input.value = value ? (label || '') : '';
            wrapper?.classList.remove('open');
        };

        input.addEventListener('focus', () => renderOptions(input.value));
        input.addEventListener('click', () => renderOptions(input.value));
        input.addEventListener('input', () => {
            hidden.value = '';
            renderOptions(input.value);
        });
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                wrapper?.classList.remove('open');
                return;
            }

            if (e.key === 'Enter') {
                e.preventDefault();
                const exacta = getItems().find(item => normalizarTexto(item.nombre) === normalizarTexto(input.value));
                if (exacta) seleccionarOpcion(String(exacta.id), exacta.nombre);
            }
        });
        input.addEventListener('blur', () => {
            window.setTimeout(() => {
                const exacta = getItems().find(item => normalizarTexto(item.nombre) === normalizarTexto(input.value));
                if (input.value.trim() === '') {
                    seleccionarOpcion('', emptyLabel);
                } else if (exacta) {
                    seleccionarOpcion(String(exacta.id), exacta.nombre);
                } else if (!hidden.value && !allowCustom) {
                    input.value = '';
                }
                wrapper?.classList.remove('open');
            }, 150);
        });

        optionsContainer.addEventListener('mousedown', (e) => {
            const option = e.target.closest('.search-select-option');
            if (!option) return;
            seleccionarOpcion(option.dataset.value || '', option.dataset.label || '');
        });
    }

    function nombreMensajeroPorId(id) {
        const mensajero = todosLosMensajeros.find(item => String(item.id) === String(id));
        return mensajero ? mensajero.nombre : '';
    }

    function renderMensajeroSearchSelect({ inputId, hiddenId, optionsId, fieldName, selectedId }) {
        const selectedName = nombreMensajeroPorId(selectedId);
        return `
            <div class="search-select">
                <input
                    type="text"
                    id="${inputId}"
                    class="form-control"
                    placeholder="Buscar mensajero..."
                    autocomplete="off"
                    value="${escaparAtributoHtml(selectedName)}"
                >
                <input type="hidden" id="${hiddenId}" name="${fieldName}" value="${selectedId ? escaparAtributoHtml(selectedId) : ''}">
                <div id="${optionsId}" class="search-select-options"></div>
            </div>
        `;
    }

    function configurarBuscadoresMensajeroDetalle() {
        configurarBuscadorFormulario({
            input: document.getElementById('detalleMensajeroRecoleccionInput'),
            hidden: document.getElementById('detalleMensajeroRecoleccionId'),
            optionsContainer: document.getElementById('detalleMensajeroRecoleccionOpciones'),
            getItems: () => todosLosMensajeros,
            emptyLabel: 'Sin asignar'
        });

        configurarBuscadorFormulario({
            input: document.getElementById('detalleMensajeroEntregaInput'),
            hidden: document.getElementById('detalleMensajeroEntregaId'),
            optionsContainer: document.getElementById('detalleMensajeroEntregaOpciones'),
            getItems: () => todosLosMensajeros,
            emptyLabel: 'Sin asignar'
        });
    }

    function getPaquetesParaExportar() {
        const selectedCheckboxes = document.querySelectorAll('.paquete-checkbox:checked');
        let dataToExport = [];

        if (selectedCheckboxes.length > 0) {
            const selectedIds = Array.from(selectedCheckboxes).map(cb => cb.value.toString());
            dataToExport = currentData.filter(p => selectedIds.includes(p.id.toString()));
        } else {
            dataToExport = currentData;
        }
        return dataToExport;
    }

    function exportarExcel() {
        const data = getPaquetesParaExportar();
        if (data.length === 0) {
            alert("No hay datos para exportar");
            return;
        }

        const exportData = data.map(p => ({
            "Guía": p.guia,
            "Fecha": (p.estado === 'entregado' && p.fecha_entrega ? p.fecha_entrega : p.fechaIngreso) || '',
            "Remitente": p.remitente,
            "Nombre": p.nombre_persona,
            "Destinatario": p.destinatario,
            "Dirección": p.direccion,
            "Mensajero Recoge": p.mensajero_recoleccion || 'Sin asignar',
            "Estado Rec.": p.estado_recoleccion || 'pendiente',
            "Mensajero Entrega": p.mensajero_entrega || 'Sin asignar',
            "Estado Entrega": p.estado,
            "Recaudo": p.recaudo_esperado || 0,
            "Recaudo Real": p.recaudo_real || 0,
            "Cambios Recogidos": Number(p.recibio_cambios) === 1 ? 'Sí' : 'No',
            "Embalaje": Number(p.embalaje) === 1 ? 'Si' : 'No',
            "Valor Envio": p.costo_envio || 0,
            "Envio Agregado": p.envio_destinatario || 'no',
            "Pago mjs": Number(p.pago_mensajero ?? 7000)
        }));

        const ws = XLSX.utils.json_to_sheet(exportData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Paquetes");
        XLSX.writeFile(wb, `Paquetes_EcoBikeMess_${new Date().toISOString().slice(0,10)}.xlsx`);
    }

    function formatMoney(val) {
        return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(val || 0);
    }

    function generarSufijoGuiaNuevoPaquete(length = 5) {
        const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        let result = '';
        for (let i = 0; i < length; i += 1) {
            result += letters.charAt(Math.floor(Math.random() * letters.length));
        }
        return result;
    }

    function generarGuiaNuevoPaquete() {
        const date = new Date();
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `EBM-${year}${month}${day}-${generarSufijoGuiaNuevoPaquete()}`;
    }

    async function asegurarClientesNuevoPaquete() {
        if (todosLosClientes.length > 0 && todosLosMensajeros.length > 0) return todosLosClientes;

        const response = await fetch(`${PAQUETES_ADMIN_CONTROLLER}?action=filtros`);
        const data = await response.json();
        todosLosClientes = data.clientes || [];
        if (data.mensajeros) {
            todosLosMensajeros = data.mensajeros;
            renderizarListaMensajeros(todosLosMensajeros);
        }
        return todosLosClientes;
    }

    function cargarClientesNuevoPaquete() {
        const input = document.getElementById('nuevoClienteInput');
        const hidden = document.getElementById('nuevoClienteId');
        if (input) input.value = '';
        if (hidden) hidden.value = '';
    }

    function cargarMensajerosNuevoPaquete() {
        const input = document.getElementById('nuevoMensajeroInput');
        const hidden = document.getElementById('nuevoMensajeroId');
        if (input) input.value = '';
        if (hidden) hidden.value = '';
    }

    function limpiarBuscadoresNuevoPaquete() {
        [
            ['nuevoClienteInput', 'nuevoClienteId'],
            ['nuevoMensajeroInput', 'nuevoMensajeroId'],
            ['nuevoParentescoInput', 'nuevoParentescoCargo']
        ].forEach(([inputId, hiddenId]) => {
            const input = document.getElementById(inputId);
            const hidden = document.getElementById(hiddenId);
            if (input) input.value = '';
            if (hidden) hidden.value = '';
        });
    }

    async function abrirModalNuevoPaqueteAdmin() {
        const modal = document.getElementById('modalNuevoPaquete');
        const form = document.getElementById('formNuevoPaqueteAdmin');
        if (!modal || !form) {
            window.location.href = 'digitarAdmin.php';
            return;
        }

        try {
            await asegurarClientesNuevoPaquete();
            cargarClientesNuevoPaquete();
            cargarMensajerosNuevoPaquete();
        } catch (error) {
            console.error('Error cargando datos del modal:', error);
        }

        form.reset();
        limpiarBuscadoresNuevoPaquete();
        const guia = generarGuiaNuevoPaquete();
        const guiaInput = document.getElementById('nuevoNumeroGuia');
        const guiaTexto = document.getElementById('nuevoGuiaTexto');
        if (guiaInput) guiaInput.value = guia;
        if (guiaTexto) guiaTexto.textContent = guia;
        modal.style.display = 'flex';

        window.setTimeout(() => {
            const tiendaInput = document.getElementById('nuevoClienteInput');
            tiendaInput?.focus();
            tiendaInput?.abrirOpcionesBuscador?.();
        }, 80);
    }

    function cerrarModalNuevoPaqueteAdmin() {
        const modal = document.getElementById('modalNuevoPaquete');
        if (modal) modal.style.display = 'none';
    }

    async function guardarNuevoPaqueteAdmin(e) {
        e.preventDefault();
        const form = e.currentTarget;
        const submitBtn = document.getElementById('btnGuardarNuevoPaquete');
        const originalText = submitBtn?.textContent || 'Registrar entrega';

        const camposBuscables = [
            { hidden: 'nuevoClienteId', input: 'nuevoClienteInput', mensaje: 'Selecciona una tienda de la lista.' },
            { hidden: 'nuevoMensajeroId', input: 'nuevoMensajeroInput', mensaje: 'Selecciona el mensajero que entrega.' },
            { hidden: 'nuevoParentescoCargo', input: 'nuevoParentescoInput', mensaje: 'Selecciona el parentesco o cargo.' }
        ];
        const campoInvalido = camposBuscables.find(campo => !String(document.getElementById(campo.hidden)?.value || '').trim());
        if (campoInvalido) {
            alert(campoInvalido.mensaje);
            document.getElementById(campoInvalido.input)?.focus();
            return;
        }

        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'Registrando...';
        }

        try {
            const response = await fetch(`${PAQUETES_ADMIN_CONTROLLER}?action=crear_entrega_sin_rotulo`, {
                method: 'POST',
                body: new FormData(form)
            });
            const result = await response.json();

            if (!result.success) {
                throw new Error(result.error || result.message || 'No se pudo registrar la entrega');
            }

            cerrarModalNuevoPaqueteAdmin();
            alert(`Entrega registrada correctamente. Guía: ${result.guia || document.getElementById('nuevoNumeroGuia')?.value || ''}`);
            if (typeof window.listarPaquetes === 'function') window.listarPaquetes();
        } catch (error) {
            console.error(error);
            alert(error.message || 'Error de conexión al registrar la entrega.');
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = originalText;
            }
        }
    }

    function buildRotuloHtml(datos) {
        return window.RotuloEcoBike ? `<div id="rotuloPreview"></div>` : '';
    }

    async function renderRotuloToCanvas(datos) {
        if (!window.RotuloEcoBike) {
            throw new Error('RotuloEcoBike no está disponible');
        }
        return window.RotuloEcoBike.renderToCanvas(datos);
    }

    async function descargarGuiasSeleccionadas() {
        const selectedCheckboxes = document.querySelectorAll('.paquete-checkbox:checked');
        if (selectedCheckboxes.length === 0) {
            alert('Selecciona al menos un paquete.');
            return;
        }

        const ids = Array.from(selectedCheckboxes).map(cb => cb.value);
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF('p', 'mm', [100, 100]);
        let first = true;

        for (const id of ids) {
            try {
                const res = await fetch(`${PAQUETES_ADMIN_CONTROLLER}?action=detalle&id=${id}`);
                const response = await res.json();
                const info = response.info;
                if (!info) continue;

                const datos = {
                    guia: info.numero_guia,
                    remitente_nombre: info.remitente || 'EcoBikeMess',
                    tienda_nombre: info.tienda_nombre || info.remitente || 'Tienda',
                    destinatario_nombre: info.destinatario_nombre,
                    destinatario_direccion: info.direccion_destino,
                    destinatario_telefono: info.destinatario_telefono || '',
                    destinatario_observaciones: info.instrucciones_entrega || 'Sin observaciones',
                    contenido: info.descripcion_contenido || '',
                    cambios: info.recoger_cambios ? 'Sí' : 'No',
                    recaudo: info.recaudo_esperado || 0
                };

                const canvas = await renderRotuloToCanvas(datos);
                const imgData = canvas.toDataURL('image/png');
                if (!first) pdf.addPage([100, 100], 'p');
                pdf.addImage(imgData, 'PNG', 0, 0, 100, 100);
                first = false;
            } catch (err) {
                console.error('Error generando guía:', err);
            }
        }

        if (first) {
            alert('No se pudieron generar las guías.');
            return;
        }
        const fecha = new Date().toISOString().slice(0, 10);
        pdf.save(`Guias_${fecha}.pdf`);
    }
});

// --- FUNCIONES GLOBALES (Para los botones de la tabla) ---

// 1. Cargar opciones para los Selects (Clientes y Mensajeros) - AHORA GLOBAL
function cargarFiltros() {
    fetch(`${PAQUETES_ADMIN_CONTROLLER}?action=filtros`)
        .then(response => response.json())
        .then(data => {
            if (data.clientes) {
                todosLosClientes = data.clientes;
            }

            if (data.mensajeros) {
                todosLosMensajeros = data.mensajeros;
                renderizarListaMensajeros(todosLosMensajeros);
            }
        })
        .catch(error => console.error('Error cargando filtros:', error));
}
// Llamar a cargar filtros al inicio
cargarFiltros();

// Función para renderizar la lista de mensajeros en el modal (divs en lugar de options)
function renderizarListaMensajeros(lista) {
    const contenedor = document.getElementById('listaMensajeros');
    if (!contenedor) return;

    if (lista.length === 0) {
        contenedor.innerHTML = '<div class="mensajero-item text-muted">No se encontraron mensajeros</div>';
        return;
    }

    let html = '';
    lista.forEach(m => {
        const tareas = m.tareas_activas || 0;
        const estadoColor = m.estado === 'activo' ? 'green' : 'gray';
        html += `
            <div class="mensajero-item" onclick="seleccionarMensajero(${m.id}, '${m.nombre}')" data-id="${m.id}">
                <div style="font-weight:bold;">${m.nombre}</div>
                <div style="font-size:0.85em; color:#666;">
                    <span style="color:${estadoColor}">? ${m.estado}</span> | Tareas activas: ${tareas}
                </div>
            </div>
        `;
    });
    contenedor.innerHTML = html;
}

// Función para filtrar la lista cuando el usuario escribe
function filtrarListaMensajeros(e) {
    const texto = e.target.value.toLowerCase();
    const filtrados = todosLosMensajeros.filter(m => 
        m.nombre.toLowerCase().includes(texto)
    );
    renderizarListaMensajeros(filtrados);
}

function verDetalle(id, options = {}) {
    const modal = document.getElementById('modalDetalles');
    const container = document.getElementById('detallesPaquete');
    
    if (modal && container) {
        modal.style.display = 'flex'; // Mostrar modal
        container.innerHTML = '<p style="text-align:center">Cargando historial...</p>';

        fetch(`${PAQUETES_ADMIN_CONTROLLER}?action=detalle&id=${id}`)
            .then(async res => {
                const text = await res.text();
                let data;
                try {
                    data = JSON.parse(text);
                } catch (error) {
                    throw new Error(text ? text.slice(0, 250) : 'Respuesta vacia del servidor.');
                }
                if (!res.ok || data.error) {
                    throw new Error(data.error || 'No fue posible cargar el detalle.');
                }
                return data;
            })
            .then(data => {
                const info = data.info;
                const historial = data.historial || [];
                const imagenes = data.imagenes || [];
                const novedades = data.novedades || [];

                if (!info) {
                    const msg = data.error ? `Error: ${data.error}` : 'No se encontró información del paquete.';
                    container.innerHTML = `<p class="text-danger text-center">${msg}</p>`;
                    return;
                }

                if (todosLosMensajeros.length === 0) {
                    cargarFiltros();
                }

                // Formateadores
                const currency = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 });
                
                let badgeClass = 'secondary';
                switch(info.estado) {
                    case 'entregado': badgeClass = 'success'; break;
                    case 'cancelado': badgeClass = 'danger'; break;
                    case 'pendiente': badgeClass = 'warning'; break;
                    case 'en_transito': badgeClass = 'primary'; break;
                    case 'asignado': badgeClass = 'info'; break;
                    case 'devuelto': badgeClass = 'dark'; break;
                }

                const escapeHtml = (value) => {
                    if (value === null || value === undefined) return '';
                    return String(value)
                        .replace(/&/g, '&amp;')
                        .replace(/</g, '&lt;')
                        .replace(/>/g, '&gt;')
                        .replace(/"/g, '&quot;')
                        .replace(/'/g, '&#39;');
                };

                const toInputDateTime = (value) => {
                    if (!value) return '';
                    const cleaned = String(value).replace(' ', 'T');
                    return cleaned.slice(0, 16);
                };

                const toDbDateTime = (value) => {
                    if (!value) return '';
                    const normalized = String(value).replace('T', ' ');
                    return normalized.length === 16 ? `${normalized}:00` : normalized;
                };

                const formatCopiedDateTime = (value) => {
                    if (!value) return '';
                    const normalized = String(value).replace('T', ' ');
                    const [datePart, timePart = ''] = normalized.split(' ');
                    const [year, month, day] = datePart.split('-');
                    if (!year || !month || !day) return normalized;
                    return `${day}/${month}/${year}${timePart ? ` ${timePart.slice(0, 5)}` : ''}`;
                };

                const renderMensajeroOptions = (selectedId) => {
                    let opts = `<option value="">Sin asignar</option>`;
                    todosLosMensajeros.forEach(m => {
                        const sel = String(m.id) === String(selectedId) ? 'selected' : '';
                        opts += `<option value="${m.id}" ${sel}>${escapeHtml(m.nombre)}</option>`;
                    });
                    return opts;
                };

                const renderTipoOptions = (value) => {
                    const base = [
                        { value: 'entrega_simple', label: 'Entrega Simple' },
                        { value: 'contraentrega', label: 'Contraentrega' }
                    ];
                    if (value && !base.find(o => o.value === value)) {
                        base.push({ value, label: value });
                    }
                    return base.map(o => `<option value="${o.value}" ${o.value === value ? 'selected' : ''}>${o.label}</option>`).join('');
                };

                const renderEstadoOptions = (value) => {
                    const estados = [
                        { value: 'pendiente', label: 'Pendiente' },
                        { value: 'asignado', label: 'Asignado' },
                        { value: 'en_transito', label: 'En tránsito' },
                        { value: 'en_ruta', label: 'En ruta' },
                        { value: 'entregado', label: 'Entregado' },
                        { value: 'devuelto', label: 'Devuelto' },
                        { value: 'cancelado', label: 'Cancelado' }
                    ];
                    return estados.map(o => `<option value="${o.value}" ${o.value === value ? 'selected' : ''}>${o.label}</option>`).join('');
                };

                const entregaInfoRegistrada = info.infoEntrega || null;
                const puedeGestionarEntregaInline = String(info.estado || '').toLowerCase() !== 'cancelado';
                const entregaInfo = entregaInfoRegistrada || (puedeGestionarEntregaInline ? {
                    nombreRecibe: '',
                    parentesco: '',
                    documento: '',
                    fecha: '',
                    recaudo: 0,
                    recibioCambios: 0,
                    observaciones: '',
                    fotoPrincipal: '',
                    fotoAdicional: '',
                    fotoPrincipalData: '',
                    fotoAdicionalData: ''
                } : null);
                const usarFlujoEntregaInline = Boolean(entregaInfo);
                const tieneFotoEntregaPrincipal = Boolean(entregaInfo?.fotoPrincipal);
                const tieneFotoEntregaAdicional = Boolean(entregaInfo?.fotoAdicional);
                const cuposFotosEntrega = (tieneFotoEntregaPrincipal ? 0 : 1) + (tieneFotoEntregaAdicional ? 0 : 1);

                const evidenciaItems = [];
                if (entregaInfo) {
                    evidenciaItems.push({
                        tipo: 'entrega',
                        label: 'Entrega principal',
                        ruta: entregaInfo.fotoPrincipal || '',
                        dataUrl: entregaInfo.fotoPrincipalData || '',
                        target: 'entrega_principal',
                        allowDelete: true,
                        empty: !entregaInfo.fotoPrincipal
                    });
                    evidenciaItems.push({
                        tipo: 'entrega',
                        label: 'Entrega adicional',
                        ruta: entregaInfo.fotoAdicional || '',
                        dataUrl: entregaInfo.fotoAdicionalData || '',
                        target: 'entrega_adicional',
                        allowDelete: true,
                        empty: !entregaInfo.fotoAdicional
                    });
                }
                if (info.infoCancelacion && info.infoCancelacion.foto) {
                    evidenciaItems.push({
                        tipo: 'cancelacion',
                        label: 'Cancelación',
                        ruta: info.infoCancelacion.foto,
                        dataUrl: info.infoCancelacion.fotoData || '',
                        target: 'cancelacion',
                        allowDelete: true
                    });
                }

                const cap = (v) => String(v || '').charAt(0).toUpperCase() + String(v || '').slice(1);
                novedades.forEach((n) => {
                    if (n && n.foto_evidencia) {
                        evidenciaItems.push({
                            tipo: n.tipo || 'novedad',
                            label: `${cap(n.tipo)} (${n.fecha_registro || ''})`,
                            ruta: n.foto_evidencia,
                            dataUrl: n.foto_evidencia_data || '',
                            novedadId: n.id,
                            target: 'novedad_principal',
                            allowDelete: false
                        });
                    }
                    if (n && n.foto_adicional) {
                        evidenciaItems.push({
                            tipo: n.tipo || 'novedad',
                            label: `${cap(n.tipo)} adicional (${n.fecha_registro || ''})`,
                            ruta: n.foto_adicional,
                            dataUrl: n.foto_adicional_data || '',
                            novedadId: n.id,
                            target: 'novedad_adicional',
                            allowDelete: false
                        });
                    }
                });

                const extraItems = imagenes.map(img => ({
                    tipo: img.tipo || 'general',
                    label: `Imagen ${img.tipo || 'general'}`,
                    ruta: img.ruta_archivo,
                    dataUrl: img.ruta_archivo_data || '',
                    imageId: img.id
                }));

                const buildImageUrl = (path) => {
                    const raw = String(path || '').trim();
                    if (!raw) return '';
                    if (/^(https?:|data:|blob:)/i.test(raw)) return raw;

                    let normalized = raw.replace(/\\/g, '/');
                    const uploadsIndex = normalized.toLowerCase().lastIndexOf('/uploads/');
                    if (uploadsIndex >= 0) {
                        normalized = normalized.slice(uploadsIndex + 1);
                    }

                    normalized = normalized
                        .replace(/^(\.\.\/)+/, '')
                        .replace(/^(\.\/)+/, '')
                        .replace(/^\/+/, '');

                    if (normalized.toLowerCase().startsWith('uploads/')) {
                        return `../../${normalized}`;
                    }

                    return normalized;
                };

                const buildEvidenceUrl = (item) => {
                    if (item.dataUrl) {
                        return item.dataUrl;
                    }

                    const params = new URLSearchParams({ action: 'imagen_ver' });
                    if (item.imageId) {
                        params.set('image_id', item.imageId);
                        return `${PAQUETES_ADMIN_CONTROLLER}?${params.toString()}`;
                    }
                    if (item.novedadId) {
                        params.set('novedad_id', item.novedadId);
                        params.set('target', item.target || 'novedad_principal');
                        return `${PAQUETES_ADMIN_CONTROLLER}?${params.toString()}`;
                    }
                    if (item.target) {
                        params.set('paquete_id', info.paquete_id || id);
                        params.set('target', item.target);
                        return `${PAQUETES_ADMIN_CONTROLLER}?${params.toString()}`;
                    }
                    return buildImageUrl(item.ruta || item.ruta_archivo);
                };

                const renderEvidenciaCard = (item) => {
                    const rutaRaw = item.ruta || item.ruta_archivo;
                    const hasImage = Boolean(rutaRaw);
                    const fullPath = hasImage ? buildEvidenceUrl(item) : '';
                    const safeFullPath = escapeHtml(fullPath);

                    const blockEmptyEntregaAction = usarFlujoEntregaInline && item.empty && !hasImage;
                    const canDelete = !blockEmptyEntregaAction && (item.allowDelete !== false) && (item.imageId || item.target);
                    const deleteAttrs = item.imageId
                        ? `data-action="eliminar-imagen" data-image-id="${item.imageId}"`
                        : (item.target ? `data-action="eliminar-imagen" data-target="${item.target}"` : '');

                    const replaceInput = item.target && !blockEmptyEntregaAction ? `
                        <label class="btn btn-sm btn-secondary">
                            Reemplazar
                            <input type="file" class="input-reemplazar" data-target="${item.target}" data-paquete-id="${info.paquete_id}" accept="image/*" hidden>
                        </label>
                    ` : '';

                    const deleteButton = canDelete
                        ? `<button type="button" class="btn btn-sm btn-danger" ${deleteAttrs}>Eliminar</button>`
                        : '';

                    const actions = (replaceInput || deleteButton) ? `
                        <div class="evidencia-actions">
                            ${replaceInput}
                            ${deleteButton}
                        </div>
                    ` : '';
                    return `
                        <div class="evidencia-card">
                            ${hasImage ? `
                                <a href="${safeFullPath}" class="js-image-lightbox" data-lightbox-src="${safeFullPath}" data-lightbox-alt="${escapeHtml(item.label)}" aria-label="${escapeHtml(item.label)}">
                                    <img src="${safeFullPath}" alt="${escapeHtml(item.label)}" loading="lazy">
                                </a>
                            ` : `
                                <div style="height: 180px; display:flex; align-items:center; justify-content:center; background:#f8f9fb; color:#7a8699; border:1px dashed #cbd5e1; border-radius:10px; text-align:center; padding:12px;">
                                    Sin imagen cargada
                                </div>
                            `}
                            <div class="evidencia-meta">
                                <span>${escapeHtml(item.label)}</span>
                                <span class="badge badge-secondary">${escapeHtml(item.tipo)}</span>
                            </div>
                            ${actions}
                        </div>
                    `;
                };

                const aplazados = novedades.filter(n => (n?.tipo || '').toLowerCase() === 'aplazado');
                const cancelaciones = novedades.filter(n => (n?.tipo || '').toLowerCase() === 'cancelado');

                const renderNovedadFotos = (n) => {
                    const fotos = [];
                    if (n?.foto_evidencia) fotos.push({ ruta: n.foto_evidencia, dataUrl: n.foto_evidencia_data || '', label: 'Evidencia', target: 'novedad_principal' });
                    if (n?.foto_adicional) fotos.push({ ruta: n.foto_adicional, dataUrl: n.foto_adicional_data || '', label: 'Adicional', target: 'novedad_adicional' });
                    if (fotos.length === 0) return '<span class="text-muted">Sin fotos</span>';

                    return fotos.map(f => {
                        const fullPath = f.dataUrl || (n?.id
                            ? `${PAQUETES_ADMIN_CONTROLLER}?action=imagen_ver&novedad_id=${encodeURIComponent(n.id)}&target=${encodeURIComponent(f.target)}`
                            : buildImageUrl(f.ruta));
                        const safeFullPath = escapeHtml(fullPath);
                        const alt = `${cap(n.tipo)} - ${f.label}`;
                        return `
                            <a href="${safeFullPath}" class="js-image-lightbox" data-lightbox-src="${safeFullPath}" data-lightbox-alt="${escapeHtml(alt)}" aria-label="${escapeHtml(alt)}" style="display:inline-block;width:120px;height:120px;border:1px solid #ddd;border-radius:10px;overflow:hidden;margin-right:10px;">
                                <img src="${safeFullPath}" alt="${escapeHtml(alt)}" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;">
                            </a>
                        `;
                    }).join('');
                };

                const renderNovedadesSection = (title, items) => {
                    if (!items || items.length === 0) return '';
                    return `
                        <div class="detalle-section" style="margin-top: 20px;">
                            <h3>${title}</h3>
                            <div style="display:flex;flex-direction:column;gap:12px;">
                                ${items.map(n => `
                                    <div style="border:1px solid #e5e7eb;border-radius:12px;padding:12px;background:#fff;">
                                        <div class="text-muted small">${escapeHtml(n.fecha_registro || '')}</div>
                                        <p style="margin:6px 0 0;font-size:0.95em;">${escapeHtml(n.descripcion || '')}</p>
                                        <small class="text-muted">Mensajero: ${escapeHtml(n.mensajero || 'Sin información')}</small>
                                        <div style="margin-top:10px;">
                                            ${renderNovedadFotos(n)}
                                        </div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    `;
                };

                const yesNoLabel = (value) => (Number(value) === 1 || String(value).toLowerCase() === '1' ? 'Sí' : 'No');
                const yesNoOptions = (value) => {
                    const normalized = Number(value) === 1 || String(value).toLowerCase() === '1' ? '1' : '0';
                    return `
                        <option value="1" ${normalized === '1' ? 'selected' : ''}>Si</option>
                        <option value="0" ${normalized === '0' ? 'selected' : ''}>No</option>
                    `;
                };
                const envioDestinatarioOptions = (value) => {
                    const normalized = String(value || 'no').toLowerCase() === 'si' ? 'si' : 'no';
                    return `
                        <option value="si" ${normalized === 'si' ? 'selected' : ''}>Si</option>
                        <option value="no" ${normalized === 'no' ? 'selected' : ''}>No</option>
                    `;
                };
                const dimensionesOpcionesAdmin = [
                    { value: '', label: 'Seleccionar tamaño...', recargo: 0 },
                    { value: 'Menor o igual a 20 x 20 cm', label: 'Menor o igual a 20 x 20 cm', recargo: 0 },
                    { value: 'Entre 21x21 y 30x30 cm', label: 'Entre 21x21 y 30x30 cm (+$2.000)', recargo: 2000 },
                    { value: 'Entre 31x31 y 35x35 cm', label: 'Entre 31x31 y 35x35 cm (+$4.000)', recargo: 4000 },
                    { value: 'Entre 36x36 y 40x40 cm', label: 'Entre 36x36 y 40x40 cm (+$7.000)', recargo: 7000 },
                    { value: 'Entre 41x41 y 45x45 cm', label: 'Entre 41x41 y 45x45 cm (+$10.000)', recargo: 10000 },
                    { value: 'Entre 46x46 y 49x49 cm', label: 'Entre 46x46 y 49x49 cm (+$12.000)', recargo: 12000 },
                    { value: 'Igual o mayor a 50 x 50 cm', label: 'Igual o mayor a 50 x 50 cm (Notificar)', recargo: 0, notificar: true }
                ];
                const normalizarDimensionDetalle = (value) => {
                    const raw = String(value || '').trim();
                    const normalized = raw.toLowerCase();
                    const map = {
                        '0': 'Menor o igual a 20 x 20 cm',
                        '2000': 'Entre 21x21 y 30x30 cm',
                        '4000': 'Entre 31x31 y 35x35 cm',
                        '7000': 'Entre 36x36 y 40x40 cm',
                        '10000': 'Entre 41x41 y 45x45 cm',
                        '12000': 'Entre 46x46 y 49x49 cm',
                        'notificar': 'Igual o mayor a 50 x 50 cm',
                        'menor o igual a 20x20 cm': 'Menor o igual a 20 x 20 cm',
                        'menor o igual a 20 x 20 cm': 'Menor o igual a 20 x 20 cm',
                        'entre 21x21 y 30x30 cm': 'Entre 21x21 y 30x30 cm',
                        'entre 31x31 y 35x35 cm': 'Entre 31x31 y 35x35 cm',
                        'entre 36x36 y 40x40 cm': 'Entre 36x36 y 40x40 cm',
                        'entre 41x41 y 45x45 cm': 'Entre 41x41 y 45x45 cm',
                        'entre 46x46 y 49x49 cm': 'Entre 46x46 y 49x49 cm',
                        'igual o mayor a 50 x 50 cm': 'Igual o mayor a 50 x 50 cm',
                        'igual o mayor a 50 x 50 cm (notificar)': 'Igual o mayor a 50 x 50 cm'
                    };
                    return map[normalized] || raw;
                };
                const dimensionOptions = (value) => {
                    const selected = normalizarDimensionDetalle(value);
                    return dimensionesOpcionesAdmin.map(option => `
                        <option
                            value="${escapeHtml(option.value)}"
                            data-recargo="${option.recargo}"
                            data-notificar="${option.notificar ? '1' : '0'}"
                            ${option.value === selected ? 'selected' : ''}
                        >${escapeHtml(option.label)}</option>
                    `).join('');
                };

                const remitenteOptions = (Array.isArray(todosLosClientes) ? todosLosClientes : [])
                    .map(cliente => `<option value="${escapeHtml(cliente.nombre || '')}"></option>`)
                    .join('');

                let html = `
                    <form id="formEditarDetalles" data-paquete-id="${info.paquete_id}">
                        <div class="detalle-section">
                            <h3>?? Información del Paquete</h3>
                            <div class="detalle-grid">
                                <div class="detalle-item">
                                    <div class="detalle-label">Número de Guía</div>
                                    <input class="form-control" name="numero_guia" value="${escapeHtml(info.numero_guia)}">
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Estado Actual</div>
                                    <select class="form-control" name="estado">
                                        ${renderEstadoOptions(info.estado)}
                                    </select>
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Fecha de Ingreso</div>
                                    <input class="form-control" type="datetime-local" name="fecha_creacion" value="${escapeHtml(toInputDateTime(info.fecha_creacion))}">
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Remitente</div>
                                    <input class="form-control" name="remitente_nombre" list="clientesRemitenteList" value="${escapeHtml(info.remitente_editable || info.remitente || '')}" placeholder="Escribe para buscar tienda o cliente">
                                    <datalist id="clientesRemitenteList">
                                        ${remitenteOptions}
                                    </datalist>
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Destinatario</div>
                                    <input class="form-control" name="destinatario_nombre" value="${escapeHtml(info.destinatario_nombre || '')}">
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Teléfono Destinatario</div>
                                    <input class="form-control" name="destinatario_telefono" value="${escapeHtml(info.destinatario_telefono || '')}">
                                </div>
                                <div class="detalle-item" style="grid-column: span 2;">
                                    <div class="detalle-label">Dirección de Entrega</div>
                                    <textarea class="form-control" name="direccion_destino" rows="2">${escapeHtml(info.direccion_destino || '')}</textarea>
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Mensajero Recolección</div>
                                    ${renderMensajeroSearchSelect({
                                        inputId: 'detalleMensajeroRecoleccionInput',
                                        hiddenId: 'detalleMensajeroRecoleccionId',
                                        optionsId: 'detalleMensajeroRecoleccionOpciones',
                                        fieldName: 'mensajero_recoleccion_id',
                                        selectedId: info.mensajero_recoleccion_id
                                    })}
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Mensajero Entrega</div>
                                    ${renderMensajeroSearchSelect({
                                        inputId: 'detalleMensajeroEntregaInput',
                                        hiddenId: 'detalleMensajeroEntregaId',
                                        optionsId: 'detalleMensajeroEntregaOpciones',
                                        fieldName: 'mensajero_id',
                                        selectedId: info.mensajero_id
                                    })}
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Tipo de Paquete</div>
                                    <select class="form-control" name="tipo_servicio">
                                        ${renderTipoOptions(info.tipo_paquete)}
                                    </select>
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Contenido</div>
                                    <input class="form-control" name="descripcion_contenido" value="${escapeHtml(info.descripcion_contenido || '')}">
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Costo Envío</div>
                                    <input class="form-control" type="text" inputmode="numeric" name="costo_envio" value="${escapeHtml(formatearMilesDetallePaquete(info.costo_envio || 0))}">
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Pago Mensajero</div>
                                    <input class="form-control" type="text" inputmode="numeric" name="valor_pago_mensajero" value="${escapeHtml(formatearMilesDetallePaquete(info.valor_pago_mensajero ?? 7000))}">
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Valor a Recaudar</div>
                                    <input class="form-control" type="number" name="recaudo_esperado" step="0.01" min="0" value="${escapeHtml(info.recaudo_esperado || 0)}">
                                </div>
                                <div class="detalle-item" style="grid-column: span 2;">
                                    <div class="detalle-label">Instrucciones / Observaciones</div>
                                    <textarea class="form-control" name="instrucciones_entrega" rows="2">${escapeHtml(info.instrucciones_entrega || '')}</textarea>
                                </div>
                            </div>
                        </div>

                        <div class="detalle-section" style="margin-top: 20px;">
                            <h3>? Adicionales</h3>
                            <div class="detalle-grid">
                                <div class="detalle-item">
                                    <div class="detalle-label">Dimensión escogida</div>
                                    <select class="form-control" name="dimensiones">
                                        ${dimensionOptions(info.dimensiones)}
                                    </select>
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Entrega el mismo día</div>
                                    <select class="form-control" name="envio_mismo_dia">
                                        ${yesNoOptions(info.envio_mismo_dia)}
                                    </select>
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Entrega en otra zona</div>
                                    <select class="form-control" name="zona_periferica">
                                        ${yesNoOptions(info.zona_periferica)}
                                    </select>
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Recoger cambios</div>
                                    <select class="form-control" name="recoger_cambios">
                                        ${yesNoOptions(info.recoger_cambios)}
                                    </select>
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Embalaje</div>
                                    <select class="form-control" name="embalaje">
                                        ${yesNoOptions(info.embalaje)}
                                    </select>
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Sumar envío al recaudo</div>
                                    <select class="form-control" name="envio_destinatario">
                                        ${envioDestinatarioOptions(info.envio_destinatario)}
                                    </select>
                                </div>
                            </div>
                        </div>

                        ${entregaInfo ? `
                        <div class="detalle-section" style="margin-top: 20px; background-color: #f8fff9; border: 1px solid #c3e6cb;">
                            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                                <h3 style="color: #155724; margin:0;">? Detalles de la Entrega</h3>
                                <button type="button" class="btn btn-secondary btn-sm" id="btnCopiarInfoEntrega">Copiar informacion</button>
                            </div>
                            <div class="detalle-grid">
                                <div class="detalle-item">
                                    <div class="detalle-label">Recibido por</div>
                                    <input class="form-control" name="entrega_nombre_receptor" value="${escapeHtml(entregaInfo.nombreRecibe || '')}">
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Parentesco/Cargo</div>
                                    <input class="form-control" name="entrega_parentesco" value="${escapeHtml(entregaInfo.parentesco || '')}">
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Documento</div>
                                    <input class="form-control" name="entrega_documento" value="${escapeHtml(entregaInfo.documento || '')}">
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Fecha Entrega</div>
                                    <input class="form-control" type="datetime-local" name="entrega_fecha" value="${escapeHtml(toInputDateTime(entregaInfo.fecha || ''))}">
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Total recaudado</div>
                                    <input class="form-control" type="number" name="entrega_recaudo_real" step="0.01" min="0" value="${escapeHtml(entregaInfo.recaudo || 0)}">
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Cambios recogidos</div>
                                    <select class="form-control" name="entrega_recibio_cambios">
                                        <option value="0" ${Number(entregaInfo.recibioCambios || 0) === 0 ? 'selected' : ''}>No</option>
                                        <option value="1" ${Number(entregaInfo.recibioCambios || 0) === 1 ? 'selected' : ''}>Sí</option>
                                    </select>
                                </div>
                                <div class="detalle-item" style="grid-column: span 2;">
                                    <div class="detalle-label">Observaciones de Entrega</div>
                                    <textarea class="form-control" name="entrega_observaciones" rows="2">${escapeHtml(entregaInfo.observaciones || '')}</textarea>
                                </div>
                            </div>
                        </div>
                        ` : ''}

                        ${info.infoCancelacion ? `
                        <div class="detalle-section" style="margin-top: 20px; background-color: #fff5f5; border: 1px solid #f5c2c7;">
                            <h3 style="color: #b02a37;">? Detalles de Cancelación</h3>
                            <div class="detalle-grid">
                                <div class="detalle-item">
                                    <div class="detalle-label">Motivo</div>
                                    <textarea class="form-control" name="cancelacion_motivo" rows="2">${escapeHtml(info.infoCancelacion.motivo || '')}</textarea>
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Fecha</div>
                                    <div class="detalle-value">${escapeHtml(info.infoCancelacion.fecha || 'Sin información.')}</div>
                                </div>
                                <div class="detalle-item">
                                    <div class="detalle-label">Mensajero</div>
                                    <div class="detalle-value">${escapeHtml(info.infoCancelacion.mensajero || 'Sin información.')}</div>
                                </div>
                            </div>
                        </div>
                        ` : ''}

                        ${renderNovedadesSection('? Historial de Aplazamientos', aplazados)}
                        ${renderNovedadesSection('?? Historial de Cancelaciones', cancelaciones)}

                        <div class="detalle-section" style="margin-top: 20px;">
                            <h3>Evidencias e Imagenes</h3>
                            <div class="evidencia-grid">
                                ${evidenciaItems.map(renderEvidenciaCard).join('')}
                                ${extraItems.map(renderEvidenciaCard).join('')}
                                ${evidenciaItems.length === 0 && extraItems.length === 0 ? '<p class="text-muted">No hay imágenes registradas.</p>' : ''}
                            </div>
                            <div class="evidencia-upload">
                                <select class="form-control" id="tipoImagenNueva">
                                    <option value="general">General</option>
                                    <option value="entrega">Entrega</option>
                                    <option value="cancelacion">Cancelación</option>
                                    <option value="recoleccion">Recolección</option>
                                </select>
                                <input class="form-control" type="file" id="imagenesNueva" multiple accept="image/*">
                                <div id="previewImagenCierre" class="preview-imagen-cierre" style="display:none;"></div>
                                <button type="button" class="btn btn-primary" id="btnSubirImagenes">Subir imágenes</button>
                            </div>
                        </div>

                        <div class="form-actions">
                            <button type="submit" class="btn btn-success">Guardar cambios</button>
                        </div>
                    </form>

                    <div class="detalle-section" style="margin-top: 20px;">
                        <h3>?? Historial de Movimientos</h3>
                        <div class="timeline-container" style="max-height: 300px; overflow-y: auto; padding-right: 10px;">
                `;

                if (historial.length === 0) {
                    html += '<p style="text-align:center; color: #999;">No hay historial registrado para este paquete.</p>';
                } else {
                    historial.forEach(item => {
                        html += `
                            <div class="timeline-item" style="border-left: 2px solid #ddd; padding-left: 15px; margin-bottom: 15px; position: relative;">
                                <div style="position: absolute; left: -21px; top: 0; width: 12px; height: 12px; border-radius: 50%; background: #667eea; border: 2px solid white;"></div>
                                <div class="text-muted small">${item.fecha}</div>
                                <strong>${item.estado.toUpperCase()}</strong>
                                <p class="mb-0" style="font-size: 0.9em;">${item.descripcion || ''}</p>
                                <small class="text-muted">Usuario: ${item.usuario || 'Sistema'}</small>
                            </div>
                        `;
                    });
                }
                html += '</div></div>';
                container.innerHTML = html;
                configurarBuscadoresMensajeroDetalle();

                const form = document.getElementById('formEditarDetalles');
                if (form) {
                    let guardandoCambios = false;
                    configurarEnterAvanzaDetallePaquete(form);
                    configurarCampoMilesDetallePaquete(form.querySelector('input[name="costo_envio"]'));
                    configurarCampoMilesDetallePaquete(form.querySelector('input[name="valor_pago_mensajero"]'));

                    const recalcularCostoDetalleAdmin = () => {
                        const dimensionSelect = form.querySelector('select[name="dimensiones"]');
                        const selectedDimension = dimensionSelect?.selectedOptions?.[0] || null;
                        if (selectedDimension?.dataset.notificar === '1') {
                            alert('Para paquetes de 50 x 50 cm o más se debe confirmar el costo manualmente.');
                            dimensionSelect.value = normalizarDimensionDetalle(info.dimensiones || '');
                            return;
                        }

                        const costoInput = form.querySelector('input[name="costo_envio"]');
                        const tipoServicio = String(form.querySelector('[name="tipo_servicio"]')?.value || '').toLowerCase();
                        const recaudo = parseFloat(form.querySelector('input[name="recaudo_esperado"]')?.value || '0') || 0;
                        const tieneRecaudo = tipoServicio === 'contraentrega' || recaudo > 0;
                        const recargoRecaudo = tieneRecaudo
                            ? 3000 + Math.max(0, Math.floor((recaudo - 300000) / 100000) * 1000)
                            : 0;
                        const total = 8000
                            + (parseInt(selectedDimension?.dataset.recargo || '0', 10) || 0)
                            + (Number(form.querySelector('select[name="envio_mismo_dia"]')?.value || 0) === 1 ? 2000 : 0)
                            + (Number(form.querySelector('select[name="zona_periferica"]')?.value || 0) === 1 ? 4000 : 0)
                            + (Number(form.querySelector('select[name="recoger_cambios"]')?.value || 0) === 1 ? 5000 : 0)
                            + (Number(form.querySelector('select[name="embalaje"]')?.value || 0) === 1 ? 1000 : 0)
                            + recargoRecaudo;

                        if (costoInput) {
                            costoInput.value = formatearMilesDetallePaquete(total);
                        }
                    };

                    form.querySelectorAll([
                        'select[name="dimensiones"]',
                        'select[name="envio_mismo_dia"]',
                        'select[name="zona_periferica"]',
                        'select[name="recoger_cambios"]',
                        'select[name="embalaje"]',
                        'select[name="tipo_servicio"]',
                        'input[name="recaudo_esperado"]'
                    ].join(',')).forEach((field) => {
                        field.addEventListener('change', recalcularCostoDetalleAdmin);
                        field.addEventListener('input', recalcularCostoDetalleAdmin);
                    });

                    let pendingEntregaFiles = [];
                    if (usarFlujoEntregaInline) {
                        const tipoImagenNueva = document.getElementById('tipoImagenNueva');
                        const btnSubirImagenes = document.getElementById('btnSubirImagenes');
                        const inputImagenes = document.getElementById('imagenesNueva');
                        const previewImagenCierre = document.getElementById('previewImagenCierre');
                        const limpiarPreviewImagenCierre = () => {
                            if (!previewImagenCierre) return;
                            const urls = String(previewImagenCierre.dataset.objectUrls || '')
                                .split('|')
                                .filter(Boolean);
                            urls.forEach((url) => URL.revokeObjectURL(url));
                            delete previewImagenCierre.dataset.objectUrls;
                            previewImagenCierre.style.display = 'none';
                            previewImagenCierre.innerHTML = '';
                        };
                        const renderPreviewImagenCierre = () => {
                            if (!previewImagenCierre) return;
                            limpiarPreviewImagenCierre();

                            if (pendingEntregaFiles.length === 0) {
                                return;
                            }

                            const objectUrls = pendingEntregaFiles.map((file) => URL.createObjectURL(file));
                            previewImagenCierre.dataset.objectUrls = objectUrls.join('|');
                            previewImagenCierre.style.display = 'flex';
                            previewImagenCierre.innerHTML = pendingEntregaFiles.map((file, index) => `
                                <div class="preview-imagen-cierre-item">
                                    <img src="${objectUrls[index]}" alt="Vista previa de evidencia ${index + 1}">
                                    <div>
                                        <strong>${escapeHtml(file.name)}</strong>
                                        <span>${(file.size / 1024).toFixed(1)} KB</span>
                                    </div>
                                </div>
                            `).join('');
                        };

                        if (tipoImagenNueva) {
                            tipoImagenNueva.value = 'entrega';
                            tipoImagenNueva.disabled = true;
                        }
                        if (btnSubirImagenes) {
                            btnSubirImagenes.style.display = 'none';
                        }
                        if (inputImagenes) {
                            inputImagenes.multiple = cuposFotosEntrega > 1;
                            inputImagenes.disabled = cuposFotosEntrega === 0;
                            inputImagenes.insertAdjacentHTML('afterend', `<small class="text-muted" style="display:block;margin-top:6px;">Selecciona hasta ${Math.max(cuposFotosEntrega, 1)} foto(s) de evidencia de entrega. Se subiran automaticamente al guardar ${options.modoCierre ? 'el cierre' : 'los cambios'}.</small>`);
                            inputImagenes.addEventListener('change', () => {
                                if (!previewImagenCierre) return;
                                const nuevasFotos = Array.from(inputImagenes.files || []);
                                if (nuevasFotos.length === 0) {
                                    return;
                                }

                                if (pendingEntregaFiles.length + nuevasFotos.length > cuposFotosEntrega) {
                                    alert(`Solo puedes cargar ${cuposFotosEntrega} foto(s) de entrega en este pedido.`);
                                    inputImagenes.value = '';
                                    return;
                                }

                                pendingEntregaFiles = pendingEntregaFiles.concat(nuevasFotos);
                                inputImagenes.value = '';
                                renderPreviewImagenCierre();
                            });
                        }
                    }

                    if (options.modoCierre) {
                        const estadoSelect = form.querySelector('select[name="estado"]');
                        const fechaEntregaInput = form.querySelector('input[name="entrega_fecha"]');
                        const receptorInput = form.querySelector('input[name="entrega_nombre_receptor"]');
                        const guardarBtn = form.querySelector('button[type="submit"]');

                        if (estadoSelect) {
                            estadoSelect.value = 'entregado';
                        }

                        if (fechaEntregaInput && !fechaEntregaInput.value) {
                            const now = new Date();
                            const tzOffset = now.getTimezoneOffset() * 60000;
                            fechaEntregaInput.value = new Date(now.getTime() - tzOffset).toISOString().slice(0, 16);
                        }

                        form.querySelector('.detalle-section[style*="#f8fff9"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        receptorInput?.focus();

                        if (guardarBtn) {
                            guardarBtn.textContent = 'Finalizar servicio';
                        }
                    }

                    form.addEventListener('submit', async (e) => {
                        e.preventDefault();
                        if (guardandoCambios) return;

                        guardandoCambios = true;
                        const submitBtn = form.querySelector('button[type="submit"]');
                        const originalSubmitText = submitBtn ? submitBtn.textContent : '';
                        if (submitBtn) {
                            submitBtn.disabled = true;
                            submitBtn.textContent = 'Guardando...';
                        }

                        const formData = new FormData(form);
                        const imagenesEntrega = usarFlujoEntregaInline
                            ? pendingEntregaFiles
                            : [];
                        if (imagenesEntrega.length > cuposFotosEntrega) {
                            alert(`Solo puedes cargar ${cuposFotosEntrega} foto(s) de entrega en este pedido.`);
                            guardandoCambios = false;
                            if (submitBtn) {
                                submitBtn.disabled = false;
                                submitBtn.textContent = originalSubmitText;
                            }
                            return;
                        }
                        if (options.modoCierre && !tieneFotoEntregaPrincipal && imagenesEntrega.length === 0) {
                            alert('Selecciona una imagen de evidencia para finalizar el cierre.');
                            guardandoCambios = false;
                            if (submitBtn) {
                                submitBtn.disabled = false;
                                submitBtn.textContent = originalSubmitText;
                            }
                            return;
                        }
                        if (options.modoCierre) {
                            const nombreReceptor = String(formData.get('entrega_nombre_receptor') || '').trim();
                            const documentoReceptor = String(formData.get('entrega_documento') || '').trim();
                            const fechaEntrega = String(formData.get('entrega_fecha') || '').trim();
                            const mensajeroEntrega = String(formData.get('mensajero_id') || '').trim();
                            if (!mensajeroEntrega) {
                                alert('Selecciona el mensajero de entrega para finalizar el servicio.');
                                guardandoCambios = false;
                                if (submitBtn) {
                                    submitBtn.disabled = false;
                                    submitBtn.textContent = originalSubmitText;
                                }
                                return;
                            }
                            if (!nombreReceptor || !documentoReceptor || !fechaEntrega) {
                                alert('Completa recibido por, documento y fecha de entrega para finalizar el servicio.');
                                guardandoCambios = false;
                                if (submitBtn) {
                                    submitBtn.disabled = false;
                                    submitBtn.textContent = originalSubmitText;
                                }
                                return;
                            }
                        }

                        const payload = {
                            paquete_id: id,
                            numero_guia: formData.get('numero_guia') || '',
                            estado: options.modoCierre ? 'entregado' : (formData.get('estado') || ''),
                            fecha_creacion: toDbDateTime(formData.get('fecha_creacion') || ''),
                            remitente_nombre: formData.get('remitente_nombre') || '',
                            destinatario_nombre: formData.get('destinatario_nombre') || '',
                            destinatario_telefono: formData.get('destinatario_telefono') || '',
                            direccion_destino: formData.get('direccion_destino') || '',
                            tipo_servicio: formData.get('tipo_servicio') || '',
                            descripcion_contenido: formData.get('descripcion_contenido') || '',
                            costo_envio: parsearMilesDetallePaquete(formData.get('costo_envio')),
                            valor_pago_mensajero: parsearMilesDetallePaquete(formData.get('valor_pago_mensajero') || '7000'),
                            recaudo_esperado: parseFloat(formData.get('recaudo_esperado') || '0'),
                            instrucciones_entrega: formData.get('instrucciones_entrega') || '',
                            mensajero_id: formData.get('mensajero_id') || '',
                            mensajero_recoleccion_id: formData.get('mensajero_recoleccion_id') || '',
                            dimensiones: formData.get('dimensiones') || '',
                            envio_mismo_dia: parseInt(formData.get('envio_mismo_dia') || '0', 10) === 1 ? 1 : 0,
                            zona_periferica: parseInt(formData.get('zona_periferica') || '0', 10) === 1 ? 1 : 0,
                            recoger_cambios: parseInt(formData.get('recoger_cambios') || '0', 10) === 1 ? 1 : 0,
                            embalaje: parseInt(formData.get('embalaje') || '0', 10) === 1 ? 1 : 0,
                            envio_destinatario: formData.get('envio_destinatario') === 'si' ? 'si' : 'no'
                        };

                        const entregaFieldsPresent = formData.get('entrega_nombre_receptor') !== null;
                        const entregaTieneDatos = entregaFieldsPresent && (
                            String(formData.get('entrega_nombre_receptor') || '').trim() !== '' ||
                            String(formData.get('entrega_parentesco') || '').trim() !== '' ||
                            String(formData.get('entrega_documento') || '').trim() !== '' ||
                            String(formData.get('entrega_fecha') || '').trim() !== '' ||
                            String(formData.get('entrega_observaciones') || '').trim() !== '' ||
                            parseFloat(formData.get('entrega_recaudo_real') || '0') > 0 ||
                            parseInt(formData.get('entrega_recibio_cambios') || '0', 10) === 1 ||
                            imagenesEntrega.length > 0
                        );

                        if (entregaFieldsPresent && (options.modoCierre || entregaInfoRegistrada || entregaTieneDatos)) {
                            payload.entrega = {
                                nombre_receptor: formData.get('entrega_nombre_receptor') || '',
                                parentesco_cargo: formData.get('entrega_parentesco') || '',
                                documento_receptor: formData.get('entrega_documento') || '',
                                fecha_entrega: toDbDateTime(formData.get('entrega_fecha') || ''),
                                observaciones: formData.get('entrega_observaciones') || '',
                                recaudo_real: parseFloat(formData.get('entrega_recaudo_real') || '0'),
                                recibio_cambios: parseInt(formData.get('entrega_recibio_cambios') || '0', 10) === 1 ? 1 : 0
                            };
                        }

                        if (formData.get('cancelacion_motivo') !== null) {
                            payload.cancelacion = {
                                descripcion: formData.get('cancelacion_motivo') || ''
                            };
                        }

                        try {
                            const resp = await fetch(`${PAQUETES_ADMIN_CONTROLLER}?action=actualizar`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify(payload)
                            });
                            const result = await resp.json();
                            if (result.success) {
                                let uploadError = '';
                                if (imagenesEntrega.length > 0) {
                                    const fdImagenes = new FormData();
                                    fdImagenes.append('paquete_id', id);
                                    fdImagenes.append('tipo', 'entrega');
                                    imagenesEntrega.forEach(file => fdImagenes.append('imagenes[]', file));

                                    try {
                                        const respImagenes = await fetch(`${PAQUETES_ADMIN_CONTROLLER}?action=imagen_subir`, {
                                            method: 'POST',
                                            body: fdImagenes
                                        });
                                        const resultImagenes = await respImagenes.json();
                                        if (!resultImagenes.success) {
                                            uploadError = resultImagenes.error || 'No se pudo subir la evidencia.';
                                        }
                                    } catch (uploadErr) {
                                        console.error(uploadErr);
                                        uploadError = 'No se pudo subir la evidencia por un error de conexion.';
                                    }
                                }

                                if (uploadError) {
                                    alert((options.modoCierre ? 'El paquete quedo entregado' : 'Los cambios se guardaron') + ', pero falta revisar la evidencia: ' + uploadError);
                                } else {
                                    alert(options.modoCierre ? 'Servicio finalizado correctamente' : 'Cambios guardados correctamente');
                                }
                                verDetalle(id);
                                if (typeof window.listarPaquetes === 'function') window.listarPaquetes();
                            } else {
                                alert('Error al guardar: ' + (result.error || 'Desconocido'));
                            }
                        } catch (err) {
                            console.error(err);
                            alert('Error de conexión al guardar cambios');
                        } finally {
                            guardandoCambios = false;
                            if (submitBtn) {
                                submitBtn.disabled = false;
                                submitBtn.textContent = originalSubmitText;
                            }
                        }
                    });
                }

                const btnSubir = document.getElementById('btnSubirImagenes');
                const btnCopiarInfoEntrega = document.getElementById('btnCopiarInfoEntrega');
                if (btnCopiarInfoEntrega && form) {
                    btnCopiarInfoEntrega.addEventListener('click', async () => {
                        const getValue = (selector) => String(form.querySelector(selector)?.value || '').trim();
                        const texto = [
                            'Detalles de la entrega',
                            `Recibido por: ${getValue('[name="entrega_nombre_receptor"]') || 'Sin informacion'}`,
                            `Parentesco/Cargo: ${getValue('[name="entrega_parentesco"]') || 'Sin informacion'}`,
                            `Documento: ${getValue('[name="entrega_documento"]') || 'Sin informacion'}`,
                            `Fecha entrega: ${formatCopiedDateTime(getValue('[name="entrega_fecha"]')) || 'Sin informacion'}`,
                            `Total recaudado: ${getValue('[name="entrega_recaudo_real"]') || '0'}`,
                            `Cambios recogidos: ${getValue('[name="entrega_recibio_cambios"]') === '1' ? 'Si' : 'No'}`,
                            `Observaciones: ${getValue('[name="entrega_observaciones"]') || 'Sin observaciones'}`
                        ].join('\n');

                        try {
                            if (navigator.clipboard?.writeText) {
                                await navigator.clipboard.writeText(texto);
                            } else {
                                const textarea = document.createElement('textarea');
                                textarea.value = texto;
                                textarea.style.position = 'fixed';
                                textarea.style.opacity = '0';
                                document.body.appendChild(textarea);
                                textarea.select();
                                document.execCommand('copy');
                                textarea.remove();
                            }
                            const originalText = btnCopiarInfoEntrega.textContent;
                            btnCopiarInfoEntrega.textContent = 'Copiado';
                            setTimeout(() => {
                                btnCopiarInfoEntrega.textContent = originalText;
                            }, 1800);
                        } catch (error) {
                            alert('No se pudo copiar la informacion.');
                        }
                    });
                }

                if (btnSubir) {
                    btnSubir.addEventListener('click', async () => {
                        const tipo = document.getElementById('tipoImagenNueva').value;
                        const inputFiles = document.getElementById('imagenesNueva');
                        if (!inputFiles || !inputFiles.files || inputFiles.files.length === 0) {
                            if (inputFiles) inputFiles.click();
                            alert('Selecciona una o más imágenes');
                            return;
                        }
                        const fd = new FormData();
                        fd.append('paquete_id', id);
                        fd.append('tipo', tipo);
                        Array.from(inputFiles.files).forEach(file => fd.append('imagenes[]', file));
                        try {
                            const resp = await fetch(`${PAQUETES_ADMIN_CONTROLLER}?action=imagen_subir`, {
                                method: 'POST',
                                body: fd
                            });
                            const result = await resp.json();
                            if (result.success) {
                                alert('Imágenes subidas');
                                verDetalle(id);
                            } else {
                                alert('Error al subir: ' + (result.error || 'Desconocido'));
                            }
                        } catch (err) {
                            console.error(err);
                            alert('Error al subir imágenes');
                        }
                    });
                }

                container.querySelectorAll('[data-action="eliminar-imagen"]').forEach(btn => {
                    btn.addEventListener('click', async (event) => {
                        event.preventDefault();
                        if (!confirm('¿Eliminar esta imagen?')) return;
                        const imageId = btn.getAttribute('data-image-id');
                        const target = btn.getAttribute('data-target');
                        const payload = { paquete_id: id };
                        if (imageId) payload.image_id = imageId;
                        if (target) payload.target = target;
                        try {
                            const resp = await fetch(`${PAQUETES_ADMIN_CONTROLLER}?action=imagen_eliminar`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify(payload)
                            });
                            const result = await resp.json();
                            if (result.success) {
                                verDetalle(id);
                            } else {
                                alert('Error al eliminar: ' + (result.error || 'Desconocido'));
                            }
                        } catch (err) {
                            console.error(err);
                            alert('Error de conexión al eliminar');
                        }
                    });
                });

                container.querySelectorAll('.input-reemplazar').forEach(input => {
                    input.addEventListener('change', async () => {
                        if (!input.files || input.files.length === 0) return;
                        const target = input.getAttribute('data-target');
                        const fd = new FormData();
                        fd.append('paquete_id', id);
                        fd.append('target', target);
                        fd.append('imagen', input.files[0]);
                        try {
                            const resp = await fetch(`${PAQUETES_ADMIN_CONTROLLER}?action=imagen_reemplazar`, {
                                method: 'POST',
                                body: fd
                            });
                            const result = await resp.json();
                            if (result.success) {
                                verDetalle(id);
                            } else {
                                alert('Error al reemplazar: ' + (result.error || 'Desconocido'));
                            }
                        } catch (err) {
                            console.error(err);
                            alert('Error al reemplazar imagen');
                        }
                    });
                });
            })
            .catch(err => {
                console.error(err);
                container.innerHTML = `<p class="text-danger">Error al cargar datos: ${String(err.message || err).replace(/[<>&"']/g, '')}</p>`;
            });
    }
}

window.cerrarPaqueteAdmin = function(id) {
    verDetalle(id, { modoCierre: true });
};

window.abrirModalCancelarServicio = function(id, guia, nombrePaquete) {
    const modal = document.getElementById('modalCancelarServicio');
    if (!modal) return;

    const paqueteIdInput = document.getElementById('cancelarPaqueteId');
    const guiaInput = document.getElementById('cancelarGuia');
    const nombreInput = document.getElementById('cancelarNombrePaquete');
    const motivoInput = document.getElementById('cancelarMotivo');
    const evidenciaInput = document.getElementById('cancelarEvidencia');

    if (paqueteIdInput) paqueteIdInput.value = id;
    if (guiaInput) guiaInput.value = guia || '';
    if (nombreInput) nombreInput.value = nombrePaquete || '';
    if (motivoInput) motivoInput.value = '';
    if (evidenciaInput) evidenciaInput.value = '';

    modal.style.display = 'flex';
};

async function cancelarServicioAction() {
    const paqueteId = document.getElementById('cancelarPaqueteId')?.value || '';
    const motivo = document.getElementById('cancelarMotivo')?.value.trim() || '';
    const evidenciaInput = document.getElementById('cancelarEvidencia');
    const modal = document.getElementById('modalCancelarServicio');

    if (!paqueteId) {
        alert('No se encontró el paquete a cancelar.');
        return;
    }

    if (!motivo) {
        alert('Debes escribir la razón de cancelación.');
        return;
    }

    const formData = new FormData();
    formData.append('paquete_id', paqueteId);
    formData.append('motivo', motivo);
    if (evidenciaInput?.files?.length) {
        formData.append('evidencia', evidenciaInput.files[0]);
    }
    try {
        const response = await fetch(`${PAQUETES_ADMIN_CONTROLLER}?action=cancelar_servicio`, {
            method: 'POST',
            body: formData
        });
        const result = await response.json();

        if (result.success) {
            alert('Servicio cancelado correctamente.');
            if (modal) modal.style.display = 'none';
            if (typeof window.listarPaquetes === 'function') window.listarPaquetes();
            return;
        }

        alert('Error al cancelar: ' + (result.error || 'Desconocido'));
    } catch (error) {
        console.error(error);
        alert('Error de conexión al cancelar el servicio.');
    }
}

window.eliminarPaqueteAdmin = async function(id, guia, nombrePaquete) {
    const descripcion = nombrePaquete || 'Sin nombre';
    const confirmacion = confirm(`¿Seguro que deseas eliminar este paquete?\n\nGuía: ${guia || 'N/A'}\nNombre del paquete: ${descripcion}`);

    if (!confirmacion) {
        return;
    }

    try {
        const response = await fetch(`${PAQUETES_ADMIN_CONTROLLER}?action=eliminar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paquete_id: id })
        });
        const result = await response.json();

        if (result.success) {
            selectedPackageIds.delete(String(id));
            selectedPackagesMeta.delete(String(id));
            alert('Paquete eliminado correctamente.');
            if (typeof window.listarPaquetes === 'function') window.listarPaquetes();
            return;
        }

        alert('Error al eliminar: ' + (result.error || 'Desconocido'));
    } catch (error) {
        console.error(error);
        alert('Error de conexión al eliminar el paquete.');
    }
};

// Abrir modal de Guía (Rótulo) desde Admin
function cargarRotuloAdmin(id) {
    const btn = event?.currentTarget;
    const originalContent = btn ? btn.innerHTML : null;
    if (btn) {
        btn.innerHTML = '...';
        btn.disabled = true;
    }

    fetch(`${PAQUETES_ADMIN_CONTROLLER}?action=detalle&id=${id}`)
        .then(res => res.json())
        .then(response => {
            if (btn) {
                btn.innerHTML = originalContent;
                btn.disabled = false;
            }

            const info = response.info;
            if (!info) {
                alert('No se pudieron cargar los datos de la guía.');
                return;
            }

            const datos = {
                guia: info.numero_guia,
                remitente_nombre: info.remitente || 'EcoBikeMess',
                tienda_nombre: info.tienda_nombre || info.remitente || 'Tienda',
                destinatario_nombre: info.destinatario_nombre,
                destinatario_direccion: info.direccion_destino,
                destinatario_telefono: info.destinatario_telefono || '',
                destinatario_observaciones: info.instrucciones_entrega || 'Sin observaciones',
                contenido: info.descripcion_contenido || '',
                cambios: info.recoger_cambios ? 'Sí' : 'No',
                costo_envio: info.costo_envio,
                recaudo: info.recaudo_esperado || 0
            };

            if (typeof window.verRotulo === 'function') window.verRotulo(datos);
        })
        .catch(err => {
            console.error(err);
            if (btn) {
                btn.innerHTML = originalContent;
                btn.disabled = false;
            }
            alert('Error de conexión al cargar la guía.');
        });
}

function abrirModalAsignar(id, guia) {
    const modal = document.getElementById('modalAsignar');
    const inputId = document.getElementById('asignarGuia'); // Usamos este input oculto o visible para guardar el ID
    const form = document.getElementById('formAsignarMensajero');
    
    if (!modal || !form) return;

    const ids = Array.isArray(id) ? id.map(v => String(v).trim()).filter(Boolean) : [String(id).trim()].filter(Boolean);
    const isMasivo = ids.length > 1;

    if (!document.getElementById('hiddenPaqueteId')) {
        const hidden = document.createElement('input');
        hidden.type = 'hidden';
        hidden.id = 'hiddenPaqueteId';
        hidden.name = 'paquete_id';
        form.appendChild(hidden);
    }

    if (!document.getElementById('hiddenPaqueteIds')) {
        const hiddenMultiple = document.createElement('input');
        hiddenMultiple.type = 'hidden';
        hiddenMultiple.id = 'hiddenPaqueteIds';
        hiddenMultiple.name = 'paquete_ids';
        form.appendChild(hiddenMultiple);
    }

    document.getElementById('hiddenPaqueteId').value = isMasivo ? '' : (ids[0] || '');
    document.getElementById('hiddenPaqueteIds').value = ids.join(',');
    form.dataset.bulkMode = isMasivo ? '1' : '0';

    if (inputId) {
        inputId.value = guia || (isMasivo ? `${ids.length} paquete(s) seleccionados` : '');
    }

    document.getElementById('buscarMensajeroInput').value = '';
    document.getElementById('asignarMensajero').value = '';

    if (todosLosMensajeros.length === 0) {
        cargarFiltros();
    } else {
        renderizarListaMensajeros(todosLosMensajeros);
    }

    document.querySelectorAll('.mensajero-item').forEach(el => el.classList.remove('selected'));
    modal.style.display = 'flex';
}

window.abrirModalAsignacionMasiva = function() {
    const seleccionados = getSelectedPackages();

    if (seleccionados.length === 0) {
        alert('Selecciona al menos un paquete para asignar.');
        return;
    }

    if (typeof abrirModalAsignar !== 'function') {
        alert('No se pudo abrir el modal de asignación.');
        return;
    }

    const ids = seleccionados.map((item) => item.id);
    const guias = seleccionados
        .map((item) => item.guia)
        .filter(Boolean);

    abrirModalAsignar(ids, guias.join('\n'));
};

document.addEventListener('click', function(event) {
    const botonAsignarMasivo = event.target.closest('#btnAsignarSeleccionados');
    if (!botonAsignarMasivo) {
        return;
    }

    event.preventDefault();
    window.abrirModalAsignacionMasiva();
});

function asignarMensajeroAction() {
    const form = document.getElementById('formAsignarMensajero');
    const paqueteId = String(document.getElementById('hiddenPaqueteId')?.value || '').trim();
    let paqueteIds = String(document.getElementById('hiddenPaqueteIds')?.value || '')
        .split(',')
        .map(id => id.trim())
        .filter(Boolean);
    const inputMensajeroId = document.getElementById('asignarMensajero');
    const inputBuscarMensajero = document.getElementById('buscarMensajeroInput');
    const inputGuias = document.getElementById('asignarGuia');
    let mensajeroId = String(inputMensajeroId?.value || '').trim();

    const seleccionadosEnTabla = Array.from(document.querySelectorAll('.paquete-checkbox:checked'))
        .map(cb => String(cb.value || '').trim())
        .filter(Boolean);

    if (seleccionadosEnTabla.length > paqueteIds.length) {
        paqueteIds = seleccionadosEnTabla;
    }

    if (selectedPackageIds.size > paqueteIds.length) {
        paqueteIds = Array.from(selectedPackageIds);
    }

    const guiasEnModal = String(inputGuias?.value || '')
        .split(/\r?\n/)
        .map(linea => linea.trim())
        .filter(Boolean);

    if (!mensajeroId) {
        const nombreSeleccionado = String(inputBuscarMensajero?.value || '').trim().toLowerCase();
        if (nombreSeleccionado && Array.isArray(todosLosMensajeros)) {
            const encontrado = todosLosMensajeros.find(m => String(m.nombre || '').trim().toLowerCase() === nombreSeleccionado);
            if (encontrado && inputMensajeroId) {
                mensajeroId = String(encontrado.id || '').trim();
                inputMensajeroId.value = mensajeroId;
            }
        }
    }

    if (!mensajeroId) {
        alert('Por favor seleccione un mensajero');
        return;
    }

    if (paqueteIds.length === 0 && !paqueteId) {
        alert('No se encontraron paquetes para asignar.');
        return;
    }

    const formData = new FormData();
    formData.append('mensajero_id', mensajeroId);
    const esMasivo = paqueteIds.length > 1 || guiasEnModal.length > 1 || seleccionadosEnTabla.length > 1 || (form?.dataset.bulkMode === '1');

    if (esMasivo) {
        paqueteIds.forEach(id => formData.append('paquete_ids[]', id));
    } else {
        formData.append('paquete_id', paqueteId || paqueteIds[0]);
    }

    fetch(`${PAQUETES_ADMIN_CONTROLLER}?action=${esMasivo ? 'asignar_masivo' : 'asignar'}`, {
        method: 'POST',
        body: formData
    })
    .then(res => res.json())
    .then(data => {
        if (data.success) {
            const cantidad = Number(data.asignados || (esMasivo ? paqueteIds.length : 1));
            alert(esMasivo
                ? `Mensajero asignado correctamente a ${cantidad} paquete(s).`
                : 'Mensajero asignado correctamente');
            paqueteIds.forEach(id => selectedPackageIds.delete(String(id)));
            if (!esMasivo && paqueteId) {
                selectedPackageIds.delete(String(paqueteId));
            }
            document.getElementById('modalAsignar').style.display = 'none';
            if (document.getElementById('buscarMensajeroInput')) document.getElementById('buscarMensajeroInput').value = '';
            if (document.getElementById('asignarMensajero')) document.getElementById('asignarMensajero').value = '';
            if (document.getElementById('hiddenPaqueteId')) document.getElementById('hiddenPaqueteId').value = '';
            if (document.getElementById('hiddenPaqueteIds')) document.getElementById('hiddenPaqueteIds').value = '';
            if (form) form.dataset.bulkMode = '0';
            if (typeof window.listarPaquetes === 'function') window.listarPaquetes();
        } else {
            alert('Error al asignar: ' + (data.error || 'Desconocido'));
        }
    })
    .catch(err => {
        console.error(err);
        alert('Error de conexión al asignar el mensajero.');
    });
}

// Función global para seleccionar un mensajero de la lista
window.seleccionarMensajero = function(id, nombre) {
    // Actualizar input oculto
    document.getElementById('asignarMensajero').value = id;
    
    // Actualizar input visual de búsqueda con el nombre seleccionado
    document.getElementById('buscarMensajeroInput').value = nombre;
    
    // Resaltar visualmente
    document.querySelectorAll('.mensajero-item').forEach(el => el.classList.remove('selected'));
    const item = document.querySelector(`.mensajero-item[data-id="${id}"]`);
    if (item) item.classList.add('selected');
};

// Utilidad para cerrar modales
function setupModalClosers() {
    document.querySelectorAll('.btn-close').forEach(btn => {
        btn.addEventListener('click', function() {
            this.closest('.modal').style.display = 'none';
        });
    });
    
    // Cerrar al hacer clic fuera del modal
    window.onclick = function(event) {
        if (event.target.classList.contains('modal')) {
            event.target.style.display = 'none';
        }
    }
}

function closeModal(name) {
    const modal = document.getElementById(`modal${name.charAt(0).toUpperCase() + name.slice(1)}`);
    if (modal) modal.style.display = 'none';
}



