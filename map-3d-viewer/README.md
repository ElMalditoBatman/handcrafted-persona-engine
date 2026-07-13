# 🌍 3D Address Explorer

A single-page website: type any address (or landmark, or city) and the map flies to a **photorealistic 3D view** of that location, powered by Google Maps Photorealistic 3D Maps — or flip to a **neon wireframe view** of the same area built from OpenStreetMap building data.

## Features

- **Address search** — type an address, press Enter, and the camera flies to it with a smooth cinematic animation.
- **Photorealistic 3D** — real building geometry and textures (the same 3D imagery as Google Earth), not flat satellite tiles.
- **Smart zoom** — a street address gets a close-up; a whole city gets a wide aerial shot (viewing distance scales with the geocoded area).
- **Camera presets** — one-click *Orbit* (fly a full circle around the location), *Top-down*, and *Low angle* views, in both modes.
- **Wireframe mode** — a 🕸 toggle switches to untextured 3D: buildings from OpenStreetMap footprints extruded to their mapped heights and drawn as glowing wireframes (taller buildings glow brighter) over a dark ground with road lines. No Google 3D coverage needed — works anywhere OSM has building outlines.
- **3D marker** with the resolved address pinned at the location (a beacon column in wireframe mode).
- **📡 Live tracking** — one tap streams your device's location onto the map as a glowing blue dot with an accuracy halo and a trail of your movement, and the camera follows you as you move. Works in both modes; the dot and trail stay visible even when buildings stand between you and the camera. In wireframe mode, walking near the edge of the loaded area automatically fetches the next chunk of buildings.
- **No build step, no server code** — one `index.html` file. Your API key is stored only in your browser's `localStorage`.

## Setup (one time, ~5 minutes)

1. Go to the [Google Cloud Console](https://console.cloud.google.com/google/maps-apis/credentials) and create (or pick) a project.
2. Enable these two APIs on the project:
   - **Maps JavaScript API** (includes Photorealistic 3D maps)
   - **Geocoding API** (turns the typed address into coordinates)
3. Make sure **billing is enabled** on the project. Both APIs have a free monthly usage tier, so casual use typically costs nothing.
4. Create an **API key** under *Credentials*. For safety, restrict it to the two APIs above and to your site's domain (HTTP referrer restriction) once you deploy.

## Run it

Any static file server works:

```bash
cd map-3d-viewer
python3 -m http.server 8000
# then open http://localhost:8000
```

or with Node:

```bash
npx serve map-3d-viewer
```

On first load the page asks for your API key, saves it in `localStorage`, and drops you at the Eiffel Tower. Type an address and hit **View in 3D**. Use the 🔑 button to swap keys later.

## Notes & limitations

- **Live tracking needs a secure context**: browsers only expose geolocation on `https://` pages or `http://localhost`. Running locally is fine; if you serve it to your phone over the LAN you'll need HTTPS (e.g. [Caddy](https://caddyserver.com/), `ngrok`, or any static host with TLS). GPS accuracy indoors can be tens of meters — that's what the halo around the dot shows. Your location goes only to your own browser's map rendering; this app has no backend.

- Photorealistic 3D Maps ship in the Maps JavaScript API **alpha channel** (`v=alpha` in the loader). Google may evolve the API surface; if something breaks, check the [official docs](https://developers.google.com/maps/documentation/javascript/3d-maps-overview).
- Photorealistic 3D coverage is broad (thousands of cities) but not global. Areas without 3D coverage fall back to terrain + satellite imagery draped in 3D.
- The key entry screen is a convenience for local use. For a public deployment, hardcode a **domain-restricted** key in `index.html` instead of asking visitors for one.

- Wireframe mode fetches live data from the public [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) (with a mirror fallback). It's a free shared service — occasional slowness or rate limiting is normal; just retry. Building height accuracy depends on what OSM contributors have mapped: unmapped heights fall back to `building:levels × 3.2 m`, or 12 m.
- Wireframe building data covers a ~700 m radius around the searched address (multipolygon buildings — courtyards, complex outlines — are simplified to their outer ways).

## How it works

**Photorealistic mode**

1. The Google Maps JS API is loaded with the official bootstrap loader (`v=alpha`).
2. `google.maps.importLibrary('maps3d')` provides `Map3DElement` — the `<gmp-map-3d>` web component that renders photorealistic 3D tiles.
3. On search, `google.maps.Geocoder` resolves the address to coordinates + a viewport.
4. `map3d.flyCameraTo(...)` animates the camera to the target; the viewing range is derived from the viewport's diagonal so the framing matches the size of the place.

**Wireframe mode**

1. [deck.gl](https://deck.gl) is lazy-loaded from a CDN the first time you toggle the mode.
2. Building footprints (`way["building"]`) and roads (`way["highway"]`) within 700 m of the target are fetched from the Overpass API as raw geometry + tags.
3. Buildings are rendered with a `PolygonLayer` (`extruded: true, wireframe: true`) — height from the `height` tag, `building:levels`, or a default; roads with a `PathLayer`; the searched address gets a `ColumnLayer` beacon.
4. Camera presets drive deck.gl's view state with `FlyToInterpolator` transitions; Orbit animates the bearing through a full 360°.

Building data in wireframe mode is © OpenStreetMap contributors ([ODbL](https://www.openstreetmap.org/copyright)) — the attribution shown in the corner is required if you deploy this publicly.
