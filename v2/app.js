const SUPABASE_URL = 'https://ebybcsqwtfgcybfdcxsx.supabase.co'
const SUPABASE_ANON_KEY = 'sb_publishable_jqsFpWoT6Im0Kp5z-597Ew_L8uyf-3J'

const client = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

const TAG_START = '[[FICHA_V2:'
const TAG_END = ']]'
const NOMBRES_OCULTOS = ['christian', 'daniel', 'maria', 'maría']

const MODULOS = {
  general: {
    badge: 'General',
    titulo: 'Cuadro 2 · Enfoque psicoterapéutico',
    campos: [
      { id: 'objetivos', label: 'Objetivos terapéuticos', type: 'textarea', rows: 2, placeholder: 'Ej. Regulación emocional, límites' },
      { id: 'recursos', label: 'Recursos personales y red de apoyo', type: 'text', placeholder: 'Familia, trabajo, intereses' },
      { id: 'focos', label: 'Focos de trabajo actuales', type: 'textarea', rows: 2, placeholder: 'Temáticas priorizadas en sesión' }
    ]
  },
  adicciones: {
    badge: 'Adicciones',
    titulo: 'Cuadro 2 · Módulo adicciones / consumo',
    campos: [
      { id: 'sustancia_principal', label: 'Sustancia / Conducta principal', type: 'text', placeholder: 'Ej. Alcohol, ansiedad, etc.' },
      { id: 'etapa_cambio', label: 'Etapa del cambio', type: 'select', options: ['Precontemplación', 'Contemplación', 'Preparación', 'Acción', 'Mantenimiento'] },
      { id: 'fecha_ultimo_consumo', label: 'Último consumo / episodio', type: 'date' },
      { id: 'prevencion', label: 'Señales de alerta y plan de resguardo', type: 'textarea', rows: 2 }
    ]
  },
  abuso: {
    badge: 'Abuso / Trauma',
    titulo: 'Cuadro 2 · Módulo trauma / resguardo',
    campos: [
      { id: 'seguridad', label: 'Condiciones de seguridad actuales', type: 'textarea', rows: 2 },
      { id: 'red_confianza', label: 'Contacto o red de confianza', type: 'text' },
      { id: 'sintomas', label: 'Sintomatología predominante', type: 'text' },
      { id: 'coordinacion', label: 'Derivación o coordinación institucional', type: 'text' }
    ]
  },
  infanto_juvenil: {
    badge: 'Infanto-juvenil',
    titulo: 'Cuadro 2 · Módulo infanto-juvenil',
    campos: [
      { id: 'responsable', label: 'Adulto responsable / vínculo', type: 'text' },
      { id: 'contexto_escolar', label: 'Contexto escolar / rutinas', type: 'text' },
      { id: 'acuerdos', label: 'Acuerdos con cuidadores', type: 'textarea', rows: 2 }
    ]
  },
  familiar: {
    badge: 'Pareja / Familia',
    titulo: 'Cuadro 2 · Módulo pareja / familia',
    campos: [
      { id: 'integrantes', label: 'Integrantes que participan', type: 'text' },
      { id: 'dinamica', label: 'Dinámica principal observada', type: 'textarea', rows: 2 },
      { id: 'acuerdos_encuadre', label: 'Acuerdos del encuadre', type: 'text' }
    ]
  }
}

let state = {
  user: null,
  pacientes: [],
  pacienteActual: null,
  sesionesActuales: [],
  editandoConsultaId: null,
  ocultarNombres: false
}

const $ = (id) => document.getElementById(id)

function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function hoyISO() {
  return new Date().toISOString().slice(0, 10)
}

function esPacienteOculto(p) {
  const nombre = String(p?.nombre_completo || '').trim().toLowerCase()
  return NOMBRES_OCULTOS.includes(nombre)
}

function obtenerNombre(p, idx = 0) {
  if (state.ocultarNombres) return `Paciente #${p.codigo_interno || idx + 1}`
  return p.nombre_completo || p.codigo_interno || `Paciente ${idx + 1}`
}

function parsearMotivoFicha(paciente) {
  const raw = paciente?.motivo_consulta || ''
  const i = raw.indexOf(TAG_START)
  const j = raw.indexOf(TAG_END)

  let meta = {}
  let anamnesis = raw

  if (i !== -1 && j > i) {
    try {
      meta = JSON.parse(raw.slice(i + TAG_START.length, j))
      anamnesis = raw.slice(j + TAG_END.length).trim()
    } catch {
      anamnesis = raw
    }
  }

  const tipoCaso = meta.tipoCaso || (paciente?.modulo_adicciones ? 'adicciones' : 'general')
  const ficha = {
    tipoCaso,
    moduloActivo: meta.moduloActivo !== undefined ? Boolean(meta.moduloActivo) : Boolean(paciente?.modulo_adicciones || tipoCaso !== 'general'),
    estado: paciente?.estado || meta.estado || 'Activo',
    riesgo: meta.riesgo || 'Moderado',
    modulo: {
      sustancia_principal: paciente?.sustancia_principal || '',
      etapa_cambio: paciente?.etapa_cambio || 'Contemplación',
      fecha_ultimo_consumo: paciente?.fecha_ultimo_consumo || '',
      ...(meta.modulo || {})
    }
  }

  return { ficha, anamnesis }
}

function serializarMotivoFicha(ficha, anamnesis) {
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
  $('fcModuloTitulo').textContent = cfg.titulo
  $('fcModuloLabel').textContent = `${cfg.badge} activo`
  $('cuadroModulo').classList.toggle('opacity-60', !activo)

  const cont = $('fcModuloCampos')
  cont.innerHTML = ''

  cfg.campos.forEach((campo) => {
    const box = document.createElement('div')
    const lbl = document.createElement('label')
    lbl.className = 'block text-xs text-slate-600 mb-1'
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
    } else if (campo.type === 'textarea') {
      input = document.createElement('textarea')
      input.rows = campo.rows || 2
      input.placeholder = campo.placeholder || ''
      input.className = 'w-full border border-slate-300 bg-white rounded-lg px-3 py-2 text-sm'
      input.value = valores[campo.id] || ''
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
    cont.appendChild(box)
  })
}

function leerModulo() {
  const out = {}
  document.querySelectorAll('#fcModuloCampos [data-key]').forEach((el) => {
    out[el.dataset.key] = el.value.trim()
  })
  return out
}

function renderGridPacientes() {
  const q = ($('buscarPaciente').value || '').trim().toLowerCase()
  const filtro = $('filtroTipo').value
  const grid = $('gridPacientes')

  const filtrados = state.pacientes.filter((p, i) => {
    if (esPacienteOculto(p)) return false
    const { ficha } = parsearMotivoFicha(p)
    const nombre = obtenerNombre(p, i).toLowerCase()
    const codigo = String(p.codigo_interno || '').toLowerCase()
    const matchTexto = !q || nombre.includes(q) || codigo.includes(q)
    const matchTipo = filtro === 'todos' || ficha.tipoCaso === filtro
    return matchTexto && matchTipo
  })

  if (!filtrados.length) {
    grid.innerHTML = '<p class="col-span-full text-sm text-slate-400 py-8 text-center">No hay pacientes que coincidan.</p>'
    return
  }

  grid.innerHTML = filtrados.map((p, i) => {
    const { ficha } = parsearMotivoFicha(p)
    const mod = MODULOS[ficha.tipoCaso] || MODULOS.general
    const codigo = !state.ocultarNombres && p.codigo_interno ? ` · ${p.codigo_interno}` : ''
    return `
      <article class="border border-slate-200 rounded-xl p-4 bg-slate-50/40 hover:border-teal-400 hover:bg-emerald-50/30 transition space-y-2">
        <button type="button" data-id="${esc(p.id)}"
          class="btn-abrir-modal text-left font-semibold text-teal-950 underline decoration-teal-600/50 underline-offset-2 hover:text-teal-700 text-base">
          ${esc(obtenerNombre(p, i))}
        </button>
        <div class="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span class="bg-white border border-slate-200 px-2 py-0.5 rounded-full">${esc(mod.badge)}</span>
          <span>${esc(ficha.estado)}${esc(codigo)}</span>
        </div>
      </article>
    `
  }).join('')
}

function renderTimelineConsultas() {
  const cont = $('timelineConsultas')
  if (!state.sesionesActuales.length) {
    cont.innerHTML = '<p class="text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl p-4 text-center">Aún no hay consultas registradas en el historial de este paciente.</p>'
    return
  }

  cont.innerHTML = state.sesionesActuales.map((s, idx) => {
    const num = state.sesionesActuales.length - idx
    return `
      <article class="border border-slate-200 rounded-xl p-3.5 bg-white space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span class="font-bold text-teal-900">Consulta #${num}</span>
            <span class="text-slate-500">${esc(s.fecha)}</span>
            <span class="bg-emerald-50 text-emerald-900 border border-emerald-200 px-2 py-0.5 rounded-full">${esc(s.modalidad)}</span>
            ${s.estadoEmocional ? `<span class="bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full">${esc(s.estadoEmocional)}</span>` : ''}
            ${s.craving !== null && s.craving !== '' ? `<span class="bg-amber-50 text-amber-900 border border-amber-200 px-2 py-0.5 rounded-full">Craving: ${esc(s.craving)}</span>` : ''}
          </div>
          <div class="no-print flex gap-2 text-xs">
            <button type="button" data-editar-id="${esc(s.id)}" class="btn-editar-ses text-teal-700 underline">Editar</button>
            <button type="button" data-borrar-id="${esc(s.id)}" class="btn-borrar-ses text-red-600 underline">Eliminar</button>
          </div>
        </div>
        <p class="text-sm text-slate-700 whitespace-pre-line">${esc(s.notas)}</p>
        ${s.acuerdos ? `<p class="text-xs text-slate-500"><strong>Acuerdos:</strong> ${esc(s.acuerdos)}</p>` : ''}
      </article>
    `
  }).join('')
}

function resetFormConsulta() {
  state.editandoConsultaId = null
  $('sesFecha').value = hoyISO()
  $('sesModalidad').value = 'Presencial'
  $('sesEstado').value = ''
  $('sesNotas').value = ''
  $('btnGuardarConsulta').textContent = '+ Agregar al historial'
  $('btnCancelarEdicionConsulta').classList.add('hidden')
}

function setVistaModal(modo) {
  const verFicha = modo === 'ficha'
  $('seccionFichaClinica').classList.toggle('hidden', !verFicha)
  $('seccionHistorial').classList.toggle('hidden', verFicha)
  $('btnToggleFicha').classList.toggle('bg-teal-900', verFicha)
  $('btnVerHistorial').classList.toggle('bg-emerald-100', !verFicha)
}

function formatearActividad(a) {
  const tipo = a.tipo_hoja ? `${a.tipo_hoja} · ` : ''
  const estado = a.estado ? ` (${a.estado})` : ''
  if (typeof a.respuestas === 'string') return `${tipo}${a.respuestas}${estado}`
  if (a.respuestas && typeof a.respuestas === 'object') {
    const resumen = a.respuestas.titulo || a.respuestas.indicacion || a.respuestas.texto || JSON.stringify(a.respuestas)
    return `${tipo}${resumen}${estado}`
  }
  return `${tipo}Actividad${estado}`
}

async function cargarHistorialYActividades(pacienteId) {
  const [sesRes, actRes] = await Promise.all([
    client.from('sesiones').select('*').eq('paciente_id', pacienteId).order('fecha', { ascending: false }),
    client.from('actividades_pacientes').select('*').eq('paciente_id', pacienteId).order('updated_at', { ascending: false })
  ])

  if (sesRes.error) {
    $('histEstado').textContent = `Error sesiones: ${sesRes.error.message}`
  } else {
    state.sesionesActuales = (sesRes.data || []).map((s) => ({
      id: s.id,
      fecha: s.fecha ? String(s.fecha).slice(0, 10) : hoyISO(),
      modalidad: s.tipo_evento || 'Presencial',
      estadoEmocional: s.estado_animo || '',
      craving: s.nivel_craving ?? '',
      notas: s.notas_clinicas || '',
      acuerdos: s.acuerdos || ''
    }))
    $('histEstado').textContent = `${state.sesionesActuales.length} consulta(s) en historial`
    renderTimelineConsultas()
  }

  if (actRes.error) {
    $('listaActividades').innerHTML = `<li class="text-red-600">Error actividades: ${esc(actRes.error.message)}</li>`
  } else {
    const filasAct = actRes.data || []
    $('listaActividades').innerHTML = filasAct.length
      ? filasAct.map((a) => `<li class="border border-slate-200 rounded-lg p-2 bg-slate-50">${esc(formatearActividad(a))}</li>`).join('')
      : '<li class="text-slate-400">Sin actividades registradas.</li>'
  }
}

async function abrirModalFicha(paciente) {
  state.pacienteActual = paciente
  resetFormConsulta()
  setVistaModal('historial')

  const idx = state.pacientes.findIndex((x) => String(x.id) === String(paciente.id))
  const { ficha, anamnesis } = parsearMotivoFicha(paciente)

  $('modalTituloNombre').textContent = obtenerNombre(paciente, idx)
  $('modalSubtitulo').textContent = `${paciente.codigo_interno ? `Código: ${paciente.codigo_interno} · ` : ''}Estado: ${ficha.estado}`
  $('fcMensaje').textContent = ''

  $('fcNombre').value = paciente.nombre_completo || ''
  $('fcTipoCaso').value = ficha.tipoCaso
  $('fcModuloActivo').checked = ficha.moduloActivo
  $('fcEstado').value = ficha.estado
  $('fcRiesgo').value = ficha.riesgo
  $('fcAnamnesis').value = anamnesis

  renderModulo(ficha.tipoCaso, ficha.modulo, ficha.moduloActivo)
  $('modalFicha').classList.remove('hidden')
  await cargarHistorialYActividades(paciente.id)
}

function cerrarModalFicha() {
  $('modalFicha').classList.add('hidden')
  state.pacienteActual = null
  state.sesionesActuales = []
  resetFormConsulta()
  setVistaModal('historial')
}

async function cargarPacientes() {
  const { data, error } = await client.from('pacientes').select('*').order('created_at', { ascending: false })
  if (error) {
    $('statusBar').textContent = `Error: ${error.message}`
    return
  }
  state.pacientes = data || []
  const visibles = state.pacientes.filter((p) => !esPacienteOculto(p)).length
  $('statusBar').textContent = `${state.user.email} · ${visibles} pacientes`
  renderGridPacientes()
}

async function guardarFicha() {
  const p = state.pacienteActual
  if (!p) return

  const tipoCaso = $('fcTipoCaso').value
  const moduloActivo = $('fcModuloActivo').checked
  const modulo = leerModulo()

  const payload = {
    nombre_completo: $('fcNombre').value.trim() || p.nombre_completo,
    estado: $('fcEstado').value,
    modulo_adicciones: tipoCaso === 'adicciones' && moduloActivo,
    sustancia_principal: modulo.sustancia_principal ?? p.sustancia_principal ?? null,
    etapa_cambio: modulo.etapa_cambio ?? p.etapa_cambio ?? null,
    fecha_ultimo_consumo: modulo.fecha_ultimo_consumo || p.fecha_ultimo_consumo || null,
    motivo_consulta: serializarMotivoFicha(
      { tipoCaso, moduloActivo, estado: $('fcEstado').value, riesgo: $('fcRiesgo').value, modulo },
      $('fcAnamnesis').value
    )
  }

  const { error } = await client.from('pacientes').update(payload).eq('id', p.id)
  if (error) {
    $('fcMensaje').textContent = `Error al guardar: ${error.message}`
    return
  }
  $('fcMensaje').textContent = 'Ficha clínica guardada en Supabase.'
  await cargarPacientes()
  const actualizado = state.pacientes.find((x) => String(x.id) === String(p.id))
  if (actualizado) state.pacienteActual = actualizado
}

async function guardarConsulta(e) {
  e.preventDefault()
  const p = state.pacienteActual
  if (!p) return

  const fecha = $('sesFecha').value || hoyISO()
  const modalidad = $('sesModalidad').value
  const estadoAnimo = $('sesEstado').value.trim()
  const notas = $('sesNotas').value.trim()
  if (!notas) return

  const payload = {
    fecha: `${fecha}T12:00:00Z`,
    tipo_evento: modalidad,
    estado_animo: estadoAnimo || null,
    notas_clinicas: notas,
    updated_at: new Date().toISOString()
  }

  let res
  if (state.editandoConsultaId) {
    res = await client.from('sesiones').update(payload).eq('id', state.editandoConsultaId)
  } else {
    payload.paciente_id = p.id
    payload.user_id = state.user.id
    res = await client.from('sesiones').insert(payload)
  }

  if (res.error) {
    $('histEstado').textContent = `Error al guardar consulta: ${res.error.message}`
    return
  }

  resetFormConsulta()
  await cargarHistorialYActividades(p.id)
}

async function guardarActividad(e) {
  e.preventDefault()
  const p = state.pacienteActual
  const texto = $('actTexto').value.trim()
  if (!p || !texto) return

  const { error } = await client.from('actividades_pacientes').insert({
    paciente_id: p.id,
    user_id: state.user.id,
    tipo_hoja: 'indicacion',
    respuestas: { titulo: texto },
    estado: 'pendiente',
    updated_at: new Date().toISOString()
  })

  if (error) {
    alert(`Error al guardar actividad: ${error.message}`)
    return
  }
  $('actTexto').value = ''
  await cargarHistorialYActividades(p.id)
}

async function crearPaciente() {
  const nombre = $('nuevoNombre').value.trim()
  if (!nombre) return

  const tipoCaso = $('nuevoTipoCaso').value
  const codigo = `PAC-${String(state.pacientes.length + 1).padStart(3, '0')}`

  const { data, error } = await client
    .from('pacientes')
    .insert({
      user_id: state.user.id,
      codigo_interno: codigo,
      nombre_completo: nombre,
      modulo_adicciones: tipoCaso === 'adicciones',
      estado: 'Activo',
      motivo_consulta: serializarMotivoFicha(
        { tipoCaso, moduloActivo: true, estado: 'Activo', riesgo: 'Moderado', modulo: {} },
        ''
      )
    })
    .select()
    .single()

  if (error) {
    alert(`Error al crear paciente: ${error.message}`)
    return
  }

  $('modalNuevo').classList.add('hidden')
  $('nuevoNombre').value = ''
  await cargarPacientes()
  if (data) abrirModalFicha(data)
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
  $('btnToggleNombres').textContent = state.ocultarNombres ? 'Mostrar nombres' : 'Ocultar nombres'
  renderGridPacientes()
  if (state.pacienteActual && !$('modalFicha').classList.contains('hidden')) {
    const idx = state.pacientes.findIndex((x) => String(x.id) === String(state.pacienteActual.id))
    $('modalTituloNombre').textContent = obtenerNombre(state.pacienteActual, idx)
  }
})

$('buscarPaciente').addEventListener('input', renderGridPacientes)
$('filtroTipo').addEventListener('change', renderGridPacientes)

$('gridPacientes').addEventListener('click', (e) => {
  const btn = e.target.closest('.btn-abrir-modal')
  if (!btn) return
  const pac = state.pacientes.find((x) => String(x.id) === String(btn.dataset.id))
  if (pac) abrirModalFicha(pac)
})

$('btnCerrarModalFicha').addEventListener('click', cerrarModalFicha)
$('modalFicha').addEventListener('click', (e) => {
  if (e.target === $('modalFicha')) cerrarModalFicha()
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('modalFicha').classList.contains('hidden')) cerrarModalFicha()
})

$('btnToggleFicha').addEventListener('click', () => setVistaModal('ficha'))
$('btnOcultarFicha').addEventListener('click', () => setVistaModal('historial'))
$('btnVerHistorial').addEventListener('click', () => setVistaModal('historial'))

$('fcTipoCaso').addEventListener('change', (e) => {
  renderModulo(e.target.value, leerModulo(), $('fcModuloActivo').checked)
})
$('fcModuloActivo').addEventListener('change', (e) => {
  renderModulo($('fcTipoCaso').value, leerModulo(), e.target.checked)
})

$('btnGuardarFicha').addEventListener('click', guardarFicha)
$('btnImprimirFicha').addEventListener('click', () => window.print())

$('formConsulta').addEventListener('submit', guardarConsulta)
$('btnCancelarEdicionConsulta').addEventListener('click', resetFormConsulta)

$('timelineConsultas').addEventListener('click', async (e) => {
  const btnEdit = e.target.closest('.btn-editar-ses')
  if (btnEdit) {
    const ses = state.sesionesActuales.find((s) => String(s.id) === String(btnEdit.dataset.editarId))
    if (!ses) return
    state.editandoConsultaId = ses.id
    $('sesFecha').value = ses.fecha
    $('sesModalidad').value = ses.modalidad
    $('sesEstado').value = ses.estadoEmocional
    $('sesNotas').value = ses.notas
    $('btnGuardarConsulta').textContent = 'Guardar cambios de consulta'
    $('btnCancelarEdicionConsulta').classList.remove('hidden')
    return
  }

  const btnDel = e.target.closest('.btn-borrar-ses')
  if (btnDel && state.pacienteActual) {
    if (!confirm('¿Eliminar esta consulta del historial?')) return
    const { error } = await client.from('sesiones').delete().eq('id', btnDel.dataset.borrarId)
    if (error) {
      $('histEstado').textContent = `Error al eliminar: ${error.message}`
      return
    }
    await cargarHistorialYActividades(state.pacienteActual.id)
  }
})

$('formActividad').addEventListener('submit', guardarActividad)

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
    cerrarModalFicha()
    $('appView').classList.add('hidden')
    $('loginView').classList.remove('hidden')
  }
})
