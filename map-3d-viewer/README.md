# 🌍 3D Address Explorer

A single-page website: type any address (or landmark, or city) and the map flies to a **photorealistic 3D view** of that location, powered by Google Maps Photorealistic 3D Maps.

## Features

- **Address search** — type an address, press Enter, and the camera flies to it with a smooth cinematic animation.
- **Photorealistic 3D** — real building geometry and textures (the same 3D imagery as Google Earth), not flat satellite tiles.
- **Smart zoom** — a street address gets a close-up; a whole city gets a wide aerial shot (viewing distance scales with the geocoded area).
- **Camera presets** — one-click *Orbit* (fly a full circle around the location), *Top-down*, and *Low angle* views.
- **3D marker** with the resolved address pinned at the location.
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

- Photorealistic 3D Maps ship in the Maps JavaScript API **alpha channel** (`v=alpha` in the loader). Google may evolve the API surface; if something breaks, check the [official docs](https://developers.google.com/maps/documentation/javascript/3d-maps-overview).
- Photorealistic 3D coverage is broad (thousands of cities) but not global. Areas without 3D coverage fall back to terrain + satellite imagery draped in 3D.
- The key entry screen is a convenience for local use. For a public deployment, hardcode a **domain-restricted** key in `index.html` instead of asking visitors for one.

## How it works

1. The Google Maps JS API is loaded with the official bootstrap loader (`v=alpha`).
2. `google.maps.importLibrary('maps3d')` provides `Map3DElement` — the `<gmp-map-3d>` web component that renders photorealistic 3D tiles.
3. On search, `google.maps.Geocoder` resolves the address to coordinates + a viewport.
4. `map3d.flyCameraTo(...)` animates the camera to the target; the viewing range is derived from the viewport's diagonal so the framing matches the size of the place.
