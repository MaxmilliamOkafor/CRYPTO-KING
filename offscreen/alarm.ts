/**
 * offscreen/alarm.ts — the alarm for a coin the user holds. A pop-up is silent;
 * this isn't. The worker opens this hidden page to start the sound and closes it
 * to stop it. It ends by itself after a while (or after one round for a test).
 */

const ROUNDS = location.hash === '#test' ? 1 : 15;
const ROUND_S = 3;

const audio = new AudioContext();
const volume = audio.createGain();
volume.gain.value = 0.5;
volume.connect(audio.destination);

for (let round = 0; round < ROUNDS; round++) {
  // Six quick two-tone beeps, then a breath.
  for (let i = 0; i < 6; i++) {
    const at = audio.currentTime + round * ROUND_S + i * 0.3;
    const tone = audio.createOscillator();
    tone.type = 'square';
    tone.frequency.value = i % 2 ? 660 : 990;
    tone.connect(volume);
    tone.start(at);
    tone.stop(at + 0.22);
  }
}
setTimeout(() => window.close(), ROUNDS * ROUND_S * 1000);
