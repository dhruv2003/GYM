export function normalize(input: unknown) {
  if (typeof input !== "string" || input.length > 40) return "";
  const n = input.replace(/[ ()-]/g, "");
  if (/^[6-9]\d{9}$/.test(n)) return "+91" + n;
  return /^\+[1-9]\d{6,14}$/.test(n) &&
    (!n.startsWith("+91") || /^\+91[6-9]\d{9}$/.test(n))
    ? n
    : "";
}
export type Turn = { speaker: string; text: string; time?: string };
export type Call = {
  id: string;
  phone: string;
  incoming?: boolean;
  created: number;
  status: string;
  duration?: number;
  summary?: string;
  attempt?: string;
  interaction?: string;
  reason?: string;
  turns?: Turn[];
  audio?: boolean;
  outcome?: { price: string; fees: string; confirmed: boolean; plan: string[] };
};
export const pending = (c: Call) =>
  ["Requested", "Ringing", "In progress"].includes(c.status);
export const clock = (seconds: number) =>
  [Math.floor(seconds / 60), Math.floor(seconds % 60)]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");

export function allowed(phone: string, list = process.env.ALLOWED_TEST_NUMBER) {
  return (
    !!phone &&
    !!list?.split(",").some((entry) => normalize(entry.trim()) === phone)
  );
}
