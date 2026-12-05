"use client";

import { useEffect } from "react";
import { PMREMGenerator, type Texture, type WebGLRenderer } from "three";
import { useThree } from "@react-three/fiber";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";

// Shared image-based lighting for the one workbench canvas.
//
// Source: Poly Haven "Studio Small 08" 1k HDRI (CC0 / public domain — no attribution
// required, redistribution permitted). Verified md5 de3ba64222895aca876b1d1c2e0cf81a,
// 1,508,872 bytes. See assets/CALIBRATION.md and docs/SOURCES.md.
//
// The HDRI only feeds `scene.environment` for reflections and soft fill on the metal
// IHS, GPU shroud and PSU. The charcoal `scene.background` is left untouched so the
// workshop stays calm (docs/UX.md). One texture, loaded once, disposed on unmount —
// no geometry and no per-frame cost, so it respects the QA.md performance budget.

export const ENVIRONMENT_HDR = "/env/studio_small_08_1k.hdr";

let shared: { texture: Texture; refs: number } | null = null;
let pending: Promise<Texture> | null = null;

function acquire(gl: WebGLRenderer): Promise<Texture> {
  if (shared) {
    shared.refs++;
    return Promise.resolve(shared.texture);
  }
  pending ??= new RGBELoader().loadAsync(ENVIRONMENT_HDR).then((source) => {
    const pmrem = new PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();
    const texture = pmrem.fromEquirectangular(source).texture;
    source.dispose();
    pmrem.dispose();
    shared = { texture, refs: 1 };
    pending = null;
    return texture;
  });
  return pending;
}

function release() {
  if (!shared) return;
  shared.refs--;
  if (shared.refs > 0) return;
  shared.texture.dispose();
  shared = null;
}

// Applies the prefiltered environment to the live scene. Loading failure is non-fatal:
// the scene keeps its existing hemisphere and directional lights.
export function useWorkbenchEnvironment(): void {
  const scene = useThree((state) => state.scene);
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    let active = true;
    acquire(gl).then(
      (texture) => {
        if (!active) {
          release();
          return;
        }
        scene.environment = texture;
        scene.environmentIntensity = 0.55;
        invalidate();
      },
      () => {
        // Keep the analytic lights; no environment on failure.
      },
    );
    return () => {
      active = false;
      if (scene.environment === shared?.texture) scene.environment = null;
      release();
      invalidate();
    };
  }, [gl, scene, invalidate]);
}
