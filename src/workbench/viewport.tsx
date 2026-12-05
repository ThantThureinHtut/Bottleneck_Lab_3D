"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Box3, Group, Matrix4, Mesh, PerspectiveCamera, Plane, Quaternion, Raycaster,
  Vector2, Vector3,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { ComponentSpec } from "../domain/catalog";
import type { CheckIdentity, SlotAddress } from "../domain/mission";
import { raycastSlot, snapMatrix, type SceneLayout } from "./assets";
import { useWorkbenchEnvironment } from "./environment";
import { ModelResources, PartModel } from "./models";

export const cameraPosition: [number, number, number] = [0.82, 0.62, 1.1];
export const cameraFov = 35;

export type Flight = { id: string; from: Matrix4 };
export type ViewportHandle = {
  move(x: number, y: number, accepts: (address: SlotAddress) => boolean): { target: SlotAddress | null; from: Matrix4 | null };
  release(): void;
  zoom(factor: number): void;
  resetView(): void;
  inspect(id: string): void;
};

type ViewportProps = {
  jobInstanceId: CheckIdentity["jobInstanceId"];
  register: (handle: ViewportHandle | null) => void;
  layout: SceneLayout;
  dragSpec: ComponentSpec | null;
  flight: Flight | null;
  dev: boolean;
  schematics: boolean;
  hideCase: boolean;
  inspectedId: string | null;
  activeSlotIds: readonly string[];
  reportModel: NonNullable<Parameters<typeof PartModel>[0]["report"]>;
};

function InstalledModel({ part, flight, resources, dev, schematics, visible, report }: {
  part: SceneLayout["parts"][number] & { world: Matrix4 };
  flight: Flight | null; resources: ModelResources; dev: boolean; schematics: boolean; visible: boolean; report: ViewportProps["reportModel"];
}) {
  const group = useRef<Group>(null);
  const invalidate = useThree((state) => state.invalidate);
  const { world } = part;
  const motion = useMemo(() => {
    const position = new Vector3(), rotation = new Quaternion(), scale = new Vector3();
    world.decompose(position, rotation, scale);
    const start = new Vector3(), startRotation = new Quaternion();
    flight?.from.decompose(start, startRotation, new Vector3());
    return { position, rotation, start, startRotation };
  }, [flight, world]);
  const elapsed = useRef(0);
  const animating = useRef(false);

  useLayoutEffect(() => {
    const model = group.current;
    if (!model) return;
    elapsed.current = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    animating.current = !!flight && !reduced;
    model.position.copy(animating.current ? motion.start : motion.position);
    model.quaternion.copy(animating.current ? motion.startRotation : motion.rotation);
    invalidate();
  }, [flight, invalidate, motion]);

  useFrame((_, delta) => {
    if (!animating.current || !group.current) return;
    elapsed.current += Math.min(delta, 0.05);
    const progress = Math.min(1, elapsed.current / 0.3);
    const eased = 1 - (1 - progress) ** 3;
    group.current.position.lerpVectors(motion.start, motion.position, eased);
    group.current.quaternion.slerpQuaternions(motion.startRotation, motion.rotation, eased);
    animating.current = progress < 1;
    if (animating.current) invalidate();
  });

  return <group ref={group} name={part.id} visible={visible}><PartModel spec={part.spec} asset={part.asset} resources={resources} dev={dev} schematics={schematics} report={report} /></group>;
}

function Scene({ jobInstanceId, register, layout, dragSpec, flight, dev, schematics, hideCase, inspectedId, activeSlotIds, reportModel, onContextChanged }: ViewportProps & {
  onContextChanged: (lost: boolean) => void;
}) {
  const { camera, gl, scene, invalidate } = useThree();
  useWorkbenchEnvironment();
  const ghost = useRef<Group>(null);
  const markers = useRef(new Map<Mesh, SlotAddress>());
  const [resources] = useState(() => new ModelResources());
  const slotStyle = resources.slots;
  const controls = useRef<OrbitControls | null>(null);
  const viewMotion = useRef<{ position: Vector3; target: Vector3; reset?: boolean } | null>(null);
  const dragAsset = dragSpec && layout.assets.get(dragSpec.assetId);
  const dragMountInverse = useRef(new Matrix4());
  useLayoutEffect(() => {
    dragMountInverse.current = snapMatrix(new Matrix4(), dragAsset || undefined);
  }, [dragAsset]);
  const ghostPosition = useRef(new Vector3());
  const ghostPose = useRef(new Matrix4());

  useLayoutEffect(() => resources.mount(), [resources]);

  useLayoutEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement);
    controls.current = orbit;
    orbit.enableDamping = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    orbit.dampingFactor = 0.14;
    orbit.rotateSpeed = 0.35;
    orbit.enablePan = false;
    orbit.enableZoom = false; // Use the zoom buttons so wheel and pinch can scroll or zoom the page.
    orbit.minDistance = 0.35;
    orbit.maxDistance = 3;
    const redraw = () => invalidate();
    const cancelMotion = () => {
      viewMotion.current = null;
      orbit.enableDamping = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    };
    orbit.addEventListener("start", cancelMotion);
    orbit.addEventListener("change", redraw);
    orbit.update();
    return () => {
      controls.current = null;
      orbit.removeEventListener("change", redraw);
      orbit.removeEventListener("start", cancelMotion);
      orbit.dispose();
    };
  }, [camera, gl, invalidate]);

  useFrame((_, delta) => {
    const orbit = controls.current;
    if (!orbit?.enabled) return;
    const motion = viewMotion.current;
    if (motion) {
      orbit.enableDamping = false;
      const factor = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 1 - Math.exp(-8 * delta);
      camera.position.lerp(motion.position, factor);
      orbit.target.lerp(motion.target, factor);
      if (camera.position.distanceTo(motion.position) < 0.0001 && orbit.target.distanceTo(motion.target) < 0.0001) {
        camera.position.copy(motion.position);
        orbit.target.copy(motion.target);
        if (motion.reset) orbit.reset();
        viewMotion.current = null;
      }
      invalidate();
    }
    orbit.update();
    if (!viewMotion.current) orbit.enableDamping = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useLayoutEffect(() => {
    viewMotion.current = null;
    controls.current?.reset();
  }, [jobInstanceId]);

  useLayoutEffect(() => {
    const canvas = gl.domElement;
    let lost = false;
    const pointer = new Vector2(), center = new Vector3(), ray = new Raycaster(), normal = new Vector3();
    const plane = new Plane();
    let hover: Mesh | null = null;
    function setHover(next: Mesh | null, valid = false) {
      if (hover) hover.material = slotStyle.neutral;
      hover = next;
      if (hover) hover.material = valid ? slotStyle.valid : slotStyle.invalid;
    }
    const release = () => {
      if (controls.current) controls.current.enabled = true;
      if (ghost.current) ghost.current.visible = false;
      setHover(null);
      invalidate();
    };
    const handle: ViewportHandle = {
      move(x, y, accepts) {
        if (controls.current) controls.current.enabled = false;
        const bounds = canvas.getBoundingClientRect();
        if (lost || x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom || !bounds.width || !bounds.height) {
          if (ghost.current) ghost.current.visible = false;
          setHover(null);
          invalidate();
          return { target: null, from: null };
        }
        pointer.set((x - bounds.left) / bounds.width * 2 - 1, 1 - (y - bounds.top) / bounds.height * 2);
        camera.updateMatrixWorld();
        ray.setFromCamera(pointer, camera);
        const hit = raycastSlot(ray, markers.current, accepts);
        // A screen-space magnetic target stays usable at every zoom level.
        let nearby = hit;
        if (!nearby?.valid) {
          let closest = 38;
          for (const [mesh, address] of markers.current) {
            if (!accepts(address)) continue;
            const screen = mesh.getWorldPosition(new Vector3()).project(camera);
            if (screen.z < -1 || screen.z > 1) continue;
            const distance = Math.hypot((screen.x + 1) * bounds.width / 2 + bounds.left - x,
              (1 - screen.y) * bounds.height / 2 + bounds.top - y);
            if (distance < closest) {
              closest = distance;
              nearby = { mesh, target: address, valid: true };
            }
          }
        }
        setHover(nearby?.mesh ?? null, nearby?.valid);
        camera.getWorldDirection(normal);
        plane.setFromNormalAndCoplanarPoint(normal, center);
        const position = ray.ray.intersectPlane(plane, ghostPosition.current);
        if (ghost.current && position) {
          ghost.current.matrix.copy(nearby?.valid ? nearby.mesh.matrixWorld.clone().multiply(dragMountInverse.current)
            : new Matrix4().makeTranslation(position.x, position.y, position.z).multiply(dragMountInverse.current));
          ghost.current.matrixWorldNeedsUpdate = true;
          ghost.current.visible = true;
        }
        if (position) ghostPose.current.makeTranslation(position.x, position.y, position.z).multiply(dragMountInverse.current);
        invalidate();
        return { target: nearby?.target ?? null, from: position ? ghostPose.current : null };
      },
      release,
      zoom(factor) {
        if (lost || !controls.current?.enabled) return;
        const offset = camera.position.clone().sub(controls.current.target);
        const distance = Math.min(controls.current.maxDistance, Math.max(controls.current.minDistance, offset.length() * factor));
        viewMotion.current = { position: controls.current.target.clone().add(offset.setLength(distance)), target: controls.current.target.clone() };
        invalidate();
      },
      resetView() {
        if (!lost && controls.current?.enabled) {
          viewMotion.current = { position: controls.current.position0.clone(), target: controls.current.target0.clone(), reset: true };
          invalidate();
        }
      },
      inspect(id) {
        const object = scene.getObjectByName(id);
        if (lost || !object || !controls.current?.enabled) return;
        const box = new Box3().setFromObject(object, true);
        if (box.isEmpty()) return;
        const target = box.getCenter(new Vector3());
        const size = box.getSize(new Vector3()).length();
        const offset = camera.position.clone().sub(controls.current.target).normalize();
        viewMotion.current = { position: target.clone().add(offset.multiplyScalar(Math.max(0.35, size * 2))), target };
        invalidate();
      },
    };
    const lose = (event: Event) => {
      event.preventDefault();
      lost = true;
      register(null);
      onContextChanged(true);
    };
    const restore = () => {
      lost = false;
      register(handle);
      onContextChanged(false);
      invalidate();
    };
    register(handle);
    canvas.addEventListener("webglcontextlost", lose);
    canvas.addEventListener("webglcontextrestored", restore);
    return () => {
      register(null);
      canvas.removeEventListener("webglcontextlost", lose);
      canvas.removeEventListener("webglcontextrestored", restore);
    };
  }, [camera, gl, scene, invalidate, onContextChanged, register, slotStyle]);

  return (
    <>
      <color attach="background" args={["#263544"]} />
      {/* Hemisphere + key/fill lights stay as the base; the CC0 studio HDRI
          (useWorkbenchEnvironment) adds reflections and soft fill on top, so the
          analytic lights are eased down a touch to keep exposure balanced. */}
      <hemisphereLight args={["#e9f4ff", "#9ba7b1", 1.9]} />
      <directionalLight position={[0.6, 0.9, -1]} intensity={2.4} />
      <directionalLight position={[-1, 0.4, 0.6]} intensity={1.6} />
      <gridHelper args={[1.3, 20, "#38536b", "#253746"]} position={[0, -0.23, 0]} />
      {layout.parts.map((part) => part.world && (
        <InstalledModel key={part.id} part={{ ...part, world: part.world }}
          visible={!(hideCase && part.spec.kind === "case") && (!inspectedId || inspectedId === part.id)}
          flight={flight?.id === part.id ? flight : null} resources={resources} dev={dev} schematics={schematics} report={reportModel} />
      ))}
      {layout.slots.map(({ key, address, world }) => (
        <mesh key={key} matrix={world} matrixAutoUpdate={false} renderOrder={3} dispose={null}
          visible={!inspectedId && (!schematics || activeSlotIds.includes(address.slotId))}
          geometry={slotStyle.geometry} material={slotStyle.neutral}
          ref={(mesh) => {
            if (!mesh) return;
            mesh.matrixWorldNeedsUpdate = true;
            markers.current.set(mesh, address);
            return () => { markers.current.delete(mesh); };
          }} />
      ))}
      <group ref={ghost} visible={false} matrixAutoUpdate={false}>
        {dragSpec && <PartModel key={dragSpec.id} spec={dragSpec} asset={dragAsset || undefined} resources={resources} dev={dev} schematics={schematics} />}
      </group>
    </>
  );
}

export default function Viewport(props: ViewportProps) {
  const [lost, setLost] = useState(false);
  const [camera] = useState(() => {
    const camera = new PerspectiveCamera(cameraFov, 1, 0.01, 10);
    camera.position.fromArray(props.schematics ? [0.96, 0.41, -0.63] : cameraPosition);
    camera.lookAt(0, 0, 0);
    return camera;
  });
  return (
    <>
      <Canvas aria-hidden="true" frameloop="demand" dpr={[1, 1.5]} camera={camera} gl={{ antialias: true, alpha: true }}
        fallback={<p>3D unavailable. Use the workbench controls below.</p>}>
        <Scene {...props} onContextChanged={setLost} />
      </Canvas>
      {lost && <p role="status">3D view lost. Use the workbench controls below.</p>}
    </>
  );
}
