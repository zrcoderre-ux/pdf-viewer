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

## Writing your blocks

**New block** opens the editor. A blank is a name in double braces:

    {{Moving party}} demurs to the {{Pleading|Complaint}} of {{Opposing party}}.

`{{Pleading|Complaint}}` offers "Complaint" as the value. `{{Today}}` is
today's date. Stars around words (`*Doe v. Roe*`) make them italic in Word.
The blocks PDF+ starts with are placeholders: edit or delete them.

## Settings

- **Open this window from any program with Ctrl+Alt+B.** Off, only the Text
  blocks button opens it.
- **After Insert, paste the block into the program I was in.** Off, Insert
  copies the block and you press Ctrl+V.
- **Export / Import** keeps your blocks as a file, `PDF+ Text Blocks.json`.
