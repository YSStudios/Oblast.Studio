import { hoverLook } from "./hoverLook";
import { introEffects } from "./introEffects";

/** White-plate edge softness (SVG `feGaussianBlur` + fluid rim). Zero when rest blur is off. */
export function restPlateEdgePx() {
  if (!introEffects.restBlur) return 0;
  return hoverLook.restEdge;
}

/** Scene blur painted through the cutout at rest. Zero when rest blur is off. */
export function restCutoutBlurPx() {
  if (!introEffects.restBlur) return 0;
  return hoverLook.restBlur;
}