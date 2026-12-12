import type { WeatherType } from '../../types/greenhouse';

/**
 * 100% procedural Web Audio synthesizer for greenhouse ambience:
 * - Soft submersible pump mechanical hum (55-120 Hz scaled by PWM speed)
 * - Filtered white-noise water trickle / return drain waterfall
 * - Gentle rain-on-polycarbonate roof patter when weather is Rain or Storm
 */
export class GreenhouseAudioEngine {
	private ctx: AudioContext | null = null;
	private masterGain: GainNode | null = null;
	private pumpOsc: OscillatorNode | null = null;
	private pumpGain: GainNode | null = null;
	private waterGain: GainNode | null = null;
	private waterFilter: BiquadFilterNode | null = null;
	private rainGain: GainNode | null = null;
	private rainFilter: BiquadFilterNode | null = null;
	private enabled = false;

	private initContext() {
		if (this.ctx) return;
		const AudioCtx =
			window.AudioContext ||
			(window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
		if (!AudioCtx) return;

		const ctx = new AudioCtx();
		this.ctx = ctx;

		const masterGain = ctx.createGain();
		masterGain.gain.value = 0.0;
		masterGain.connect(ctx.destination);
		this.masterGain = masterGain;

		// 1. Submersible pump hum
		const pumpOsc = ctx.createOscillator();
		pumpOsc.type = 'triangle';
		pumpOsc.frequency.value = 72;
		const pumpFilter = ctx.createBiquadFilter();
		pumpFilter.type = 'lowpass';
		pumpFilter.frequency.value = 180;
		const pumpGain = ctx.createGain();
		pumpGain.gain.value = 0.0;
		pumpOsc.connect(pumpFilter);
		pumpFilter.connect(pumpGain);
		pumpGain.connect(masterGain);
		pumpOsc.start();
		this.pumpOsc = pumpOsc;
		this.pumpGain = pumpGain;

		// Shared 2-second noise buffer
		const bufferSize = ctx.sampleRate * 2;
		const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
		const output = noiseBuffer.getChannelData(0);
		let lastOut = 0;
		for (let i = 0; i < bufferSize; i++) {
			const white = Math.random() * 2 - 1;
			output[i] = (lastOut + 0.04 * white) / 1.04;
			lastOut = output[i];
			output[i] *= 2.8;
		}

		// 2. Nutrient water trickle / return drain
		const waterNoise = ctx.createBufferSource();
		waterNoise.buffer = noiseBuffer;
		waterNoise.loop = true;
		const waterFilter = ctx.createBiquadFilter();
		waterFilter.type = 'bandpass';
		waterFilter.frequency.value = 950;
		waterFilter.Q.value = 1.4;
		const waterGain = ctx.createGain();
		waterGain.gain.value = 0.0;
		waterNoise.connect(waterFilter);
		waterFilter.connect(waterGain);
		waterGain.connect(masterGain);
		waterNoise.start();
		this.waterFilter = waterFilter;
		this.waterGain = waterGain;

		// 3. Rain on polycarbonate panels
		const rainNoise = ctx.createBufferSource();
		rainNoise.buffer = noiseBuffer;
		rainNoise.loop = true;
		const rainFilter = ctx.createBiquadFilter();
		rainFilter.type = 'bandpass';
		rainFilter.frequency.value = 1650;
		rainFilter.Q.value = 0.65;
		const rainGain = ctx.createGain();
		rainGain.gain.value = 0.0;
		rainNoise.connect(rainFilter);
		rainFilter.connect(rainGain);
		rainGain.connect(masterGain);
		rainNoise.start();
		this.rainFilter = rainFilter;
		this.rainGain = rainGain;
	}

	public setEnabled(enabled: boolean) {
		this.enabled = enabled;
		if (enabled) {
			this.initContext();
			if (this.ctx && this.ctx.state === 'suspended') {
				void this.ctx.resume();
			}
		}
		if (this.ctx && this.masterGain) {
			const now = this.ctx.currentTime;
			this.masterGain.gain.setTargetAtTime(enabled ? 0.24 : 0.0, now, 0.15);
		}
	}

	public setSuspended(suspended: boolean) {
		if (!this.ctx || !this.enabled) return;
		if (suspended && this.ctx.state === 'running') {
			void this.ctx.suspend();
		} else if (!suspended && this.ctx.state === 'suspended') {
			void this.ctx.resume();
		}
	}

	public update(pumpRunning: boolean, pumpSpeed01: number, weather: WeatherType) {
		if (
			!this.enabled ||
			!this.ctx ||
			!this.pumpGain ||
			!this.pumpOsc ||
			!this.waterGain ||
			!this.waterFilter ||
			!this.rainGain ||
			!this.rainFilter
		) {
			return;
		}
		const now = this.ctx.currentTime;
		const effectivePump = pumpRunning ? pumpSpeed01 : 0;

		this.pumpOsc.frequency.setTargetAtTime(58 + effectivePump * 46, now, 0.2);
		this.pumpGain.gain.setTargetAtTime(
			effectivePump > 0.01 ? 0.05 + effectivePump * 0.08 : 0.0,
			now,
			0.2,
		);

		this.waterFilter.frequency.setTargetAtTime(750 + effectivePump * 550, now, 0.2);
		this.waterGain.gain.setTargetAtTime(
			effectivePump > 0.01 ? 0.06 + effectivePump * 0.14 : 0.0,
			now,
			0.25,
		);

		const rainTarget = weather === 'storm' ? 0.3 : weather === 'rain' ? 0.18 : 0.0;
		this.rainFilter.frequency.setTargetAtTime(weather === 'storm' ? 1200 : 1750, now, 0.3);
		this.rainGain.gain.setTargetAtTime(rainTarget, now, 0.35);
	}

	public dispose() {
		if (this.ctx) {
			void this.ctx.close();
			this.ctx = null;
		}
	}
}
