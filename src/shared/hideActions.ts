import type { HideView } from "./types.ts";

/** Breath spent on the one-shot decoy inside a hiding place. */
export const HIDDEN_ACTION_BREATH_COST = 20;

export interface HideActionDefinition {
  id: string;
  label: string;
  sound: string;
}

const ACTIONS: Record<HideView, HideActionDefinition> = {
  slats: { id: "knock_panel", label: "Knock the panel", sound: "knock" },
  underbed: { id: "kick_frame", label: "Kick the frame", sound: "thud" },
  cabinet: { id: "rattle_cupboard", label: "Rattle the cupboard", sound: "knock" },
  curtains: { id: "sweep_curtain", label: "Sweep the curtain", sound: "curtain" },
  pantry: { id: "shift_shelves", label: "Shift the shelves", sound: "drawer" },
  trunk: { id: "tap_metal", label: "Tap the metal", sound: "knock" },
  machines: { id: "start_machine", label: "Start the machine", sound: "washer" },
  seat: { id: "rattle_window", label: "Rattle the window", sound: "window_rattle" },
};

export function hideActionForType(type: HideView): HideActionDefinition {
  return ACTIONS[type] ?? ACTIONS.cabinet;
}
