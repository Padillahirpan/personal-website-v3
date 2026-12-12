import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export interface GreenhouseMaterials {
	aluminumFrame: THREE.MeshStandardMaterial;
	aluminumAccent: THREE.MeshStandardMaterial;
	galvanizedSteel: THREE.MeshStandardMaterial;
	concretePlinth: THREE.MeshStandardMaterial;
	paverPad: THREE.MeshStandardMaterial;
	grassGround: THREE.MeshStandardMaterial;
	cedarWood: THREE.MeshStandardMaterial;
	polycarbonateGlass: THREE.MeshPhysicalMaterial;
	pvcChannel: THREE.MeshStandardMaterial;
	pvcFittings: THREE.MeshStandardMaterial;
	netPotBlack: THREE.MeshStandardMaterial;
	rockwool: THREE.MeshStandardMaterial;
	rootFiber: THREE.MeshStandardMaterial;
	lettuceLeaf: THREE.MeshStandardMaterial;
	pumpBody: THREE.MeshStandardMaterial;
	pumpImpeller: THREE.MeshStandardMaterial;
	pumpBrass: THREE.MeshStandardMaterial;
	pumpLed: THREE.MeshStandardMaterial;
	valveRed: THREE.MeshStandardMaterial;
	reservoirWall: THREE.MeshPhysicalMaterial;
	reservoirLid: THREE.MeshStandardMaterial;
	clearTube: THREE.MeshPhysicalMaterial;
	microTube: THREE.MeshStandardMaterial;
	nutrientWater: THREE.MeshPhysicalMaterial;
	waterFlowPulse: THREE.MeshStandardMaterial;
	ledHousing: THREE.MeshStandardMaterial;
	ledEmitter: THREE.MeshStandardMaterial;
	controllerBody: THREE.MeshStandardMaterial;
	controllerScreen: THREE.MeshBasicMaterial;
	foliageDark: THREE.MeshStandardMaterial;
	foliageMid: THREE.MeshStandardMaterial;
	bark: THREE.MeshStandardMaterial;
	rubberFoot: THREE.MeshStandardMaterial;
	dispose: () => void;
}

export function createMaterials(
	textures: ProceduralTextureSet,
	isSoftwareGl: boolean,
): GreenhouseMaterials {
	const aluminumFrame = new THREE.MeshStandardMaterial({
		color: 0x262d2b,
		metalness: 0.78,
		roughness: 0.34,
	});

	const aluminumAccent = new THREE.MeshStandardMaterial({
		color: 0x9aa6a1,
		metalness: 0.85,
		roughness: 0.24,
	});

	const galvanizedSteel = new THREE.MeshStandardMaterial({
		color: 0xbac4c2,
		metalness: 0.82,
		roughness: 0.36,
		roughnessMap: textures.steelRoughness,
	});

	const concretePlinth = new THREE.MeshStandardMaterial({
		color: 0x8f948e,
		metalness: 0.02,
		roughness: 0.88,
		bumpMap: textures.paverBump,
		bumpScale: 0.015,
	});

	const paverPad = new THREE.MeshStandardMaterial({
		map: textures.paverColor,
		bumpMap: textures.paverBump,
		bumpScale: 0.02,
		metalness: 0.02,
		roughness: 0.84,
	});

	const grassGround = new THREE.MeshStandardMaterial({
		map: textures.grassColor,
		metalness: 0.0,
		roughness: 0.94,
	});

	const cedarWood = new THREE.MeshStandardMaterial({
		map: textures.woodColor,
		bumpMap: textures.woodBump,
		bumpScale: 0.018,
		metalness: 0.0,
		roughness: 0.76,
	});

	// Polycarbonate / tempered greenhouse glazing — crisp reflections without obscuring interior lettuce
	const polycarbonateGlass = new THREE.MeshPhysicalMaterial({
		color: 0xdff2f0,
		metalness: 0.04,
		roughness: 0.14,
		bumpMap: textures.polycarbonateBump,
		bumpScale: 0.004,
		transparent: true,
		opacity: isSoftwareGl ? 0.24 : 0.26,
		clearcoat: 0.85,
		clearcoatRoughness: 0.12,
		reflectivity: 0.9,
		depthWrite: false,
		side: THREE.DoubleSide,
	});

	const pvcChannel = new THREE.MeshStandardMaterial({
		color: 0xf1f4f2,
		metalness: 0.04,
		roughness: 0.28,
	});

	const pvcFittings = new THREE.MeshStandardMaterial({
		color: 0xd5dedb,
		metalness: 0.06,
		roughness: 0.38,
	});

	const netPotBlack = new THREE.MeshStandardMaterial({
		color: 0x1d2120,
		metalness: 0.06,
		roughness: 0.62,
	});

	const rockwool = new THREE.MeshStandardMaterial({
		color: 0x8d8260,
		metalness: 0.0,
		roughness: 0.94,
	});

	const rootFiber = new THREE.MeshStandardMaterial({
		color: 0xeae4cc,
		metalness: 0.0,
		roughness: 0.85,
	});

	const lettuceLeaf = new THREE.MeshStandardMaterial({
		color: 0xffffff,
		map: textures.lettuceColor,
		bumpMap: textures.lettuceBump,
		bumpScale: 0.012,
		metalness: 0.02,
		roughness: 0.44,
		side: THREE.DoubleSide,
	});

	const pumpBody = new THREE.MeshStandardMaterial({
		color: 0x1a2024,
		metalness: 0.18,
		roughness: 0.56,
	});

	const pumpImpeller = new THREE.MeshStandardMaterial({
		color: 0x22c55e,
		metalness: 0.2,
		roughness: 0.32,
	});

	const pumpBrass = new THREE.MeshStandardMaterial({
		color: 0xc99f49,
		metalness: 0.88,
		roughness: 0.24,
	});

	const pumpLed = new THREE.MeshStandardMaterial({
		color: 0x22c55e,
		emissive: 0x22c55e,
		emissiveIntensity: 2.2,
		roughness: 0.2,
	});

	const valveRed = new THREE.MeshStandardMaterial({
		color: 0xd63b2f,
		metalness: 0.14,
		roughness: 0.34,
	});

	const reservoirWall = new THREE.MeshPhysicalMaterial({
		color: 0xbce0e8,
		metalness: 0.04,
		roughness: 0.18,
		transparent: true,
		opacity: isSoftwareGl ? 0.36 : 0.38,
		clearcoat: 0.7,
		clearcoatRoughness: 0.15,
		depthWrite: false,
		side: THREE.DoubleSide,
	});

	const reservoirLid = new THREE.MeshStandardMaterial({
		color: 0x2f3b3e,
		metalness: 0.12,
		roughness: 0.52,
	});

	const clearTube = new THREE.MeshPhysicalMaterial({
		color: 0xdff6fb,
		metalness: 0.02,
		roughness: 0.14,
		transparent: true,
		opacity: 0.44,
		clearcoat: 0.8,
		depthWrite: false,
	});

	const microTube = new THREE.MeshStandardMaterial({
		color: 0x262d30,
		metalness: 0.05,
		roughness: 0.46,
	});

	const nutrientWater = new THREE.MeshPhysicalMaterial({
		color: 0x3ea8b8,
		emissive: 0x0b2a33,
		emissiveIntensity: 0.18,
		metalness: 0.04,
		roughness: 0.1,
		transparent: true,
		opacity: 0.68,
		clearcoat: 1.0,
		clearcoatRoughness: 0.08,
		depthWrite: false,
		side: THREE.DoubleSide,
	});

	const waterFlowPulse = new THREE.MeshStandardMaterial({
		color: 0x7be0ef,
		emissive: 0x2ca9c4,
		emissiveIntensity: 0.55,
		metalness: 0.08,
		roughness: 0.14,
		transparent: true,
		opacity: 0.86,
	});

	const ledHousing = new THREE.MeshStandardMaterial({
		color: 0x31383a,
		metalness: 0.72,
		roughness: 0.34,
	});

	const ledEmitter = new THREE.MeshStandardMaterial({
		color: 0xfff0f5,
		emissive: 0xffb3d9,
		emissiveIntensity: 0.0,
		roughness: 0.2,
		metalness: 0.0,
	});

	const controllerBody = new THREE.MeshStandardMaterial({
		color: 0x262c2e,
		metalness: 0.25,
		roughness: 0.48,
	});

	const controllerScreen = new THREE.MeshBasicMaterial({
		map: textures.controllerTexture,
	});

	const foliageDark = new THREE.MeshStandardMaterial({
		color: 0x324d29,
		metalness: 0.0,
		roughness: 0.82,
	});

	const foliageMid = new THREE.MeshStandardMaterial({
		color: 0x4b7037,
		metalness: 0.0,
		roughness: 0.78,
	});

	const bark = new THREE.MeshStandardMaterial({
		color: 0x5c4635,
		metalness: 0.0,
		roughness: 0.9,
	});

	const rubberFoot = new THREE.MeshStandardMaterial({
		color: 0x161817,
		metalness: 0.02,
		roughness: 0.88,
	});

	const all: THREE.Material[] = [
		aluminumFrame,
		aluminumAccent,
		galvanizedSteel,
		concretePlinth,
		paverPad,
		grassGround,
		cedarWood,
		polycarbonateGlass,
		pvcChannel,
		pvcFittings,
		netPotBlack,
		rockwool,
		rootFiber,
		lettuceLeaf,
		pumpBody,
		pumpImpeller,
		pumpBrass,
		pumpLed,
		valveRed,
		reservoirWall,
		reservoirLid,
		clearTube,
		microTube,
		nutrientWater,
		waterFlowPulse,
		ledHousing,
		ledEmitter,
		controllerBody,
		controllerScreen,
		foliageDark,
		foliageMid,
		bark,
		rubberFoot,
	];

	return {
		aluminumFrame,
		aluminumAccent,
		galvanizedSteel,
		concretePlinth,
		paverPad,
		grassGround,
		cedarWood,
		polycarbonateGlass,
		pvcChannel,
		pvcFittings,
		netPotBlack,
		rockwool,
		rootFiber,
		lettuceLeaf,
		pumpBody,
		pumpImpeller,
		pumpBrass,
		pumpLed,
		valveRed,
		reservoirWall,
		reservoirLid,
		clearTube,
		microTube,
		nutrientWater,
		waterFlowPulse,
		ledHousing,
		ledEmitter,
		controllerBody,
		controllerScreen,
		foliageDark,
		foliageMid,
		bark,
		rubberFoot,
		dispose: () => {
			for (const m of all) m.dispose();
		},
	};
}
