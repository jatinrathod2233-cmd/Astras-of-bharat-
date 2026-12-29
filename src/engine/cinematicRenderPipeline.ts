import * as THREE from 'three';

/**
 * Generates a true HDR floating-point equirectangular environment map
 * using HalfFloatType DataTexture (universally filterable in WebGL2) and
 * compiles it through PMREMGenerator into physically-accurate IBL lighting.
 * Falls back safely to an 8-bit CanvasTexture if HalfFloat fails on WebGL1.
 */
export function generateProceduralHdriEnvironment(
  renderer: THREE.WebGLRenderer,
  options?: { isMobile?: boolean }
): THREE.WebGLRenderTarget | null {
  const isWebGL2 = renderer.capabilities.isWebGL2;
  const width = options?.isMobile ? 256 : 512;
  const height = options?.isMobile ? 128 : 256;

  // Sun direction aligned with golden-hour Ayodhya key light
  const sunDir = new THREE.Vector3(0.62, 0.44, -0.65).normalize();
  const moonFillDir = new THREE.Vector3(-0.72, 0.46, 0.52).normalize();
  const dir = new THREE.Vector3();

  const evalRadiance = (
    u: number,
    v: number,
    out: [number, number, number]
  ): void => {
    const phi = (u - 0.5) * Math.PI * 2.0;
    const theta = v * Math.PI; // 0 = zenith, PI = nadir
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);
    dir.set(sinTheta * Math.cos(phi), cosTheta, sinTheta * Math.sin(phi));

    const y = dir.y;
    let r = 0;
    let g = 0;
    let b = 0;

    if (y >= 0) {
      // Physical Rayleigh-inspired sky dome (deep cobalt zenith -> azure mid -> warm golden horizon)
      const hT = Math.pow(1.0 - Math.min(1.0, y), 2.8);
      const midT = Math.pow(1.0 - Math.min(1.0, y), 1.15);
      // Zenith HDR base
      r = 0.08;
      g = 0.24;
      b = 0.68;
      // Mid sky azure blend
      r = r + (0.34 - r) * midT;
      g = g + (0.62 - g) * midT;
      b = b + (1.05 - b) * midT;
      // Warm Mie golden horizon haze
      r = r + (1.85 - r) * hT;
      g = g + (1.38 - g) * hT;
      b = b + (0.86 - b) * hT;

      // Soft backlit high-altitude cirrus cloud luminosity bands
      const cloudBand =
        Math.sin(phi * 5.0 + y * 9.0) * 0.5 +
        Math.cos(phi * 9.0 - y * 13.0) * 0.3 +
        Math.sin(phi * 3.0 + 1.4) * 0.2;
      const cloudMask =
        THREE.MathUtils.smoothstep(cloudBand, 0.25, 0.92) *
        THREE.MathUtils.smoothstep(y, 0.06, 0.28) *
        (1.0 - THREE.MathUtils.smoothstep(y, 0.68, 0.96));
      r += cloudMask * 0.95;
      g += cloudMask * 0.88;
      b += cloudMask * 0.78;

      // True HDR solar corona & disc (peak luminance ~14.0 for crisp gold/water specular glints)
      const sunDot = Math.max(0.0, dir.dot(sunDir));
      const sunDisc = Math.pow(sunDot, 420.0) * 14.0;
      const sunInner = Math.pow(sunDot, 42.0) * 3.4;
      const sunMie = Math.pow(sunDot, 6.0) * 1.15;
      r += sunDisc * 1.0 + sunInner * 1.05 + sunMie * 1.0;
      g += sunDisc * 0.96 + sunInner * 0.82 + sunMie * 0.68;
      b += sunDisc * 0.82 + sunInner * 0.48 + sunMie * 0.34;

      // Cool azure sky counter-fill lobe for silhouette rim separation on dark metals & armor
      const fillDot = Math.max(0.0, dir.dot(moonFillDir));
      const fillLobe = Math.pow(fillDot, 5.0) * 0.85;
      r += fillLobe * 0.42;
      g += fillLobe * 0.72;
      b += fillLobe * 1.25;
    } else {
      // Lower hemisphere indirect GI bounce: warm sandstone plaza + emerald valley flanks
      const gT = Math.min(1.0, -y);
      const flank = 0.5 + 0.5 * Math.sin(phi * 2.0 + 0.6);
      const sandR = 0.78;
      const sandG = 0.56;
      const sandB = 0.34;
      const forestR = 0.22;
      const forestG = 0.42;
      const forestB = 0.19;
      const baseR = sandR * (1.0 - flank * 0.45) + forestR * (flank * 0.45);
      const baseG = sandG * (1.0 - flank * 0.45) + forestG * (flank * 0.45);
      const baseB = sandB * (1.0 - flank * 0.45) + forestB * (flank * 0.45);
      const atten = 1.0 - gT * 0.58;
      // Smooth horizon join near y = 0
      const horizonJoin = Math.exp(-gT * 10.0);
      r = baseR * atten + (1.6 - baseR) * horizonJoin * 0.55;
      g = baseG * atten + (1.2 - baseG) * horizonJoin * 0.55;
      b = baseB * atten + (0.76 - baseB) * horizonJoin * 0.55;
    }

    out[0] = Math.max(0.0, r);
    out[1] = Math.max(0.0, g);
    out[2] = Math.max(0.0, b);
  };

  let eqTex: THREE.Texture | null = null;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  try {
    if (isWebGL2) {
      const data = new Uint16Array(width * height * 4);
      const rgb: [number, number, number] = [0, 0, 0];
      const oneHalf = THREE.DataUtils.toHalfFloat(1.0);
      let idx = 0;
      for (let j = 0; j < height; j++) {
        // DataTexture y=0 is bottom (nadir), y=height-1 is top (zenith)
        const v = 1.0 - (j + 0.5) / height;
        for (let i = 0; i < width; i++) {
          const u = (i + 0.5) / width;
          evalRadiance(u, v, rgb);
          data[idx++] = THREE.DataUtils.toHalfFloat(Math.min(18.0, rgb[0]));
          data[idx++] = THREE.DataUtils.toHalfFloat(Math.min(18.0, rgb[1]));
          data[idx++] = THREE.DataUtils.toHalfFloat(Math.min(18.0, rgb[2]));
          data[idx++] = oneHalf;
        }
      }
      const hdrTex = new THREE.DataTexture(
        data,
        width,
        height,
        THREE.RGBAFormat,
        THREE.HalfFloatType
      );
      hdrTex.mapping = THREE.EquirectangularReflectionMapping;
      hdrTex.colorSpace = THREE.LinearSRGBColorSpace;
      hdrTex.magFilter = THREE.LinearFilter;
      hdrTex.minFilter = THREE.LinearFilter;
      hdrTex.generateMipmaps = false;
      hdrTex.needsUpdate = true;
      eqTex = hdrTex;
    } else {
      throw new Error('Fallback to LDR CanvasTexture on WebGL1');
    }

    const envTarget = pmrem.fromEquirectangular(eqTex);
    eqTex.dispose();
    pmrem.dispose();
    return envTarget;
  } catch {
    eqTex?.dispose();
    // Safe fallback using tone-compressed 8-bit CanvasTexture
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0.0, '#1e4a8c');
      grad.addColorStop(0.26, '#568fd1');
      grad.addColorStop(0.45, '#b8dcf7');
      grad.addColorStop(0.50, '#ffe2ad');
      grad.addColorStop(0.55, '#c9975a');
      grad.addColorStop(1.0, '#364526');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 128);
      const sunGrad = ctx.createRadialGradient(168, 36, 2, 168, 36, 48);
      sunGrad.addColorStop(0.0, 'rgba(255, 253, 240, 1.0)');
      sunGrad.addColorStop(0.25, 'rgba(255, 224, 152, 0.85)');
      sunGrad.addColorStop(1.0, 'rgba(255, 180, 95, 0.0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(110, 0, 116, 92);
    }
    const fallbackTex = new THREE.CanvasTexture(c);
    fallbackTex.colorSpace = THREE.SRGBColorSpace;
    fallbackTex.mapping = THREE.EquirectangularReflectionMapping;
    fallbackTex.needsUpdate = true;
    const envTarget = pmrem.fromEquirectangular(fallbackTex);
    fallbackTex.dispose();
    c.width = 0;
    c.height = 0;
    pmrem.dispose();
    return envTarget;
  }
}

/**
 * True real-time planar reflection render target for the horizontal Sarayu River plane.
 * Uses Eric Lengyel oblique near-plane clipping on the mirrored camera so underwater
 * geometry is discarded without toggling renderer.clippingPlanes (zero shader recompiles!).
 */
export class PlanarWaterReflection {
  public renderTarget: THREE.WebGLRenderTarget | null = null;
  public readonly textureMatrix = new THREE.Matrix4();
  public readonly mirrorCamera = new THREE.PerspectiveCamera();
  public waterY: number;

  private width = 0;
  private height = 0;
  private frameCounter = 0;
  private readonly reflPlane = new THREE.Plane();
  private readonly normal = new THREE.Vector3(0, 1, 0);
  private readonly view = new THREE.Vector3();
  private readonly lookAtPos = new THREE.Vector3();
  private readonly rotationMatrix = new THREE.Matrix4();
  private readonly camWorldPos = new THREE.Vector3();
  private readonly targetVec = new THREE.Vector3();
  private readonly clipPlaneVec4 = new THREE.Vector4();
  private readonly qVec = new THREE.Vector4();

  constructor(waterY: number) {
    this.waterY = waterY;
  }

  public ensureTarget(width: number, height: number): void {
    const w = Math.max(128, Math.floor(width));
    const h = Math.max(72, Math.floor(height));
    if (this.renderTarget && this.width === w && this.height === h) return;
    this.dispose();
    this.width = w;
    this.height = h;
    this.renderTarget = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
    });
    this.renderTarget.texture.generateMipmaps = false;
  }

  public update(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    mainCamera: THREE.PerspectiveCamera,
    waterMesh: THREE.Object3D | null,
    options?: {
      throttleEvery?: number;
      hiddenObjects?: Array<THREE.Object3D | null | undefined>;
      enabled?: boolean;
    }
  ): boolean {
    if (!this.renderTarget || options?.enabled === false) return false;
    // Skip reflection when camera is below water surface
    mainCamera.getWorldPosition(this.camWorldPos);
    if (this.camWorldPos.y <= this.waterY + 0.15) return false;

    const every = Math.max(1, options?.throttleEvery ?? 1);
    this.frameCounter++;
    if (every > 1 && this.frameCounter % every !== 0) {
      return true;
    }

    const mirrorCam = this.mirrorCamera;
    mirrorCam.fov = mainCamera.fov;
    mirrorCam.aspect = mainCamera.aspect;
    mirrorCam.near = mainCamera.near;
    mirrorCam.far = Math.min(mainCamera.far, 2800);

    // Reflect camera position across horizontal plane y = this.waterY
    this.view.set(0, this.waterY, 0).sub(this.camWorldPos);
    if (this.view.dot(this.normal) > 0) return false;
    this.view.reflect(this.normal).negate();
    this.view.y += this.waterY;

    this.rotationMatrix.extractRotation(mainCamera.matrixWorld);
    this.lookAtPos.set(0, 0, -1).applyMatrix4(this.rotationMatrix).add(this.camWorldPos);

    this.targetVec.set(0, this.waterY, 0).sub(this.lookAtPos);
    this.targetVec.reflect(this.normal).negate();
    this.targetVec.y += this.waterY;

    mirrorCam.position.copy(this.view);
    mirrorCam.up.set(0, 1, 0).applyMatrix4(this.rotationMatrix).reflect(this.normal);
    mirrorCam.lookAt(this.targetVec);
    mirrorCam.updateMatrixWorld();
    mirrorCam.projectionMatrix.copy(mainCamera.projectionMatrix);

    // Compute world-to-reflection UV texture projection matrix
    this.textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    this.textureMatrix.multiply(mirrorCam.projectionMatrix);
    this.textureMatrix.multiply(mirrorCam.matrixWorldInverse);

    // Eric Lengyel oblique near-plane clipping to discard underwater riverbed geometry
    this.reflPlane.setFromNormalAndCoplanarPoint(
      this.normal,
      this.targetVec.set(0, this.waterY + 0.02, 0)
    );
    this.reflPlane.applyMatrix4(mirrorCam.matrixWorldInverse);
    this.clipPlaneVec4.set(
      this.reflPlane.normal.x,
      this.reflPlane.normal.y,
      this.reflPlane.normal.z,
      this.reflPlane.constant
    );

    const projection = mirrorCam.projectionMatrix;
    this.qVec.x =
      (Math.sign(this.clipPlaneVec4.x) + projection.elements[8]) /
      projection.elements[0];
    this.qVec.y =
      (Math.sign(this.clipPlaneVec4.y) + projection.elements[9]) /
      projection.elements[5];
    this.qVec.z = -1.0;
    this.qVec.w = (1.0 + projection.elements[10]) / projection.elements[14];

    const dotVal = this.clipPlaneVec4.dot(this.qVec);
    if (Math.abs(dotVal) > 1e-4) {
      this.clipPlaneVec4.multiplyScalar(2.0 / dotVal);
      projection.elements[2] = this.clipPlaneVec4.x;
      projection.elements[6] = this.clipPlaneVec4.y;
      projection.elements[10] = this.clipPlaneVec4.z + 1.0 - 0.003;
      projection.elements[14] = this.clipPlaneVec4.w;
    }

    // Hide water mesh & optional volumetric mist/rays during reflection pass
    const prevWaterVis = waterMesh ? waterMesh.visible : false;
    if (waterMesh) waterMesh.visible = false;
    const prevHidden: Array<{ obj: THREE.Object3D; vis: boolean }> = [];
    if (options?.hiddenObjects) {
      for (let i = 0; i < options.hiddenObjects.length; i++) {
        const obj = options.hiddenObjects[i];
        if (obj) {
          prevHidden.push({ obj, vis: obj.visible });
          obj.visible = false;
        }
      }
    }

    const prevTarget = renderer.getRenderTarget();
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    const prevXr = renderer.xr.enabled;
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;

    try {
      renderer.setRenderTarget(this.renderTarget);
      renderer.clear(true, true, false);
      renderer.render(scene, mirrorCam);
    } finally {
      renderer.setRenderTarget(prevTarget);
      renderer.shadowMap.autoUpdate = prevShadowAuto;
      renderer.xr.enabled = prevXr;
      if (waterMesh) waterMesh.visible = prevWaterVis;
      for (let i = 0; i < prevHidden.length; i++) {
        prevHidden[i].obj.visible = prevHidden[i].vis;
      }
    }

    return true;
  }

  public dispose(): void {
    try {
      this.renderTarget?.dispose();
    } catch {
      // Ignore disposal errors on lost context
    }
    this.renderTarget = null;
    this.width = 0;
    this.height = 0;
  }
}

/**
 * Volumetric Fog Ribbons (low-lying animated valley mist) & Tilted Sunbeam God-Ray Shafts.
 */
export interface VolumetricAtmosphereSystem {
  group: THREE.Group;
  mistGroup: THREE.Group;
  godRaysGroup: THREE.Group;
  update: (params: {
    elapsed: number;
    playerX: number;
    playerY: number;
    playerZ: number;
    sunDir: THREE.Vector3;
    daylightFactor: number;
    twilight: number;
    nightFactor: number;
    ashFactor: number;
    fogColor: THREE.Color;
    visible: boolean;
  }) => void;
  dispose: () => void;
}

export function createVolumetricAtmosphere(
  scene: THREE.Scene
): VolumetricAtmosphereSystem {
  const group = new THREE.Group();
  group.name = 'VolumetricAtmosphereSystem';

  const mistGroup = new THREE.Group();
  mistGroup.name = 'VolumetricGroundMist';
  group.add(mistGroup);

  const mistUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(0xdbeeff) },
    uOpacity: { value: 0.24 },
  };

  const mistMat = new THREE.ShaderMaterial({
    uniforms: mistUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vDist;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vDist = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying float vDist;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 3; i++) {
          v += amp * vnoise(p);
          p *= 2.04;
          amp *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 centered = vUv * 2.0 - 1.0;
        float radialFade = 1.0 - smoothstep(0.32, 0.98, length(centered));
        if (radialFade <= 0.002) discard;

        vec2 driftA = vUv * 4.2 + vec2(uTime * 0.022, -uTime * 0.014);
        vec2 driftB = vUv * 7.5 + vec2(-uTime * 0.016, uTime * 0.019);
        float wisp = fbm(driftA) * 0.65 + fbm(driftB) * 0.35;
        float density = smoothstep(0.28, 0.86, wisp) * radialFade;

        // Soft fade close to camera so player never clips through a hard sheet
        float nearFade = smoothstep(6.0, 32.0, vDist);
        float alpha = density * nearFade * uOpacity;
        if (alpha <= 0.002) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Layered valley mist sheets around Sarayu River, Tapovan & player horizon
  const mistGeo = new THREE.PlaneGeometry(260, 260);
  const mistLayerConfigs = [
    { y: 1.4, scale: 1.0, rotZ: 0.0 },
    { y: 4.8, scale: 1.38, rotZ: 1.04 },
    { y: 9.2, scale: 1.75, rotZ: 2.15 },
  ];
  for (let i = 0; i < mistLayerConfigs.length; i++) {
    const cfg = mistLayerConfigs[i];
    const sheet = new THREE.Mesh(mistGeo, mistMat);
    sheet.rotation.x = -Math.PI / 2;
    sheet.rotation.z = cfg.rotZ;
    sheet.position.y = cfg.y;
    sheet.scale.setScalar(cfg.scale);
    sheet.renderOrder = 3;
    sheet.frustumCulled = false;
    mistGroup.add(sheet);
  }

  // Tilted Volumetric Sunbeam / God-Ray Light Shafts following the solar angle
  const godRaysGroup = new THREE.Group();
  godRaysGroup.name = 'VolumetricGodRays';
  group.add(godRaysGroup);

  const rayUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(0xffe4a8) },
    uIntensity: { value: 0.14 },
  };
  const rayMat = new THREE.ShaderMaterial({
    uniforms: rayUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        // Soft radial falloff along edges (Fresnel grazing fade) so cones never look hard
        float edge = pow(abs(dot(vNormalV, vViewDir)), 1.85);
        float vertical = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.28, vUv.y);
        float shimmer = 0.78 + 0.22 * sin(vUv.x * 18.8 + uTime * 0.45);
        float alpha = edge * vertical * shimmer * uIntensity;
        if (alpha <= 0.002) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const rayGeo = new THREE.CylinderGeometry(3.2, 16.5, 96.0, 14, 1, true);
  const rayOffsets = [
    { x: -24, z: -38, s: 1.0 },
    { x: 18, z: -52, s: 1.25 },
    { x: 46, z: -18, s: 0.92 },
    { x: -48, z: 22, s: 1.15 },
    { x: 8, z: 36, s: 0.88 },
    { x: 34, z: 54, s: 1.1 },
  ];
  for (let i = 0; i < rayOffsets.length; i++) {
    const o = rayOffsets[i];
    const shaft = new THREE.Mesh(rayGeo, rayMat);
    shaft.position.set(o.x, 38, o.z);
    shaft.scale.set(o.s, 1.0, o.s);
    shaft.renderOrder = 4;
    shaft.frustumCulled = false;
    godRaysGroup.add(shaft);
  }

  scene.add(group);

  const upVec = new THREE.Vector3(0, 1, 0);
  const sunQuat = new THREE.Quaternion();
  const sunDayCol = new THREE.Color(0xfff0c4);
  const sunDuskCol = new THREE.Color(0xff9a52);
  const mistAshCol = new THREE.Color(0x4b4244);

  return {
    group,
    mistGroup,
    godRaysGroup,
    update({
      elapsed,
      playerX,
      playerY,
      playerZ,
      sunDir,
      daylightFactor,
      twilight,
      nightFactor,
      ashFactor,
      fogColor,
      visible,
    }) {
      group.visible = visible;
      if (!visible) return;

      mistUniforms.uTime.value = elapsed;
      mistUniforms.uColor.value
        .copy(fogColor)
        .lerp(sunDuskCol, twilight * 0.25)
        .lerp(mistAshCol, ashFactor * 0.45);
      // Gentle mist peaking at dawn/dusk and quiet during bright midday
      mistUniforms.uOpacity.value =
        THREE.MathUtils.lerp(0.11, 0.16, nightFactor) +
        twilight * 0.08 +
        ashFactor * 0.09;

      // Center mist layers softly around player X/Z near valley floor
      mistGroup.position.set(
        playerX,
        Math.min(playerY * 0.2, 2.0),
        playerZ
      );

      // God-rays active during daylight & golden-hour dusk
      const rayPower =
        (daylightFactor * 0.052 + twilight * 0.068) * (1.0 - ashFactor * 0.55);
      godRaysGroup.visible = rayPower > 0.005 && sunDir.y > 0.02;
      if (godRaysGroup.visible) {
        rayUniforms.uTime.value = elapsed;
        rayUniforms.uIntensity.value = rayPower;
        rayUniforms.uColor.value.copy(sunDayCol).lerp(sunDuskCol, twilight * 0.72);
        sunQuat.setFromUnitVectors(upVec, sunDir);
        godRaysGroup.position.set(playerX, playerY + 6.0, playerZ);
        godRaysGroup.quaternion.copy(sunQuat);
      }
    },
    dispose() {
      mistGeo.dispose();
      mistMat.dispose();
      rayGeo.dispose();
      rayMat.dispose();
      scene.remove(group);
    },
  };
}

/**
 * 100% GPU-Animated Multi-Layer Ambient Particle System:
 * - Sunlit golden dust motes drifting around the player
 * - Sacred marigold & lotus petals fluttering on warm breezes
 * - Rising temple incense / volcanic ember wisps (biome-tinted)
 */
export interface AtmosphericParticleSystem {
  group: THREE.Group;
  update: (params: {
    elapsed: number;
    playerX: number;
    playerY: number;
    playerZ: number;
    daylightFactor: number;
    twilight: number;
    ashFactor: number;
    particleScale: number;
  }) => void;
  dispose: () => void;
}

export function createAtmosphericParticles(
  scene: THREE.Scene
): AtmosphericParticleSystem {
  const group = new THREE.Group();
  group.name = 'AtmosphericParticleSystem';

  let seed = 13379;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // --- Layer 1: Golden Sunlit Dust Motes ---
  const moteMax = 220;
  const motePos = new Float32Array(moteMax * 3);
  const moteSeed = new Float32Array(moteMax * 3);
  for (let i = 0; i < moteMax; i++) {
    motePos[i * 3] = (rand() - 0.5) * 68;
    motePos[i * 3 + 1] = rand() * 14;
    motePos[i * 3 + 2] = (rand() - 0.5) * 68;
    moteSeed[i * 3] = rand() * Math.PI * 2;
    moteSeed[i * 3 + 1] = 0.4 + rand() * 0.9;
    moteSeed[i * 3 + 2] = 0.6 + rand() * 1.4;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeed, 3));

  const moteUniforms = {
    uTime: { value: 0 },
    uCenter: { value: new THREE.Vector3() },
    uOpacity: { value: 0.48 },
    uColor: { value: new THREE.Color(0xfff1c4) },
  };
  const moteMat = new THREE.ShaderMaterial({
    uniforms: moteUniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform vec3 uCenter;
      varying float vTwinkle;
      varying float vFade;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.25 * aSeed.y + aSeed.x) * 2.2 + uTime * 0.35;
        p.y += sin(uTime * 0.42 * aSeed.y + aSeed.x * 1.7) * 1.1;
        p.z += cos(uTime * 0.22 * aSeed.y + aSeed.x * 0.9) * 2.2;
        // Seamless infinite box wrap around player position
        vec3 box = vec3(68.0, 14.0, 68.0);
        vec3 rel = mod(p - uCenter + box * 0.5, box) - box * 0.5;
        vec3 worldPos = uCenter + rel + vec3(0.0, 5.5, 0.0);
        float dist = length(rel.xz);
        vFade = 1.0 - smoothstep(20.0, 33.5, dist);
        vTwinkle = 0.45 + 0.55 * sin(uTime * 2.4 + aSeed.x * 5.0);
        vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
        gl_PointSize = clamp((18.0 * aSeed.z) / max(1.0, -mvPos.z), 1.8, 7.5);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform vec3 uColor;
      varying float vTwinkle;
      varying float vFade;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float alpha = smoothstep(0.5, 0.0, d) * vTwinkle * vFade * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.frustumCulled = false;
  motePoints.renderOrder = 5;
  group.add(motePoints);

  // --- Layer 2: Drifting Sacred Marigold & Lotus Petals ---
  const petalMax = 96;
  const petalPos = new Float32Array(petalMax * 3);
  const petalCol = new Float32Array(petalMax * 3);
  const petalSeed = new Float32Array(petalMax * 3);
  const pPalette = [
    new THREE.Color(0xffb638), // Marigold gold
    new THREE.Color(0xff8040), // Sacred saffron
    new THREE.Color(0xffb8cf), // Pink lotus
    new THREE.Color(0xfff1de), // Jasmine white
  ];
  for (let i = 0; i < petalMax; i++) {
    petalPos[i * 3] = (rand() - 0.5) * 58;
    petalPos[i * 3 + 1] = rand() * 16;
    petalPos[i * 3 + 2] = (rand() - 0.5) * 58;
    const c = pPalette[i % pPalette.length];
    petalCol[i * 3] = c.r;
    petalCol[i * 3 + 1] = c.g;
    petalCol[i * 3 + 2] = c.b;
    petalSeed[i * 3] = rand() * Math.PI * 2;
    petalSeed[i * 3 + 1] = 0.5 + rand() * 0.8;
    petalSeed[i * 3 + 2] = 0.8 + rand() * 0.9;
  }
  const petalGeo = new THREE.BufferGeometry();
  petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
  petalGeo.setAttribute('color', new THREE.BufferAttribute(petalCol, 3));
  petalGeo.setAttribute('aSeed', new THREE.BufferAttribute(petalSeed, 3));

  const petalUniforms = {
    uTime: { value: 0 },
    uCenter: { value: new THREE.Vector3() },
    uOpacity: { value: 0.72 },
  };
  const petalMat = new THREE.ShaderMaterial({
    uniforms: petalUniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      varying vec3 vColor;
      varying float vAngle;
      varying float vFade;
      uniform float uTime;
      uniform vec3 uCenter;
      void main() {
        vColor = color;
        vAngle = uTime * (1.8 + aSeed.y) + aSeed.x;
        vec3 p = position;
        p.x += uTime * 1.15 * aSeed.y + sin(uTime * 1.3 + aSeed.x) * 1.4;
        p.y -= uTime * 0.72 * aSeed.y;
        p.z += cos(uTime * 0.95 + aSeed.x * 1.4) * 1.4 + uTime * 0.4;
        vec3 box = vec3(58.0, 16.0, 58.0);
        vec3 rel = mod(p - uCenter + box * 0.5, box) - box * 0.5;
        vec3 worldPos = uCenter + rel + vec3(0.0, 7.0, 0.0);
        float dist = length(rel.xz);
        vFade = (1.0 - smoothstep(18.0, 28.5, dist)) * smoothstep(-7.5, -5.0, rel.y);
        vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
        gl_PointSize = clamp((36.0 * aSeed.z) / max(1.0, -mvPos.z), 2.5, 9.5);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vAngle;
      varying float vFade;
      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float ca = cos(vAngle);
        float sa = sin(vAngle);
        vec2 rot = vec2(uv.x * ca - uv.y * sa, uv.x * sa + uv.y * ca);
        // Teardrop/oval petal silhouette
        float shape = length(vec2(rot.x * 1.75, rot.y * 1.05));
        if (shape > 0.48) discard;
        float alpha = smoothstep(0.48, 0.14, shape) * vFade * uOpacity;
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
  });
  const petalPoints = new THREE.Points(petalGeo, petalMat);
  petalPoints.frustumCulled = false;
  petalPoints.renderOrder = 5;
  group.add(petalPoints);

  // --- Layer 3: Rising Embers / Sacred Incense Sparks ---
  const emberMax = 110;
  const emberPos = new Float32Array(emberMax * 3);
  const emberSeed = new Float32Array(emberMax * 3);
  for (let i = 0; i < emberMax; i++) {
    emberPos[i * 3] = (rand() - 0.5) * 64;
    emberPos[i * 3 + 1] = rand() * 18;
    emberPos[i * 3 + 2] = (rand() - 0.5) * 64;
    emberSeed[i * 3] = rand() * Math.PI * 2;
    emberSeed[i * 3 + 1] = 0.7 + rand() * 1.1;
    emberSeed[i * 3 + 2] = 0.6 + rand() * 1.2;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  emberGeo.setAttribute('aSeed', new THREE.BufferAttribute(emberSeed, 3));

  const emberUniforms = {
    uTime: { value: 0 },
    uCenter: { value: new THREE.Vector3() },
    uColor: { value: new THREE.Color(0xff9238) },
    uOpacity: { value: 0.35 },
  };
  const emberMat = new THREE.ShaderMaterial({
    uniforms: emberUniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform vec3 uCenter;
      varying float vFade;
      varying float vHot;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 1.2 * aSeed.y + aSeed.x) * 1.8;
        p.y += uTime * 1.6 * aSeed.y;
        p.z += cos(uTime * 0.9 * aSeed.y + aSeed.x) * 1.8;
        vec3 box = vec3(64.0, 18.0, 64.0);
        vec3 rel = mod(p - uCenter + box * 0.5, box) - box * 0.5;
        vec3 worldPos = uCenter + rel + vec3(0.0, 8.0, 0.0);
        float hNorm = (rel.y + 9.0) / 18.0;
        vHot = 1.0 - hNorm;
        vFade = smoothstep(0.0, 0.14, hNorm) * smoothstep(1.0, 0.35, hNorm) * (1.0 - smoothstep(20.0, 31.5, length(rel.xz)));
        vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
        gl_PointSize = clamp((20.0 * aSeed.z) / max(1.0, -mvPos.z), 1.8, 7.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vFade;
      varying float vHot;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float core = smoothstep(0.5, 0.0, d);
        vec3 col = mix(uColor, vec3(1.0, 0.95, 0.65), core * vHot);
        gl_FragColor = vec4(col, core * vFade * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const emberPoints = new THREE.Points(emberGeo, emberMat);
  emberPoints.frustumCulled = false;
  emberPoints.renderOrder = 5;
  group.add(emberPoints);

  scene.add(group);

  const dayMoteCol = new THREE.Color(0xfff1c4);
  const duskMoteCol = new THREE.Color(0xffb470);
  const holyEmberCol = new THREE.Color(0xffcb62);
  const lavaEmberCol = new THREE.Color(0xff4a18);

  return {
    group,
    update({
      elapsed,
      playerX,
      playerY,
      playerZ,
      daylightFactor,
      twilight,
      ashFactor,
      particleScale,
    }) {
      const pScale = Math.max(0.25, Math.min(1.0, particleScale));
      moteGeo.setDrawRange(0, Math.round(moteMax * pScale));
      petalGeo.setDrawRange(0, Math.round(petalMax * pScale));
      emberGeo.setDrawRange(0, Math.round(emberMax * pScale));

      moteUniforms.uTime.value = elapsed;
      moteUniforms.uCenter.value.set(playerX, playerY, playerZ);
      moteUniforms.uColor.value.copy(dayMoteCol).lerp(duskMoteCol, twilight * 0.72);
      moteUniforms.uOpacity.value =
        (daylightFactor * 0.42 + twilight * 0.34 + 0.08) * (1.0 - ashFactor * 0.5);

      petalUniforms.uTime.value = elapsed;
      petalUniforms.uCenter.value.set(playerX, playerY, playerZ);
      petalUniforms.uOpacity.value =
        (daylightFactor * 0.68 + 0.16) * (1.0 - ashFactor * 0.85);
      petalPoints.visible = petalUniforms.uOpacity.value > 0.03;

      emberUniforms.uTime.value = elapsed;
      emberUniforms.uCenter.value.set(playerX, playerY, playerZ);
      emberUniforms.uColor.value.copy(holyEmberCol).lerp(lavaEmberCol, ashFactor);
      emberUniforms.uOpacity.value =
        (1.0 - daylightFactor * 0.65) * 0.44 + ashFactor * 0.52;
      emberPoints.visible = emberUniforms.uOpacity.value > 0.03;
    },
    dispose() {
      moteGeo.dispose();
      moteMat.dispose();
      petalGeo.dispose();
      petalMat.dispose();
      emberGeo.dispose();
      emberMat.dispose();
      scene.remove(group);
    },
  };
}

/**
 * Soft radial feathered contact shadow disc grounded beneath the hero's feet.
 */
export function createHeroContactShadow(): THREE.Mesh {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      4,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0.0, 'rgba(12, 10, 8, 0.52)');
    grad.addColorStop(0.42, 'rgba(12, 10, 8, 0.28)');
    grad.addColorStop(0.76, 'rgba(12, 10, 8, 0.08)');
    grad.addColorStop(1.0, 'rgba(12, 10, 8, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 1.85), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 1;
  mesh.name = 'HeroSoftContactShadow';
  return mesh;
}

/**
 * Filmic Color Grading + Velocity-Driven Motion Blur + Selective Split Toning + Underwater Volume Shader.
 * Zero blur when stationary so PBR textures stay razor-sharp; smooth directional & radial blur during fast turns/sprints.
 */
export const CinematicColorGradingShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uSharpness: { value: 1.0 },
    uEdgeEnhance: { value: 1.0 },
    uSmoothBlend: { value: 0.0 },
    uSubmerged: { value: 0.0 },
    uDepthFactor: { value: 0.0 },
    uTime: { value: 0.0 },
    uDaylight: { value: 1.0 },
    uTwilight: { value: 0.0 },
    uAshFactor: { value: 0.0 },
    uVignette: { value: 0.19 },
    uSaturation: { value: 1.12 },
    uContrast: { value: 1.07 },
    uBlurVel: { value: new THREE.Vector2(0, 0) },
    uRadialBlur: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uTexelSize;
    uniform float uSharpness;
    uniform float uEdgeEnhance;
    uniform float uSmoothBlend;
    uniform float uSubmerged;
    uniform float uDepthFactor;
    uniform float uTime;
    uniform float uDaylight;
    uniform float uTwilight;
    uniform float uAshFactor;
    uniform float uVignette;
    uniform float uSaturation;
    uniform float uContrast;
    uniform vec2 uBlurVel;
    uniform float uRadialBlur;
    varying vec2 vUv;

    void main() {
      vec2 uv = vUv;
      if (uSubmerged > 0.001) {
        float wave = sin(uv.y * 26.0 + uTime * 2.8) * cos(uv.x * 18.0 - uTime * 1.9);
        uv += vec2(wave, sin(uv.x * 22.0 + uTime * 2.3)) * (0.0026 * uSubmerged);
        uv = clamp(uv, 0.001, 0.999);
      }

      // 0. Velocity-Driven Camera Turn & Sprint Radial Motion Blur (strictly bypassed when stationary)
      vec2 fromCenter = uv - vec2(0.5);
      float radialDist = length(fromCenter);
      vec2 blurStep = uBlurVel + fromCenter * (uRadialBlur * smoothstep(0.18, 0.85, radialDist));
      float blurLen = length(blurStep);
      vec4 texel;
      if (blurLen > 0.0005 && uSubmerged < 0.25) {
        vec2 clampedStep = blurStep * (min(blurLen, 0.024) / max(blurLen, 0.0001));
        vec3 acc = texture2D(tDiffuse, uv).rgb * 0.28;
        acc += texture2D(tDiffuse, clamp(uv - clampedStep * 0.33, 0.001, 0.999)).rgb * 0.16;
        acc += texture2D(tDiffuse, clamp(uv + clampedStep * 0.33, 0.001, 0.999)).rgb * 0.16;
        acc += texture2D(tDiffuse, clamp(uv - clampedStep * 0.67, 0.001, 0.999)).rgb * 0.12;
        acc += texture2D(tDiffuse, clamp(uv + clampedStep * 0.67, 0.001, 0.999)).rgb * 0.12;
        acc += texture2D(tDiffuse, clamp(uv - clampedStep, 0.001, 0.999)).rgb * 0.08;
        acc += texture2D(tDiffuse, clamp(uv + clampedStep, 0.001, 0.999)).rgb * 0.08;
        texel = vec4(acc, 1.0);
      } else {
        texel = texture2D(tDiffuse, uv);
      }
      vec3 col = max(vec3(0.0), texel.rgb);

      // 1. Filmic Color Grading (applied cleanly in linear HDR space before OutputPass tone-mapping)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowMask = 1.0 - smoothstep(0.02, 0.38, luma);
      float highlightMask = smoothstep(0.32, 1.15, luma);

      // Adaptive split-toning: cool azure/indigo shadows + warm golden highlights
      vec3 coolShadow = mix(vec3(0.94, 0.97, 1.07), vec3(0.98, 0.92, 0.96), uAshFactor);
      vec3 warmHighlight = mix(
        mix(vec3(1.03, 1.02, 1.06), vec3(1.06, 1.01, 0.93), uDaylight),
        vec3(1.12, 0.94, 0.80),
        max(uTwilight * 0.85, uAshFactor * 0.6)
      );
      col *= mix(vec3(1.0), coolShadow, shadowMask * 0.42);
      col *= mix(vec3(1.0), warmHighlight, highlightMask * 0.48);

      // Gentle linear S-curve contrast around mid-grey pivot (0.18)
      col = max(vec3(0.0), 0.18 * pow(max(col / 0.18, vec3(0.0001)), vec3(uContrast)));

      // Smart vibrance (boosts muted greens, golds & blues without clipping skin or bright sky)
      float maxC = max(col.r, max(col.g, col.b));
      float minC = min(col.r, min(col.g, col.b));
      float sat = maxC - minC;
      float vibBoost = (uSaturation - 1.0) * (1.0 - clamp(sat * 0.8, 0.0, 0.85));
      float gLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = max(vec3(0.0), mix(vec3(gLuma), col, 1.0 + vibBoost));

      // Feather-light cinematic optical vignette
      float distCenter = length(vUv - vec2(0.5));
      float vig = smoothstep(0.42, 1.02, distCenter);
      col *= mix(1.0, 1.0 - uVignette, vig);

      // 2. Underwater absorption, caustics & scatter when submerged
      if (uSubmerged > 0.001) {
        vec3 absorption = mix(vec3(1.0), vec3(0.30, 0.68, 0.96), uSubmerged);
        vec3 tinted = col * absorption;
        vec3 shallowWater = vec3(0.06, 0.36, 0.60) * mix(0.28, 1.0, uDaylight);
        vec3 deepWater = vec3(0.02, 0.15, 0.34) * mix(0.28, 1.0, uDaylight);
        vec3 waterCol = mix(shallowWater, deepWater, uDepthFactor);

        float causticA = sin(vUv.x * 16.0 + uTime * 1.6 + sin(vUv.y * 8.0 + uTime));
        float causticB = cos(vUv.x * 23.0 - uTime * 1.2 + vUv.y * 11.0);
        float caustic = pow(max(0.0, causticA * causticB), 3.0) * (1.0 - vUv.y * 0.85) * (1.0 - uDepthFactor * 0.65);
        vec3 causticCol = mix(vec3(0.18, 0.44, 0.74), vec3(0.30, 0.76, 1.0), uDaylight);

        float scatterMix = uSubmerged * (0.32 + 0.28 * uDepthFactor);
        col = mix(tinted, waterCol, scatterMix) + causticCol * (caustic * 0.24 * uSubmerged);
        col = mix(col, deepWater * 0.68, vig * 0.50 * uSubmerged);
      }

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

/**
 * Generates a true HDR floating-point starlit moonlight equirectangular environment map
 * for physically-grounded night reflections on metals, marble, armor & river water.
 */
export function generateProceduralNightHdriEnvironment(
  renderer: THREE.WebGLRenderer,
  options?: { isMobile?: boolean }
): THREE.WebGLRenderTarget | null {
  const isWebGL2 = renderer.capabilities.isWebGL2;
  const width = options?.isMobile ? 256 : 512;
  const height = options?.isMobile ? 128 : 256;

  const moonDir = new THREE.Vector3(-0.56, 0.52, 0.64).normalize();
  const milkyAxis = new THREE.Vector3(0.42, 0.35, -0.84).normalize();
  const dir = new THREE.Vector3();

  const evalNightRadiance = (
    u: number,
    v: number,
    out: [number, number, number]
  ): void => {
    const phi = (u - 0.5) * Math.PI * 2.0;
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    dir.set(sinT * Math.cos(phi), cosT, sinT * Math.sin(phi));

    const y = dir.y;
    let r = 0;
    let g = 0;
    let b = 0;

    if (y >= 0) {
      const hT = Math.pow(1.0 - Math.min(1.0, y), 3.0);
      // Deep cosmic indigo zenith -> twilight sapphire horizon
      r = 0.014 + hT * 0.085;
      g = 0.028 + hT * 0.13;
      b = 0.095 + hT * 0.25;

      // Subtle tilted Milky Way luminous star band
      const bandDist = Math.abs(dir.dot(milkyAxis));
      const milky = Math.exp(-bandDist * bandDist * 26.0) * THREE.MathUtils.smoothstep(y, 0.05, 0.32);
      const nebRipple = 0.72 + 0.28 * Math.sin(phi * 11.0 + y * 14.0);
      r += milky * 0.095 * nebRipple;
      g += milky * 0.125 * nebRipple;
      b += milky * 0.22 * nebRipple;

      // Deterministic star cluster pinpoint glints in HDR
      const hash = Math.sin(u * 412.3 + v * 731.9) * 43758.5453;
      const frac = hash - Math.floor(hash);
      if (frac > 0.9965 && y > 0.08) {
        const starPow = (frac - 0.9965) / 0.0035;
        r += starPow * 2.2;
        g += starPow * 2.3;
        b += starPow * 2.8;
      }

      // Bright HDR Silver Full-Moon specular disc & soft corona
      const moonDot = Math.max(0.0, dir.dot(moonDir));
      const moonDisc = Math.pow(moonDot, 520.0) * 10.5;
      const moonCorona = Math.pow(moonDot, 36.0) * 1.45;
      const moonHalo = Math.pow(moonDot, 5.5) * 0.45;
      r += moonDisc * 0.88 + moonCorona * 0.72 + moonHalo * 0.42;
      g += moonDisc * 0.94 + moonCorona * 0.84 + moonHalo * 0.56;
      b += moonDisc * 1.05 + moonCorona * 1.05 + moonHalo * 0.92;
    } else {
      // Faint warm amber Ayodhya diya/torch city glow reflecting up from the lower horizon
      const gT = Math.min(1.0, -y);
      const torchRim = Math.exp(-gT * 7.5);
      r = 0.032 * (1.0 - gT * 0.45) + torchRim * 0.34;
      g = 0.035 * (1.0 - gT * 0.45) + torchRim * 0.19;
      b = 0.068 * (1.0 - gT * 0.45) + torchRim * 0.08;
    }

    out[0] = Math.max(0.0, r);
    out[1] = Math.max(0.0, g);
    out[2] = Math.max(0.0, b);
  };

  let eqTex: THREE.Texture | null = null;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  try {
    if (isWebGL2) {
      const data = new Uint16Array(width * height * 4);
      const rgb: [number, number, number] = [0, 0, 0];
      const oneHalf = THREE.DataUtils.toHalfFloat(1.0);
      let idx = 0;
      for (let j = 0; j < height; j++) {
        const v = 1.0 - (j + 0.5) / height;
        for (let i = 0; i < width; i++) {
          const u = (i + 0.5) / width;
          evalNightRadiance(u, v, rgb);
          data[idx++] = THREE.DataUtils.toHalfFloat(Math.min(14.0, rgb[0]));
          data[idx++] = THREE.DataUtils.toHalfFloat(Math.min(14.0, rgb[1]));
          data[idx++] = THREE.DataUtils.toHalfFloat(Math.min(14.0, rgb[2]));
          data[idx++] = oneHalf;
        }
      }
      const hdrTex = new THREE.DataTexture(
        data,
        width,
        height,
        THREE.RGBAFormat,
        THREE.HalfFloatType
      );
      hdrTex.mapping = THREE.EquirectangularReflectionMapping;
      hdrTex.colorSpace = THREE.LinearSRGBColorSpace;
      hdrTex.magFilter = THREE.LinearFilter;
      hdrTex.minFilter = THREE.LinearFilter;
      hdrTex.generateMipmaps = false;
      hdrTex.needsUpdate = true;
      eqTex = hdrTex;
    } else {
      throw new Error('Night HDRI fallback on WebGL1');
    }
    const envTarget = pmrem.fromEquirectangular(eqTex);
    eqTex.dispose();
    pmrem.dispose();
    return envTarget;
  } catch {
    eqTex?.dispose();
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0.0, '#070f28');
      grad.addColorStop(0.38, '#173060');
      grad.addColorStop(0.50, '#2a4375');
      grad.addColorStop(0.56, '#4d321c');
      grad.addColorStop(1.0, '#0a1020');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 128);
      const moonGrad = ctx.createRadialGradient(84, 34, 2, 84, 34, 42);
      moonGrad.addColorStop(0.0, 'rgba(235, 244, 255, 1.0)');
      moonGrad.addColorStop(0.35, 'rgba(155, 195, 255, 0.52)');
      moonGrad.addColorStop(1.0, 'rgba(80, 120, 210, 0.0)');
      ctx.fillStyle = moonGrad;
      ctx.fillRect(36, 0, 96, 84);
    }
    const fallbackTex = new THREE.CanvasTexture(c);
    fallbackTex.colorSpace = THREE.SRGBColorSpace;
    fallbackTex.mapping = THREE.EquirectangularReflectionMapping;
    fallbackTex.needsUpdate = true;
    const envTarget = pmrem.fromEquirectangular(fallbackTex);
    fallbackTex.dispose();
    c.width = 0;
    c.height = 0;
    pmrem.dispose();
    return envTarget;
  }
}

export interface SacredEmissiveMaps {
  templeJaliEmissive: THREE.CanvasTexture;
  lanternGlowEmissive: THREE.CanvasTexture;
  magmaRuneEmissive: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates crisp procedural emissiveMap textures for palace arched windows/diya rows,
 * glowing street lantern glass lattices, and molten Demon Village basalt veins.
 */
export function createSacredEmissiveMaps(): SacredEmissiveMaps {
  // 1. Temple Jali Lattice & Diya Window Emissive Map
  const tCanvas = document.createElement('canvas');
  tCanvas.width = 256;
  tCanvas.height = 256;
  const tCtx = tCanvas.getContext('2d');
  if (tCtx) {
    tCtx.fillStyle = '#000000';
    tCtx.fillRect(0, 0, 256, 256);
    // Warm glowing arched Mughal/Vedic window rows
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 4; col++) {
        const cx = 32 + col * 64;
        const cy = 62 + row * 124;
        const wg = tCtx.createRadialGradient(cx, cy + 6, 3, cx, cy + 4, 24);
        wg.addColorStop(0.0, '#fff2b0');
        wg.addColorStop(0.45, '#ffaa38');
        wg.addColorStop(1.0, 'rgba(0,0,0,0)');
        tCtx.fillStyle = wg;
        tCtx.beginPath();
        tCtx.arc(cx, cy - 2, 16, Math.PI, 0, false);
        tCtx.lineTo(cx + 16, cy + 28);
        tCtx.lineTo(cx - 16, cy + 28);
        tCtx.closePath();
        tCtx.fill();

        // Carved sandstone lattice mullions
        tCtx.strokeStyle = '#000000';
        tCtx.lineWidth = 2.5;
        tCtx.beginPath();
        tCtx.moveTo(cx, cy - 18);
        tCtx.lineTo(cx, cy + 28);
        tCtx.moveTo(cx - 16, cy + 8);
        tCtx.lineTo(cx + 16, cy + 8);
        tCtx.stroke();
      }
      // Glowing miniature diya flame strip along cornice ledge
      for (let d = 0; d < 16; d++) {
        const dx = 8 + d * 16;
        const dy = 104 + row * 124;
        const dg = tCtx.createRadialGradient(dx, dy, 0.5, dx, dy, 5.5);
        dg.addColorStop(0.0, '#fff6cc');
        dg.addColorStop(0.5, '#ff8e1a');
        dg.addColorStop(1.0, 'rgba(0,0,0,0)');
        tCtx.fillStyle = dg;
        tCtx.fillRect(dx - 6, dy - 6, 12, 12);
      }
    }
  }
  const templeJaliEmissive = new THREE.CanvasTexture(tCanvas);
  templeJaliEmissive.colorSpace = THREE.SRGBColorSpace;
  templeJaliEmissive.wrapS = THREE.RepeatWrapping;
  templeJaliEmissive.wrapT = THREE.RepeatWrapping;
  templeJaliEmissive.needsUpdate = true;

  // 2. Street Lantern Filigree Glass Lattice Emissive Map
  const lCanvas = document.createElement('canvas');
  lCanvas.width = 128;
  lCanvas.height = 128;
  const lCtx = lCanvas.getContext('2d');
  if (lCtx) {
    const lg = lCtx.createRadialGradient(64, 64, 6, 64, 64, 64);
    lg.addColorStop(0.0, '#fff9d6');
    lg.addColorStop(0.55, '#ffb444');
    lg.addColorStop(1.0, '#d85c10');
    lCtx.fillStyle = lg;
    lCtx.fillRect(0, 0, 128, 128);
    lCtx.strokeStyle = 'rgba(20, 10, 4, 0.85)';
    lCtx.lineWidth = 4;
    for (let i = -128; i < 256; i += 24) {
      lCtx.beginPath();
      lCtx.moveTo(i, 0);
      lCtx.lineTo(i + 128, 128);
      lCtx.moveTo(i + 128, 0);
      lCtx.lineTo(i, 128);
      lCtx.stroke();
    }
  }
  const lanternGlowEmissive = new THREE.CanvasTexture(lCanvas);
  lanternGlowEmissive.colorSpace = THREE.SRGBColorSpace;
  lanternGlowEmissive.wrapS = THREE.RepeatWrapping;
  lanternGlowEmissive.wrapT = THREE.RepeatWrapping;
  lanternGlowEmissive.needsUpdate = true;

  // 3. Molten Magma & Runic Basalt Vein Emissive Map
  const mCanvas = document.createElement('canvas');
  mCanvas.width = 256;
  mCanvas.height = 256;
  const mCtx = mCanvas.getContext('2d');
  if (mCtx) {
    mCtx.fillStyle = '#000000';
    mCtx.fillRect(0, 0, 256, 256);
    mCtx.strokeStyle = '#ff4810';
    mCtx.lineWidth = 5;
    mCtx.shadowColor = '#ff8822';
    mCtx.shadowBlur = 10;
    const paths = [
      [[0, 40], [64, 72], [118, 46], [190, 95], [256, 62]],
      [[0, 178], [72, 152], [134, 198], [210, 168], [256, 190]],
      [[64, 72], [90, 128], [134, 198]],
      [[190, 95], [170, 146], [210, 168]],
    ];
    for (const pts of paths) {
      mCtx.beginPath();
      mCtx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        mCtx.lineTo(pts[i][0], pts[i][1]);
      }
      mCtx.stroke();
    }
    mCtx.strokeStyle = '#ffdf78';
    mCtx.lineWidth = 1.6;
    for (const pts of paths) {
      mCtx.beginPath();
      mCtx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        mCtx.lineTo(pts[i][0], pts[i][1]);
      }
      mCtx.stroke();
    }
  }
  const magmaRuneEmissive = new THREE.CanvasTexture(mCanvas);
  magmaRuneEmissive.colorSpace = THREE.SRGBColorSpace;
  magmaRuneEmissive.wrapS = THREE.RepeatWrapping;
  magmaRuneEmissive.wrapT = THREE.RepeatWrapping;
  magmaRuneEmissive.needsUpdate = true;

  return {
    templeJaliEmissive,
    lanternGlowEmissive,
    magmaRuneEmissive,
    dispose() {
      templeJaliEmissive.dispose();
      lanternGlowEmissive.dispose();
      magmaRuneEmissive.dispose();
    },
  };
}

export interface DenseWorldInstancingSystem {
  group: THREE.Group;
  update: (elapsed: number, nightFactor: number) => void;
  dispose: () => void;
}

/**
 * Dense GPU-Instanced Sacred Flora, Lotus Sanctuary, Glowing Ghat Diyas & Smooth River Cobbles.
 * All rendered via THREE.InstancedMesh with GPU vertex-shader sway/bob & per-instance tinting.
 */
export function createDenseWorldInstancing(
  scene: THREE.Scene,
  config: {
    groundHeightAt: (x: number, z: number) => number;
    riverCenterX: (z: number) => number;
    riverHalfWidth: (z: number) => number;
    riverSurfaceY: number;
    isInRiverWater: (x: number, z: number) => boolean;
    bridgeZList: readonly number[];
    sandstoneMap?: THREE.Texture | null;
    sandstoneNormal?: THREE.Texture | null;
    emissiveMaps: SacredEmissiveMaps;
  }
): DenseWorldInstancingSystem {
  const group = new THREE.Group();
  group.name = 'DenseGpuInstancedEcosystem';
  const disposables: Array<{ dispose: () => void }> = [];

  let seed = 88241;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  const uTime = { value: 0 };
  const uNight = { value: 0 };

  // 1. GPU-Instanced Floating Lotus Pads & High-Poly Lotus Blooms on Sarayu River Edges
  const padGeo = new THREE.CylinderGeometry(0.46, 0.42, 0.04, 24, 1, false, 0.25, Math.PI * 1.88);
  const padMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b8c3e,
    roughness: 0.42,
    metalness: 0.02,
    clearcoat: 0.48,
    clearcoatRoughness: 0.24,
  });
  padMat.onBeforeCompile = (shader) => {
    shader.uniforms.uLotusTime = uTime;
    shader.vertexShader =
      `uniform float uLotusTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec4 instWorld = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        transformed.y += sin(uLotusTime * 1.5 + instWorld.x * 0.45 + instWorld.z * 0.35) * 0.045;
        `
      );
  };
  padMat.customProgramCacheKey = () => 'instanced-lotus-pad-v1';

  // High-poly sculpted lotus blossom using LatheGeometry (28 radial segs)
  const lotusProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.18, 0.04),
    new THREE.Vector2(0.32, 0.16),
    new THREE.Vector2(0.24, 0.26),
    new THREE.Vector2(0.08, 0.22),
    new THREE.Vector2(0.0, 0.12),
  ];
  const bloomGeo = new THREE.LatheGeometry(lotusProfile, 28);
  const bloomMat = new THREE.MeshPhysicalMaterial({
    color: 0xffa8c8,
    roughness: 0.38,
    metalness: 0.0,
    sheen: 0.65,
    sheenColor: new THREE.Color(0xffe6f2),
    emissive: new THREE.Color(0xff98c4),
    emissiveIntensity: 0.14,
  });
  bloomMat.onBeforeCompile = (shader) => {
    shader.uniforms.uLotusTime = uTime;
    shader.vertexShader =
      `uniform float uLotusTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec4 instWorldB = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        transformed.y += sin(uLotusTime * 1.5 + instWorldB.x * 0.45 + instWorldB.z * 0.35) * 0.045;
        `
      );
  };
  bloomMat.customProgramCacheKey = () => 'instanced-lotus-bloom-v1';

  const padCount = 190;
  const bloomCount = 95;
  const padInst = new THREE.InstancedMesh(padGeo, padMat, padCount);
  const bloomInst = new THREE.InstancedMesh(bloomGeo, bloomMat, bloomCount);
  padInst.receiveShadow = true;
  bloomInst.receiveShadow = true;

  let bIdx = 0;
  for (let i = 0; i < padCount; i++) {
    const wz = -140 + rand() * 380;
    const rc = config.riverCenterX(wz);
    const rw = config.riverHalfWidth(wz);
    const side = rand() < 0.5 ? -1 : 1;
    const wx = rc + side * (rw * (0.58 + rand() * 0.36));
    const scale = 0.72 + rand() * 0.75;
    dummy.position.set(wx, config.riverSurfaceY + 0.03, wz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(scale, 1.0, scale);
    dummy.updateMatrix();
    padInst.setMatrixAt(i, dummy.matrix);
    col.setHSL(0.30 + rand() * 0.06, 0.48 + rand() * 0.14, 0.30 + rand() * 0.12);
    padInst.setColorAt(i, col);

    if (bIdx < bloomCount && i % 2 === 0) {
      dummy.position.set(wx, config.riverSurfaceY + 0.045, wz);
      dummy.scale.setScalar(scale * 0.92);
      dummy.updateMatrix();
      bloomInst.setMatrixAt(bIdx, dummy.matrix);
      col.setHex(rand() < 0.7 ? 0xffa6ca : 0xfff0f5);
      bloomInst.setColorAt(bIdx, col);
      bIdx++;
    }
  }
  padInst.instanceMatrix.needsUpdate = true;
  if (padInst.instanceColor) padInst.instanceColor.needsUpdate = true;
  padInst.computeBoundingSphere();
  bloomInst.instanceMatrix.needsUpdate = true;
  if (bloomInst.instanceColor) bloomInst.instanceColor.needsUpdate = true;
  bloomInst.computeBoundingSphere();
  group.add(padInst, bloomInst);
  disposables.push(padGeo, padMat, bloomGeo, bloomMat);

  // 2. GPU-Instanced Sculpted Brass/Clay Ghat Diyas along Riverbanks (glowing emissive flame tips!)
  const diyaProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.32, 0.11),
    new THREE.Vector2(0.26, 0.15),
    new THREE.Vector2(0.16, 0.08),
    new THREE.Vector2(0.0, 0.07),
  ];
  const diyaGeo = new THREE.LatheGeometry(diyaProfile, 24);
  const diyaMat = new THREE.MeshStandardMaterial({
    color: 0xd49b4b,
    roughness: 0.32,
    metalness: 0.72,
    normalMap: config.sandstoneNormal ?? null,
    emissive: new THREE.Color(0x5c2e08),
    emissiveIntensity: 0.25,
  });
  const flameGeo = new THREE.SphereGeometry(0.12, 16, 12);
  flameGeo.scale(0.85, 1.85, 0.85);
  const flameMat = new THREE.MeshStandardMaterial({
    color: 0xffe49c,
    emissive: new THREE.Color(0xff9c2a),
    emissiveMap: config.emissiveMaps.lanternGlowEmissive,
    emissiveIntensity: 1.4,
    roughness: 0.15,
  });

  const diyaCount = 136;
  const diyaInst = new THREE.InstancedMesh(diyaGeo, diyaMat, diyaCount);
  const diyaFlameInst = new THREE.InstancedMesh(flameGeo, flameMat, diyaCount);
  for (let i = 0; i < diyaCount; i++) {
    const pairIdx = Math.floor(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const wz = -135 + pairIdx * 5.2;
    const rc = config.riverCenterX(wz);
    const rw = config.riverHalfWidth(wz);
    const wx = rc + side * (rw + 1.85 + Math.sin(pairIdx * 0.7) * 0.55);
    const wy = Math.max(config.riverSurfaceY + 0.18, config.groundHeightAt(wx, wz));
    dummy.position.set(wx, wy, wz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.95 + rand() * 0.35);
    dummy.updateMatrix();
    diyaInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(wx, wy + 0.24, wz);
    dummy.scale.setScalar(0.85 + rand() * 0.45);
    dummy.updateMatrix();
    diyaFlameInst.setMatrixAt(i, dummy.matrix);
  }
  diyaInst.instanceMatrix.needsUpdate = true;
  diyaInst.computeBoundingSphere();
  diyaFlameInst.instanceMatrix.needsUpdate = true;
  diyaFlameInst.computeBoundingSphere();
  group.add(diyaInst, diyaFlameInst);
  disposables.push(diyaGeo, diyaMat, flameGeo, flameMat);

  // 3. GPU-Instanced Swaying Wildflower & Meadow Grass Clumps (420 instances, wind vertex shader!)
  const bladeGeo = new THREE.ConeGeometry(0.14, 0.78, 5);
  bladeGeo.translate(0, 0.39, 0);
  const meadowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.76,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  meadowMat.onBeforeCompile = (shader) => {
    shader.uniforms.uMeadowTime = uTime;
    shader.vertexShader =
      `uniform float uMeadowTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec4 iOrigin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sway = (transformed.y * transformed.y) * 0.38;
        transformed.x += sin(uMeadowTime * 2.1 + iOrigin.x * 0.35 + iOrigin.z * 0.25) * sway;
        transformed.z += cos(uMeadowTime * 1.7 + iOrigin.z * 0.32) * sway * 0.7;
        `
      );
  };
  meadowMat.customProgramCacheKey = () => 'instanced-meadow-wind-v1';

  const meadowCount = 420;
  const meadowInst = new THREE.InstancedMesh(bladeGeo, meadowMat, meadowCount);
  meadowInst.receiveShadow = true;
  let placed = 0;
  for (let tries = 0; tries < 1400 && placed < meadowCount; tries++) {
    const ang = rand() * Math.PI * 2;
    const dist = 22 + rand() * 145;
    const wx = Math.cos(ang) * dist;
    const wz = Math.sin(ang) * dist - 10;
    if (config.isInRiverWater(wx, wz)) continue;
    const wy = config.groundHeightAt(wx, wz);
    if (wy < -0.25 || wy > 22) continue;
    let onBridge = false;
    for (let b = 0; b < config.bridgeZList.length; b++) {
      if (Math.abs(wz - config.bridgeZList[b]) < 8.5) {
        onBridge = true;
        break;
      }
    }
    if (onBridge) continue;
    dummy.position.set(wx, wy - 0.02, wz);
    dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
    const s = 0.75 + rand() * 0.95;
    dummy.scale.set(s * 1.15, s, s * 1.15);
    dummy.updateMatrix();
    meadowInst.setMatrixAt(placed, dummy.matrix);
    // Mix verdant emerald blades with occasional marigold/golden wildflower tips
    if (rand() < 0.22) {
      col.setHex(rand() < 0.5 ? 0xffb834 : 0xff7b42);
    } else {
      col.setHSL(0.24 + rand() * 0.08, 0.45 + rand() * 0.2, 0.34 + rand() * 0.16);
    }
    meadowInst.setColorAt(placed, col);
    placed++;
  }
  meadowInst.count = placed;
  meadowInst.instanceMatrix.needsUpdate = true;
  if (meadowInst.instanceColor) meadowInst.instanceColor.needsUpdate = true;
  meadowInst.computeBoundingSphere();
  group.add(meadowInst);
  disposables.push(bladeGeo, meadowMat);

  // 4. GPU-Instanced Smooth High-Poly Beveled River Shoreline Cobbles
  const cobbleGeo = new THREE.IcosahedronGeometry(0.65, 2); // Smooth high-poly subdivided boulder
  cobbleGeo.scale(1.25, 0.56, 1.0);
  const cobbleMat = new THREE.MeshStandardMaterial({
    map: config.sandstoneMap ?? null,
    normalMap: config.sandstoneNormal ?? null,
    color: 0xaa9c86,
    roughness: 0.62,
    metalness: 0.04,
  });
  const cobbleCount = 160;
  const cobbleInst = new THREE.InstancedMesh(cobbleGeo, cobbleMat, cobbleCount);
  cobbleInst.castShadow = false;
  cobbleInst.receiveShadow = true;
  for (let i = 0; i < cobbleCount; i++) {
    const wz = -148 + rand() * 340;
    const rc = config.riverCenterX(wz);
    const rw = config.riverHalfWidth(wz);
    const side = i % 2 === 0 ? -1 : 1;
    const wx = rc + side * (rw + 0.6 + rand() * 2.8);
    const wy = config.groundHeightAt(wx, wz);
    dummy.position.set(wx, wy + 0.05, wz);
    dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    const s = 0.45 + rand() * 1.15;
    dummy.scale.set(s * (0.85 + rand() * 0.4), s * 0.65, s * (0.85 + rand() * 0.4));
    dummy.updateMatrix();
    cobbleInst.setMatrixAt(i, dummy.matrix);
    col.setHSL(0.08 + rand() * 0.04, 0.14 + rand() * 0.08, 0.48 + rand() * 0.18);
    cobbleInst.setColorAt(i, col);
  }
  cobbleInst.instanceMatrix.needsUpdate = true;
  if (cobbleInst.instanceColor) cobbleInst.instanceColor.needsUpdate = true;
  cobbleInst.computeBoundingSphere();
  group.add(cobbleInst);
  disposables.push(cobbleGeo, cobbleMat);

  scene.add(group);

  return {
    group,
    update(elapsed: number, nightFactor: number) {
      uTime.value = elapsed;
      uNight.value = nightFactor;
      const pulse = 0.92 + 0.08 * Math.sin(elapsed * 5.2);
      flameMat.emissiveIntensity = THREE.MathUtils.lerp(0.85, 3.6, nightFactor) * pulse;
      diyaMat.emissiveIntensity = THREE.MathUtils.lerp(0.08, 0.55, nightFactor);
      bloomMat.emissiveIntensity = THREE.MathUtils.lerp(0.08, 0.38, nightFactor);
    },
    dispose() {
      for (const d of disposables) d.dispose();
      scene.remove(group);
    },
  };
}

export interface HighPolyBeaconsSystem {
  group: THREE.Group;
  update: (elapsed: number, nightFactor: number) => void;
  dispose: () => void;
}

/**
 * High-Poly Sculpted 48-Segment LatheGeometry Solar Pillar Beacons with tiled PBR texture
 * mapping and glowing crystal emissiveMap finials flanking the central Ayodhya plaza.
 */
export function createHighPolyTempleBeacons(
  scene: THREE.Scene,
  config: {
    groundHeightAt: (x: number, z: number) => number;
    sandstoneMap?: THREE.Texture | null;
    sandstoneNormal?: THREE.Texture | null;
    armorMetal?: THREE.Texture | null;
    armorNormal?: THREE.Texture | null;
    emissiveMaps: SacredEmissiveMaps;
    positions: Array<{ x: number; z: number }>;
  }
): HighPolyBeaconsSystem {
  const group = new THREE.Group();
  group.name = 'HighPolySolarBeacons';

  const baseProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.05, 0.0),
    new THREE.Vector2(1.05, 0.24),
    new THREE.Vector2(0.88, 0.34),
    new THREE.Vector2(0.94, 0.48),
    new THREE.Vector2(0.68, 0.68),
    new THREE.Vector2(0.56, 0.92),
    new THREE.Vector2(0.46, 3.6),
    new THREE.Vector2(0.66, 3.92),
    new THREE.Vector2(0.78, 4.18),
    new THREE.Vector2(0.52, 4.42),
    new THREE.Vector2(0.28, 4.55),
    new THREE.Vector2(0.0, 4.55),
  ];
  const pillarGeo = new THREE.LatheGeometry(baseProfile, 48); // Smooth high-poly 48 radial segments
  pillarGeo.computeVertexNormals();

  const collarGeo = new THREE.TorusGeometry(0.52, 0.075, 18, 48);
  const orbGeo = new THREE.SphereGeometry(0.42, 36, 28);
  const haloGeo = new THREE.TorusGeometry(0.62, 0.04, 14, 48);

  const stoneMat = new THREE.MeshPhysicalMaterial({
    map: config.sandstoneMap ?? null,
    normalMap: config.sandstoneNormal ?? null,
    normalScale: new THREE.Vector2(0.65, 0.65),
    color: 0xe9cfa0,
    roughness: 0.56,
    metalness: 0.05,
    clearcoat: 0.14,
    clearcoatRoughness: 0.48,
    emissive: new THREE.Color(0xffad42),
    emissiveMap: config.emissiveMaps.templeJaliEmissive,
    emissiveIntensity: 0.12,
  });

  const goldMat = new THREE.MeshPhysicalMaterial({
    map: config.armorMetal ?? null,
    normalMap: config.armorNormal ?? null,
    color: 0xf4c552,
    roughness: 0.18,
    metalness: 0.94,
    clearcoat: 0.55,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.45,
  });

  const orbMat = new THREE.MeshPhysicalMaterial({
    color: 0xffefc0,
    emissive: new THREE.Color(0xff9e2c),
    emissiveMap: config.emissiveMaps.lanternGlowEmissive,
    emissiveIntensity: 1.25,
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const rings: THREE.Mesh[] = [];
  for (let i = 0; i < config.positions.length; i++) {
    const pos = config.positions[i];
    const beacon = new THREE.Group();
    beacon.position.set(pos.x, config.groundHeightAt(pos.x, pos.z), pos.z);

    const colMesh = new THREE.Mesh(pillarGeo, stoneMat);
    colMesh.castShadow = true;
    colMesh.receiveShadow = true;
    beacon.add(colMesh);

    const ringLow = new THREE.Mesh(collarGeo, goldMat);
    ringLow.rotation.x = Math.PI / 2;
    ringLow.position.y = 0.95;
    beacon.add(ringLow);

    const ringHigh = new THREE.Mesh(collarGeo, goldMat);
    ringHigh.rotation.x = Math.PI / 2;
    ringHigh.position.y = 3.55;
    ringHigh.scale.setScalar(0.92);
    beacon.add(ringHigh);

    const orb = new THREE.Mesh(orbGeo, orbMat);
    orb.position.y = 5.05;
    beacon.add(orb);

    const halo = new THREE.Mesh(haloGeo, goldMat);
    halo.position.y = 5.05;
    beacon.add(halo);
    rings.push(halo);

    group.add(beacon);
  }

  scene.add(group);

  return {
    group,
    update(elapsed: number, nightFactor: number) {
      for (let i = 0; i < rings.length; i++) {
        rings[i].rotation.y = elapsed * 0.65 + i * 0.9;
        rings[i].rotation.x = Math.PI * 0.32 + Math.sin(elapsed * 0.9 + i) * 0.28;
      }
      const pulse = 0.92 + 0.08 * Math.sin(elapsed * 2.8);
      stoneMat.emissiveIntensity = THREE.MathUtils.lerp(0.06, 0.95, nightFactor);
      orbMat.emissiveIntensity = THREE.MathUtils.lerp(0.85, 3.4, nightFactor) * pulse;
    },
    dispose() {
      pillarGeo.dispose();
      collarGeo.dispose();
      orbGeo.dispose();
      haloGeo.dispose();
      stoneMat.dispose();
      goldMat.dispose();
      orbMat.dispose();
      scene.remove(group);
    },
  };
}

