const $ = (id) => document.getElementById(id);

const TEMPERATURES = [20, 80, 130, 180];
const STATUSES = [
  'Духовка пока холодная. Первое письмо её включит.',
  'Духовка греется. Ещё 2 письма до ответа и рецепта.',
  'Утка подрумянилась. Осталось одно письмо.',
  'Утка готова! Рецепт ниже.',
];
const PLACEHOLDERS = [
  'Пусть в новом году…',
  'Желаю, чтобы однажды утром…',
  'А ещё пусть за вашим столом…',
];

const smooth = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
let shownWish = null;

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function api(path, options) {
  let response;
  try {
    response = await fetch(path, options);
  } catch {
    throw new Error('Нет связи с почтой. Проверьте интернет и попробуйте ещё раз.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? 'На почте сбой. Попробуйте ещё раз.');
  return data;
}

function reveal(section, heading) {
  heading.focus({ preventScroll: true });
  section.scrollIntoView({ behavior: smooth, block: 'start' });
}

function openWish() {
  $('envelope').hidden = true;
  $('postcard').hidden = false;
}

function renderWish(wish, sealed) {
  $('arrived').hidden = !wish;
  if (!wish || (shownWish && shownWish.text === wish.text)) return;
  shownWish = wish;
  $('wish-text').textContent = wish.text;
  $('wish-sign').textContent = wish.sign || 'Без подписи';
  $('envelope').hidden = !sealed;
  $('postcard').hidden = sealed;
}

function renderSent(letters) {
  $('sent').hidden = letters.length === 0;
  $('sent-list').replaceChildren(...letters.map((letter) => {
    const item = el('li');
    item.append(
      el('span', letter.text, 'hand'),
      el('small', 'засчитано', 'done'),
    );
    return item;
  }));
}

function renderRecipe(recipe) {
  $('recipe').hidden = !recipe;
  if (!recipe) return;
  $('recipe-title').textContent = recipe.title;
  $('recipe-tip').textContent = recipe.tip;
  $('recipe-facts').replaceChildren(...recipe.facts.map(([name, value]) => {
    const row = el('div');
    row.append(el('dt', name), el('dd', value));
    return row;
  }));
  $('recipe-ingredients').replaceChildren(...recipe.ingredients.flatMap(({ group, items }) => {
    const list = el('ul');
    list.append(...items.map(([name, amount]) => {
      const item = el('li');
      item.append(el('span', name), el('span', amount));
      return item;
    }));
    return [el('h3', group), list];
  }));
  $('recipe-steps').replaceChildren(...recipe.steps.map(([title, text]) => {
    const item = el('li');
    const body = el('div');
    body.append(el('h3', title), el('p', text));
    item.append(body);
    return item;
  }));
}

function render({ letters, wish, recipe }, { sealed = false } = {}) {
  const count = Math.min(letters.length, 3);
  document.body.dataset.count = count;
  $('temp').textContent = `${TEMPERATURES[count]} °C`;
  $('status').textContent = STATUSES[count];
  $('garland').setAttribute('aria-label', `Отправлено писем: ${count} из 3`);
  [...$('garland').children].forEach((bulb, i) => bulb.classList.toggle('lit', i < count));

  $('form').hidden = count >= 3;
  if (count < 3) {
    $('text-label').textContent = `Письмо ${count + 1} из 3`;
    $('text').placeholder = PLACEHOLDERS[count];
  }
  renderWish(wish, sealed);
  renderSent(letters);
  renderRecipe(recipe);
}

$('envelope').addEventListener('click', () => {
  openWish();
  $('arrived-title').focus({ preventScroll: true });
});
$('print').addEventListener('click', () => window.print());

$('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if ($('send').disabled) return;
  $('error').textContent = '';
  $('send').disabled = true;
  try {
    const state = await api('/api/letters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: $('text').value, sign: $('sign').value }),
    });
    $('text').value = '';
    render(state, { sealed: true });
    if (state.recipe) {
      // Даём дверце открыться, прежде чем увести взгляд к письму; рецепт под ним.
      setTimeout(() => reveal($('arrived'), $('arrived-title')), smooth === 'smooth' ? 2200 : 0);
    } else $('text').focus();
  } catch (error) {
    $('error').textContent = error.message;
    $('text').focus();
  } finally {
    $('send').disabled = false;
  }
});

try {
  render(await api('/api/me'));
} catch (error) {
  $('status').textContent = `${error.message} Затем обновите страницу.`;
}
