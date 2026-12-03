import { mountDay, stopDay, readingSettings, decorateContacts, getEmergencyContact, saveEmergencyContact, getDemoChecklist, setDemoChecklistDay } from './comfort.js';
import { greeting, mountCompanionPlayer } from './companion-player.js';
import { showFoodDiary, showMemoryGame } from './daily-activities.js';

const icons = {
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8Z"/>',
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-7h6v7"/>',
  pill: '<path d="M9 4a5.7 5.7 0 0 1 8 8l-5 5a5.7 5.7 0 0 1-8-8l5-5Z" transform="translate(2 2)"/><path d="m8.5 8.5 7 7"/>',
  chat: '<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H5l1.4-3A8.5 8.5 0 1 1 21 11.5Z"/><path d="M9 11h6m-6 3h4"/>',
  companion: '<circle cx="12" cy="12" r="8.5"/><path d="M9 10h.01M15 10h.01M8.5 13.5a4.2 4.2 0 0 0 7 0"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  bag: '<path d="M5 7h14l2 14H3L5 7Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 3 3v1m0 3h.01"/>',
  user: '<circle cx="12" cy="8" r="3"/><path d="M5 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  phone: '<path d="M8 3H5a2 2 0 0 0-2 2 16 16 0 0 0 16 16 2 2 0 0 0 2-2v-3l-5-2-2 2a12 12 0 0 1-6-6l2-2-2-5Z"/>',
  scan: '<path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4M7 12h10"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  play: '<path d="M8 5l12 7-12 7z"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  sound: '<path d="M11 4 5 9H2v6h3l6 5zM15 9a4 4 0 0 1 0 6m2.5-8a7 7 0 0 1 0 10"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  game: '<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M7.5 12h4M9.5 10v4M15 11h.01M17 13h.01"/>',
  food: '<path d="M4 11h16a8 8 0 0 1-16 0Z"/><path d="M7 11c0-2 2-3.2 5-3.2s5 1.2 5 3.2M9 19h6"/>',
  alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.5L13.7 3.9a2 2 0 0 0-3.4 0Z"/>',
  arrowLeft: '<path d="m15 18-6-6 6-6"/>',
  arrowRight: '<path d="m9 6 6 6-6 6"/>',
};

const main = document.querySelector('#main');
const dialog = document.querySelector('#dialog');
const notification = document.querySelector('#notification');
const titles = {
  today: 'Home',
  medications: 'Medications',
  companion: 'Companion',
  'check-ins': 'Check-ins',
  orders: 'Orders',
  scan: 'Scan prescription',
  food: 'Food diary',
  games: 'Memory pairs',
};
const companionIntro = 'Tell Shongi how you’re feeling today, or just stay for a friendly chat.';
const storageKey = 'shongi.session';
let session = readSession();
let data;
let loadError = '';
let messages = [];
let noticeTimer;
let companionPlayer;

function readSession() {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey));
    return value?.token && value?.account && Date.parse(value.expiresAt) > Date.now() ? value : null;
  } catch {
    return null;
  }
}

function setSession(value) {
  session = value;
  data = undefined;
  loadError = '';
  messages = [];
  try {
    if (value) sessionStorage.setItem(storageKey, JSON.stringify(value));
    else sessionStorage.removeItem(storageKey);
  } catch {
    // The active browser tab can still use the session.
  }
}

const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
const tile = (name, color = '') => `<span class="tile-icon ${color}">${icon(name)}</span>`;
const button = (label, action, options = {}) => `<button type="button" class="button ${options.style ?? ''}" data-action="${action}"${options.id ? ` data-id="${esc(options.id)}"` : ''}>${options.icon ? icon(options.icon) : ''}${label}</button>`;
const empty = message => `<p class="empty">${message}</p>`;

function dateText(value, options) {
  return new Intl.DateTimeFormat('en', options).format(new Date(value));
}

function timeText(time) {
  const [hour, minute] = time.split(':').map(Number);
  return dateText(Date.UTC(2000, 0, 1, hour, minute), { hour: 'numeric', minute: 'numeric', timeZone: 'UTC' });
}

function callTime(checkIn) {
  return dateText(checkIn.scheduledAt, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: 'numeric', timeZone: session?.account.timezone ?? 'Asia/Dhaka' });
}

function activeData() {
  const active = session ? data : demoData();
  if (!session && active) {
    for (const med of active.medications) {
      if (demoTaken.has(med.id)) med.status = 'taken';
    }
  }
  return active;
}

const demoTaken = new Set();
function demoData() {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Dhaka' }).format(new Date());
  const sampleCall = new Date(today + 'T16:00:00+06:00');
  return {
    date: today,
    medications: [
      { id: 'demo-morning', label: 'Morning medicine', reminderTime: '08:00', status: 'taken' },
      { id: 'demo-midday', label: 'Midday medicine', reminderTime: '13:00', status: 'unconfirmed' },
      { id: 'demo-evening', label: 'Evening medicine', reminderTime: '20:00', status: 'unconfirmed' },
    ],
    upcomingCheckIns: [{ id: 'demo-call', contactName: 'Amina Rahman', scheduledAt: sampleCall.toISOString() }],
    weekChecklist: getDemoChecklist('Asia/Dhaka'),
  };
}

async function request(path, { method = 'GET', body, authenticated = true } = {}) {
  const headers = { Accept: 'application/json' };
  if (authenticated && session) headers.Authorization = `Bearer ${session.token}`;
  if (body) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(path, { method, headers, body: body && JSON.stringify(body), cache: 'no-store' });
  } catch {
    throw new Error('Could not reach Shongi. Check your connection and try again.');
  }
  if (response.status === 204) return;
  const payload = await response.json().catch(() => ({}));
  if (response.ok) return payload;
  if (response.status === 401 && authenticated && session) {
    setSession(null);
    render();
    notify('Your session expired. Please sign in again.');
  }
  const message = Array.isArray(payload.message) ? payload.message.map(issue => issue.message).join(' ') : payload.message;
  throw new Error(message || 'Something went wrong. Please try again.');
}

async function refresh() {
  if (!session) return;
  const activeSession = session;
  try {
    const updated = await request('/today');
    if (session !== activeSession) return;
    data = updated;
    loadError = '';
  } catch (error) {
    if (session !== activeSession) return;
    loadError = error.message;
  }
  if (page() !== 'companion' || !main.querySelector('#chat-form')) render();
}

function page() {
  const hash = location.hash.slice(1);
  return Object.hasOwn(titles, hash) ? hash : 'today';
}

function medsPanel(meds, detailed = false) {
  const visible = detailed ? meds : meds.slice(0, 3);
  const rows = visible.map(med => {
    const taken = med.status === 'taken';
    const rowId = `med-${esc(med.id)}`;
    return `<li class="row medication-row" aria-labelledby="${rowId}-name">
      <div class="row-info"><strong id="${rowId}-name">${esc(med.label)}</strong><span class="med-time">${timeText(med.reminderTime)}</span></div>
      <span class="badge ${taken ? 'is-taken' : 'is-unconfirmed'}" id="${rowId}-status" tabindex="-1">${icon(taken ? 'check' : 'clock')} ${taken ? 'Taken' : 'To take'}</span>
      <div class="row-actions">${taken ? '' : `<button type="button" class="button secondary" data-action="taken" data-id="${esc(med.id)}" id="${rowId}-action" aria-labelledby="${rowId}-action ${rowId}-name">Mark taken</button>`}${detailed ? button('Edit', 'edit-med', { id: med.id, style: 'quiet' }) : ''}</div>
    </li>`;
  }).join('');
  return `<section class="panel" aria-labelledby="medications-heading"><div class="panel-top"><div class="panel-heading">${tile('pill')}<h2 id="medications-heading">${detailed ? 'Daily schedule' : 'Today’s medications'}</h2></div></div>
    ${rows ? `<ul class="rows">${rows}</ul>` : empty('No medication reminders yet. Add one to start your schedule.')}
    <div class="panel-footer">${button('Add medication', 'add-med', { style: 'quiet', icon: 'plus' })}${detailed ? '<a class="inline-link" href="#scan">Scan prescription</a>' : '<a class="button quiet" href="#medications">View medication schedule</a>'}</div></section>`;
}

function dayShortDate(iso) {
  return dateText(`${iso}T00:00:00Z`, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function dayChecklistPanel(active) {
  const days = active?.weekChecklist ?? [];
  const todayEntry = days.find(day => day.isToday);
  const completedCount = days.filter(day => day.takenOnTime).length;
  const elapsedCount = days.filter(day => !day.isFuture).length;
  const promptAction = todayEntry
    ? todayEntry.takenOnTime
      ? `<span class="badge is-taken">${icon('check')} Yes, marked for today</span>`
      : `<button type="button" class="button yes-btn" data-action="adherence-yes" data-date="${esc(todayEntry.date)}">${icon('check')} Yes</button>`
    : '';
  const items = days.map(day => `<button type="button" class="day-check-item${day.takenOnTime ? ' is-checked' : ''}${day.isToday ? ' is-today' : ''}" data-action="toggle-day" data-date="${esc(day.date)}" data-checked="${day.takenOnTime ? 'true' : 'false'}" aria-pressed="${day.takenOnTime ? 'true' : 'false'}"${day.isFuture ? ' disabled' : ''}>
    <span class="day-circle" aria-hidden="true">${day.takenOnTime ? icon('check') : ''}</span>
    <span class="day-copy"><span class="day-name">${esc(day.label)}</span><span class="day-meta muted">${day.isToday ? 'Today' : dayShortDate(day.date)}</span></span>
  </button>`).join('');
  return `<section class="panel checklist-panel" aria-labelledby="checklist-heading">
    <div class="panel-top"><div class="panel-heading">${tile('check', 'accent')}<div><h2 id="checklist-heading">Taken on time</h2><p class="muted checklist-sub">${completedCount} of ${elapsedCount} days ticked this week</p></div></div></div>
    <div class="adherence-prompt"><p><strong>Taken on time today?</strong></p>${promptAction}</div>
    <div class="day-checklist" role="group" aria-label="Days this week">${items}</div>
  </section>`;
}

function orderMedicinePanel(meds) {
  const quickChips = meds.length
    ? `<div class="order-chips" aria-label="Your saved medicines">${meds.map(med => `<button type="button" class="button secondary order-chip" data-fill-med="${esc(med.label)}">${esc(med.label)}</button>`).join('')}</div>`
    : '';
  return `<section class="panel order-panel" aria-labelledby="order-heading">
    <div class="panel-top"><div class="panel-heading">${tile('bag')}<div><h2 id="order-heading">Order medicine</h2><p class="muted checklist-sub">Select a medicine or open a pharmacy directly</p></div></div><span class="badge">API preview</span></div>
    ${quickChips}
    <form data-form="order" id="order-form">
      <label>Medicine name<input name="medicineName" maxlength="120" required placeholder="Type or tap a medicine above"></label>
      <div class="order-row">
        <label>Quantity<select name="quantity"><option value="1">1 pack / bottle</option><option value="2">2 packs / bottles</option><option value="3">3 packs / bottles</option></select></label>
        <label>Pharmacy<select name="pharmacy"><option value="arogga">Arogga</option><option value="lazzpharma">Lazz Pharma</option></select></label>
      </div>
      <p class="form-error" role="alert"></p>
      <div class="form-actions">
        <button type="submit" class="button">Order via API</button>
        <a class="button secondary" href="https://www.arogga.com/category-home/medicines" rel="noreferrer">Arogga</a>
        <a class="button secondary" href="https://www.lazzpharma.com/" rel="noreferrer">Lazz Pharma</a>
      </div>
      <div id="order-result" class="order-result" role="status" hidden></div>
    </form>
  </section>`;
}

function checkInPanel(checkIns, detailed = false) {
  const next = checkIns[0];
  const rows = checkIns.map(item => `<li class="row">${tile('phone', 'purple')}<div class="row-info"><strong>${esc(item.contactName)}</strong><span>${callTime(item)}</span></div>${button('Edit', 'edit-call', { id: item.id, style: 'secondary' })}</li>`).join('');
  return `<section class="panel" aria-labelledby="calls-heading"><div class="panel-top"><div class="panel-heading">${tile('calendar', 'accent')}<h2 id="calls-heading">${detailed ? 'Upcoming calls' : 'Next check-in'}</h2></div>${detailed ? button('Schedule a call', 'add-call', { style: 'secondary', icon: 'plus' }) : ''}</div>
    ${detailed ? (rows ? `<ul class="rows">${rows}</ul>` : empty('No upcoming calls. Schedule a time with someone you trust.')) : next ? `<div class="checkin-summary"><strong>${esc(next.contactName)}</strong><span class="muted">${icon('clock')}${callTime(next)}</span></div><a class="button secondary" href="#check-ins">View check-ins</a>` : `${empty('No check-in scheduled.')}${button('Schedule a call', 'add-call', { style: 'secondary', icon: 'plus' })}`}</section>`;
}

function summaryPanel(meds, unavailable) {
  if (!meds) return `<section class="panel summary-panel" aria-labelledby="summary-heading"><h1 id="summary-heading">Summary</h1>${unavailable}</section>`;
  const takenMeds = meds.filter(med => med.status === 'taken');
  const toTakeMeds = meds.filter(med => med.status !== 'taken');
  const takenList = takenMeds.length
    ? `<ul class="summary-list">${takenMeds.map(med => `<li class="summary-item is-taken" id="med-${esc(med.id)}-status" tabindex="-1"><span class="summary-mark" aria-hidden="true">${icon('check')}</span><div class="summary-info"><strong>${esc(med.label)}</strong><span class="muted">${timeText(med.reminderTime)}</span></div></li>`).join('')}</ul>`
    : '<p class="empty-col">None marked taken yet.</p>';
  const toTakeList = toTakeMeds.length
    ? `<ul class="summary-list">${toTakeMeds.map(med => `<li class="summary-item"><div class="summary-info"><strong>${esc(med.label)}</strong><span class="muted">${timeText(med.reminderTime)}</span></div><button type="button" class="button secondary mark-btn" data-action="taken" data-id="${esc(med.id)}" aria-label="Mark ${esc(med.label)} taken">Taken</button></li>`).join('')}</ul>`
    : '<p class="empty-col">All caught up.</p>';
  return `<section class="panel summary-panel" aria-labelledby="summary-heading">
    <div class="summary-top">
      <div><h1 id="summary-heading">Summary</h1><p class="muted summary-meta">${takenMeds.length} taken · ${toTakeMeds.length} to take</p></div>
      ${button('Add', 'add-med', { style: 'quiet', icon: 'plus' })}
    </div>
    <div class="summary-split">
      <div class="summary-col summary-taken" aria-labelledby="taken-heading"><h2 id="taken-heading">Taken</h2>${takenList}</div>
      <div class="summary-col summary-todo" aria-labelledby="totake-heading"><h2 id="totake-heading">To take</h2>${toTakeList}</div>
    </div>
    <div class="panel-footer summary-footer">
      <a class="inline-link" href="#medications">Manage schedule</a>
      <div id="day-reader-slot"></div>
    </div>
  </section>`;
}

function render() {
  companionPlayer?.dispose();
  companionPlayer = undefined;
  const current = page();
  stopDay();
  const active = activeData();
  const date = dateText(Date.now(), { weekday: 'long', month: 'short', day: 'numeric', timeZone: session?.account.timezone ?? 'Asia/Dhaka' });
  document.title = `${titles[current]} · Shongi`;
  document.querySelector('#demo-tag').hidden = Boolean(session);
  document.querySelector('#account-label').textContent = session ? 'Sign out' : 'Sign in';
  for (const link of document.querySelectorAll('[data-page]')) {
    if (link.dataset.page === current) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const intro = (title, description) => `<div class="intro"><h1>${title}</h1><p class="muted">${description}</p></div>`;
  const backHome = current === 'today' ? '' : `<a class="back-home" href="#today">${icon('arrowLeft')} Back to Home</a>`;
  const unavailable = loadError ? `<p class="muted">${esc(loadError)}</p><div class="panel-footer">${button('Try again', 'retry')}</div>` : '<p class="empty" role="status">Loading your schedule…</p>';
  const meds = active?.medications ?? [];
  const calls = active?.upcomingCheckIns ?? [];

  if (current === 'today') {
    main.innerHTML = `<div class="home-greeting"><span class="date">${icon('calendar')}${date}</span><span class="muted">${session ? `Hello, ${esc(session.account.displayName)}` : 'Sample day'}</span></div>
      <section class="home-hero" aria-label="Shongi companion and prescription scan">
        <div class="scene-frame">
          <video class="conversation-video" poster="/app/images/conversation-poster.webp" src="/app/video/shongi-conversation.mp4" loop muted playsinline width="960" height="720" aria-label="Silent looping video of an older woman and man smiling and talking together"></video>
          <div class="scene-overlay">
            <a class="scene-companion-link" href="#companion"><span class="companion-avatar">${icon('companion')}</span><span>Talk with Shongi</span></a>
            <button type="button" class="button scene-play" data-action="play-scene">${icon('play')} Play</button>
          </div>
        </div>
        <a class="scan-banner" href="#scan">
          ${tile('scan')}
          <span class="scan-copy"><strong>Scan Prescription</strong><span class="muted">Look up a medicine from its package</span></span>
          <span class="scan-arrow" aria-hidden="true">${icon('arrowRight')}</span>
        </a>
      </section>
      <button type="button" class="button emergency-btn" data-action="emergency">${icon('alert')}<span>Emergency</span></button>
      ${summaryPanel(active ? meds : null, unavailable)}`;

    if (active) mountDay(main, active, session?.account.timezone ?? 'Asia/Dhaka', !session);
    const video = main.querySelector('.conversation-video');
    const playButton = main.querySelector('[data-action="play-scene"]');
    function syncPlaybackButton() {
      const playing = !video.paused && !video.ended;
      playButton.innerHTML = playing ? `${icon('pause')} Pause` : `${icon('play')} Play`;
    }
    for (const event of ['play', 'pause', 'ended']) video.addEventListener(event, syncPlaybackButton);
    const allowMotion = !matchMedia('(prefers-reduced-motion: reduce)').matches && !document.documentElement.classList.contains('reading-still');
    if (allowMotion) video.play().catch(syncPlaybackButton);
    else syncPlaybackButton();
  }
  if (current === 'medications') main.innerHTML = `<div class="page-content med-page">${backHome}${intro('Medications', 'Daily schedule, on-time checklist, and ordering.')}${active ? `<div class="stack">${medsPanel(meds, true)}${dayChecklistPanel(active)}${orderMedicinePanel(meds)}</div>` : `<section class="panel">${unavailable}</section>`}</div>`;
  if (current === 'check-ins') main.innerHTML = `<div class="page-content">${backHome}${intro('Check-ins', 'Plan time to talk with someone you trust.')}${active ? checkInPanel(calls, true) : `<section class="panel">${unavailable}</section>`}</div>`;
  if (current === 'companion') {
    main.innerHTML = `<div class="page-content">${backHome}${intro('Talk with Shongi', companionIntro)}
      <section class="panel talking-companion" aria-labelledby="speaking-heading"><div class="avatar-stage" aria-hidden="true"><div class="avatar-fallback"><i></i></div></div><div class="voice-copy"><h2 id="speaking-heading">Hear Shongi</h2><p class="muted">AI companion</p><blockquote>${greeting}</blockquote>
      <div class="form-actions">${button('Play greeting', 'greeting', { icon: 'sound' })}<button type="button" class="button secondary" data-action="stop-voice" hidden>Stop speaking</button><button type="button" class="button secondary" data-action="read-reply" hidden>${icon('sound')} Read reply aloud</button></div><p class="voice-status muted" role="status">Ready to talk.</p></div></section>
      <section class="panel"><div class="panel-top"><div class="panel-heading"><span class="companion-avatar">${icon('companion')}</span><div><h2>Text conversation</h2><p class="muted">AI companion</p></div></div>${session ? '<button type="button" class="button secondary" data-action="clear-chat" hidden>Clear conversation</button>' : ''}</div>
      ${session ? `<p class="muted">Your messages are sent to the AI provider to generate replies.</p><div class="chat" id="chat-log" role="log" aria-label="Conversation"></div><form id="chat-form" data-form="chat"><div class="chat-form"><label for="chat-message">Your message<textarea id="chat-message" name="message" rows="2" maxlength="1000" required></textarea></label><button class="button" type="submit">Send</button></div><p class="form-error" role="alert"></p></form>` : `<p class="muted">Sign in to start a conversation in your preferred language.</p><div class="panel-footer">${button('Sign in', 'account')}</div>`}</section></div>`;
    companionPlayer = mountCompanionPlayer(main.querySelector('.talking-companion'));
    renderMessages();
  }
  if (active && current === 'check-ins') decorateContacts(main, calls, session?.account.id);
  if (current === 'food') {
    showFoodDiary(main, session?.account.id);
    const pageContent = main.querySelector('.page-content');
    if (pageContent) {
      pageContent.insertAdjacentHTML('afterbegin', `<div class="page-bar">${backHome}<a class="button secondary hotline-link" href="tel:16469" aria-label="Call Shwapno hotline 16469">${icon('phone')}<span>Shwapno · 16469</span></a></div>`);
    }
  }
  if (current === 'games') {
    showMemoryGame(main);
    main.querySelector('.page-content')?.insertAdjacentHTML('afterbegin', backHome);
  }
  if (current === 'orders') main.innerHTML = `<div class="page-content">${backHome}${intro('Shop for medicine', 'Choose a pharmacy. You’ll review the price, provide any prescription, and complete your purchase on its website.')}<section class="panel"><div class="panel-heading">${tile('bag')}<h2>Choose your pharmacy</h2></div><div class="form-actions panel-footer"><a class="button" href="https://www.arogga.com/category-home/medicines" rel="noreferrer">Shop at Arogga</a><a class="button secondary" href="https://www.lazzpharma.com/" rel="noreferrer">Shop at Lazz Pharma</a></div></section></div>`;
  if (current === 'scan') main.innerHTML = `<div class="page-content">${backHome}${intro('Scan prescription', 'Look up a medicine using the printed name, strength, and form on its prescription or package.')}<section class="panel"><div class="panel-heading">${tile('scan')}<h2>Prescription lookup is coming later</h2></div><p class="empty">Scanning will be available when the authorized medicine catalog is connected. You can already add medication reminders manually.</p><div class="form-actions panel-footer">${button('Add medication', 'add-med', { icon: 'plus' })}<a class="button secondary" href="#medications">View schedule</a></div></section></div>`;
}

function notify(message) {
  clearTimeout(noticeTimer);
  notification.textContent = message;
  noticeTimer = setTimeout(() => { notification.textContent = ''; }, 5000);
}

function showDialog(title, content) {
  dialog.innerHTML = `<div class="dialog-top"><h2 id="dialog-title">${title}</h2><button class="button quiet" type="button" data-action="close">${icon('close')} Close</button></div>${content}`;
  if (!dialog.open) dialog.showModal();
  (dialog.querySelector('input, a.button, button:not([data-action="close"])') ?? dialog.querySelector('button')).focus();
}

function menuDialog() {
  const calls = activeData()?.upcomingCheckIns ?? [];
  const nextCall = calls[0];
  const nextNote = nextCall ? `Next: ${esc(nextCall.contactName)} · ${callTime(nextCall)}` : 'Schedule a call with someone you trust';
  showDialog('More in Shongi', `<div class="menu-list">
    <a class="menu-item" href="#check-ins" data-close-dialog>${tile('calendar', 'accent')}<span class="menu-item-copy"><strong>Check-ins</strong><span class="muted">${nextNote}</span></span></a>
    <a class="menu-item" href="#scan" data-close-dialog>${tile('scan')}<span class="menu-item-copy"><strong>Scan prescription</strong><span class="muted">Medicine lookup availability</span></span></a>
    <a class="menu-item" href="#orders" data-close-dialog>${tile('bag')}<span class="menu-item-copy"><strong>Pharmacy orders</strong><span class="muted">Shop at Arogga or Lazz Pharma</span></span></a>
    <button type="button" class="menu-item" data-action="reading">${tile('heart')}<span class="menu-item-copy"><strong>Reading settings</strong><span class="muted">Larger text, contrast, less motion</span></span></button>
    <button type="button" class="menu-item" data-action="help">${tile('help')}<span class="menu-item-copy"><strong>Help &amp; support</strong><span class="muted">How to use Shongi</span></span></button>
  </div>`);
}

function safeTelHref(phone) {
  const cleaned = String(phone ?? '').replace(/[^\d+]/g, '');
  return /\d{3,}/.test(cleaned) ? `tel:${cleaned}` : '';
}

function emergencyDialog() {
  const saved = getEmergencyContact(session?.account.id);
  const tel = safeTelHref(saved.phone);
  const calls = activeData()?.upcomingCheckIns ?? [];
  const nextCall = calls[0];
  const trustedBlock = tel
    ? `<a class="button secondary emergency-call" href="${esc(tel)}">${icon('phone')} Call ${esc(saved.name || 'trusted contact')} (${esc(saved.phone)})</a>`
    : `<p class="muted">No trusted phone number saved on this device yet.</p>`;
  const checkInHint = nextCall
    ? `<p class="muted">Upcoming check-in contact: <strong>${esc(nextCall.contactName)}</strong>. <a class="inline-link" href="#check-ins" data-close-dialog>Open check-ins</a></p>`
    : '';
  showDialog('Emergency help', `<div class="emergency-panel">
    <p class="muted">For urgent danger, call local emergency services or a trusted person immediately.</p>
    <a class="button danger emergency-call" href="tel:999">${icon('phone')} Call 999 · Emergency services</a>
    <div class="emergency-trusted">
      <h3>Trusted contact</h3>
      ${trustedBlock}
      ${checkInHint}
      <details>
        <summary>${tel ? 'Change trusted contact' : 'Save a trusted contact number'}</summary>
        <form data-form="emergency-contact">
          <label>Contact name<input name="name" value="${esc(saved.name)}" maxlength="80" placeholder="For example, Amina Rahman"></label>
          <label>Phone number<input name="phone" type="tel" value="${esc(saved.phone)}" maxlength="24" placeholder="For example, +880 1700-000000"></label>
          <p class="form-error" role="alert"></p>
          <div class="form-actions"><button type="submit" class="button secondary">Save on this device</button></div>
        </form>
      </details>
    </div>
    <p class="muted emergency-note">Shongi cannot dial automatically or monitor emergencies. Tapping a call button opens your device’s phone app.</p>
  </div>`);
}

function authDialog(register = false) {
  showDialog(register ? 'Create your account' : 'Sign in to Shongi', `<form data-form="${register ? 'register' : 'login'}">
    ${register ? '<label>Your name<input name="displayName" autocomplete="name" maxlength="80" required></label>' : ''}
    <label>Email address<input name="email" type="email" autocomplete="email" maxlength="254" required></label>
    <label>Password<input name="password" type="password" autocomplete="${register ? 'new-password' : 'current-password'}" minlength="12" maxlength="128" required></label>
    ${register ? '<label>Companion language<select name="language"><option value="bn">Bangla</option><option value="en">English</option></select></label><p class="muted">Use at least 12 characters for your password.</p>' : ''}
    <p class="form-error" role="alert"></p><div class="form-actions"><button class="button" type="submit">${register ? 'Create account' : 'Sign in'}</button>${button(register ? 'Back to sign in' : 'Create account', register ? 'login' : 'register', { style: 'secondary' })}</div></form>`);
}

function medDialog(med) {
  showDialog(med ? 'Edit medication' : 'Add medication', `<form data-form="med" data-id="${esc(med?.id)}"><label>Medicine name<input name="label" value="${esc(med?.label)}" maxlength="120" required></label><label>Daily reminder time<input name="reminderTime" type="time" value="${esc(med?.reminderTime)}" required></label><p class="muted">Use the time from your existing medication schedule.</p><p class="form-error" role="alert"></p><div class="form-actions"><button type="submit" class="button">Save medication</button>${med ? button('Remove', 'remove-med', { id: med.id, style: 'danger' }) : ''}</div></form>`);
}

function browserLocal(iso) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function callDialog(call) {
  showDialog(call ? 'Edit check-in' : 'Schedule a check-in', `<form data-form="call" data-id="${esc(call?.id)}"><label>Who will call?<input name="contactName" value="${esc(call?.contactName)}" maxlength="80" required></label><label>Date and time on this device<input name="scheduledAt" type="datetime-local" value="${call ? browserLocal(call.scheduledAt) : ''}" required></label><p class="form-error" role="alert"></p><div class="form-actions"><button type="submit" class="button">Save check-in</button>${call ? button('Cancel check-in', 'remove-call', { id: call.id, style: 'danger' }) : ''}</div></form>`);
}

function renderMessages() {
  const chatLog = document.querySelector('#chat-log');
  if (!chatLog) return;
  chatLog.innerHTML = `<p class="bubble">${session.account.language === 'bn' ? 'নমস্কার! আজ আপনার দিন কেমন কাটছে?' : 'Hello. How has your day been so far?'}</p>${messages.map(message => `<p class="bubble ${message.role}"><span class="visually-hidden">${message.role === 'user' ? 'You' : 'Shongi'}: </span>${esc(message.content)}</p>`).join('')}`;
  chatLog.scrollTop = chatLog.scrollHeight;
  main.querySelector('[data-action="clear-chat"]').hidden = !messages.length;
  main.querySelector('[data-action="read-reply"]').hidden = !messages.some(message => message.role === 'assistant');
}

async function handleAction(action, id, target) {
  if (action === 'greeting') return companionPlayer?.playGreeting();
  if (action === 'stop-voice') return companionPlayer?.stop();
  if (action === 'read-reply') {
    const reply = messages.findLast(message => message.role === 'assistant');
    if (reply) companionPlayer?.speakReply(reply.content, target);
    return;
  }
  if (action === 'play-scene') {
    const video = main.querySelector('.conversation-video');
    if (!video.paused) video.pause();
    else await video.play().catch(() => { throw new Error('The conversation video could not play. Please try again.'); });
    return;
  }
  if (action === 'menu') return menuDialog();
  if (action === 'emergency') return emergencyDialog();
  if (action === 'reading') return readingSettings(showDialog);
  if (action === 'adherence-yes' || action === 'toggle-day') {
    const date = target?.dataset.date;
    if (!date) return;
    const nextTaken = action === 'adherence-yes' ? true : target.dataset.checked !== 'true';
    if (!session) {
      setDemoChecklistDay(date, nextTaken);
      render();
      return notify(nextTaken ? 'Marked taken on time.' : 'Day mark cleared.');
    }
    await request(`/adherence/${date}`, { method: nextTaken ? 'PUT' : 'DELETE' });
    await refresh();
    return notify(nextTaken ? 'Marked taken on time.' : 'Day mark cleared.');
  }
  if (!session && action === 'taken') { demoTaken.add(id); render(); notify('Sample dose recorded.'); return; }
  if (action === 'help') return showDialog('Help & support', '<p class="muted">Use the bottom buttons for Game, Medicine, Food, and Talk. Tap Emergency on Home for urgent numbers, or open More for Check-ins, Pharmacy orders, and Reading settings.</p>');
  if (action === 'close') return dialog.close();
  if (action === 'retry') return refresh();
  if (action === 'login' || action === 'register') return authDialog(action === 'register');
  if (action === 'account' && session) {
    await request('/auth/session', { method: 'DELETE' });
    setSession(null);
    render();
    return notify('Signed out.');
  }
  if (!session) return authDialog();
  if (action === 'clear-chat') {
    messages = [];
    return render();
  }
  if (action === 'add-med') return medDialog();
  if (action === 'add-call') return callDialog();
  if (action === 'edit-med') {
    const medication = data?.medications.find(item => item.id === id);
    if (medication) medDialog(medication);
    return;
  }
  if (action === 'edit-call') {
    const call = data?.upcomingCheckIns.find(item => item.id === id);
    if (call) callDialog(call);
    return;
  }
  if (action === 'taken' && data) {
    await request(`/medications/${id}/confirmations/${data.date}`, { method: 'PUT' });
    await refresh();
    document.getElementById(`med-${id}-status`)?.focus({ preventScroll: true });
    return notify('Dose recorded.');
  }
  if (action === 'remove-med' || action === 'remove-call') {
    const isMed = action === 'remove-med';
    showDialog(isMed ? 'Remove this medication?' : 'Cancel this check-in?', `<form data-form="delete" data-kind="${isMed ? 'medications' : 'check-ins'}" data-id="${esc(id)}"><p class="muted">${isMed ? 'The reminder and its recorded confirmations will be removed.' : 'The call will be removed from your schedule.'}</p><p class="form-error" role="alert"></p><div class="form-actions"><button class="button danger" type="submit">${isMed ? 'Remove medication' : 'Cancel check-in'}</button>${button('Keep it', isMed ? 'edit-med' : 'edit-call', { id, style: 'secondary' })}</div></form>`);
  }
}

async function submit(form) {
  const body = Object.fromEntries(new FormData(form));
  const kind = form.dataset.form;
  const id = form.dataset.id;
  if (kind === 'order') {
    const medicineName = String(body.medicineName ?? '').trim();
    if (!medicineName) throw new Error('Enter or choose a medicine name.');
    const pharmacy = body.pharmacy === 'lazzpharma' ? 'lazzpharma' : 'arogga';
    const pharmacyLabel = pharmacy === 'lazzpharma' ? 'Lazz Pharma' : 'Arogga';
    const result = session
      ? await request('/orders/request', { method: 'POST', body: { medicineName, quantity: Number(body.quantity || 1), pharmacy } })
      : {
          directOrderAvailable: false,
          checkoutUrl: pharmacy === 'lazzpharma' ? 'https://www.lazzpharma.com/' : 'https://www.arogga.com/category-home/medicines',
          message: 'Direct pharmacy API ordering is not connected yet. Continue on the pharmacy website to confirm price, provide any prescription, and place your order.',
        };
    const resultBox = form.querySelector('#order-result');
    resultBox.hidden = false;
    resultBox.innerHTML = `<p><strong>${esc(medicineName)}</strong> (${esc(body.quantity || 1)}×) · ${esc(pharmacyLabel)}</p><p class="muted">${esc(result.message)}</p><a class="button" href="${esc(result.checkoutUrl)}" rel="noreferrer">Continue to ${esc(pharmacyLabel)}</a>`;
    return;
  }
  if (kind === 'emergency-contact') {
    const phone = String(body.phone ?? '').trim();
    if (phone && !safeTelHref(phone)) throw new Error('Enter a valid phone number with at least 3 digits, or leave both fields blank to clear.');
    saveEmergencyContact(session?.account.id, body.name, phone);
    emergencyDialog();
    return notify(phone ? 'Trusted contact saved on this device.' : 'Trusted contact cleared.');
  }
  if (kind === 'login' || kind === 'register') {
    if (kind === 'register') body.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Dhaka';
    const account = await request(`/auth/${kind}`, { method: 'POST', body, authenticated: false });
    setSession(account);
    dialog.close();
    render();
    await refresh();
    return notify('Signed in.');
  }
  if (kind === 'chat') {
    const activeSession = session;
    const message = body.message.trim();
    if (!message) throw new Error('Enter a message to start chatting.');
    const reply = await request('/companion/reply', { method: 'POST', body: { message, history: messages.slice(-8) } });
    if (session !== activeSession) return;
    messages.push({ role: 'user', content: message }, { role: 'assistant', content: reply.reply });
    renderMessages();
    form.reset();
    document.querySelector('#chat-message')?.focus();
    return;
  }
  if (kind === 'delete') {
    await request(`/${form.dataset.kind}/${id}`, { method: 'DELETE' });
  } else if (kind === 'med' || kind === 'call') {
    const path = kind === 'med' ? '/medications' : '/check-ins';
    if (kind === 'call') body.scheduledAt = new Date(body.scheduledAt).toISOString();
    await request(id ? `${path}/${id}` : path, { method: id ? 'PUT' : 'POST', body });
  }
  dialog.close();
  await refresh();
  notify(kind === 'delete' ? 'Schedule updated.' : 'Saved.');
}

document.addEventListener('click', async event => {
  if (event.target.closest('[data-close-dialog]') && dialog.open) dialog.close();
  const fillMed = event.target.closest('[data-fill-med]');
  if (fillMed) {
    const input = document.querySelector('#order-form [name="medicineName"]');
    if (input) { input.value = fillMed.dataset.fillMed; input.focus(); }
    return;
  }
  const target = event.target.closest('[data-action]');
  if (!target) return;
  target.disabled = true;
  try {
    await handleAction(target.dataset.action, target.dataset.id, target);
  } catch (error) {
    notify(error.message);
  } finally {
    target.disabled = false;
  }
});

document.addEventListener('submit', async event => {
  const form = event.target.closest('[data-form]');
  if (!form) return;
  event.preventDefault();
  const submitButton = form.querySelector('[type="submit"]');
  if (submitButton.disabled) return;
  const errorBox = form.querySelector('.form-error');
  submitButton.disabled = true;
  errorBox.textContent = '';
  try {
    await submit(form);
  } catch (error) {
    if (form.isConnected) errorBox.textContent = error.message;
    else notify(error.message);
  } finally {
    submitButton.disabled = false;
  }
});

dialog.addEventListener('close', () => {
  if (document.documentElement.classList.contains('reading-still')) {
    main.querySelector('.conversation-video')?.pause();
  }
});

window.addEventListener('hashchange', () => {
  if (location.hash === '#main') return;
  render();
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
});
for (const decoration of document.querySelectorAll('[data-icon]')) decoration.innerHTML = icon(decoration.dataset.icon);
render();
await refresh();
