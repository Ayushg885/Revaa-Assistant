(() => {
  if (globalThis.RevaaPageInteraction) return;

  const interactiveSelector = "a[href], button, input:not([type='hidden']), select, textarea, [role='button'], [role='link'], [role='tab'], [tabindex]:not([tabindex='-1'])";
  const normalize = (value) => String(value || "").toLowerCase().replace(/\s+/g, " ").trim();
  let scrollFrame = 0;
  let scrollDirection = 0;
  const textHistory = new WeakMap();

  function isVisible(element) {
    return !!element?.isConnected && !element.disabled && element.getAttribute?.("aria-disabled") !== "true" &&
      (!element.getClientRects || element.getClientRects().length > 0);
  }

  function textFor(element) {
    const labelledBy = (element.getAttribute?.("aria-labelledby") || "").split(/\s+/)
      .map((id) => id && document.getElementById(id)?.textContent).filter(Boolean).join(" ");
    const labels = Array.from(element.labels || [], (label) => label.textContent).join(" ");
    return normalize(element.getAttribute?.("aria-label") || labelledBy || labels || element.getAttribute?.("title") ||
      element.innerText || element.textContent || element.value || "");
  }

  function candidates({ target = "", role = "", selector = interactiveSelector } = {}) {
    const wanted = normalize(target);
    return Array.from(document.querySelectorAll(selector)).filter((element) => {
      if (!isVisible(element)) return false;
      if (role && !element.matches?.(roleSelector(role))) return false;
      return !wanted || textFor(element) === wanted;
    });
  }

  function roleSelector(role) {
    if (role === "button") return "button, [role='button']";
    if (role === "link") return "a[href], [role='link']";
    if (role === "input") return "input:not([type='hidden']), textarea, select";
    return interactiveSelector;
  }

  function resolveTarget(command) {
    if (!command.target) {
      if (command.index) {
        const matches = candidates({ role: command.role });
        const element = matches[command.index - 1];
        return element ? { element } : { error: `Only ${matches.length} matching elements are visible.` };
      }
      const active = document.activeElement;
      return isVisible(active) && active.matches?.(interactiveSelector) ? { element: active } : { error: "No unique target was specified and the focused element is not interactive." };
    }
    let matches = candidates({ target: command.target, role: command.role });
    // Some web apps implement tabs as plain clickable divs or spans. Limit the
    // fallback to explicitly named clicks and an exact visible label.
    if (!matches.length && !command.role && command.action === "clickElement") {
      const wanted = normalize(command.target);
      const custom = Array.from(document.querySelectorAll("div, span")).filter((element) =>
        isVisible(element) && textFor(element) === wanted &&
        element.ownerDocument?.defaultView?.getComputedStyle(element).cursor === "pointer");
      matches = custom.filter((element) => !custom.some((other) => other !== element && other.contains(element)));
    }
    if (!matches.length && !command.role) {
      const typedRole = command.target.match(/^(.+?)\s+(button|link)$/i);
      if (typedRole) matches = candidates({ target: typedRole[1], role: typedRole[2].toLowerCase() });
    }
    if (!matches.length) return { error: `No visible ${command.role || "interactive element"} named “${command.target}” was found.` };
    if (command.index) {
      const selected = matches[command.index - 1];
      return selected ? { element: selected } : { error: `Only ${matches.length} matching elements are visible.` };
    }
    if (matches.length !== 1) return { error: `${matches.length} visible elements match “${command.target}”; the target is ambiguous.` };
    return { element: matches[0] };
  }

  function focus(element) {
    element.focus({ preventScroll: true });
    element.scrollIntoView?.({ block: "nearest", behavior: "instant" });
    return document.activeElement === element;
  }

  function dismissPopup() {
    const dialogs = Array.from(document.querySelectorAll("dialog[open], [role='dialog'], [aria-modal='true']"))
      .filter(isVisible);
    const dialog = dialogs.at(-1);
    if (!dialog) return { ok: false, message: "No visible popup or dialog was found." };
    const closeButton = Array.from(dialog.querySelectorAll("button, [role='button']"))
      .filter(isVisible)
      .find((button) => /^(close|dismiss|cancel|not now|no thanks|×|✕)$/i.test(textFor(button)) ||
        /close|dismiss/i.test(`${button.getAttribute?.("aria-label") || ""} ${button.getAttribute?.("title") || ""}`));
    if (closeButton) {
      closeButton.click();
      return { ok: true, message: "Activated the popup's close or dismiss control." };
    }
    if (dialog.matches?.("dialog[open]") && typeof dialog.close === "function") {
      dialog.close();
      return { ok: true, message: "Closed the visible dialog." };
    }
    return { ok: false, message: "This popup has no clear close control. I left its choices untouched." };
  }

  function focusMainContent() {
    const main = Array.from(document.querySelectorAll("main, [role='main'], article")).find(isVisible);
    if (!main || !isVisible(main)) return { ok: false, message: "No visible main content area was found." };
    if (!main.hasAttribute?.("tabindex")) main.setAttribute?.("tabindex", "-1");
    return focus(main)
      ? { ok: true, message: "Focused the page's main content." }
      : { ok: false, message: "Could not move focus to the main content." };
  }

  function googleLogin() {
    const elements = Array.from(document.querySelectorAll("a[href], button, [role='button'], input[type='button'], input[type='submit']"));
    const matches = elements.filter((element) => {
      if (!isVisible(element)) return false;
      const label = `${textFor(element)} ${element.getAttribute('title') || ''} ${element.getAttribute('data-provider') || ''}`;
      const href = element.getAttribute('href') || '';
      const icon = element.querySelector?.("[aria-label], [title], [alt], svg, img, use");
      const iconText = icon ? ['aria-label', 'title', 'alt', 'class', 'href', 'src'].map((key) => icon.getAttribute?.(key) || '').join(' ') : '';
      const namedLogin = /\bgoogle\b/i.test(label) && (/\b(sign[ -]?in|log[ -]?in|continue|connect)\b/i.test(label) || /^\s*google\s*$/i.test(label));
      const iconLogin = /\bgoogle\b/i.test(iconText) && (!textFor(element) || /\b(sign[ -]?in|log[ -]?in|continue|google)\b/i.test(textFor(element)));
      const authLink = /(?:^|[\/_.?=&-])google(?:[\/_.?=&-]|$)/i.test(href) && /auth|oauth|login|signin|sign-in|accounts\.google/i.test(href);
      return namedLogin || iconLogin || authLink;
    });
    if (matches.length !== 1) return { ok: false, message: matches.length ? "Multiple Google sign-in options are visible; choose one manually." : "No identifiable Google sign-in button is visible on this page." };
    matches[0].click();
    return { ok: true, verified: false, message: "Opened Google sign-in. Complete any account selection or verification shown by Google." };
  }

  function snapshotText(element) {
    if (element?.matches?.("input, textarea")) {
      return { kind: "value", value: element.value, start: element.selectionStart, end: element.selectionEnd };
    }
    if (element?.isContentEditable) return { kind: "html", value: element.innerHTML };
    return null;
  }

  function recordTextEdit(element, before) {
    if (!before) return;
    const after = snapshotText(element);
    if (!after || before.value === after.value) return;
    let history = textHistory.get(element);
    if (!history) { history = { undo: [], redo: [] }; textHistory.set(element, history); }
    history.undo.push(before);
    if (history.undo.length > 50) history.undo.shift();
    history.redo.length = 0;
  }

  function restoreText(element, snapshot) {
    if (!element || !snapshot) return false;
    if (snapshot.kind === "value" && element.matches?.("input, textarea")) {
      const prototype = element.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(element, snapshot.value);
      if (element.selectionStart !== null) element.setSelectionRange?.(snapshot.start ?? snapshot.value.length, snapshot.end ?? snapshot.value.length);
      element.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertReplacementText", data: null }));
      return element.value === snapshot.value;
    }
    if (snapshot.kind === "html" && element.isContentEditable) {
      element.innerHTML = snapshot.value;
      element.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertReplacementText", data: null }));
      return element.innerHTML === snapshot.value;
    }
    return false;
  }

  function undoRedo(action) {
    const element = document.activeElement;
    const history = element && textHistory.get(element);
    const from = action === "undo" ? history?.undo : history?.redo;
    const to = action === "undo" ? history?.redo : history?.undo;
    if (from?.length) {
      const current = snapshotText(element);
      const previous = from.pop();
      if (!restoreText(element, previous)) return { ok: false, message: `Could not ${action} the focused text edit.` };
      to.push(current);
      return { ok: true, message: `${action === "undo" ? "Undid" : "Redid"} Revaa's last text edit.` };
    }
    const executed = document.execCommand?.(action);
    return executed
      ? { ok: true, message: `${action === "undo" ? "Undo" : "Redo"} applied to the focused editor.` }
      : { ok: false, message: `No ${action} history is available in the focused editor.` };
  }

  function selectionText() {
    const active = document.activeElement;
    if (active?.type === "password") return "";
    if (active?.matches?.("input, textarea")) {
      const start = active.selectionStart ?? 0;
      const end = active.selectionEnd ?? start;
      return active.value.slice(start, end);
    }
    return String(document.getSelection?.() || "");
  }

  async function clipboardAction(action) {
    const active = document.activeElement;
    if (action === "copy" || action === "cut") {
      const selected = selectionText();
      if (!selected) return { ok: false, message: "Select text first, then say copy or cut." };
      try {
        await navigator.clipboard.writeText(selected);
      } catch {
        return { ok: false, message: "Clipboard write was denied. Check the Revaa clipboard permission in Chrome." };
      }
      if (action === "copy") return { ok: true, message: "Selected text copied." };
      if (active?.matches?.("input, textarea") && active.type !== "password" && !active.readOnly) {
        const before = snapshotText(active);
        const start = active.selectionStart ?? 0;
        const end = active.selectionEnd ?? start;
        const value = `${active.value.slice(0, start)}${active.value.slice(end)}`;
        const prototype = active.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(active, value);
        active.setSelectionRange?.(start, start);
        active.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteByCut", data: null }));
        recordTextEdit(active, before);
        return { ok: true, message: "Selected text cut." };
      }
      return document.execCommand?.("cut")
        ? { ok: true, message: "Selected text cut." }
        : { ok: false, message: "The page denied cutting the selected text." };
    }
    if (action === "paste") {
      try {
        const text = await navigator.clipboard.readText();
        if (!text) return { ok: false, message: "The clipboard is empty." };
        return setText(active, text);
      } catch {
        return { ok: false, message: "Clipboard read was denied. Check the Revaa clipboard permission in Chrome." };
      }
    }
    return { ok: false, message: "Unsupported clipboard action." };
  }

  function setText(element, text, replace = false) {
    if (!element) return { ok: false, message: "Focus a text field or editable area, then say ‘type’ followed by the text." };
    if (element.matches?.("input[type='password'], input[readonly], textarea[readonly]") || element.disabled) {
      return { ok: false, message: "This field cannot be edited by Revaa." };
    }
    if (element.matches?.("input, textarea")) {
      if (!/^(text|search|email|url|tel|number|)$/i.test(element.type || "text")) {
        return { ok: false, message: "Dictated text is supported only in ordinary text fields." };
      }
      const before = snapshotText(element);
      const start = replace ? 0 : (element.selectionStart ?? element.value.length);
      const end = replace ? element.value.length : (element.selectionEnd ?? element.value.length);
      const value = `${element.value.slice(0, start)}${text}${element.value.slice(end)}`;
      if (value === element.value) return { ok: true, message: "No text change was needed." };
      const prototype = element.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(element, value);
      if (element.selectionStart !== null) element.setSelectionRange?.(start + text.length, start + text.length);
      element.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
      recordTextEdit(element, before);
      return { ok: element.value === value, message: element.value === value ? "Text entered in the focused field." : "The page rejected the text update." };
    }
    if (element.isContentEditable) {
      const before = snapshotText(element);
      const selection = document.getSelection();
      if (!selection?.rangeCount || !element.contains(selection.anchorNode)) {
        const range = document.createRange();
        range.selectNodeContents(element);
        range.collapse(false);
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
      const range = selection?.getRangeAt(0);
      if (!range) return { ok: false, message: "Could not establish a text insertion point." };
      range.deleteContents();
      range.insertNode(document.createTextNode(text));
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
      element.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
      recordTextEdit(element, before);
      return { ok: true, message: "Text entered in the focused editable area." };
    }
    return { ok: false, message: "Focus a text field or editable area, then say ‘type’ followed by the text." };
  }

  function focusRelative(selector, direction) {
    const elements = Array.from(document.querySelectorAll(selector)).filter(isVisible);
    if (!elements.length) return { ok: false, message: "No visible interactive elements were found." };
    const index = elements.indexOf(document.activeElement);
    const targetIndex = index < 0 ? (direction > 0 ? 0 : elements.length - 1) : index + direction;
    const target = elements[targetIndex];
    if (!target) return { ok: false, message: "There is no next element in that direction." };
    return focus(target)
      ? { ok: true, message: "Moved focus to the next interactive element." }
      : { ok: false, message: "Could not focus the target element." };
  }

  function scrollPage(command) {
    if (command.edge) {
      window.scrollTo({ top: command.edge === "top" ? 0 : document.documentElement.scrollHeight, behavior: "instant" });
      return { ok: true, message: `Scrolled to the ${command.edge}.` };
    }
    const distance = command.screens ? (globalThis.innerHeight || 800) * command.screens : Math.max(0, Number(command.pixels) || 500);
    window.scrollBy({ top: command.direction === "up" ? -distance : distance, behavior: command.smooth ? "smooth" : "instant" });
    return { ok: true, message: `Scrolled ${command.direction} ${Math.round(distance)} pixels.` };
  }

  function stopContinuousScroll() {
    if (scrollFrame) cancelAnimationFrame(scrollFrame);
    scrollFrame = 0;
    scrollDirection = 0;
    return { ok: true, message: "Stopped continuous scrolling." };
  }

  function startContinuousScroll(direction) {
    stopContinuousScroll();
    scrollDirection = direction === "up" ? -1 : 1;
    const tick = () => {
      if (!scrollDirection) return;
      window.scrollBy(0, scrollDirection * 5);
      scrollFrame = requestAnimationFrame(tick);
    };
    scrollFrame = requestAnimationFrame(tick);
    return { ok: true, message: `Continuously scrolling ${direction}. Your next voice command stops scrolling.` };
  }

  function scrollContainer(command) {
    const wanted = normalize(command.target);
    const matches = Array.from(document.querySelectorAll("main, article, section, [role='main'], [data-scroll-container]"))
      .filter((element) => isVisible(element) && textFor(element) === wanted);
    if (matches.length !== 1) return { ok: false, message: matches.length ? `More than one scroll container matches “${command.target}”.` : `No visible scroll container named “${command.target}” was found.` };
    let container = matches[0];
    while (container && container.scrollHeight <= container.clientHeight + 1) container = container.parentElement;
    if (!container) return { ok: false, message: "The matched element is not scrollable." };
    const distance = 500 * (command.direction === "up" ? -1 : 1);
    container.scrollBy?.({ top: distance, behavior: "instant" });
    if (!container.scrollBy) container.scrollTop += distance;
    return { ok: true, message: `Scrolled the named container ${command.direction}.` };
  }

  function editFocusedText(key) {
    const element = document.activeElement;
    if (!element?.matches?.("input, textarea") || element.type === "password" || element.readOnly ||
      element.disabled || element.selectionStart == null) return null;
    const start = element.selectionStart ?? element.value.length;
    const end = element.selectionEnd ?? start;
    if (key === "home" || key === "end" || key.startsWith("arrow")) {
      if (key === "arrowup" || key === "arrowdown") return { ok: false, message: "Vertical caret movement requires trusted keyboard input." };
      const position = key === "home" ? 0 : key === "end" ? element.value.length : Math.max(0, Math.min(element.value.length, start + (key === "arrowleft" ? -1 : 1)));
      element.setSelectionRange(position, position);
      return { ok: true, message: `Caret moved to ${key}.` };
    }
    if (!["backspace", "delete", "space"].includes(key)) return null;
    let from = start;
    let to = end;
    let insertion = "";
    if (key === "space") insertion = " ";
    else if (from === to && key === "backspace") from = Math.max(0, from - 1);
    else if (from === to && key === "delete") to = Math.min(element.value.length, to + 1);
    const value = `${element.value.slice(0, from)}${insertion}${element.value.slice(to)}`;
    const prototype = element.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(element, value);
    element.setSelectionRange(from + insertion.length, from + insertion.length);
    element.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: key === "backspace" ? "deleteContentBackward" : key === "delete" ? "deleteContentForward" : "insertText", data: insertion || null }));
    return { ok: true, message: `${key} applied to the focused text field.` };
  }

  function clickElement(command) {
    const resolved = resolveTarget(command);
    if (!resolved.element) return { ok: false, message: resolved.error };
    const element = resolved.element;
    if (command.action === "openLinkInNewTab") {
      if (!element.matches?.("a[href]")) return { ok: false, message: "The selected element is not a link." };
      const url = new URL(element.href, location.href);
      if (!/^https?:$/.test(url.protocol)) return { ok: false, message: "Only HTTP and HTTPS links can be opened in a new tab." };
      return chrome.runtime.sendMessage({ type: "REVA_BROWSER_ACTION", command: { action: "openUrl", url: url.href, newTab: true } });
    }
    element.click();
    return { ok: true, verified: false, message: "Click dispatched to the uniquely matched visible element; the page may require trusted physical input." };
  }

  function execute(command) {
    switch (command.action) {
      case "searchSite": {
        const query = String(command.query || "").trim();
        const fields = candidates({ selector: "input[type='search'], input[name*='search' i], input[placeholder*='search' i], [role='searchbox']" });
        if (!query || fields.length !== 1) return { ok: false, message: fields.length > 1 ? "More than one search field is visible." : "No unique visible site search field was found." };
        const field = fields[0];
        field.focus();
        if (typeof field.select === "function") field.select();
        const entered = setText(field, query);
        if (!entered.ok) return entered;
        const form = field.form;
        if (form?.requestSubmit) { form.requestSubmit(); return { ok: true, verified: false, message: "Site search submitted." }; }
        const buttons = candidates({ selector: "button, input[type='submit'], [role='button']" }).filter((element) => /^search$/i.test(textFor(element)));
        if (buttons.length !== 1) return { ok: false, message: "Search text entered, but no unique search button was found." };
        buttons[0].click();
        return { ok: true, verified: false, message: "Site search requested." };
      }
      case "googleLogin":
        return googleLogin();
      case "closePopup":
        return dismissPopup();
      case "focusMainContent":
        return focusMainContent();
      case "clickElement":
      case "openLinkInNewTab":
        return clickElement(command);
      case "focusElement":
      case "focusNamedInput": {
        const resolved = resolveTarget({ ...command, target: command.target || command.name, role: command.action === "focusNamedInput" ? "input" : command.role });
        if (!resolved.element) return { ok: false, message: resolved.error };
        return focus(resolved.element)
          ? { ok: true, message: "Focus moved to the requested element." }
          : { ok: false, message: "Could not focus the requested element." };
      }
      case "focusSearchBox": {
        const matches = candidates({ selector: "input[type='search'], input[name*='search' i], input[placeholder*='search' i], [role='searchbox']" });
        if (matches.length !== 1) return { ok: false, message: matches.length ? "More than one search field is visible; specify its name." : "No visible search field was found." };
        return focus(matches[0]) ? { ok: true, message: "Search field focused." } : { ok: false, message: "Could not focus the search field." };
      }
      case "focusNextInput":
        return focusRelative("input:not([type='hidden']), textarea, select", 1);
      case "focusPreviousInput":
        return focusRelative("input:not([type='hidden']), textarea, select", -1);
      case "focusNextInteractive":
        return focusRelative(interactiveSelector, 1);
      case "focusPreviousInteractive":
        return focusRelative(interactiveSelector, -1);
      case "scrollPage":
      case "scrollTo":
        return scrollPage(command);
      case "slideDown":
      case "slideUp":
        return scrollPage({ direction: command.action === "slideDown" ? "down" : "up", screens: 1 });
      case "scrollTarget": {
        const target = Array.from(document.querySelectorAll("main, aside, section, article, [role='region'], h1, h2, h3")).find(
          (element) => isVisible(element) && [element.id, element.getAttribute("aria-label"), element.matches("h1,h2,h3") ? element.textContent : ""]
            .some((label) => normalize(label) === normalize(command.target)),
        );
        if (!target) return { ok: false, message: "That section is unavailable on this page." };
        target.scrollIntoView({ block: "start" });
        return { ok: true, message: `Scrolled to ${command.target}.` };
      }
      case "findInPage": {
        const found = window.find?.(command.query, false, false, true);
        return { ok: !!found, message: found ? "Found text on this page." : "No matching text found on this page." };
      }
      case "scrollContainer":
        return scrollContainer(command);
      case "scrollContinuously":
        return startContinuousScroll(command.direction);
      case "stopScrolling":
        return stopContinuousScroll();
      case "typeText":
        return setText(document.activeElement, command.text);
      case "deletePreviousWord": {
        const element = document.activeElement;
        if (!element?.matches?.("input, textarea") || element.type === "password" || element.disabled ||
          element.readOnly || element.selectionStart == null) return { ok: false, message: "Focus an editable text field first." };
        const beforeSnapshot = snapshotText(element);
        const start = element.selectionStart ?? element.value.length;
        const end = element.selectionEnd ?? start;
        const before = element.value.slice(0, start).replace(/\s*\S+\s*$/, "");
        const prototype = element.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const value = before + element.value.slice(end);
        Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(element, value);
        element.setSelectionRange(before.length, before.length);
        element.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteWordBackward" }));
        recordTextEdit(element, beforeSnapshot);
        return { ok: true, message: "Deleted the previous word." };
      }
      case "unsupportedPointer":
        return { ok: false, message: `This action needs a direct touch or pointer gesture for ${command.operation}.` };
      case "pressKey":
        if (command.key === "escape") return dismissPopup();
        if (command.key === "tab" || command.key === "shift tab") return focusRelative(interactiveSelector, command.key === "tab" ? 1 : -1);
        if (command.key === "enter") {
          const active = document.activeElement;
          const searchForm = active?.type === "search" || active?.form?.matches?.("[role='search'], form[action*='search']");
          if (searchForm && active.form?.requestSubmit) { active.form.requestSubmit(); return { ok: true, message: "Submitted the search form." }; }
          if (active?.matches?.("button, [role='button']") && !(active.form && active.type === "submit")) {
            active.click();
            return { ok: true, verified: false, message: "Requested activation of the focused button." };
          }
          return { ok: false, message: "Enter on a form can submit data. Focus a search field or name the intended button instead." };
        }
        return editFocusedText(String(command.key || "").replace(/\s/g, "")) || { ok: false, message: "That key requires trusted keyboard input, which standard Chrome extension APIs do not provide on arbitrary pages." };
      case "keyboardShortcut":
        if (["copy", "cut", "paste"].includes(command.shortcut)) return clipboardAction(command.shortcut);
        if (["undo", "redo"].includes(command.shortcut)) return undoRedo(command.shortcut);
        if (command.shortcut === "select all") {
          const active = document.activeElement;
          if (active?.matches?.("input, textarea") && active.type !== "password") { active.select(); return { ok: true, message: "Selected the focused field text." }; }
          if (active?.isContentEditable) { document.execCommand("selectAll"); return { ok: true, message: "Selected editable text." }; }
        }
        return { ok: false, message: "Clipboard and general keyboard shortcuts are not available through standard Chrome extension APIs." };
      default:
        return { ok: false, message: "This page interaction is not supported." };
    }
  }

  globalThis.RevaaPageInteraction = { execute, stopContinuousScroll };
  if (typeof module !== "undefined" && module.exports) module.exports = globalThis.RevaaPageInteraction;
})();
