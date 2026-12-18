// Short scenes: the voice plays the other person, you answer from memory.
// A step is { you: "phrase id" } or { them: "phrase id" } or { them: "words", en: "English", tip: "..." },
// with words written like the phrase files: "arabic|transliteration|meaning ; ...".
// The other person's lines are new and NOT yet checked by a native speaker.
export default [
  {
    id: "taxi", code: "ar", name: "Taxi to the airport",
    intro: "You get into a taxi in Dubai. You greet the driver first.",
    steps: [
      { you: "g1" },
      { them: "وعليكم|wa ʿalaykum|and upon you ; السلام|as-salām|the peace ; وين|wēn|where ; تبي|tabi|you want ; تروح|trūḥ|to go", en: "And peace upon you. Where do you want to go?" },
      { you: "t6" },
      { them: "زين|zēn|OK ; رحلتك|riḥltak|your flight ; الساعة|is-sāʿa|the hour ; كم|kam|how much", en: "OK. What time is your flight?" },
      { you: "h5" },
      { them: "بنوصل|binwaṣil|we'll arrive ; بعد|baʿd|after ; نص|nuṣṣ|half ; ساعة|sāʿa|an hour", en: "We'll get there in half an hour.", tip: "The b- at the start means 'will'." },
      { you: "w7" },
      { them: "وصلنا|waṣalna|we've arrived ; خمسين|khamsīn|fifty ; درهم|dirham|dirhams", en: "Here we are. Fifty dirhams." },
      { you: "b4" },
      { them: "العفو|il-ʿafu|you're welcome ; مع|maʿa|with ; السلامة|s-salāma|safety", en: "You're welcome. Goodbye." },
      { you: "g15" }
    ]
  },
  {
    id: "cafe", code: "ar", name: "Karak at a cafe",
    intro: "You walk up to the counter of a small cafe.",
    steps: [
      { them: "هلا|hala|hello ; والله|wallāh|by God ; شو|shū|what ; تبي|tabi|you want", en: "Hello! What would you like?" },
      { you: "c4" },
      { them: "سكر|sukkar|sugar", en: "Sugar?" },
      { you: "c6" },
      { them: "شي|shay|something ; ثاني|thāni|other", en: "Anything else?" },
      { you: "c2" },
      { them: "تفضل|tfaḍḍal|please, take it", en: "Here you are.", tip: "Also means 'come in' or 'go ahead'." },
      { you: "b4" },
      { them: "بالعافية|bil-ʿāfya|with health", en: "Enjoy!", tip: "Said to someone eating or drinking." },
      { you: "c3" },
      { them: "n11" },
      { you: "g9" }
    ]
  },
  {
    id: "colleague", code: "ar", name: "Meeting a new colleague",
    intro: "Your first morning in a Gulf office. A colleague comes over.",
    steps: [
      { them: "g4" },
      { you: "g12" },
      { them: "g5" },
      { you: "g6" },
      { them: "g7" },
      { you: "m2" },
      { them: "تشرفنا|tsharrafna|we are honoured ; انت|inta|you ; من|min|from ; وين|wēn|where", en: "Nice to meet you. Where are you from?" },
      { you: "g8" },
      { them: "تتكلم|titkallam|you speak ; عربي|ʿarabi|Arabic", en: "Do you speak Arabic?" },
      { you: "m3" },
      { them: "الاجتماع|il-ijtimāʿ|the meeting ; الساعة|is-sāʿa|the hour ; عشر|ʿashr|ten", en: "The meeting is at ten." },
      { you: "b5" },
      { them: "نشوفك|nshūfak|we'll see you ; بعدين|baʿdēn|later", en: "See you later." },
      { you: "g16" }
    ]
  },
  {
    id: "market", code: "ar", name: "Bargaining in a market",
    intro: "A stall in the old souk. You like a scarf.",
    steps: [
      { them: "هلا|hala|hello ; تفضل|tfaḍḍal|please, come in", en: "Hello, come in." },
      { you: "t1" },
      { them: "مية|mīyat|a hundred ; درهم|dirham|dirhams", en: "A hundred dirhams." },
      { you: "t2" },
      { them: "لا|lā|no ; والله|wallāh|by God ; هذا|hādha|this ; زين|zēn|good ; وايد|wāyid|very", en: "No, really, this is very good." },
      { you: "s2" },
      { them: "خلاص|khalāṣ|done ; ثمانين|thamānīn|eighty", en: "OK then, eighty." },
      { you: "s3" },
      { them: "تفضل|tfaḍḍal|here you are", en: "Here you are." },
      { you: "b20" }
    ]
  }
];
