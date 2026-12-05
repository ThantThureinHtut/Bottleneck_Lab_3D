"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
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

export type PositionedPart = SceneLayout["parts"][number] & { world: Matrix4 };
export type Flight =
  | { kind: "attach" | "reseat"; id: string; from?: Matrix4 }
  | { kind: "detach"; id: string; part: PositionedPart };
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
  onFlightEnd: (flight: Flight) => void;
  dev: boolean;
  schematics: boolean;
  hideCase: boolean;
  inspectedId: string | null;
  activeSlotIds: readonly string[];
  reportModel: NonNullable<Parameters<typeof PartModel>[0]["report"]>;
};

const travel: Record<ComponentSpec["kind"], number> = {
  case: 0.2, motherboard: 0.13, cpu: 0.07, cooler: 0.13,
  gpu: 0.19, ram: 0.115, storage: 0.075, psu: 0.18,
};

function InstalledModel({ part, flight, resources, dev, schematics, visible, report, onFlightEnd }: {
  part: PositionedPart;
  flight: Flight | null;
  resources: ModelResources;
  dev: boolean;
  schematics: boolean;
  visible: boolean;
  report: ViewportProps["reportModel"];
  onFlightEnd: ViewportProps["onFlightEnd"];
}) {
  const group = useRef<Group>(null);
  const invalidate = useThree((state) => state.invalidate);
  const { world, outward, spec: { kind } } = part;
  const motion = useMemo(() => {
    const seated = new Vector3(), fitted = new Quaternion();
    world.decompose(seated, fitted, new Vector3());
    const lifted = seated.clone().addScaledVector(outward, travel[kind] * (flight?.kind === "reseat" ? 0.58 : 1));
    const approach = fitted.clone();
    if (flight && flight.kind !== "detach") flight.from?.decompose(lifted, approach, new Vector3());
    return { seated, lifted, fitted, approach };
  }, [flight, kind, outward, world]);
  const elapsed = useRef<number | null>(null);
  const drawable = useRef(false);
  const reportDrawable = useCallback((ready: boolean) => {
    drawable.current = ready;
    if (ready && elapsed.current !== null) invalidate();
  }, [invalidate]);

  useLayoutEffect(() => {
    const model = group.current;
    if (!model) return;
    const animate = flight && visible && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    elapsed.current = animate ? 0 : null;
    const startsLifted = animate && flight.kind === "attach";
    model.visible = visible && (flight?.kind !== "detach" || !!animate);
    model.position.copy(startsLifted ? motion.lifted : motion.seated);
    model.quaternion.copy(startsLifted ? motion.approach : motion.fitted);
    model.scale.setScalar(1);
    invalidate();
  }, [flight, invalidate, motion, visible]);

  useFrame((_, delta) => {
    const model = group.current;
    if (!flight || elapsed.current === null || !model || !drawable.current) return;
    elapsed.current += Math.min(delta, 0.05);
    const duration = flight.kind === "reseat" ? 0.62 : 0.42;
    const progress = Math.min(1, elapsed.current / duration);
    const lift = flight.kind === "detach" ? 1 - (1 - progress) ** 3
      : flight.kind === "reseat" ? Math.sin(Math.PI * progress) ** 2
        : (1 - progress) ** 3;
    model.position.lerpVectors(motion.seated, motion.lifted, lift);
    model.quaternion.slerpQuaternions(motion.fitted, motion.approach, lift);
    if (flight.kind === "detach") model.scale.setScalar(1 - Math.max(0, (progress - 0.64) / 0.36) ** 2 * 0.7);
    if (progress < 1) invalidate();
    else {
      elapsed.current = null;
      if (flight.kind === "detach") model.visible = false;
      onFlightEnd(flight);
    }
  });

  return (
    <group ref={group} name={part.id} visible={visible}>
      <PartModel spec={part.spec} asset={part.asset} resources={resources} dev={dev} schematics={schematics} report={report} onDrawable={reportDrawable} />
    </group>
  );
}

function Scene({ jobInstanceId, register, layout, dragSpec, flight, onFlightEnd, dev, schematics, hideCase, inspectedId, activeSlotIds, reportModel, onContextChanged }: ViewportProps & {
  onContextChanged: (lost: boolean) => void;
}) {
  const { camera, gl, scene, invalidate } = useThree();
  useWorkbenchEnvironment();
  const ghost = useRef<Group>(null);
  const markers = useRef(new Map<Mesh, SlotAddress>());
  const [resources] = useState(() => new ModelResources());
  const slotStyle = resources.slots;
  const controls = useRef<OrbitControls | null>(null);
  const dampingUntil = useRef(Infinity);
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
      dampingUntil.current = Infinity;
      viewMotion.current = null;
      orbit.enableDamping = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    };
    const settle = () => {
      // Keep the camera moving briefly after release, then let the demand loop rest.
      dampingUntil.current = performance.now() + 400;
    };
    orbit.addEventListener("start", cancelMotion);
    orbit.addEventListener("end", settle);
    orbit.addEventListener("change", redraw);
    orbit.update();
    return () => {
      controls.current = null;
      orbit.removeEventListener("change", redraw);
      orbit.removeEventListener("start", cancelMotion);
      orbit.removeEventListener("end", settle);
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
    if (orbit.enableDamping && performance.now() >= dampingUntil.current) orbit.enableDamping = false;
    orbit.update();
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
      <color attach="background" args={["#29282f"]} />
      {/* Hemisphere + key/fill lights stay as the base; the CC0 studio HDRI
          (useWorkbenchEnvironment) adds reflections and soft fill on top, so the
          analytic lights are eased down a touch to keep exposure balanced. */}
      <hemisphereLight args={["#e9f4ff", "#9ba7b1", 1.9]} />
      <directionalLight position={[0.6, 0.9, -1]} intensity={2.4} />
      <directionalLight position={[-1, 0.4, 0.6]} intensity={1.6} />
      <gridHelper args={[1.3, 20, "#49424a", "#333039"]} position={[0, -0.23, 0]} />
      {layout.parts.map((part) => part.world && (
        <InstalledModel key={part.id} part={{ ...part, world: part.world }}
          visible={!(hideCase && part.spec.kind === "case") && (!inspectedId || inspectedId === part.id)}
          flight={flight?.id === part.id && flight.kind !== "detach" ? flight : null} onFlightEnd={onFlightEnd}
          resources={resources} dev={dev} schematics={schematics} report={reportModel} />
      ))}
      {flight?.kind === "detach" && (
        <InstalledModel key={`removed:${flight.id}`} part={flight.part} flight={flight} onFlightEnd={onFlightEnd}
          resources={resources} dev={dev} schematics={schematics} visible report={reportModel} />
      )}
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
