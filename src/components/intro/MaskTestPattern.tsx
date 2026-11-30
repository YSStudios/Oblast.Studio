"use client";
import { useThree } from "@react-three/fiber";
import { useEffect, useState } from "react";
import * as THREE from "three";
import { liquidVertex } from "./liquidShader";

/** Pixel-rich test content: any movement in the interior is easy to spot. */
export function MaskTestPattern() {
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200; canvas.height = 800;
    const ctx = canvas.getContext("2d")!;
    for (let y = 0; y < 800; y += 8) for (let x = 0; x < 1200; x += 8) {
      ctx.fillStyle = (x / 8 + y / 8) % 2 ? "#ddd" : "#222";
      ctx.fillRect(x, y, 8, 8);
    }
    ctx.fillStyle = "#fff"; ctx.fillRect(200, 300, 800, 200);
    ctx.fillStyle = "#090909"; ctx.font = "bold 46px sans-serif";
    ctx.textAlign = "center"; ctx.fillText("OBLAST / Sharp interior", 600, 390);
    ctx.font = "22px sans-serif"; ctx.fillText("Coverage changes. Content stays still. 0123456789", 600, 440);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.NoColorSpace;
    map.minFilter = THREE.LinearFilter;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Bind the browser-created texture once after mount.
    setTexture(map); invalidate();
    return () => { map.dispose(); };
  }, [invalidate]);
  return texture ? <mesh frustumCulled={false} renderOrder={9000}>
    <planeGeometry args={[2, 2]} />
    <shaderMaterial uniforms={{ uMap: { value: texture } }} vertexShader={liquidVertex}
      fragmentShader="uniform sampler2D uMap; varying vec2 vUv; void main(){gl_FragColor=texture2D(uMap,vUv);}"
      depthTest={false} depthWrite={false} toneMapped={false} />
  </mesh> : null;
}
