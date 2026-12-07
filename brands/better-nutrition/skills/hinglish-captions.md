---
name: hinglish-captions
description: Formats short-form video scripts and SRT subtitles into Better Nutrition's exact Hinglish captioning style.
---

# Skill: Hinglish Short-Form Captions & SRT Formatting

## When to Use
Apply this skill whenever generating on-screen captions, Reels/Shorts subtitles, or `.srt` files for Better Nutrition.

## Strict Formatting Rules
1. **Casing:** Write everything in **lowercase**. Capitalize ONLY proper nouns, brand/product names, and high-impact key words (e.g., `Better Nutrition`, `Zinc`, `Iron`, `Atta`, `XRF`).
2. **Zero Punctuation:** Strip all punctuation marks (`.`, `,`, `?`, `!`, `-`, `;`, `:`). Do not use emojis inside SRT frames.
3. **Frame Length:** Limit every subtitle frame to **2–5 words maximum** for fast mobile reading.
4. **Sentence Boundaries:** Never combine two separate sentences or thoughts into the same frame. Always break onto a new frame when a sentence ends.
5. **Encoding:** All exported `.srt` files MUST be encoded in **UTF-8**.
6. **Language Style:** Natural urban Indian Hinglish—conversational, kitchen-relatable, and easy to read phonetically (e.g., `roti`, `rashan`, `chawal`, `poshan`, `ghar ka khana`).

## Example Transformation

**Raw Script:**
> "Kya aapka regular atta aapko poora nutrition de raha hai? Better Nutrition ka biofortified atta deta hai 2X Zinc aur Iron!"

**Correct Formatted Output (SRT-Ready):**
```text
1
00:00:00,000 --> 00:00:01,400
kya aapka regular Atta

2
00:00:01,400 --> 00:00:02,800
aapko poora nutrition de raha

3
00:00:02,800 --> 00:00:04,200
Better Nutrition ka biofortified Atta

4
00:00:04,200 --> 00:00:05,800
deta hai 2X Zinc aur Iron