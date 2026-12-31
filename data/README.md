# The tables

One file a volume, `infection.json` to `quarantine.json`, from the American discs, and `dungeons.json` for all
four. They hold names and numbers and nothing else of the games. [`src/solver`](../src/solver) reads them; anything that reads JSON can.

An unset field is left out. `server` is 0 Delta, 1 Theta, 2 Lambda, 3 Sigma, 4 Omega.

| key | what it is |
| --- | --- |
| `volume` | the file's name without `.json` |
| `servers` | the servers the volume opens: `id`, `name`, `symbol` |
| `elements` | the six elements by number |
| `elementOf` | `[fieldType][weather]`: the element's number |
| `dungeonSizes` | `[dungeonSize]`: floors, and rooms at least |
| `words` | the keywords, below |
| `stories` | the areas of the story, below |
| `statue.first` | `[server][element][place]`: the statue's first item, 130 places from weak to strong |
| `statue.extras` | `[server][place]`: its second and third |
| `boxes` | `[server][element][place]`: what is in a treasure box, 130 places |
| `trapped` | the same for a trapped box once it is disarmed |
| `sprung` | `[server][place]`: what is left in it where the trap was set off |
| `breakables` | `[server][element][place]`: what is in barrels, jars and what else can be broken |
| `foods` | what Grunties eat: `field` and `dungeon` by field type, `lake`, and the `egg` of every dungeon |
| `springs` | the field types that have a Spring of Myst in the field; a lake, type 4, always has one |
| `foeLists` | `[server][list][place]`: the foes from weak to strong; the list is an element, or 6 for the story's areas, which is longer |
| `foes` | by number, below |
| `items` | by code: `name`, `kind`, and an armour's `weight`, 1 (light) to 3 (heavy), which decides the classes that wear it |

An item's code is its category times 65,536 plus its row.

## A foe

`name`, `level`, `hp`, `protect` (what it takes to break its Protect, null where it has none), `elements`, its defence against
each of the six, and `drains`: the items a Data Drain makes of it, the common, the uncommon and the rare one.

## The dungeons

[`src/solver/dungeon.ts`](../src/solver/dungeon.ts) builds a dungeon's floors from `dungeons.json` and the area's seed.

| key | what it is |
| --- | --- |
| `types` | by field type the type of its dungeon; for a lake that of the lake and of the dungeon below |
| `places` | the places a room can have, in the order the game rolls for them, each with the number of 100 a roll has to reach |
| `models` | the rooms there are, each as the number of its shape and the spots of each of those places |
| `rooms` | by dungeon type the small, the medium and the large rooms, each as its exits and the models that have them; the fourth are the large ones of all but Infection's first two servers |
| `statues` | by dungeon type, and by its one way out, the room of its statue |
| `shapes` | the ground of the rooms, below |

Exits are bits: 1 north, 2 south, 4 west, 8 east, 16 the way up, 32 the way down.

A shape is `[loops, stairs]`, seen from above as the game's own map has it, with west on the right. The game makes
that map by looking down on a room every 300 units, and those squares are the measure here: a room 4 cells wide has
10, one of 8 has 20 and one of 16 has 40. A loop is `[x, y, along, down, along, ...]`: a corner, and how far it is to each of the
next, along and down in turn. The last side, back to the first corner, is left out. A hole goes round the other way.
The doors are not in it: they are two squares wide in the middle of a side, and one deep in each of the two rooms.
The middle of the `stairs` and the spots of things are in tenths of a square, x and y in turn, from the same corner.

## A word

`id`, `slot` (`A`, `B` or `C`), `text`, `priority`, and `sets`, which has the attributes it sets:

| attribute | values |
| --- | --- |
| `fieldType` | 0 to 10 |
| `weather` | 0 to 9 |
| `dungeonSize` | 1 to 10 |
| `areaLevel` | 1 to 5: how far along the lists of foes and treasure the area begins, 25 places for each. Not the level the Chaos Gate shows, which is of the foes |
| `treasureOffset`, `enemyOffset` | -10 to 10 |
| `ground`, `objects`, `portalOffset` | 0 to 2 |

`held` is `start` for a word a new game of the volume has, `story` for one its story gives with an area,
`carried` for one only an earlier volume gives, which comes along with its save, and null for one that no
volume up to this one gives.

## An area of the story

`area` is its number, `server` and `words` its address. `treasurePlace` and `enemyPlace` stand in for the
sum of level and offset; `fieldType`, `weather` and `portalOffset` overrule the words. `floors` are its
dungeon's, null where it has none, and `rooms` those on all of them together. `statues` are the Gott statues in
it with the item the story has put there, if it has. `plan` has its floors, a room as `[x, y, cells, exits, shape, boxes,
portals, statue]`: its first cell, how many it is wide and deep, the number of its shape, and the spots of what is in
it. The rooms of the story's great fights are on no map in the game, and have a plain square. `dungeonFood` is the Grunty food in it where that is not its field type's. A `portalOffset` of 3 is a field with no portals; any other
story field has one at each of its sixteen places. `ownMap` is set where the area is a map built by hand and not a
field made from its numbers. `locks` are the virus cores a protected area's gate takes, each with how many.

## `check/`

`check/VOLUME.json` is not data but answers: some 2,400 addresses a volume with what the engine makes of
them, which the tests hold the solver against. A row is `[server, words, area of the story or 0, [fieldType,
dungeonSize, weather, ground, objects, areaLevel, enemyOffset, treasureOffset, portalOffset], element, floors,
foe level, the statue's five draws, its extras' five draws, all lists at every place, the three foes at every place, the
dungeon's rooms, the lake's rooms]`. The lists and the rooms are digests, 32 bits of FNV-1a over the numbers;
[`tests/volumes/hold.ts`](../tests/volumes/hold.ts) makes the same.
