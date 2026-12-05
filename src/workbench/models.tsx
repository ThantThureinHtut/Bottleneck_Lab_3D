import { useEffect, useMemo, useState } from "react";
import { BoxGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, Texture, type Material, type Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { millimetresToMetres, type ComponentSpec } from "../domain/catalog";
import { markerColors, mountMatrix, type ManifestEntry } from "./assets";

function disposeModels(scenes: Iterable<Object3D>) {
  const geometries = new Set<Mesh["geometry"]>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  for (const scene of scenes) {
    scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      geometries.add(object.geometry);
      for (const material of [object.material].flat()) materials.add(material);
    });
  }
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
    material.dispose();
  }
  for (const geometry of geometries) geometry.dispose();
  for (const texture of textures) {
    texture.dispose();
    if (typeof ImageBitmap !== "undefined" && texture.image instanceof ImageBitmap) texture.image.close();
  }
}

// One cache for the mounted canvas. Clones share geometry, textures and materials.
export class ModelResources {
  private loader = new GLTFLoader();
  private requests = new Map<string, Promise<Object3D>>();
  private scenes = new Set<Object3D>();
  private users = 0;
  private retired = false;
  readonly slots = {
    geometry: new SphereGeometry(0.013, 10, 8),
    neutral: new MeshBasicMaterial({ color: "#5c9eca", depthTest: false }),
    valid: new MeshBasicMaterial({ color: "#64e5aa", depthTest: false }),
    invalid: new MeshBasicMaterial({ color: "#fca276", depthTest: false }),
  };
  readonly box = new BoxGeometry(1, 1, 1);
  readonly materials = new Map(Object.entries(markerColors).map(([kind, color]) => [
    kind, new MeshStandardMaterial({ color, roughness: 0.76, wireframe: kind === "case" }),
  ]));

  mount() {
    this.users++;
    return () => {
      this.users--;
      // Effect replay in React Strict Mode can immediately acquire the same cache.
      queueMicrotask(() => {
        if (this.users || this.retired) return;
        this.retired = true;
        disposeModels(this.scenes);
        this.scenes.clear();
        this.requests.clear();
        this.box.dispose();
        for (const resource of Object.values(this.slots)) resource.dispose();
        for (const material of this.materials.values()) material.dispose();
      });
    };
  }

  request(path: string) {
    const existing = this.requests.get(path);
    if (existing) return existing;
    const request = this.loader.loadAsync(path).then(({ scene, scenes }) => {
      if (this.retired) disposeModels(scenes);
      else for (const model of scenes) this.scenes.add(model);
      return scene;
    });
    this.requests.set(path, request);
    return request;
  }
}

const previewSize: Record<ComponentSpec["kind"], [number, number, number]> = {
  case: [220, 420, 390], motherboard: [230, 12, 250], cpu: [38, 5, 38],
  gpu: [220, 35, 75], ram: [120, 30, 9], psu: [150, 75, 140],
  storage: [22, 3, 80], cooler: [85, 50, 80],
};

const schematicShape: Readonly<Record<string, { size: [number, number, number]; center: [number, number, number] }>> = {
  "board-am5": { size: [226, 244, 3], center: [-9, 30.5, 1.5] },
  "cpu-am5": { size: [40, 40, 5], center: [0, 0, 2.5] },
  "gpu-rx6600": { size: [193, 108, 38], center: [46, 54, 11] },
  "ram-ddr4": { size: [8, 133, 31], center: [0, 0, 15.5] },
  "ram-ddr5": { size: [8, 133, 31], center: [0, 0, 15.5] },
};

type ModelStatus = "ready" | "loading" | "unavailable";

export function PartModel({
  spec, asset, resources, dev, schematics, report, onDrawable,
}: {
  spec: ComponentSpec; asset?: ManifestEntry; resources: ModelResources; dev: boolean; schematics: boolean;
  report?: (id: string, status: ModelStatus) => void;
  onDrawable?: (drawable: boolean) => void;
}) {
  const [loaded, setLoaded] = useState<{ path: string; scene: Object3D | null } | null>(null);
  const path = asset?.path;
  const scene = loaded && loaded.path === path ? loaded.scene : null;
  const status: ModelStatus = scene ? "ready" : path && loaded?.path !== path ? "loading" : "unavailable";
  const model = useMemo(() => scene && clone(scene), [scene]);

  useEffect(() => {
    if (!path) return;
    let active = true;
    void resources.request(path).then(
      (scene) => { if (active) setLoaded({ path, scene }); },
      () => { if (active) setLoaded({ path, scene: null }); },
    );
    return () => { active = false; };
  }, [path, resources]);

  useEffect(() => { report?.(spec.assetId, status); }, [report, spec.assetId, status]);
  useEffect(() => { onDrawable?.(status !== "loading"); }, [onDrawable, status]);

  if (model) return <primitive object={model} dispose={null} />;
  if ((!dev && !schematics) || (schematics && status === "loading")) return null;
  const shape = schematics ? schematicShape[spec.assetId] : undefined;
  const size = millimetresToMetres(shape?.size ?? spec.dimensionsMm ?? previewSize[spec.kind]);
  const center = shape && millimetresToMetres(shape.center);
  return (
    <group matrix={mountMatrix(asset)} matrixAutoUpdate={false}>
      <mesh geometry={resources.box} material={resources.materials.get(spec.kind)} scale={size} position={center} dispose={null} />
    </group>
  );
}
