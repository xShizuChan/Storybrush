Storybrush
==========

A fan-made mod pack for Anywhere RPG. Not made or endorsed by the game's developer. You need your own copy of the game.
The floors, walls and new pictures are made with AI, on your own PC.

START
-----
1. Unzip the whole folder somewhere you want to keep it, like your Documents.
2. Double-click  Play Anywhere RPG.bat

That's it. The first time, it asks a question or two, then does the rest by itself:
  - finds your Forge or ComfyUI
  - looks for a checkpoint, and tells you where to get one if there is none
  - adds the mods
  - starts Forge or ComfyUI, then the game
  - puts a shortcut on your desktop for next time

Always start the game this way. It also puts the mods back after a game update.

You need: the game on Steam, and one of these, already installed:
  - Forge Neo   https://github.com/Haoming02/sd-webui-forge-classic  (branch "neo")
  - ComfyUI, the portable version for Windows (not the ComfyUI Desktop app)
If Windows warns you about the file, click "More info", then "Run anyway".
With Forge, the first start adds --api to its webui-user.bat, so the mods can talk to it. The old file is kept as webui-user.bat.bak.
If Forge was open and it says it can't talk to it, close Forge and start again.


UPDATING
--------
Download the new version, delete your old mod folder, and start Play Anywhere RPG.bat from the new one.
Your pictures and settings are kept: they're saved with the game's files, not in this folder.
Coming from a version that still has an "output" folder with pictures in it? Copy that folder, and scene_settings.json
if it's there, into the new one before you start.


CHECKPOINT AND LORA
-------------------
Use the ones you like. Choose them in the game: F7 > Setup > Choose a checkpoint or LoRA.
New walking sprites are drawn in HD: at double size, then shrunk, so they are sharp (Forge only; turn it off there if it's too slow).
You can mix up to 4 sprite LoRAs, each with its own strength. Keep the one that draws the walking sheet at 1 and start the others at 0.6.
  - Checkpoint: Anima checkpoints work best. Illustrious and similar ones (SDXL) work too, but things
    like furniture come out less neat. Others, like Flux, only work if you select them in Forge first.
    Anima (free for personal use): https://huggingface.co/circlestone-labs/Anima
  - LoRAs for things and places: optional. Any style LoRA for your checkpoint. Furniture, items, perk icons and
    paintings of places are then drawn with it. New pictures use it; for older ones there's Art > Draw again.
  - Sprite LoRA: only needed for new walking sprites. Everything else works without one. It must be made
    for your checkpoint's type and draw a character from the front, sides and back, in 3 columns and 4 rows.
    It's only used for walking sprites, never for portraits or anything else. Pick None to turn it off.
    Made and tested with this one, for Anima: https://civitai.com/models/1397312  (RPG Character Sprite, by emon112)
Each checkpoint and LoRA has its own license. Please follow it.


KEYS
----
F7   the mod menu
V    first person: see the world through your own eyes. V again goes back.
     W and S walk, A and D step aside, Q and E turn you, dragging the mouse looks around.
F8   draw what's happening right now
F2   take a photo of the game, without the interface
X    attack the nearest enemy, or stop. You can also click an enemy.
Z    heal with something from your bag
F6   move, resize or hide parts of the screen (with ready-made Minimal and Streamer layouts)
R    "What can I do here?" Hold it for a wheel of things to do
You can change the mod's keys: F7 > Guide > Change the mod's keys.
F10  hide or show the whole interface
Esc  close a picture, newspaper, or poster

The first time, a welcome screen shows these keys and lets you pick a look.


WHAT'S IN THE MENU (F7)
-----------------------
The pages are in seven groups: Help, Look, Pictures, People, Adventure, Tools and Setup. The box at the top finds a setting by its name.

Sprites    New walking sprites for you and people near you, drawn from their look.
           Pick pixel art, or 3D for smooth figures that you see from all eight sides. 3D takes two drawings for each person.
           They also change by themselves when someone shapeshifts, or when you change clothes.
           Everyone keeps the same hair, eyes and clothes in all their pictures. This tab shows what they're drawn as.
           Characters move more too: they breathe, lunge when they attack, flinch when hurt, cast, jump, bow,
           cheer and dance. This moves the sprites you already have, so it needs no drawing and works with all of them.
Pictures   Who is talking, with their mood. Paintings of new places. Dreams when you sleep.
           Boss intros. Photos with your friends. Wanted posters. A newspaper.
           A storybook of your adventure that you can print or save as a PDF, with a page for every quest you finish.
           A gravestone with your story when you die, with buttons that take you back to your newest save or the start of your time loop.
Album      Every place, photo, dream, and boss so far, plus achievements.
Party      A card for everyone who travels with you: their picture, health, and what they last said.
Monsters   A drawn page for each animal and enemy you meet.
Tools      Find people you've met, and walk to them or follow them. Search old conversations. Copy the whole story. Notes.
           Pause when you switch windows or when someone talks to you. Dice rolls.
Folders    Opens the folders where your pictures are saved, and shows how many there are and their size.
           Don't want them all? Turn off saving for scenes, paintings and photos, or faces. Those pictures are then
           thrown away when you close the game, unless you open one and press "Save this picture".
Looks      One-click looks: Cozy anime, Dark fantasy, Pixel retro, Clean. Or mix your own:
           the interface design (Modern or the game's own), color themes or
           your own colors with a color picker, world filters, map styles, petals or fireflies in the air, movie bars,
           see-through panels, text size, and a faded interface. This tab works without Forge.
Art        New pictures for things in the world, like barrels, beds and trees, and for items in your bag,
           in four styles: Anime, Painted, 3D or Pixel art. Painted floors, walls, grass and water.
           Light follows the real shape of things and people, so they look round and not like cards. You can turn that off.
           While this is on, the game leaves these pictures to the mod, so nothing is drawn twice.
           It also draws everyone's portraits and your perk icons. Ones the game already made are replaced
           a few at a time as you play. A portrait you picked yourself is left alone,
           unless it's exactly 256 by 256 like the game's own. The old ones are kept in forge-art\before.
           The corner of the screen shows how far along it is, with a pause button.
           Don't like one? Click "Draw again" and say what you want, like "make it a round table".
           Things are drawn from the front and stand in the world in their real size. Pictures from an older version
           are used until the new ones are ready.
           Rooms and places: furniture is arranged when you first come to a place. Beds and shelves stand along the walls,
           tables in the middle, stalls in rows. Things the story adds later stay where it puts them. "Put everything back"
           undoes it. Rugs, wall pictures and plants are only for looks: they aren't in your save and you can walk through them.
           Share your art: save all your drawings to one file. A friend can load it and skip the drawing.
Map        A painted map with clear names, icons for inns, shops and shrines, and a star where your quest goes next.
           The round button on the minimap (or a right-click on it) opens the big map.
           On the big map: a box to find any place and walk there, a dotted line to your quest,
           faces of people you've talked to, and land you haven't walked through is dimmed.
Helpers    "Take me there" and "Auto" on the quest panel walk you to your quest. A compass at the top.
           At the quest star the button becomes "Do it" and does the step for you. "Ask around" shows when the step names no place yet.
           When someone talks to you: a few answers to pick from, and Follow to walk after them. Walk yourself to stop.
           The health of enemies close to you.
           Point at a line in the story log and click the pin: the game master keeps it in mind (Journal > Notes).
           Notes when the game master is resting (H), panels are hidden (U), pictures are off, or perk points are unspent.
           Shops are listed in F7 > Guide. The "Edit mode" button is hidden (T still works; F7 > Setup shows it again).
           A color and a face for each speaker in the story log, and "talk only". Technical lines are hidden.
Fights     Weapon, armor, attributes and level decide a fight, with dice for both sides, and you see each hit right away. It costs no AI turns.
           Click an enemy or press X. You keep hitting until it's over, and walking away gets you out. Anything you type in your own
           words still goes to the game master, and so does trouble with someone peaceful.
           Your health grows with your level and strength. Enemies carry coins and sometimes better gear. Wounds heal slowly
           while it's quiet.
           Your party no longer asks for permission. Click the button with their mode in the fight bar, or use F7 > Fights, to change it:
           Defend us (they fight whoever comes for you, until it's over), Attack first (they go for every enemy they see, unless you
           sneak) or Stay back. They can be knocked down, but these blows never kill them. Little children always stay back.
           A bar shows your enemy, your skills and what you can heal with. A window opens at each new level.
           Turn "Real fights" off and the AI decides everything, like in the plain game.
           Extra AI is here too, all off: the story of how a fight went, names for rare finds, skill names that fit your world,
           haggling in your own words, jobs with a story. Each one uses AI turns, which can cost points.
Class      Six classes with their own gear, attributes and skill tree. You're asked once in a new story. For a story you already
           play, pick one here. Changing it gives back the points you spent. The tree is in the Character window (P).
Trade      Fairer prices, and shops that keep what you sell them. A Haggle and a Jobs button in every shop.
           Your jobs are listed here and in the journal. The game checks and pays them by itself.
Saves      Save points: as many as you like, also by itself when you go to sleep (the last 5 nights are kept).
           The time loop: pick a save point, right now, or the beginning of your story as the start. When you die, "Wake up"
           on the gravestone takes you back there. Everyone forgets what happened, and the dead are alive again.
           The first time, a window asks what you keep: nothing, memories, level and skills, or items too, and whether the places
           you found stay the same. You can change that here any time. It can also go back every day, 2 days, 3 days or week,
           or at once when you die. How the last loop ended is saved, so you can return to it. It uses no AI.
           The beginning can only be picked in stories you start from now on.
           The load screen is sorted by story, and the main menu has a Continue button.
People     Everyone you've met: where they are, what they remember of you and what they said last. Walk there, follow them,
           read what you talked about, or give them another name. Your quests, notes and their memories use the new name too.
           "Better names for new people" tells the AI which names are taken, here and in your other worlds.
           Big world mode is for worlds with hundreds of people: the ones far away take it slower. Off unless you turn it on.
           The story so far: a page you can read, search, filter and copy. The book button in the story log opens it too.
Bag        Shelves with a tab for each kind of thing. Click a thing to make it a favorite or junk. In a shop, "Sell junk" puts all
           of it in the basket. A green dot marks new things. Point at clothes or weapons to see what changes if you wear them,
           and "Wear better gear" puts the best on. In a chest, Ctrl-click moves one piece, and a button puts a whole shelf away.
World      The story behind your world, which the AI reads before everything it writes. If something in it doesn't fit, change it here
           while you play. What the AI remembers of older events can be changed too, if your save has that.
           "Find a word everywhere" shows every place, person, quest and note with that word in it, so you can correct it.
           The Schedule window (edit mode with T, click a person, Edit) has new buttons: pick the place on the map, move things up and
           down, copy a day to someone else, fill the empty hours, a day or night shift, undo, or let the AI plan the day.
           In a time, the up and down keys change it by 15 minutes, with Shift by an hour.
Today      A recap of the day: where you were, who you talked with, and the day's pictures.
           Right-click the map to add your own pin with a note. Click a pin to change or delete it.
First person  See the world through your own eyes (V). How wide you see, names above people, and whether you look where you walk.
Setup      "Check my setup" tells you in plain words if something is wrong.
           Guide: first steps for new players, where your quest is, and the keys (F7 > Guide).
           "Tidy panels" hides buttons you rarely need until you point at their panel.
           Move, resize and hide panels (F6). A small "F7 Mods" button you can close. A search box in your bag. Reminders before things on your calendar.

Everything can be switched off in the menu.


GOOD TO KNOW
------------
- New pictures take a few seconds each and are drawn one at a time. After that they're saved and show up right away.
- Using Forge or ComfyUI for something else? New pictures wait until it's free. You can turn that off in F7 > Setup.
- In a new area the three nearest things are drawn right away, then one every 40 seconds, so your PC
  can breathe. Want it all sooner? F7 > Art > Speed > As fast as possible.
- New towns start empty: the game itself is still making the people. The corner of the screen tells you.
  F7 > Setup > "Get towns and villages ready from further away" makes that wait shorter.
- If the game's story AI runs on your own PC, the mods wait while it makes a new place.
- The game's own art is never deleted. Pick "Original" in the Art tab to get it back.
- It doesn't matter which model is selected in Forge. The mods use the checkpoint from
  F7 > Setup and put your own choice back afterwards.
- Everything is saved in two places. F7 > Folders opens them. You can delete pictures you don't want there.
    Scene pictures: %APPDATA%\Anywhere RPG\storybrush\output
    Everything else: %APPDATA%\Anywhere RPG, in "forge-art" and "forge-sprites".
- Your scene pictures are also at http://127.0.0.1:8188/gallery
  (8288 instead of 8188 with ComfyUI).
- Characters who are children or teenagers, or who wear a school uniform, are drawn only in everyday scenes
  and in a safe style. Anything romantic or sexual with them in it is never drawn.
  If your checkpoint's name says it's made for adult pictures, they aren't drawn at all.
  An adult counted as underage by mistake? The message says why. For your own character, put an age in the look,
  like "40-year-old man". That also overrules the voice age the game picked when it made the world.


EXTRA SETTINGS
--------------
scene_settings.json is in %APPDATA%\Anywhere RPG\storybrush after the first picture. You can change the style ("prefix"),
picture size, steps, and seconds between automatic pictures ("min_gap_secs").
The size only sets how many pixels a scene gets. Its shape is chosen in F7 > Pictures > Scene shape.

To choose a different Forge or ComfyUI folder, delete launcher.json in that same folder.

The game can also use Forge for its own images:
Options > AI Images > Image service = ComfyUI, URL = http://127.0.0.1:8188


IF SOMETHING GOES WRONG
-----------------------
First try F7 > Setup > Check my setup.

F7 does nothing              Start the game with Play Anywhere RPG.bat, not from Steam.
"Pictures are off"           Same thing. The helper between the game and Forge isn't running.
"The mods could not be added"  The game updated and the mods need an update too. The game still works without them.
The game updated just now     Close it and start it again with Play Anywhere RPG.bat, so the mods are put back.
The game doesn't start       In Steam, right-click the game > Properties > Installed Files > Verify integrity of game files.
                             That puts the original files back. Then start Play Anywhere RPG.bat again.
Pictures are slow            Forge may be busy with other pictures. New ones wait in line.
Anything else                Look in bridge.log and bridge-errors.log in this folder.

To remove the mods, run  Game Mod\Uninstall Game Mod.bat
Your pictures and the desktop shortcut stay. Delete them yourself if you don't want them (F7 > Folders shows where the pictures are).
People with a new walking sprite get a plain one from the game. To give them their own back, press "Original sprite" in F7 > Sprites first.


SUPPORT
-------
Storybrush is free. If you like it and want to leave a tip: https://ko-fi.com/xshizuchan
Thank you!
