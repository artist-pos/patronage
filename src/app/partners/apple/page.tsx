import type { Metadata } from "next";
import { OpenDemoOnPhones } from "./OpenDemoOnPhones";

// Concept page for Apple: "Explore along the way", a cultural layer for Apple Maps
// with Patronage keeping the artwork records. Unlisted: not linked from the partners
// index and not indexed. The demo itself is a static prototype in public/culture-mode
// (source: prototypes/culture-mode, copied with tools/publish-to-app.mjs).
// Desktop: the idea on the left, the working iPhone on the right.
// Phones: straight into the demo, full screen.
export const metadata: Metadata = {
  title: "Explore along the way: a concept for Apple Maps",
  description:
    "You already use Maps to find your way around the world. What if it also helped you discover the world around you?",
  robots: { index: false, follow: false },
  openGraph: { title: "Explore along the way", description: "A concept for Apple Maps, with Patronage.", images: [] },
};

const DEMO = "/culture-mode/index.html";

export default function AppleConceptPage() {
  return (
    <>
      {/* Phones go straight to the demo before anything paints */}
      <script
        dangerouslySetInnerHTML={{
          __html: `if (window.matchMedia("(max-width: 767px)").matches) location.replace(${JSON.stringify(DEMO)});`,
        }}
      />
      <OpenDemoOnPhones href={DEMO} />

      {/* Phones: shown only for the moment before the demo opens */}
      <div className="md:hidden fixed inset-0 z-[100] bg-black flex items-center justify-center">
        <a href={DEMO} className="text-sm text-white/70 underline underline-offset-4">
          Open the demo
        </a>
      </div>

      <div className="hidden md:block max-w-[1600px] mx-auto px-6 lg:px-12">
        <div className="grid grid-cols-[minmax(0,460px)_auto] justify-center items-center gap-12 lg:gap-24 min-h-[calc(100svh-60px)] py-8">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-stone-400">A concept for Apple Maps</p>
            <h1 className="mt-4 text-4xl lg:text-5xl font-semibold tracking-tight leading-[1.05]">
              Explore along the way
            </h1>
            <p className="mt-6 text-lg lg:text-xl leading-snug text-stone-800">
              You already use Maps to find your way around the world. What if it also helped you discover the
              world around you?
            </p>
            <p className="mt-5 text-[15px] leading-relaxed text-stone-500">
              Ask Maps for walking directions and it notices the public art along your route. Add a few stops,
              meet the works and the people who made them, and still arrive where you were going.
            </p>
            <p className="mt-3 text-[15px] leading-relaxed text-stone-500">
              Patronage keeps the record behind each artwork: its details, its artist, who has held it, and the
              photographs visitors add.
            </p>
            <p className="mt-8 text-sm text-stone-600">
              Try it: search for <span className="font-medium text-stone-900">Queens Wharf</span>.
            </p>
            <p className="mt-10 text-xs leading-relaxed text-stone-400">
              Concept prototype, piloted in Tāmaki Makaurau Auckland. Not affiliated with or endorsed by Apple.
              Artwork information and photographs: Auckland Council Art Collection.
            </p>
          </div>

          <iframe
            src={DEMO}
            title="Explore along the way: interactive prototype"
            className="block border-0 bg-transparent"
            style={{ width: 520, height: "clamp(620px, calc(100svh - 124px), 900px)" }}
            allow="camera"
          />
        </div>
      </div>
    </>
  );
}
