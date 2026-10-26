// 3D "scanner" visual: a wireframe head of connected points inside a rotating
// cage of rings, a laser plane sweeping top to bottom, and floating video
// frames that flicker red (synthetic) or settle violet (authentic).
import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

const N = 520;
const VIOLET = new THREE.Color("#A78BFA");
const RED = new THREE.Color("#FF4D6D");

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function headPoint(r: () => number): THREE.Vector3 {
  const th = r() * Math.PI * 2, ph = Math.acos(2 * r() - 1);
  let x = Math.sin(ph) * Math.cos(th), y = Math.cos(ph), z = Math.sin(ph) * Math.sin(th) * 0.8;
  if (y < -0.1) x *= 1 - (-y - 0.1) * 0.5;
  z += Math.exp(-(x * x * 25 + (y + 0.05) ** 2 * 18)) * 0.3 * (z > 0 ? 1 : 0);
  return new THREE.Vector3(x * 1.25, y * 1.55, z * 1.3);
}

function Head() {
  const pts = useRef<THREE.Points>(null);
  const lines = useRef<THREE.LineSegments>(null);
  const { pos, seg, base } = useMemo(() => {
    const r = rng(7);
    const v = Array.from({ length: N }, () => headPoint(r));
    const pos = new Float32Array(N * 3);
    v.forEach((p, i) => p.toArray(pos, i * 3));
    const s: number[] = [];
    for (let i = 0; i < N; i++) {
      let c = 0;
      for (let j = i + 1; j < N && c < 3; j++) if (v[i].distanceTo(v[j]) < 0.3) { s.push(...v[i].toArray(), ...v[j].toArray()); c++; }
    }
    return { pos, seg: new Float32Array(s), base: v };
  }, []);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const burst = Math.max(0, Math.sin(t * 1.7)) ** 8;
    const p = pts.current;
    if (p) {
      const a = p.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < N; i++) {
        const k = i % 5 === 0 ? burst * 0.25 * Math.sin(t * 20 + i) : 0;
        a.setXYZ(i, base[i].x + k, base[i].y, base[i].z + k);
      }
      a.needsUpdate = true;
    }
    if (lines.current) (lines.current.material as THREE.LineBasicMaterial).opacity = 0.18 + burst * 0.3;
  });
  return (
    <group>
      <points ref={pts}>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[pos, 3]} /></bufferGeometry>
        <pointsMaterial size={0.04} color="#C4B5FD" transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
      <lineSegments ref={lines}>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[seg, 3]} /></bufferGeometry>
        <lineBasicMaterial color="#8B5CF6" transparent opacity={0.2} depthWrite={false} blending={THREE.AdditiveBlending} />
      </lineSegments>
    </group>
  );
}

function Cage() {
  const g = useRef<THREE.Group>(null);
  useFrame((_, d) => {
    if (!g.current) return;
    const dt = Math.min(d, 0.05);
    g.current.children.forEach((c, i) => { c.rotation.x += dt * (0.3 + i * 0.15); c.rotation.y += dt * (0.2 - i * 0.1); });
  });
  return (
    <group ref={g}>
      {[2.1, 2.35, 2.6].map((r, i) => (
        <mesh key={r} rotation={[i, i * 0.7, 0]}>
          <torusGeometry args={[r, 0.008, 6, 128]} />
          <meshBasicMaterial color="#A78BFA" transparent opacity={0.35 - i * 0.08} />
        </mesh>
      ))}
    </group>
  );
}

function Laser() {
  const m = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!m.current) return;
    const t = clock.getElapsedTime();
    m.current.position.y = 1.8 - ((t * 0.6) % 1) * 3.6;
  });
  return (
    <mesh ref={m} rotation-x={-Math.PI / 2}>
      <circleGeometry args={[1.7, 64]} />
      <meshBasicMaterial color="#C4B5FD" transparent opacity={0.12} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  );
}

function Frames() {
  const g = useRef<THREE.Group>(null);
  const items = useMemo(() => Array.from({ length: 6 }, (_, i) => ({ a: (i / 6) * Math.PI * 2, y: ((i % 3) - 1) * 0.9, fake: i % 2 === 0 })), []);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    g.current?.children.forEach((c, i) => {
      const it = items[i];
      const a = it.a + t * 0.25;
      c.position.set(Math.cos(a) * 3, it.y + Math.sin(t + i) * 0.15, Math.sin(a) * 3);
      c.lookAt(0, c.position.y, 0);
      const mat = (c as THREE.LineSegments).material as THREE.LineBasicMaterial;
      if (it.fake) { const f = Math.sin(t * 12 + i) > 0.3; mat.color.copy(f ? RED : VIOLET); mat.opacity = f ? 0.9 : 0.4; }
      else { mat.color.copy(VIOLET); mat.opacity = 0.6; }
    });
  });
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.7, 0.45)), []);
  return (
    <group ref={g}>
      {items.map((_, i) => (
        <lineSegments key={i} geometry={edges}>
          <lineBasicMaterial transparent color="#A78BFA" />
        </lineSegments>
      ))}
    </group>
  );
}

function Rig() {
  const g = useRef<THREE.Group>(null);
  useFrame(({ pointer }, d) => {
    if (!g.current) return;
    const dt = Math.min(d, 0.05);
    g.current.rotation.y += dt * 0.25;
    const k = 1 - Math.exp(-3 * dt);
    g.current.rotation.x += (pointer.y * -0.2 - g.current.rotation.x) * k;
    g.current.rotation.z += (pointer.x * 0.08 - g.current.rotation.z) * k;
  });
  return <group ref={g}><Head /><Cage /><Laser /><Frames /></group>;
}

export function ScannerScene() {
  return (
    <Canvas camera={{ position: [0, 0.3, 7], fov: 45 }} dpr={[1, 1.75]} gl={{ antialias: true, alpha: true }} style={{ background: "transparent" }}>
      <Rig />
    </Canvas>
  );
}
