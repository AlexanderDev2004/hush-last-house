/** Runtime shape for an active distraction event (data lives in events.ts). */
export interface ActiveEventRuntime {
  id: string;
  defId: string;
  roomId: string;
  x: number;
  y: number;
  startsAt: number;
  endsAt: number;
  sound: string;
  gain: number;
  pulseEvery: number;
  nextPulseAt: number;
  jitter: number;
  intensity: number;
}
