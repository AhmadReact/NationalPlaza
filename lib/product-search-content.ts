import type { StoreProduct } from "@/app/store/customerAPI";

export type ProductFaq = { question: string; answer: string };

export type ProductSearchContent = {
  searchName: string;
  documentTitle: string;
  category: string;
  googleProductCategory: string;
  metaDescription: string;
  intro: string[];
  specs: [string, string][];
  faqs: ProductFaq[];
};

const AMAZE_AX_500 = "audionic-amaze-ax-500-android-box";

const AMAZE_AX_500_SPECS: [string, string][] = [
  ["Brand", "Dany (Audionic)"],
  ["Model", "Amaze AX-500"],
  ["Product type", "Android TV box"],
  ["Video output", "4K Ultra HD (3840×2160)"],
  ["Processor", "Quad-core ARM Cortex-A55"],
  ["Graphics", "Mali-450, OpenGL ES 2.0"],
  ["Operating system", "Android 15"],
  ["Wi-Fi", "Dual-band, including 5GHz"],
  ["Bluetooth", "4.0"],
  ["HDMI", "2.0"],
  ["Audio output", "HDMI and optical"],
  ["Other ports", "USB, SD card, AV 3-in-1"],
  ["Apps", "YouTube, Netflix, Prime Video, Google Play"],
  ["Remote", "Voice assistant"],
  ["Warranty", "1 year official Dany warranty"],
];

function money(value: number): string {
  return `PKR ${new Intl.NumberFormat("en-PK", {
    maximumFractionDigits: 0,
  }).format(value)}`;
}

function offer(product: StoreProduct): {
  current: number | null;
  was: number | null;
} {
  const sale =
    product.salePrice != null &&
    product.salePrice > 0 &&
    product.salePrice < product.price
      ? product.salePrice
      : null;
  const current = sale ?? (product.price > 0 ? product.price : null);
  return { current, was: sale ? product.price : null };
}

function amazeAx500(product: StoreProduct): ProductSearchContent {
  const { current, was } = offer(product);
  const price = current ? money(current) : null;
  const wasPrice = was ? money(was) : null;
  const priceSentence = price
    ? `The Dany Amaze AX-500 Android Box price in Pakistan is ${price}${wasPrice ? `, down from ${wasPrice}` : ""}, at National Electronics.`
    : "The Dany Amaze AX-500 Android Box is sold in Pakistan by National Electronics.";

  const stored = (product.description ?? "")
    .split(/\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return {
    searchName: "Dany Amaze AX-500 Android Box",
    documentTitle: "Dany Amaze AX-500 Android Box Price in Pakistan",
    category: "Android TV Box",
    googleProductCategory: "Electronics > Video > Video Players & Recorders",
    metaDescription: price
      ? `Dany Amaze AX-500 Android Box price in Pakistan is ${price} at National Electronics. 4K Android TV box with 5G Wi-Fi, in stock, Pakistan delivery.`
      : "Buy the Dany Amaze AX-500 4K Android TV box in Pakistan at National Electronics. 5G Wi-Fi, Google Play, in stock, with Pakistan delivery.",
    intro: [
      `${priceSentence} Plug this 4K Android TV box into the HDMI port of a normal LED or LCD television and the set can open YouTube, Netflix, Prime Video, and the rest of the Google Play Store.`,
      ...(stored.length > 0
        ? stored
        : [
            "The Amaze AX-500 is a compact Android TV box with a quad-core processor, dual-band Wi-Fi, USB, and Bluetooth.",
          ]),
      "Picture output is 4K Ultra HD (3840×2160) over HDMI 2.0. Inside is a quad-core ARM Cortex-A55 processor with Mali-450 graphics, running Android 15. It has dual-band Wi-Fi, including 5GHz, Bluetooth 4.0, optical audio, USB, and an SD card slot. The remote includes a voice assistant. Dany covers the AX-500 with a 1-year official warranty, and National Electronics ships it across Pakistan in 3–5 days with cash on delivery.",
    ],
    specs: AMAZE_AX_500_SPECS,
    faqs: [
      {
        question: "What is the Amaze AX-500 price in Pakistan?",
        answer: price
          ? `National Electronics sells the Dany Amaze AX-500 Android Box for ${price}${wasPrice ? ` (regular price ${wasPrice})` : ""}. It is in stock for delivery across Pakistan in 3–5 days, and you can pay cash on delivery.`
          : "Ask National Electronics for the current Amaze AX-500 price in Pakistan. Delivery covers Pakistan in 3–5 days, with cash on delivery.",
      },
      {
        question: "Does the Amaze AX-500 support 4K?",
        answer:
          "Yes. The Dany Amaze AX-500 outputs 4K Ultra HD at 3840×2160 over HDMI 2.0 when the television supports that resolution.",
      },
      {
        question: "Which apps run on the Amaze AX-500?",
        answer:
          "The box runs Android 15 with the Google Play Store. YouTube, Netflix, and Prime Video are the usual starting apps, and other apps install from the Play Store.",
      },
      {
        question: "What warranty does the AX-500 include?",
        answer:
          "The Amaze AX-500 includes a 1-year official Dany warranty. National Electronics also offers a 14-day exchange on unused items.",
      },
    ],
  };
}

/** Search-oriented copy for a product whose catalog name does not match the query. */
export function getProductSearchContent(
  product: StoreProduct,
): ProductSearchContent | null {
  if (product.slug === AMAZE_AX_500) return amazeAx500(product);
  return null;
}
