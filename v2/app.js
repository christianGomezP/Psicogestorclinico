const SUPABASE_URL = 'https://ebybcsqwtfgcybfdcxsx.supabase.co'
const SUPABASE_ANON_KEY = 'sb_publishable_jqsFpWoT6Im0Kp5z-597Ew_L8uyf-3J'

const client = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

const TAG_START = '[[FICHA_V2:'
const TAG_END = ']]'

const MODULOS = {
  general: {
    label: 'Módulo General',
    titulo: 'Enfoque psicoterapéutico',
    campos: [
      { id: 'objetivo_principal', label: 'Objetivo principal', type: 'text', placeholder: 'Ej. Regulación emocional' },
      { id: 'recursos', label: 'Red / recursos de apoyo', type: 'text', placeholder: 'Familia, trabajo, hobbies' },
      { id: 'proximo_foco', label: 'Próximo foco de sesión', type: 'text', placeholder: 'Ej. Reestructuración' }
    ]
  },
  adicciones: {
    label: 'Módulo Adicciones',
    titulo: 'Sustancia / conducta y etapa',
    campos: [
      { id: 'sustancia_conducta', label: 'Sustancia / Conducta principal', type: 'text', placeholder: 'Ej. Trastorno de ansiedad / consumo' },
      { id: 'etapa_cambio', label: 'Etapa del cambio', type: 'select', options: ['Precontemplación', 'Contemplación', 'Preparación', 'Acción', 'Mantenimiento'] },
      { id: 'ultimo_episodio', label: 'Último consumo / episodio', type: 'date' }
    ]
  },
  abuso: {
    label: 'Módulo Abuso / Trauma',
    titulo: 'Resguardo y contención',
    campos: [
      { id: 'condicion_seguridad', label: 'Condición de seguridad', type: 'text', placeholder: 'Entorno actual / resguardo' },
      { id: 'red_confianza', label: 'Contacto / red de confianza', type: 'text', placeholder: 'Nombre o vínculo' },
      { id: 'coordinacion', label: 'Derivación / red institucional', type: 'text', placeholder: 'CESFAM, programa, etc.' }
    ]
  },
  infanto_juvenil: {
    label: 'Módulo Infanto-juvenil',
    titulo: 'Entorno escolar y cuidadores',
    campos: [
      { id: 'responsable', label: 'Adulto responsable', type: 'text', placeholder: 'Madre, padre, tutor' },
      { id: 'establecimiento', label: 'Contexto escolar', type: 'text', placeholder: 'Curso / apoyos' },
      { id: 'acuerdos', label: 'Acuerdos del encuadre', type: 'text', placeholder: 'Frecuencia y contacto' }
    ]
  },
  familiar: {
    label: 'Módulo Pareja / Familia',
    titulo: 'Sistema y acuerdos',
    campos: [
      { id: 'integrantes', label: 'Integrantes', type: 'text', placeholder: 'Quienes asisten' },
      { id: 'dinamica', label: 'Dinámica principal', type: 'text', placeholder: 'Comunicación, límites' },
      { id: 'acuerdos_sesion', label: 'Acuerdos de trabajo', type: 'text', placeholder: 'Objetivos conjuntos' }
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

function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function detectarColumnas(filas) {
  if (!filas?.length) return
  const sample = filas[0]
  state.colNombre = CANDIDATAS_NOMBRE.find((c) => c in sample) || 'nombre'
  state.colTexto = CANDIDATAS_TEXTO.find((c) => c in sample) || null
}

function obtenerNombre(p, idx = 0) {
  if (state.ocultarNombres) return `Paciente #${p.codigo || p.id || idx + 1}`
  for (const c of CANDIDATAS_NOMBRE) {
    if (p && p[c]) return p[c]
  }
  return `Registro ${p?.id ?? idx + 1}`
}

function parsearFicha(raw = '') {
  const texto = raw || ''
  const i = texto.indexOf(TAG_START)
  const j = texto.indexOf(TAG_END)
  let ficha = {
    tipoCaso: 'general',
    moduloActivo: true,
    estado: 'Activo',
    riesgo: 'Moderado',
    modulo: {}
  }
  let anamnesis = texto

  if (i !== -1 && j > i) {
    try {
      ficha = { ...ficha, ...JSON.parse(texto.slice(i + TAG_START.length, j)) }
      anamnesis = texto.slice(j + TAG_END.length).trim()
    } catch {
      anamnesis = texto
    }
  }
  return { ficha, anamnesis }
}

function serializarFicha(ficha, anamnesis) {
  const payload = JSON.stringify({
    tipoCaso: ficha.tipoCaso || 'general',
    moduloActivo: Boolean(ficha.moduloActivo),
    estado: ficha.estado || 'Activo',
    riesgo: ficha.riesgo || 'Moderado',
    modulo: ficha.modulo || {}
  })
  return `${TAG_START}${payload}${TAG_END}\n${(anamnesis || '').trim()}`
}

function renderModulo(tipo, valores = {}, activo = true) {
  const cfg = MODULOS[tipo] || MODULOS.general
  $('fcModuloLabel').textContent = cfg.label
  $('fcModuloTitulo').textContent = cfg.titulo
  $('fcModuloAviso').textContent = activo ? 'Visible en ficha' : 'Oculto al guardar si desmarcas'
  $('cuadroModulo').classList.toggle('opacity-60', !activo)

  const grid = $('fcModuloGrid')
  grid.innerHTML = ''

  cfg.campos.forEach((campo) => {
    const box = document.createElement('div')
    const lbl = document.createElement('label')
    lbl.className = 'block text-xs font-medium text-slate-600 mb-1'
    lbl.textContent = campo.label
    box.appendChild(lbl)

    let input
    if (campo.type === 'select') {
      input = document.createElement('select')
      input.className = 'w-full border border-slate-300 bg-white rounded-lg px-3 py-2 text-sm'
      campo.options.forEach((op) => {
        const opt = document.createElement('option')
        opt.value = op
        opt.textContent = op
        if (valores[campo.id] === op) opt.selected = true
        input.appendChild(opt)
      })
    } else {
      input = document.createElement('input')
      input.type = campo.type || 'text'
      input.placeholder = campo.placeholder || ''
      input.className = 'w-full border border-slate-300 bg-white rounded-lg px-3 py-2 text-sm'
      input.value = valores[campo.id] || ''
    }

    input.dataset.key = campo.id
    input.disabled = !activo
    box.appendChild(input)
    grid.appendChild(box)
  })
}

function leerModulo() {
  const out = {}
  document.querySelectorAll('#fcModuloGrid [data-key]').forEach((el) => {
    out[el.dataset.key] = el.value.trim()
  })
  return out
}

function renderLista() {
  const q = ($('buscarPaciente').value || '').trim().toLowerCase()
  const cont = $('listaPacientes')

  const filtrados = state.pacientes.filter((p, i) => {
    const nom = obtenerNombre(p, i).toLowerCase()
    const cod = String(p.codigo || p.id || '').toLowerCase()
    return !q || nom.includes(q) || cod.includes(q)
  })

  if (!filtrados.length) {
    cont.innerHTML = '<p class="text-xs text-slate-400 py-4 text-center">Sin pacientes.</p>'
    return
  }

  cont.innerHTML = filtrados.map((p, i) => {
    const activo = state.pacienteActual && String(state.pacienteActual.id) === String(p.id)
    const codigo = p.codigo ? ` (${p.codigo})` : ''
    return `
      <button type="button" data-id="${esc(p.id)}"
        class="btn-paciente w-full text-left px-3 py-2.5 rounded-xl text-sm border transition ${
          activo
            ? 'bg-emerald-50/80 border-emerald-300 text-teal-950 font-medium'
            : 'border-transparent hover:bg-slate-50 text-slate-700'
        }">
        ${esc(obtenerNombre(p, i))}${esc(state.ocultarNombres ? '' : codigo)}
      </button>
    `
  }).join('')
}

async function cargarRelacionados(pacienteId) {
  const [sesRes, actRes] = await Promise.all([
    client.from('sesiones').select('*').eq('paciente_id', pacienteId).limit(20),
    client.from('actividades_pacientes').select('*').eq('paciente_id', pacienteId).limit(20)
  ])

  $('listaSesiones').innerHTML = sesRes.data?.length
    ? sesRes.data.map((s) => `<li class="border border-slate-100 rounded-lg p-2 bg-slate-50">${esc(s.fecha || s.created_at || 'Sesión')} — ${esc(s.notas || s.resumen || s.observaciones || 'Registrada')}</li>`).join('')
    : '<li class="text-xs text-slate-400">Sin sesiones registradas.</li>'

  $('listaActividades').innerHTML = actRes.data?.length
    ? actRes.data.map((a) => `<li class="border border-slate-100 rounded-lg p-2 bg-slate-50">${esc(a.titulo || a.descripcion || a.actividad || 'Actividad')}</li>`).join('')
    : '<li class="text-xs text-slate-400">Sin actividades registradas.</li>'
}

async function abrirModuloFicha(paciente) {
  state.pacienteActual = paciente
  renderLista()

  // En móvil oculta la lista para mostrar el módulo de ficha directo
  if (window.innerWidth < 768) {
    $('sidebarPanel').classList.add('hidden')
  }

  $('emptyState').classList.add('hidden')
  $('fichaModulo').classList.remove('hidden')
  $('fcMensaje').textContent = ''

  const idx = state.pacientes.findIndex((x) => String(x.id) === String(paciente.id))
  const nombreVisible = obtenerNombre(paciente, idx)
  const raw = state.colTexto ? paciente[state.colTexto] : ''
  const { ficha, anamnesis } = parsearFicha(raw)

  $('fichaNombre').textContent = nombreVisible
  const codigoTxt = paciente.codigo ? `Código: ${paciente.codigo} • ` : ''
  const etapaTxt = ficha.modulo?.etapa_cambio ? `Etapa: ${ficha.modulo.etapa_cambio} • ` : ''
  $('fichaMeta').textContent = `${codigoTxt}${etapaTxt}Estado: ${ficha.estado}`

  $('fcNombre').value = paciente[state.colNombre] || ''
  $('fcTipoCaso').value = ficha.tipoCaso || 'general'
  $('fcModuloActivo').checked = ficha.moduloActivo !== false
  $('fcEstado').value = ficha.estado || 'Activo'
  $('fcRiesgo').value = ficha.riesgo || 'Moderado'
  $('fcAnamnesis').value = anamnesis

  renderModulo(ficha.tipoCaso || 'general', ficha.modulo || {}, $('fcModuloActivo').checked)
  await cargarRelacionados(paciente.id)
}

async function cargarPacientes() {
  const { data, error } = await client.from('pacientes').select('*').order('id', { ascending: false })
  if (error) {
    $('statusBar').textContent = `Error: ${error.message}`
    return
  }
  state.pacientes = data || []
  detectarColumnas(state.pacientes)
  $('statusBar').textContent = `${state.user.email} · ${state.pacientes.length} pacientes`
  renderLista()

  if (state.pacienteActual) {
    const actualizado = state.pacientes.find((p) => String(p.id) === String(state.pacienteActual.id))
    if (actualizado) abrirModuloFicha(actualizado)
  }
}

async function guardarFicha() {
  const p = state.pacienteActual
  if (!p) return

  const payload = {
    [state.colNombre]: $('fcNombre').value.trim() || p[state.colNombre]
  }

  const serializado = serializarFicha(
    {
      tipoCaso: $('fcTipoCaso').value,
      moduloActivo: $('fcModuloActivo').checked,
      estado: $('fcEstado').value,
      riesgo: $('fcRiesgo').value,
      modulo: leerModulo()
    },
    $('fcAnamnesis').value
  )

  if (state.colTexto) payload[state.colTexto] = serializado

  const { error } = await client.from('pacientes').update(payload).eq('id', p.id)
  if (error) {
    $('fcMensaje').textContent = `Error al guardar: ${error.message}`
    return
  }
  $('fcMensaje').textContent = 'Ficha clínica guardada en Supabase.'
  await cargarPacientes()
}

async function crearPaciente() {
  const nombre = $('nuevoNombre').value.trim()
  if (!nombre) return

  const tipoCaso = $('nuevoTipoCaso').value
  const baseRow = { user_id: state.user.id, [state.colNombre]: nombre }
  if (state.colTexto) {
    baseRow[state.colTexto] = serializarFicha(
      { tipoCaso, moduloActivo: true, estado: 'Activo', riesgo: 'Moderado', modulo: {} },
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
  if (data) abrirModuloFicha(data)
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

$('btnSalir').addEventListener('click', () => client.auth.signOut())

$('btnToggleNombres').addEventListener('click', () => {
  state.ocultarNombres = !state.ocultarNombres
  $('btnToggleNombres').textContent = state.ocultarNombres ? 'Mostrar' : 'Ocultar'
  renderLista()
  if (state.pacienteActual) abrirModuloFicha(state.pacienteActual)
})

$('btnVolverLista').addEventListener('click', () => {
  $('sidebarPanel').classList.remove('hidden')
})

$('buscarPaciente').addEventListener('input', renderLista)

$('listaPacientes').addEventListener('click', (e) => {
  const btn = e.target.closest('.btn-paciente')
  if (!btn) return
  const pac = state.pacientes.find((x) => String(x.id) === String(btn.dataset.id))
  if (pac) abrirModuloFicha(pac)
})

$('fcTipoCaso').addEventListener('change', (e) => {
  renderModulo(e.target.value, leerModulo(), $('fcModuloActivo').checked)
})

$('fcModuloActivo').addEventListener('change', (e) => {
  renderModulo($('fcTipoCaso').value, leerModulo(), e.target.checked)
})

$('btnGuardarFicha').addEventListener('click', guardarFicha)
$('btnImprimir').addEventListener('click', () => window.print())

$('btnNuevoPaciente').addEventListener('click', () => $('modalNuevo').classList.remove('hidden'))
$('btnCancelarNuevo').addEventListener('click', () => $('modalNuevo').classList.add('hidden'))
$('btnConfirmarNuevo').addEventListener('click', crearPaciente)

client.auth.onAuthStateChange((_ev, session) => {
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
