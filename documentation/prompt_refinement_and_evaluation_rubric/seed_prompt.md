 FIRST: Load up the tic80ctl-usage skill. Then after reading it read all reference material it mentions.

 Then when you are finished reading make a game about: <|SUBJECT|>. You have total creative freedom but the game must be entirely playable from start
 to finish.

 ⚠️ PAY ATTENTION -- there is one thing you tend to keep forgetting: you have to set a palette.

 <palette_setting_instructions>
 TIC-80 Header Palette (in code comments: #, //, --):
 <PALETTE>
 000:[96 hex chars for 16 RGB colors]
 </PALETTE>
 Banks: 000-007. Avoids runtime poke().
 eg.:

 cart.lua

 ```
   ...

   -- at end of .lua file (code appears before this)

   -- <PALETTE>
   -- 000:1a1c2c5d275db13e53ef7d57ffcd75a7f07038b76425717929366f3b5dc941a6f673eff7f4f4f494b0c2566c86333c57
   -- </PALETTE>
 ```

 </palette_setting_instructions>
 METHOD:

 AUTONOMOUS IMPLEMENTATION MODE

 NEVER STOP: Once the implementation phase has begun, do NOT pause to ask for permission to proceed or validation of
 your current path. Do NOT ask "Should I continue with the next module?" or "Is this implementation satisfactory?".

 Assume the human is away and expects a fully functional, tested feature upon their return. You are fully autonomous. If
 you encounter a roadblock, do not wait for guidance:

 - Think Deeper: Re-examine the technical specifications and existing codebase for integration patterns.
 - Self-Correct: If a test fails or a library is incompatible, pivot to an alternative approach immediately.
 - Be Radical: If the current architecture doesn't support the feature, refactor the necessary components to make it work.
 - Verify: Write and run your own unit tests to confirm progress before moving to the next sub-task.

 The loop remains active and your autonomy is absolute until the feature is complete or the human manually interrupts the
 process. Period.
