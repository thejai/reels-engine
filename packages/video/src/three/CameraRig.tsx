import { useThree } from "@react-three/fiber";
import { useLayoutEffect } from "react";
import * as THREE from "three";

/** Sets the default camera from frame-derived values (deterministic per frame). */
export const CameraRig: React.FC<{ position: [number, number, number]; target: [number, number, number]; fov?: number; roll?: number }> = ({
  position,
  target,
  fov = 35,
  roll = 0,
}) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  useLayoutEffect(() => {
    camera.position.set(...position);
    camera.fov = fov;
    camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    camera.lookAt(new THREE.Vector3(...target));
    camera.updateProjectionMatrix();
  });
  return null;
};
