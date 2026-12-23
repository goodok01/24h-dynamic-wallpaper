# Design guide

[English overview](../../README.md#english) · [中文原文](../../skill/references/design.md) · [Workflow](SKILL.md) · [Export guide](../../skill/references/export.md)

## Ask one question at a time

Ask one useful question and wait for the reply. Where controls are available, create one question. Otherwise offer a short line of options. Accept multiple choices by number, free text, a reference photo or “you decide.” Update the relevant choice if the user goes back, wants different options or adds details. Show the full menu only on explicit request.

Choose the next question by what is missing. Stop as soon as there is enough to make a preview. Each row below represents a separate turn.

| Situation | Possible question |
| --- | --- |
| Starting from scratch | What world would you like to see when you turn on your screen each day? Mountains and sea, city streets, a house and garden, plants and animals, science fiction, abstract colors or a photo of your own. |
| A broad category only | For a city, ask “What kind of city scene do you most want to see?” Offer a corner shop, neon traffic, a high-rise view or a waterfront skyline. Allow combinations. |
| An existing photo | Inspect the photo. If its intended use is unclear, ask “What should stay exactly as it is in this photo?” Preserve the specified subjects and details. |
| No time cues yet | How would you like to see time passing? Select relevant options from sunlight, the sun, moon and stars, weather, lighting, daily routines, seasons and clocks. |
| No device details | Which device will you mainly use this on? Offer a computer, phone, tablet or multiple displays. Let the user include their OS and resolution. |
| Ultrawide, portrait, multiple displays or cropping issues | What is the actual pixel resolution of this screen? Accept a screenshot of the display settings. Skip this question if the dimensions are known. |
| Style still open | What should the image look like? Offer a few relevant choices such as photography, film, watercolor, miniature models, pixel art or minimalism. |
| Viewpoint matters and remains unclear | Where would you like to view the scene from? Offer distance, eye level, an overhead view, first person or a scene-specific camera position. |

| Theme | Elements to combine | Visible changes over time |
| --- | --- | --- |
| Forests, wilderness and coasts | Piers, tide pools, lighthouses, distant sails, moss, migratory birds | Fog lifts, cliff shadows turn, the lighthouse comes on at dusk |
| Cities and travel | Trams, awnings, bookshops, street signs, lamps, station clocks | First train, opening shutters, wet streets reflecting lamps, last train |
| Interiors and everyday life | Cat, record player, plants, desk lamp, hot tea, curtains | Sunlight crosses a desk, steam fades, the reading lamp comes on |
| Animals and plants | A pet's markings, leaves, buds, droplets, nests, reflections | Sleeping poses, flowers opening or closing, dew evaporating, night visitors |
| Science fiction and fantasy | Ring stations, binary stars, floating islands, portholes, nebulae, spacecraft | Planetary light and shade, crew shifts, cloud breaks, beacons lighting up |
| Abstract and minimal | Single colors, light bands, grain, rings, paper textures, geometric slices | Color temperature, proportions or the position of a light arc indicates time |
| Personal photos and custom themes | Draw directly from the photo or the user's idea | Vary only the chosen areas. Preserve people, objects, buildings and camera position. |

## Change only the requested details

| Element | Options or follow-up |
| --- | --- |
| Framing and layout | Full panorama, eye-level street, first person, overhead or close-up. Place the subject left, center or right. Ask where to leave room for desktop icons or the lock-screen clock. |
| Mood and color | Cool and still, warm and lived-in, bright and airy, mysterious, dark and dim or custom colors. Allow a night brightness limit or a single light source. |
| Sun, moon and weather | Clear sky, fog, rain, snow, wind or special celestial events. Should the sun or moon appear? Where should it rise and set? Ask about date, location and time zone only for astronomical accuracy. |
| Time cues | Integrate a station clock, wall clock or sundial, or put a separate dial in open space. Choose hands or 24-hour digits, position, size and contrast. A sundial can only suggest daytime hours. At night it can stay dark, with lighting or a separate clock as an alternative. |

Translate “make it feel more like sitting on a balcony” into camera choices. Lower the camera and pull it back so a strip of floor, the glass railing and seats on both sides are visible. Preserve the approved city layout. A change to the tabletop material leaves camera, sky and buildings untouched. A request to exclude people covers distant silhouettes and reflections as well. For abstractions, offer relevant choices such as color temperature, brightness, texture and shape.

At preview time, ask only whether the image is approved. “Yes, keep this composition” moves on to frequency. “Great, make all 96” authorizes production. Read each message in full. “Looks good, raise the glass a little” requests another revision.

## Details to settle after approval

- If the seasonal cycle is unclear, ask “How should the seasons rotate?” Offer an hourly cycle, a daily cycle or actual calendar seasons. Four seasons per hour at quarter-hour intervals gives 96 images. With an approved autumn scene at 18:15, use :00 summer, :15 autumn, :30 winter and :45 spring. Include seasonal changes only when requested.
- For “make each image different,” record which elements must be individually unique and which may follow the natural day-night cycle. Specify observable shapes, positions, lighting or combinations of objects per frame. Fruit tea might give way to a pour-over kettle and an open book. Thin clouds might give way to cumulus after rain. Check each requested category separately, since a unique combination can still contain repeated items.
- For platform changes, preserve imagery and frequency. Repackage directly at the same resolution. On multiple displays, check center-fill, icons, menu bar, notch, system clock and dock on each one. For a spanning panorama, confirm physical layout and gaps.
- For verified astronomy, collect missing conditions one at a time. Check that the celestial body is above the horizon and inside the field of view at each time. For artistic scenes, use plausible lighting and label illustrative skies as such.
