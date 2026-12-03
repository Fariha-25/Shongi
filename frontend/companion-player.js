import { greetingMouth } from './audio/companion-greeting.js';

export const greeting = 'Hello, I am Shongi. I am here to listen. How are you feeling today?';

export function mountCompanionPlayer(panel) {
  const stage = panel.querySelector('.avatar-stage');
  const status = panel.querySelector('.voice-status');
  const stopButton = panel.querySelector('[data-action="stop-voice"]');
  const demoButton = panel.querySelector('[data-action="greeting"]');
  const synth = window.speechSynthesis;
  const recording = new Audio('/app/audio/companion-greeting.mp3');
  recording.preload = 'auto';
  synth?.getVoices();

  let avatar;
  let disposed = false;
  let frame = 0;
  let amount = 0;
  let playback;
  let startDeadline;
  import('./avatar.js').then(({ mountAvatar }) => {
    if (!disposed) avatar = mountAvatar(stage);
  }).catch(() => { /* The low-motion face remains visible if 3D is unavailable. */ });

  function draw(value, time = 0) {
    avatar?.draw(value, time);
    stage.style.setProperty('--mouth-open', value.toFixed(2));
  }

  function animate(sample) {
    const tick = now => {
      const { level, time } = sample(now);
      amount += (level - amount) * .42;
      draw(amount, time);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  function finish(message = 'Ready to talk.') {
    const previous = playback;
    const restoreFocus = document.activeElement === stopButton;
    playback = undefined;
    clearTimeout(startDeadline);
    cancelAnimationFrame(frame);
    amount = 0;
    if (previous?.kind === 'greeting') recording.pause();
    if (previous?.kind === 'reply' && (synth.speaking || synth.pending)) synth.cancel();
    draw(0);
    if (!disposed) {
      stopButton.hidden = true;
      status.textContent = message;
      if (restoreFocus) (previous?.button ?? demoButton).focus();
    }
  }

  function begin(kind, button) {
    finish();
    playback = { kind, button };
    status.textContent = 'Getting the voice ready…';
    stopButton.hidden = false;
    return playback;
  }

  function playGreeting() {
    const playing = begin('greeting', demoButton);
    recording.currentTime = 0;
    recording.play().then(() => {
      if (playback !== playing) return;
      status.textContent = 'Shongi is speaking.';
      animate(() => {
        const time = recording.currentTime;
        const position = time * 30;
        const index = Math.floor(position);
        const first = greetingMouth[index] ?? 0;
        const next = greetingMouth[index + 1] ?? 0;
        return { time, level: (first + (next - first) * (position - index)) / 100 };
      });
    }).catch(() => {
      if (playback === playing) finish('Could not play the greeting. You can read it below.');
    });
  }

  function speakReply(text, button) {
    if (!synth || !window.SpeechSynthesisUtterance) {
      finish('This browser cannot read replies aloud. You can still read the reply.');
      return;
    }
    const language = /[\u0980-\u09ff]/u.test(text) ? 'bn' : 'en';
    const voice = synth.getVoices().find(candidate => candidate.localService && candidate.lang.toLowerCase().startsWith(language));
    if (!voice) {
      finish(`No ${language === 'bn' ? 'Bangla' : 'English'} voice is available on this device. You can still read the reply.`);
      return;
    }

    const active = begin('reply', button);
    const utterance = new SpeechSynthesisUtterance(text);
    active.utterance = utterance;
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = .89;
    let started = 0;
    let boundary = 0;
    utterance.onstart = () => {
      if (playback !== active) return;
      clearTimeout(startDeadline);
      status.textContent = 'Shongi is speaking.';
      started = performance.now();
      animate(now => {
        const time = (now - started) / 1000;
        const beat = (now - (boundary || started)) / 1000;
        const syllable = Math.max(0, Math.sin(beat * Math.PI * 8.5));
        return { time, level: syllable * (.44 + .34 * Math.sin(time * 10) ** 2) };
      });
    };
    utterance.onboundary = () => { boundary = performance.now(); };
    utterance.onend = () => { if (playback === active) finish(); };
    utterance.onerror = () => { if (playback === active) finish('Could not read the reply aloud. You can still read it.'); };
    startDeadline = setTimeout(() => {
      if (playback === active) finish('No voice started. You can still read the reply.');
    }, 5000);
    synth.speak(utterance);
  }

  recording.addEventListener('ended', () => { if (playback?.kind === 'greeting') finish(); });
  recording.addEventListener('error', () => {
    if (playback?.kind === 'greeting') finish('Could not load the greeting. You can read it below.');
  });

  return {
    playGreeting,
    speakReply,
    stop: () => finish('Speech stopped.'),
    dispose() {
      disposed = true;
      finish();
      avatar?.dispose();
    },
  };
}
