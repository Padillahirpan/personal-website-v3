import * as THREE from 'three';

export interface ProceduralTextureSet {
	lettuceColor: THREE.CanvasTexture;
	lettuceBump: THREE.CanvasTexture;
	polycarbonateBump: THREE.CanvasTexture;
	paverColor: THREE.CanvasTexture;
	paverBump: THREE.CanvasTexture;
	grassColor: THREE.CanvasTexture;
	woodColor: THREE.CanvasTexture;
	woodBump: THREE.CanvasTexture;
	steelRoughness: THREE.CanvasTexture;
	tankScaleDecal: THREE.CanvasTexture;
	contactShadow: THREE.CanvasTexture;
	controllerCanvas: HTMLCanvasElement;
	controllerCtx: CanvasRenderingContext2D;
	controllerTexture: THREE.CanvasTexture;
	dispose: () => void;
}

function configureTexture(
	canvas: HTMLCanvasElement,
	isColor: boolean,
	anisotropy: number,
	repeatX = 1,
	repeatY = 1,
): THREE.CanvasTexture {
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
	tex.anisotropy = anisotropy;
	if (repeatX !== 1 || repeatY !== 1) {
		tex.wrapS = THREE.RepeatWrapping;
		tex.wrapT = THREE.RepeatWrapping;
		tex.repeat.set(repeatX, repeatY);
	}
	tex.needsUpdate = true;
	return tex;
}

function createLettuceTextures(anisotropy: number) {
	const size = 256;
	const colorCanvas = document.createElement('canvas');
	colorCanvas.width = size;
	colorCanvas.height = size;
	const ctx = colorCanvas.getContext('2d')!;

	const bumpCanvas = document.createElement('canvas');
	bumpCanvas.width = size;
	bumpCanvas.height = size;
	const bCtx = bumpCanvas.getContext('2d')!;

	// Base gradient from pale crisp stem base to vibrant ruffled leaf tip
	const grad = ctx.createLinearGradient(0, size, 0, 0);
	grad.addColorStop(0, '#c8e88a');
	grad.addColorStop(0.28, '#84cc43');
	grad.addColorStop(0.7, '#5bb331');
	grad.addColorStop(1, '#6ec73b');
	ctx.fillStyle = grad;
	ctx.fillRect(0, 0, size, size);

	bCtx.fillStyle = '#787878';
	bCtx.fillRect(0, 0, size, size);

	// Subtle organic mottling / leaf cell texture
	for (let i = 0; i < 420; i++) {
		const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
		const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
		const px = Math.abs(x) * size;
		const py = Math.abs(y) * size;
		const r = 4 + (i % 14);
		ctx.fillStyle = i % 2 === 0 ? 'rgba(182, 232, 118, 0.08)' : 'rgba(42, 108, 28, 0.07)';
		ctx.beginPath();
		ctx.arc(px, py, r, 0, Math.PI * 2);
		ctx.fill();

		bCtx.fillStyle = i % 2 === 0 ? 'rgba(200,200,200,0.08)' : 'rgba(50,50,50,0.08)';
		bCtx.beginPath();
		bCtx.arc(px, py, r, 0, Math.PI * 2);
		bCtx.fill();
	}

	// Central crisp midrib vein
	const ribGrad = ctx.createLinearGradient(0, size, 0, size * 0.15);
	ribGrad.addColorStop(0, '#e3f4b5');
	ribGrad.addColorStop(1, 'rgba(198, 236, 134, 0.25)');
	ctx.strokeStyle = ribGrad;
	ctx.lineCap = 'round';
	ctx.lineWidth = 10;
	ctx.beginPath();
	ctx.moveTo(size * 0.5, size);
	ctx.lineTo(size * 0.5, size * 0.12);
	ctx.stroke();

	bCtx.strokeStyle = '#dcdcdc';
	bCtx.lineCap = 'round';
	bCtx.lineWidth = 9;
	bCtx.beginPath();
	bCtx.moveTo(size * 0.5, size);
	bCtx.lineTo(size * 0.5, size * 0.12);
	bCtx.stroke();

	// Branching lateral veins
	for (const side of [-1, 1]) {
		for (let i = 0; i < 8; i++) {
			const t = 0.18 + i * 0.095;
			const startY = size * (1 - t);
			const endX = size * (0.5 + side * (0.44 - Math.abs(t - 0.55) * 0.25));
			const endY = startY - size * 0.14;
			const cpX = size * (0.5 + side * 0.2);
			const cpY = startY - size * 0.03;

			ctx.strokeStyle = 'rgba(218, 245, 162, 0.48)';
			ctx.lineWidth = Math.max(1.2, 3.6 - i * 0.3);
			ctx.beginPath();
			ctx.moveTo(size * 0.5, startY);
			ctx.quadraticCurveTo(cpX, cpY, endX, endY);
			ctx.stroke();

			bCtx.strokeStyle = 'rgba(215, 215, 215, 0.55)';
			bCtx.lineWidth = Math.max(1.2, 3.2 - i * 0.25);
			bCtx.beginPath();
			bCtx.moveTo(size * 0.5, startY);
			bCtx.quadraticCurveTo(cpX, cpY, endX, endY);
			bCtx.stroke();
		}
	}

	return {
		lettuceColor: configureTexture(colorCanvas, true, anisotropy),
		lettuceBump: configureTexture(bumpCanvas, false, anisotropy),
	};
}

function createPolycarbonateBump(anisotropy: number): THREE.CanvasTexture {
	const canvas = document.createElement('canvas');
	canvas.width = 256;
	canvas.height = 256;
	const ctx = canvas.getContext('2d')!;
	ctx.fillStyle = '#808080';
	ctx.fillRect(0, 0, 256, 256);

	// Fine twin-wall vertical ribs
	const ribSpacing = 16;
	for (let x = 0; x < 256; x += ribSpacing) {
		const grad = ctx.createLinearGradient(x, 0, x + ribSpacing, 0);
		grad.addColorStop(0, '#5a5a5a');
		grad.addColorStop(0.14, '#a2a2a2');
		grad.addColorStop(0.5, '#828282');
		grad.addColorStop(0.86, '#a2a2a2');
		grad.addColorStop(1, '#5a5a5a');
		ctx.fillStyle = grad;
		ctx.fillRect(x, 0, ribSpacing, 256);
	}
	return configureTexture(canvas, false, anisotropy, 6, 2);
}

function createPaverTextures(anisotropy: number) {
	const size = 512;
	const cCanvas = document.createElement('canvas');
	cCanvas.width = size;
	cCanvas.height = size;
	const ctx = cCanvas.getContext('2d')!;

	const bCanvas = document.createElement('canvas');
	bCanvas.width = size;
	bCanvas.height = size;
	const bCtx = bCanvas.getContext('2d')!;

	// Mortar background
	ctx.fillStyle = '#5f635c';
	ctx.fillRect(0, 0, size, size);
	bCtx.fillStyle = '#383838';
	bCtx.fillRect(0, 0, size, size);

	const cols = 4;
	const rows = 4;
	const pad = 4;
	const tileW = size / cols;
	const tileH = size / rows;

	for (let r = 0; r < rows; r++) {
		for (let c = 0; c < cols; c++) {
			const offsetX = r % 2 === 1 ? tileW * 0.5 : 0;
			for (let wrap = -1; wrap <= 1; wrap++) {
				const x = c * tileW + offsetX + wrap * size;
				if (x + tileW < 0 || x > size) continue;
				const y = r * tileH;
				const shade = 148 + (((r * 7 + c * 13) % 5) - 2) * 5;
				ctx.fillStyle = `rgb(${shade}, ${shade + 1}, ${shade - 4})`;
				ctx.fillRect(x + pad, y + pad, tileW - pad * 2, tileH - pad * 2);

				bCtx.fillStyle = '#b4b4b4';
				bCtx.fillRect(x + pad, y + pad, tileW - pad * 2, tileH - pad * 2);
			}
		}
	}

	// Fine stone aggregate speckle
	for (let i = 0; i < 2400; i++) {
		const px = (Math.abs(Math.sin(i * 91.3) * 43758.5) % 1) * size;
		const py = (Math.abs(Math.sin(i * 47.7) * 43758.5) % 1) * size;
		const s = 1 + (i % 2);
		ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(30,34,30,0.08)';
		ctx.fillRect(px, py, s, s);
		bCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
		bCtx.fillRect(px, py, s, s);
	}

	return {
		paverColor: configureTexture(cCanvas, true, anisotropy, 3, 2.5),
		paverBump: configureTexture(bCanvas, false, anisotropy, 3, 2.5),
	};
}

function createGrassTexture(anisotropy: number): THREE.CanvasTexture {
	const size = 512;
	const canvas = document.createElement('canvas');
	canvas.width = size;
	canvas.height = size;
	const ctx = canvas.getContext('2d')!;

	ctx.fillStyle = '#4e6f3b';
	ctx.fillRect(0, 0, size, size);

	// Soft soil/moss patches
	for (let i = 0; i < 160; i++) {
		const px = (Math.abs(Math.sin(i * 19.1) * 9182.3) % 1) * size;
		const py = (Math.abs(Math.sin(i * 63.7) * 7312.7) % 1) * size;
		const rad = 14 + (i % 34);
		ctx.fillStyle = i % 2 === 0 ? 'rgba(98, 134, 64, 0.18)' : 'rgba(58, 82, 42, 0.2)';
		ctx.beginPath();
		ctx.arc(px, py, rad, 0, Math.PI * 2);
		ctx.fill();
	}

	// Fine grass blade strokes
	for (let i = 0; i < 3600; i++) {
		const px = (Math.abs(Math.sin(i * 37.3) * 19283.1) % 1) * size;
		const py = (Math.abs(Math.sin(i * 83.9) * 31982.7) % 1) * size;
		const len = 4 + (i % 8);
		const angle = -Math.PI / 2 + ((i % 9) - 4) * 0.1;
		ctx.strokeStyle =
			i % 4 === 0
				? 'rgba(136, 174, 82, 0.35)'
				: i % 3 === 0
					? 'rgba(52, 80, 34, 0.32)'
					: 'rgba(84, 122, 54, 0.35)';
		ctx.lineWidth = 1.2;
		ctx.beginPath();
		ctx.moveTo(px, py);
		ctx.lineTo(px + Math.cos(angle) * len, py + Math.sin(angle) * len);
		ctx.stroke();
	}

	return configureTexture(canvas, true, anisotropy, 18, 18);
}

function createWoodTextures(anisotropy: number) {
	const size = 256;
	const cCanvas = document.createElement('canvas');
	cCanvas.width = size;
	cCanvas.height = size;
	const ctx = cCanvas.getContext('2d')!;

	const bCanvas = document.createElement('canvas');
	bCanvas.width = size;
	bCanvas.height = size;
	const bCtx = bCanvas.getContext('2d')!;

	ctx.fillStyle = '#8b6243';
	ctx.fillRect(0, 0, size, size);
	bCtx.fillStyle = '#808080';
	bCtx.fillRect(0, 0, size, size);

	for (let y = 0; y < size; y += 2) {
		const wave = Math.sin(y * 0.08) * 10 + Math.sin(y * 0.21) * 5;
		const lum = Math.floor(wave);
		ctx.fillStyle = `rgb(${138 + lum}, ${96 + Math.floor(lum * 0.7)}, ${64 + Math.floor(lum * 0.5)})`;
		ctx.fillRect(0, y, size, 2);

		const bVal = Math.max(40, Math.min(220, 128 + lum * 2));
		bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
		bCtx.fillRect(0, y, size, 2);
	}

	return {
		woodColor: configureTexture(cCanvas, true, anisotropy, 2, 1),
		woodBump: configureTexture(bCanvas, false, anisotropy, 2, 1),
	};
}

function createSteelRoughness(anisotropy: number): THREE.CanvasTexture {
	const size = 256;
	const canvas = document.createElement('canvas');
	canvas.width = size;
	canvas.height = size;
	const ctx = canvas.getContext('2d')!;

	ctx.fillStyle = '#707070';
	ctx.fillRect(0, 0, size, size);

	for (let i = 0; i < 650; i++) {
		const x = (Math.abs(Math.sin(i * 15.7) * 43758.5) % 1) * size;
		const y = (Math.abs(Math.sin(i * 41.3) * 43758.5) % 1) * size;
		const w = 10 + (i % 35);
		const v = 95 + (i % 45);
		ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
		ctx.fillRect(x, y, w, 1.5);
	}
	return configureTexture(canvas, false, anisotropy, 2, 2);
}

function createTankScaleDecal(anisotropy: number): THREE.CanvasTexture {
	const canvas = document.createElement('canvas');
	canvas.width = 256;
	canvas.height = 512;
	const ctx = canvas.getContext('2d')!;
	ctx.clearRect(0, 0, 256, 512);

	ctx.strokeStyle = 'rgba(220, 238, 245, 0.85)';
	ctx.fillStyle = 'rgba(228, 245, 252, 0.92)';
	ctx.font = '600 22px monospace';
	ctx.textBaseline = 'middle';

	// Vertical spine
	ctx.lineWidth = 3;
	ctx.beginPath();
	ctx.moveTo(46, 50);
	ctx.lineTo(46, 462);
	ctx.stroke();

	const marks = [
		{ label: '100L', y: 74, major: true },
		{ label: '80L', y: 152, major: true },
		{ label: '60L', y: 230, major: true },
		{ label: '40L', y: 308, major: true },
		{ label: '20L', y: 386, major: true },
		{ label: 'MIN', y: 452, major: false },
	];

	for (let i = 0; i <= 20; i++) {
		const y = 74 + i * 19.5;
		if (y > 462) break;
		ctx.lineWidth = i % 4 === 0 ? 3 : 1.5;
		ctx.beginPath();
		ctx.moveTo(46, y);
		ctx.lineTo(i % 4 === 0 ? 84 : 66, y);
		ctx.stroke();
	}

	for (const m of marks) {
		ctx.fillText(m.label, 96, m.y);
	}

	ctx.font = '700 18px sans-serif';
	ctx.fillStyle = 'rgba(134, 239, 172, 0.9)';
	ctx.fillText('NUTRIENT TANK', 44, 34);

	return configureTexture(canvas, true, anisotropy);
}

function createContactShadowTexture(): THREE.CanvasTexture {
	const size = 256;
	const canvas = document.createElement('canvas');
	canvas.width = size;
	canvas.height = size;
	const ctx = canvas.getContext('2d')!;

	const grad = ctx.createRadialGradient(
		size * 0.5,
		size * 0.5,
		size * 0.14,
		size * 0.5,
		size * 0.5,
		size * 0.5,
	);
	grad.addColorStop(0, 'rgba(8, 14, 10, 0.72)');
	grad.addColorStop(0.6, 'rgba(8, 14, 10, 0.36)');
	grad.addColorStop(1, 'rgba(8, 14, 10, 0.0)');
	ctx.fillStyle = grad;
	ctx.fillRect(0, 0, size, size);

	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.needsUpdate = true;
	return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
	const aniso = Math.min(maxAnisotropy, 8);
	const { lettuceColor, lettuceBump } = createLettuceTextures(aniso);
	const polycarbonateBump = createPolycarbonateBump(aniso);
	const { paverColor, paverBump } = createPaverTextures(aniso);
	const grassColor = createGrassTexture(aniso);
	const { woodColor, woodBump } = createWoodTextures(aniso);
	const steelRoughness = createSteelRoughness(aniso);
	const tankScaleDecal = createTankScaleDecal(aniso);
	const contactShadow = createContactShadowTexture();

	const controllerCanvas = document.createElement('canvas');
	controllerCanvas.width = 256;
	controllerCanvas.height = 160;
	const controllerCtx = controllerCanvas.getContext('2d')!;
	const controllerTexture = configureTexture(controllerCanvas, true, aniso);

	return {
		lettuceColor,
		lettuceBump,
		polycarbonateBump,
		paverColor,
		paverBump,
		grassColor,
		woodColor,
		woodBump,
		steelRoughness,
		tankScaleDecal,
		contactShadow,
		controllerCanvas,
		controllerCtx,
		controllerTexture,
		dispose: () => {
			lettuceColor.dispose();
			lettuceBump.dispose();
			polycarbonateBump.dispose();
			paverColor.dispose();
			paverBump.dispose();
			grassColor.dispose();
			woodColor.dispose();
			woodBump.dispose();
			steelRoughness.dispose();
			tankScaleDecal.dispose();
			contactShadow.dispose();
			controllerTexture.dispose();
		},
	};
}

export function updateControllerScreenTexture(
	ctx: CanvasRenderingContext2D,
	texture: THREE.CanvasTexture,
	data: {
		pumpOn: boolean;
		flowLpm: number;
		ecMs: number;
		ph: number;
		tempC: number;
		growLightsOn: boolean;
	},
) {
	ctx.fillStyle = '#0c1a15';
	ctx.fillRect(0, 0, 256, 160);

	ctx.strokeStyle = '#1f4a38';
	ctx.lineWidth = 4;
	ctx.strokeRect(4, 4, 248, 152);

	ctx.fillStyle = '#95da80';
	ctx.font = '700 16px monospace';
	ctx.fillText('SELADA OPS', 16, 28);

	ctx.fillStyle = data.pumpOn ? '#4ade80' : '#f87171';
	ctx.fillText(data.pumpOn ? 'PUMP ON' : 'PUMP OFF', 156, 28);

	ctx.fillStyle = '#cbd5e1';
	ctx.font = '600 18px monospace';
	ctx.fillText(`FLOW ${data.flowLpm.toFixed(1)} L/m`, 16, 62);
	ctx.fillText(`EC   ${data.ecMs.toFixed(2)} mS`, 16, 88);
	ctx.fillText(`pH   ${data.ph.toFixed(1)}`, 16, 114);
	ctx.fillText(`TEMP ${data.tempC.toFixed(1)} C`, 122, 114);

	ctx.fillStyle = data.growLightsOn ? '#f9a8d4' : '#64748b';
	ctx.font = '600 14px monospace';
	ctx.fillText(data.growLightsOn ? 'LED GROW: ACTIVE' : 'LED GROW: STANDBY', 16, 142);

	texture.needsUpdate = true;
}
