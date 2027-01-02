/** Ivie's birthday, month-day. */
const BIRTHDAY_DATE = '01-02';

/** True all day on her birthday in the Philippines. Always true on the local dev site, so the page can be previewed. */
export const isIviesBirthday = (date = new Date()) =>
  import.meta.env.DEV || new Intl.DateTimeFormat('en-CA', { month: '2-digit', day: '2-digit', timeZone: 'Asia/Manila' }).format(date) === BIRTHDAY_DATE;

/** [note, beats]. Notes count half steps from middle C. */
const MELODY: [number, number][] = [
  [7, 0.75], [7, 0.25], [9, 1], [7, 1], [12, 1], [11, 2],
  [7, 0.75], [7, 0.25], [9, 1], [7, 1], [14, 1], [12, 2],
  [7, 0.75], [7, 0.25], [19, 1], [16, 1], [12, 1], [11, 1], [9, 1],
  [17, 0.75], [17, 0.25], [16, 1], [12, 1], [14, 1], [12, 3],
];
/** One low note per bar, after the one-beat pickup. */
const BASS = [-12, -5, -5, -12, -12, -7, -5, -12];
const BEAT = 0.52;

/** Plays "Happy Birthday" like a music box, made in the browser so there is no sound file. Returns a function that stops it. */
export function playBirthdaySong(onEnd: () => void): () => void {
  const audio = new AudioContext();
  const volume = audio.createGain();
  volume.gain.value = 0.35;
  volume.connect(audio.destination);
  const start = audio.currentTime + 0.1;

  const note = (pitch: number, beat: number, length: number, loudness: number) => {
    const at = start + beat * BEAT;
    const until = at + length * BEAT + 0.5;
    // A soft overtone two octaves up gives it the music box ring.
    for (const [ratio, share] of [[1, 1], [4, 0.18]]) {
      const tone = audio.createOscillator();
      const fade = audio.createGain();
      tone.frequency.value = 261.63 * 2 ** (pitch / 12) * ratio;
      fade.gain.setValueAtTime(0, at);
      fade.gain.linearRampToValueAtTime(loudness * share, at + 0.015);
      fade.gain.exponentialRampToValueAtTime(0.001, until);
      tone.connect(fade).connect(volume);
      tone.start(at);
      tone.stop(until);
    }
  };

  let beat = 0;
  for (const [pitch, length] of MELODY) {
    note(pitch, beat, length, 0.8);
    beat += length;
  }
  BASS.forEach((pitch, bar) => note(pitch, 1 + bar * 3, 2.5, 0.45));

  const stop = () => {
    clearTimeout(timer);
    if (audio.state !== 'closed') void audio.close();
  };
  const timer = setTimeout(() => {
    stop();
    onEnd();
  }, (beat * BEAT + 0.8) * 1000);
  return stop;
}
