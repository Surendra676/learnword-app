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
export function speak(text, slow = false) {
  if (!("speechSynthesis" in window)) return alertNoVoice();
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  if (voice) u.voice = voice;
  u.rate = slow ? 0.55 : 1;
  speechSynthesis.speak(u);
}

function alertNoVoice() {
  console.warn("This browser has no speech support.");
}
