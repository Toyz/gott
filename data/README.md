# The tables

One file a volume, `infection.json` to `quarantine.json`, from the American discs. They hold names and
numbers and nothing else of the games. [`src/solver`](../src/solver) reads them; anything that reads JSON can.

An unset field is left out. `server` is 0 Delta, 1 Theta, 2 Lambda, 3 Sigma, 4 Omega.

| key | what it is |
| --- | --- |
| `volume` | the file's name without `.json` |
| `servers` | the servers the volume opens: `id`, `name`, `symbol` |
| `elements` | the six elements by number |
| `elementOf` | `[fieldType][weather]`: the element's number |
| `springDungeon` | `[fieldType]`: whether the dungeon is a spring's, one floor and no statue |
| `dungeonSizes` | `[dungeonSize]`: floors, and rooms at least |
| `words` | the keywords, below |
| `stories` | the areas of the story, below |
| `statue.first` | `[server][element][place]`: the statue's first item, 130 places from weak to strong |
| `statue.extras` | `[server][place]`: its second and third |
| `foeLevels` | `[server][list][place]`: the highest level among the foes there; the list is an element, or 6 for a story area |
| `items` | by code: `name`, `kind`, and an armour's `weight`, 1 (light) to 3 (heavy), which decides the classes that wear it |

An item's code is its category times 65,536 plus its row.

## A word

`id`, `slot` (`A`, `B` or `C`), `text`, `priority`, and `sets`, which has the attributes it sets:

| attribute | values |
| --- | --- |
| `fieldType` | 0 to 10 |
| `weather` | 0 to 9 |
| `dungeonSize` | 1 to 10 |
| `areaLevel` | 1 to 5: how far along the lists of foes and treasure the area begins, 25 places for each. Not the level the Chaos Gate shows, which is in `foeLevels` |
| `treasureOffset`, `enemyOffset` | -10 to 10 |
| `ground`, `objects`, `portalOffset` | 0 to 2 |

`held` is `start` for a word a new game of the volume has, `story` for one its story gives with an area,
`carried` for one only an earlier volume gives, which comes along with its save, and null for one that no
volume up to this one gives.

## An area of the story

`area` is its number, `server` and `words` its address. `treasurePlace` and `enemyPlace` stand in for the
sum of level and offset; `fieldType`, `weather` and `portalOffset` overrule the words. `floors` are its
dungeon's, null where it has none, and `rooms` those on all of them together. `statues` are the Gott statues in
it with the item the story has put there, if it has. A `portalOffset` of 3 is a field with no portals; any other
story field has one at each of its sixteen places. `ownMap` is set where the area is a map built by hand and not a
field made from its numbers. `locks` are the virus cores a protected area's gate takes, each with how many.

## `check/`

`check/VOLUME.json` is not data but answers: some 2,400 addresses a volume with what the engine makes of
them, which the tests hold the solver against. A row is `[server, words, area of the story or 0, [fieldType,
dungeonSize, weather, ground, objects, areaLevel, enemyOffset, treasureOffset, portalOffset], element, floors,
foe level, the first item's five draws, the extras' five draws]`.
