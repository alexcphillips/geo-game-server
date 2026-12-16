import type { Supply } from "#geo/models";

// PLACEHOLDER: price and stack until the balance pass; the light's reach is `run.torch.radius`.
export default {
    id: "torch",
    name: "Torch",
    rarity: "common",
    sellValue: 2,
    icon: "torch",
    description: "Set it against the rock and it burns for good, lighting the cave round it. With your lamp out, its light is a safe way home.",
    supply: { kind: "torch" },
} satisfies Supply;
