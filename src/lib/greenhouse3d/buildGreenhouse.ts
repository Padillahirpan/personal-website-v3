import * as THREE from 'three';
import type { GreenhouseMaterials } from './materials';

export interface GreenhouseStructure {
	group: THREE.Group;
	interactables: THREE.Object3D[];
	growLights: THREE.PointLight[];
	update: (
		dt: number,
		ventOpenRatio: number,
		growLightsActive: boolean,
		fanSpeed01: number,
	) => void;
	dispose: () => void;
}

export function buildGreenhouse(materials: GreenhouseMaterials): GreenhouseStructure {
	const group = new THREE.Group();
	const interactables: THREE.Object3D[] = [];
	const geometries: THREE.BufferGeometry[] = [];
	const proxyMaterials: THREE.Material[] = [];

	const W = 3.8;
	const D = 2.8;
	const halfW = W / 2;
	const halfD = D / 2;
	const plinthH = 0.14;
	const baseY = 0.05;
	const sillY = baseY + plinthH;
	const eaveY = 1.92;
	const ridgeY = 2.72;
	const wallH = eaveY - sillY;

	const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
		geometries.push(g);
		return g;
	};

	// 1. Concrete Foundation Plinth
	const plinthThick = 0.14;
	const backPlinth = new THREE.Mesh(
		trackGeo(new THREE.BoxGeometry(W + 0.08, plinthH, plinthThick)),
		materials.concretePlinth,
	);
	backPlinth.position.set(0, baseY + plinthH * 0.5, -halfD);
	backPlinth.castShadow = true;
	backPlinth.receiveShadow = true;
	group.add(backPlinth);

	for (const sx of [-1, 1]) {
		const sidePlinth = new THREE.Mesh(
			trackGeo(new THREE.BoxGeometry(plinthThick, plinthH, D + 0.08)),
			materials.concretePlinth,
		);
		sidePlinth.position.set(sx * halfW, baseY + plinthH * 0.5, 0);
		sidePlinth.castShadow = true;
		sidePlinth.receiveShadow = true;
		group.add(sidePlinth);

		const frontSegW = (W - 1.1) / 2;
		const frontPlinth = new THREE.Mesh(
			trackGeo(new THREE.BoxGeometry(frontSegW, plinthH, plinthThick)),
			materials.concretePlinth,
		);
		frontPlinth.position.set(sx * (0.55 + frontSegW * 0.5), baseY + plinthH * 0.5, halfD);
		frontPlinth.castShadow = true;
		frontPlinth.receiveShadow = true;
		group.add(frontPlinth);
	}

	// 2. Anodized Aluminum Structural Frame
	const postSize = 0.055;
	const postGeo = trackGeo(new THREE.BoxGeometry(postSize, wallH, postSize));
	const thinMullionGeo = trackGeo(new THREE.BoxGeometry(0.036, wallH, 0.036));
	const plateGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.018, 0.11));

	for (const sx of [-1, 1]) {
		for (const sz of [-1, 1]) {
			const post = new THREE.Mesh(postGeo, materials.aluminumFrame);
			post.position.set(sx * halfW, sillY + wallH * 0.5, sz * halfD);
			post.castShadow = true;
			group.add(post);

			const plate = new THREE.Mesh(plateGeo, materials.aluminumAccent);
			plate.position.set(sx * halfW, sillY + 0.009, sz * halfD);
			group.add(plate);
		}
	}

	const bayX = [-0.95, 0, 0.95];
	for (const x of bayX) {
		const backPost = new THREE.Mesh(thinMullionGeo, materials.aluminumFrame);
		backPost.position.set(x, sillY + wallH * 0.5, -halfD);
		backPost.castShadow = true;
		group.add(backPost);
	}

	const doorH = eaveY - baseY - 0.04;
	const jambGeo = trackGeo(new THREE.BoxGeometry(0.048, doorH, 0.048));
	for (const sx of [-1, 1]) {
		const jamb = new THREE.Mesh(jambGeo, materials.aluminumFrame);
		jamb.position.set(sx * 0.55, baseY + doorH * 0.5, halfD);
		jamb.castShadow = true;
		group.add(jamb);
	}

	for (const sx of [-1, 1]) {
		const sidePost = new THREE.Mesh(thinMullionGeo, materials.aluminumFrame);
		sidePost.position.set(sx * halfW, sillY + wallH * 0.5, 0);
		sidePost.castShadow = true;
		group.add(sidePost);
	}

	const longBeamGeo = trackGeo(new THREE.BoxGeometry(W + 0.06, 0.055, 0.055));
	const shortBeamGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.055, D + 0.06));
	const midRailLongGeo = trackGeo(new THREE.BoxGeometry(W, 0.032, 0.032));
	const midRailShortGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.032, D));

	for (const sz of [-1, 1]) {
		const eaveBeam = new THREE.Mesh(longBeamGeo, materials.aluminumFrame);
		eaveBeam.position.set(0, eaveY, sz * halfD);
		eaveBeam.castShadow = true;
		group.add(eaveBeam);
	}
	const backSill = new THREE.Mesh(longBeamGeo, materials.aluminumFrame);
	backSill.position.set(0, sillY + 0.025, -halfD);
	group.add(backSill);

	const backMidRail = new THREE.Mesh(midRailLongGeo, materials.aluminumFrame);
	backMidRail.position.set(0, sillY + wallH * 0.45, -halfD);
	group.add(backMidRail);

	for (const sx of [-1, 1]) {
		const sideEave = new THREE.Mesh(shortBeamGeo, materials.aluminumFrame);
		sideEave.position.set(sx * halfW, eaveY, 0);
		sideEave.castShadow = true;
		group.add(sideEave);

		const sideSill = new THREE.Mesh(shortBeamGeo, materials.aluminumFrame);
		sideSill.position.set(sx * halfW, sillY + 0.025, 0);
		group.add(sideSill);

		const sideMid = new THREE.Mesh(midRailShortGeo, materials.aluminumFrame);
		sideMid.position.set(sx * halfW, sillY + wallH * 0.45, 0);
		group.add(sideMid);

		const gutterGeo = trackGeo(new THREE.BoxGeometry(W + 0.14, 0.045, 0.065));
		const gutter = new THREE.Mesh(gutterGeo, materials.aluminumAccent);
		gutter.position.set(0, eaveY - 0.015, sx * (halfD + 0.05));
		group.add(gutter);
	}

	// 3. Pitched Roof Trusses, Rafters & Ridge Extrusion
	const roofRise = ridgeY - eaveY;
	const roofRun = halfD;
	const roofSlopeLen = Math.hypot(roofRise, roofRun) + 0.08;
	const roofAngle = Math.atan2(roofRise, roofRun);

	const ridgeBeam = new THREE.Mesh(
		trackGeo(new THREE.BoxGeometry(W + 0.1, 0.07, 0.06)),
		materials.aluminumFrame,
	);
	ridgeBeam.position.set(0, ridgeY, 0);
	ridgeBeam.castShadow = true;
	group.add(ridgeBeam);

	const ridgeCrest = new THREE.Mesh(
		trackGeo(new THREE.BoxGeometry(W + 0.12, 0.045, 0.018)),
		materials.aluminumAccent,
	);
	ridgeCrest.position.set(0, ridgeY + 0.055, 0);
	group.add(ridgeCrest);

	const rafterXs = [-halfW, -0.95, 0, 0.95, halfW];
	const rafterGeo = trackGeo(new THREE.BoxGeometry(0.042, 0.052, roofSlopeLen));
	const collarTieGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.032, D * 0.62));

	for (const rx of rafterXs) {
		for (const sz of [-1, 1]) {
			const rafter = new THREE.Mesh(rafterGeo, materials.aluminumFrame);
			rafter.position.set(rx, (eaveY + ridgeY) * 0.5, sz * (halfD * 0.5));
			rafter.rotation.x = sz * roofAngle;
			rafter.castShadow = true;
			group.add(rafter);
		}

		const tie = new THREE.Mesh(collarTieGeo, materials.aluminumFrame);
		tie.position.set(rx, eaveY + 0.28, 0);
		group.add(tie);

		const kingPost = new THREE.Mesh(
			trackGeo(new THREE.BoxGeometry(0.03, roofRise - 0.28, 0.03)),
			materials.aluminumFrame,
		);
		kingPost.position.set(rx, eaveY + 0.28 + (roofRise - 0.28) * 0.5, 0);
		group.add(kingPost);
	}

	for (const sz of [-1, 1]) {
		const purlin = new THREE.Mesh(
			trackGeo(new THREE.BoxGeometry(W, 0.03, 0.03)),
			materials.aluminumFrame,
		);
		purlin.position.set(0, (eaveY + ridgeY) * 0.5, sz * (halfD * 0.5));
		group.add(purlin);
	}

	// 4. Hinged Animated Dual Roof Vents
	const ventW = 0.88;
	const ventLen = roofSlopeLen * 0.45;
	const ventPivots: { pivot: THREE.Group; side: number; arm: THREE.Mesh }[] = [];

	for (const cfg of [
		{ x: -0.475, side: 1 },
		{ x: 0.475, side: -1 },
	]) {
		const pivot = new THREE.Group();
		pivot.position.set(cfg.x, ridgeY - 0.015, cfg.side * 0.03);
		pivot.rotation.x = cfg.side * roofAngle;

		const frameGroup = new THREE.Group();
		const topBar = new THREE.Mesh(
			trackGeo(new THREE.BoxGeometry(ventW, 0.032, 0.032)),
			materials.aluminumAccent,
		);
		topBar.position.set(0, 0.02, cfg.side * 0.02);
		frameGroup.add(topBar);

		const botBar = new THREE.Mesh(
			trackGeo(new THREE.BoxGeometry(ventW, 0.032, 0.032)),
			materials.aluminumAccent,
		);
		botBar.position.set(0, 0.02, cfg.side * ventLen);
		frameGroup.add(botBar);

		for (const sx of [-1, 1]) {
			const sideBar = new THREE.Mesh(
				trackGeo(new THREE.BoxGeometry(0.032, 0.032, ventLen)),
				materials.aluminumAccent,
			);
			sideBar.position.set(sx * (ventW * 0.5 - 0.016), 0.02, cfg.side * (ventLen * 0.5));
			frameGroup.add(sideBar);
		}

		const ventGlass = new THREE.Mesh(
			trackGeo(new THREE.PlaneGeometry(ventW - 0.05, ventLen - 0.05)),
			materials.polycarbonateGlass,
		);
		ventGlass.rotation.x = -Math.PI / 2;
		ventGlass.position.set(0, 0.02, cfg.side * (ventLen * 0.5));
		ventGlass.renderOrder = 12;
		frameGroup.add(ventGlass);

		const arm = new THREE.Mesh(
			trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 8)),
			materials.galvanizedSteel,
		);
		arm.position.set(0, -0.14, cfg.side * (ventLen * 0.72));
		frameGroup.add(arm);

		pivot.add(frameGroup);
		group.add(pivot);
		ventPivots.push({ pivot, side: cfg.side, arm });
	}

	const ventProxyMat = new THREE.MeshBasicMaterial({ visible: false });
	proxyMaterials.push(ventProxyMat);
	const ventProxy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.45, 1.3)), ventProxyMat);
	ventProxy.position.set(0, ridgeY - 0.12, 0);
	ventProxy.userData.inspectId = 'vents';
	ventProxy.layers.enable(1);
	group.add(ventProxy);
	interactables.push(ventProxy);

	// 5. Polycarbonate Glazing Panels
	const addGlassPanel = (
		w: number,
		h: number,
		pos: [number, number, number],
		rot: [number, number, number],
	) => {
		const mesh = new THREE.Mesh(
			trackGeo(new THREE.PlaneGeometry(w, h)),
			materials.polycarbonateGlass,
		);
		mesh.position.set(pos[0], pos[1], pos[2]);
		mesh.rotation.set(rot[0], rot[1], rot[2]);
		mesh.renderOrder = 10;
		group.add(mesh);
	};

	addGlassPanel(W - 0.06, wallH - 0.04, [0, sillY + wallH * 0.5, -halfD], [0, 0, 0]);
	addGlassPanel(D - 0.06, wallH - 0.04, [-halfW, sillY + wallH * 0.5, 0], [0, Math.PI / 2, 0]);
	addGlassPanel(D - 0.06, wallH - 0.04, [halfW, sillY + wallH * 0.5, 0], [0, -Math.PI / 2, 0]);
	const frontGlassW = (W - 1.1) * 0.5 - 0.04;
	addGlassPanel(
		frontGlassW,
		wallH - 0.04,
		[-(0.55 + frontGlassW * 0.5 + 0.02), sillY + wallH * 0.5, halfD],
		[0, 0, 0],
	);
	addGlassPanel(
		frontGlassW,
		wallH - 0.04,
		[0.55 + frontGlassW * 0.5 + 0.02, sillY + wallH * 0.5, halfD],
		[0, 0, 0],
	);

	const gableShape = new THREE.Shape();
	gableShape.moveTo(-halfD + 0.04, 0);
	gableShape.lineTo(halfD - 0.04, 0);
	gableShape.lineTo(0, roofRise - 0.04);
	gableShape.closePath();
	const gableGeo = trackGeo(new THREE.ShapeGeometry(gableShape));
	for (const sx of [-1, 1]) {
		const gableMesh = new THREE.Mesh(gableGeo, materials.polycarbonateGlass);
		gableMesh.position.set(sx * halfW, eaveY, 0);
		gableMesh.rotation.y = Math.PI / 2;
		gableMesh.renderOrder = 10;
		group.add(gableMesh);
	}

	for (const sz of [-1, 1]) {
		const roofGlass = new THREE.Mesh(
			trackGeo(new THREE.PlaneGeometry(W - 0.06, roofSlopeLen - 0.06)),
			materials.polycarbonateGlass,
		);
		roofGlass.position.set(0, (eaveY + ridgeY) * 0.5, sz * (halfD * 0.5));
		roofGlass.rotation.x = -Math.PI / 2 + sz * roofAngle;
		roofGlass.renderOrder = 10;
		group.add(roofGlass);
	}

	// 6. Front Double Hinged Glass Doors
	const doorPanelW = 0.53;
	const doorConfigs = [
		{ hingeX: -0.54, dir: 1, openAngle: -0.45 },
		{ hingeX: 0.54, dir: -1, openAngle: 0.85 },
	];
	for (const dc of doorConfigs) {
		const pivot = new THREE.Group();
		pivot.position.set(dc.hingeX, baseY + 0.02, halfD);
		pivot.rotation.y = dc.openAngle;

		const frameW = 0.036;
		const h = doorH - 0.04;
		const stileA = new THREE.Mesh(
			trackGeo(new THREE.BoxGeometry(frameW, h, 0.036)),
			materials.aluminumFrame,
		);
		stileA.position.set(dc.dir * frameW * 0.5, h * 0.5, 0);
		pivot.add(stileA);

		const stileB = new THREE.Mesh(
			trackGeo(new THREE.BoxGeometry(frameW, h, 0.036)),
			materials.aluminumFrame,
		);
		stileB.position.set(dc.dir * (doorPanelW - frameW * 0.5), h * 0.5, 0);
		pivot.add(stileB);

		for (const ry of [0.02, h * 0.38, h - 0.02]) {
			const rail = new THREE.Mesh(
				trackGeo(new THREE.BoxGeometry(doorPanelW, frameW, 0.036)),
				materials.aluminumFrame,
			);
			rail.position.set(dc.dir * doorPanelW * 0.5, ry, 0);
			pivot.add(rail);
		}

		const handle = new THREE.Mesh(
			trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.22, 8)),
			materials.aluminumAccent,
		);
		handle.position.set(dc.dir * (doorPanelW - 0.06), h * 0.48, 0.036);
		pivot.add(handle);

		const glass = new THREE.Mesh(
			trackGeo(new THREE.PlaneGeometry(doorPanelW - 0.06, h - 0.08)),
			materials.polycarbonateGlass,
		);
		glass.position.set(dc.dir * doorPanelW * 0.5, h * 0.5, 0);
		glass.renderOrder = 11;
		pivot.add(glass);

		group.add(pivot);
	}

	// 7. Suspended Full-Spectrum LED Grow Light Bars
	const growLightY = 1.98;
	const growLights: THREE.PointLight[] = [];
	const barLen = 2.68;

	for (const bz of [-0.46, 0.46]) {
		const barGroup = new THREE.Group();
		barGroup.position.set(-0.04, growLightY, bz);

		const body = new THREE.Mesh(
			trackGeo(new THREE.BoxGeometry(barLen, 0.042, 0.11)),
			materials.ledHousing,
		);
		body.castShadow = true;
		barGroup.add(body);

		for (let f = -1; f <= 1; f++) {
			const fin = new THREE.Mesh(
				trackGeo(new THREE.BoxGeometry(barLen - 0.06, 0.022, 0.012)),
				materials.aluminumAccent,
			);
			fin.position.set(0, 0.03, f * 0.034);
			barGroup.add(fin);
		}

		const emitter = new THREE.Mesh(
			trackGeo(new THREE.BoxGeometry(barLen - 0.08, 0.014, 0.082)),
			materials.ledEmitter,
		);
		emitter.position.set(0, -0.026, 0);
		barGroup.add(emitter);

		const cableGeo = trackGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.36, 6));
		for (const cx of [-0.95, 0.95]) {
			const cable = new THREE.Mesh(cableGeo, materials.aluminumAccent);
			cable.position.set(cx, 0.19, 0);
			barGroup.add(cable);
		}

		group.add(barGroup);

		const light = new THREE.PointLight(0xffcde8, 0, 5.2, 1.8);
		light.position.set(-0.04, growLightY - 0.12, bz);
		group.add(light);
		growLights.push(light);
	}

	const lightProxyMat = new THREE.MeshBasicMaterial({ visible: false });
	proxyMaterials.push(lightProxyMat);
	const lightProxy = new THREE.Mesh(
		trackGeo(new THREE.BoxGeometry(2.8, 0.2, 1.15)),
		lightProxyMat,
	);
	lightProxy.position.set(-0.04, growLightY, 0);
	lightProxy.userData.inspectId = 'lights';
	lightProxy.layers.enable(1);
	group.add(lightProxy);
	interactables.push(lightProxy);

	// 8. Gable Interior Circulation Fan
	const fanGroup = new THREE.Group();
	fanGroup.position.set(-1.74, 1.72, -0.78);
	fanGroup.rotation.y = Math.PI * 0.35;

	const fanShroud = new THREE.Mesh(
		trackGeo(new THREE.TorusGeometry(0.16, 0.016, 10, 24)),
		materials.aluminumFrame,
	);
	fanGroup.add(fanShroud);

	const fanHub = new THREE.Mesh(
		trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 12)),
		materials.pumpBody,
	);
	fanHub.rotation.x = Math.PI / 2;
	fanGroup.add(fanHub);

	const fanRotor = new THREE.Group();
	const bladeGeo = trackGeo(new THREE.BoxGeometry(0.042, 0.13, 0.006));
	for (let b = 0; b < 5; b++) {
		const blade = new THREE.Mesh(bladeGeo, materials.aluminumAccent);
		const angle = (b / 5) * Math.PI * 2;
		blade.position.set(Math.cos(angle) * 0.08, Math.sin(angle) * 0.08, 0.01);
		blade.rotation.z = angle - Math.PI / 2;
		blade.rotation.x = 0.25;
		fanRotor.add(blade);
	}
	fanGroup.add(fanRotor);

	const fanBracket = new THREE.Mesh(
		trackGeo(new THREE.BoxGeometry(0.03, 0.03, 0.18)),
		materials.aluminumFrame,
	);
	fanBracket.position.set(0, 0, -0.1);
	fanGroup.add(fanBracket);
	group.add(fanGroup);

	// 9. Wall-Mounted Digital NFT Controller Box
	const ctrlGroup = new THREE.Group();
	ctrlGroup.position.set(1.52, 1.38, -halfD + 0.09);

	const ctrlBox = new THREE.Mesh(
		trackGeo(new THREE.BoxGeometry(0.32, 0.24, 0.09)),
		materials.controllerBody,
	);
	ctrlBox.castShadow = true;
	ctrlGroup.add(ctrlBox);

	const ctrlScreen = new THREE.Mesh(
		trackGeo(new THREE.PlaneGeometry(0.26, 0.16)),
		materials.controllerScreen,
	);
	ctrlScreen.position.set(0, 0.01, 0.047);
	ctrlGroup.add(ctrlScreen);

	const conduitCurve = new THREE.CatmullRomCurve3([
		new THREE.Vector3(0.08, -0.12, 0),
		new THREE.Vector3(0.12, -0.58, 0.04),
		new THREE.Vector3(0.02, -1.12, 0.28),
	]);
	const conduit = new THREE.Mesh(
		trackGeo(new THREE.TubeGeometry(conduitCurve, 16, 0.012, 8, false)),
		materials.microTube,
	);
	ctrlGroup.add(conduit);
	group.add(ctrlGroup);

	let currentVentRatio = 0.2;
	let currentLightGlow = 0.0;

	const update = (
		dt: number,
		ventOpenRatio: number,
		growLightsActive: boolean,
		fanSpeed01: number,
	) => {
		const damp = 1 - Math.exp(-4.5 * dt);
		currentVentRatio = THREE.MathUtils.lerp(currentVentRatio, ventOpenRatio, damp);

		for (const v of ventPivots) {
			const openRad = currentVentRatio * 0.56;
			v.pivot.rotation.x = v.side * (roofAngle - openRad);
			v.arm.scale.y = 0.65 + currentVentRatio * 0.85;
		}

		const targetGlow = growLightsActive ? 1.0 : 0.0;
		currentLightGlow = THREE.MathUtils.lerp(currentLightGlow, targetGlow, damp);
		materials.ledEmitter.emissiveIntensity = currentLightGlow * 2.8;
		for (const pl of growLights) {
			pl.intensity = currentLightGlow * 4.2;
		}

		fanRotor.rotation.z -= dt * (4.0 + fanSpeed01 * 9.0);
	};

	return {
		group,
		interactables,
		growLights,
		update,
		dispose: () => {
			for (const g of geometries) g.dispose();
			for (const m of proxyMaterials) m.dispose();
		},
	};
}
