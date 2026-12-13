# Text blocks

Your standard paragraphs (a legal standard, a block of boilerplate), kept
once in PDF+ and put into a draft with their blanks filled in. Nothing here
writes text for you: a block is what you wrote, and a blank is what you
typed or what your hearings sheet says.

## Using one

1. Press **Ctrl+Alt+B** in Word, in Chrome, anywhere, while PDF+ is open. Or
   press **Text blocks** at the top of PDF+.
2. Type a few letters of the block's name, or its short name (`lsdem`), and
   press **Enter**.
3. Fill the blanks. Enter moves to the next empty one. Blanks called Case
   name, Case number, Motion and Hearing date are filled from the hearing
   chosen at the top right.
4. Press **Enter** again. The window goes away and the block is pasted where
   your cursor was.

Ctrl+Enter inserts at once, even with blanks empty; an empty blank goes in as
`[Its name]` so you see it. **Copy** copies the block and leaves the window
open. Esc closes it.

What you type for a hearing (the parties' names) is remembered for that
hearing only, so the next block for the same hearing is already filled.

## The parties

Once a case folder has been open in the text reader with its key, PDF+ knows
the case's parties from the caption. For a hearing in that case, a blank
called Plaintiff, Defendant, Petitioner, Respondent, Cross-complainant or
Cross-defendant (or the plural) is filled with that side's names, and every
other blank, such as Moving party, lists the parties as you type. The line
above the blanks shows who was found. Anything filled can be typed over. The
names are kept in PDF+ only, never in the case folder.

## Writing your blocks

**New block** opens the editor. A blank is a name in double braces:

    {{Moving party}} demurs to the {{Pleading|Complaint}} of {{Opposing party}}.

`{{Pleading|Complaint}}` offers "Complaint" as the value. `{{Today}}` is
today's date. Stars around words (`*Doe v. Roe*`) make them italic in Word.
The blocks PDF+ starts with are placeholders: edit or delete them.

## Tentative skeletons

The **Skeleton** group holds a tentative's empty sections for each kind of
motion: demurrer, motion to strike, the two combined, summary judgment,
summary adjudication, special motion to strike, compel arbitration, attorney
fees, set aside default, and "Other motion" for anything else.

Press **Ctrl+Alt+T** in your draft, then **Enter**. The picker opens on the
skeletons with the one for the chosen hearing's motion in front, and Enter
pastes it. Or open the picker as usual and type `sk` and the motion
(`skdem`, `skmsj`).

Each has NATURE OF PROCEEDINGS, the disposition line, BACKGROUND, REQUEST
FOR JUDICIAL NOTICE, EVIDENTIARY OBJECTIONS (where the motion has evidence),
LEGAL STANDARD, ANALYSIS and CONCLUSION, with `[ ]` wherever you write.
Nothing in one is drafted for you.

They are yours to change: **Edit** one and it stays as you wrote it. Delete
one you never use. **Settings**, **Restore the skeletons** puts them all back
as PDF+ ships them. In the editor `**two stars**` make words bold in Word
and `__two underscores__` underline them.

## Settings

- **Open this window from any program with Ctrl+Alt+B.** Off, only the Text
  blocks button opens it. The same switch covers Ctrl+Alt+T.
- **After Insert, paste the block into the program I was in.** Off, Insert
  copies the block and you press Ctrl+V.
- **Export / Import** keeps your blocks as a file, `PDF+ Text Blocks.json`.
