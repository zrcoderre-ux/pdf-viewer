# Motion guide

A list of steps for each kind of motion, to keep a work-up on track. You tick
each step as you do it. Some lines are questions ("Is a statute of
limitations raised?"): answer Yes or No and the steps that answer calls for
appear. It is a checklist of your own making. It writes nothing and decides
nothing.

## Using it

1. Press **Ctrl+Alt+G**, anywhere, while PDF+ is open. Or press **Motion
   guide** at the top of PDF+.
2. A window comes up at the right of the screen: the steps on the left, other scenarios on the right. It starts on the
   hearing held on Home and on the guide for that hearing's motion. Change
   either at the top.
3. Click a step to tick it. Press **Yes** or **No** on a question.
4. Where a step shows **Insert: (a block's name)**, clicking it opens the
   Text blocks picker on that block and that hearing. Press Enter there and
   it goes into your draft.
5. Where a step shows **Guide: (a title)**, clicking it opens that guide. A
   claude.ai address opens in a Chrome window of its own.

6. Where a step shows **Claude: (a skill's name)**, clicking it copies what
   to say ("Use the cite-worksheet skill.") and opens your Claude project in
   a Chrome window. Paste it in the chat. Paste the project's address once
   in **Settings**, under Your Claude project; until then a new chat opens.

## Other scenarios

The steps are only the essentials of every hearing on that motion. What
comes up in some cases only is in the panel at the right: first the
scenarios of this motion (for a demurrer: uncertainty, statute of
limitations, leave to amend), then those of any motion (a late paper, no
opposition, a request for judicial notice, sanctions).

- A scenario shows its text blocks all the time, so the boilerplate for it
  is one click away whether or not you mark it.
- Click a scenario (or its round button) to mark it **at issue** for this
  hearing. Its steps appear under it, to tick, and count in the progress.
  Click again to take it off.
- **S** goes to the panel's search. Type a word, press Enter to mark the
  first one found, Esc to go back to the steps.
- **Scenarios** at the bottom puts the panel away, and says how many are at
  issue.

In **Edit steps**, a line starting with `+ ` is a scenario and the indented
lines under it are its steps and blocks. The scenarios of any motion are in
the guide **Every motion (scenarios)**, last in the Motion list.

Ticks and answers are kept for each hearing. Another case on the same kind
of motion starts clean. **Start over** clears the hearing in front.

## Keys

| | |
|---|---|
| ↑ ↓ (or K J) | Move the row held |
| Space or Enter | Tick the step held, and go to the next thing to do |
| Y, N | Answer the question held (the same key again takes it back) |
| B | Open the step's text block in the picker |
| G | Open the step's guide |
| C | Copy what to say for the step's Claude skill, and open your Claude project |
| S | Go to the scenarios' search |
| E | Edit the steps |
| Esc | Close the window |

## Making the guides yours

PDF+ ships a starter guide for each kind of motion the tentative skeletons
cover. They are stand-ins: they name things to look at in a guessed order,
and state no law. **Edit steps** changes the guide in front, and **New
guide** writes one for another kind of motion.

A guide is plain text:

```
- A step
  A line under a step with no mark is its note.
  block: lsdem
  guide: Demurrer notes | https://claude.ai/project/…
? A question answered Yes or No
  - A step shown when the answer is Yes
  ? A question asked only after that Yes
    - A step under it
  no:
  - A step shown when the answer is No
```

- `- ` starts a step, `? ` a question and `+ ` a scenario for the side panel.
- Two spaces of indent (or Tab) put a line under the one above.
- `no:` starts the steps a No leads to.
- `block:` names one of your text blocks by its short name or its name.
- `guide:` names a subject matter guide and, after the bar, the address it
  opens.
- `skill:` names one of your Claude skills. After a bar you can write what
  to say to Claude instead of "Use the … skill."

A tick is kept by the step's words: change a step's wording and its tick is
cleared, change the lines around it and it stays.

## Settings

- **Export** writes every guide to `PDF+ Motion Guides.txt`. **Import** adds
  a file's guides; one with the same name replaces yours.
- **Copy the form** copies a description of the form above. Paste it into a
  Claude chat with one of your subject matter guides and ask for the guide
  as steps and questions, then import what it writes.
- **Keep this window on top** holds it over Word.
- **Restore the starter guides** puts the shipped ones back and keeps the
  guides you wrote.
