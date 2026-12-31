const $ = selector => document.querySelector(selector)
const form = $('form')
const field = $('#wish')
const send = $('form button')
const dialog = $('dialog')
const steps = [...document.querySelectorAll('.step')]
const envelope = '<svg viewBox="0 0 24 24"><rect x="2" y="4.5" width="20" height="15" rx="2"/><path d="m3 6 9 7 9-7"/></svg>'
const tick = '<svg viewBox="0 0 24 24"><path d="m4 12 5 5L20 6"/></svg>'
const lock = '<svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>'
let state = { total: 0 }
let busy = false
let view = ''

const weather = $('#weather')
const snow = $('#snow')
function snowfall(on) {
  weather.setAttribute('aria-pressed', on)
  snow.hidden = !on
}
for (let i = 0; i < 65; i++) {
  const flake = document.createElement('i')
  flake.style.left = Math.random() * 100 + '%'
  flake.style.setProperty('--size', 1 + Math.random() * 3 + 'px')
  flake.style.animationDuration = 9 + Math.random() * 16 + 's'
  flake.style.animationDelay = -Math.random() * 25 + 's'
  snow.append(flake)
}
snowfall(!matchMedia('(prefers-reduced-motion: reduce)').matches)
weather.onclick = () => snowfall(snow.hidden)

function render() {
  const { total, wish } = state
  form.hidden = total >= 5
  $('#complete').hidden = total < 5
  $('#number').textContent = Math.min(5, total + 1)
  $('#status').textContent = 'Отправлено ' + total + ' из 5'
  steps.forEach((step, i) => {
    const done = total > i
    step.classList.toggle('done', done)
    if (!step.matches('button')) {
      step.innerHTML = done ? tick : envelope
      return
    }
    const name = i === 2 ? (done && wish ? 'Твоё письмо' : 'Пожелание') : 'Рецепт утки'
    step.querySelector('span').innerHTML = (done ? '' : lock) + name
    step.setAttribute('aria-label', done ? name : name + ' · нужно посланий: ' + (i + 1))
  })
}

function modal(type, title, image, button = 'Понятно') {
  view = type
  $('#heading').textContent = title
  $('#prize').src = image + '.webp'
  $('#next').textContent = button
  $('#details').replaceChildren()
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
  return $('#details')
}
function paragraph(text, tag = 'p') {
  const element = document.createElement(tag)
  element.textContent = text
  $('#details').append(element)
  return element
}
function invite() {
  const link = paragraph('Скопировать ссылку для друзей', 'button')
  link.id = 'invite'
  link.onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.origin + '/')
      link.textContent = 'Ссылка скопирована!'
    } catch {
      link.replaceWith(location.origin + '/')
    }
  }
}

function showLetter() {
  if (state.total < 3) {
    modal('locked', 'Пожелание за 3 письма', 'letter')
    paragraph('После третьего послания здесь появится письмо от другого человека.')
  } else if (state.wish) {
    modal('wish', 'Письмо для тебя', 'letter', state.total === 5 ? 'Закрыть' : 'Писать дальше')
    paragraph(state.wish, 'blockquote')
  } else {
    modal('waiting', 'Ждём письмо для тебя', 'letter', state.total === 5 ? 'Закрыть' : 'Писать дальше')
    paragraph('В ящике пока нет свободных писем от других людей. Загляни сюда позже или пригласи друзей по ссылке.')
    if (state.total < 5) paragraph('Пока ждёшь, можешь дописать оставшиеся послания и открыть рецепт.')
    invite()
  }
}

function showRecipe() {
  if (!state.recipe) {
    modal('locked', 'Рецепт за 5 писем', 'duck')
    paragraph('Отправь пять посланий, чтобы узнать, как приготовить утку в духовке с румяной корочкой.')
    return
  }
  modal('recipe', state.recipe.title, 'duck', 'Закрыть')
  paragraph(state.recipe.ingredients)
  const list = document.createElement('ol')
  for (const step of state.recipe.steps) {
    const item = document.createElement('li')
    item.textContent = step
    list.append(item)
  }
  $('#details').append(list)
  const source = paragraph('Температура готовности птицы · FoodSafety.gov', 'a')
  source.href = 'https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures'
  source.target = '_blank'
  source.rel = 'noopener noreferrer'
}
$('#readRecipe').onclick = $('#recipe').onclick = showRecipe
$('#readLetter').onclick = $('#inbox').onclick = showLetter
$('#help').onclick = () => {
  modal('help', 'Как это работает?', 'letter').append($('#rules').content.cloneNode(true))
  invite()
}
$('#next').onclick = $('#close').onclick = () => dialog.close()
dialog.addEventListener('close', () => { view = '' })
dialog.onclick = event => {
  if (event.target !== dialog) return
  const box = dialog.getBoundingClientRect()
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close()
}

async function post(message) {
  const response = await fetch('/api/post', message ? {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({message})
  } : {})
  const body = await response.json()
  if (!response.ok) throw new Error(body.error)
  return body
}
function failure(error) {
  $('#error').textContent = error instanceof TypeError ? 'Нет связи с почтой. Попробуй ещё раз.' : error.message
}
async function refresh() {
  if (busy || document.hidden) return
  busy = true
  send.disabled = true
  try {
    const previous = state
    state = await post()
    if (state.total === previous.total && state.wish === previous.wish && steps[0].hasChildNodes()) return
    render()
    if (state.wish && !previous.wish) {
      if (view === 'waiting') showLetter()
      else $('#status').textContent = 'Пришло письмо! Нажми на конверт.'
    }
  } catch (error) {
    failure(error)
  } finally {
    busy = false
    send.disabled = false
  }
}
function updateLength() {
  $('#length').textContent = field.value.length + ' / 300'
  $('#error').textContent = ''
}
field.oninput = updateLength
form.onsubmit = async event => {
  event.preventDefault()
  if (busy) return
  if (!/\p{L}/u.test(field.value)) {
    $('#error').textContent = 'Сначала напиши пожелание словами.'
    field.focus()
    return
  }
  busy = true
  send.disabled = true
  field.readOnly = true
  try {
    const waiting = state.wish === null
    state = await post(field.value)
    field.value = ''
    updateLength()
    render()
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      steps[state.total - 1].animate([
        { transform: 'scale(.85)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }
      ], { duration: 430 })
    }
    if (state.total === 3) showLetter()
    else if (state.total === 5) showRecipe()
    else {
      $('#status').textContent = 'Письмо отправлено! ' + state.total + ' из 5'
      if (waiting && state.wish) showLetter()
      else field.focus()
    }
  } catch (error) {
    failure(error)
  } finally {
    send.disabled = false
    field.readOnly = false
    busy = false
  }
}
document.addEventListener('visibilitychange', refresh)
setInterval(() => {
  if (state.wish === null) refresh()
}, 12000)
refresh()
