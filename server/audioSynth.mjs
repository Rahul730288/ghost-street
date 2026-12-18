// Generates small, valid PCM WAV audio buffers for clearly-labelled Demo Mode fictional echoes.
// Zero copyrighted audio, zero external network dependency.

export function generateProceduralWavBuffer({
  durationSeconds = 6,
  sampleRate = 16000,
  baseFreq = 220,
  harmonicFreq = 330,
  pulseHz = 1.5,
} = {}) {
  const numSamples = Math.max(sampleRate, Math.floor(durationSeconds * sampleRate));
  const dataSize = numSamples * 2; // 16-bit mono PCM
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF header
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);

  // fmt chunk
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); // Byte rate
  buffer.writeUInt16LE(2, 32); // Block align
  buffer.writeUInt16LE(16, 34); // Bits per sample

  // data chunk
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const fadeIn = Math.min(1, t / 0.35);
    const fadeOut = Math.min(1, (durationSeconds - t) / 0.5);
    const envelope = Math.max(0, Math.min(fadeIn, fadeOut));
    const modulation = 0.65 + 0.35 * Math.sin(2 * Math.PI * pulseHz * t);
    const wave =
      0.55 * Math.sin(2 * Math.PI * baseFreq * t) +
      0.3 * Math.sin(2 * Math.PI * harmonicFreq * t) +
      0.15 * Math.sin(2 * Math.PI * (baseFreq * 1.5) * t);
    const sample = Math.max(-1, Math.min(1, wave * envelope * modulation * 0.45));
    buffer.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }

  return buffer;
}
