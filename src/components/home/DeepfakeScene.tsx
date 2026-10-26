// 3D "anatomy of a deepfake" visual: a procedural point-cloud face split in
// two — the left half is a stable violet mesh (authentic), the right half is a
// glitching red swarm (synthetic). A scan ring sweeps the face.
import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

const COUNT_PER_SIDE = 1400;

// Deterministic RNG so server and client (and re-renders) agree.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Sample points on a face-like surface: sphere squashed on Z, with a nose
// bump, eye sockets and a chin taper.
function sampleFace(rand: () => number): [number, number, number] {
  const theta = rand() * Math.PI * 2;
  const phi = Math.acos(2 * rand() - 1);
  let x = Math.sin(phi) * Math.cos(theta);
  let y = Math.cos(phi);
  let z = Math.sin(phi) * Math.sin(theta);

  // squash depth, taper the chin
  z *= 0.62;
  if (y < -0.2) x *= 1 - (-y - 0.2) * 0.55;

  // nose bump (front is +z)
  const nose = Math.exp(-(x * x * 28 + (y - 0.05) * (y - 0.05) * 22)) * 0.32;
  // eye sockets
  const eyeL = Math.exp(-((x - 0.38) ** 2 * 40 + (y - 0.28) ** 2 * 55)) * 0.14;
  const eyeR = Math.exp(-((x + 0.38) ** 2 * 40 + (y - 0.28) ** 2 * 55)) * 0.14;
  z += nose - eyeL - eyeR;

  const s = 1.6;
  return [x * s, y * s * 1.15, z * s];
}

function buildSide(side: "real" | "fake") {
  const rand = mulberry32(side === "real" ? 42 : 1337);
  const base = new Float32Array(COUNT_PER_SIDE * 3);
  const jitter = new Float32Array(COUNT_PER_SIDE * 3);
  for (let i = 0; i < COUNT_PER_SIDE; i++) {
    let p = sampleFace(rand);
    // keep only this half of the face (split down the nose, x = 0)
    if (side === "real" ? p[0] > 0 : p[0] < 0) { i--; continue; }
    base[i * 3] = p[0];
    base[i * 3 + 1] = p[1];
    base[i * 3 + 2] = p[2];
    jitter[i * 3] = (rand() - 0.5) * 0.5;
    jitter[i * 3 + 1] = (rand() - 0.5) * 0.5;
    jitter[i * 3 + 2] = (rand() - 0.5) * 0.5;
  }
  return { base, jitter };
}

function FaceHalf({ side }: { side: "real" | "fake" }) {
  const ref = useRef<THREE.Points>(null);
  const { base, jitter } = useMemo(() => buildSide(side), [side]);
  const positions = useMemo(() => new Float32Array(base), [base]);

  useFrame(({ clock }) => {
    const pts = ref.current;
    if (!pts) return;
    const t = clock.getElapsedTime();
    const attr = pts.geometry.attributes.position as THREE.BufferAttribute;
    if (side === "fake") {
      // glitch: points flicker away from the surface in bursts
      const burst = Math.max(0, Math.sin(t * 2.3)) ** 6;
      for (let i = 0; i < COUNT_PER_SIDE; i++) {
        const w = burst * (0.4 + 0.6 * Math.sin(t * 9 + i * 0.7));
        attr.array[i * 3] = base[i * 3] + jitter[i * 3] * w;
        attr.array[i * 3 + 1] = base[i * 3 + 1] + jitter[i * 3 + 1] * w;
        attr.array[i * 3 + 2] = base[i * 3 + 2] + jitter[i * 3 + 2] * w;
      }
      attr.needsUpdate = true;
      (pts.material as THREE.PointsMaterial).opacity = 0.65 + burst * 0.35;
    } else {
      // authentic side breathes gently
      pts.rotation.z = Math.sin(t * 0.6) * 0.01;
    }
  });

  return (
    <points ref={ref} key={side}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.035}
        color={side === "real" ? "#C4B5FD" : "#FF4D6D"}
        transparent
        opacity={0.85}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        sizeAttenuation
      />
    </points>
  );
}

function ScanRing() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const t = clock.getElapsedTime();
    m.position.y = Math.sin(t * 0.8) * 1.6;
    (m.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.2 * Math.abs(Math.cos(t * 0.8));
  });
  return (
    <mesh ref={ref} rotation-x={Math.PI / 2}>
      <torusGeometry args={[1.9, 0.012, 8, 96]} />
      <meshBasicMaterial color="#C4B5FD" transparent opacity={0.4} />
    </mesh>
  );
}

function SplitLine() {
  return (
    <mesh position={[0, 0, 0]}>
      <boxGeometry args={[0.006, 3.8, 0.006]} />
      <meshBasicMaterial color="#F0F4FF" transparent opacity={0.35} />
    </mesh>
  );
}

function Rig() {
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock, pointer }, delta) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(delta, 0.05);
    g.rotation.y += dt * 0.25;
    // subtle parallax toward the pointer, frame-rate independent
    const targetX = pointer.y * -0.15;
    g.rotation.x += (targetX - g.rotation.x) * (1 - Math.exp(-3 * dt));
    void clock;
  });
  return (
    <group ref={group}>
      <FaceHalf side="real" />
      <FaceHalf side="fake" />
      <ScanRing />
      <SplitLine />
    </group>
  );
}

export function DeepfakeScene() {
  return (
    <Canvas
      camera={{ position: [0, 0, 5.2], fov: 45 }}
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: true }}
      style={{ background: "transparent" }}
    >
      <ambientLight intensity={0.6} />
      <Rig />
    </Canvas>
  );
}
