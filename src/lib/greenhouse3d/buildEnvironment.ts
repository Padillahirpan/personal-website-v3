import * as THREE from 'three';
import type { GreenhouseMaterials } from './materials';
import type { ProceduralTextureSet } from './textures';
import type { WeatherType } from '../../types/greenhouse';

export interface EnvironmentRig {
	group: THREE.Group;
	skyMaterial: THREE.ShaderMaterial;
	cloudsGroup: THREE.Group;
	rainMesh: THREE.InstancedMesh;
	mistGroup: THREE.Group;
	swayTrees: THREE.Group[];
	update: (
		dt: number,
		elapsed: number,
		sunDir: THREE.Vector3,
		dayFactor: number,
		sunsetFactor: number,
		weather: WeatherType,
		lightningFlash: number,
		reducedMotion: boolean,
	) => void;
	dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _cZenithDay = new THREE.Color('#3b7dd8');
const _cHorizonDay = new THREE.Color('#c8e4f5');
const _cZenithSunset = new THREE.Color('#2c3a67');
const _cHorizonSunset = new THREE.Color('#f59e62');
const _cZenithNight = new THREE.Color('#070d19');
const _cHorizonNight = new THREE.Color('#132238');
const _cCloudOvercast = new THREE.Color('#5a6773');
const _cCloudStorm = new THREE.Color('#333e48');
const _cCloudDay = new THREE.Color('#f4f7fa');
const _cCloudSunset = new THREE.Color('#f7c39c');
const _cCloudNight = new THREE.Color('#273549');
const _tmpZenith = new THREE.Color();
const _tmpHorizon = new THREE.Color();
const _tmpCloud = new THREE.Color();

function createProceduralSkyMaterial(): THREE.ShaderMaterial {
	return new THREE.ShaderMaterial({
		side: THREE.BackSide,
		depthWrite: false,
		uniforms: {
			uZenithColor: { value: new THREE.Color('#3b7dd8') },
			uHorizonColor: { value: new THREE.Color('#c8e4f5') },
			uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.4).normalize() },
			uSunColor: { value: new THREE.Color('#fff5d6') },
			uDayFactor: { value: 1.0 },
			uCloudiness: { value: 0.0 },
			uLightning: { value: 0.0 },
			uTime: { value: 0.0 },
		},
		vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
		fragmentShader: `
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uDayFactor;
      uniform float uCloudiness;
      uniform float uLightning;
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        float horizonBlend = pow(1.0 - h, 2.35);
        vec3 sky = mix(uZenithColor, uHorizonColor, horizonBlend);

        // Sun disc & atmospheric Mie glow
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float sunGlow = pow(sunDot, 12.0) * 0.38 + pow(sunDot, 220.0) * 1.4;
        float sunMask = smoothstep(-0.08, 0.15, uSunDir.y) * (1.0 - uCloudiness * 0.85);
        sky += uSunColor * sunGlow * sunMask;

        // Moon glow opposite the sun at night
        vec3 moonDir = normalize(vec3(-uSunDir.x, max(-uSunDir.y, 0.18), -uSunDir.z));
        float moonDot = max(dot(dir, moonDir), 0.0);
        float moonMask = (1.0 - uDayFactor) * (1.0 - uCloudiness * 0.8);
        float moonGlow = pow(moonDot, 28.0) * 0.16 + pow(moonDot, 420.0) * 1.1;
        sky += vec3(0.75, 0.86, 1.0) * moonGlow * moonMask;

        // Crisp procedural night stars
        if (uDayFactor < 0.35 && h > 0.06) {
          vec3 starCell = floor(dir * 185.0);
          float rnd = hash(starCell);
          if (rnd > 0.992) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + rnd * 120.0);
            float starAlpha = (1.0 - uDayFactor / 0.35) * (1.0 - uCloudiness * 0.92) * smoothstep(0.06, 0.28, h);
            sky += vec3(0.88, 0.94, 1.0) * twinkle * starAlpha * 0.85;
          }
        }

        // Lightning illumination flash
        sky += vec3(0.75, 0.85, 1.0) * uLightning * 0.45;

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
	});
}

function buildGardenTree(
	materials: GreenhouseMaterials,
	scale: number,
	seed: number,
	geometriesToDispose: THREE.BufferGeometry[],
): THREE.Group {
	const tree = new THREE.Group();
	const trunkH = 1.6 * scale;
	const trunkGeo = new THREE.CylinderGeometry(0.09 * scale, 0.16 * scale, trunkH, 7);
	geometriesToDispose.push(trunkGeo);
	const trunk = new THREE.Mesh(trunkGeo, materials.bark);
	trunk.position.y = trunkH * 0.5;
	trunk.castShadow = true;
	trunk.receiveShadow = true;
	tree.add(trunk);

	const limbGeo = new THREE.CylinderGeometry(0.045 * scale, 0.08 * scale, 0.75 * scale, 6);
	geometriesToDispose.push(limbGeo);
	const limb = new THREE.Mesh(limbGeo, materials.bark);
	limb.position.set(0.18 * scale, trunkH * 0.72, 0.05 * scale);
	limb.rotation.z = -0.52;
	tree.add(limb);

	const canopyOffsets = [
		{ x: 0, y: trunkH + 0.45 * scale, z: 0, r: 0.92 * scale, dark: false },
		{ x: 0.48 * scale, y: trunkH + 0.18 * scale, z: 0.2 * scale, r: 0.64 * scale, dark: true },
		{ x: -0.45 * scale, y: trunkH + 0.25 * scale, z: -0.22 * scale, r: 0.68 * scale, dark: false },
		{ x: 0.08 * scale, y: trunkH + 0.85 * scale, z: -0.1 * scale, r: 0.58 * scale, dark: false },
	];

	canopyOffsets.forEach((c, idx) => {
		const geo = new THREE.IcosahedronGeometry(c.r, 1);
		geometriesToDispose.push(geo);
		const mesh = new THREE.Mesh(geo, c.dark ? materials.foliageDark : materials.foliageMid);
		mesh.position.set(c.x, c.y, c.z);
		mesh.rotation.set(seed + idx, seed * 0.7, idx * 0.4);
		mesh.scale.set(1.05, 0.86, 1.0);
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		tree.add(mesh);
	});

	return tree;
}

function buildGardenShrub(
	materials: GreenhouseMaterials,
	scale: number,
	seed: number,
	geometriesToDispose: THREE.BufferGeometry[],
): THREE.Group {
	const shrub = new THREE.Group();
	const lobes = [
		{ x: 0, y: 0.34 * scale, z: 0, r: 0.46 * scale, dark: false },
		{ x: 0.32 * scale, y: 0.24 * scale, z: 0.14 * scale, r: 0.34 * scale, dark: true },
		{ x: -0.3 * scale, y: 0.26 * scale, z: -0.1 * scale, r: 0.36 * scale, dark: true },
	];
	lobes.forEach((l, i) => {
		const geo = new THREE.DodecahedronGeometry(l.r, 1);
		geometriesToDispose.push(geo);
		const mesh = new THREE.Mesh(geo, l.dark ? materials.foliageDark : materials.foliageMid);
		mesh.position.set(l.x, l.y, l.z);
		mesh.rotation.set(seed + i, i * 0.8, 0);
		mesh.scale.set(1.12, 0.8, 1.08);
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		shrub.add(mesh);
	});
	return shrub;
}

export function buildEnvironment(
	materials: GreenhouseMaterials,
	textures: ProceduralTextureSet,
): EnvironmentRig {
	const group = new THREE.Group();
	const geometriesToDispose: THREE.BufferGeometry[] = [];
	const materialsToDispose: THREE.Material[] = [];

	// 1. Procedural Sky Dome
	const skyGeo = new THREE.SphereGeometry(92, 32, 20);
	const skyMaterial = createProceduralSkyMaterial();
	geometriesToDispose.push(skyGeo);
	materialsToDispose.push(skyMaterial);
	const skyDome = new THREE.Mesh(skyGeo, skyMaterial);
	group.add(skyDome);

	// 2. Expansive Natural Lawn Ground
	const groundGeo = new THREE.CircleGeometry(85, 64);
	groundGeo.rotateX(-Math.PI / 2);
	geometriesToDispose.push(groundGeo);
	const ground = new THREE.Mesh(groundGeo, materials.grassGround);
	ground.position.y = 0;
	ground.receiveShadow = true;
	group.add(ground);

	// 3. Stone Paver Pad & Raised Timber Garden Edging beneath greenhouse
	const padW = 5.4;
	const padD = 4.2;
	const padGeo = new THREE.BoxGeometry(padW, 0.05, padD);
	geometriesToDispose.push(padGeo);
	const pad = new THREE.Mesh(padGeo, materials.paverPad);
	pad.position.set(0, 0.025, 0);
	pad.receiveShadow = true;
	group.add(pad);

	const beamThick = 0.12;
	const beamH = 0.085;
	const frontBackBeamGeo = new THREE.BoxGeometry(padW + beamThick * 2, beamH, beamThick);
	const sideBeamGeo = new THREE.BoxGeometry(beamThick, beamH, padD);
	geometriesToDispose.push(frontBackBeamGeo, sideBeamGeo);

	const backBorder = new THREE.Mesh(frontBackBeamGeo, materials.cedarWood);
	backBorder.position.set(0, beamH * 0.5, -(padD * 0.5 + beamThick * 0.5));
	backBorder.castShadow = true;
	backBorder.receiveShadow = true;
	group.add(backBorder);

	const frontBorderLeft = new THREE.Mesh(
		new THREE.BoxGeometry(2.0, beamH, beamThick),
		materials.cedarWood,
	);
	frontBorderLeft.position.set(-1.82, beamH * 0.5, padD * 0.5 + beamThick * 0.5);
	frontBorderLeft.castShadow = true;
	frontBorderLeft.receiveShadow = true;
	group.add(frontBorderLeft);
	geometriesToDispose.push(frontBorderLeft.geometry);

	const frontBorderRight = new THREE.Mesh(
		new THREE.BoxGeometry(2.0, beamH, beamThick),
		materials.cedarWood,
	);
	frontBorderRight.position.set(1.82, beamH * 0.5, padD * 0.5 + beamThick * 0.5);
	frontBorderRight.castShadow = true;
	frontBorderRight.receiveShadow = true;
	group.add(frontBorderRight);
	geometriesToDispose.push(frontBorderRight.geometry);

	for (const sx of [-1, 1]) {
		const sideBorder = new THREE.Mesh(sideBeamGeo, materials.cedarWood);
		sideBorder.position.set(sx * (padW * 0.5 + beamThick * 0.5), beamH * 0.5, 0);
		sideBorder.castShadow = true;
		sideBorder.receiveShadow = true;
		group.add(sideBorder);
	}

	const stoneGeo = new THREE.CylinderGeometry(0.36, 0.4, 0.045, 7);
	geometriesToDispose.push(stoneGeo);
	const stonePositions = [
		{ x: 0.04, z: 2.55, r: 0.2 },
		{ x: -0.14, z: 3.35, r: 1.1 },
		{ x: 0.12, z: 4.15, r: 0.55 },
		{ x: -0.05, z: 4.95, r: 2.1 },
	];
	for (const sp of stonePositions) {
		const stone = new THREE.Mesh(stoneGeo, materials.concretePlinth);
		stone.position.set(sp.x, 0.022, sp.z);
		stone.rotation.y = sp.r;
		stone.scale.set(1.25, 1, 0.85);
		stone.receiveShadow = true;
		group.add(stone);
	}

	const shadowPlaneGeo = new THREE.PlaneGeometry(5.6, 4.4);
	shadowPlaneGeo.rotateX(-Math.PI / 2);
	const shadowPlaneMat = new THREE.MeshBasicMaterial({
		map: textures.contactShadow,
		transparent: true,
		opacity: 0.48,
		depthWrite: false,
	});
	geometriesToDispose.push(shadowPlaneGeo);
	materialsToDispose.push(shadowPlaneMat);
	const contactShadow = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
	contactShadow.position.set(0, 0.053, 0);
	group.add(contactShadow);

	// 4. Backyard Cedar Slatted Perimeter Fence
	const fenceGroup = new THREE.Group();
	const postGeo = new THREE.BoxGeometry(0.11, 1.55, 0.11);
	const railGeo = new THREE.BoxGeometry(2.4, 0.08, 0.05);
	const slatGeo = new THREE.BoxGeometry(0.16, 1.38, 0.025);
	geometriesToDispose.push(postGeo, railGeo, slatGeo);

	for (let i = -4; i <= 4; i++) {
		const post = new THREE.Mesh(postGeo, materials.cedarWood);
		post.position.set(i * 2.4, 0.775, -6.2);
		post.castShadow = true;
		post.receiveShadow = true;
		fenceGroup.add(post);

		if (i < 4) {
			for (const ry of [0.35, 1.15]) {
				const rail = new THREE.Mesh(railGeo, materials.cedarWood);
				rail.position.set(i * 2.4 + 1.2, ry, -6.16);
				fenceGroup.add(rail);
			}
			for (let s = 0; s < 11; s++) {
				const slat = new THREE.Mesh(slatGeo, materials.cedarWood);
				slat.position.set(i * 2.4 + 0.16 + s * 0.21, 0.74, -6.12);
				slat.castShadow = true;
				slat.receiveShadow = true;
				fenceGroup.add(slat);
			}
		}
	}
	group.add(fenceGroup);

	// 5. Outdoor Peripheral Trees & Garden Shrubs
	const swayTrees: THREE.Group[] = [];
	const treeCoords = [
		{ x: -6.8, z: -5.0, s: 1.35 },
		{ x: -8.6, z: -0.8, s: 1.55 },
		{ x: -5.4, z: -7.8, s: 1.7 },
		{ x: 0.4, z: -8.6, s: 1.5 },
		{ x: 6.4, z: -5.4, s: 1.4 },
		{ x: 8.4, z: -1.6, s: 1.65 },
		{ x: 5.8, z: -8.2, s: 1.8 },
		{ x: -11.5, z: -7.5, s: 2.0 },
		{ x: 11.2, z: -7.2, s: 1.9 },
	];
	treeCoords.forEach((tc, i) => {
		const t = buildGardenTree(materials, tc.s, i * 1.37, geometriesToDispose);
		t.position.set(tc.x, 0, tc.z);
		group.add(t);
		swayTrees.push(t);
	});

	const shrubCoords = [
		{ x: -3.8, z: -3.2, s: 1.05 },
		{ x: -4.4, z: -0.8, s: 0.9 },
		{ x: 4.1, z: -2.9, s: 1.1 },
		{ x: 4.6, z: 0.6, s: 0.85 },
		{ x: -2.9, z: -4.8, s: 1.2 },
		{ x: 2.6, z: -4.9, s: 1.15 },
		{ x: -4.3, z: 2.1, s: 0.78 },
	];
	shrubCoords.forEach((sc, i) => {
		const sh = buildGardenShrub(materials, sc.s, i * 2.1, geometriesToDispose);
		sh.position.set(sc.x, 0, sc.z);
		group.add(sh);
		swayTrees.push(sh);
	});

	const planterGroup = new THREE.Group();
	const planterBoxGeo = new THREE.BoxGeometry(0.95, 0.36, 0.44);
	const soilGeo = new THREE.BoxGeometry(0.86, 0.06, 0.36);
	const herbGeo = new THREE.IcosahedronGeometry(0.11, 1);
	geometriesToDispose.push(planterBoxGeo, soilGeo, herbGeo);

	const planterBox = new THREE.Mesh(planterBoxGeo, materials.cedarWood);
	planterBox.position.y = 0.18;
	planterBox.castShadow = true;
	planterBox.receiveShadow = true;
	planterGroup.add(planterBox);

	const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2d22, roughness: 0.95 });
	materialsToDispose.push(soilMat);
	const soil = new THREE.Mesh(soilGeo, soilMat);
	soil.position.y = 0.34;
	planterGroup.add(soil);

	for (let h = 0; h < 4; h++) {
		const herb = new THREE.Mesh(herbGeo, materials.foliageMid);
		herb.position.set(-0.29 + h * 0.195, 0.43, (h % 2 === 0 ? 1 : -1) * 0.04);
		herb.scale.set(1.1, 0.85, 1.0);
		herb.castShadow = true;
		planterGroup.add(herb);
	}
	planterGroup.position.set(-2.35, 0.05, 1.45);
	planterGroup.rotation.y = 0.08;
	group.add(planterGroup);

	// 6. Dynamic Volumetric-Style 3D Cloud Deck
	const cloudsGroup = new THREE.Group();
	const cloudMat = new THREE.MeshStandardMaterial({
		color: 0xf4f7fa,
		roughness: 0.92,
		metalness: 0.0,
		transparent: true,
		opacity: 0.88,
	});
	materialsToDispose.push(cloudMat);
	const cloudPuffGeo = new THREE.IcosahedronGeometry(1.0, 2);
	geometriesToDispose.push(cloudPuffGeo);

	const cloudClusters: { group: THREE.Group; baseX: number; speed: number; baseY: number; z: number }[] = [];
	for (let c = 0; c < 11; c++) {
		const cluster = new THREE.Group();
		const puffs = 4 + (c % 3);
		for (let p = 0; p < puffs; p++) {
			const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
			const px = (p - (puffs - 1) * 0.5) * 1.45;
			const py = Math.sin(p * 1.5) * 0.35;
			const pz = Math.cos(p * 1.9 + c) * 0.6;
			const r = 1.15 + ((p + c) % 3) * 0.35;
			puff.position.set(px, py, pz);
			puff.scale.set(r * 1.35, r * 0.62, r * 0.95);
			cluster.add(puff);
		}
		const baseX = -26 + c * 5.2;
		const baseY = 12.5 + (c % 4) * 1.5;
		const z = -18 + (c % 5) * 6.5;
		cluster.position.set(baseX, baseY, z);
		cloudsGroup.add(cluster);
		cloudClusters.push({ group: cluster, baseX, speed: 0.32 + (c % 4) * 0.12, baseY, z });
	}
	group.add(cloudsGroup);

	// 7. Rain Streak InstancedMesh (falls outside greenhouse envelope)
	const RAIN_COUNT = 620;
	const rainGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.42, 4);
	const rainMat = new THREE.MeshBasicMaterial({
		color: 0xcbe4f5,
		transparent: true,
		opacity: 0.52,
		depthWrite: false,
	});
	geometriesToDispose.push(rainGeo);
	materialsToDispose.push(rainMat);

	const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_COUNT);
	rainMesh.frustumCulled = false;
	rainMesh.visible = false;

	const rainDrops: { x: number; y: number; z: number; speed: number }[] = [];
	for (let i = 0; i < RAIN_COUNT; i++) {
		const rx = (Math.random() - 0.5) * 20;
		const rz = (Math.random() - 0.5) * 18;
		const insideFootprint = Math.abs(rx) < 2.02 && Math.abs(rz) < 1.52;
		const ry = insideFootprint ? 2.7 + Math.random() * 8.5 : Math.random() * 11;
		rainDrops.push({
			x: rx,
			y: ry,
			z: rz,
			speed: 9.5 + Math.random() * 4.5,
		});
	}
	group.add(rainMesh);

	// 8. Morning Mist Layers
	const mistGroup = new THREE.Group();
	const mistGeo = new THREE.PlaneGeometry(14, 2.8);
	const mistCanvas = document.createElement('canvas');
	mistCanvas.width = 256;
	mistCanvas.height = 128;
	const mCtx = mistCanvas.getContext('2d')!;
	const mGrad = mCtx.createRadialGradient(128, 64, 12, 128, 64, 124);
	mGrad.addColorStop(0, 'rgba(225, 240, 244, 0.55)');
	mGrad.addColorStop(0.55, 'rgba(225, 240, 244, 0.22)');
	mGrad.addColorStop(1, 'rgba(225, 240, 244, 0.0)');
	mCtx.fillStyle = mGrad;
	mCtx.fillRect(0, 0, 256, 128);
	const mistTex = new THREE.CanvasTexture(mistCanvas);
	mistTex.colorSpace = THREE.SRGBColorSpace;
	const mistMat = new THREE.MeshBasicMaterial({
		map: mistTex,
		transparent: true,
		opacity: 0.0,
		depthWrite: false,
		side: THREE.DoubleSide,
	});
	geometriesToDispose.push(mistGeo);
	materialsToDispose.push(mistMat);

	const mistBands: { mesh: THREE.Mesh; baseX: number; phase: number }[] = [];
	const mistPositions = [
		{ x: -3, y: 1.1, z: -4.2, rotY: 0.1 },
		{ x: 4, y: 1.25, z: -3.8, rotY: -0.15 },
		{ x: -5.5, y: 1.0, z: 0.8, rotY: 0.6 },
		{ x: 5.8, y: 1.05, z: 1.2, rotY: -0.55 },
		{ x: 0, y: 0.95, z: -6.8, rotY: 0.0 },
	];
	mistPositions.forEach((mp, idx) => {
		const m = new THREE.Mesh(mistGeo, mistMat);
		m.position.set(mp.x, mp.y, mp.z);
		m.rotation.y = mp.rotY;
		mistGroup.add(m);
		mistBands.push({ mesh: m, baseX: mp.x, phase: idx * 1.4 });
	});
	group.add(mistGroup);

	let currentCloudiness = 0.0;
	let currentMistOpacity = 0.0;

	const update = (
		dt: number,
		elapsed: number,
		sunDir: THREE.Vector3,
		dayFactor: number,
		sunsetFactor: number,
		weather: WeatherType,
		lightningFlash: number,
		reducedMotion: boolean,
	) => {
		const targetCloudiness =
			weather === 'storm'
				? 1.0
				: weather === 'rain'
					? 0.88
					: weather === 'cloudy'
						? 0.62
						: weather === 'mist'
							? 0.48
							: 0.12;
		const damp = 1 - Math.exp(-3.0 * dt);
		currentCloudiness = THREE.MathUtils.lerp(currentCloudiness, targetCloudiness, damp);

		_tmpZenith.copy(_cZenithNight).lerp(_cZenithDay, dayFactor);
		_tmpZenith.lerp(_cZenithSunset, sunsetFactor * 0.72);
		_tmpHorizon.copy(_cHorizonNight).lerp(_cHorizonDay, dayFactor);
		_tmpHorizon.lerp(_cHorizonSunset, sunsetFactor * 0.85);

		if (currentCloudiness > 0.25) {
			const overcastMix = THREE.MathUtils.clamp((currentCloudiness - 0.25) / 0.75, 0, 1);
			const darkSky = weather === 'storm' ? _cCloudStorm : _cCloudOvercast;
			const litOvercast = _tmpCloud.copy(darkSky).multiplyScalar(0.32 + dayFactor * 0.95);
			_tmpZenith.lerp(litOvercast, overcastMix * 0.78);
			_tmpHorizon.lerp(litOvercast, overcastMix * 0.65);
		}

		skyMaterial.uniforms.uZenithColor.value.copy(_tmpZenith);
		skyMaterial.uniforms.uHorizonColor.value.copy(_tmpHorizon);
		skyMaterial.uniforms.uSunDir.value.copy(sunDir);
		skyMaterial.uniforms.uDayFactor.value = dayFactor;
		skyMaterial.uniforms.uCloudiness.value = currentCloudiness;
		skyMaterial.uniforms.uLightning.value = reducedMotion ? 0 : lightningFlash;
		skyMaterial.uniforms.uTime.value = reducedMotion ? 0 : elapsed;

		const targetCloudScale =
			weather === 'storm'
				? 1.55
				: weather === 'rain'
					? 1.38
					: weather === 'cloudy'
						? 1.15
						: weather === 'mist'
							? 0.95
							: 0.58;
		const windSpeedMult = weather === 'storm' ? 2.6 : weather === 'rain' ? 1.65 : 1.0;

		_tmpCloud.copy(_cCloudNight).lerp(_cCloudDay, dayFactor);
		_tmpCloud.lerp(_cCloudSunset, sunsetFactor * 0.65);
		if (weather === 'storm') _tmpCloud.lerp(_cCloudStorm, 0.75);
		else if (weather === 'rain') _tmpCloud.lerp(_cCloudOvercast, 0.58);
		else if (weather === 'cloudy') _tmpCloud.lerp(_cCloudOvercast, 0.25);

		cloudMat.color.copy(_tmpCloud);
		cloudMat.opacity = THREE.MathUtils.lerp(
			cloudMat.opacity,
			weather === 'clear' ? 0.52 : 0.92,
			damp,
		);

		for (const c of cloudClusters) {
			if (!reducedMotion) {
				c.group.position.x += c.speed * windSpeedMult * dt;
				if (c.group.position.x > 30) c.group.position.x = -30;
			}
			const s = THREE.MathUtils.lerp(c.group.scale.x, targetCloudScale, damp);
			c.group.scale.set(s, s * 0.92, s);
		}

		const isRaining = weather === 'rain' || weather === 'storm';
		rainMesh.visible = isRaining;
		if (isRaining) {
			const slantX = weather === 'storm' ? -2.2 : -0.75;
			const speedMult = reducedMotion ? 0.25 : weather === 'storm' ? 1.45 : 1.0;
			const tiltZ = weather === 'storm' ? 0.2 : 0.07;
			rainMat.opacity = weather === 'storm' ? 0.62 : 0.46;

			for (let i = 0; i < RAIN_COUNT; i++) {
				const drop = rainDrops[i];
				drop.y -= drop.speed * speedMult * dt;
				drop.x += slantX * (reducedMotion ? 0.25 : 1) * dt;

				const insideFootprint = Math.abs(drop.x) < 2.02 && Math.abs(drop.z) < 1.52;
				const minY = insideFootprint ? 2.65 : 0.05;

				if (drop.y < minY) {
					drop.y = 9.5 + Math.random() * 2.5;
					drop.x = (Math.random() - 0.5) * 20;
					drop.z = (Math.random() - 0.5) * 18;
				}

				_dummy.position.set(drop.x, drop.y, drop.z);
				_dummy.rotation.set(0, 0, tiltZ);
				_dummy.scale.set(1, weather === 'storm' ? 1.35 : 1.0, 1);
				_dummy.updateMatrix();
				rainMesh.setMatrixAt(i, _dummy.matrix);
			}
			rainMesh.instanceMatrix.needsUpdate = true;
		}

		const targetMist = weather === 'mist' ? 0.65 : weather === 'rain' ? 0.14 : 0.0;
		currentMistOpacity = THREE.MathUtils.lerp(currentMistOpacity, targetMist, damp);
		mistMat.opacity = currentMistOpacity;
		mistGroup.visible = currentMistOpacity > 0.01;
		if (mistGroup.visible && !reducedMotion) {
			for (const band of mistBands) {
				band.mesh.position.x = band.baseX + Math.sin(elapsed * 0.22 + band.phase) * 1.4;
			}
		}

		const windAmp = reducedMotion
			? 0
			: weather === 'storm'
				? 0.052
				: weather === 'rain'
					? 0.028
					: 0.01;
		const windFreq = weather === 'storm' ? 3.2 : 1.4;
		for (let i = 0; i < swayTrees.length; i++) {
			const t = swayTrees[i];
			t.rotation.z = windAmp === 0 ? 0 : Math.sin(elapsed * windFreq + i * 1.1) * windAmp;
			t.rotation.x =
				windAmp === 0 ? 0 : Math.cos(elapsed * windFreq * 0.7 + i * 0.7) * windAmp * 0.5;
		}
	};

	return {
		group,
		skyMaterial,
		cloudsGroup,
		rainMesh,
		mistGroup,
		swayTrees,
		update,
		dispose: () => {
			mistTex.dispose();
			for (const g of geometriesToDispose) g.dispose();
			for (const m of materialsToDispose) m.dispose();
		},
	};
}
