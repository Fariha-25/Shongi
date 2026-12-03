export function stored(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}

export function getEmergencyContact(accountId) {
  const saved = stored('shongi.emergency.' + (accountId || 'demo'));
  const name = typeof saved.name === 'string' ? saved.name.trim() : '';
  const phone = typeof saved.phone === 'string' ? saved.phone.trim() : '';
  return { name, phone };
}

export function saveEmergencyContact(accountId, name, phone) {
  const key = 'shongi.emergency.' + (accountId || 'demo');
  const cleanName = String(name ?? '').trim();
  const cleanPhone = String(phone ?? '').trim();
  if (!cleanName && !cleanPhone) {
    localStorage.removeItem(key);
    return { name: '', phone: '' };
  }
  const value = { name: cleanName, phone: cleanPhone };
  localStorage.setItem(key, JSON.stringify(value));
  return value;
}

export function getDemoChecklist(timezone = 'Asia/Dhaka') {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(new Date());
  const [year, month, day] = today.split('-').map(Number);
  const utcToday = new Date(Date.UTC(year, month - 1, day));
  const mondayOffset = (utcToday.getUTCDay() + 6) % 7;
  const saved = stored('shongi.adherence.demo');
  return Array.from({ length: 7 }, (_, index) => {
    const instant = new Date(Date.UTC(year, month - 1, day - mondayOffset + index));
    const date = instant.toISOString().slice(0, 10);
    const label = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(instant);
    return {
      date,
      label,
      isToday: date === today,
      isFuture: date > today,
      takenOnTime: Boolean(saved[date]),
    };
  });
}

export function setDemoChecklistDay(date, taken) {
  const key = 'shongi.adherence.demo';
  const saved = stored(key);
  if (taken) saved[date] = true;
  else delete saved[date];
  localStorage.setItem(key, JSON.stringify(saved));
}

const preferences = stored('shongi.reading');
const options = { large: 'Larger text', contrast: 'Higher contrast', still: 'Less motion' };
function applyReading() {
  for (const key of Object.keys(options)) document.documentElement.classList.toggle('reading-' + key, Boolean(preferences[key]));
}
applyReading();

export function readingSettings(open) {
  open('Reading settings', '<div id="reading-options"></div><p class="panel reading-preview">Preview: Your next check-in is at 4:00 PM.</p>');
  const container = document.querySelector('#reading-options');
  for (const [key, label] of Object.entries(options)) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'button secondary';
    function update() {
      control.textContent = label + (preferences[key] ? ' · On' : ' · Off');
      control.setAttribute('aria-pressed', String(Boolean(preferences[key])));
    }
    control.onclick = () => {
      preferences[key] = !preferences[key];
      applyReading();
      update();
      try { localStorage.setItem('shongi.reading', JSON.stringify(preferences)); } catch { /* Applies for this visit. */ }
    };
    update();
    container.append(control);
  }
}

let cleanup;
export function stopDay() { cleanup?.(); cleanup = undefined; }

export function mountDay(main, day, timezone, demo) {
  const slot = main.querySelector('#day-reader-slot');
  if (!slot) return;
  const dateKey = value => new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: timezone }).format(value);
  const clock = value => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: timezone }).format(value);
  const today = day.date || dateKey(Date.now());
  const entries = day.medications.map(m => ({ label: m.label, time: m.reminderTime, date: today, med: true, taken: m.status === 'taken' }));
  for (const c of day.upcomingCheckIns) {
    const instant = new Date(c.scheduledAt);
    entries.push({ label: c.contactName, time: clock(instant), date: dateKey(instant), med: false });
  }
  entries.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const panel = document.createElement('div');
  panel.className = 'daily-planner';
  panel.innerHTML = '<details><summary>Read my day aloud</summary><div class="day-reader-body"><label>Reading language<select><option value="en-US">English</option><option value="bn-BD">বাংলা</option></select></label><ol></ol><div class="form-actions"><button class="button" type="button">Read aloud</button><button class="button secondary" type="button" disabled>Pause</button><button class="button secondary" type="button" disabled>Stop</button></div><p role="status"></p></div></details>';
  slot.replaceChildren(panel);
  const time = (e, lang) => new Intl.DateTimeFormat(lang, { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }).format(new Date('2000-01-01T' + e.time + ':00Z'));
  const language = panel.querySelector('select'), list = panel.querySelector('ol'), status = panel.querySelector('[role=status]');
  const [read, pause, stop] = panel.querySelectorAll('button');
  const synth = window.speechSynthesis;
  let current, generation = 0;
  function reset() {
    generation++;
    if (current) synth?.cancel();
    current = null;
    pause.disabled = stop.disabled = true;
    pause.textContent = 'Pause';
    list.querySelector('.reading-item')?.classList.remove('reading-item');
  }
  function fill() {
    reset(); status.textContent = ''; list.replaceChildren();
    const bn = language.value === 'bn-BD';
    const sampleNames = { 'Morning medicine': 'সকালের ওষুধ', 'Midday medicine': 'দুপুরের ওষুধ', 'Evening medicine': 'রাতের ওষুধ', 'Amina Rahman': 'আমিনা রহমান' };
    for (const e of entries.filter(item => item.date === today)) {
      const li = document.createElement('li'); li.lang = language.value;
      li.textContent = time(e, language.value) + ' · ' + (e.med ? '' : bn ? 'ফোনে কথা: ' : 'Call with ') + (bn && demo ? sampleNames[e.label] || e.label : e.label) + (e.taken ? (bn ? ' · নেওয়া হয়েছে' : ' · marked taken') : '');
      list.append(li);
    }
    read.disabled = !list.children.length;
    if (read.disabled) status.textContent = bn ? 'আজ কিছু নির্ধারিত নেই।' : 'Nothing scheduled today.';
  }
  function speak(index, run, voice) {
    if (run !== generation) return;
    const li = list.children[index];
    if (!li) { reset(); status.textContent = 'Finished reading.'; return; }
    const utterance = new SpeechSynthesisUtterance(li.textContent);
    current = utterance; utterance.lang = language.value; utterance.voice = voice; utterance.rate = .9;
    li.classList.add('reading-item'); status.textContent = 'Reading your day.';
    utterance.onend = () => { if (run === generation) { li.classList.remove('reading-item'); speak(index + 1, run, voice); } };
    utterance.onerror = () => { if (run === generation) { reset(); status.textContent = 'Audio unavailable. Your schedule is shown above.'; } };
    synth.speak(utterance);
  }
  read.onclick = () => {
    reset();
    const voice = synth?.getVoices().find(v => v.localService && v.lang.toLowerCase().startsWith(language.value.slice(0, 2)));
    if (!voice) { status.textContent = language.value === 'bn-BD' ? 'এই ডিভাইসে বাংলা কণ্ঠ নেই। উপরে দিনের তালিকা দেখুন।' : 'No English voice is available on this device.'; return; }
    synth.resume(); pause.disabled = stop.disabled = false; speak(0, generation, voice);
  };
  pause.onclick = () => { if (pause.textContent === 'Pause') { synth.pause(); pause.textContent = 'Resume'; } else { synth.resume(); pause.textContent = 'Pause'; } };
  stop.onclick = () => { reset(); status.textContent = 'Reading stopped.'; };
  language.onchange = fill;
  panel.querySelector('details').ontoggle = event => { if (!event.target.open) reset(); };
  synth?.getVoices(); fill(); cleanup = reset;
}

export function decorateContacts(main, calls, accountId) {
  const rows=main.querySelectorAll('.checkin-summary, [aria-labelledby="calls-heading"] .row');
  rows.forEach((row,index)=>{
    const call=calls[index]; if(!call)return;
    const key='shongi.contact.'+JSON.stringify([accountId||'demo',call.contactName]);
    const info=stored(key);
    const box=document.createElement('div'); box.className='contact-profile';
    const face=document.createElement('span'); face.className='contact-face';
    const relation=document.createElement('strong');
    const edit=document.createElement('details');
    edit.innerHTML='<summary>Edit contact details</summary><label>Relationship<input maxlength="45" placeholder="For example, daughter"></label><label>Choose a photo<input type="file" accept="image/png,image/jpeg,image/webp"></label><button type="button" class="button secondary">Save on this device</button><p role="status"></p>';
    const [name,file]=edit.querySelectorAll('input');
    name.value=info.relationship || (!accountId?'Daughter':'');
    function display(){
      relation.textContent=name.value.trim();
      face.textContent=call.contactName.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase();
      if(info.photo?.startsWith('data:image/jpeg;base64,')){const img=new Image();img.alt='';img.src=info.photo;face.replaceChildren(img);}
    }
    edit.querySelector('button').onclick=async()=>{
      const button=edit.querySelector('button');button.disabled=true;
      try{
        if(file.files[0]){
          const bitmap=await createImageBitmap(file.files[0]);const canvas=document.createElement('canvas');canvas.width=canvas.height=144;
          const size=Math.min(bitmap.width,bitmap.height);
          canvas.getContext('2d').drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,144,144);bitmap.close();
          info.photo=canvas.toDataURL('image/jpeg',.82);
        }
        info.relationship=name.value.trim();localStorage.setItem(key,JSON.stringify(info));display();edit.open=false;
      }catch{edit.querySelector('[role=status]').textContent='Could not save these details. Try a smaller photo.';}finally{button.disabled=false;}
    };
    display();box.append(face,relation);row.prepend(box);row.append(edit);
  });
}
