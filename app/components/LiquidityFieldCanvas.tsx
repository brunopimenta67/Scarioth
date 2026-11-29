'use client';

import { Canvas, useFrame } from '@react-three/fiber';
import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';

const INSTANCE_COUNT = 220;

interface DustSeed {
  x: number;
  y: number;
  z: number;
  scale: number;
  tone: number;
}

function generateMonochromeSeeds(): DustSeed[] {
  const list: DustSeed[] = [];

  for (let i = 0; i < INSTANCE_COUNT; i += 1) {
    const h1 = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    const f1 = h1 - Math.floor(h1);
    const h2 = Math.sin(i * 93.989 + 19.19) * 24634.6345;
    const f2 = h2 - Math.floor(h2);
    const h3 = Math.sin(i * 41.231 + 11.73) * 19283.4712;
    const f3 = h3 - Math.floor(h3);

    list.push({
      x: (f1 - 0.5) * 22,
      y: (f2 - 0.5) * 14,
      z: (f3 - 0.5) * 8 - 2,
      scale: 0.35 + f1 * 0.85,
      tone: f3,
    });
  }

  return list;
}

interface MonochromeDustFieldProps {
  spreadPulseRef: React.MutableRefObject<number>;
  reducedMotionRef: React.MutableRefObject<boolean>;
}

function MonochromeDustField({
  spreadPulseRef,
  reducedMotionRef,
}: MonochromeDustFieldProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const smoothScroll = useRef(0);
  const smoothPulse = useRef(0);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tempColor = useMemo(() => new THREE.Color(), []);
  const seeds = useMemo(() => generateMonochromeSeeds(), []);

  const geometry = useMemo(() => new THREE.OctahedronGeometry(0.026, 0), []);
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    for (let i = 0; i < seeds.length; i += 1) {
      const s = seeds[i];
      if (!s) continue;

      dummy.position.set(s.x, s.y, s.z);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      if (s.tone > 0.82) {
        tempColor.set('#ffffff');
      } else if (s.tone > 0.4) {
        tempColor.set('#d4d4d8');
      } else {
        tempColor.set('#71717a');
      }
      mesh.setColorAt(i, tempColor);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }, [dummy, seeds, tempColor]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((state, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const dt = Math.min(delta, 0.1);
    const maxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight,
    );
    const targetProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));

    if (reducedMotionRef.current) {
      material.opacity = 0.12;
      state.gl.domElement.dataset.drawCalls = String(state.gl.info.render.calls);
      return;
    }

    smoothScroll.current = THREE.MathUtils.damp(
      smoothScroll.current,
      targetProgress,
      5,
      dt,
    );
    smoothPulse.current = THREE.MathUtils.damp(
      smoothPulse.current,
      spreadPulseRef.current,
      6,
      dt,
    );
    spreadPulseRef.current = THREE.MathUtils.damp(
      spreadPulseRef.current,
      0,
      2.6,
      dt,
    );

    const tableAttenuation = THREE.MathUtils.smoothstep(
      smoothScroll.current,
      0.48,
      0.82,
    );
    const targetOpacity =
      0.22 * (1 - tableAttenuation * 0.82) + smoothPulse.current * 0.08;

    material.opacity = THREE.MathUtils.damp(
      material.opacity,
      targetOpacity,
      4.5,
      dt,
    );

    state.camera.position.y = THREE.MathUtils.damp(
      state.camera.position.y,
      -smoothScroll.current * 2.2,
      4,
      dt,
    );
    mesh.rotation.y = THREE.MathUtils.damp(
      mesh.rotation.y,
      state.clock.elapsedTime * 0.014 + smoothScroll.current * 0.18,
      4,
      dt,
    );

    state.gl.domElement.dataset.drawCalls = String(state.gl.info.render.calls);
  });

  return (
    <instancedMesh ref={meshRef} args={[geometry, material, INSTANCE_COUNT]} />
  );
}

interface WebGLErrorBoundaryProps {
  children: React.ReactNode;
}

interface WebGLErrorBoundaryState {
  hasError: boolean;
}

class WebGLErrorBoundary extends Component<
  WebGLErrorBoundaryProps,
  WebGLErrorBoundaryState
> {
  public override state: WebGLErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): WebGLErrorBoundaryState {
    return { hasError: true };
  }

  public override render(): React.ReactNode {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

function detectWebGLSupport(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGL2RenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl')),
    );
  } catch {
    return false;
  }
}

export interface LiquidityFieldCanvasProps {
  spreadPulseRef: React.MutableRefObject<number>;
}

export function LiquidityFieldCanvas({
  spreadPulseRef,
}: LiquidityFieldCanvasProps) {
  const [webglReady, setWebglReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mql.matches;
    const onChange = (event: MediaQueryListEvent) => {
      reducedMotionRef.current = event.matches;
    };
    mql.addEventListener('change', onChange);
    setWebglReady(detectWebGLSupport());

    return () => {
      mql.removeEventListener('change', onChange);
    };
  }, []);

  if (!webglReady || contextLost) {
    return null;
  }

  return (
    <WebGLErrorBoundary>
      <div className="pointer-events-none fixed inset-0 z-[5]" aria-hidden="true">
        <Canvas
          dpr={[1, 2]}
          camera={{ position: [0, 0, 10], fov: 42 }}
          gl={{
            antialias: true,
            powerPreference: 'high-performance',
            alpha: true,
          }}
          onCreated={({ gl }) => {
            const el = gl.domElement;
            el.addEventListener(
              'webglcontextlost',
              (e) => {
                e.preventDefault();
                setContextLost(true);
              },
              false,
            );
            el.addEventListener(
              'webglcontextrestored',
              () => setContextLost(false),
              false,
            );
          }}
        >
          <MonochromeDustField
            spreadPulseRef={spreadPulseRef}
            reducedMotionRef={reducedMotionRef}
          />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
}
