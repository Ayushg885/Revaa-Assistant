(() => {
  const numberWords = {
    one: 1,
    first: 1,
    two: 2,
    second: 2,
    three: 3,
    third: 3,
    four: 4,
    fourth: 4,
    five: 5,
    fifth: 5,
    six: 6,
    sixth: 6,
    seven: 7,
    seventh: 7,
    eight: 8,
    eighth: 8,
    nine: 9,
    ninth: 9,
    ten: 10,
    tenth: 10,
    eleven: 11,
    eleventh: 11,
    twelve: 12,
    twelfth: 12,
    thirteen: 13,
    fourteenth: 14,
    fourteen: 14,
    fifteen: 15,
    fifteenth: 15,
    sixteen: 16,
    sixteenth: 16,
    seventeen: 17,
    seventeenth: 17,
    eighteen: 18,
    eighteenth: 18,
    nineteen: 19,
    nineteenth: 19,
    fifteen: 15,
    twenty: 20,
    thirty: 30,
    forty: 40,
    "forty five": 45,
    sixty: 60,
    ek: 1,
    pehla: 1,
    pehli: 1,
    do: 2,
    doosra: 2,
    dusra: 2,
    dusri: 2,
    teen: 3,
    teesra: 3,
    char: 4,
    chautha: 4,
    paanch: 5,
    paanchva: 5,
    chhe: 6,
    saat: 7,
    aath: 8,
    nau: 9,
    das: 10,
    एक: 1,
    पहला: 1,
    पहली: 1,
    दो: 2,
    दूसरा: 2,
    तीन: 3,
    तीसरा: 3,
    तीसरी: 3,
    चार: 4,
    चौथा: 4,
    पांच: 5,
    पाँच: 5,
    पांचवां: 5,
    छह: 6,
    सात: 7,
    आठ: 8,
    नौ: 9,
    दस: 10,
    "११": 11,
    "१२": 12,
    "१३": 13,
    "१४": 14,
    "१५": 15,
    "१६": 16,
    "१७": 17,
    "१८": 18,
    "१९": 19,
    "२०": 20,
  };

  function normalizeTranscript(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/\b(please|could you|can you|would you|hey revaa|revaa)\b/g, " ")
      .replace(/[^a-z0-9\u0900-\u097f ]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function result(action, transcript, extra = {}, confidence = 0.9) {
    const domain = domainFor(action);
    const targetLabel = String(extra.target || "").toLowerCase();
    const riskyTarget =
      action === "clickElement" &&
      /submit|pay|purchase|delete|remove account|send message/.test(
        targetLabel,
      );
    return {
      domain,
      action,
      parameters: { ...extra },
      confidence,
      transcript,
      requiresConfirmation:
        action === "closeAllTabs" || action === "submitForm" || riskyTarget,
      ...extra,
    };
  }

  // Action registry is the dispatch contract shared by parser results and the
  // conflict audit. Aliases remain expressed by the focused matchers below.
  const COMMAND_REGISTRY = Object.freeze({
    clickElement: "mouse", googleLogin: "mouse", openLinkInNewTab: "mouse", unsupportedPointer: "mouse", focusElement: "mouse", focusNextInteractive: "mouse", focusPreviousInteractive: "mouse", closePopup: "mouse", focusMainContent: "mouse",
    typeText: "keyboard", pressKey: "keyboard", keyboardShortcut: "keyboard", deletePreviousWord: "keyboard", focusNextInput: "keyboard", focusPreviousInput: "keyboard", focusSearchBox: "keyboard", focusNamedInput: "keyboard",
    nextSlide: "browser", previousSlide: "browser", openTab: "browser", openGestureCamera: "browser", closeGestureCamera: "browser", closeTab: "browser", closeAllTabs: "browser", nextTab: "browser", previousTab: "browser", switchTab: "browser", reopenClosedTab: "browser", browserBack: "browser", browserForward: "browser", reloadPage: "browser", openUrl: "browser", searchWeb: "browser", findInPage: "browser", zoomIn: "browser", zoomOut: "browser", resetZoom: "browser", scrollPage: "browser", scrollTo: "browser", slideDown: "browser", slideUp: "browser", scrollContinuously: "browser", scrollContainer: "browser", stopScrolling: "browser", navigateToBrowserPage: "browser", browserFullscreen: "browser", exitBrowserFullscreen: "browser", scrollTarget: "browser",
    nextShort: "youtube", previousShort: "youtube",
    unknown: "system", cancel: "system", confirm: "system", decline: "system",
    ...Object.fromEntries("forward nextVideo searchYouTube openSearch navigateTo seekTo seekPercent openSearchResult openRecommendation selectVideo skipAd closeAd hideAd reportAd openAdInfo previousVideo description toggleFullscreen exitFullscreen fullscreen theaterMode miniPlayer ambientMode playerControls setCaptions setCaptionLanguage setQuality changeQuality shufflePlaylist repeatPlaylist addToQueue unlikeVideo likeVideo unsubscribe subscribe openChannel openNotifications openProfileMenu playerSettings sortComments setPlaybackSpeed normalSpeed faster slower setVolume unmute mute volumeUp volumeDown rewind restart play pause".split(" ").map((action) => [action, "youtube"])),
  });

  function domainFor(action) {
    if (COMMAND_REGISTRY[action]) return COMMAND_REGISTRY[action];
    /* istanbul ignore next: unregistered legacy YouTube actions still route compatibly */
    if (action === "unknown" || action === "cancel" || action === "confirm" || action === "decline") return "system";
    return "youtube";
  }

  function parseNumber(value) {
    const raw = String(value || "").toLowerCase();
    const token = raw.replace(/[०-९]/g, (digit) =>
      String("०१२३४५६७८९".indexOf(digit)),
    );
    return Number(token) || numberWords[token] || numberWords[raw] || 0;
  }

  function extractDuration(text) {
    const units =
      /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|forty five|sixty|ek|do|teen|char|paanch|das|एक|दो|तीन|चार|पांच|पाँच|दस)\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?|घंटे?|मिनट|सेकंड)\b/g;
    let seconds = 0;
    let found = false;
    for (const match of text.matchAll(units)) {
      const count = parseNumber(match[1]);
      const unit = match[2];
      const multiplier = /hour|hr|घंट/.test(unit)
        ? 3600
        : /minute|min|मिनट/.test(unit)
          ? 60
          : 1;
      seconds += count * multiplier;
      found = true;
    }
    const hindiUnits =
      /([\d०-९]+|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|दस|ग्यारह|बारह|पंद्रह|बीस|तीस|चालीस|पचास|साठ)\s*(घंटे?|मिनट|सेकंड)/g;
    const hindiNumbers = {
      एक: 1,
      दो: 2,
      तीन: 3,
      चार: 4,
      पांच: 5,
      पाँच: 5,
      छह: 6,
      सात: 7,
      आठ: 8,
      नौ: 9,
      दस: 10,
      ग्यारह: 11,
      बारह: 12,
      पंद्रह: 15,
      बीस: 20,
      तीस: 30,
      चालीस: 40,
      पचास: 50,
      साठ: 60,
    };
    for (const match of text.matchAll(hindiUnits)) {
      const count =
        Number(match[1]) ||
        parseNumber(match[1]) ||
        hindiNumbers[match[1]] ||
        0;
      seconds +=
        count * (/घंट/.test(match[2]) ? 3600 : /मिनट/.test(match[2]) ? 60 : 1);
      found = true;
    }
    return found ? seconds : null;
  }

  function extractOrdinal(text) {
    const devanagariNumber = text.match(/[०-९]+/);
    if (devanagariNumber) return parseNumber(devanagariNumber[0]);
    const numeric = text.match(/\b(\d[\d,]*(?:st|nd|rd|th)?)\b/);
    if (numeric) return Number(numeric[1].replace(/[,](?=\d{3}\b)/g, "").replace(/(?:st|nd|rd|th)$/i, "")) || 0;

    const hindi = text.match(/(एक|पहला|पहली|दूसरा|दूसरी|तीन|तीसरा|तीसरी|चौथा|चौथी|पांचवां|पाँचवां|पांचवी|पाँचवी|२०|१[०-९]|१०|१|२|३|४|५|६|७|८|९)/);
    if (hindi) return parseNumber(hindi[1]);
    const hinglish = text.match(/\b(ek|pehla|pehli|doosra|dusra|dusri|teen|teesra|teesri|chautha|paanchva)\b/);
    if (hinglish) return parseNumber(hinglish[1]);

    const values = {
      zero: 0, one: 1, first: 1, two: 2, second: 2, three: 3, third: 3,
      four: 4, fourth: 4, five: 5, fifth: 5, six: 6, sixth: 6,
      seven: 7, seventh: 7, eight: 8, eighth: 8, nine: 9, ninth: 9,
      ten: 10, tenth: 10, eleven: 11, eleventh: 11, twelve: 12, twelfth: 12,
      thirteen: 13, thirteenth: 13, fourteen: 14, fourteenth: 14,
      fifteen: 15, fifteenth: 15, sixteen: 16, sixteenth: 16,
      seventeen: 17, seventeenth: 17, eighteen: 18, eighteenth: 18,
      nineteen: 19, nineteenth: 19, twenty: 20, twentieth: 20,
      thirty: 30, thirtieth: 30, forty: 40, fortieth: 40,
      fifty: 50, fiftieth: 50, sixty: 60, sixtieth: 60,
      seventy: 70, seventieth: 70, eighty: 80, eightieth: 80,
      ninety: 90, ninetieth: 90, hundred: 100, hundredth: 100,
      thousand: 1000, thousandth: 1000, million: 1000000, millionth: 1000000,
      billion: 1000000000, billionth: 1000000000,
    };
    let best = 0;
    const tokens = text.split(" ");
    for (let start = 0; start < tokens.length; start++) {
      if (!(tokens[start] in values)) continue;
      let total = 0;
      let group = 0;
      let end = start;
      for (; end < tokens.length; end++) {
        if (tokens[end] === "and") continue;
        if (!(tokens[end] in values)) break;
        const value = values[tokens[end]];
        if (value === 100 || value === 1000) {
          group = Math.max(1, group) * value;
          if (value === 1000) { total += group; group = 0; }
        } else group += value;
      }
      best = total + group;
      if (best > 0) return best;
    }
    return 0;
  }

  function extractQuery(transcript) {
    const raw = String(transcript || "").trim();
    const match = raw.match(
      /^(?:search(?:\s+youtube)?(?:\s+for)?|find\s+videos?\s+about|यूट्यूब\s+पर\s+खोजो)\s+(.+?)\s*$/i,
    );
    return match?.[1]?.trim() || "";
  }

  function isNonSpeechTranscript(value) {
    const text = String(value || '').trim();
    if (!text || /[♪♫♬♩]/u.test(text) || /^[\s.。，…!?,_-]+$/u.test(text)) return true;
    // Inspect annotations before normalization removes their brackets.
    return /(?:\[|\(|<\|)\s*(?:(?:(?:soft|quiet|loud|upbeat|dramatic) )?music(?: playing)?|musical interlude|background music|instrumental(?: music)?|blank[ _-]?audio|no[ _-]?(?:speech|audio)|silence|silent|noise|background noise|applause|clapping|laughter|laughing|inaudible|unintelligible|nocaptions|संगीत|मौन)\s*(?:\]|\)|\|>)/iu.test(text);
  }
  function parseExactCommand(transcript) {
    const original = String(transcript || "").trim();
    if (isNonSpeechTranscript(original)) return result("unknown", transcript, {}, 0);
    if (/^(close|turn off)\s+revaa$/i.test(original))
      return result("cancel", transcript, {}, 1);
    const text = normalizeTranscript(original);
    if (!text) return result("unknown", transcript, {}, 0);
    // Contradictory paired operations are never dispatched, regardless of which
    // more-specific matcher would otherwise happen to run first.
    const contradictory = [
      [/\b(play|resume|continue)\b/, /\b(pause|stop)\b/],
      [/\bmute\b/, /\bunmute\b/],
      [/\b(next video|next song|agla video)\b/, /\b(previous video|previous song|pichla video)\b/],
      [/\b(forward|skip ahead)\b/, /\b(rewind|backward)\b/],
      [/\b(close|open) (?:the )?tab\b/, /\b(open|close) (?:the )?tab\b/],
    ];
    if (/\b(and then|then|and)\b/.test(text) && contradictory.some(([a, b]) => a.test(text) && b.test(text)))
      return result("unknown", transcript, {}, 0);
    if (/^(?:next slide|next ppt slide|agla slide|agli slide|slide aage|अगली स्लाइड|अगला स्लाइड)(?: (?:karo|please|करो))?$/.test(text)) return result("nextSlide", transcript);
    if (/^(?:previous slide|prev slide|last slide|pichli slide|pichla slide|slide peeche|पिछली स्लाइड|पिछला स्लाइड)(?: (?:karo|please|करो))?$/.test(text)) return result("previousSlide", transcript);
    // Bare forward is a media seek. Browser history requires the explicit "browser" prefix.
    if (/^(forward|go forward|move forward|skip ahead|aage badho|aage chalao|aage karo|आगे बढ़ो|आगे चलाओ|आगे करो)$/.test(text))
      return result("forward", transcript, { seconds: 10 });
    if (/^(back|backward|go backward|move back)$/.test(text))
      return result("rewind", transcript, { seconds: 10 });
    if (/^(skip this|skip this video|skip video)$/.test(text))
      return result("nextVideo", transcript);
    if (
      /^(cancel|go to sleep|stop listening( now)?|stop microphone|close revaa|turn off revaa|बस|बंद करो|सुनना बंद करो)$/.test(
        text,
      )
    )
      return result("cancel", transcript, {}, 1);
    if (/^(confirm|yes confirm|पुष्टि करो)$/.test(text))
      return result("confirm", transcript, {}, 1);
    if (/^(decline|no cancel|मत करो)$/.test(text))
      return result("decline", transcript, {}, 1);
    if (/^(?:don t|do not|never|mat)\b|^मत /.test(text)) return result("unknown", transcript, {}, 0);

    if (/^(?:open camera|camera kholo|camera open karo|open hand gestures|कैमरा खोलो)$/.test(text)) return result("openGestureCamera", transcript);
    if (/^(?:close camera|stop camera|turn off (?:the )?camera|camera band karo|camera close karo|कैमरा बंद करो)$/.test(text)) return result("closeGestureCamera", transcript);
    if (/^(?:do login|login karo|login kar do|log in karo|sign in karo|google se login(?: karo| kar do)?|gmail se login(?: karo| kar do)?|(?:log ?in|sign ?in|continue) with (?:google|gmail)|(?:google|gmail) (?:login|sign in)|गूगल से लॉगिन(?: करो)?|लॉगिन करो)$/.test(text)) return result("googleLogin", transcript);
    const findQuery = original.match(/^(?:find (?:on|in) (?:this |the )?page|search this (?:page|site) for)\s+(.+)$/i);
    if (findQuery) return result("findInPage", transcript, { query: findQuery[1].trim() });
    const webQuery = original.match(/^(?:search (?:the )?web for|search google for)\s+(.+?)\s*$/i);
    if (webQuery) return result("searchWeb", transcript, { query: webQuery[1].trim() });
    if (/^(next short|next sword|agla short|अगला शॉर्ट)$/.test(text)) return result("nextShort", transcript);
    if (/^(previous short|pichla short|पिछला शॉर्ट)$/.test(text)) return result("previousShort", transcript);
    const query = extractQuery(original);
    if (query) return result("searchYouTube", transcript, { query });
    if (/^(search|खोजो)$/.test(text)) return result("openSearch", transcript, { voiceSearch: true });
    if (
      /^(open search|open youtube search|youtube search|यूट्यूब खोजो)$/.test(
        text,
      )
    )
      return result("openSearch", transcript);

    const routes = [
      [
        /^(go to |go back to |open )?(youtube )?(home|homepage|home page|मुखपृष्ठ|होम)( please)?$/,
        "/",
      ],
      [/^(go to |open )?(youtube )?subscriptions?$/, "/feed/subscriptions"],
      [/^(open )?(youtube )?shorts$/, "/shorts"],
      [/^(go to |open )?(youtube )?history$/, "/feed/history"],
      [/^(open )?(watch later|later list)$/, "/playlist?list=WL"],
      [/^(open )?(liked videos|likes)$/, "/playlist?list=LL"],
      [/^(open )?(my )?playlists?$/, "/feed/playlists"],
      [/^(open )?(my )?library$/, "/feed/library"],
      [/^(open )?(youtube )?trending$/, "/feed/trending"],
      [/^(open )?music( videos)?$/, "/feed/music"],
      [/^(open )?gaming( videos)?$/, "/gaming"],
      [/^(open )?(educational videos|education)$/, "/feed/courses"],
    ];
    for (const [pattern, path] of routes)
      if (pattern.test(text)) return result("navigateTo", transcript, { path });

    if (/^(?:(?:open|create)(?: a)? (?:new )?tab|(?:new |naya |नया )?tab (?:kholo|open karo|banao)|(?:नया )?टैब खोलो)$/.test(text))
      return result("openTab", transcript);
    if (/^(close|dismiss) (the )?(popup|pop up|dialog|modal)$/.test(text))
      return result("closePopup", transcript);
    if (/^close (this |current )?tab$|^tab band karo$/.test(text))
      return result("closeTab", transcript);
    if (/^close (all|every) tabs$|^tabs band karo$/.test(text))
      return result("closeAllTabs", transcript, {
        confirmationText:
          "Close all other tabs and keep this Revaa tab open? Say confirm to continue.",
      });
    if (/^(reopen|restore) (the )?(last )?closed tab$/.test(text))
      return result("reopenClosedTab", transcript);
    if (/^(?:(?:next|switch to next) tab|(?:next|agla|agale) tab(?: (?:pe|par))?(?: (?:jao|kholo|karo))?|अगला टैब(?: खोलो| पर जाओ)?)$/.test(text))
      return result("nextTab", transcript);
    if (/^(?:(?:previous|prev|switch to previous) tab|(?:previous|prev|pichla|pichle) tab(?: (?:pe|par))?(?: (?:jao|kholo|karo))?|पिछला टैब(?: खोलो| पर जाओ)?)$/.test(text))
      return result("previousTab", transcript);
    if (/^(?:tab|टैब)$/.test(text)) return result("pressKey", transcript, { key: "tab" });
    const tabIndex = text.match(
      /^(?:switch to |go to |select )?tab(?: by index)?\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)$/,
    );
    if (tabIndex)
      return result("switchTab", transcript, {
        index: parseNumber(tabIndex[1]),
      });
    if (/^browser back$|^पीछे जाओ$/.test(text))
      return result("browserBack", transcript);
    if (/^browser forward$|^go forward page$/.test(text))
      return result("browserForward", transcript);
    if (/^(reload|reload page|refresh page)$/.test(text))
      return result("reloadPage", transcript);
    if (/^zoom in$/.test(text)) return result("zoomIn", transcript);
    if (/^zoom out$/.test(text)) return result("zoomOut", transcript);
    if (/^(reset zoom|default zoom)$/.test(text))
      return result("resetZoom", transcript);
    if (/^(?:exit|close) browser full ?screen$/.test(text)) return result("exitBrowserFullscreen", transcript);
    if (/^(?:enter )?browser full ?screen$/.test(text)) return result("browserFullscreen", transcript);
    const browserPage = text.match(
      /^open (browser )?(history|downloads|bookmarks)$/,
    );
    if (browserPage)
      return result("navigateToBrowserPage", transcript, {
        page: browserPage[2],
      });

    const rawUrl = original.match(
      /^(?:open|go to|navigate to)\s+(https?:\/\/\S+|(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?)$/i,
    );
    if (rawUrl) {
      const url = /^https?:\/\//i.test(rawUrl[1])
        ? rawUrl[1]
        : `https://${rawUrl[1]}`;
      return result("openUrl", transcript, { url });
    }
    const newTabLink = original.match(
      /^(?:open|click)\s+(?:the )?(.+?)\s+in a new tab$/i,
    );
    if (newTabLink)
      return result("openLinkInNewTab", transcript, {
        target: newTabLink[1].trim(),
      });

    if (/^(focus|open) search box$/.test(text))
      return result("focusSearchBox", transcript);
    if (/^(focus|go to) (the )?(main )?(page )?content$|^(focus|go to) main$/.test(text))
      return result("focusMainContent", transcript);
    if (/^(next|move to next) input( field)?$/.test(text))
      return result("focusNextInput", transcript);
    if (/^(previous|prev|move to previous) input( field)?$/.test(text))
      return result("focusPreviousInput", transcript);
    const namedInput = original.match(
      /^focus (?:the )?(.+?) (?:input|field)$/i,
    );
    if (namedInput)
      return result("focusNamedInput", transcript, {
        name: namedInput[1].trim(),
      });
    const dictatedText =
      original.match(/^(?:type|write|enter text)\s+([\s\S]+)$/i) ||
      original.match(/^([\s\S]+)\s+लिखो$/);
    if (dictatedText)
      return result("typeText", transcript, { text: dictatedText[1].trim() });
    if (/^delete previous word$/.test(text))
      return result("deletePreviousWord", transcript);
    const clipboardShortcut = text.match(/^(select all|copy|cut|paste|undo|redo|copy all|paste here|undo last|redo last)$/);
    if (clipboardShortcut) {
      const aliases = { "copy all": "select all", "paste here": "paste", "undo last": "undo", "redo last": "redo" };
      return result("keyboardShortcut", transcript, { shortcut: aliases[clipboardShortcut[1]] || clipboardShortcut[1] });
    }
    const keyCommand = text.match(
      /^press (enter|escape|esc|tab|shift tab|space|backspace|delete|home|end|up|down|left|right|control [a-z]|ctrl [a-z]|alt [a-z]|command [a-z])$/,
    );
    if (keyCommand) {
      const key = keyCommand[1];
      const chord = key.match(/^(?:control|ctrl|command) ([acvxzy])$/);
      const shortcuts = { a: "select all", c: "copy", v: "paste", x: "cut", z: "undo", y: "redo" };
      if (chord) return result("keyboardShortcut", transcript, { shortcut: shortcuts[chord[1]] });
      const aliases = { esc: "escape", up: "arrowup", down: "arrowdown", left: "arrowleft", right: "arrowright" };
      return result("pressKey", transcript, { key: aliases[key] || key });
    }

    if (/^(stop scrolling|stop scroll)$/.test(text))
      return result("stopScrolling", transcript);
    const continuousScroll = text.match(/^(?:scroll continuously (down|up)|continuously scroll (down|up)|scroll (down|up) continuously|keep scrolling (down|up)|(?:lagatar|continuously) (neeche|upar) scroll(?: karo)?|(?:neeche|upar) (?:lagatar )?scroll (?:karte raho|karo continuously))$/);
    if (continuousScroll) {
      const direction = /\b(?:up|upar)\b/.test(text) ? "up" : "down";
      return result("scrollContinuously", transcript, { direction });
    }
    const containerScroll = text.match(
      /^scroll (down|up) inside (?:the )?(.+)$/,
    );
    if (containerScroll)
      return result("scrollContainer", transcript, {
        direction: containerScroll[1],
        target: containerScroll[2],
      });

    const ordinalClick = text.match(
      /^click (?:the )?(\d+|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth) (button|link|element)$/,
    );
    if (ordinalClick)
      return result("clickElement", transcript, {
        index: parseNumber(ordinalClick[1]),
        role: ordinalClick[2],
        target: "",
      });
    if (/^(move to|focus|mouse) next interactive element$|^(mouse )?click next (button|link|control)$/.test(text))
      return result("focusNextInteractive", transcript);
    if (/^(move to|focus|mouse) previous interactive element$|^(mouse )?click previous (button|link|control)$/.test(text))
      return result("focusPreviousInteractive", transcript);
    if (/^(click|click here|क्लिक करो)$/.test(text))
      return result("clickElement", transcript, { target: "" });
    const clickTarget = original.match(
      /^(?:click|press|activate)(?:\s+(?:on|the))?\s+(.+)$/i,
    );
    if (clickTarget)
      return result("clickElement", transcript, {
        target: clickTarget[1].trim(),
      });
    if (
      /\b(double click|right click|long press|hover over|drag|drop|move cursor|move mouse|move pointer|release pointer|click and hold)\b/.test(
        text,
      )
    ) {
      const operation =
        text.match(
          /\b(double click|right click|long press|hover over|drag|drop|move cursor|move mouse|move pointer|release pointer|click and hold)\b/,
        )?.[1] || "pointer action";
      return result("unsupportedPointer", transcript, { operation });
    }
    const namedTarget = original.match(/^focus (?:on |the )?(.+)$/i);
    if (namedTarget) return result("focusElement", transcript, { target: namedTarget[1].trim() });

    const conflictingCommands =
      /\b(pause|stop|play|resume|continue|mute|unmute|next|previous|forward|rewind|faster|slower|fullscreen)\b.*\b(and|then)\b.*\b(pause|stop|play|resume|continue|mute|unmute|next|previous|forward|rewind|faster|slower|fullscreen)\b/;
    if (conflictingCommands.test(text))
      return result("unknown", transcript, {}, 0);

    const rawTimestamp = original.match(
      /\b(?:at|to|from)\s+(\d{1,2}):(\d{2})\b/i,
    );
    if (rawTimestamp && /\b(play|seek|jump|go|start)\b/i.test(original)) {
      return result("seekTo", transcript, {
        seconds: Number(rawTimestamp[1]) * 60 + Number(rawTimestamp[2]),
      });
    }
    const percentage = original.match(
      /\b(?:jump|seek|go)\s+(?:to\s+)?(\d{1,3})\s*(?:percent\b|%)/i,
    );
    if (percentage)
      return result("seekPercent", transcript, {
        percent: Math.min(100, Number(percentage[1])),
      });
    const duration = extractDuration(text);

    // Resolve playback seeking before generic "skip/next video" intents. A bare
    // forward command always means a short seek; video navigation must be explicit.
    if (duration !== null && /\b(forward|skip ahead|go forward|skip)\b|आगे बढ़ो|आगे करो|aage karo|aage badhao/.test(text))
      return result("forward", transcript, { seconds: duration });
    if (/^(forward|go forward|move forward|skip ahead)$|^(आगे बढ़ो|आगे करो|aage karo|aage badho)$/.test(text))
      return result("forward", transcript, { seconds: 10 });

    const ordinal = extractOrdinal(text);
    const standaloneVideoOrdinal = /^(?:play|open|select)(?: the)? (?:number )?(?:(?:\d[\d,]*(?:st|nd|rd|th)?)|(?:[a-z]+(?: [a-z]+){0,3})|(?:एक|पहला|पहली|दूसरा|तीसरा))$/.test(text);
    const hindiVideoOrdinal = /(?:वीडियो|video)/.test(text) && /(?:खोलो|चलाओ|play|open|chalao|karo)/.test(text);
    if (ordinal && (/\b(video|recommendation|result|one)\b|वीडियो/.test(text) || standaloneVideoOrdinal || hindiVideoOrdinal)) {
      if (/\b(search result|result)\b/.test(text))
        return result("openSearchResult", transcript, { index: ordinal });
      if (
        /\b(right|recommendation|recommended)\b|दाईं तरफ|दाईं ओर|दाएं तरफ/.test(
          text,
        )
      )
        return result("openRecommendation", transcript, { index: ordinal });
      if (/\b(play|open|select|go to|move to)\b|खोलो|चलाओ|kholo|chalao|karo/.test(text))
        return result("selectVideo", transcript, { index: ordinal });
    }

    if (
      /\bskip (?:this |the |current )?(?:ad|advertisement)s?\b|\b(?:ad|advertisement)s? skip (?:karo|kar do)\b|(?:विज्ञापन|ऐड|एड) स्किप करो/.test(
        text,
      )
    )
      return result("skipAd", transcript);
    if (/\b(close ad|dismiss ad)\b/.test(text))
      return result("closeAd", transcript);
    if (/\b(hide ad)\b/.test(text)) return result("hideAd", transcript);
    if (/\b(report ad)\b/.test(text)) return result("reportAd", transcript);
    if (/\b(ad information|ad info)\b/.test(text))
      return result("openAdInfo", transcript);

    if (/\b(skip intro)\b/.test(text))
      return result("forward", transcript, {
        seconds: 30,
        note: "intro skip uses a 30-second seek",
      });
    if (/\b(skip outro)\b/.test(text))
      return result("seekTo", transcript, { edge: "end" });
    if (
      /\b(next|next recommended video|next video|play next|play another video|skip this video|skip video)\b|अगला वीडियो|अगली वीडियो|अगला चलाओ|वीडियो स्किप करो|agla video chalao|agla chalao/.test(
        text,
      ) || /^skip$/.test(text)
    ) {
      if (duration === null) {
        return result("nextVideo", transcript);
      }
    }
    if (/\b(previous song|play previous in playlist)\b/.test(text))
      return result("previousVideo", transcript, { mode: "playlist" });
    if (
      /\b(previous video again|previous video|play previous|go to previous video|go to the previous video|previous|prev)\b|पिछला वीडियो|पीछे जाओ|pichla video kholo/.test(
        text,
      ) &&
      duration === null
    )
      return result("previousVideo", transcript);
    if (/\b(slide down|swipe down)\b/.test(text))
      return result("slideDown", transcript);
    if (/\b(slide up|swipe up)\b/.test(text))
      return result("slideUp", transcript);

    if (/\b(sort comments)\b/.test(text)) return result("sortComments", transcript);
    if (/\b(go to comments|open comments|comments)\b|कमेंट्स पर जाओ/.test(text))
      return result("scrollTarget", transcript, { target: "comments" });
    if (
      /\b(go to description|open description|expand description)\b/.test(text)
    )
      return result("description", transcript, { expanded: true });
    if (/\b(collapse description)\b/.test(text))
      return result("description", transcript, { expanded: false });
    if (
      /\b(go to recommended videos|go to related videos|open related videos)\b/.test(
        text,
      )
    )
      return result("scrollTarget", transcript, { target: "recommendations" });
    if (/\b(scroll to the top|scroll to top)\b/.test(text))
      return result("scrollTo", transcript, { edge: "top" });
    if (/\b(scroll to the bottom|scroll to bottom)\b/.test(text))
      return result("scrollTo", transcript, { edge: "bottom" });
    const pixelScroll = text.match(
      /\bscroll\s+(down|up)\s+by\s+(\d+)\s+pixels?\b/,
    );
    if (pixelScroll)
      return result("scrollPage", transcript, {
        direction: pixelScroll[1],
        pixels: Number(pixelScroll[2]),
      });
    if (
      /\b(scroll down one screen|scroll down a screen|move down one screen|page down)\b/.test(
        text,
      )
    )
      return result("scrollPage", transcript, {
        direction: "down",
        screens: 1,
      });
    if (
      /\b(scroll up one screen|scroll up a screen|move up one screen|page up)\b/.test(
        text,
      )
    )
      return result("scrollPage", transcript, { direction: "up", screens: 1 });
    if (
      /\b(scroll (a little )?down|move down|scroll more down|नीचे स्क्रॉल करो|थोड़ा नीचे स्क्रॉल करो|thoda neeche scroll karo)\b/.test(
        text,
      )
    )
      return result("scrollPage", transcript, {
        direction: "down",
        pixels: /more|थोड़ा|thoda/.test(text) ? 600 : 300,
      });
    if (
      /\b(scroll (a little )?up|move up|scroll more up|ऊपर स्क्रॉल करो|थोड़ा ऊपर स्क्रॉल करो|thoda upar scroll karo)\b/.test(
        text,
      )
    )
      return result("scrollPage", transcript, {
        direction: "up",
        pixels: /more|थोड़ा|thoda/.test(text) ? 600 : 300,
      });
    if (/\b(scroll down)\b/.test(text))
      return result("scrollPage", transcript, {
        direction: "down",
        pixels: 500,
      });
    if (/\b(scroll up)\b/.test(text))
      return result("scrollPage", transcript, { direction: "up", pixels: 300 });

    if (/\b(toggle fullscreen)\b/.test(text))
      return result("toggleFullscreen", transcript);
    if (/\b(exit full ?screen|leave full ?screen|close full ?screen|normal screen|minimize video)\b|fullscreen band karo|chhoti screen karo|wapas normal karo|छोटी स्क्रीन करो|छोटा स्क्रीन करो|वापस नॉर्मल करो/.test(text))
      return result("exitFullscreen", transcript);
    if (/\b(fullscreen|full screen|go fullscreen|make it fullscreen|expand video)\b|फुल स्क्रीन करो|वीडियो फुलस्क्रीन में करो|बड़ा स्क्रीन करो|bada screen karo/.test(text))
      return result("fullscreen", transcript);
    if (/\b(theater mode|theatre mode|cinema mode)\b/.test(text))
      return result("theaterMode", transcript, {
        enabled: !/exit|off/.test(text),
      });
    if (/\b(toggle mini ?player)\b/.test(text))
      return result("miniPlayer", transcript, { mode: "toggle" });
    if (/\b(exit mini ?player)\b/.test(text))
      return result("miniPlayer", transcript, { mode: "exit" });
    if (/^(?:mini|mini karo)$|\b(mini ?player)\b/.test(text))
      return result("miniPlayer", transcript, { mode: "enter" });
    if (/\b(ambient mode)\b/.test(text))
      return result("ambientMode", transcript, {
        enabled: !/off|disable/.test(text),
      });
    if (/^(hide|show) player controls$/.test(text))
      return result("playerControls", transcript, { visible: text.startsWith("show") });

    if (/\b(toggle subtitles|toggle captions)\b/.test(text))
      return result("setCaptions", transcript, { enabled: "toggle" });
    if (/\b(captions? off|turn captions? off|disable subtitles?)\b/.test(text))
      return result("setCaptions", transcript, { enabled: false });
    if (/\b(english subtitles?|hindi subtitles?)\b/.test(text))
      return result("setCaptionLanguage", transcript, {
        language: /hindi/.test(text) ? "Hindi" : "English",
      });
    if (
      /\b(captions? on|turn captions? on|enable subtitles?|show captions?)\b|सबटाइटल चालू करो/.test(
        text,
      )
    )
      return result("setCaptions", transcript, { enabled: true });

    const quality = text.match(/\b(144|240|360|480|720|1080|1440|2160)\s*p\b/);
    if (quality)
      return result("setQuality", transcript, { quality: `${quality[1]}p` });
    if (/^(?:set (?:quality to )?(?:full )?h\s*d|(?:full )?h\s*d (?:karo|kar do|mein karo)|एचडी करो)$/.test(text))
      return result("setQuality", transcript, { quality: "1080p" });
    if (/\b(auto quality|automatic quality)\b/.test(text))
      return result("setQuality", transcript, { quality: "auto" });
    if (/\b(increase video quality|higher quality)\b/.test(text))
      return result("changeQuality", transcript, { direction: 1 });
    if (/\b(decrease video quality|lower quality)\b/.test(text))
      return result("changeQuality", transcript, { direction: -1 });

    if (/\b(shuffle playlist)\b/.test(text))
      return result("shufflePlaylist", transcript);
    if (/\b(toggle repeat|repeat playlist|repeat on|repeat off)\b/.test(text))
      return result("repeatPlaylist", transcript, {
        mode: /toggle/.test(text) ? "toggle" : /off/.test(text) ? "off" : "on",
      });
    if (/\b(add to queue)\b/.test(text))
      return result("addToQueue", transcript);
    if (/\b(next song|play next in playlist)\b/.test(text))
      return result("nextVideo", transcript);

    if (/\b(unlike video|remove like)\b/.test(text))
      return result("unlikeVideo", transcript);
    if (/\b(like video|like this video)\b/.test(text))
      return result("likeVideo", transcript);
    if (/\b(unsubscribe)\b/.test(text))
      return result("unsubscribe", transcript);
    if (/\b(subscribe)\b/.test(text)) return result("subscribe", transcript);
    if (/\b(?:open|go to) (?:this |the |current )?channel\b|is channel (?:par jao|kholo)|यह चैनल खोलो/.test(text))
      return result("openChannel", transcript);
    if (/\b(open notifications)\b/.test(text))
      return result("openNotifications", transcript);
    if (/\b(open profile menu|open account menu)\b/.test(text))
      return result("openProfileMenu", transcript);
    if (/\b(open settings|close settings)\b/.test(text))
      return result("playerSettings", transcript, {
        open: !/close/.test(text),
      });

    const speedRaw =
      original.match(
        /\b(?:set\s+)?speed\s+(?:to\s+)?(0?\.\d+|[1-3](?:\.\d+)?)\s*x?\b/i,
      ) || original.match(/\b(0?\.\d+|[1-3](?:\.\d+)?)\s*x\b/i);
    if (speedRaw)
      return result("setPlaybackSpeed", transcript, {
        speed: Number(speedRaw[1]),
      });
    if (/\b(normal speed|normal playback|one x|1x)\b|सामान्य गति/.test(text))
      return result("normalSpeed", transcript);
    if (
      /\b(faster|speed up|increase speed|increase playback speed)\b|तेज चलाओ|गति बढ़ाओ|tez chalao/.test(
        text,
      )
    )
      return result("faster", transcript);
    if (
      /\b(slower|slow down|decrease speed|decrease playback speed)\b|धीमा चलाओ|गति घटाओ|dheema chalao/.test(
        text,
      )
    )
      return result("slower", transcript);

    const volumePercent = original.match(
      /\b(?:set\s+)?volume\s+(?:to\s+)?(\d{1,3})\s*(?:%|percent\b)/i,
    );
    if (volumePercent)
      return result("setVolume", transcript, {
        volume: Math.min(100, Number(volumePercent[1])),
      });
    const volumeDelta = original.match(
      /\b(?:increase|decrease) volume by (\d{1,3})\s*%/i,
    );
    if (volumeDelta)
      return result(
        /increase/.test(original.toLowerCase()) ? "volumeUp" : "volumeDown",
        transcript,
        { amount: Math.min(100, Number(volumeDelta[1])) / 100 },
      );
    if (/\b(maximum volume|max volume)\b/.test(text))
      return result("setVolume", transcript, { volume: 100 });
    if (/\b(minimum volume|min volume)\b/.test(text))
      return result("setVolume", transcript, { volume: 0 });
    if (
      /\b(unmute|turn (the )?sound on)\b|आवाज चालू करो|आवाज़ चालू करो|awaaz chalu karo/.test(
        text,
      )
    )
      return result("unmute", transcript);
    if (
      /\b(mute|turn (the )?sound off)\b|आवाज बंद करो|आवाज़ बंद करो|awaaz band karo/.test(text)
    )
      return result("mute", transcript);
    if (
      /\b(volume up|increase volume|make it louder|louder)\b|आवाज बढ़ाओ|आवाज़ बढ़ाओ|volume badhao|awaaz badhao/.test(
        text,
      )
    )
      return result("volumeUp", transcript, { amount: 0.1 });
    if (
      /\b(volume down|decrease volume|make it quieter|quieter)\b|आवाज कम करो|आवाज़ कम करो|volume kam karo|awaaz kam karo/.test(
        text,
      )
    )
      return result("volumeDown", transcript, { amount: 0.1 });

    if (
      /\b(replay last|rewind)\b|((\bgo back\b|\bback\b|पीछे जाओ)\s+.*(seconds?|secs?|minutes?|mins?))|das second peeche karo|^peeche karo$/.test(
        text,
      ) ||
      (duration !== null && /पीछे करो/.test(text))
    ) {
      return result("rewind", transcript, { seconds: duration || 10 });
    }
    if (
      /\b(skip ahead|go forward|skip)\b|आगे बढ़ो|आगे करो|दस सेकंड आगे करो|aage karo|aage badhao/.test(
        text,
      )
    ) {
      return result("forward", transcript, { seconds: duration || 10 });
    }
    if (/\b(restart|replay)\b|फिर से चलाओ|dobara chalao/.test(text))
      return result("restart", transcript);
    if (
      /\b(go to beginning|start from beginning|from the beginning)\b|शुरू से चलाओ/.test(
        text,
      )
    )
      return result("seekTo", transcript, { seconds: 0 });
    if (/\b(go to end|jump to the end)\b/.test(text))
      return result("seekTo", transcript, { edge: "end" });
    if (/\b(play from|seek to|jump to|go to)\b/.test(text) && duration !== null)
      return result("seekTo", transcript, { seconds: duration });
    if (
      /\b(play|resume|continue|start|unpause)( the video| playback| playing| it)?\b|\bkeep watching\b|चलाओ|चालू करो|फिर से चलाओ|वीडियो चलाओ/.test(
        text,
      )
    )
      return result("play", transcript);
    if (
      /\b(pause|stop|hold)( the video| playing| it)?\b|\bquiet the video\b|वीडियो रोक दो|रोक दो|रोकें|रुको/.test(
        text,
      )
    )
      return result("pause", transcript);

    return result("unknown", transcript, {}, 0);
  }


  // Grammar vocabulary spans every registered action; payload words are never rewritten.
  const correctionWords = [...new Set((Object.keys(COMMAND_REGISTRY).join(' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase() +
    ' the for to and then on in at by this that with all here now please move play pause resume stop start next previous forward backward rewind seek jump seconds minutes hours percent volume mute unmute faster slower normal speed playback video videos number first second third fourth fifth sixth seventh eighth ninth tenth open close search youtube google web browser history downloads bookmarks home homepage music subscriptions shorts liked watch later playlist queue captions subtitles quality fullscreen screen theater mini player ambient controls description notifications profile settings channel subscribe unsubscribe like unlike shuffle repeat skip hide report info advertisement ads tab tabs switch reload refresh zoom reset focus main content input field type write enter text delete word select copy cut paste undo redo press escape space backspace control command shift alt continuously scroll scrolling down up left right top bottom page click button link check uncheck toggle submit form cancel confirm decline karo kholo chalao badhao ghatao aage pichla agla awaaz awaz neeche upar pehla dusra teesra band wapas खोजो खोलो चलाओ वीडियो आवाज बढ़ाओ घटाओ आगे पीछे नीचे ऊपर बंद करो स्क्रीन').split(/\s+/).filter(w => w.length >= 3))];
  const homophones = { paws: 'pause', pawse: 'pause', scrole: 'scroll', youtub: 'youtube' };
  function editDistance(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  // A contextual bandit: normalized utterance is the context, fixed command is
  // the arm; explicit feedback or verified outcomes supply rewards. No random exploration.
  const learningKey = 'revaaCommandLearning';
  const learningCommands = ['pause video', 'play video', 'mute', 'unmute', 'fullscreen', 'exit fullscreen', 'scroll down', 'scroll up', 'scroll continuously down', 'scroll continuously up', 'mini player', 'exit mini player', 'next video', 'previous video', 'next short', 'previous short', 'volume up', 'volume down', 'rewind', 'forward', 'restart video', 'faster', 'slower', 'normal speed', 'stop scrolling', 'scroll to top', 'scroll to bottom', 'next tab', 'previous tab', 'browser back', 'browser forward', 'zoom in', 'zoom out', 'reset zoom', 'theater mode', 'skip ad', 'captions on', 'captions off'];
  let learningModel = { version: 1, entries: [] };
  function learningContext(text) {
    const raw = String(text || '').trim();
    if (!raw || raw.length > 100 || isNonSpeechTranscript(raw) ||
        /\b(?:not|never|dont|don't|no|mat|nahi|nahin|and|then|search|type|write|open|confirm|cancel)\b|मत|नहीं/iu.test(raw) ||
        parseExactCommand(raw).action !== 'unknown') return '';
    const key = raw.toLowerCase().replace(/\s+/g, ' ');
    return key.split(' ').length <= 8 ? key : '';
  }
  function cleanLearningModel(model) {
    return { version: 1, entries: (model?.version === 1 && Array.isArray(model.entries) ? model.entries : [])
      .filter(e => e && typeof e.context === 'string' && learningContext(e.context) === e.context &&
        learningCommands.includes(e.command) && Number.isFinite(e.q) && e.q >= -1 && e.q <= 1 &&
        Number.isInteger(e.count) && e.count > 0 && e.count <= 10000)
      .slice(-200).map(e => ({ context: e.context, command: e.command, q: e.q, count: e.count, source: e.source === 'automatic-outcome' ? e.source : 'user-reward' })) };
  }
  function rewardCommand(model, phrase, command, reward, source = 'user-reward') {
    const context = learningContext(phrase);
    if (!context || !learningCommands.includes(command) || ![1, -1].includes(reward))
      throw new Error('Use a short misheard phrase and a supported command. Exact commands and protected text cannot be trained.');
    const next = cleanLearningModel(model);
    let arm = next.entries.find(e => e.context === context && e.command === command);
    if (source === 'automatic-outcome' && next.entries.some(e => e.context === context && e.source === 'user-reward')) return next;
    if (!arm) { arm = { context, command, q: 0, count: 0 }; next.entries.push(arm); }
    arm.source = source === 'automatic-outcome' ? source : 'user-reward';
    // Constant-step reward estimate adapts when a previously useful mapping is wrong.
    arm.q += 0.5 * (reward - arm.q);
    arm.count = Math.min(10000, arm.count + 1);
    next.entries = next.entries.slice(-200);
    return next;
  }
  function learnedCommand(text) {
    if (!learningModel.entries.length) return null;
    const context = learningContext(text);
    if (!context) return null;
    const arms = learningModel.entries.filter(e => e.context === context).sort((a, b) => b.q - a.q);
    const best = arms[0];
    if (!best || (best.source === 'user-reward' ? best.q <= 0 : best.count < 3 || best.q < 0.8) || (arms[1] && best.q - arms[1].q < 0.25)) return null;
    return { ...parseExactCommand(best.command), transcript: text, correctedTranscript: best.command,
      correction: { from: text, to: best.command }, learning: { source: best.source, score: best.q } };
  }
  function teachCommand(model, phrase, command) {
    const next = rewardCommand(model, phrase, command, 1, 'user-reward');
    const context = learningContext(phrase);
    next.entries = next.entries.filter(entry => entry.context !== context || entry.command === command);
    const entry = next.entries.find(entry => entry.context === context && entry.command === command);
    entry.q = 1;
    return next;
  }
  function automaticReward(command, outcome) {
    if (!command?.correctedTranscript || !learningContext(command.transcript) || outcome?.verified !== true || typeof outcome.ok !== 'boolean') return null;
    // Only fixed, state-observable actions qualify. Never learn arbitrary payloads.
    if (!['pause', 'play', 'mute', 'unmute', 'fullscreen', 'exitFullscreen', 'miniPlayer'].includes(command.action)) return null;
    const canonical = learningCommands.find(text => {
      const parsed = parseExactCommand(text);
      return parsed.action === command.action && parsed.mode === command.mode;
    });
    return canonical ? { phrase: command.transcript, command: canonical, reward: outcome.ok ? 1 : -1 } : null;
  }
  function setLearningModel(model) { learningModel = cleanLearningModel(model); }
  // Storage events keep content scripts and the extension worker synchronized.
  if (globalThis.chrome?.storage?.local && globalThis.chrome?.storage?.onChanged) {
    let changed = false;
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[learningKey]) { changed = true; setLearningModel(changes[learningKey].newValue); }
    });
    void chrome.storage.local.get(learningKey).then(value => {
      if (!changed) setLearningModel(value[learningKey]);
    }).catch(() => {});
  }
  function parseCommand(transcript) {
    const exact = parseExactCommand(transcript);
    if (exact.action !== 'unknown' || isNonSpeechTranscript(transcript)) return exact;
    const learned = learnedCommand(transcript);
    if (learned) return learned;
    const raw = String(transcript || '');
    // Do not repair negations, contradictory sequences, or long conversational audio.
    if (raw.length > 240 || /\b(?:not|never|dont|don't|mat|and|then)\b|मत/u.test(raw.toLowerCase())) return exact;
    const tokens = [...raw.matchAll(/[a-zA-Z\u0900-\u097f]+/g)];
    if (tokens.length > 20) return exact;
    const replacements = [];
    for (const token of tokens) {
      const word = token[0].toLowerCase();
      if (word.length < 3 || correctionWords.includes(word)) continue;
      const limit = word.length >= 7 ? 2 : 1;
      const options = homophones[word] ? [{ word: homophones[word], cost: 1 }] : correctionWords
        .filter(w => Math.abs(w.length - word.length) <= limit)
        .map(w => ({ word: w, cost: editDistance(word, w) }))
        .filter(x => x.cost <= limit && x.cost / Math.max(word.length, x.word.length) <= 0.26)
        .sort((a, b) => a.cost - b.cost).slice(0, 4);
      if (options.length) replacements.push({ index: token.index, length: token[0].length, options });
    }
    if (!replacements.length || replacements.length > 8) return exact;
    const candidates = [];
    function evaluate(edits) {
      let value = raw;
      for (const e of [...edits].sort((a, b) => b.index - a.index)) value = value.slice(0, e.index) + e.word + value.slice(e.index + e.length);
      const parsed = parseExactCommand(value);
      if (['unknown', 'confirm'].includes(parsed.action)) return;
      // Free-form names, queries, URLs and dictation must still occur verbatim in input.
      for (const key of ['query', 'text', 'target', 'name', 'url']) {
        if (typeof parsed[key] === 'string' && !raw.includes(parsed[key])) return;
      }
      const payloads = ['query', 'text', 'target', 'name', 'url'].map(key => parsed[key]).filter(value => typeof value === 'string' && raw.includes(value));
      if (replacements.some(r => !edits.some(e => e.index === r.index) && !payloads.some(value => r.index >= raw.lastIndexOf(value) && r.index < raw.lastIndexOf(value) + value.length))) return;
      const { transcript: ignored, confidence, ...semantic } = parsed;
      candidates.push({ parsed, value, cost: edits.reduce((n, e) => n + e.cost, 0), signature: JSON.stringify(semantic) });
    }
    for (let i = 0; i < replacements.length; i++) for (const a of replacements[i].options) {
      const first = { ...replacements[i], ...a }; evaluate([first]);
      for (let j = i + 1; j < replacements.length; j++) for (const b of replacements[j].options) evaluate([first, { ...replacements[j], ...b }]);
    }
    candidates.sort((a, b) => a.cost - b.cost);
    const best = candidates[0];
    if (!best || candidates.some(c => c.cost <= best.cost && c.signature !== best.signature)) return exact;
    return { ...best.parsed, transcript: raw, correctedTranscript: best.value, correction: { from: raw, to: best.value } };
  }
  globalThis.RevaaCommands = { automaticReward, rewardCommand, teachCommand, setLearningModel, learningCommands, learningKey, parseCommand, parseExactCommand, normalizeTranscript, isNonSpeechTranscript, commandRegistry: COMMAND_REGISTRY };
  if (typeof module !== "undefined" && module.exports)
    module.exports = globalThis.RevaaCommands;
})();
