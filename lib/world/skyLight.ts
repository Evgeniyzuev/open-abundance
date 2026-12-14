import * as T from "three";

/** Warm key light and sky fill. Shadows and camera-relative positioning belong to the scene. */
export function skyLight(scene: T.Scene, preset: "valley" | "sea") {
  const valley = preset === "valley";
  const ambient = new T.HemisphereLight(0xffffff, valley ? 0x8b7cb6 : 0xb7adcf);
  const sun = new T.DirectionalLight();
  sun.position.set(-6, 10, 5);
  scene.add(ambient, sun, sun.target);
  function setNight(night: boolean) {
    ambient.color.set(night ? 0x8cacff : valley ? 0xd4e6ff : 0xfff9ee);
    ambient.intensity = night ? 0.9 : valley ? 1.35 : 1.55;
    sun.color.set(night ? 0xcad3ff : valley ? 0xfff0d4 : 0xffe6bc);
    sun.intensity = night ? 0.58 : valley ? 2.7 : 2.1;
  }
  /** The hour's look (lib/trailDaylight): warms or cools the light of the day. At night `setNight` already does it. */
  function setTone(tone: { sunLight: string; sunIntensity: number; ambient: string }) {
    const base = valley ? 1 : 0.78;
    sun.color.set(tone.sunLight);
    sun.intensity = Math.min(3, tone.sunIntensity * base);
    ambient.color.lerp(new T.Color(tone.ambient), 0.55);
  }
  setNight(false);
  return { sun, ambient, setNight, setTone };
}
