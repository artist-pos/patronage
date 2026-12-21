/**
 * Colours for the OpenStreetMap tiles on every public art map: pale grey land, Harbour blue water.
 *
 * Water is the only large area on the tiles where blue is well above red, so the second matrix
 * uses that difference as its alpha and lays the water colour over the greyed tile. Labels and
 * ferry lines on the water keep their shading.
 *
 * The filter goes on each tile image, not the layer: Leaflet's layer element has no size, and an
 * SVG filter on a box with no size draws nothing.
 */
const WATER = [0xb4, 0xcd, 0xd3]; // Harbour, #B4CDD3
const LUMA = [0.2126, 0.7152, 0.0722];
const OSM_WATER_LUMA = 0.796; // #AAD3DF
const WATER_CONTRAST = 0.6;

const row = (scale: number, offset: number) => `${LUMA.map((l) => (l * scale).toFixed(4)).join(" ")} 0 ${offset.toFixed(4)}`;

const land = row(0.61, 0.305);
const GREY = `${land} ${land} ${land} 0 0 0 1 0`;
const TINT = `${WATER.map((c) => row(WATER_CONTRAST, c / 255 - WATER_CONTRAST * OSM_WATER_LUMA)).join(" ")} -9 0 9 0 -0.6`;

export default function MapTiles() {
  return (
    <>
      <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
        <filter id="pa-tile-colours" x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
          <feColorMatrix in="SourceGraphic" values={GREY} result="grey" />
          <feColorMatrix in="SourceGraphic" values={TINT} result="water" />
          <feMerge>
            <feMergeNode in="grey" />
            <feMergeNode in="water" />
          </feMerge>
        </filter>
      </svg>
      <style>{`.pa-tiles img{filter:url(#pa-tile-colours)}`}</style>
    </>
  );
}
