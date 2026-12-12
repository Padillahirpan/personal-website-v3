export type WeatherType = 'clear' | 'cloudy' | 'rain' | 'storm' | 'mist';

export type GrowLightMode = 'auto' | 'on' | 'off';

export type PumpMode = 'continuous' | 'interval';

export type VentMode = 'auto' | 'open' | 'closed';

export type CameraPreset = 'overview' | 'channels' | 'pump' | 'interior';

export type InspectionPartId = 'pump' | 'channels' | 'lights' | 'vents' | null;

export type GrowthStageLabel = 'Seedling' | 'Vegetative' | 'Head Formation' | 'Harvest Ready';

export interface GreenhouseState {
	/** Time of day in hours [0, 24) */
	timeOfDay: number;
	/** Whether time advances automatically */
	autoCycleTime: boolean;
	/** Current weather condition */
	weather: WeatherType;
	/** Overhead full-spectrum LED grow light behavior */
	growLightMode: GrowLightMode;
	/** Roof vent control */
	ventMode: VentMode;
	/** Submersible pump master power */
	pumpEnabled: boolean;
	/** Submersible pump PWM speed 0–100 */
	pumpSpeed: number;
	/** Continuous vs interval timer (14s on / 6s off accelerated cycle) */
	pumpMode: PumpMode;
	/** Slide open front NFT gully lid to inspect roots & nutrient film */
	channelCutaway: boolean;
	/** Active camera viewpoint */
	cameraPreset: CameraPreset;
	/** Ambient procedural audio enabled */
	audioEnabled: boolean;
	/** Growth Mode time-lapse visualization enabled */
	growthMode: boolean;
	/** Whether the Growth Mode time-lapse is actively playing */
	growthPlaying: boolean;
	/** Simulated crop maturation day [0, 35] */
	growthDay: number;
	/** Time-lapse speed multiplier (1, 3, or 6) */
	growthSpeed: number;
}

export interface LiveMetrics {
	flowRateLpm: number;
	pumpActuallyRunning: boolean;
	growLightsActive: boolean;
	ventOpenRatio: number;
	tempC: number;
	humidityPct: number;
	ecMs: number;
	phLevel: number;
	waterLevelPct: number;
	cyclePhaseLabel: string;
	growthDay: number;
	growthStage: GrowthStageLabel;
	growthRateFactor: number;
	lightScorePct: number;
	flowScorePct: number;
	climateScorePct: number;
	plantVigor: number;
	growthLimitingNote: string;
}

export const DEFAULT_GREENHOUSE_STATE: GreenhouseState = {
	timeOfDay: 9.5,
	autoCycleTime: false,
	weather: 'clear',
	growLightMode: 'auto',
	ventMode: 'auto',
	pumpEnabled: true,
	pumpSpeed: 76,
	pumpMode: 'continuous',
	channelCutaway: false,
	cameraPreset: 'overview',
	audioEnabled: false,
	growthMode: false,
	growthPlaying: false,
	growthDay: 0,
	growthSpeed: 3,
};
