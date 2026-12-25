// offscreen/alarm.ts
var ROUNDS = location.hash === "#test" ? 1 : 15;
var ROUND_S = 3;
var audio = new AudioContext();
var volume = audio.createGain();
volume.gain.value = 0.5;
volume.connect(audio.destination);
for (let round = 0; round < ROUNDS; round++) {
  for (let i = 0; i < 6; i++) {
    const at = audio.currentTime + round * ROUND_S + i * 0.3;
    const tone = audio.createOscillator();
    tone.type = "square";
    tone.frequency.value = i % 2 ? 660 : 990;
    tone.connect(volume);
    tone.start(at);
    tone.stop(at + 0.22);
  }
}
setTimeout(() => window.close(), ROUNDS * ROUND_S * 1e3);
