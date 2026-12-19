
const SUPABASE_URL = 'https://ebybcsqwtfgcybfdcxsx.supabase.co'
const SUPABASE_ANON_KEY = 'sb_publishable_jqsFpWoT6Im0Kp5z-597Ew_L8uyf-3J'

const client = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

const TAG_START = '[[FICHA_V2:'
const TAG_END = ']]'

const MODULOS = {
  general: {
    titulo: '2. Enfoque psicoterapéutico',
    campos: [
      { id: 'objetivos', label: 'Objetivos terapéuticos', type: 'textarea', rows: 3 },
      { id: 'recursos', label: 'Recursos personales y apoyo', type: 'text' },
      { id: 'focos', label: 'Focos de trabajo actuales', type: 'textarea', rows: 3 }
    ]
  },
  adicciones: {
    titulo: '2. Módulo adicciones / consumo',
    campos: [
      { id: 'sustancia', label: 'Sustancia principal o patrón', type: 'text' },
      { id: 'etapa', label: 'Etapa del proceso', type: 'select', options: ['Evaluación', 'Reducción de daños', 'Abstinencia inicial', 'Mantenimiento', 'Seguimiento'] },
      { id: 'red_contencion', label: 'Red de contención', type: 'text' },
      { id: 'prevencion', label: 'Plan de resguardo y señales de alerta', type: 'textarea', rows: 3 }
    ]
  },
  abuso: {
    titulo: '2. Módulo trauma / resguardo',
    campos: [
      { id: 'seguridad', label: 'Condiciones de seguridad actuales', type: 'textarea', rows: 2 },
      { id: 'red_apoyo', label: 'Contacto / red de confianza', type: 'text' },
      { id: 'sintomas', label: 'Sintomatología predominante', type: 'text' },
      { id: 'coordinacion', label: 'Derivación o coordinación institucional', type: 'textarea', rows: 2 }
    ]
  },
  infanto_juvenil: {
    titulo: '2. Módulo infanto-juvenil',
    campos: [
      { id: 'responsable', label: 'Adulto responsable / vínculo', type: 'text' },
      { id: 'contexto_escolar', label: 'Contexto escolar / rutinas', type: 'text' },
      { id: 'acuerdos', label: 'Acuerdos con cuidadores', type: 'textarea', rows: 3 }
    ]
  },
  familiar: {
    titulo: '2. Módulo pareja / familia',
    campos: [
      { id: 'integrantes', label: 'Integrantes participantes', type: 'text' },
      { id: 'dinamica', label: 'Dinámica principal observada', type: 'textarea', rows: 3 },
      { id: 'acuerdos_encuadre', label: 'Acuerdos del encuadre', type: 'textarea', rows: 2 }
    ]
  }
}

const CANDIDATAS_NOMBRE = ['nombre', 'nombre_completo', 'paciente_nombre', 'alias', 'codigo']
const CANDIDATAS_TEXTO = ['notas', 'observaciones', 'motivo_consulta', 'resumen', 'descripcion', 'antecedentes']

let state = {
  user: null,
  pacientes: [],
  pacienteActual: null,
  ocultarNombres: false,
  colNombre: 'nombre',
  colTexto: null
}

const $ = (id) => document.getElementById(id)

function escaparHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function obtenerNombrePaciente(p, idx = 0) {
  if (state.ocultarNombres) {
    return `Paciente #${p.codigo || p.id || idx + 1}`
  }
  for (const col of CANDIDATAS_NOMBRE) {
    if (p && p[col]) return p[col]
  }
  return `Registro ${p?.id ?? idx + 1}`
}

function detectarColumnas(filas) {
  if (!filas?.length) return
  const sample = filas[0]
  state.colNombre = CANDIDATAS_NOMBRE.find((c) => c in sample) || 'nombre'
  state.colTexto = CANDIDATAS_TEXTO.find((c) => c in sample) || null
}

function parsearContenido(raw = '') {
  const texto = raw || ''
  const i = texto.indexOf(TAG_START)
  const j = texto.indexOf(TAG_END)
  let ficha = { tipoCaso: 'general', estado: 'Evaluación inicial', riesgo: 'Moderado', modulo: {} }
  let anamnesis = texto

  if (i !== -1 && j > i) {
    try {
      ficha = JSON.parse(texto.slice(i + TAG_START.length, j))
      anamnesis = texto.slice(j + TAG_END.length).trim()
    } catch {
      anamnesis = texto
    }
  }
  return { ficha, anamnesis }
}

function serializarContenido(ficha, anamnesis) {
  const payload = JSON.stringify({
    tipoCaso: ficha.tipoCaso || 'general',
    estado: ficha.estado || 'Evaluación inicial',
    riesgo: ficha.riesgo || 'Moderado',
    modulo: ficha.modulo || {}
  })
  return `${TAG_START}${payload}${TAG_END}\n${(anamnesis || '').trim()}`
}

function renderModulo(tipo, valores = {}) {
  const cfg = MODULOS[tipo] || MODULOS.general
  $('fcModuloTitulo').textContent = cfg.titulo
  const cont = $('fcModuloCampos')
  cont.innerHTML = ''

  cfg.campos.forEach((campo) => {
    const wrap = document.createElement('div')
    const lbl = document.createElement('label')
    lbl.className = 'block text-xs text-slate-600 mb-1'
    lbl.textContent = campo.label
    wrap.appendChild(lbl)

    let input
    if (campo.type === 'select') {
      input = document.createElement('select')
      input.className = 'w-full border bg-white rounded-lg px-3 py-2 text-sm'
      campo.options.forEach((op) => {
        const opt = document.createElement('option')
        opt.value = op
        opt.textContent = op
        if (valores[campo.id] === op) opt.selected = true
        input.appendChild(opt)
      })
    } else if (campo.type === 'textarea') {
      input = document.createElement('textarea')
      input.rows = campo.rows || 3
      input.className = 'w-full border bg-white rounded-lg px-3 py-2 text-sm'
      input.value = valores[campo.id] || ''
    } else {
      input = document.createElement('input')
      input.type = 'text'
      input.className = 'w-full border bg-white rounded-lg px-3 py-2 text-sm'
      input.value = valores[campo.id] || ''
    }
    input.dataset.key = campo.id
    wrap.appendChild(input)
    cont.appendChild(wrap)
  })
}

function leerModulo() {
  const out = {}
  document.querySelectorAll('#fcModuloCampos [data-key]').forEach((el) => {
    out[el.dataset.key] = el.value.trim()
  })
  return out
}

function renderListaPacientes() {
  const q = ($('buscarPaciente').value || '').trim().toLowerCase()
  const cont = $('listaPacientes')

  const filtrados = state.pacientes.filter((p, i) => {
    const nombre = obtenerNombrePaciente(p, i).toLowerCase()
    const codigo = String(p.codigo || p.id || '').toLowerCase()
    return !q || nombre.includes(q) || codigo.includes(q)
  })

  if (!filtrados.length) {
    cont.innerHTML = '<p class="text-xs text-slate-400 py-4 text-center">Sin pacientes para mostrar.</p>'
    return
  }

  cont.innerHTML = filtrados.map((p, i) => {
    const activo = state.pacienteActual && String(state.pacienteActual.id) === String(p.id)
    return `
      <div class="py-2">
        <button type="button" data-id="${escaparHtml(p.id)}"
          class="btn-paciente w-full text-left px-2.5 py-2 rounded-lg text-sm transition ${
            activo ? 'bg-emerald-50 text-emerald-900 font-semibold' : 'hover:bg-slate-50'
          }">
          ${escaparHtml(obtenerNombrePaciente(p, i))}
        </button>
      </div>
    `
  }).join('')
}

async function cargarDetallesRelacionados(pacienteId) {
  const [sesRes, actRes] = await Promise.all([
    client.from('sesiones').select('*').eq('paciente_id', pacienteId).limit(20),
    client.from('actividades_pacientes').select('*').eq('paciente_id', pacienteId).limit(20)
  ])

  $('listaSesiones').innerHTML = sesRes.data?.length
    ? sesRes.data.map((s) => `<li class="border rounded-lg p-2 bg-slate-50">${escaparHtml(s.fecha || s.created_at || 'Sesión')} — ${escaparHtml(s.notas || s.resumen || s.observaciones || 'Registrada')}</li>`).join('')
    : '<li class="text-xs text-slate-400">Sin sesiones registradas.</li>'

  $('listaActividades').innerHTML = actRes.data?.length
    ? actRes.data.map((a) => `<li class="border rounded-lg p-2 bg-slate-50">${escaparHtml(a.titulo || a.descripcion || a.actividad || 'Actividad')}</li>`).join('')
    : '<li class="text-xs text-slate-400">Sin actividades registradas.</li>'
}

async function abrirFicha(paciente) {
  state.pacienteActual = paciente
  renderListaPacientes()

  $('emptyState').classList.add('hidden')
  $('fichaWrap').classList.remove('hidden')
  $('fcMensaje').textContent = ''

  const idx = state.pacientes.findIndex((x) => String(x.id) === String(paciente.id))
  $('fichaNombre').textContent = obtenerNombrePaciente(paciente, idx)
  $('fichaSubtitulo').textContent = `ID: ${paciente.id}`

  const rawTexto = state.colTexto ? paciente[state.colTexto] : ''
  const { ficha, anamnesis } = parsearContenido(rawTexto)

  $('fcNombre').value = paciente[state.colNombre] || ''
  $('fcTipoCaso').value = ficha.tipoCaso || 'general'
  $('fcEstado').value = ficha.estado || 'Evaluación inicial'
  $('fcRiesgo').value = ficha.riesgo || 'Moderado'
  $('fcAnamnesis').value = anamnesis

  renderModulo(ficha.tipoCaso || 'general', ficha.modulo || {})
  await cargarDetallesRelacionados(paciente.id)
}

async function cargarPacientes() {
  const { data, error } = await client.from('pacientes').select('*').order('id', { ascending: false })
  if (error) {
    $('statusBar').textContent = `Error al cargar pacientes: ${error.message}`
    return
  }
  state.pacientes = data || []
  detectarColumnas(state.pacientes)
  $('statusBar').textContent = `Sesión activa: ${state.user.email} · ${state.pacientes.length} pacientes`
  renderListaPacientes()

  if (state.pacienteActual) {
    const actualizado = state.pacientes.find((p) => String(p.id) === String(state.pacienteActual.id))
    if (actualizado) abrirFicha(actualizado)
  }
}

async function guardarFicha() {
  const p = state.pacienteActual
  if (!p) return

  const payload = {
    [state.colNombre]: $('fcNombre').value.trim() || p[state.colNombre]
  }

  const serializado = serializarContenido(
    {
      tipoCaso: $('fcTipoCaso').value,
      estado: $('fcEstado').value,
      riesgo: $('fcRiesgo').value,
      modulo: leerModulo()
    },
    $('fcAnamnesis').value
  )

  if (state.colTexto) {
    payload[state.colTexto] = serializado
  }

  const { error } = await client.from('pacientes').update(payload).eq('id', p.id)
  if (error) {
    $('fcMensaje').textContent = `Error al guardar: ${error.message}`
    return
  }
  $('fcMensaje').textContent = 'Ficha guardada en Supabase.'
  await cargarPacientes()
}

async function crearPaciente() {
  const nombre = $('nuevoNombre').value.trim()
  if (!nombre) return

  const tipoCaso = $('nuevoTipoCaso').value
  const baseRow = {
    user_id: state.user.id,
    [state.colNombre]: nombre
  }
  if (state.colTexto) {
    baseRow[state.colTexto] = serializarContenido(
      { tipoCaso, estado: 'Evaluación inicial', riesgo: 'Moderado', modulo: {} },
      ''
    )
  }

  const { data, error } = await client.from('pacientes').insert(baseRow).select().single()
  if (error) {
    alert(`Error al crear paciente: ${error.message}`)
    return
  }

  $('modalNuevo').classList.add('hidden')
  $('nuevoNombre').value = ''
  await cargarPacientes()
  if (data) abrirFicha(data)
}

// Eventos
$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault()
  $('loginError').classList.add('hidden')
  const { error } = await client.auth.signInWithPassword({
    email: $('loginEmail').value.trim(),
    password: $('loginPassword').value
  })
  if (error) {
    $('loginError').textContent = error.message
    $('loginError').classList.remove('hidden')
  }
})

$('btnSalir').addEventListener('click', async () => {
  await client.auth.signOut()
})

$('btnToggleNombres').addEventListener('click', () => {
  state.ocultarNombres = !state.ocultarNombres
  $('btnToggleNombres').textContent = state.ocultarNombres ? 'Mostrar nombres' : 'Ocultar nombres'
  renderListaPacientes()
  if (state.pacienteActual) {
    const idx = state.pacientes.findIndex((x) => String(x.id) === String(state.pacienteActual.id))
    $('fichaNombre').textContent = obtenerNombrePaciente(state.pacienteActual, idx)
  }
})

$('buscarPaciente').addEventListener('input', renderListaPacientes)

$('listaPacientes').addEventListener('click', (e) => {
  const btn = e.target.closest('.btn-paciente')
  if (!btn) return
  const pac = state.pacientes.find((x) => String(x.id) === String(btn.dataset.id))
  if (pac) abrirFicha(pac)
})

$('fcTipoCaso').addEventListener('change', (e) => {
  renderModulo(e.target.value, leerModulo())
})

$('btnGuardarFicha').addEventListener('click', guardarFicha)
$('btnImprimir').addEventListener('click', () => window.print())

$('btnNuevoPaciente').addEventListener('click', () => $('modalNuevo').classList.remove('hidden'))
$('btnCancelarNuevo').addEventListener('click', () => $('modalNuevo').classList.add('hidden'))
$('btnConfirmarNuevo').addEventListener('click', crearPaciente)

// Sesión inicial + listener
client.auth.onAuthStateChange((_event, session) => {
  state.user = session?.user || null
  if (state.user) {
    $('loginView').classList.add('hidden')
    $('appView').classList.remove('hidden')
    cargarPacientes()
  } else {
    state.pacienteActual = null
    $('appView').classList.add('hidden')
    $('loginView').classList.remove('hidden')
  }
})
