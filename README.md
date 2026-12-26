![Storybrush, a mod pack for Anywhere RPG](images/cover.jpg)

# Storybrush

**[Download](https://github.com/xShizuChan/Storybrush/archive/refs/heads/main.zip)** · [Install](#install) · [What's in it](#whats-in-it) · [Keys](#keys) · [Good to know](#good-to-know) · [Support](#support)

A free, fan-made mod pack for [Anywhere RPG](https://store.steampowered.com/app/5103870/). It draws your story while you play: scenes, portraits, places, sprites and the world itself, all made on your own PC. It also adds a better map, quest helpers, new looks for the interface and a lot of small comforts.

Not made or endorsed by the game's developer. You need your own copy of the game.

![The game with Storybrush](images/game.jpg)

## Install

You need Windows, the game on Steam, and one of these already installed:

- [Forge Neo](https://github.com/Haoming02/sd-webui-forge-classic) (branch `neo`)
- ComfyUI, the portable version for Windows (not the ComfyUI Desktop app)

Then:

1. [Download the ZIP](https://github.com/xShizuChan/Storybrush/archive/refs/heads/main.zip).
2. Unzip the whole folder anywhere you like.
3. Double-click `Play Anywhere RPG.bat`. If Windows warns you about it, click **More info**, then **Run anyway**.

The first start asks a question or two and sets up the rest: it finds Forge or ComfyUI, looks for a checkpoint, adds the mods, starts everything and puts a shortcut on your desktop. Always start the game with that shortcut. It also puts the mods back after a game update.

With Forge, the first start adds `--api` to its `webui-user.bat`, so the mods can talk to it. The old file is kept next to it.

In the game, press **F7** for the mod menu.

### Updating

[Download the ZIP](https://github.com/xShizuChan/Storybrush/archive/refs/heads/main.zip) again, delete your old mod folder, and start `Play Anywhere RPG.bat` from the new one. Your pictures and settings are kept, because they're saved with the game's files.

### Checkpoint and LoRA

- **Checkpoint:** [Anima](https://huggingface.co/circlestone-labs/Anima) works best. Illustrious and other SDXL checkpoints work too, but furniture and other things come out less neat.
- **Sprite LoRA:** only needed for new walking sprites. Made and tested with [RPG Character Sprite](https://civitai.com/models/1397312) by emon112.

- **LoRAs for things and places:** optional. Pick any style LoRA for your checkpoint in F7 > Setup, and furniture, items and places are drawn with it.

Neither is included here. Each has its own license, so please follow it.

## What's in it

### First person

![The town in first person](images/first-person.jpg)

- Press V to see the world through your own eyes, and V again to go back
- The same town, people and things, now around you: rooms with doors, rooftops, lamps at night, sunsets, rain and snow
- Walk, click and talk as you always do, and drag the mouse to look around

### Your story in pictures

![Scenes drawn while playing](images/scenes.jpg)

- Pictures of what's happening right now, drawn as people talk, or whenever you press F8
- Portraits that show who is talking and their mood
- Everyone keeps the same hair, eyes and clothes in every picture, and in their new walking sprite
- Paintings of new places, dreams when you sleep, and boss intros
- Photos with your friends and wanted posters
- A newspaper about your day, and a storybook of your adventure that you can print or save as a PDF, with a page for every quest you finish
- A card for everyone who travels with you, and a gravestone with your story when you die
- An album of everything so far, a drawn monster book and achievements

<img src="images/newspaper.jpg" alt="The in-game newspaper" width="480">

### A world that's drawn for you

![Four places with redrawn things, arranged furniture and small details](images/plaza.jpg)

- Rooms that make sense: beds and shelves stand along the walls, tables in the middle with their chairs, market stalls in a row, lamps and benches around the fountain
- Rugs, wall pictures, plants, grass and flowers make places look lived in
- New pictures for furniture, trees, barrels and the items in your bag, in four styles: Anime, Painted, 3D or Pixel art. Everything is drawn from the same side and in its real size
- A 3D look without 3D models: smooth figures you see from all eight sides, and light that follows the real shape of people and things, also in first person
- Painted floors, walls, grass and water
- New walking sprites for you and the people near you, drawn from their look, as HD pixel art or in 3D
- Sprites change when someone shapeshifts or changes clothes
- Characters breathe, attack, flinch, cast, jump, bow, cheer and dance
- Don't like a picture? Click "Draw again" and say what you want instead
- Save all your art to one file, so a friend can load it and skip the drawing

### Looks

![Four one-click looks](images/looks.jpg)

- Four one-click looks: Cozy anime, Dark fantasy, Pixel retro and Clean
- Or your own mix: color themes, a color picker, world filters, map styles, petals or embers in the air, movie bars, see-through panels and text size
- Tidy panels: buttons you rarely need show up when you point at them
- Move, resize or hide any panel (F6), with ready-made Minimal and Streamer layouts

### Map and quests

<img src="images/map.jpg" alt="The big map" width="640">

- A painted map with clear names, icons, a line to your quest and the faces of people you've talked to
- Find any place by name and walk there, or add your own pins and notes
- "Take me there", "Auto" and "Do it" buttons for your quest, and a compass
- Hold R for a wheel of things you can do right here
- Suggested answers when someone talks to you, and a Follow button when they lead the way
- The health of enemies close to you

### Fights that count

- Your weapon, armor, attributes and level decide a fight now, with dice for both sides. Click an enemy or press X, and you see every hit right away
- Blows cost no AI turns. Whatever you type in your own words still goes to the game master
- Beaten enemies give experience and carry coins and better gear, up to legendary finds with a power of their own
- Your party no longer asks for permission. They walk up to whoever attacks you and keep fighting until it's over. You can also tell them to attack first or to stay back
- Wounds heal while it's quiet, and Z uses something that heals
- A window at each new level shows what got better and where to put your points

### Classes and skills

- Pick one of six classes at the start of a story, or later: fighter, rogue, ranger, mage, healer or leader. In a modern or sci-fi world they become a brawler, a medic or a sharpshooter
- Each one brings gear, attributes and a skill tree of eight or nine skills that do what they say, like freezing an enemy or a shield for you
- Skills the AI made up for you work right away in a fight too

### Shops and jobs

- Fairer prices, which get better with charisma. Haggle once a day in each shop
- Shops keep what you sell them, pay more for what they deal in, and less when you bring the tenth of the same kind
- Jobs for money: bounties, deliveries, things a shop needs, or a few hours of work

### Extra AI, if you want it

All of the above works without extra AI turns. If you don't mind the cost, F7 > Adventure > Fights has switches for more: the story of how a fight went, names and legends for rare finds, skill names that fit your world, haggling in your own words, and jobs with a story.

### Save points and the time loop

- Set as many save points as you like, and get one by itself when you go to sleep
- Turn on the time loop, and when you die you wake up at the start again. Nobody remembers a thing, except you
- You choose what you keep: nothing, your memories, your level and skills, or your items too. The places you found stay the same
- Let the loop close after a day, three days or a week, if you like it harder
- The load screen is sorted by story, with a picture for each one, and the main menu has a Continue button

### People and your story

- A window with everyone you've met: where they are, what they remember of you and what they said last. Walk there or follow them with one click
- Better names: the AI is told which names are taken, here and in your other worlds, so not everyone is called Elara. You can rename anyone, and your quests and notes follow
- Big world mode, for worlds with hundreds of people: people far away take it slower, so the game doesn't have to
- Your story as a page you can read, search and copy, with a filter for talk, quests or fights

### A tidy bag

- Shelves for weapons, clothes, potions, food, books, keys and more, with a tab for each
- Favorites on top, a dot on new things, and junk that you sell with one button
- See what changes before you wear something, or put on your better gear with one click
- Put a whole shelf into a chest at once, or move just one piece with Ctrl-click

### Fix your world

![Changing the story of the world, and a person's day](images/world.jpg)

- Did the AI slip something into your story that doesn't fit? Change the story behind your world while you play, in F7 > Tools > World
- Find a word like "dragon" in every place, person, quest and note, and correct it right there
- Plan someone's day faster (in edit mode, click a person, then Edit next to their schedule): click the place on the map, move things up and down, copy a day to someone else, fill the empty hours, or let the AI plan it. Undo is there too

### Small comforts

![Four of the menu's tabs](images/menu.jpg)

- A guide with first steps for new players
- Search your bag, your old conversations and the people you've met, and walk to them with one click
- A recap of the day, notes, dice rolls and calendar reminders
- Faces and colors in a cleaner story log, and a "talk only" view
- Tell the game master to keep a line from the story in mind
- Pause when you switch windows or when someone talks to you
- A setup check that says in plain words what's wrong
- One menu for everything, with a search box to find a setting

Everything can be switched off in the menu.

## Keys

| Key | What it does |
| --- | --- |
| F7 | The mod menu |
| V | First person |
| F8 | Draw what's happening right now |
| F2 | Take a photo of the game, without the interface |
| F6 | Move, resize or hide panels |
| R | "What can I do here?" |
| X | Attack the nearest enemy, or stop |
| Z | Heal with something from your bag |
| F10 | Hide or show the whole interface |

You can change these in F7 > Guide.

## Good to know

- Pictures are made with AI on your own PC and take a few seconds each. If you use Forge or ComfyUI for something else at the same time, Storybrush waits its turn.
- Characters who are children or teenagers are only drawn in everyday scenes, in a safe style. Anything romantic or sexual with them in it is never drawn.
- The game's own art is never deleted. To remove the mods, run `Game Mod\Uninstall Game Mod.bat`. Your pictures and the shortcut stay until you delete them.
- If the game doesn't start after an update, use **Verify integrity of game files** in Steam, then start `Play Anywhere RPG.bat` again.
- If something doesn't work, try F7 > Setup > Check my setup first. The full guide is in [README.txt](README.txt).

## Support

Storybrush is free. If you like it and want to leave a tip, you can do that on [Ko-fi](https://ko-fi.com/xshizuchan). Thank you!
