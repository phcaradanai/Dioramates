# ADR 0073: Orbital sunlight and shadow-map scattering

Status: Proposed. Technical trial and human review pending.

## Decision

The desktop defaults to live local time. A continuous world-space solar orbit supplies directional light above the horizon, with an optional NOAA approximation for explicit geographic previews. The artistic orbit and solar visibility are content-driven. The separate moon orbit supplies the night key. Scene light keys still supply the authored palette. Rain redistributes the visual balance toward diffuse fill. Shadows, surface optics and the atmospheric pass share the current key direction.

PocketWorld uses the authoritative sun or moon direction and light-space PCF depth for atmospheric scattering. The same shadow map supplies surface shadows and scattering visibility. It includes the current trees, terrain, props and their existing shadow proxies. The reduced-resolution pass integrates visible light along each view ray through a local habitat volume. The nearest opaque scene depth ends the integration. Geometry outside the camera can still cast into the active light-space region.

The effect uses the contrast around lit shadow-map samples to emphasize gaps and suppress uniform haze. The existing world-space cloud field dims the light, widens its penumbra and shades receiving surfaces. The existing direct lighting and terrain normals provide the pools on terrain and other surfaces. Each habitat supplies its own density, bounds height, tint, reach and pollen settings. Connected worlds resolve each instance to its source scene. Crystal Cavern specifies zero direct scattering and blocks the directional key across its footprint, including in a connected composition. Environment fill and local crystal emissives keep their own lighting behavior.

The beauty target keeps the normal Three.js WebGL display-space encoding and material tone mapping. This uses the display-output target branch of the pinned r187 renderer with an explicit RGBA8 attachment. The resolve weights neighboring samples by scene depth and adds light using the available color headroom. It writes the original alpha and leaves clear pixels intact. Desktop, Studio and snapshot capture use the same path.

Low, heavy precipitation, and wide overviews where shadow casters are disabled use the existing forward path. Medium and High use the existing adaptive graphics budget. Pollen uses one point batch per visible habitat with the same light mask and opaque depth, driven by the shared wind direction. Night suppresses sunlight. Forgotten Hollow opts into a low-strength moon profile evaluated with its existing night light direction.

## Trade-offs

Rendering to a color and depth target adds bandwidth when the pass is active. Thin foliage can expose sampling steps, especially in the rays-only view. The shadow budget and existing proxies set the finest available details. Atmospheric volume outside the desktop silhouette is visible in the opaque preview. Transparent and chroma-key output preserve silhouette coverage, including during camera moves. The depth input represents opaque surfaces and depth-writing water. Transparent non-depth-writing decorations follow the depth behind them.

The NOSTRA V52 reference demonstrates geometry-based directional visibility, cloud transitions and light-dependent dust. Dioramates integrates visibility through its existing 3D shadow map. The [technique record](../../docs/techniques/records/canopy-modulated-sun-shafts.md) retains the earlier ribbon trial history.

Evidence and reproduction are in the [Electron QA report](../../docs/production/QA/ATMOSPHERIC-SUNLIGHT.md).

