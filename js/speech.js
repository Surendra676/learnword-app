// speech.js: plays a word out loud with the iPhone's built-in American voice.
// It's free, works offline, and handles whole phrases. No audio files needed.

let voice = null;

function pickVoice() {
  const voices = speechSynthesis.getVoices().filter((v) => v.lang === "en-US");
  // Prefer the nicer iOS voices when they're installed.
  const preferred = ["Samantha", "Ava", "Allison", "Nicky", "Alex"];
  voice =
    preferred.map((n) => voices.find((v) => v.name.includes(n))).find(Boolean) ||
    voices[0] ||
    null;
}

if ("speechSynthesis" in window) {
  pickVoice();
  speechSynthesis.onvoiceschanged = pickVoice;
}

// rate 1 = normal speed, 0.55 = slow.
//
// iPhone bug workaround: on iOS Safari, calling cancel() and then speak()
// right away often makes the NEW sound silently disappear. That's why only one
// of the two buttons seemed to work. So we only cancel when something is
// actually playing, wait a moment after cancelling, and keep a reference to the
// sound so the browser doesn't throw it away mid-sentence.
let current = null;

export function speak(text, slow = false) {
  if (!("speechSynthesis" in window)) return alertNoVoice();
  if (!voice) pickVoice(); // voices load late on iPhone
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  if (voice) u.voice = voice;
  u.rate = slow ? 0.55 : 1;
  current = u; // keep it alive until it finishes
  u.onend = u.onerror = () => { if (current === u) current = null; };

  const busy = speechSynthesis.speaking || speechSynthesis.pending;
  if (busy) {
    speechSynthesis.cancel();
    setTimeout(() => speechSynthesis.speak(u), 250);
  } else {
    speechSynthesis.resume(); // iOS sometimes gets stuck "paused"
    speechSynthesis.speak(u);
  }
}

function alertNoVoice() {
  console.warn("This browser has no speech support.");
}
