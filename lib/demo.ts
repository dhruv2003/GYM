import type { Call } from "./model.ts";
export function sample(c: Call): Call {
  return {
    ...c,
    status: "Completed",
    duration: 17,
    interaction: "sample",
    audio: true,
    outcome: {
      price: "₹12,000",
      fees: "Included",
      confirmed: true,
      plan: ["₹6,000 · 5 Jan", "₹6,000 · 5 Feb"],
    },
    turns: [
      {
        speaker: "Agent",
        time: "00:00",
        text: "नमस्ते, आपकी annual gym membership का best price क्या है?",
      },
      {
        speaker: "Recipient",
        time: "00:04",
        text: "Our final quote is twelve thousand rupees, including all fees.",
      },
      {
        speaker: "Agent",
        time: "00:08",
        text: "क्या दो installments में pay कर सकते हैं?",
      },
      {
        speaker: "Recipient",
        time: "00:11",
        text: "Yes, confirmed. Six thousand on January fifth, and six thousand on February fifth.",
      },
    ],
  };
}
export function seeds() {
  return ["Completed", "No answer", "Busy", "Failed", "Completed"].map(
    (status, i) => {
      const c = {
        id: crypto.randomUUID(),
        phone: [
          "+919800000014",
          "+919800000027",
          "+919800000036",
          "+919800000042",
          "+919800000055",
        ][i],
        created: Date.now() - [12, 94, 180, 1450, 1710][i] * 60000,
        status,
        incoming:i===4,
      };
      return status === "Completed"
        ? sample(c)
        : {
            ...c,
            reason: i === 3 ? "Invalid destination (sample)" : undefined,
          };
    },
  );
}
