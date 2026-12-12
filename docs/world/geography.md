# Geography and Spatial Model

> Status: PROVISIONAL design proposal. Not a finalized map.  
> Orientation convention: north is up in all future maps unless a map explicitly states otherwise.

## 1. World-scale assumptions

The setting needs enough space for several distinct climate zones, multiple political systems, oceanic trade, inland routes, and regions unknown to the initial cast. Avoid assigning exact planetary circumference or precise latitude until the climate and travel model require it.

Use a coherent large-world model with:
- a temperate central-western settlement belt;
- colder northern highlands and frontier settlements;
- a central inland sea or semi-enclosed sea that concentrates maritime exchange;
- eastern uplands and mineral-bearing terrain;
- arid southwestern basins and caravan corridors;
- a southern island and volcanic maritime zone;
- a remote southern ocean whose maps and voyage records are incomplete.

These are macro-regions, not final continent borders. Coastlines should be drawn only after the major relief, water systems, and climate logic are consistent.

## 2. Provisional macro-regions

| Working ID | Working name | Core physical identity | Existing anchors / design purpose |
|---|---|---|---|
| `macro_valgren` | ヴァルグレン北西高地 | old folded mountains, conifer belts, glacial lakes, mineral valleys | possible northern mountain communities and mining routes |
| `macro_nordia` | ノルディア北境圏 | cold plateau, boreal forest, long winters, sparse settlement | 風待ち村 and northern scouting/post routes |
| `macro_celesta` | セレスタ内海圏 | enclosed/semi-enclosed sea, ports, straits, mixed maritime trade | international exchange and candidate location for an autonomous academic city |
| `macro_ellnoa` | エルノア中央西部 | broad river basins, temperate plains, old forests, dense settlement | provisional location for the central kingdom and existing early chapters |
| `macro_miresia` | ミレシア東部高地 | uplands, escarpments, canyons, headwaters, crystalline mineral zones | possible water-shielded or mineral-linked polity around 水晶宮 |
| `macro_sahar` | サハル南西乾燥圏 | dry interior basin, salt lakes, oasis chains, arid coast | caravan trade, water rights, astronomy traditions |
| `macro_aurelia` | アウレリア南東島嶼圏 | volcanic islands, reefs, seasonal winds, deep channels | 風見竜牧場 and southern maritime culture |
| `macro_far_south` | 未踏の極南域 | cold ocean, storms, ice margins, poorly charted islands | intentionally incomplete knowledge, not an empty world |

Names are working labels. Do not assume each macro-region equals one nation, one culture, or one continent.

## 3. Physical geography logic

### 3.1 Relief before borders

Build the physical map in this order:
1. broad ocean basins and major sea connections;
2. mountain systems and high plateaus;
3. principal watersheds and river basins;
4. prevailing wind belts and ocean currents;
5. broad climate zones and rain shadows;
6. forest, grassland, wetland, desert, and alpine biomes;
7. coastlines, straits, bays, islands, and navigable river reaches;
8. settlements and transport corridors;
9. political borders.

A political border may follow a river, ridge, watershed, language boundary, old treaty, or military frontier. It should not be drawn merely to make a neat map.

### 3.2 Mountains and climate

- Mountain chains influence rainfall, snowpack, river sources, and pass locations.
- A mountain range creates windward and leeward differences; do not place lush forest and deep desert on adjacent slopes without a plausible rain-shadow or current explanation.
- Passes vary by altitude and season. A range can be difficult without being an absolute wall.
- Glacial and snowmelt-fed rivers have seasonal flow changes; downstream agriculture and transport must account for floods and low-water periods.

### 3.3 Rivers and settlements

Every major river must have:
- a plausible source area;
- a connected downstream course;
- tributaries or lakes where appropriate;
- a mouth or terminal basin;
- flood and seasonal behavior;
- communities that use, maintain, tax, or contest it.

Settlements need a reason to exist: water access, a crossing, a harbor, a defensible ridge, a resource, fertile land, a pilgrimage site, an institution, or a route junction.

### 3.4 Sea and island systems

- Seasonal winds, currents, reefs, storms, and safe harbors determine routes and sailing seasons.
- A port is not automatically wealthy: hinterland access, harbor depth, security, tariffs, ship repair, and political stability matter.
- Islands may have different political status: independent ports, federations, tributary islands, protected habitats, or contested territories.
- The southern volcanic island should have a believable freshwater, soil, food, and resupply model. A dragon sanctuary cannot be sustained by scenery alone.

## 4. Existing location anchors

These locations are already named in existing character or chapter data. Their exact coordinates and political affiliations are not yet fixed.

| Anchor ID | Existing name | Known connection | Geographic question |
|---|---|---|---|
| `loc_starting_village` | はじまりの村 | opening area | river crossing, forest edge, road junction, or another existing-story-compatible location? |
| `loc_knowledge_forest` | 知識の森 | early exploration area; Nagi's forest background is relevant but not assumed identical | shared-use forest, protected woodland, ancient observatory zone, or mosaic of all three? |
| `loc_starlit_plain` | 星明かりの平原 | early area and festival setting | agricultural plain, open steppe, river terrace, or elevated basin? |
| `loc_northern_sky_mountains` | 北天の山脈 | existing chapter/region name | northern extension of a larger range or a distinct local range? |
| `loc_windwait_village` | 風待ち村 | Noel's northern home | settlement spacing, winter access, postal route and shelter network |
| `loc_lumin_port` | ルミナ | Haru's southern port hometown | coast, harbor type, hinterland, and sea lanes |
| `loc_windview_dragon_ranch` | 風見竜牧場 | Akari's volcanic island home | volcanic island chain, protected habitat, freshwater and resupply |
| `loc_crystal_palace` | 水晶宮 | Yuna's home/institution | palace-city, fortress complex, capital, or ceremonial seat? |
| `loc_shadow_city` | 影の街・黒鐘通り | Ren's home district | origin of the name, economy, civic order, and relation to nearby cities |
| `loc_starseer_tower` | 星詠みの塔 | Lilia's home and archive | observatory location, institutional independence, access and supply |
| `loc_moon_temple` | 月の聖堂 | Serena's religious and herbal-learning home | pilgrimage route, medical role, local community and authority |
| `loc_royal_capital` | 王都 | Kael, Theo, Mira and Itsuki have different institutional ties here | district layout, jurisdiction, population and access routes |

The four early game areas must be reconciled with the character-origin anchors. Do not assume that similarly themed names refer to the same place without checking story text.

## 5. Provisional regional connectivity hypothesis

A possible first regional network, to be tested against the physical map:

- Northern settlements connect through a maintained frontier road and several seasonal mountain passes.
- The forest belt lies between upland watersheds and the temperate central basin; paths are maintained by local communities and guides.
- The central capital sits on a reliable water and road junction, with a separate administrative, military, archival, craft, and residential district structure.
- A broad plain and river corridor connect the central basin to southern ports.
- Eastern uplands connect to the central basin through a limited number of passes and canyon roads; this makes tolls, bridges, and route security politically significant.
- The southern port connects to volcanic islands through seasonal sea lanes rather than a permanently safe short crossing.
- The Shadow City remains unplaced until its actual economic and political identity is defined.

This is a graph hypothesis, not a commitment to a single linear route.

## 6. Travel model

Do not assign arbitrary travel times. Each route record should eventually include:
- origin and destination IDs;
- route type (road, trail, river, sea, pass);
- normal travel duration and range;
- season and weather modifiers;
- transport mode and load;
- checkpoints, tolls, border controls, and rest stops;
- hazards and closure conditions;
- reliability of the in-world estimate.

Suggested scale labels:
- local: same-day movement or one overnight stop;
- regional: several days with ordinary rest;
- interregional: a week or more, often with multiple route segments;
- intercontinental: sea or multi-stage route with seasonal constraints.

A story scene must not move a character across a large distance without accounting for elapsed time, transport, or an established extraordinary ability.

## 7. Map layers

Maintain separate layers:
1. physical relief and hydrology;
2. climate and biomes;
3. political borders and jurisdictions;
4. roads, trails, rivers, sea lanes and travel time;
5. settlements and population;
6. cultural and linguistic regions;
7. historical sites and contested claims;
8. explored, rumored, restricted, and unknown areas.

Unknown is an in-world knowledge state, not an empty area in the authoring map. Distinguish:
- uncharted by the relevant society;
- charted but inaccessible;
- deliberately withheld or restricted;
- known through unreliable records;
- known to some communities but not to the player.

## 8. Open geographic questions

- What is the actual coastline and how many major landmasses exist?
- Is the central sea enclosed, connected by straits, or open to an ocean?
- Does the northern mountain range connect to the northwestern highlands?
- Where are the major watersheds and what feeds the central river corridor?
- Which winds and currents make the southern island route viable?
- Is the Starseer Tower on the capital's outskirts, a separate highland, or an independent site?
- Is STARLIGHT ACADEMY in the capital, an autonomous port city, or a highland campus?
- Where is the Shadow City, and what real economic role sustains it?

Do not close these questions merely to make the first map look finished.
