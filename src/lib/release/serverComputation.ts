/** Server-only policy. Guests work locally unless an operator explicitly enables compatibility. */
export function serverComputationEnabled(): boolean {
  return process.env.AES_SERVER_COMPUTATION === "1";
}
