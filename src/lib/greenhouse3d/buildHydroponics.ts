import * as THREE from 'three';
import type { GreenhouseMaterials } from './materials';
import type { ProceduralTextureSet } from './textures';

export interface HydroponicSystem {
	group: THREE.Group;
	interactables: THREE.Object3D[];
	update: (
		dt: number,
		elapsed: number,
		pumpRunning: boolean,
		pumpSpeed01: number,
		channelCutaway: boolean,
		windStrength: number,
		growthDay: number,
		plantVigor: number,
		reducedMotion: boolean,
	) => void;
	dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _tmpVec = new THREE.Vector3();
const _tmpColor = new THREE.Color();

function createLettuceLeafGeometry(): THREE.BufferGeometry {
	const segW = 6;
	const segH = 8;
	const geo = new THREE.PlaneGeometry(0.115, 0.155, segW, segH);
	const pos = geo.attributes.position;

	for (let i = 0; i < pos.count; i++) {
		let x = pos.getX(i);
		const y = THREE.MathUtils.clamp(pos.getY(i) + 0.0775, 0, 0.155);
		const u = THREE.MathUtils.clamp(x / 0.0575, -1, 1);
		const v = THREE.MathUtils.clamp(y / 0.155, 0, 1);

		const widthProfile = 0.24 + Math.sin(Math.pow(v, 0.72) * Math.PI * 0.92) * 0.98;
		x *= widthProfile;

		const cupZ = Math.abs(u) * Math.abs(u) * 0.022 * (1 - v * 0.3);
		const archZ = Math.pow(v, 1.55) * 0.068;

		const edgeFactor = Math.pow(Math.abs(u), 1.6) * Math.pow(v, 0.9);
		const ruffle =
			Math.sin(v * 18.0 + u * 5.0) * 0.011 * edgeFactor +
			Math.cos(u * 9.0 + v * 10.0) * 0.006 * edgeFactor;

		const z = archZ - cupZ + ruffle;
		const finalY = y - Math.pow(v, 2.4) * 0.018;

		pos.setXYZ(i, x, finalY, z);
	}

	pos.needsUpdate = true;
	geo.computeVertexNormals();
	geo.computeBoundingBox();
	geo.computeBoundingSphere();
	return geo;
}

export function buildHydroponics(
	materials: GreenhouseMaterials,
	textures: ProceduralTextureSet,
): HydroponicSystem {
	const group = new THREE.Group();
	const interactables: THREE.Object3D[] = [];
	const geometries: THREE.BufferGeometry[] = [];
	const extraMaterials: THREE.Material[] = [];

	const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
		geometries.push(g);
		return g;
	};

	const floorY = 0.05;
	const xHigh = -1.42;
	const xLow = 1.32;
	const benchLen = xLow - xHigh;
	const benchCenterX = (xHigh + xLow) * 0.5;
	const yHigh = 0.96;
	const yLow = 0.82;
	const slopeAngle = Math.atan2(yLow - yHigh, benchLen);
	const gullyLen = benchLen + 0.08;

	const channelZs = [-0.72, -0.43, -0.14, 0.15, 0.44, 0.73];
	const benchHalfZ = 0.86;

	// 1. Sloped Galvanized Steel A-Frame NFT Support Bench
	const benchGroup = new THREE.Group();
	const legPositionsX = [xHigh + 0.14, benchCenterX, xLow - 0.14];
	const footGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.036, 0.025, 10));

	const getDeckYAtX = (x: number) => {
		const t = (x - xHigh) / benchLen;
		return THREE.MathUtils.lerp(yHigh, yLow, t);
	};

	for (const lx of legPositionsX) {
		const topY = getDeckYAtX(lx) - 0.03;
		const legH = topY - floorY;
		const legGeo = trackGeo(new THREE.BoxGeometry(0.036, legH, 0.036));

		for (const sz of [-1, 1]) {
			const lz = sz * benchHalfZ;
			const leg = new THREE.Mesh(legGeo, materials.galvanizedSteel);
			leg.position.set(lx, floorY + legH * 0.5, lz);
			leg.castShadow = true;
			leg.receiveShadow = true;
			benchGroup.add(leg);

			const foot = new THREE.Mesh(footGeo, materials.rubberFoot);
			foot.position.set(lx, floorY + 0.0125, lz);
			benchGroup.add(foot);
		}

		const topCross = new THREE.Mesh(
			trackGeo(new THREE.BoxGeometry(0.04, 0.04, benchHalfZ * 2 + 0.08)),
			materials.galvanizedSteel,
		);
		topCross.position.set(lx, topY, 0);
		topCross.castShadow = true;
		benchGroup.add(topCross);

		if (lx < 0.4) {
			const lowCross = new THREE.Mesh(
				trackGeo(new THREE.BoxGeometry(0.028, 0.028, benchHalfZ * 2)),
				materials.galvanizedSteel,
			);
			lowCross.position.set(lx, floorY + 0.22, 0);
			benchGroup.add(lowCross);
		}
	}

	const stringerLen = Math.hypot(benchLen - 0.24, yHigh - yLow);
	const stringerGeo = trackGeo(new THREE.BoxGeometry(stringerLen, 0.036, 0.036));
	for (const sz of [-1, 1]) {
		const stringer = new THREE.Mesh(stringerGeo, materials.galvanizedSteel);
		stringer.position.set(benchCenterX, (yHigh + yLow) * 0.5 - 0.03, sz * benchHalfZ);
		stringer.rotation.z = slopeAngle;
		stringer.castShadow = true;
		benchGroup.add(stringer);
	}
	group.add(benchGroup);

	// 2. Six Composite Flat-Bottomed uPVC NFT Gullies + Nutrient Water Film
	const gullyW = 0.135;
	const gullyH = 0.072;
	const wallT = 0.01;
	const cutawayLids: { mesh: THREE.Object3D; baseY: number; baseZ: number }[] = [];
	const channelFilmMeshes: THREE.Mesh[] = [];

	const troughFloorGeo = trackGeo(new THREE.BoxGeometry(gullyLen, wallT, gullyW));
	const troughSideGeo = trackGeo(new THREE.BoxGeometry(gullyLen, gullyH, wallT));
	const endCapGeo = trackGeo(new THREE.BoxGeometry(0.024, gullyH + 0.012, gullyW + 0.014));
	const filmGeo = trackGeo(new THREE.PlaneGeometry(gullyLen - 0.04, gullyW - 0.024));
	filmGeo.rotateX(-Math.PI / 2);

	const lidGeo = trackGeo(new THREE.BoxGeometry(gullyLen, 0.012, gullyW + 0.008));

	const PLANTS_PER_CHANNEL = 6;
	const plantXs: number[] = [];
	for (let p = 0; p < PLANTS_PER_CHANNEL; p++) {
		const frac = (p + 0.5) / PLANTS_PER_CHANNEL;
		plantXs.push(THREE.MathUtils.lerp(-gullyLen * 0.44, gullyLen * 0.44, frac));
	}

	const plantWorldSockets: {
		x: number;
		y: number;
		z: number;
		channelIdx: number;
		plantIdx: number;
	}[] = [];

	const rootMeshes: { mesh: THREE.Mesh; baseX: number; baseY: number; seed: number }[] = [];

	const netPotGeo = trackGeo(
		new THREE.LatheGeometry(
			[
				new THREE.Vector2(0.022, -0.048),
				new THREE.Vector2(0.031, 0.0),
				new THREE.Vector2(0.039, 0.004),
				new THREE.Vector2(0.039, 0.01),
				new THREE.Vector2(0.032, 0.01),
				new THREE.Vector2(0.025, -0.044),
			],
			14,
		),
	);
	const rockwoolGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.024, 0.032, 10));
	const rootTuftGeo = trackGeo(new THREE.ConeGeometry(0.024, 0.068, 7, 1, true));
	rootTuftGeo.rotateX(Math.PI);

	channelZs.forEach((cz, chIdx) => {
		const chGroup = new THREE.Group();
		chGroup.position.set(benchCenterX, (yHigh + yLow) * 0.5 + 0.028, cz);
		chGroup.rotation.z = slopeAngle;

		const floor = new THREE.Mesh(troughFloorGeo, materials.pvcChannel);
		floor.position.y = -gullyH * 0.5 + wallT * 0.5;
		floor.castShadow = true;
		floor.receiveShadow = true;
		chGroup.add(floor);

		for (const sz of [-1, 1]) {
			const side = new THREE.Mesh(troughSideGeo, materials.pvcChannel);
			side.position.set(0, 0, sz * (gullyW * 0.5 - wallT * 0.5));
			side.castShadow = true;
			side.receiveShadow = true;
			chGroup.add(side);
		}

		for (const sx of [-1, 1]) {
			const cap = new THREE.Mesh(endCapGeo, materials.pvcFittings);
			cap.position.set(sx * (gullyLen * 0.5 + 0.005), 0.002, 0);
			cap.castShadow = true;
			chGroup.add(cap);
		}

		const film = new THREE.Mesh(filmGeo, materials.nutrientWater);
		film.position.y = -gullyH * 0.5 + wallT + 0.009;
		chGroup.add(film);
		channelFilmMeshes.push(film);

		const lidMesh = new THREE.Mesh(lidGeo, materials.pvcChannel);
		lidMesh.position.set(0, gullyH * 0.5, 0);
		lidMesh.castShadow = true;
		lidMesh.receiveShadow = true;
		chGroup.add(lidMesh);

		if (chIdx >= 4) {
			cutawayLids.push({ mesh: lidMesh, baseY: gullyH * 0.5, baseZ: 0 });
		}

		plantXs.forEach((px, pIdx) => {
			const netPot = new THREE.Mesh(netPotGeo, materials.netPotBlack);
			netPot.position.set(px, gullyH * 0.5 + 0.004, 0);
			chGroup.add(netPot);

			const rw = new THREE.Mesh(rockwoolGeo, materials.rockwool);
			rw.position.set(px, gullyH * 0.5 - 0.008, 0);
			chGroup.add(rw);

			const rootBaseX = px + 0.012;
			const rootBaseY = -gullyH * 0.5 + wallT + 0.025;
			const rootA = new THREE.Mesh(rootTuftGeo, materials.rootFiber);
			rootA.position.set(rootBaseX, rootBaseY, 0);
			rootA.rotation.z = -0.35;
			chGroup.add(rootA);
			rootMeshes.push({
				mesh: rootA,
				baseX: px,
				baseY: gullyH * 0.5 - 0.02,
				seed: chIdx * 6 + pIdx,
			});

			const cosA = Math.cos(slopeAngle);
			const sinA = Math.sin(slopeAngle);
			const localY = gullyH * 0.5 + 0.012;
			const wx = benchCenterX + px * cosA - localY * sinA;
			const wy = (yHigh + yLow) * 0.5 + 0.028 + px * sinA + localY * cosA;
			plantWorldSockets.push({ x: wx, y: wy, z: cz, channelIdx: chIdx, plantIdx: pIdx });
		});

		group.add(chGroup);
	});

	const channelsProxyMat = new THREE.MeshBasicMaterial({ visible: false });
	extraMaterials.push(channelsProxyMat);
	const channelsProxy = new THREE.Mesh(
		trackGeo(new THREE.BoxGeometry(gullyLen, 0.36, benchHalfZ * 2)),
		channelsProxyMat,
	);
	channelsProxy.position.set(benchCenterX, (yHigh + yLow) * 0.5 + 0.12, 0);
	channelsProxy.userData.inspectId = 'channels';
	channelsProxy.layers.enable(1);
	group.add(channelsProxy);
	interactables.push(channelsProxy);

	// 3. 36 Multi-Layered Fibonacci Lettuce Rosettes (InstancedMesh)
	const LEAVES_PER_HEAD = 15;
	const TOTAL_LEAVES = plantWorldSockets.length * LEAVES_PER_HEAD;
	const leafGeo = trackGeo(createLettuceLeafGeometry());
	const lettuceInstanced = new THREE.InstancedMesh(leafGeo, materials.lettuceLeaf, TOTAL_LEAVES);
	lettuceInstanced.castShadow = true;
	lettuceInstanced.receiveShadow = true;

	interface LeafInstanceMeta {
		wx: number;
		wy: number;
		wz: number;
		azimuth: number;
		tilt: number;
		scale: number;
		phase: number;
		whorl: number;
		emergenceDay: number;
		growSpan: number;
		baseHue: number;
		baseSat: number;
		baseLight: number;
		plantOffset: number;
	}
	const leafMetas: LeafInstanceMeta[] = [];

	let leafIdx = 0;
	const goldenAngle = 2.399963229728653;

	plantWorldSockets.forEach((sock, sIdx) => {
		const headScale = 0.88 + ((sIdx * 17) % 10) * 0.028;
		const baseRot = (sIdx * 1.618) % (Math.PI * 2);
		const plantDayOffset = (((sIdx * 13) % 7) - 3) * 0.38;

		for (let l = 0; l < LEAVES_PER_HEAD; l++) {
			const t = l / (LEAVES_PER_HEAD - 1);
			const whorl = t < 0.28 ? 0 : t < 0.65 ? 1 : 2;
			const azimuth = baseRot + l * goldenAngle;
			const tilt = 0.24 + t * 0.92;
			const leafScale = headScale * (0.56 + t * 0.62);

			const hue = 0.245 + (1 - t) * 0.028 + (((sIdx + l) % 5) - 2) * 0.005;
			const sat = 0.64 + (1 - t) * 0.14;
			const light = 0.62 + (1 - t) * 0.18;
			_tmpColor.setHSL(hue, sat, light);
			lettuceInstanced.setColorAt(leafIdx, _tmpColor);

			const emergenceDay = Math.max(0, t * 15.5 + plantDayOffset);
			const growSpan = 11.5 + t * 8.5;

			leafMetas.push({
				wx: sock.x,
				wy: sock.y,
				wz: sock.z,
				azimuth,
				tilt,
				scale: leafScale,
				phase: sIdx * 0.7 + l * 0.35,
				whorl,
				emergenceDay,
				growSpan,
				baseHue: hue,
				baseSat: sat,
				baseLight: light,
				plantOffset: plantDayOffset,
			});

			_dummy.position.set(sock.x, sock.y, sock.z);
			_dummy.rotation.set(0, azimuth, 0);
			_dummy.rotateX(tilt);
			_dummy.scale.setScalar(leafScale);
			_dummy.updateMatrix();
			lettuceInstanced.setMatrixAt(leafIdx, _dummy.matrix);
			leafIdx++;
		}
	});
	lettuceInstanced.instanceMatrix.needsUpdate = true;
	if (lettuceInstanced.instanceColor) lettuceInstanced.instanceColor.needsUpdate = true;
	lettuceInstanced.computeBoundingSphere();
	group.add(lettuceInstanced);

	// 4. Translucent Nutrient Reservoir Tank + Multi-Part Submersible Pump
	const tankW = 0.72;
	const tankH = 0.56;
	const tankD = 0.56;
	const tankPos = new THREE.Vector3(0.96, floorY, 0.08);
	const tankGroup = new THREE.Group();
	tankGroup.position.copy(tankPos);

	const tankBase = new THREE.Mesh(
		trackGeo(new THREE.BoxGeometry(tankW + 0.03, 0.03, tankD + 0.03)),
		materials.reservoirLid,
	);
	tankBase.position.y = 0.015;
	tankBase.receiveShadow = true;
	tankGroup.add(tankBase);

	const wallTnk = 0.016;
	const frontWall = new THREE.Mesh(
		trackGeo(new THREE.BoxGeometry(tankW, tankH, wallTnk)),
		materials.reservoirWall,
	);
	frontWall.position.set(0, tankH * 0.5 + 0.02, tankD * 0.5);
	frontWall.renderOrder = 8;
	tankGroup.add(frontWall);

	const backWall = new THREE.Mesh(
		trackGeo(new THREE.BoxGeometry(tankW, tankH, wallTnk)),
		materials.reservoirWall,
	);
	backWall.position.set(0, tankH * 0.5 + 0.02, -tankD * 0.5);
	backWall.renderOrder = 8;
	tankGroup.add(backWall);

	for (const sx of [-1, 1]) {
		const sideW = new THREE.Mesh(
			trackGeo(new THREE.BoxGeometry(wallTnk, tankH, tankD)),
			materials.reservoirWall,
		);
		sideW.position.set(sx * tankW * 0.5, tankH * 0.5 + 0.02, 0);
		sideW.renderOrder = 8;
		tankGroup.add(sideW);

		for (const sz of [-1, 1]) {
			const rib = new THREE.Mesh(
				trackGeo(new THREE.BoxGeometry(0.032, tankH + 0.02, 0.032)),
				materials.reservoirLid,
			);
			rib.position.set(sx * tankW * 0.5, tankH * 0.5 + 0.02, sz * tankD * 0.5);
			tankGroup.add(rib);
		}
	}

	const lidHalf = new THREE.Mesh(
		trackGeo(new THREE.BoxGeometry(tankW * 0.48, 0.026, tankD + 0.04)),
		materials.reservoirLid,
	);
	lidHalf.position.set(-tankW * 0.26, tankH + 0.03, 0);
	lidHalf.castShadow = true;
	tankGroup.add(lidHalf);

	const rimRight = new THREE.Mesh(
		trackGeo(new THREE.BoxGeometry(0.03, 0.026, tankD + 0.04)),
		materials.reservoirLid,
	);
	rimRight.position.set(tankW * 0.5, tankH + 0.03, 0);
	tankGroup.add(rimRight);

	const decalMat = new THREE.MeshBasicMaterial({
		map: textures.tankScaleDecal,
		transparent: true,
		depthWrite: false,
		polygonOffset: true,
		polygonOffsetFactor: -1,
		polygonOffsetUnits: -1,
	});
	extraMaterials.push(decalMat);
	const scaleDecal = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.22, 0.44)), decalMat);
	scaleDecal.position.set(-0.18, tankH * 0.5 + 0.03, tankD * 0.5 + 0.012);
	scaleDecal.renderOrder = 9;
	tankGroup.add(scaleDecal);

	const waterH = 0.39;
	const waterBody = new THREE.Mesh(
		trackGeo(new THREE.BoxGeometry(tankW - 0.04, waterH, tankD - 0.04)),
		materials.nutrientWater,
	);
	waterBody.position.set(0, 0.03 + waterH * 0.5, 0);
	waterBody.renderOrder = 6;
	tankGroup.add(waterBody);

	const rippleRingGeo = trackGeo(new THREE.RingGeometry(0.02, 0.038, 24));
	rippleRingGeo.rotateX(-Math.PI / 2);
	const rippleRings: THREE.Mesh[] = [];
	for (let r = 0; r < 3; r++) {
		const rMat = new THREE.MeshBasicMaterial({
			color: 0xaef1ff,
			transparent: true,
			opacity: 0.55,
			depthWrite: false,
			side: THREE.DoubleSide,
		});
		extraMaterials.push(rMat);
		const ring = new THREE.Mesh(rippleRingGeo, rMat);
		ring.position.set(0.2, 0.03 + waterH + 0.005, 0.02);
		ring.renderOrder = 7;
		tankGroup.add(ring);
		rippleRings.push(ring);
	}

	const pumpGroup = new THREE.Group();
	pumpGroup.position.set(-0.14, 0.04, 0.04);

	const pumpFootPlate = new THREE.Mesh(
		trackGeo(new THREE.BoxGeometry(0.18, 0.018, 0.14)),
		materials.rubberFoot,
	);
	pumpFootPlate.position.y = 0.02;
	pumpGroup.add(pumpFootPlate);

	const cupGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.024, 0.016, 10));
	for (const sx of [-0.065, 0.065]) {
		for (const sz of [-0.048, 0.048]) {
			const cup = new THREE.Mesh(cupGeo, materials.rubberFoot);
			cup.position.set(sx, 0.008, sz);
			pumpGroup.add(cup);
		}
	}

	const motorBody = new THREE.Mesh(
		trackGeo(new THREE.BoxGeometry(0.16, 0.135, 0.125)),
		materials.pumpBody,
	);
	motorBody.position.y = 0.095;
	motorBody.castShadow = true;
	pumpGroup.add(motorBody);

	for (let f = -2; f <= 2; f++) {
		const fin = new THREE.Mesh(
			trackGeo(new THREE.BoxGeometry(0.165, 0.01, 0.008)),
			materials.aluminumFrame,
		);
		fin.position.set(0, 0.095 + f * 0.022, 0.064);
		pumpGroup.add(fin);
	}

	const intakeCollar = new THREE.Mesh(
		trackGeo(new THREE.CylinderGeometry(0.052, 0.056, 0.055, 16)),
		materials.pumpBody,
	);
	intakeCollar.rotation.z = Math.PI / 2;
	intakeCollar.position.set(0.095, 0.09, 0);
	pumpGroup.add(intakeCollar);

	const pumpImpeller = new THREE.Group();
	pumpImpeller.position.set(0.124, 0.09, 0);
	const impHub = new THREE.Mesh(
		trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.014, 10)),
		materials.pumpBrass,
	);
	impHub.rotation.z = Math.PI / 2;
	pumpImpeller.add(impHub);

	const impVaneGeo = trackGeo(new THREE.BoxGeometry(0.012, 0.044, 0.01));
	for (let v = 0; v < 6; v++) {
		const vane = new THREE.Mesh(impVaneGeo, materials.pumpImpeller);
		const a = (v / 6) * Math.PI * 2;
		vane.position.set(0, Math.cos(a) * 0.024, Math.sin(a) * 0.024);
		vane.rotation.x = a;
		pumpImpeller.add(vane);
	}
	pumpGroup.add(pumpImpeller);

	const dischargeBase = new THREE.Mesh(
		trackGeo(new THREE.CylinderGeometry(0.026, 0.032, 0.035, 12)),
		materials.pumpBody,
	);
	dischargeBase.position.set(-0.02, 0.178, 0);
	pumpGroup.add(dischargeBase);

	const dischargeBarb = new THREE.Mesh(
		trackGeo(new THREE.CylinderGeometry(0.017, 0.021, 0.055, 12)),
		materials.pumpBrass,
	);
	dischargeBarb.position.set(-0.02, 0.218, 0);
	pumpGroup.add(dischargeBarb);

	const pumpLedMesh = new THREE.Mesh(
		trackGeo(new THREE.SphereGeometry(0.011, 10, 10)),
		materials.pumpLed,
	);
	pumpLedMesh.position.set(0.058, 0.168, 0.042);
	pumpGroup.add(pumpLedMesh);

	const cordCurve = new THREE.CatmullRomCurve3([
		new THREE.Vector3(-0.07, 0.14, -0.04),
		new THREE.Vector3(-0.18, 0.34, -0.14),
		new THREE.Vector3(-0.16, 0.56, -0.22),
		new THREE.Vector3(0.08, 0.62, -0.36),
	]);
	const powerCord = new THREE.Mesh(
		trackGeo(new THREE.TubeGeometry(cordCurve, 18, 0.007, 6, false)),
		materials.microTube,
	);
	pumpGroup.add(powerCord);

	tankGroup.add(pumpGroup);

	const airStone = new THREE.Mesh(
		trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.065, 10)),
		materials.concretePlinth,
	);
	airStone.rotation.z = Math.PI / 2;
	airStone.position.set(0.16, 0.06, -0.1);
	tankGroup.add(airStone);

	const BUBBLE_COUNT = 28;
	const bubbleGeo = trackGeo(new THREE.SphereGeometry(0.008, 7, 7));
	const bubbleMat = new THREE.MeshBasicMaterial({
		color: 0xdff8ff,
		transparent: true,
		opacity: 0.72,
	});
	extraMaterials.push(bubbleMat);
	const bubbleInstanced = new THREE.InstancedMesh(bubbleGeo, bubbleMat, BUBBLE_COUNT);
	bubbleInstanced.renderOrder = 7;
	const bubbleSeeds = Array.from({ length: BUBBLE_COUNT }, (_, i) => ({
		x: 0.12 + (i % 7) * 0.016,
		z: -0.12 + ((i * 5) % 6) * 0.012,
		offset: Math.random(),
		speed: 0.42 + Math.random() * 0.35,
		scale: 0.55 + Math.random() * 0.85,
	}));
	tankGroup.add(bubbleInstanced);

	group.add(tankGroup);

	const pumpProxyMat = new THREE.MeshBasicMaterial({ visible: false });
	extraMaterials.push(pumpProxyMat);
	const pumpProxy = new THREE.Mesh(
		trackGeo(new THREE.BoxGeometry(tankW + 0.12, tankH + 0.15, tankD + 0.12)),
		pumpProxyMat,
	);
	pumpProxy.position.set(tankPos.x, tankPos.y + tankH * 0.5, tankPos.z);
	pumpProxy.userData.inspectId = 'pump';
	pumpProxy.layers.enable(1);
	group.add(pumpProxy);
	interactables.push(pumpProxy);

	// 5. Closed-Loop Plumbing
	const pumpOutletWorld = new THREE.Vector3(tankPos.x - 0.16, tankPos.y + 0.27, tankPos.z + 0.04);

	const supplyCurve = new THREE.CatmullRomCurve3([
		pumpOutletWorld.clone(),
		new THREE.Vector3(tankPos.x - 0.16, tankPos.y + 0.64, tankPos.z + 0.04),
		new THREE.Vector3(tankPos.x - 0.22, 0.74, -0.78),
		new THREE.Vector3(-0.35, 0.76, -0.82),
		new THREE.Vector3(xHigh - 0.14, 0.82, -0.82),
		new THREE.Vector3(xHigh - 0.14, yHigh + 0.05, -0.74),
	]);

	const supplyRiserTube = new THREE.Mesh(
		trackGeo(new THREE.TubeGeometry(supplyCurve, 44, 0.017, 10, false)),
		materials.clearTube,
	);
	supplyRiserTube.renderOrder = 9;
	group.add(supplyRiserTube);

	const valvePos = new THREE.Vector3(tankPos.x - 0.16, tankPos.y + 0.56, tankPos.z + 0.04);
	const valveGroup = new THREE.Group();
	valveGroup.position.copy(valvePos);
	const valveBody = new THREE.Mesh(
		trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.07, 12)),
		materials.pvcFittings,
	);
	valveGroup.add(valveBody);

	const valveHandlePivot = new THREE.Group();
	valveHandlePivot.position.set(0, 0, 0.032);
	const valveHandle = new THREE.Mesh(
		trackGeo(new THREE.BoxGeometry(0.018, 0.088, 0.014)),
		materials.valveRed,
	);
	valveHandle.position.y = 0.025;
	valveHandlePivot.add(valveHandle);
	valveGroup.add(valveHandlePivot);
	group.add(valveGroup);

	const manifoldX = xHigh - 0.14;
	const manifoldY = yHigh + 0.05;
	const manifoldPipe = new THREE.Mesh(
		trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 1.56, 12)),
		materials.pvcFittings,
	);
	manifoldPipe.rotation.x = Math.PI / 2;
	manifoldPipe.position.set(manifoldX, manifoldY, 0.005);
	manifoldPipe.castShadow = true;
	group.add(manifoldPipe);

	for (const cz of channelZs) {
		const mc = new THREE.CatmullRomCurve3([
			new THREE.Vector3(manifoldX, manifoldY, cz),
			new THREE.Vector3(manifoldX + 0.06, manifoldY + 0.045, cz),
			new THREE.Vector3(xHigh - 0.01, yHigh + 0.028, cz),
		]);
		const microMesh = new THREE.Mesh(
			trackGeo(new THREE.TubeGeometry(mc, 12, 0.0065, 6, false)),
			materials.microTube,
		);
		group.add(microMesh);
	}

	const drainX = xLow + 0.1;
	const drainY = yLow - 0.055;
	const drainPipe = new THREE.Mesh(
		trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 1.62, 14)),
		materials.pvcChannel,
	);
	drainPipe.rotation.x = Math.PI / 2;
	drainPipe.position.set(drainX, drainY, 0.005);
	drainPipe.castShadow = true;
	group.add(drainPipe);

	const dropGeo = trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.095, 10));
	for (const cz of channelZs) {
		const spout = new THREE.Mesh(dropGeo, materials.pvcFittings);
		spout.position.set(xLow + 0.05, yLow - 0.018, cz);
		spout.rotation.z = 0.65;
		group.add(spout);
	}

	const returnCurve = new THREE.CatmullRomCurve3([
		new THREE.Vector3(drainX, drainY, 0.1),
		new THREE.Vector3(drainX - 0.04, drainY - 0.09, 0.1),
		new THREE.Vector3(tankPos.x + 0.2, tankPos.y + tankH + 0.09, tankPos.z + 0.02),
		new THREE.Vector3(tankPos.x + 0.2, tankPos.y + tankH + 0.02, tankPos.z + 0.02),
	]);
	const returnPipe = new THREE.Mesh(
		trackGeo(new THREE.TubeGeometry(returnCurve, 20, 0.026, 10, false)),
		materials.clearTube,
	);
	returnPipe.renderOrder = 9;
	group.add(returnPipe);

	const waterfallTopY = tankPos.y + tankH + 0.02;
	const waterfallBotY = tankPos.y + 0.03 + waterH;
	const waterfallLen = waterfallTopY - waterfallBotY;
	const waterfallGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.02, waterfallLen, 12));
	const waterfallMesh = new THREE.Mesh(waterfallGeo, materials.waterFlowPulse);
	waterfallMesh.position.set(
		tankPos.x + 0.2,
		(waterfallTopY + waterfallBotY) * 0.5,
		tankPos.z + 0.02,
	);
	waterfallMesh.renderOrder = 7;
	group.add(waterfallMesh);

	// 6. Animated Nutrient Water Flow Pulses
	const RISER_PULSES = 22;
	const CHANNEL_PULSES = 6 * 12;
	const TOTAL_PULSES = RISER_PULSES + CHANNEL_PULSES;
	const pulseGeo = trackGeo(new THREE.CapsuleGeometry(0.0085, 0.042, 4, 6));
	pulseGeo.rotateZ(Math.PI / 2);

	const flowPulsesMesh = new THREE.InstancedMesh(pulseGeo, materials.waterFlowPulse, TOTAL_PULSES);
	flowPulsesMesh.frustumCulled = false;
	flowPulsesMesh.renderOrder = 7;
	group.add(flowPulsesMesh);

	let currentCutaway = 0.0;
	let flowPhase = 0.0;
	let currentFlowVel = 0.75;
	let currentGrowthDay = 33.0;
	let currentVigor = 1.0;
	let lastColorDay = -1.0;
	let lastColorVigor = -1.0;
	const _tangent = new THREE.Vector3();
	const _up = new THREE.Vector3(0, 1, 0);
	const _quat = new THREE.Quaternion();
	const _xAxis = new THREE.Vector3(1, 0, 0);

	const update = (
		dt: number,
		elapsed: number,
		pumpRunning: boolean,
		pumpSpeed01: number,
		channelCutaway: boolean,
		windStrength: number,
		growthDay: number,
		plantVigor: number,
		reducedMotion: boolean,
	) => {
		const damp = 1 - Math.exp(-5.0 * dt);
		const growthDamp = 1 - Math.exp(-7.5 * dt);
		currentGrowthDay = THREE.MathUtils.lerp(currentGrowthDay, growthDay, growthDamp);
		currentVigor = THREE.MathUtils.lerp(currentVigor, plantVigor, damp);

		const targetFlow = pumpRunning ? Math.max(0.08, pumpSpeed01) : 0.0;
		currentFlowVel = THREE.MathUtils.lerp(currentFlowVel, targetFlow, damp);
		const motionScale = reducedMotion ? 0.35 : 1.0;
		flowPhase += dt * currentFlowVel * 1.45 * motionScale;

		// 1. Submersible pump impeller spin & LED state
		pumpImpeller.rotation.x += dt * currentFlowVel * 26.0 * motionScale;
		if (pumpRunning && pumpSpeed01 > 0.02) {
			materials.pumpLed.color.setHex(0x22c55e);
			materials.pumpLed.emissive.setHex(0x22c55e);
			materials.pumpLed.emissiveIntensity = 1.6 + pumpSpeed01 * 1.2;
		} else {
			materials.pumpLed.color.setHex(0xef4444);
			materials.pumpLed.emissive.setHex(0xef4444);
			materials.pumpLed.emissiveIntensity = 0.65;
		}

		const targetValveAngle = pumpRunning ? (1 - pumpSpeed01) * (Math.PI * 0.44) : Math.PI * 0.5;
		valveHandlePivot.rotation.z = THREE.MathUtils.lerp(
			valveHandlePivot.rotation.z,
			targetValveAngle,
			damp,
		);

		// 2. Cutaway front gully lids
		currentCutaway = THREE.MathUtils.lerp(currentCutaway, channelCutaway ? 1.0 : 0.0, damp);
		for (const cl of cutawayLids) {
			cl.mesh.position.y = cl.baseY + currentCutaway * 0.24;
			cl.mesh.position.z = cl.baseZ + currentCutaway * 0.22;
			cl.mesh.rotation.x = currentCutaway * 0.35;
			cl.mesh.visible = currentCutaway < 0.96;
		}

		// 3. Nutrient film shimmer
		const filmOpacity = 0.22 + currentFlowVel * 0.55;
		materials.nutrientWater.opacity = THREE.MathUtils.clamp(filmOpacity, 0.25, 0.76);
		for (let i = 0; i < channelFilmMeshes.length; i++) {
			const wave = reducedMotion ? 0 : Math.sin(elapsed * 4 + i) * 0.001;
			channelFilmMeshes[i].position.y =
				-gullyH * 0.5 + wallT + 0.005 + currentFlowVel * 0.006 + wave;
		}

		// 4. Return waterfall & surface ripples
		waterfallMesh.visible = currentFlowVel > 0.03;
		if (waterfallMesh.visible) {
			const girth = 0.35 + currentFlowVel * 0.85;
			const flutter = reducedMotion ? 1 : 1 + Math.sin(elapsed * 22.0) * 0.06;
			waterfallMesh.scale.set(girth * flutter, 1, girth * flutter);
		}

		for (let r = 0; r < rippleRings.length; r++) {
			const ring = rippleRings[r];
			const mat = ring.material as THREE.MeshBasicMaterial;
			if (currentFlowVel < 0.03) {
				ring.visible = false;
				continue;
			}
			ring.visible = true;
			const cycle =
				(elapsed * motionScale * (0.85 + currentFlowVel * 0.6) + r / rippleRings.length) % 1;
			const sc = 0.6 + cycle * 4.2;
			ring.scale.setScalar(sc);
			mat.opacity = (1 - cycle) * 0.55 * currentFlowVel;
		}

		// 5. Rising oxygen bubbles
		for (let i = 0; i < BUBBLE_COUNT; i++) {
			const b = bubbleSeeds[i];
			const t = (elapsed * motionScale * b.speed * (0.4 + currentFlowVel * 0.8) + b.offset) % 1;
			const bx = b.x + (reducedMotion ? 0 : Math.sin(elapsed * 4.2 + i) * 0.015);
			const by = 0.07 + t * (waterH - 0.06);
			const bz = b.z + (reducedMotion ? 0 : Math.cos(elapsed * 3.8 + i) * 0.015);
			_dummy.position.set(bx, by, bz);
			_dummy.rotation.set(0, 0, 0);
			_dummy.scale.setScalar(b.scale * (0.5 + t * 0.6));
			_dummy.updateMatrix();
			bubbleInstanced.setMatrixAt(i, _dummy.matrix);
		}
		bubbleInstanced.instanceMatrix.needsUpdate = true;

		// 6. Animated nutrient water flow pulses
		flowPulsesMesh.visible = currentFlowVel > 0.025;
		if (flowPulsesMesh.visible) {
			let idx = 0;
			for (let i = 0; i < RISER_PULSES; i++) {
				const u = (flowPhase * 0.45 + i / RISER_PULSES) % 1;
				supplyCurve.getPointAt(u, _tmpVec);
				supplyCurve.getTangentAt(u, _tangent);
				_quat.setFromUnitVectors(_xAxis, _tangent);
				_dummy.position.copy(_tmpVec);
				_dummy.quaternion.copy(_quat);
				const s = 0.65 + currentFlowVel * 0.45;
				_dummy.scale.set(s * 1.4, s * 0.8, s * 0.8);
				_dummy.updateMatrix();
				flowPulsesMesh.setMatrixAt(idx++, _dummy.matrix);
			}

			const cosA = Math.cos(slopeAngle);
			const sinA = Math.sin(slopeAngle);
			for (let ch = 0; ch < channelZs.length; ch++) {
				const cz = channelZs[ch];
				for (let p = 0; p < 12; p++) {
					const u = (flowPhase * 0.55 + p / 12 + ch * 0.13) % 1;
					const localX = THREE.MathUtils.lerp(-gullyLen * 0.48, gullyLen * 0.48, u);
					const localY = -gullyH * 0.5 + wallT + 0.012;
					const wx = benchCenterX + localX * cosA - localY * sinA;
					const wy = (yHigh + yLow) * 0.5 + 0.028 + localX * sinA + localY * cosA;
					const wz = cz + Math.sin(u * 14 + ch) * 0.018;

					_dummy.position.set(wx, wy, wz);
					_dummy.quaternion.setFromAxisAngle(_up, 0);
					_dummy.rotation.set(0, 0, slopeAngle);
					const s = 0.55 + currentFlowVel * 0.5;
					_dummy.scale.set(s * 1.6, s * 0.32, s * 1.1);
					_dummy.updateMatrix();
					flowPulsesMesh.setMatrixAt(idx++, _dummy.matrix);
				}
			}
			flowPulsesMesh.instanceMatrix.needsUpdate = true;
		}

		// 7. Lettuce maturation unfurling, vigor color, turgor & airflow breeze sway
		const swayAmp = reducedMotion ? 0 : 0.018 + windStrength * 0.015;
		const turgorTiltOffset = (pumpRunning ? 0.0 : 0.055) + (1 - currentVigor) * 0.14;
		const maturity01 = THREE.MathUtils.clamp(currentGrowthDay / 35, 0, 1);
		const needColorUpdate =
			Math.abs(currentGrowthDay - lastColorDay) > 0.12 ||
			Math.abs(currentVigor - lastColorVigor) > 0.015;

		for (let i = 0; i < leafMetas.length; i++) {
			const m = leafMetas[i];
			const rawT = THREE.MathUtils.clamp(
				(currentGrowthDay - m.emergenceDay) / m.growSpan,
				0,
				1,
			);
			const eased = rawT <= 0 ? 0 : 1 - Math.pow(1 - rawT, 2.6);

			if (eased <= 0.002) {
				_dummy.position.set(m.wx, m.wy - 0.015, m.wz);
				_dummy.rotation.set(0, m.azimuth, 0);
				_dummy.scale.setScalar(0.0001);
				_dummy.updateMatrix();
				lettuceInstanced.setMatrixAt(i, _dummy.matrix);
				continue;
			}

			const unfurlTilt = THREE.MathUtils.lerp(m.tilt * 0.36, m.tilt, eased);
			const flutter =
				swayAmp === 0
					? 0
					: Math.sin(elapsed * 2.1 + m.phase) *
						swayAmp *
						(0.35 + m.whorl * 0.4) *
						(0.4 + eased * 0.6);
			const leafSize = m.scale * (0.14 + eased * 0.86) * (0.86 + currentVigor * 0.14);

			_dummy.position.set(m.wx, m.wy - (1 - eased) * 0.012, m.wz);
			_dummy.rotation.set(0, m.azimuth, 0);
			_dummy.rotateX(unfurlTilt + turgorTiltOffset * eased + flutter);
			_dummy.scale.setScalar(leafSize);
			_dummy.updateMatrix();
			lettuceInstanced.setMatrixAt(i, _dummy.matrix);

			if (needColorUpdate) {
				const seedlingShift = (1 - eased) * 0.032;
				const stressShift = (1 - currentVigor) * 0.055;
				const hue = THREE.MathUtils.clamp(
					m.baseHue - stressShift + seedlingShift * 0.5,
					0.14,
					0.34,
				);
				const sat = THREE.MathUtils.clamp(m.baseSat * (0.72 + currentVigor * 0.28), 0.25, 0.92);
				const light = THREE.MathUtils.clamp(
					m.baseLight + (1 - eased) * 0.1 + (1 - currentVigor) * 0.05,
					0.35,
					0.85,
				);
				_tmpColor.setHSL(hue, sat, light);
				lettuceInstanced.setColorAt(i, _tmpColor);
			}
		}
		lettuceInstanced.instanceMatrix.needsUpdate = true;
		if (needColorUpdate && lettuceInstanced.instanceColor) {
			lettuceInstanced.instanceColor.needsUpdate = true;
			lastColorDay = currentGrowthDay;
			lastColorVigor = currentVigor;
		}

		// 8. Hydroponic root mat elongation & downstream flow sweep
		const rootGrowth = 0.14 + Math.pow(maturity01, 0.82) * 0.98;
		const flowSweep = -0.12 - currentFlowVel * 0.34 * maturity01;
		for (let r = 0; r < rootMeshes.length; r++) {
			const rm = rootMeshes[r];
			const localGrow = THREE.MathUtils.clamp(
				rootGrowth + Math.sin(rm.seed * 1.7) * 0.06 * maturity01,
				0.1,
				1.18,
			);
			rm.mesh.scale.set(0.55 + localGrow * 0.5, localGrow, 0.55 + localGrow * 0.5);
			const coneHalfH = 0.034 * localGrow;
			rm.mesh.position.set(
				rm.baseX + 0.014 * localGrow * currentFlowVel,
				rm.baseY - coneHalfH,
				0,
			);
			const rootWave = reducedMotion ? 0 : Math.sin(elapsed * 2.8 + rm.seed) * 0.04 * currentFlowVel;
			rm.mesh.rotation.z = flowSweep + rootWave;
		}
	};

	return {
		group,
		interactables,
		update,
		dispose: () => {
			for (const g of geometries) g.dispose();
			for (const m of extraMaterials) m.dispose();
		},
	};
}
