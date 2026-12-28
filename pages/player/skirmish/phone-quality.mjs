// The phone menu's graphics quality: BAR's own preset setting, kept where BAR's settings window
// keeps it, so both share one choice. BAR offers a phone no more than medium.

import { keepConfigKey, storedBarConfig } from "../barui/bar-config-store.mjs";
import { QUALITY_OF_PRESET } from "../barui/option-settings.mjs";
import { startPreset } from "../ui/phone-defaults.mjs";

const KEY = "graphicsPreset";
const NAMES = Object.freeze({ low: "Low", medium: "Medium", high: "High", ultra: "Ultra" });

// `act` sends a line to the engine, `storage` is where the choice is kept.
export function phoneQuality({ act, storage }) {
  const now = () => QUALITY_OF_PRESET[storedBarConfig(storage).config[KEY]] ?? startPreset(true);
  return {
    name: () => NAMES[now()],
    toggle() {
      const next = now() === "low" ? "medium" : "low";
      act(`option preset ${next}`);
      keepConfigKey(KEY, next, storage); // the engine's own answer comes later
    },
  };
}
