import {
	DEFAULT_GREENHOUSE_STATE,
	type CameraPreset,
	type GreenhouseState,
	type GrowLightMode,
	type InspectionPartId,
	type LiveMetrics,
	type PumpMode,
	type VentMode,
	type WeatherType,
} from '../../types/greenhouse';
import { GreenhouseSceneManager } from './GreenhouseSceneManager';

export interface Greenhouse3DHandle {
	dispose: () => void;
}

const WEATHER_LABELS: Record<WeatherType, string> = {
	clear: 'Clear',
	cloudy: 'Cloudy',
	rain: 'Rain',
	storm: 'Thunderstorm',
	mist: 'Morning Mist',
};

const INITIAL_METRICS: LiveMetrics = {
	flowRateLpm: 3.3,
	pumpActuallyRunning: true,
	growLightsActive: false,
	ventOpenRatio: 0.72,
	tempC: 23.1,
	humidityPct: 58,
	ecMs: 1.42,
	phLevel: 6.0,
	waterLevelPct: 78,
	cyclePhaseLabel: 'Continuous Flow',
	growthDay: 33,
	growthStage: 'Harvest Ready',
	growthRateFactor: 1.02,
	lightScorePct: 92,
	flowScorePct: 100,
	climateScorePct: 94,
	plantVigor: 0.96,
	growthLimitingNote: 'Optimal conditions',
};

function formatTime24(hours: number): string {
	const normalized = ((hours % 24) + 24) % 24;
	const h = Math.floor(normalized);
	const m = Math.floor((normalized - h) * 60);
	return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function mountGreenhouse3D(root: HTMLElement): Greenhouse3DHandle {
	const canvasHost = root.querySelector<HTMLElement>('[data-gh3d-canvas]');
	if (!canvasHost) {
		return { dispose: () => {} };
	}

	let state: GreenhouseState = { ...DEFAULT_GREENHOUSE_STATE };
	let metrics: LiveMetrics = { ...INITIAL_METRICS };
	let selectedPart: InspectionPartId = null;
	let collapsed = true;
	let isFullscreen = false;
	let isInViewport = true;
	let manager: GreenhouseSceneManager | null = null;

	const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

	// Query helper
	const q = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel);
	const qAll = <T extends HTMLElement>(sel: string) => [...root.querySelectorAll<T>(sel)];

	const errorEl = q<HTMLElement>('[data-gh3d-error]');
	const errorMsgEl = q<HTMLElement>('[data-gh3d-error-msg]');

	// HUD elements
	const hudTime = q('[data-gh3d-metric="time"]');
	const hudWeather = q('[data-gh3d-metric="weather"]');
	const hudFlow = q('[data-gh3d-metric="flow"]');
	const hudTemp = q('[data-gh3d-metric="temp"]');
	const hudHum = q('[data-gh3d-metric="humidity"]');
	const hudGrowthRow = q('[data-gh3d-hud-growth]');
	const hudGrowthDay = q('[data-gh3d-metric="growth-day"]');
	const hudGrowthStage = q('[data-gh3d-metric="growth-stage"]');
	const hudGrowthRate = q('[data-gh3d-metric="growth-rate"]');

	// Inspection strip
	const inspectWrap = q('[data-gh3d-inspect]');
	const inspectTitle = q('[data-gh3d-inspect-title]');
	const inspectSummary = q('[data-gh3d-inspect-summary]');
	const inspectPrimaryBtn = q<HTMLButtonElement>('[data-gh3d-action="inspect-primary"]');
	const inspectCloseBtn = q<HTMLButtonElement>('[data-gh3d-action="inspect-close"]');

	// Dock handle & tabs
	const toggleDockBtn = q<HTMLButtonElement>('[data-gh3d-action="toggle-dock"]');
	const handleUp = q('[data-gh3d-handle-up]');
	const handleDown = q('[data-gh3d-handle-down]');
	const handleLabel = q('[data-gh3d-handle-label]');
	const tabs = qAll<HTMLButtonElement>('[data-gh3d-tab]');
	const panels = qAll<HTMLElement>('[data-gh3d-panel]');

	// Quick actions
	const cutawayBtn = q<HTMLButtonElement>('[data-gh3d-action="cutaway"]');
	const audioBtn = q<HTMLButtonElement>('[data-gh3d-action="audio"]');
	const audioOffIcon = q('[data-gh3d-audio-off]');
	const audioOnIcon = q('[data-gh3d-audio-on]');
	const zoomInBtn = q<HTMLButtonElement>('[data-gh3d-action="zoom-in"]');
	const zoomOutBtn = q<HTMLButtonElement>('[data-gh3d-action="zoom-out"]');
	const fsBtn = q<HTMLButtonElement>('[data-gh3d-action="fullscreen"]');
	const fsEnterIcon = q('[data-gh3d-fs-enter]');
	const fsExitIcon = q('[data-gh3d-fs-exit]');
	const fsLabel = q('[data-gh3d-fs-label]');

	// Lighting panel
	const timeInput = q<HTMLInputElement>('[data-gh3d-input="time"]');
	const timeValEl = q('[data-gh3d-field="time-val"]');
	const autoCycleBtn = q<HTMLButtonElement>('[data-gh3d-action="auto-cycle"]');
	const cyclePlayIcon = q('[data-gh3d-cycle-play]');
	const cyclePauseIcon = q('[data-gh3d-cycle-pause]');
	const cycleLabel = q('[data-gh3d-cycle-label]');
	const timePresetBtns = qAll<HTMLButtonElement>('[data-gh3d-time-preset]');
	const lightsStatusEl = q('[data-gh3d-field="lights-status"]');
	const lightModeBtns = qAll<HTMLButtonElement>('[data-gh3d-light]');

	// Weather panel
	const weatherBtns = qAll<HTMLButtonElement>('[data-gh3d-weather]');
	const ventPctEl = q('[data-gh3d-field="vent-pct"]');
	const ventModeBtns = qAll<HTMLButtonElement>('[data-gh3d-vent]');

	// Pump panel
	const pumpToggleBtn = q<HTMLButtonElement>('[data-gh3d-action="pump-toggle"]');
	const pumpBtnLabel = q('[data-gh3d-field="pump-btn-label"]');
	const pumpFlowEl = q('[data-gh3d-field="pump-flow"]');
	const pumpPhaseEl = q('[data-gh3d-field="pump-phase"]');
	const pumpSpeedInput = q<HTMLInputElement>('[data-gh3d-input="pump-speed"]');
	const pumpSpeedValEl = q('[data-gh3d-field="pump-speed"]');
	const pumpModeBtns = qAll<HTMLButtonElement>('[data-gh3d-pump-mode]');

	// Growth panel
	const growthToggleBtn = q<HTMLButtonElement>('[data-gh3d-action="growth-toggle"]');
	const growthModeLabel = q('[data-gh3d-field="growth-mode-label"]');
	const growthPlayBtn = q<HTMLButtonElement>('[data-gh3d-action="growth-play"]');
	const gPlayIcon = q('[data-gh3d-gplay-icon]');
	const gPauseIcon = q('[data-gh3d-gpause-icon]');
	const gPlayLabel = q('[data-gh3d-gplay-label]');
	const growthResetBtn = q<HTMLButtonElement>('[data-gh3d-action="growth-reset"]');
	const growthDayInput = q<HTMLInputElement>('[data-gh3d-input="growth-day"]');
	const growthStageEl = q('[data-gh3d-field="growth-stage"]');
	const growthDayValEl = q('[data-gh3d-field="growth-day"]');
	const growthSpeedBtns = qAll<HTMLButtonElement>('[data-gh3d-growth-speed]');
	const envRateEl = q('[data-gh3d-field="env-rate"]');
	const lightScoreEl = q('[data-gh3d-field="light-score"]');
	const flowScoreEl = q('[data-gh3d-field="flow-score"]');
	const climateScoreEl = q('[data-gh3d-field="climate-score"]');
	const growthNoteEl = q('[data-gh3d-field="growth-note"]');

	// Camera panel
	const cameraBtns = qAll<HTMLButtonElement>('[data-gh3d-camera]');

	const syncPauseState = () => {
		const shouldPause = (!isInViewport && !isFullscreen) || document.hidden;
		manager?.setPaused(shouldPause);
	};

	const setCollapsed = (next: boolean) => {
		collapsed = next;
		root.dataset.collapsed = String(collapsed);
		if (toggleDockBtn) toggleDockBtn.setAttribute('aria-expanded', String(!collapsed));
		if (handleUp) handleUp.hidden = !collapsed;
		if (handleDown) handleDown.hidden = collapsed;
		if (handleLabel) handleLabel.textContent = collapsed ? 'Controls' : 'Hide Controls';
	};

	const setActiveTab = (tabId: string) => {
		for (const tab of tabs) {
			const active = tab.dataset.gh3dTab === tabId;
			tab.setAttribute('aria-selected', String(active));
			tab.tabIndex = active ? 0 : -1;
		}
		for (const panel of panels) {
			panel.hidden = panel.dataset.gh3dPanel !== tabId;
		}
	};

	const syncInspection = () => {
		if (!inspectWrap || !inspectTitle || !inspectSummary || !inspectPrimaryBtn) return;
		if (!selectedPart) {
			inspectWrap.hidden = true;
			return;
		}
		inspectWrap.hidden = false;
		switch (selectedPart) {
			case 'pump':
				inspectTitle.textContent = 'Submersible Nutrient Pump';
				inspectSummary.textContent = `${metrics.pumpActuallyRunning ? 'Running' : 'Stopped'} · ${metrics.flowRateLpm.toFixed(1)} L/min · EC ${metrics.ecMs.toFixed(2)} mS/cm · pH ${metrics.phLevel.toFixed(1)}`;
				inspectPrimaryBtn.textContent = state.pumpEnabled ? 'Stop Pump' : 'Start Pump';
				break;
			case 'channels':
				inspectTitle.textContent = 'NFT Sloped Gullies (36 Lettuce)';
				inspectSummary.textContent = `2.9° gravity slope · 6 uPVC channels · ${state.channelCutaway ? 'Root cutaway open' : 'Lids closed'}`;
				inspectPrimaryBtn.textContent = state.channelCutaway ? 'Close Cutaway' : 'Inspect Roots';
				break;
			case 'lights':
				inspectTitle.textContent = 'Full-Spectrum LED Grow Bars';
				inspectSummary.textContent = `${metrics.growLightsActive ? 'Active' : 'Standby'} · Mode: ${state.growLightMode}`;
				inspectPrimaryBtn.textContent = state.growLightMode === 'on' ? 'Set Auto' : 'Force On';
				break;
			case 'vents':
				inspectTitle.textContent = 'Automated Roof Vents';
				inspectSummary.textContent = `${Math.round(metrics.ventOpenRatio * 100)}% open · Inside ${metrics.tempC.toFixed(1)}°C / ${metrics.humidityPct}% RH`;
				inspectPrimaryBtn.textContent = state.ventMode === 'open' ? 'Auto Vent' : 'Open Vents';
				break;
		}
	};

	const syncControls = () => {
		// Quick actions
		cutawayBtn?.setAttribute('aria-pressed', String(state.channelCutaway));
		audioBtn?.setAttribute('aria-pressed', String(state.audioEnabled));
		audioBtn?.setAttribute(
			'aria-label',
			state.audioEnabled ? 'Mute ambient audio' : 'Enable ambient audio',
		);
		if (audioOffIcon) audioOffIcon.hidden = state.audioEnabled;
		if (audioOnIcon) audioOnIcon.hidden = !state.audioEnabled;

		// Lighting
		const formattedTime = formatTime24(state.timeOfDay);
		if (hudTime) hudTime.textContent = formattedTime;
		if (timeValEl) timeValEl.textContent = formattedTime;
		if (timeInput && document.activeElement !== timeInput) {
			timeInput.value = state.timeOfDay.toFixed(2);
		}
		autoCycleBtn?.setAttribute('aria-pressed', String(state.autoCycleTime));
		if (cyclePlayIcon) cyclePlayIcon.hidden = state.autoCycleTime;
		if (cyclePauseIcon) cyclePauseIcon.hidden = !state.autoCycleTime;
		if (cycleLabel) cycleLabel.textContent = state.autoCycleTime ? 'Pause' : 'Cycle';

		for (const btn of lightModeBtns) {
			btn.setAttribute('aria-pressed', String(btn.dataset.gh3dLight === state.growLightMode));
		}

		// Weather
		if (hudWeather) hudWeather.textContent = WEATHER_LABELS[state.weather];
		for (const btn of weatherBtns) {
			btn.setAttribute('aria-pressed', String(btn.dataset.gh3dWeather === state.weather));
		}
		for (const btn of ventModeBtns) {
			btn.setAttribute('aria-pressed', String(btn.dataset.gh3dVent === state.ventMode));
		}

		// Pump
		pumpToggleBtn?.setAttribute('aria-pressed', String(state.pumpEnabled));
		if (pumpBtnLabel) pumpBtnLabel.textContent = state.pumpEnabled ? 'Pump On' : 'Pump Off';
		if (pumpSpeedValEl) pumpSpeedValEl.textContent = `${state.pumpSpeed}% PWM`;
		if (pumpSpeedInput) {
			pumpSpeedInput.disabled = !state.pumpEnabled;
			if (document.activeElement !== pumpSpeedInput) {
				pumpSpeedInput.value = String(state.pumpSpeed);
			}
		}
		for (const btn of pumpModeBtns) {
			btn.setAttribute('aria-pressed', String(btn.dataset.gh3dPumpMode === state.pumpMode));
		}

		// Growth
		if (hudGrowthRow) hudGrowthRow.hidden = !state.growthMode;
		growthToggleBtn?.setAttribute('aria-pressed', String(state.growthMode));
		growthToggleBtn?.classList.toggle('gh3d-btn-primary', state.growthMode);
		if (growthModeLabel) {
			growthModeLabel.textContent = state.growthMode ? 'Growth Active' : 'Start Growth';
		}
		if (gPlayIcon) gPlayIcon.hidden = state.growthPlaying;
		if (gPauseIcon) gPauseIcon.hidden = !state.growthPlaying;
		if (gPlayLabel) gPlayLabel.textContent = state.growthPlaying ? 'Pause' : 'Play';
		growthPlayBtn?.setAttribute(
			'aria-label',
			state.growthPlaying ? 'Pause growth time-lapse' : 'Play growth time-lapse',
		);

		const displayDay = state.growthMode ? state.growthDay : 33;
		if (growthDayValEl) growthDayValEl.textContent = `Day ${displayDay.toFixed(1)} / 35`;
		if (growthDayInput && document.activeElement !== growthDayInput) {
			growthDayInput.value = displayDay.toFixed(1);
		}
		for (const btn of growthSpeedBtns) {
			btn.setAttribute(
				'aria-pressed',
				String(Number(btn.dataset.gh3dGrowthSpeed) === state.growthSpeed),
			);
		}

		// Camera
		for (const btn of cameraBtns) {
			btn.setAttribute('aria-pressed', String(btn.dataset.gh3dCamera === state.cameraPreset));
		}

		syncInspection();
	};

	const syncMetrics = () => {
		if (hudFlow) {
			hudFlow.textContent = `${metrics.flowRateLpm.toFixed(1)} L/min`;
			hudFlow.classList.toggle('gh3d-accent', metrics.pumpActuallyRunning);
			hudFlow.classList.toggle('gh3d-muted', !metrics.pumpActuallyRunning);
		}
		if (hudTemp) hudTemp.textContent = `${metrics.tempC.toFixed(1)}°C`;
		if (hudHum) hudHum.textContent = `${metrics.humidityPct}% RH`;

		if (hudGrowthDay) hudGrowthDay.textContent = `Day ${state.growthDay.toFixed(1)}/35`;
		if (hudGrowthStage) hudGrowthStage.textContent = metrics.growthStage;
		if (hudGrowthRate) {
			hudGrowthRate.textContent = `${metrics.growthRateFactor.toFixed(2)}x`;
			hudGrowthRate.classList.toggle('gh3d-accent', metrics.growthRateFactor >= 0.85);
			hudGrowthRate.classList.toggle('gh3d-warn', metrics.growthRateFactor < 0.85);
		}

		if (lightsStatusEl) lightsStatusEl.textContent = metrics.growLightsActive ? 'Active' : 'Standby';
		if (ventPctEl) ventPctEl.textContent = `${Math.round(metrics.ventOpenRatio * 100)}% open`;
		if (pumpFlowEl) pumpFlowEl.textContent = `${metrics.flowRateLpm.toFixed(1)} L/min`;
		if (pumpPhaseEl) pumpPhaseEl.textContent = metrics.cyclePhaseLabel;

		if (growthStageEl) growthStageEl.textContent = metrics.growthStage;
		if (envRateEl) {
			envRateEl.textContent = `Env Rate ${metrics.growthRateFactor.toFixed(2)}x`;
			envRateEl.classList.toggle('gh3d-accent', metrics.growthRateFactor >= 0.85);
			envRateEl.classList.toggle('gh3d-warn', metrics.growthRateFactor < 0.85);
		}
		if (lightScoreEl) lightScoreEl.textContent = `Light ${metrics.lightScorePct}%`;
		if (flowScoreEl) flowScoreEl.textContent = `Flow ${metrics.flowScorePct}%`;
		if (climateScoreEl) climateScoreEl.textContent = `Climate ${metrics.climateScorePct}%`;
		if (growthNoteEl) growthNoteEl.textContent = metrics.growthLimitingNote;

		syncInspection();
	};

	const updateState = (patch: Partial<GreenhouseState>) => {
		state = { ...state, ...patch };
		manager?.updateState(state);
		syncControls();
	};

	const syncFullscreenUI = (active: boolean) => {
		isFullscreen = active;
		root.classList.toggle('is-fullscreen', active && document.fullscreenElement !== root);
		if (fsEnterIcon) fsEnterIcon.hidden = active;
		if (fsExitIcon) fsExitIcon.hidden = !active;
		if (fsLabel) fsLabel.textContent = active ? 'Exit' : 'Fullscreen';
		fsBtn?.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
		manager?.setZoomEnabled(active);
		manager?.resize();
		syncPauseState();
	};

	const toggleFullscreen = async () => {
		if (isFullscreen) {
			if (document.fullscreenElement === root) {
				try {
					await document.exitFullscreen();
				} catch {
					syncFullscreenUI(false);
				}
			} else {
				syncFullscreenUI(false);
			}
			return;
		}
		if (typeof root.requestFullscreen === 'function') {
			try {
				await root.requestFullscreen();
				return;
			} catch {
				// Fallback to CSS fixed fullscreen
			}
		}
		syncFullscreenUI(true);
	};

	// Initialize Three.js Scene Manager
	try {
		manager = new GreenhouseSceneManager(
			canvasHost,
			state,
			{
				onMetrics: (live, synced) => {
					metrics = live;
					if (synced) {
						let changed = false;
						if (
							typeof synced.timeOfDay === 'number' &&
							Math.abs(state.timeOfDay - synced.timeOfDay) > 0.04
						) {
							state.timeOfDay = synced.timeOfDay;
							changed = true;
						}
						if (
							typeof synced.growthDay === 'number' &&
							Math.abs(state.growthDay - synced.growthDay) > 0.05
						) {
							state.growthDay = synced.growthDay;
							changed = true;
						}
						if (
							typeof synced.growthPlaying === 'boolean' &&
							state.growthPlaying !== synced.growthPlaying
						) {
							state.growthPlaying = synced.growthPlaying;
							changed = true;
						}
						if (changed) syncControls();
					}
					syncMetrics();
				},
				onSelectPart: (part) => {
					selectedPart = part;
					if (part === 'pump') {
						manager?.flyToPreset('pump');
					} else if (part === 'channels') {
						manager?.flyToPreset('channels');
					}
					syncInspection();
				},
				onContextLost: (lost) => {
					if (errorEl && errorMsgEl) {
						errorEl.hidden = !lost;
						errorMsgEl.textContent = 'WebGL context was temporarily lost. Restoring scene…';
					}
				},
			},
			{
				zoomEnabled: false,
				reducedMotion: reducedMotionQuery.matches,
			},
		);
		root.dataset.ready = 'true';
	} catch {
		root.dataset.ready = 'true';
		if (errorEl) errorEl.hidden = false;
	}

	syncControls();
	syncMetrics();
	setCollapsed(true);

	// Event listeners
	const ac = new AbortController();
	const { signal } = ac;

	toggleDockBtn?.addEventListener(
		'click',
		() => {
			setCollapsed(!collapsed);
		},
		{ signal },
	);

	for (const tab of tabs) {
		tab.addEventListener(
			'click',
			() => {
				if (tab.dataset.gh3dTab) setActiveTab(tab.dataset.gh3dTab);
			},
			{ signal },
		);
		tab.addEventListener(
			'keydown',
			(e) => {
				const idx = tabs.indexOf(tab);
				let nextIdx = -1;
				if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
				else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
				else if (e.key === 'Home') nextIdx = 0;
				else if (e.key === 'End') nextIdx = tabs.length - 1;
				if (nextIdx >= 0) {
					e.preventDefault();
					const target = tabs[nextIdx];
					if (target.dataset.gh3dTab) {
						setActiveTab(target.dataset.gh3dTab);
						target.focus();
					}
				}
			},
			{ signal },
		);
	}

	cutawayBtn?.addEventListener(
		'click',
		() => updateState({ channelCutaway: !state.channelCutaway }),
		{ signal },
	);

	audioBtn?.addEventListener(
		'click',
		() => updateState({ audioEnabled: !state.audioEnabled }),
		{ signal },
	);

	zoomInBtn?.addEventListener('click', () => manager?.zoomBy(0.84), { signal });
	zoomOutBtn?.addEventListener('click', () => manager?.zoomBy(1.18), { signal });
	fsBtn?.addEventListener('click', () => void toggleFullscreen(), { signal });

	inspectCloseBtn?.addEventListener(
		'click',
		() => {
			selectedPart = null;
			syncInspection();
		},
		{ signal },
	);

	inspectPrimaryBtn?.addEventListener(
		'click',
		() => {
			if (selectedPart === 'pump') {
				updateState({ pumpEnabled: !state.pumpEnabled });
			} else if (selectedPart === 'channels') {
				updateState({ channelCutaway: !state.channelCutaway });
			} else if (selectedPart === 'lights') {
				updateState({ growLightMode: state.growLightMode === 'on' ? 'auto' : 'on' });
			} else if (selectedPart === 'vents') {
				updateState({ ventMode: state.ventMode === 'open' ? 'auto' : 'open' });
			}
		},
		{ signal },
	);

	// Lighting listeners
	timeInput?.addEventListener(
		'input',
		() => updateState({ timeOfDay: parseFloat(timeInput.value), autoCycleTime: false }),
		{ signal },
	);
	autoCycleBtn?.addEventListener(
		'click',
		() => updateState({ autoCycleTime: !state.autoCycleTime }),
		{ signal },
	);
	for (const btn of timePresetBtns) {
		btn.addEventListener(
			'click',
			() => {
				const hour = Number(btn.dataset.gh3dTimePreset);
				if (!Number.isNaN(hour)) updateState({ timeOfDay: hour, autoCycleTime: false });
			},
			{ signal },
		);
	}
	for (const btn of lightModeBtns) {
		btn.addEventListener(
			'click',
			() => {
				const mode = btn.dataset.gh3dLight as GrowLightMode | undefined;
				if (mode) updateState({ growLightMode: mode });
			},
			{ signal },
		);
	}

	// Weather listeners
	for (const btn of weatherBtns) {
		btn.addEventListener(
			'click',
			() => {
				const weather = btn.dataset.gh3dWeather as WeatherType | undefined;
				if (weather) updateState({ weather });
			},
			{ signal },
		);
	}
	for (const btn of ventModeBtns) {
		btn.addEventListener(
			'click',
			() => {
				const ventMode = btn.dataset.gh3dVent as VentMode | undefined;
				if (ventMode) updateState({ ventMode });
			},
			{ signal },
		);
	}

	// Pump listeners
	pumpToggleBtn?.addEventListener(
		'click',
		() => updateState({ pumpEnabled: !state.pumpEnabled }),
		{ signal },
	);
	pumpSpeedInput?.addEventListener(
		'input',
		() => updateState({ pumpSpeed: parseInt(pumpSpeedInput.value, 10) }),
		{ signal },
	);
	for (const btn of pumpModeBtns) {
		btn.addEventListener(
			'click',
			() => {
				const pumpMode = btn.dataset.gh3dPumpMode as PumpMode | undefined;
				if (pumpMode) updateState({ pumpMode });
			},
			{ signal },
		);
	}

	// Growth listeners
	growthToggleBtn?.addEventListener(
		'click',
		() => {
			if (!state.growthMode) {
				updateState({
					growthMode: true,
					growthPlaying: true,
					growthDay: state.growthDay >= 34.5 ? 0 : state.growthDay,
					cameraPreset: 'channels',
				});
			} else {
				updateState({ growthMode: false, growthPlaying: false });
			}
		},
		{ signal },
	);
	growthPlayBtn?.addEventListener(
		'click',
		() => {
			if (!state.growthMode) {
				updateState({
					growthMode: true,
					growthPlaying: true,
					growthDay: state.growthDay >= 34.5 ? 0 : state.growthDay,
					cameraPreset: 'channels',
				});
				return;
			}
			if (!state.growthPlaying && state.growthDay >= 34.8) {
				updateState({ growthDay: 0, growthPlaying: true });
			} else {
				updateState({ growthPlaying: !state.growthPlaying });
			}
		},
		{ signal },
	);
	growthResetBtn?.addEventListener(
		'click',
		() => updateState({ growthMode: true, growthDay: 0, growthPlaying: true }),
		{ signal },
	);
	growthDayInput?.addEventListener(
		'input',
		() =>
			updateState({
				growthMode: true,
				growthPlaying: false,
				growthDay: parseFloat(growthDayInput.value),
			}),
		{ signal },
	);
	for (const btn of growthSpeedBtns) {
		btn.addEventListener(
			'click',
			() => {
				const speed = Number(btn.dataset.gh3dGrowthSpeed);
				if (!Number.isNaN(speed)) updateState({ growthSpeed: speed });
			},
			{ signal },
		);
	}

	// Camera listeners
	for (const btn of cameraBtns) {
		btn.addEventListener(
			'click',
			() => {
				const preset = btn.dataset.gh3dCamera as CameraPreset | undefined;
				if (preset) updateState({ cameraPreset: preset });
			},
			{ signal },
		);
	}

	// Scoped keyboard shortcuts (only when 3D viewport is focused, hovered, or fullscreen)
	window.addEventListener(
		'keydown',
		(e) => {
			if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
			const activeInStage =
				isFullscreen ||
				root === document.activeElement ||
				root.contains(document.activeElement) ||
				root.matches(':hover');
			if (!activeInStage) return;

			if (e.key === 'Escape') {
				if (isFullscreen && document.fullscreenElement !== root) {
					syncFullscreenUI(false);
				} else if (selectedPart) {
					selectedPart = null;
					syncInspection();
				}
				return;
			}

			const key = e.key.toLowerCase();
			if (key === 'h') {
				setCollapsed(!collapsed);
			} else if (key === 'p') {
				updateState({ pumpEnabled: !state.pumpEnabled });
			} else if (key === 'c') {
				updateState({ channelCutaway: !state.channelCutaway });
			} else if (key === 'g') {
				const active = !state.growthMode;
				updateState({
					growthMode: active,
					growthPlaying: active,
					growthDay: active && state.growthDay >= 34.5 ? 0 : state.growthDay,
				});
			} else if (key === '1') {
				updateState({ cameraPreset: 'overview' });
			} else if (key === '2') {
				updateState({ cameraPreset: 'channels' });
			} else if (key === '3') {
				updateState({ cameraPreset: 'pump' });
			} else if (key === '4') {
				updateState({ cameraPreset: 'interior' });
			}
		},
		{ signal },
	);

	document.addEventListener(
		'fullscreenchange',
		() => {
			syncFullscreenUI(document.fullscreenElement === root);
		},
		{ signal },
	);

	document.addEventListener('visibilitychange', syncPauseState, { signal });

	const handleMotionChange = (e: MediaQueryListEvent) => {
		manager?.setReducedMotion(e.matches);
	};
	reducedMotionQuery.addEventListener('change', handleMotionChange, { signal });

	// Pause render loop automatically when scrolled out of view
	let intersectionObserver: IntersectionObserver | null = null;
	if (typeof IntersectionObserver !== 'undefined') {
		intersectionObserver = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					isInViewport = entry.isIntersecting;
				}
				syncPauseState();
			},
			{ threshold: 0.02 },
		);
		intersectionObserver.observe(root);
	}

	return {
		dispose: () => {
			ac.abort();
			intersectionObserver?.disconnect();
			manager?.dispose();
			manager = null;
		},
	};
}
