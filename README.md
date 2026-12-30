# gott

At the end of a dungeon in .hack//Infection, Mutation, Outbreak and Quarantine stands a Gott statue with a
treasure in it. Which treasure is no secret of chance: the three keywords of the area decide it, down to five
items. This page works that out, both ways:

- **What is in the statue?** The three keywords are reels. Turn one, or type a keyword or a whole address
  (`Λ Bursting Passed Over Aqua Field`), and the list the statue draws from rolls to the five items it can give.
  Below is the sum that leads there, each number with the keyword it is from, and what the area is like: the
  level and element the Chaos Gate shows for it, its field and sky, its portals, its floors and rooms, and the
  level of its foes.
- **Where is it?** Choose an item by its name or its kind, and the three keywords to enter for it are there, with
  every other area that can give it, the likeliest first, in any of the four games and on any server, or in the
  one you play. Each says which games it can be entered in. Those can be narrowed to a keyword, to fewer floors or
  to weaker foes, and keywords you do not have can be left out.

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
4. The statue draws one of five neighbours in that list, all as likely, from this place on:

   `25 x (tier - 1) + 10 + treasure offset + floors of the dungeon`

   Past the end of the list every draw is the last item.
5. Two smaller items come with it, drawn from the same place in a list the server has for all elements.
6. The foes are found the same way, three neighbours of the server's list of foes for the element, from
   `25 x (tier - 1) + 10 + foe offset` on, and in the dungeon one further for each floor. The level the Chaos
   Gate shows is that of the strongest of the field's three.

The tier is not that level. It only says how far along the lists an area begins, and the game never shows it. In
the data it is `areaLevel`, the game's own name for it.

A floor of the dungeon has at least the rooms its size gives, and up to four more by chance. Of the field's sixteen
places 4, 8 or 12 have a portal, and in an area of the story all of them.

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
