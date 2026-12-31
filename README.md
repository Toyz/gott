# gott

Three keywords make an area in .hack//Infection, Mutation, Outbreak and Quarantine, and no more than those: the same
words are the same field, the same dungeon and the same treasure for everybody. This page works out what they make, down to the
five items a Gott statue draws from, and it does so both ways:

- **What is in this area?** The three keywords are reels. Turn one, or type a keyword or a whole address
  (`Λ Bursting Passed Over Aqua Field`), and see what the statue can give, the boxes, the trapped boxes, the barrels and jars,
  and which foes come, in the field and on each floor. Below the list is the sum that leads there, each number with
  the keyword it is from. The dungeon is drawn floor by floor, its rooms as the game's own map has them, with the shortest
  way through, and beside it stands what else the area is: the level and element the Chaos Gate shows for it, its field and
  sky, its portals, whose weapons it has, its Grunty food, and whether there is a Spring of Myst and what that does.
- **Where is it?** Choose an item or a foe by its name or its kind, and the three keywords to enter for it are there, with
  every other area that has it, the likeliest first, in any of the four games and on any server, or in the
  one you play. An item that is to be had in more than one way can be asked for in each: from the statue, a box, a barrel, as food or
  by a Data Drain. The areas can be narrowed to a keyword, to fewer floors or to weaker foes, and keywords you do not have can be
  left out.

The page takes the colour of the area's element.

Everything is computed in the browser. There is no server.

## How the games do it

1. The three words are a number, and that number is the seed of the area. The same words are always the same
   area.
2. The seed gives the area its tier (1 to 5), its treasure offset and its foe offset (-9 to +10 each), its dungeon's size, its field
   and its weather. A word that sets one of these overrules the seed. Where two do, the one of higher
   priority counts.
3. Field and weather make the element. Each server has a list of 130 items for each element, from weak to
   strong.
4. Every draw is one of five neighbours in such a list, all as likely, from this place on:

   `25 x (tier - 1) + 10 + treasure offset + floor`

   The floor is 0 in the field and 1 on a lake. Past the end of the list every draw is the last item.
5. Which list depends on what is opened:

   | what | where | its list |
   | --- | --- | --- |
   | Gott statue | the last floor | one of the element, and two smaller items of a list for all elements |
   | box | field, lake, floors | 7 in 8 the plain one of the element, 1 in 8 the one trapped boxes have |
   | trapped box | the same, from portals alone | once disarmed the better one, with weapons and armour; sprung a Fortune Wire |
   | barrels, jars | floors | 1 in 3 has something, of a list of the element |

6. The foes are found the same way, three neighbours of the server's list of foes for the element, from
   `25 x (tier - 1) + 10 + foe offset` on, and one further for each floor; a lake counts as a floor in Infection alone. The
   level the Chaos Gate shows is that of the strongest of the field's three. What is drained from a foe is its common item in 50 of 100 Data
   Drains, its uncommon one in 46 and its rare one in 4, as long as there is no infection.
7. The dungeon has two seeds of its own from the same row of draws, and all its rooms, doors, boxes and portals follow from
   them.

The tier is not that level. It only says how far along the lists an area begins, and the game never shows it. In
the data it is `areaLevel`, the game's own name for it.

### Whose weapons

On Delta, Theta and Lambda an element has the weapons of the Twin Blade and of one class more: Heavy Blade for Earth and Fire,
Blademaster for Water, Heavy Axe for Wood, Long Arm for Thunder, Wavemaster for Darkness. On Sigma and Omega that shifts, and the
page says it for each area.

### What is not told

A dungeon's floors are exact. Of a field the page only knows how many of its sixteen places have a portal, 4, 8 or 12, and in an area
of the story all of them, not where they stand. Nor which of the five a box has: that is drawn while one plays, after other draws that go by
what was done until then.

An area of the story may have a place, a field or even the item set by hand, and its dungeon always is. Seven are
maps of their own with no portals. The twenty that begin with `Detestable` have neither portals nor a dungeon. Some are
protected: the gate takes virus cores before it opens the first time, and the page says which.

With `Chronicling` as the first word a Zeit statue stands in the Gott statue's place.

## The data

[`data/`](data) has the tables as JSON, a file a volume, for anyone's use; [its page](data/README.md) says what
is what. They were read from the American discs with
[piney apples](https://github.com/Toyz/piney_apples), an engine rebuild of the four games, which also gave the
answers in `check/` that the tests hold this solver against.

## Working on it

```
npm install
npm run dev      # the page
npm test         # the solver against the engine's answers
npm run build    # dist/, for any static host
```

`src/solver` has no page in it and no dependency: it can be taken as it is. The page is
[Loom](https://github.com/Toyz/loom).

## Licence

The code is [MIT](LICENSE). The typeface is Faculty Glyphic, under the SIL Open Font License. The names in `data/` are the games', which belong to their owners. This is a fan's
work, not affiliated with Bandai Namco or CyberConnect2.
