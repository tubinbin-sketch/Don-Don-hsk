/** Browsers expose only a subset of these hints. Missing numbers aren't slow hardware. */
type DeviceHints = {
  hardwareConcurrency?: number;
  deviceMemory?: number;
  connection?: { saveData?: boolean; downlink?: number; effectiveType?: string };
};

export function modelBudget(device: DeviceHints, width: number) {
  const { connection, hardwareConcurrency: cpu, deviceMemory: ram } = device;
  const metered = !!connection?.saveData || ['slow-2g', '2g'].includes(connection?.effectiveType ?? '')
    || (connection?.downlink != null && connection.downlink < .8);
  const lowEnd = !!((cpu && cpu <= 2) || (ram && ram <= 2));
  const lite = metered || connection?.effectiveType === '3g' || width < 600
    || !!((ram && ram <= 4) || (cpu && cpu <= 4));
  return { manual: metered || lowEnd, lite };
}
