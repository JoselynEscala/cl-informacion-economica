// =============================================================================
// APP.JS - LÓGICA DE CLIENTE Y LLAMADAS CON AXIOS
// =============================================================================
// Este archivo controla la interacción del usuario en la interfaz visual,
// realiza las peticiones HTTP con Axios a los endpoints backend y gestiona
// la paginación basada en 'pg-cursor'.
// =============================================================================

// ESTADO GLOBAL DE LA APLICACIÓN
const state = {
  currentPage: 1,
  limit: 5,
  totalPages: 1,
  totalRecords: 0,
  paises: [],
  searchTerm: '',
  countryToDelete: null,
};

// =============================================================================
// ELEMENTOS DEL DOM
// =============================================================================
const tableBodyPaises = document.getElementById('tableBodyPaises');
const selectLimit = document.getElementById('selectLimit');
const inputSearch = document.getElementById('inputSearch');
const btnPrevPage = document.getElementById('btnPrevPage');
const btnNextPage = document.getElementById('btnNextPage');
const badgePaginacion = document.getElementById('badgePaginacion');
const textPageCurrent = document.getElementById('textPageCurrent');
const textPageTotal = document.getElementById('textPageTotal');
const textTotalRecords = document.getElementById('textTotalRecords');

// Estadísticas
const statTotalPaises = document.getElementById('statTotalPaises');
const statPromedioPib = document.getElementById('statPromedioPib');

// Modal Crear
const btnOpenCreateModal = document.getElementById('btnOpenCreateModal');
const btnCloseCreateModal = document.getElementById('btnCloseCreateModal');
const btnCancelCreate = document.getElementById('btnCancelCreate');
const modalCreateCountry = document.getElementById('modalCreateCountry');
const modalCreateContent = document.getElementById('modalCreateContent');
const formCreateCountry = document.getElementById('formCreateCountry');

// Modal Eliminar
const modalDeleteCountry = document.getElementById('modalDeleteCountry');
const targetCountryDelete = document.getElementById('targetCountryDelete');
const btnCancelDelete = document.getElementById('btnCancelDelete');
const btnConfirmDelete = document.getElementById('btnConfirmDelete');

// Modal Auditoría
const btnOpenAudit = document.getElementById('btnOpenAudit');
const btnCloseAudit = document.getElementById('btnCloseAudit');
const btnCloseAuditBottom = document.getElementById('btnCloseAuditBottom');
const modalAudit = document.getElementById('modalAudit');
const tableBodyAudit = document.getElementById('tableBodyAudit');

// Contenedor de Toasts
const toastContainer = document.getElementById('toastContainer');

// =============================================================================
// INICIALIZACIÓN
// =============================================================================
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  cargarPaises();
  cargarEstadisticas();
});

// =============================================================================
// CONFIGURACIÓN DE EVENT LISTENERS
// =============================================================================
function setupEventListeners() {
  // Cambio en registros por página (pg-cursor)
  selectLimit.addEventListener('change', (e) => {
    state.limit = parseInt(e.target.value, 10);
    state.currentPage = 1; // Reiniciar a primera página al cambiar límite
    cargarPaises();
  });

  // Filtro de búsqueda local
  inputSearch.addEventListener('input', (e) => {
    state.searchTerm = e.target.value.toLowerCase().trim();
    renderTabla();
  });

  // Navegación de páginas por cursor
  btnPrevPage.addEventListener('click', () => {
    if (state.currentPage > 1) {
      state.currentPage--;
      cargarPaises();
    }
  });

  btnNextPage.addEventListener('click', () => {
    if (state.currentPage < state.totalPages) {
      state.currentPage++;
      cargarPaises();
    }
  });

  // Abrir / Cerrar Modal Crear País
  btnOpenCreateModal.addEventListener('click', openCreateModal);
  btnCloseCreateModal.addEventListener('click', closeCreateModal);
  btnCancelCreate.addEventListener('click', closeCreateModal);

  // Enviar formulario para Crear País (POST /paises)
  formCreateCountry.addEventListener('submit', handleCreateCountry);

  // Modales de eliminación
  btnCancelDelete.addEventListener('click', closeDeleteModal);
  btnConfirmDelete.addEventListener('click', handleConfirmDelete);

  // Modal de Auditoría
  btnOpenAudit.addEventListener('click', openAuditModal);
  btnCloseAudit.addEventListener('click', closeAuditModal);
  btnCloseAuditBottom.addEventListener('click', closeAuditModal);
}

// =============================================================================
// PETICIONES API CON AXIOS
// =============================================================================

/**
 * Carga la lista paginada de países mediante la API GET /paises?limit=X&page=Y.
 */
async function cargarPaises() {
  mostrarLoadingTabla();
  try {
    const response = await axios.get(`/paises?limit=${state.limit}&page=${state.currentPage}`);
    const resData = response.data;

    if (resData.ok) {
      state.paises = resData.data;
      state.currentPage = resData.paginacion.page;
      state.limit = resData.paginacion.limit;
      state.totalRecords = resData.paginacion.totalRegistros;
      state.totalPages = resData.paginacion.totalPaginas;

      actualizarControlesPaginacion(resData.paginacion);
      renderTabla();
    } else {
      showToast(resData.mensaje || 'Error al obtener países', 'error');
    }
  } catch (error) {
    console.error('❌ Error Axios GET /paises:', error);
    const msg = error.response?.data?.mensaje || 'No se pudo conectar con el servidor backend.';
    showToast(msg, 'error');
    tableBodyPaises.innerHTML = `
      <tr>
        <td colspan="8" class="px-6 py-8 text-center text-rose-400">
          <i class="fa-solid fa-triangle-exclamation text-2xl mb-2"></i>
          <p>${msg}</p>
        </td>
      </tr>
    `;
  }
}

/**
 * Carga estadísticas generales y datos de auditoría de la API GET /api/stats.
 */
async function cargarEstadisticas() {
  try {
    const response = await axios.get('/api/stats');
    if (response.data.ok) {
      statTotalPaises.textContent = response.data.totalPaises;
      statPromedioPib.textContent = `$${parseFloat(response.data.promedioPib2020).toLocaleString('es-CL')}`;
    }
  } catch (error) {
    console.warn('⚠️ No se pudieron obtener las estadísticas:', error.message);
  }
}

/**
 * Maneja el envío del formulario para agregar un nuevo país (POST /paises).
 */
async function handleCreateCountry(e) {
  e.preventDefault();
  
  const nuevoPais = {
    nombre: document.getElementById('inputNombre').value.trim(),
    continente: document.getElementById('selectContinente').value,
    poblacion: document.getElementById('inputPoblacion').value,
    pib_2019: document.getElementById('inputPib2019').value,
    pib_2020: document.getElementById('inputPib2020').value,
  };

  const btnSubmit = document.getElementById('btnSubmitCreate');
  btnSubmit.disabled = true;
  btnSubmit.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> Guardando...`;

  try {
    const response = await axios.post('/paises', nuevoPais);
    if (response.data.ok) {
      showToast(response.data.mensaje, 'success');
      formCreateCountry.reset();
      closeCreateModal();
      // Recargar lista y estadísticas
      cargarPaises();
      cargarEstadisticas();
    }
  } catch (error) {
    console.error('❌ Error Axios POST /paises:', error);
    const errorMsg = error.response?.data?.mensaje || 'Error al ejecutar la transacción en el servidor.';
    showToast(errorMsg, 'error');
  } finally {
    btnSubmit.disabled = false;
    btnSubmit.innerHTML = `<i class="fa-solid fa-floppy-disk"></i> <span>Guardar (Transacción)</span>`;
  }
}

/**
 * Confirma la eliminación de un país llamando a DELETE /paises/:nombre.
 */
async function handleConfirmDelete() {
  if (!state.countryToDelete) return;

  btnConfirmDelete.disabled = true;
  btnConfirmDelete.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> Eliminando...`;

  try {
    const encodedName = encodeURIComponent(state.countryToDelete);
    const response = await axios.delete(`/paises/${encodedName}`);
    
    if (response.data.ok) {
      showToast(response.data.mensaje, 'success');
      closeDeleteModal();
      // Ajustar página si la actual queda vacía
      if (state.paises.length === 1 && state.currentPage > 1) {
        state.currentPage--;
      }
      cargarPaises();
      cargarEstadisticas();
    }
  } catch (error) {
    console.error('❌ Error Axios DELETE /paises:', error);
    const errorMsg = error.response?.data?.mensaje || 'Error al revertir eliminación (ROLLBACK).';
    showToast(errorMsg, 'error');
  } finally {
    btnConfirmDelete.disabled = false;
    btnConfirmDelete.innerHTML = `<i class="fa-solid fa-trash"></i> <span>Eliminar (Transacción)</span>`;
  }
}

// =============================================================================
// COMPONENTES DE RENDERIZADO Y UI
// =============================================================================

/**
 * Muestra el estado de carga en la tabla.
 */
function mostrarLoadingTabla() {
  tableBodyPaises.innerHTML = `
    <tr>
      <td colspan="8" class="px-6 py-12 text-center text-slate-400">
        <i class="fa-solid fa-circle-notch fa-spin text-2xl text-blue-500 mb-2"></i>
        <p class="text-xs">Leyendo bloque de datos con <strong>pg-cursor</strong>...</p>
      </td>
    </tr>
  `;
}

/**
 * Renderiza la tabla de datos de países.
 */
function renderTabla() {
  const paisesFiltrados = state.searchTerm
    ? state.paises.filter(p => p.nombre.toLowerCase().includes(state.searchTerm))
    : state.paises;

  if (paisesFiltrados.length === 0) {
    tableBodyPaises.innerHTML = `
      <tr>
        <td colspan="8" class="px-6 py-10 text-center text-slate-400">
          <i class="fa-solid fa-folder-open text-3xl mb-2 text-slate-500"></i>
          <p>No se encontraron registros de países para esta página o filtro.</p>
        </td>
      </tr>
    `;
    return;
  }

  tableBodyPaises.innerHTML = paisesFiltrados.map((p) => {
    // Cálculo de variación del PIB 2019 vs 2020
    const varPib = p.pib_2019 > 0 ? (((p.pib_2020 - p.pib_2019) / p.pib_2019) * 100).toFixed(2) : 0;
    const esPositivo = parseFloat(varPib) >= 0;
    const badgeVarColor = esPositivo 
      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
      : 'bg-rose-500/10 text-rose-400 border-rose-500/20';
    const varIcon = esPositivo ? 'fa-arrow-up-right' : 'fa-arrow-down-right';

    // Badge para la acción web en paises_data_web
    const accionBadge = p.estado_web === 1
      ? `<span class="px-2 py-0.5 text-xs rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">1 (Insertado)</span>`
      : `<span class="px-2 py-0.5 text-xs rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30">0 (Eliminado)</span>`;

    return `
      <tr class="hover:bg-slate-700/40 transition-colors">
        <td class="px-6 py-4 font-bold text-white flex items-center gap-2">
          <i class="fa-solid fa-location-dot text-blue-400 text-xs"></i>
          ${escapeHtml(p.nombre)}
        </td>
        <td class="px-6 py-4 text-slate-300">${escapeHtml(p.continente)}</td>
        <td class="px-6 py-4 text-right font-mono text-slate-200">${parseInt(p.poblacion, 10).toLocaleString('es-CL')}</td>
        <td class="px-6 py-4 text-right font-mono text-slate-300">$${parseInt(p.pib_2019, 10).toLocaleString('es-CL')}</td>
        <td class="px-6 py-4 text-right font-mono text-emerald-400 font-bold">$${parseInt(p.pib_2020, 10).toLocaleString('es-CL')}</td>
        <td class="px-6 py-4 text-center">
          <span class="px-2.5 py-1 rounded-full text-xs font-semibold border ${badgeVarColor} inline-flex items-center gap-1">
            <i class="fa-solid ${varIcon}"></i>
            ${varPib}%
          </span>
        </td>
        <td class="px-6 py-4 text-center">${accionBadge}</td>
        <td class="px-6 py-4 text-center">
          <button 
            onclick="promptDeleteCountry('${escapeJsString(p.nombre)}')" 
            class="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 text-xs transition-all flex items-center gap-1.5 mx-auto"
            title="Eliminar con transacción ACID"
          >
            <i class="fa-solid fa-trash-can"></i>
            <span>Eliminar</span>
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

/**
 * Actualiza los botones de navegación y etiquetas de paginación.
 */
function actualizarControlesPaginacion(paginacion) {
  textPageCurrent.textContent = paginacion.page;
  textPageTotal.textContent = paginacion.totalPaginas;
  textTotalRecords.textContent = paginacion.totalRegistros;
  badgePaginacion.textContent = `Página ${paginacion.page} de ${paginacion.totalPaginas}`;

  btnPrevPage.disabled = !paginacion.tienePaginaAnterior;
  btnNextPage.disabled = !paginacion.tienePaginaSiguiente;
}

// =============================================================================
// CONTROL DE MODALES
// =============================================================================

function openCreateModal() {
  modalCreateCountry.classList.remove('hidden');
  setTimeout(() => {
    modalCreateContent.classList.remove('scale-95', 'opacity-0');
    modalCreateContent.classList.add('scale-100', 'opacity-100');
  }, 10);
}

function closeCreateModal() {
  modalCreateContent.classList.remove('scale-100', 'opacity-100');
  modalCreateContent.classList.add('scale-95', 'opacity-0');
  setTimeout(() => {
    modalCreateCountry.classList.add('hidden');
  }, 150);
}

window.promptDeleteCountry = function(nombrePais) {
  state.countryToDelete = nombrePais;
  targetCountryDelete.textContent = nombrePais;
  modalDeleteCountry.classList.remove('hidden');
};

function closeDeleteModal() {
  state.countryToDelete = null;
  modalDeleteCountry.classList.add('hidden');
}

async function openAuditModal() {
  modalAudit.classList.remove('hidden');
  tableBodyAudit.innerHTML = `
    <tr>
      <td colspan="3" class="px-4 py-6 text-center text-slate-400">
        <i class="fa-solid fa-circle-notch fa-spin text-indigo-400 mr-2"></i> Cargando registros...
      </td>
    </tr>
  `;

  try {
    const response = await axios.get('/api/stats');
    if (response.data.ok) {
      const auditoria = response.data.auditoriaWeb || [];
      if (auditoria.length === 0) {
        tableBodyAudit.innerHTML = `
          <tr>
            <td colspan="3" class="px-4 py-4 text-center text-slate-400">No hay registros en paises_data_web.</td>
          </tr>
        `;
        return;
      }

      tableBodyAudit.innerHTML = auditoria.map(a => `
        <tr class="hover:bg-slate-700/30">
          <td class="px-4 py-2.5 text-white font-semibold">${escapeHtml(a.nombre_pais)}</td>
          <td class="px-4 py-2.5 text-center font-bold">${a.accion}</td>
          <td class="px-4 py-2.5 text-center">
            ${a.accion === 1 
              ? '<span class="text-emerald-400 font-semibold">1 - Inserción Realizada</span>' 
              : '<span class="text-rose-400 font-semibold">0 - Eliminación Registrada</span>'}
          </td>
        </tr>
      `).join('');
    }
  } catch (err) {
    tableBodyAudit.innerHTML = `
      <tr>
        <td colspan="3" class="px-4 py-4 text-center text-rose-400">Error al cargar la auditoría.</td>
      </tr>
    `;
  }
}

function closeAuditModal() {
  modalAudit.classList.add('hidden');
}

// =============================================================================
// SISTEMA DE NOTIFICACIONES FLOTANTES (TOASTS)
// =============================================================================

function showToast(mensaje, tipo = 'info') {
  const toast = document.createElement('div');
  
  let bgColor = 'bg-slate-800 border-slate-700 text-slate-200';
  let icon = 'fa-circle-info text-blue-400';

  if (tipo === 'success') {
    bgColor = 'bg-slate-900 border-emerald-500/40 text-emerald-200 shadow-emerald-500/10';
    icon = 'fa-circle-check text-emerald-400';
  } else if (tipo === 'error') {
    bgColor = 'bg-slate-900 border-rose-500/40 text-rose-200 shadow-rose-500/10';
    icon = 'fa-triangle-exclamation text-rose-400';
  }

  toast.className = `pointer-events-auto border rounded-xl p-4 shadow-xl flex items-start gap-3 transform transition-all duration-300 translate-y-2 opacity-0 ${bgColor}`;
  toast.innerHTML = `
    <i class="fa-solid ${icon} text-lg mt-0.5 flex-shrink-0"></i>
    <div class="flex-grow text-xs leading-relaxed font-medium">${escapeHtml(mensaje)}</div>
    <button onclick="this.parentElement.remove()" class="text-slate-400 hover:text-white text-xs ml-2">
      <i class="fa-solid fa-xmark"></i>
    </button>
  `;

  toastContainer.appendChild(toast);

  // Animación de entrada
  setTimeout(() => {
    toast.classList.remove('translate-y-2', 'opacity-0');
    toast.classList.add('translate-y-0', 'opacity-100');
  }, 10);

  // Auto-eliminación tras 4.5 segundos
  setTimeout(() => {
    if (toast.parentElement) {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(() => toast.remove(), 300);
    }
  }, 4500);
}

// =============================================================================
// FUNCIONES AUXILIARES DE SEGURIDAD
// =============================================================================
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function escapeJsString(str) {
  if (!str) return '';
  return String(str).replace(/'/g, "\\'").replace(/"/g, '\\"');
}
