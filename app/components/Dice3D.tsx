"use client";

import React, { useRef, useMemo, useEffect } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, PresentationControls } from "@react-three/drei";
import * as THREE from "three";

// ─── Canvas texture creation ──────────────────────────────────────────────────

function createDiceFaceTexture(value: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  // Background: radial gradient
  const bgGrad = ctx.createRadialGradient(128, 128, 0, 128, 128, 180);
  bgGrad.addColorStop(0, "#1c1033");
  bgGrad.addColorStop(1, "#0a0a14");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // Orange border glow — rounded rect inset 6px, lineWidth 8
  const inset = 6;
  const radius = 24;
  ctx.strokeStyle = "rgba(232,73,29,0.6)";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(inset, inset, size - inset * 2, size - inset * 2, radius);
  ctx.stroke();

  // Dot positions per face (on 256×256 grid)
  const dotPositions: Record<number, [number, number][]> = {
    1: [[128, 128]],
    2: [[72, 72], [184, 184]],
    3: [[72, 72], [128, 128], [184, 184]],
    4: [[72, 72], [184, 72], [72, 184], [184, 184]],
    5: [[72, 72], [184, 72], [128, 128], [72, 184], [184, 184]],
    6: [[72, 72], [184, 72], [72, 128], [184, 128], [72, 184], [184, 184]],
  };

  const dots = dotPositions[value] || [];
  for (const [x, y] of dots) {
    const dotGrad = ctx.createRadialGradient(x - 4, y - 4, 0, x, y, 20);
    dotGrad.addColorStop(0, "#ffffff");
    dotGrad.addColorStop(0.4, "#ff6b35");
    dotGrad.addColorStop(1, "#e8491d");
    ctx.fillStyle = dotGrad;
    ctx.beginPath();
    ctx.arc(x, y, 20, 0, Math.PI * 2);
    ctx.fill();
  }

  return new THREE.CanvasTexture(canvas);
}

// ─── Face-to-material mapping ─────────────────────────────────────────────────
// Three.js BoxGeometry face order: +X(0), -X(1), +Y(2), -Y(3), +Z(4), -Z(5)
// material[0] (+X): face 2
// material[1] (-X): face 5
// material[2] (+Y): face 3
// material[3] (-Y): face 4
// material[4] (+Z): face 1
// material[5] (-Z): face 6
const FACE_MAP = [2, 5, 3, 4, 1, 6];

// ─── Target rotations to show each face ───────────────────────────────────────
const FACE_ROTATIONS: Record<number, [number, number, number]> = {
  1: [0, 0, 0],
  2: [0, Math.PI / 2, 0],
  3: [Math.PI / 2, 0, 0],
  4: [-Math.PI / 2, 0, 0],
  5: [0, -Math.PI / 2, 0],
  6: [0, Math.PI, 0],
};

// ─── DiceMesh ─────────────────────────────────────────────────────────────────

interface DiceMeshProps {
  result: number | null;
  rolling: boolean;
}

function DiceMesh({ result, rolling }: DiceMeshProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const spinStartRef = useRef<number | null>(null);
  const spinDurationRef = useRef(1.5);
  const baseRotRef = useRef<[number, number, number]>([0, 0, 0]);
  const targetRotRef = useRef<[number, number, number]>([0, 0, 0]);
  const idleTimeRef = useRef(0);
  const settledRef = useRef(false);

  const textures = useMemo(() => {
    return FACE_MAP.map((face) => createDiceFaceTexture(face));
  }, []);

  const materials = useMemo(() => {
    return textures.map(
      (tex) =>
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.2,
          metalness: 0.15,
        })
    );
  }, [textures]);

  // When rolling starts — record start time and compute target
  useEffect(() => {
    if (rolling) {
      const mesh = meshRef.current;
      if (mesh) {
        baseRotRef.current = [mesh.rotation.x, mesh.rotation.y, mesh.rotation.z];
      }
      spinStartRef.current = null; // will be set on first frame
      settledRef.current = false;
    }
  }, [rolling]);

  // When result arrives — compute exact target rotation
  useEffect(() => {
    if (!rolling && result !== null) {
      const base = FACE_ROTATIONS[result] || [0, 0, 0];
      // Add full rotations to keep continuity from current position
      const mesh = meshRef.current;
      if (mesh) {
        const cx = Math.round(mesh.rotation.x / (Math.PI * 2)) * Math.PI * 2;
        const cy = Math.round(mesh.rotation.y / (Math.PI * 2)) * Math.PI * 2;
        const cz = Math.round(mesh.rotation.z / (Math.PI * 2)) * Math.PI * 2;
        targetRotRef.current = [
          cx + base[0],
          cy + base[1],
          cz + base[2],
        ];
      } else {
        targetRotRef.current = base;
      }
      settledRef.current = false;
    }
  }, [rolling, result]);

  useFrame((state, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    if (rolling) {
      // Spin phase
      if (spinStartRef.current === null) {
        spinStartRef.current = state.clock.elapsedTime;
        baseRotRef.current = [mesh.rotation.x, mesh.rotation.y, mesh.rotation.z];
      }
      const elapsed = state.clock.elapsedTime - spinStartRef.current;
      const duration = spinDurationRef.current;
      const progress = Math.min(elapsed / duration, 1);
      // Speed easing: fast start, slow end
      const speed = 1 - progress * progress;
      const spinX = 20 * speed;
      const spinY = 25 * speed;
      const spinZ = 8 * speed;
      mesh.rotation.x = baseRotRef.current[0] + spinX * elapsed;
      mesh.rotation.y = baseRotRef.current[1] + spinY * elapsed;
      mesh.rotation.z = baseRotRef.current[2] + spinZ * elapsed;
    } else if (result !== null) {
      // Settled — interpolate to exact target with tiny bob
      const target = targetRotRef.current;
      if (!settledRef.current) {
        mesh.rotation.x += (target[0] - mesh.rotation.x) * 0.12;
        mesh.rotation.y += (target[1] - mesh.rotation.y) * 0.12;
        mesh.rotation.z += (target[2] - mesh.rotation.z) * 0.12;
        const dist =
          Math.abs(target[0] - mesh.rotation.x) +
          Math.abs(target[1] - mesh.rotation.y) +
          Math.abs(target[2] - mesh.rotation.z);
        if (dist < 0.001) {
          mesh.rotation.x = target[0];
          mesh.rotation.y = target[1];
          mesh.rotation.z = target[2];
          settledRef.current = true;
          idleTimeRef.current = 0;
        }
      } else {
        // Tiny bob
        idleTimeRef.current += delta;
        mesh.rotation.y = target[1] + Math.sin(idleTimeRef.current * 0.8) * 0.03;
      }
    } else {
      // Idle: slow Y rotation
      mesh.rotation.y += delta * 0.4;
    }
  });

  return (
    <mesh ref={meshRef} castShadow receiveShadow material={materials}>
      <boxGeometry args={[2, 2, 2]} />
    </mesh>
  );
}

// ─── Dice3D (exported) ────────────────────────────────────────────────────────

export function Dice3D({
  result,
  rolling,
}: {
  result: number | null;
  rolling: boolean;
}) {
  return (
    <div className="w-full h-full">
      <Canvas
        shadows
        camera={{ position: [0, 0, 5], fov: 50 }}
        gl={{ antialias: true, alpha: true }}
      >
        <ambientLight intensity={0.4} />
        <pointLight position={[5, 5, 5]} intensity={1.5} castShadow />
        <pointLight position={[-5, -3, 3]} intensity={0.5} color="#e8491d" />
        <Environment preset="night" />
        <PresentationControls
          global
          speed={1.5}
          config={{ mass: 1, tension: 170, friction: 26 }}
        >
          <DiceMesh result={result} rolling={rolling} />
        </PresentationControls>
      </Canvas>
    </div>
  );
}
