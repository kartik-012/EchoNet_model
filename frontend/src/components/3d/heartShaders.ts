export const heartVertexShader = `
  uniform float uTime;
  uniform float uProgress;
  uniform float uPulse;
  uniform float uWave;
  uniform float uShockwave;
  uniform float uShockTime;
  uniform float uHover;
  uniform vec2 uMouse;
  uniform vec2 uVelocity;

  attribute vec3 aRandomPos;
  attribute vec3 aColor;
  attribute float aSize;

  varying vec3 vColor;
  varying float vWaveFactor;
  varying float vShockFactor;
  varying float vDistance;

  void main() {
    // Progress interpolation: 0.0 = swirling tensor cloud, 1.0 = anatomical heart
    float smoothP = smoothstep(0.0, 1.0, uProgress);
    float swirlAngle = (1.0 - smoothP) * 2.8;
    float s = sin(swirlAngle);
    float c = cos(swirlAngle);
    vec3 swirledRandom = vec3(
      aRandomPos.x * c - aRandomPos.z * s,
      aRandomPos.y,
      aRandomPos.x * s + aRandomPos.z * c
    );

    vec3 mixedPos = mix(swirledRandom, position, smoothP);

    // Subtle organic breathing & diastolic micro-drift
    mixedPos.x += sin(uTime * 1.4 + mixedPos.y * 3.0) * 0.008 * smoothP;
    mixedPos.z += cos(uTime * 1.2 + mixedPos.x * 3.0) * 0.008 * smoothP;

    // Anatomical myocardial contraction (lub-dub pulse)
    vec3 contractionCenter = vec3(0.0, -0.25, 0.0);
    vec3 deltaCenter = mixedPos - contractionCenter;
    float radialDist = length(deltaCenter);
    vec3 toCenter = deltaCenter / max(radialDist, 0.0001);
    mixedPos += toCenter * (uPulse * 0.09);

    // Interactive tactile click/tap systolic acoustic shockwave ring
    float ringRadius = uShockTime * 2.6;
    float ringBand = exp(-pow((radialDist - ringRadius) * 4.5, 2.0)) * uShockwave;
    mixedPos += toCenter * (ringBand * 0.14);
    vShockFactor = ringBand;

    // Magnetic pointer repulsion & velocity wake
    vec2 pointerTarget = uMouse * 1.85;
    vec2 pointerDelta = mixedPos.xy - pointerTarget;
    float mouseDist = length(pointerDelta);
    float influence = smoothstep(1.45, 0.0, mouseDist) * (0.35 + uHover * 0.65);
    vec2 repulseDir = pointerDelta / max(mouseDist, 0.001);
    mixedPos.xy += repulseDir * (influence * 0.16) + uVelocity * (influence * 0.12);

    // Acoustic ultrasound scanning beam sweep (apex to base)
    float wavePos = sin(uTime * 1.65 - mixedPos.y * 1.35) * 0.5 + 0.5;
    vWaveFactor = smoothstep(0.84, 1.0, wavePos);

    vec4 mvPosition = modelViewMatrix * vec4(mixedPos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Attenuated particle sizing with depth and acoustic energy
    float sizeFactor = (smoothP * 0.6 + 0.4) * (1.0 + uPulse * 0.18 + ringBand * 0.45);
    gl_PointSize = clamp(aSize * sizeFactor * (325.0 / max(-mvPosition.z, 0.5)), 1.0, 26.0);

    vColor = aColor;
    vDistance = -mvPosition.z;
  }
`;

export const heartFragmentShader = `
  uniform float uPulse;
  uniform float uProgress;
  uniform float uHover;

  varying vec3 vColor;
  varying float vWaveFactor;
  varying float vShockFactor;
  varying float vDistance;

  void main() {
    // Generate smooth luminous spherical particle sprites
    vec2 coord = gl_PointCoord - vec2(0.5);
    float dist = length(coord);
    if (dist > 0.5) discard;

    // Radial Gaussian falloff for soft bioluminescent core
    float alpha = smoothstep(0.5, 0.04, dist);
    float core = smoothstep(0.22, 0.0, dist) * 0.35;

    // Acoustic wave, systolic flash, and interactive shockwave luminescence
    vec3 finalColor = vColor;
    finalColor += vec3(0.32, 0.46, 0.88) * vWaveFactor * (0.55 + uHover * 0.25);
    finalColor += vec3(0.25, 0.10, 0.32) * (uPulse * 0.85);
    finalColor += vec3(0.50, 0.85, 1.00) * vShockFactor * 0.95;
    finalColor += vec3(0.18) * core;

    gl_FragColor = vec4(finalColor, alpha * 0.88);
  }
`;
