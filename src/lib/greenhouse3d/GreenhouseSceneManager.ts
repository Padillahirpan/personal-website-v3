import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
	CameraPreset,
	GreenhouseState,
	GrowthStageLabel,
	InspectionPartId,
	LiveMetrics,
} from '../../types/greenhouse';
import {
	createProceduralTextures,
	type ProceduralTextureSet,
	updateControllerScreenTexture,
} from './textures';
import { createMaterials, type GreenhouseMaterials } from './materials';
import { buildEnvironment, type EnvironmentRig } from './buildEnvironment';
import { buildGreenhouse, type GreenhouseStructure } from './buildGreenhouse';
import { buildHydroponics, type HydroponicSystem } from './buildHydroponics';
import { GreenhouseAudioEngine } from './audioEngine';

interface CameraGoal {
	position: THREE.Vector3;
	target: THREE.Vector3;
}

export interface SceneManagerOptions {
	zoomEnabled?: boolean;
	reducedMotion?: boolean;
}

const CAMERA_PRESETS: Record<
	CameraPreset,
	{ pos: [number, number, number]; target: [number, number, number] }
> = {
	overview: { pos: [4.35, 2.55, 5.15], target: [0.0, 1.05, 0.0] },
	channels: { pos: [-0.25, 1.88, 2.25], target: [-0.15, 0.95, 0.22] },
	pump: { pos: [2.05, 0.88, 1.55], target: [0.96, 0.36, 0.08] },
	interior: { pos: [-1.15, 1.48, 1.18], target: [0.35, 0.92, -0.15] },
};

const _sunDir = new THREE.Vector3();
const _sunColorDay = new THREE.Color('#fff5e0');
const _sunColorWarm = new THREE.Color('#ff9d52');
const _moonColor = new THREE.Color('#7ca3d6');
const _keyColorTmp = new THREE.Color();
const _fogDay = new THREE.Color('#c8e4f5');
const _fogSunset = new THREE.Color('#d89367');
const _fogNight = new THREE.Color('#0f1a2b');
const _fogStorm = new THREE.Color('#3c4752');
const _fogRain = new THREE.Color('#6f808f');
const _fogMist = new THREE.Color('#cad9de');
const _fogTmp = new THREE.Color();
const _hemiSkyDay = new THREE.Color('#b4dcff');
const _hemiSkyNight = new THREE.Color('#233a5c');
const _hemiGroundDay = new THREE.Color('#4a5f3b');
const _hemiGroundNight = new THREE.Color('#131c17');
const _pointerNdc = new THREE.Vector2();
const _zoomVec = new THREE.Vector3();

function detectSoftwareGl(): boolean {
	try {
		const canvas = document.createElement('canvas');
		const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
		if (!gl) return true;
		const ext = gl.getExtension('WEBGL_debug_renderer_info');
		const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
		const gpu = String(gl.getParameter(param) || '');
		gl.getExtension('WEBGL_lose_context')?.loseContext();
		return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
	} catch {
		return true;
	}
}

export class GreenhouseSceneManager {
	private container: HTMLElement;
	private isSoftwareGl: boolean;
	private reducedMotion: boolean;
	private renderer: THREE.WebGLRenderer;
	private scene: THREE.Scene;
	private camera: THREE.PerspectiveCamera;
	private controls: OrbitControls;
	private resizeObserver: ResizeObserver | null = null;
	private textures: ProceduralTextureSet;
	private materials: GreenhouseMaterials;
	private envRig: EnvironmentRig;
	private greenhouse: GreenhouseStructure;
	private hydro: HydroponicSystem;
	private audio: GreenhouseAudioEngine;

	private keyLight: THREE.DirectionalLight;
	private hemiLight: THREE.HemisphereLight;
	private rimLight: THREE.DirectionalLight;
	private fog: THREE.FogExp2;
	private envTexture: THREE.Texture;

	private raycaster = new THREE.Raycaster();
	private interactables: THREE.Object3D[] = [];

	private state: GreenhouseState;
	private onMetricsCallback: (
		metrics: LiveMetrics,
		synced?: { timeOfDay?: number; growthDay?: number; growthPlaying?: boolean },
	) => void;
	private onSelectPartCallback: (part: InspectionPartId) => void;
	private onContextLostCallback: (lost: boolean) => void;

	private cameraGoal: CameraGoal | null = null;
	private frameId = 0;
	private disposed = false;
	private paused = false;
	private lastTimestamp = 0;
	private elapsed = 0;
	private lastMetricsEmit = 0;
	private lastScreenDraw = 0;
	private lightningFlash = 0;
	private nextLightningAt = 4.5;
	private plantVigor = 0.96;

	private pointerDownPos = { x: 0, y: 0 };

	constructor(
		container: HTMLElement,
		initialState: GreenhouseState,
		callbacks: {
			onMetrics: (
				metrics: LiveMetrics,
				synced?: { timeOfDay?: number; growthDay?: number; growthPlaying?: boolean },
			) => void;
			onSelectPart: (part: InspectionPartId) => void;
			onContextLost: (lost: boolean) => void;
		},
		options: SceneManagerOptions = {},
	) {
		this.container = container;
		this.state = { ...initialState };
		this.reducedMotion = Boolean(options.reducedMotion);
		this.onMetricsCallback = callbacks.onMetrics;
		this.onSelectPartCallback = callbacks.onSelectPart;
		this.onContextLostCallback = callbacks.onContextLost;

		this.isSoftwareGl = detectSoftwareGl();

		// 1. Renderer setup (ACESFilmic + SRGB + Software-WebGL guard)
		this.renderer = new THREE.WebGLRenderer({
			antialias: !this.isSoftwareGl,
			powerPreference: 'high-performance',
		});
		this.renderer.outputColorSpace = THREE.SRGBColorSpace;
		this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
		this.renderer.toneMappingExposure = 1.08;
		this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
		this.renderer.shadowMap.enabled = !this.isSoftwareGl;
		this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

		const initW = Math.max(container.clientWidth, 1);
		const initH = Math.max(container.clientHeight, 1);
		this.renderer.setSize(initW, initH);
		this.renderer.domElement.style.display = 'block';
		this.renderer.domElement.style.width = '100%';
		this.renderer.domElement.style.height = '100%';

		container.appendChild(this.renderer.domElement);

		// 2. Scene, Fog & Studio Environment Reflections
		this.scene = new THREE.Scene();
		this.fog = new THREE.FogExp2(0xc8e4f5, 0.015);
		this.scene.fog = this.fog;

		const pmrem = new THREE.PMREMGenerator(this.renderer);
		this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
		this.scene.environment = this.envTexture;
		this.scene.environmentIntensity = 0.72;
		pmrem.dispose();

		// 3. Camera & OrbitControls
		this.camera = new THREE.PerspectiveCamera(44, initW / initH, 0.1, 140);
		const startPreset = CAMERA_PRESETS[initialState.cameraPreset];
		this.camera.position.set(...startPreset.pos);

		this.controls = new OrbitControls(this.camera, this.renderer.domElement);
		this.controls.target.set(...startPreset.target);
		this.controls.enableDamping = !this.isSoftwareGl && !this.reducedMotion;
		this.controls.dampingFactor = 0.065;
		this.controls.enableZoom = options.zoomEnabled ?? false;
		this.controls.minDistance = 1.15;
		this.controls.maxDistance = 16.5;
		this.controls.maxPolarAngle = Math.PI * 0.485;
		this.controls.minPolarAngle = 0.12;
		this.controls.enablePan = true;
		this.controls.addEventListener('start', this.handleControlsStart);
		this.controls.update();

		// 4. Three-Point Natural Lighting Rig
		this.hemiLight = new THREE.HemisphereLight(0xb4dcff, 0x4a5f3b, 0.72);
		this.scene.add(this.hemiLight);

		this.keyLight = new THREE.DirectionalLight(0xfff5e0, 2.2);
		this.keyLight.position.set(6, 9, 5);
		this.keyLight.castShadow = !this.isSoftwareGl;
		this.keyLight.shadow.mapSize.width = 2048;
		this.keyLight.shadow.mapSize.height = 2048;
		const d = 7.5;
		this.keyLight.shadow.camera.left = -d;
		this.keyLight.shadow.camera.right = d;
		this.keyLight.shadow.camera.top = d;
		this.keyLight.shadow.camera.bottom = -d;
		this.keyLight.shadow.camera.near = 1;
		this.keyLight.shadow.camera.far = 32;
		this.keyLight.shadow.bias = -0.0004;
		this.keyLight.shadow.normalBias = 0.02;
		this.scene.add(this.keyLight);

		this.rimLight = new THREE.DirectionalLight(0xaad0ff, 0.45);
		this.rimLight.position.set(-7, 4.5, -6);
		this.scene.add(this.rimLight);

		// 5. Procedural Assets, Materials & Modular 3D Sub-Systems
		const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
		this.textures = createProceduralTextures(maxAniso);
		this.materials = createMaterials(this.textures, this.isSoftwareGl);

		this.envRig = buildEnvironment(this.materials, this.textures);
		this.scene.add(this.envRig.group);

		this.greenhouse = buildGreenhouse(this.materials);
		this.scene.add(this.greenhouse.group);

		this.hydro = buildHydroponics(this.materials, this.textures);
		this.scene.add(this.hydro.group);

		this.interactables = [...this.greenhouse.interactables, ...this.hydro.interactables];
		this.raycaster.layers.set(1);

		updateControllerScreenTexture(this.textures.controllerCtx, this.textures.controllerTexture, {
			pumpOn: true,
			flowLpm: 3.1,
			ecMs: 1.42,
			ph: 6.0,
			tempC: 22.4,
			growLightsOn: false,
		});

		// 6. Procedural Audio Engine
		this.audio = new GreenhouseAudioEngine();

		// 7. Pre-warm shaders on real GPUs
		if (!this.isSoftwareGl) {
			this.renderer.compile(this.scene, this.camera);
		}

		// 8. Listeners + ResizeObserver for embedded container layout shifts
		window.addEventListener('resize', this.handleResize);
		if (typeof ResizeObserver !== 'undefined') {
			this.resizeObserver = new ResizeObserver(() => this.handleResize());
			this.resizeObserver.observe(container);
		}
		this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
		this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
		this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
		this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

		this.lastTimestamp = performance.now();
		this.tick();
	}

	public updateState(next: GreenhouseState) {
		const presetChanged = next.cameraPreset !== this.state.cameraPreset;
		const audioChanged = next.audioEnabled !== this.state.audioEnabled;
		this.state = { ...next };

		if (presetChanged) {
			this.flyToPreset(next.cameraPreset);
		}
		if (audioChanged) {
			this.audio.setEnabled(next.audioEnabled);
		}
	}

	public setZoomEnabled(enabled: boolean) {
		this.controls.enableZoom = enabled;
	}

	public setReducedMotion(reduced: boolean) {
		this.reducedMotion = reduced;
		this.controls.enableDamping = !this.isSoftwareGl && !reduced;
	}

	public setPaused(paused: boolean) {
		if (this.disposed || this.paused === paused) return;
		this.paused = paused;
		if (paused) {
			cancelAnimationFrame(this.frameId);
			clearTimeout(this.frameId);
			this.audio.setSuspended(true);
		} else {
			this.audio.setSuspended(false);
			this.lastTimestamp = performance.now();
			this.handleResize();
			this.tick();
		}
	}

	public zoomBy(scale: number) {
		this.cameraGoal = null;
		_zoomVec.subVectors(this.camera.position, this.controls.target);
		const dist = _zoomVec.length();
		const nextDist = THREE.MathUtils.clamp(
			dist * scale,
			this.controls.minDistance,
			this.controls.maxDistance,
		);
		_zoomVec.setLength(nextDist);
		this.camera.position.copy(this.controls.target).add(_zoomVec);
		this.controls.update();
	}

	public flyToPreset(preset: CameraPreset) {
		const p = CAMERA_PRESETS[preset];
		if (this.reducedMotion) {
			this.cameraGoal = null;
			this.camera.position.set(...p.pos);
			this.controls.target.set(...p.target);
			this.controls.update();
			return;
		}
		this.cameraGoal = {
			position: new THREE.Vector3(...p.pos),
			target: new THREE.Vector3(...p.target),
		};
	}

	public resize() {
		this.handleResize();
	}

	private handleControlsStart = () => {
		this.cameraGoal = null;
	};

	private handleResize = () => {
		if (this.disposed) return;
		const w = this.container.clientWidth;
		const h = this.container.clientHeight;
		if (w <= 0 || h <= 0) return;
		this.camera.aspect = w / h;
		this.camera.updateProjectionMatrix();
		this.renderer.setSize(w, h, false);
	};

	private handlePointerDown = (e: PointerEvent) => {
		this.pointerDownPos.x = e.clientX;
		this.pointerDownPos.y = e.clientY;
	};

	private handlePointerUp = (e: PointerEvent) => {
		const dist = Math.hypot(
			e.clientX - this.pointerDownPos.x,
			e.clientY - this.pointerDownPos.y,
		);
		if (dist > 6) return;

		const rect = this.renderer.domElement.getBoundingClientRect();
		_pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
		_pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

		this.raycaster.setFromCamera(_pointerNdc, this.camera);
		const hits = this.raycaster.intersectObjects(this.interactables, false);
		if (hits.length > 0) {
			const id = (hits[0].object.userData.inspectId as InspectionPartId) ?? null;
			this.onSelectPartCallback(id);
		} else {
			this.onSelectPartCallback(null);
		}
	};

	private handleContextLost = (e: Event) => {
		e.preventDefault();
		this.onContextLostCallback(true);
	};

	private handleContextRestored = () => {
		this.onContextLostCallback(false);
	};

	private computeMetrics(elapsed: number): LiveMetrics {
		const t = this.state.timeOfDay;
		const w = this.state.weather;

		let pumpActuallyRunning = this.state.pumpEnabled && this.state.pumpSpeed > 0;
		let cyclePhaseLabel = pumpActuallyRunning ? 'Continuous Flow' : 'Standby';
		if (this.state.pumpEnabled && this.state.pumpMode === 'interval') {
			const cyclePos = elapsed % 20;
			const inOnWindow = cyclePos < 14;
			pumpActuallyRunning = inOnWindow && this.state.pumpSpeed > 0;
			cyclePhaseLabel = inOnWindow
				? `Cycle On (${Math.ceil(14 - cyclePos)}s)`
				: `Drain Pause (${Math.ceil(20 - cyclePos)}s)`;
		}

		const speed01 = this.state.pumpSpeed / 100;
		const flowRateLpm = pumpActuallyRunning ? 0.5 + speed01 * 3.7 : 0.0;

		const sunElev = Math.sin(((t - 6) / 12) * Math.PI);
		const isDarkOrDim = sunElev < 0.18 || w === 'storm';
		const growLightsActive =
			this.state.growLightMode === 'on'
				? true
				: this.state.growLightMode === 'off'
					? false
					: isDarkOrDim;

		let ventOpenRatio = 0.0;
		if (this.state.ventMode === 'open') {
			ventOpenRatio = 1.0;
		} else if (this.state.ventMode === 'closed') {
			ventOpenRatio = 0.0;
		} else {
			if (w === 'rain' || w === 'storm') {
				ventOpenRatio = 0.0;
			} else if (w === 'mist') {
				ventOpenRatio = 0.25;
			} else {
				ventOpenRatio = THREE.MathUtils.clamp(sunElev * 0.95, 0.08, 0.95);
			}
		}

		const diurnalTemp = Math.max(0, sunElev) * 7.2;
		const weatherTempOffset =
			w === 'storm'
				? -4.5
				: w === 'rain'
					? -3.2
					: w === 'cloudy'
						? -1.6
						: w === 'mist'
							? -2.2
							: 1.0;
		const tempC =
			17.5 + diurnalTemp + weatherTempOffset + (growLightsActive ? 1.2 : 0) - ventOpenRatio * 1.4;

		const baseHum =
			w === 'rain' || w === 'storm' ? 84 : w === 'mist' ? 88 : w === 'cloudy' ? 68 : 56;
		const humidityPct = THREE.MathUtils.clamp(
			Math.round(baseHum + (pumpActuallyRunning ? 4 : -3) - ventOpenRatio * 6),
			42,
			95,
		);

		const ecMs = 1.38 + (pumpActuallyRunning ? 0.04 : 0) + Math.sin(elapsed * 0.25) * 0.01;
		const phLevel = 6.0 + Math.cos(elapsed * 0.18) * 0.04;
		const waterLevelPct = pumpActuallyRunning ? 78 : 83;

		const dayFactor = THREE.MathUtils.smoothstep(sunElev, -0.14, 0.28);
		const weatherSunAtten =
			w === 'storm' ? 0.2 : w === 'rain' ? 0.34 : w === 'cloudy' ? 0.56 : w === 'mist' ? 0.65 : 1.0;

		const solarPar = dayFactor * weatherSunAtten;
		const ledPar = growLightsActive ? 0.88 : 0.0;
		const lightScore = THREE.MathUtils.clamp(solarPar + ledPar, 0.08, 1.18);

		const flowScore = pumpActuallyRunning
			? THREE.MathUtils.clamp(0.42 + (flowRateLpm / 3.2) * 0.62, 0.45, 1.08)
			: 0.08;

		const tempDist = Math.abs(tempC - 21.0);
		const tempFactor = THREE.MathUtils.clamp(1.05 - (tempDist / 12.0) * 0.65, 0.38, 1.05);
		const humDist = Math.abs(humidityPct - 66);
		const humFactor = THREE.MathUtils.clamp(1.02 - (humDist / 45.0) * 0.35, 0.65, 1.02);
		const climateScore = THREE.MathUtils.clamp(tempFactor * 0.72 + humFactor * 0.28, 0.38, 1.05);

		let growthRateFactor = lightScore * 0.44 + flowScore * 0.38 + climateScore * 0.18;
		if (!pumpActuallyRunning) {
			growthRateFactor *= 0.16;
		} else if (lightScore < 0.22) {
			growthRateFactor *= 0.3;
		}
		growthRateFactor = THREE.MathUtils.clamp(growthRateFactor, 0.05, 1.32);

		let growthLimitingNote = 'Optimal conditions';
		if (!pumpActuallyRunning) {
			growthLimitingNote = 'Pump stopped — nutrient flow stalled';
		} else if (lightScore < 0.32) {
			growthLimitingNote = 'Low light — enable LED grow bars';
		} else if (tempC < 17.2) {
			growthLimitingNote = 'Cool weather — slower metabolism';
		} else if (tempC > 25.5) {
			growthLimitingNote = 'Warm canopy — open roof vents';
		} else if (growthRateFactor >= 1.08) {
			growthLimitingNote = 'Peak photosynthesis & uptake';
		}

		const activeDay = this.state.growthMode ? this.state.growthDay : 33;
		const growthStage: GrowthStageLabel =
			activeDay < 7
				? 'Seedling'
				: activeDay < 16
					? 'Vegetative'
					: activeDay < 27
						? 'Head Formation'
						: 'Harvest Ready';

		return {
			flowRateLpm,
			pumpActuallyRunning,
			growLightsActive,
			ventOpenRatio,
			tempC,
			humidityPct,
			ecMs,
			phLevel,
			waterLevelPct,
			cyclePhaseLabel,
			growthDay: activeDay,
			growthStage,
			growthRateFactor,
			lightScorePct: Math.min(100, Math.round(lightScore * 100)),
			flowScorePct: Math.min(100, Math.round(flowScore * 100)),
			climateScorePct: Math.min(100, Math.round(climateScore * 100)),
			plantVigor: this.plantVigor,
			growthLimitingNote,
		};
	}

	private updateLightingAndAtmosphere(dt: number, metrics: LiveMetrics) {
		const t = this.state.timeOfDay;
		const w = this.state.weather;

		const sunAngle = ((t - 6) / 24) * Math.PI * 2;
		const elevSin = Math.sin(sunAngle);
		const elevCos = Math.cos(sunAngle);

		_sunDir.set(-elevCos * 0.92, elevSin, 0.38).normalize();

		const dayFactor = THREE.MathUtils.smoothstep(elevSin, -0.14, 0.28);
		const sunsetFactor =
			Math.exp(-Math.pow((t - 6.3) / 1.35, 2)) + Math.exp(-Math.pow((t - 17.7) / 1.35, 2));

		const weatherSunAtten =
			w === 'storm' ? 0.2 : w === 'rain' ? 0.34 : w === 'cloudy' ? 0.56 : w === 'mist' ? 0.65 : 1.0;

		if (w === 'storm' && !this.reducedMotion) {
			if (this.elapsed >= this.nextLightningAt) {
				this.lightningFlash = 1.0;
				this.nextLightningAt = this.elapsed + 4.0 + Math.random() * 6.5;
			}
			this.lightningFlash = Math.max(0, this.lightningFlash - dt * 5.2);
		} else {
			this.lightningFlash = 0;
		}

		if (elevSin >= -0.05) {
			this.keyLight.position.copy(_sunDir).multiplyScalar(14);
			this.keyLight.position.y = Math.max(this.keyLight.position.y, 1.5);
			_keyColorTmp.copy(_sunColorDay).lerp(_sunColorWarm, Math.min(1, sunsetFactor * 0.95));
			this.keyLight.color.copy(_keyColorTmp);
			this.keyLight.intensity =
				(0.3 + dayFactor * 2.15) * weatherSunAtten + this.lightningFlash * 3.5;
		} else {
			this.keyLight.position.set(-_sunDir.x * 11, 9.5, -5.5);
			this.keyLight.color.copy(_moonColor);
			this.keyLight.intensity = 0.48 * weatherSunAtten + this.lightningFlash * 3.8;
		}

		this.hemiLight.color.copy(_hemiSkyNight).lerp(_hemiSkyDay, dayFactor);
		this.hemiLight.groundColor.copy(_hemiGroundNight).lerp(_hemiGroundDay, dayFactor);
		this.hemiLight.intensity =
			(0.32 + dayFactor * 0.56) * (0.65 + weatherSunAtten * 0.35) + this.lightningFlash * 0.8;

		this.rimLight.intensity = 0.2 + dayFactor * 0.35;
		this.scene.environmentIntensity = 0.28 + dayFactor * 0.52 + (metrics.growLightsActive ? 0.14 : 0);

		_fogTmp.copy(_fogNight).lerp(_fogDay, dayFactor);
		_fogTmp.lerp(_fogSunset, Math.min(1, sunsetFactor * 0.78));
		if (w === 'storm') {
			_fogTmp.lerp(_fogStorm, 0.72 * (0.4 + dayFactor * 0.6));
		} else if (w === 'rain') {
			_fogTmp.lerp(_fogRain, 0.58 * (0.4 + dayFactor * 0.6));
		} else if (w === 'mist') {
			_fogTmp.lerp(_fogMist, 0.62 * (0.35 + dayFactor * 0.65));
		}
		this.fog.color.copy(_fogTmp);

		const targetFogDensity =
			w === 'mist'
				? 0.044
				: w === 'storm'
					? 0.028
					: w === 'rain'
						? 0.022
						: w === 'cloudy'
							? 0.016
							: 0.011;
		this.fog.density = THREE.MathUtils.lerp(
			this.fog.density,
			targetFogDensity,
			1 - Math.exp(-3.0 * dt),
		);

		this.envRig.update(
			dt,
			this.elapsed,
			_sunDir,
			dayFactor,
			Math.min(1, sunsetFactor),
			w,
			this.lightningFlash,
			this.reducedMotion,
		);
	}

	private afterDraw(cb: () => void) {
		const gl = this.renderer.getContext() as WebGL2RenderingContext;
		if (typeof gl.fenceSync !== 'function') {
			this.frameId = window.setTimeout(cb, 80);
			return;
		}
		const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
		gl.flush();
		const poll = () => {
			if (this.disposed || this.paused) {
				if (sync) gl.deleteSync(sync);
				return;
			}
			const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
			if (state === gl.UNSIGNALED) {
				this.frameId = window.setTimeout(poll, 5);
			} else {
				if (sync) gl.deleteSync(sync);
				this.frameId = window.setTimeout(cb, 80);
			}
		};
		this.frameId = window.setTimeout(poll, 5);
	}

	private tick = () => {
		if (this.disposed || this.paused) return;

		const now = performance.now();
		const dt = Math.min((now - this.lastTimestamp) / 1000, 0.1);
		this.lastTimestamp = now;
		this.elapsed += dt;

		let timeAdvanced = false;
		if (this.state.autoCycleTime) {
			this.state.timeOfDay = (this.state.timeOfDay + dt * 0.34) % 24;
			timeAdvanced = true;
		}

		if (this.cameraGoal) {
			const k = 1 - Math.exp(-5.2 * dt);
			this.camera.position.lerp(this.cameraGoal.position, k);
			this.controls.target.lerp(this.cameraGoal.target, k);
			if (
				this.camera.position.distanceToSquared(this.cameraGoal.position) < 0.0004 &&
				this.controls.target.distanceToSquared(this.cameraGoal.target) < 0.0004
			) {
				this.camera.position.copy(this.cameraGoal.position);
				this.controls.target.copy(this.cameraGoal.target);
				this.cameraGoal = null;
			}
		}

		this.controls.update();

		const metrics = this.computeMetrics(this.elapsed);

		const targetVigor = THREE.MathUtils.clamp(
			(metrics.flowScorePct / 100) * 0.55 +
				(metrics.lightScorePct / 100) * 0.3 +
				(metrics.climateScorePct / 100) * 0.15,
			0.28,
			1.0,
		);
		this.plantVigor = THREE.MathUtils.lerp(
			this.plantVigor,
			targetVigor,
			1 - Math.exp(-0.9 * dt),
		);
		metrics.plantVigor = this.plantVigor;

		let growthAdvanced = false;
		let growthCompleted = false;
		if (this.state.growthMode && this.state.growthPlaying) {
			const daysPerSec = this.state.growthSpeed * 1.15 * metrics.growthRateFactor;
			this.state.growthDay = Math.min(35, this.state.growthDay + dt * daysPerSec);
			metrics.growthDay = this.state.growthDay;
			growthAdvanced = true;
			if (this.state.growthDay >= 35) {
				this.state.growthPlaying = false;
				growthCompleted = true;
			}
		}

		this.updateLightingAndAtmosphere(dt, metrics);

		const windStrength =
			this.state.weather === 'storm' ? 1.0 : this.state.weather === 'rain' ? 0.6 : 0.25;
		this.greenhouse.update(
			dt,
			metrics.ventOpenRatio,
			metrics.growLightsActive,
			this.reducedMotion ? 0.15 : 0.35 + metrics.ventOpenRatio * 0.65,
		);

		const visualGrowthDay = this.state.growthMode ? this.state.growthDay : 33.0;
		this.hydro.update(
			dt,
			this.elapsed,
			metrics.pumpActuallyRunning,
			this.state.pumpSpeed / 100,
			this.state.channelCutaway,
			windStrength,
			visualGrowthDay,
			this.plantVigor,
			this.reducedMotion,
		);

		this.audio.update(metrics.pumpActuallyRunning, this.state.pumpSpeed / 100, this.state.weather);

		if (this.elapsed - this.lastScreenDraw > 0.5) {
			this.lastScreenDraw = this.elapsed;
			updateControllerScreenTexture(this.textures.controllerCtx, this.textures.controllerTexture, {
				pumpOn: metrics.pumpActuallyRunning,
				flowLpm: metrics.flowRateLpm,
				ecMs: metrics.ecMs,
				ph: metrics.phLevel,
				tempC: metrics.tempC,
				growLightsOn: metrics.growLightsActive,
			});
		}

		if (growthCompleted || this.elapsed - this.lastMetricsEmit > 0.16) {
			this.lastMetricsEmit = this.elapsed;
			const synced =
				timeAdvanced || growthAdvanced || growthCompleted
					? {
							...(timeAdvanced ? { timeOfDay: this.state.timeOfDay } : {}),
							...(growthAdvanced || growthCompleted ? { growthDay: this.state.growthDay } : {}),
							...(growthCompleted ? { growthPlaying: false } : {}),
						}
					: undefined;
			this.onMetricsCallback(metrics, synced);
		}

		this.renderer.render(this.scene, this.camera);

		if (this.isSoftwareGl) {
			this.afterDraw(this.tick);
		} else {
			this.frameId = requestAnimationFrame(this.tick);
		}
	};

	public dispose() {
		this.disposed = true;
		cancelAnimationFrame(this.frameId);
		clearTimeout(this.frameId);

		this.resizeObserver?.disconnect();
		this.resizeObserver = null;
		window.removeEventListener('resize', this.handleResize);
		this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
		this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
		this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
		this.renderer.domElement.removeEventListener(
			'webglcontextrestored',
			this.handleContextRestored,
		);

		this.controls.removeEventListener('start', this.handleControlsStart);
		this.controls.dispose();

		this.audio.dispose();
		this.envRig.dispose();
		this.greenhouse.dispose();
		this.hydro.dispose();
		this.materials.dispose();
		this.textures.dispose();
		this.envTexture.dispose();

		this.renderer.dispose();
		if (this.renderer.domElement.parentNode === this.container) {
			this.container.removeChild(this.renderer.domElement);
		}
	}
}
