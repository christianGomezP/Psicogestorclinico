const SUPABASE_URL = 'https://ebybcsqwtfgcybfdcxsx.supabase.co/rest/v1/' 
const SUPABASE_ANON_KEY = 'sb_publishable_jqsFpWoT6Im0Kp5z-597Ew_L8uyf-3J '

const client = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

let currentUser = null
let patients = []
let selectedPatient = null
let timelineEvents = []
let hideNames = false
let saveTimer = null

const loginView = document.getElementById('login-view')
const appView = document.getElementById('app-view')
const loginForm = document.getElementById('login-form')
const loginError = document.getElementById('login-error')
const patientList = document.getElementById('patient-list')
const searchPatientInput = document.getElementById('search-patient')
const emptyState = document.getElementById('empty-state')
const patientDetail = document.getElementById('patient-detail')
const saveStatus = document.getElementById('save-status')
const filterEventType = document.getElementById('filter-event-type')

async function init() {
  const { data } = await client.auth.getSession()
  if (data.session) {
    currentUser = data.session.user
    showApp()
  }
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault()
  loginError.classList.add('hidden')
  const email = document.getElementById('login-email').value.trim()
  const password = document.getElementById('login-password').value

  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error) {
    loginError.textContent = 'No se pudo iniciar sesión. Verifica correo y contraseña.'
    loginError.classList.remove('hidden')
    return
  }
  currentUser = data.user
  showApp()
})

document.getElementById('logout-btn').addEventListener('click', async () => {
  await client.auth.signOut()
  location.reload()
})

document.getElementById('toggle-privacy').addEventListener('click', (e) => {
  hideNames = !hideNames
  e.target.textContent = hideNames ? 'Mostrar nombres' : 'Ocultar nombres'
  renderPatients()
  if (selectedPatient) renderSelectedHeader()
})

searchPatientInput.addEventListener('input', renderPatients)
filterEventType.addEventListener('change', renderTimeline)

function showApp() {
  loginView.classList.add('hidden')
  appView.classList.remove('hidden')
  loadPatients()
}

async function loadPatients() {
  const { data, error } = await client
    .from('pacientes')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Error cargando pacientes:', error)
    saveStatus.textContent = 'Error al cargar pacientes'
    return
  }
  patients = data || []
  renderPatients()
}

function renderPatients() {
  const query = searchPatientInput.value.trim().toLowerCase()
  patientList.innerHTML = ''

  const filtered = patients.filter((p) => {
    const matchCode = (p.codigo_interno || '').toLowerCase().includes(query)
    const matchName = hideNames ? false : (p.nombre_completo || '').toLowerCase().includes(query)
    return !query || matchCode || matchName
  })

  if (filtered.length === 0) {
    patientList.innerHTML = '<p class="text-xs text-slate-400 p-3 text-center">Sin pacientes para mostrar.</p>'
    return
  }

  filtered.forEach((p) => {
    const btn = document.createElement('button')
    const isActive = selectedPatient && selectedPatient.id === p.id
    btn.className = `w-full text-left px-3 py-2.5 rounded-xl text-sm transition cursor-pointer ${
      isActive ? 'bg-teal-50 text-teal-800 font-medium border border-teal-200' : 'hover:bg-slate-100 text-slate-700'
    }`
    const label = hideNames ? p.codigo_interno : `${p.nombre_completo} (${p.codigo_interno})`
    btn.textContent = label
    btn.addEventListener('click', () => selectPatient(p))
    patientList.appendChild(btn)
  })
}

document.getElementById('new-patient-btn').addEventListener('click', async () => {
  const nombre = prompt('Nombre completo del paciente:')
  if (!nombre || !nombre.trim()) return
  const codigo = `PAC-${String(patients.length + 1).padStart(3, '0')}`

  const { data, error } = await client
    .from('pacientes')
    .insert({
      user_id: currentUser.id,
      nombre_completo: nombre.trim(),
      codigo_interno: codigo,
      modulo_adicciones: true,
      etapa_cambio: 'Contemplación',
      estado: 'activo'
    })
    .select()
    .single()

  if (error) {
    alert('Error al crear paciente: ' + error.message)
    return
  }
  patients.unshift(data)
  renderPatients()
  selectPatient(data)
})

function selectPatient(patient) {
  selectedPatient = patient
  emptyState.classList.add('hidden')
  patientDetail.classList.remove('hidden')
  renderPatients()
  renderSelectedHeader()

  document.getElementById('toggle-addiction').checked = Boolean(patient.modulo_adicciones)
  document.getElementById('addiction-panel').classList.toggle('hidden', !patient.modulo_adicciones)
  document.getElementById('field-status').value = patient.estado || 'activo'
  document.getElementById('field-substance').value = patient.sustancia_principal || ''
  document.getElementById('field-stage').value = patient.etapa_cambio || 'Contemplación'
  document.getElementById('field-last-use').value = patient.fecha_ultimo_consumo || ''

  loadTimeline(patient.id)
}

function renderSelectedHeader() {
  if (!selectedPatient) return
  const title = hideNames ? selectedPatient.codigo_interno : selectedPatient.nombre_completo
  document.getElementById('patient-title').textContent = title
  document.getElementById('patient-subtitle').textContent =
    `Código: ${selectedPatient.codigo_interno} • Etapa: ${selectedPatient.etapa_cambio || 'Sin etapa'}`
}

function schedulePatientSave() {
  if (!selectedPatient) return
  saveStatus.textContent = 'Guardando...'
  clearTimeout(saveTimer)
  saveTimer = setTimeout(async () => {
    const updates = {
      modulo_adicciones: document.getElementById('toggle-addiction').checked,
      estado: document.getElementById('field-status').value,
      sustancia_principal: document.getElementById('field-substance').value.trim(),
      etapa_cambio: document.getElementById('field-stage').value,
      fecha_ultimo_consumo: document.getElementById('field-last-use').value || null
    }
    const { error } = await client
      .from('pacientes')
      .update(updates)
      .eq('id', selectedPatient.id)

    if (!error) {
      Object.assign(selectedPatient, updates)
      renderSelectedHeader()
      saveStatus.textContent = 'Guardado ✓'
    } else {
      console.error('Error al actualizar paciente:', error)
      saveStatus.textContent = 'Error al guardar'
    }
  }, 600)
}

document.getElementById('toggle-addiction').addEventListener('change', (e) => {
  document.getElementById('addiction-panel').classList.toggle('hidden', !e.target.checked)
  schedulePatientSave()
})
document.getElementById('field-status').addEventListener('change', schedulePatientSave)
document.getElementById('field-substance').addEventListener('input', schedulePatientSave)
document.getElementById('field-stage').addEventListener('change', schedulePatientSave)
document.getElementById('field-last-use').addEventListener('change', schedulePatientSave)

document.getElementById('save-event-btn').addEventListener('click', async () => {
  if (!selectedPatient) return
  const notas = document.getElementById('session-notes').value.trim()
  if (!notas) {
    alert('Escribe una nota clínica antes de guardar.')
    return
  }

  const tipo = document.getElementById('event-type').value
  const animo = document.getElementById('event-mood').value.trim()
  const acuerdos = document.getElementById('session-agreements').value.trim()
  const cravingRaw = Number(document.getElementById('event-craving').value)
  const craving = Number.isNaN(cravingRaw) ? 0 : Math.min(10, Math.max(0, cravingRaw))

  saveStatus.textContent = 'Guardando sesión...'
  const { error } = await client.from('sesiones').insert({
    user_id: currentUser.id,
    paciente_id: selectedPatient.id,
    tipo_evento: tipo,
    estado_animo: animo || null,
    nivel_craving: craving,
    notas_clinicas: notas,
    acuerdos: acuerdos || null
  })

  if (error) {
    alert('Error al guardar sesión: ' + error.message)
    saveStatus.textContent = 'Error al guardar'
    return
  }

  document.getElementById('session-notes').value = ''
  document.getElementById('event-mood').value = ''
  document.getElementById('session-agreements').value = ''
  document.getElementById('event-craving').value = '0'
  saveStatus.textContent = 'Sesión guardada ✓'
  loadTimeline(selectedPatient.id)
})

async function loadTimeline(patientId) {
  const container = document.getElementById('timeline-list')
  container.innerHTML = '<p class="text-xs text-slate-400">Cargando historial...</p>'

  const { data, error } = await client
    .from('sesiones')
    .select('*')
    .eq('paciente_id', patientId)
    .order('fecha', { ascending: false })

  if (error) {
    console.error('Error cargando historial:', error)
    container.innerHTML = '<p class="text-xs text-red-500">No se pudo cargar el historial.</p>'
    return
  }

  timelineEvents = data || []
  renderTimeline()
}

function renderTimeline() {
  const container = document.getElementById('timeline-list')
  const selectedFilter = filterEventType.value

  const items = timelineEvents.filter((item) =>
    selectedFilter === 'todos' ? true : item.tipo_evento === selectedFilter
  )

  if (items.length === 0) {
    container.innerHTML = '<p class="text-xs text-slate-400">Aún no hay registros para este filtro.</p>'
    return
  }

  container.innerHTML = ''
  items.forEach((item) => {
    const fecha = new Date(item.fecha).toLocaleString('es-CL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })

    const badgeStyle =
      item.tipo_evento === 'hito'
        ? 'bg-emerald-100 text-emerald-800'
        : item.tipo_evento === 'deslice'
        ? 'bg-amber-100 text-amber-800'
        : 'bg-slate-100 text-slate-700'

    const moodText = item.estado_animo ? ` • Ánimo: ${item.estado_animo}` : ''
    const agreementsHtml = item.acuerdos
      ? `<p class="text-xs text-teal-800 bg-teal-50 border border-teal-100 rounded-lg px-3 py-2 mt-2"><strong>Acuerdos / tarea:</strong> ${item.acuerdos}</p>`
      : ''

    const card = document.createElement('div')
    card.className = 'bg-white border border-slate-200 rounded-2xl p-4 space-y-2 shadow-xs'
    card.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span class="px-2.5 py-0.5 rounded-md font-medium uppercase ${badgeStyle}">${item.tipo_evento}</span>
        <span class="text-slate-400">${fecha} • Craving: ${item.nivel_craving ?? 0}/10${moodText}</span>
      </div>
      <p class="text-sm text-slate-700 whitespace-pre-line">${item.notas_clinicas || ''}</p>
      ${agreementsHtml}
    `
    container.appendChild(card)
  })
}

init()
