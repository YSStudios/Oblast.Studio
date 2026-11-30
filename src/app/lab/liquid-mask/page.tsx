import type { Metadata } from "next";
import { LiquidMaskLab } from "./LiquidMaskLab";

export const metadata: Metadata = { title: "Liquid mask lab", robots: { index: false, follow: false } };
export default function LiquidMaskLabPage() { return <LiquidMaskLab />; }
