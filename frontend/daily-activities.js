const foods = [
  ['🍲', 'Dal'], ['🍚', 'Rice'], ['🐟', 'Fish'], ['🥬', 'Leafy greens'],
  ['🥚', 'Egg'], ['🍌', 'Banana'], ['🥛', 'Milk'], ['🥣', 'Yogurt'],
];

export function showFoodDiary(main, accountId) {
  const key = 'shongi.meals.' + (accountId || 'guest');
  let entries = [];
  try { entries = JSON.parse(sessionStorage.getItem(key) || '[]'); } catch { /* Start with an empty diary. */ }
  if (!Array.isArray(entries)) entries = [];
  main.innerHTML = `<div class="page-content"><div class="intro"><h1>Food diary</h1><p>Record what you ate to discuss with your nutritionist.</p></div>
    <section class="panel"><h2>Add a food</h2><form id="meal-entry"><label>Meal<select name="meal"><option>Breakfast</option><option>Lunch</option><option>Dinner</option><option>Snack</option></select></label>
    <div class="food-options">${foods.map(([icon,label]) => `<button type="button" class="button secondary" data-food="${label}"><span class="food-icon" aria-hidden="true">${icon}</span>${label}</button>`).join('')}</div>
    <div class="form-actions" aria-label="Portion choices"><button type="button" class="button secondary" data-portion="Half a bowl">Half a bowl</button><button type="button" class="button secondary" data-portion="One bowl">One bowl</button><button type="button" class="button quiet" data-portion="">Enter my own</button></div><label>Food and portion<input name="food" maxlength="120" required placeholder="For example, one bowl of dal"></label>
    <button class="button" type="submit">Add to diary</button></form></section>
    <section class="panel daily-log"><h2>Meal summary</h2><p class="muted">Saved in this browser tab for this session.</p><ul class="rows"></ul><p role="status"></p></section></div>`;
  const form = main.querySelector('#meal-entry');
  const input = form.elements.food;
  const list = main.querySelector('.daily-log ul');
  const status = main.querySelector('.daily-log [role=status]');
  function display() {
    list.replaceChildren();
    for (const entry of entries) {
      const row = document.createElement('li');
      row.className = 'row';
      row.textContent = new Date(entry.at).toLocaleDateString() + ' · ' + entry.meal + ' · ' + entry.food;
      list.append(row);
    }
    if (!entries.length) status.textContent = 'Your first food entry will appear here.';
  }
  let chosenFood = '';
  form.addEventListener('click', event => {
    const choice = event.target.closest('[data-food]');
    if (choice) { chosenFood = choice.dataset.food; input.value = chosenFood; }
    const portion = event.target.closest('[data-portion]');
    if (portion) { const food = chosenFood || input.value.trim(); input.value = [food, portion.dataset.portion].filter(Boolean).join(' - '); input.focus(); }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!input.value.trim()) { input.value = ''; input.reportValidity(); return; }
    entries.unshift({ at: Date.now(), meal: form.elements.meal.value, food: input.value.trim() });
    display();
    try { sessionStorage.setItem(key, JSON.stringify(entries)); status.textContent = 'Food added to your diary.'; }
    catch { status.textContent = 'Food added for this visit. Browser storage is unavailable.'; }
    chosenFood = ''; input.value = '';
  });
  display();
}

export function showMemoryGame(main) {
  main.innerHTML = `<div class="page-content"><div class="intro"><h1>Memory pairs</h1><p>Turn over two cards and look for matching foods. Take as much time as you like.</p></div><section class="panel"><h2>Choose your round</h2><label>Number of pairs<select id="pair-count"><option value="2">2 pairs</option><option value="4">4 pairs</option></select></label><div class="memory-grid"></div><p role="status" class="memory-status"></p><div class="form-actions"><button class="button" id="next-turn" hidden>Cover these cards</button><button class="button secondary" id="new-round">New game</button></div></section></div>`;
  const board = main.querySelector('.memory-grid');
  const status = main.querySelector('.memory-status');
  const next = main.querySelector('#next-turn');
  let selected = [];
  let pairs = 0;
  function cover(card) {
    card.textContent = 'Card ' + card.dataset.number;
    card.removeAttribute('aria-pressed');
  }
  function start() {
    const count = Number(main.querySelector('#pair-count').value);
    const deck = [...foods.slice(0, count), ...foods.slice(0, count)];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    pairs = 0;
    selected = [];
    next.hidden = true;
    board.replaceChildren();
    deck.forEach(([icon, label], index) => {
      const card = document.createElement('button');
      card.className = 'button secondary';
      card.dataset.number = index + 1;
      cover(card);
      card.onclick = () => {
        if (selected.length === 2 || selected.includes(card)) return;
        card.textContent = icon + ' ' + label;
        card.setAttribute('aria-pressed', 'true');
        selected.push(card);
        if (selected.length < 2) { status.textContent = label + '. Choose one more card.'; return; }
        if (selected[0].textContent === card.textContent) {
          pairs++;
          for (const item of selected) { item.disabled = true; item.textContent += ' ✓'; }
          selected = [];
          status.textContent = pairs === count ? 'You found all ' + count + ' pairs!' : 'A match! ' + pairs + ' of ' + count + ' pairs found.';
          (board.querySelector('button:not(:disabled)') || main.querySelector('#new-round')).focus();
        } else {
          status.textContent = 'Different foods. Cover these cards when you’re ready.';
          next.hidden = false;
          next.focus();
        }
      };
      board.append(card);
    });
    status.textContent = 'Choose your first card.';
  }
  next.onclick = () => {
    selected.forEach(cover);
    selected[0].focus();
    selected = [];
    next.hidden = true;
    status.textContent = 'Choose two cards.';
  };
  main.querySelector('#pair-count').onchange = start;
  main.querySelector('#new-round').onclick = () => { start(); board.firstElementChild.focus(); };
  start();
}
