import type { Vendor } from "#geo/models";

export default {
    id: "curator",
    name: "Curator",
    icon: "greek-temple",
    description: "Keeps the museum. Bring something worth showing off.",
    museum: true,
    sells: [],
} satisfies Vendor;
